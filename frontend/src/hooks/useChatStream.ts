// src/hooks/useChatStream.ts
//
// Custom React state hook for managing safe HTTP POST streaming connections.
// Splices and distributes token metadata sources into distinct UI bubbles.
// Dynamically forwards persisted user sampling constraints downstream.

import { useState, useRef, useEffect } from 'react';
import { fetchEventSource } from '@microsoft/fetch-event-source';
import { stripTelemetry } from '../lib/chatDisplay';

// Point directly to the central gateway API server url
const STREAM_API_URL = 'http://127.0.0.1:8000/api/chat/stream';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  content: string;
  modelSource?: string;
  // What was actually sent to the backend, when it differs from what the user sees (e.g. slash commands)
  sentContent?: string;
}

// Generates a unique tracking key for user messages and assistant reply cards
const createId = (): string =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;

export function useChatStream() {
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Clean up open network lines immediately if the user leaves the page mid-generation
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Stops active AI text generation safely if the user clicks the "Stop" button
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

  // Submits the prompt to the backend and loops over the incoming live token stream
  // userMessage is sent to the backend. displayText (optional) is what the user's chat bubble shows,
  // so a slash command like "/check file.log" stays readable while the full request goes to the router.
  const sendMessage = async (userMessage: string, displayText?: string) => {
    const query = userMessage.trim();
    if (!query) return;
    const shownText = displayText?.trim() || query;

    // Halt any leftover active stream processes before launching a new one
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    setIsLoading(true);
    
    const userMessageId = createId();
    let currentAssistantId = createId();

    // Optimistically push the user's prompt text and an empty initial response card into the chat log
    setChatHistory((prev) => [
      ...prev,
      { id: userMessageId, role: 'user', content: shownText, sentContent: query },
      { id: currentAssistantId, role: 'assistant', content: '', modelSource: 'router' }
    ]);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let renderReceived = false;
    let activeSourceState = 'router';

    // Retrieve settings stored by the configuration dashboards with clean local defaults
    const activeTemp = parseFloat(localStorage.getItem('sf_temp') || '0.0');
    const activeMaxTokens = parseInt(localStorage.getItem('sf_max_tokens') || '512');
    const activeTopP = parseFloat(localStorage.getItem('sf_topp') || '0.9');

    // Filter out uninitialized, system message or empty chat text rows before passing to FastAPI/Pydantic
    const sanitizedHistory = chatHistory.length > 0 
      ? chatHistory
          .filter(msg => msg.content && msg.content.trim() !== '' && msg.role !== 'error')
          // Send the full request the backend saw earlier, not the short text shown in the bubble.
          // Drop the large telemetry block from earlier answers, so it isn't fed back to the models.
          .map(msg => ({ role: msg.role, content: msg.role === 'assistant' ? stripTelemetry(msg.content) : (msg.sentContent ?? msg.content) }))
          .filter(msg => msg.content.trim() !== '')
      : [];

    try {
      // Connect to the backend text stream emitter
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
        openWhenHidden: true, // Prevents tab suspension from killing the stream background thread
        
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

          // Split off the source header prefix from the raw content
          const separatorIndex = ev.data.indexOf(':');
          if (separatorIndex === -1) return;

          const modelSource = ev.data.substring(0, separatorIndex);
          const rawTextChunk = ev.data.substring(separatorIndex + 1);

          // Safely reverse the backend's quote() encryption to restore special characters cleanly
          let textChunk = '';
          try {
            textChunk = decodeURIComponent(rawTextChunk);
          } catch (e) {
            textChunk = rawTextChunk; // Fallback to raw string text if decoding fails
          }

          if (!renderReceived) {
            if (textChunk.trim() === '') return;
            renderReceived = true;
          }

          // Handle the transition when the server hands execution from one model agent to another
          if (modelSource !== activeSourceState) {
            activeSourceState = modelSource;
            
            const freshBlockId = createId();
            currentAssistantId = freshBlockId; 

            // Spawn a fresh separate visual block chat bubble to show the new agent taking over
            setChatHistory((prev) => [
              ...prev,
              { id: freshBlockId, role: 'assistant', content: textChunk, modelSource: modelSource }
            ]);
            return; // Safe transition complete, text token successfully written
          }

          // Smoothly append any new incoming text tokens to the end of the active assistant chat block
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
          throw err; // Push error logic down into our primary catch section below
        }
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error('Streaming connection track failed:', error);
      
      // Clean up the history page state and append a clean descriptive error bubble 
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
