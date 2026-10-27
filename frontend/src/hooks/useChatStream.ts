// src/hooks/useChatStream.ts
//
// Custom React state hook managing safe HTTP POST streaming connection tracks.
// Splices and distributes token metadata sources into distinct sequential UI bubbles.
// Dynamically forwards persisted user sampling constraints downstream.

import { useState, useRef, useEffect } from 'react';
import { fetchEventSource } from '@microsoft/fetch-event-source';

const STREAM_API_URL = '/api/chat/stream'; // Simplified to utilize clean Vite proxy safely

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  content: string;
  modelSource?: string;
}

const createId = (): string =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;

export function useChatStream() {
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const abortGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsLoading(false);
      
      setChatHistory((prev) => [
        ...prev,
        {
          id: createId(),
          role: 'error',
          content: 'Generation cancelled by user.',
        }
      ]);
    }
  };

  const sendMessage = async (userMessage: string) => {
    const query = userMessage.trim();
    if (!query) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    setIsLoading(true);
    
    const userMessageId = createId();
    let currentAssistantId = createId();

    setChatHistory((prev) => [
      ...prev,
      { id: userMessageId, role: 'user', content: query },
      { id: currentAssistantId, role: 'assistant', content: '', modelSource: 'ROUTER' }
    ]);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let renderReceived = false;
    let activeSourceState = 'ROUTER';

    // Definitions with clean fallbacks:
    const activeTemp = parseFloat(localStorage.getItem('sf_temp') || '0.3');
    const activeMaxTokens = parseInt(localStorage.getItem('sf_max_tokens') || '512');
    const activeTopP = parseFloat(localStorage.getItem('sf_topp') || '0.9');

    // Filter out uninitialized or empty token rows from history before passing to Pydantic
    const sanitizedHistory = chatHistory.length > 0 
      ? chatHistory
          .filter(msg => msg.content && msg.content.trim() !== '')
          .map(msg => ({ role: msg.role, content: msg.content }))
      : [];

    try {
      await fetchEventSource(STREAM_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          user_message: query,
          history: sanitizedHistory, 
          temperature: activeTemp,
          max_tokens: activeMaxTokens,
          top_p: activeTopP
        }),
        signal: controller.signal,
        openWhenHidden: true,
        
        async onopen(response) {
          if (response.ok && response.headers.get('content-type')?.includes('text/event-stream')) {
            return; 
          }
          throw new Error(`Server initialization collapsed with status code: ${response.status}`);
        },

        onmessage(ev) {
          if (controller.signal.aborted) return;

          if (ev.data === '[STREAM_ERROR]') {
            throw new Error('Local inference engine collapsed during generation loop.');
          }

          const decodedPayload = decodeURIComponent(ev.data);
          const separatorIndex = decodedPayload.indexOf(':');
          if (separatorIndex === -1) return;

          const modelSource = decodedPayload.substring(0, separatorIndex);
          const textChunk = decodedPayload.substring(separatorIndex + 1);

          if (!renderReceived) {
            if (textChunk.trim() === '') return;
            renderReceived = true;
          }

          if (modelSource !== activeSourceState) {
            activeSourceState = modelSource;
            const isSynthLog = textChunk.includes('Synthesizing analysis response text');
            const initialContent = isSynthLog ? '' : textChunk;

            const freshBlockId = createId();
            currentAssistantId = freshBlockId; 

            setChatHistory((prev) => [
              ...prev,
              { id: freshBlockId, role: 'assistant', content: initialContent, modelSource: modelSource }
            ]);
            return;
          }

          if (textChunk.includes('Synthesizing analysis response text')) {
            return;
          }

          setChatHistory((currentHistory) =>
            currentHistory.map((msg) => {
              if (msg.id === currentAssistantId) {
                const cleanContent = msg.content === '' ? textChunk : msg.content + textChunk;
                return { ...msg, content: cleanContent, modelSource: modelSource };
              }
              return msg;
            })
          );
        },
        
        onclose() {
          if (abortControllerRef.current === controller) {
            setIsLoading(false);
            abortControllerRef.current = null;
          }
        },
        
        onerror(err) {
          if (controller.signal.aborted) return;
          setIsLoading(false);
          abortControllerRef.current = null;
          throw err; 
        }
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error('Streaming connection track failed:', error);
      
      setChatHistory((prev) => [
        ...prev.filter((msg) => msg.id !== currentAssistantId || (msg.content && msg.content.trim() !== '')),
        {
          id: createId(),
          role: 'error',
          content: error instanceof Error ? error.message : 'Unable to communicate with local assistant.',
        }
      ]);
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const clearHistory = () => {
    if (!isLoading) setChatHistory([]);
  };

  return { chatHistory, isLoading, sendMessage, abortGeneration, clearHistory };
}
