// frontend/services/chat.ts
//
// Advanced Local Multi-Agent Streaming Execution Module.
// Automatically handles target query submission and streams raw chunk updates out of the event coordinator loop.

import type { ChatMessage } from '../lib/types'

// Aligned baseline local loopback port addressing our backend gateway routers
const API_BASE = 'http://127.0.0';

interface ChatRequestPayload {
  user_message: string;
  history: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
}

/**
 * Advanced Multi-Agent Local Token Streaming Pipeline
 * Orchestrates multi-turn local interactions with real-time UI text delivery.
 * 
 * @param payload - Clean conversation settings matching the ChatRequest schema
 * @param onToken - Callback providing decoded delta content along with its model source origin
 * @param onError - Diagnostic tracking callback hook
 * @returns Unsubscribe clean closure token function
 */
export function streamAgentChat(
  payload: ChatRequestPayload,
  onToken: (token: string, modelSource: string) => void,
  onError?: (error: any) => void
): () => void {
  
  // Creates a safety trigger allowing us to instantly cancel the network line if requested
  const controller = new AbortController();
  
  // Connect directly to our central Python FastAPI gateway server
  fetch(`${API_BASE}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user_message: payload.user_message,
      history: payload.history || [],
      temperature: payload.temperature ?? 0.0,
      max_tokens: payload.max_tokens ?? 512,
      top_p: payload.top_p ?? 0.90
    }),
    signal: controller.signal
  })
  .then(async (response) => {
    if (!response.ok) {
      throw new Error(`Server tracking initialization failed: ${response.statusText}`);
    }
    
    // Open a low-level stream reader to capture text pieces as the AI generates them
    const reader = response.body?.getReader();
    const decoder = new TextDecoder('utf-8');
    if (!reader) return;

    let buffer = '';

    // Keep reading chunks from the network until the server stops sending text
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      // Translate the raw network bytes back into normal text characters
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() || ''; // Save any partial, incomplete lines for the next turn

      for (const line of lines) {
        // Server-Sent Events always start with a "data: " prefix marker
        if (!line.startsWith('data: ')) continue;
        
        // Trim off trailing or leading spacing safely to get the clean text payload
        const rawPayload = line.substring(6).trim();
        if (rawPayload === '[STREAM_ERROR]') {
          if (onError) onError(new Error("Inbound streaming token line broke down unexpectedly."));
          continue;
        }

        // Split off the agent tracking identifier (router vs parser prefix marker)
        const delimiterIdx = rawPayload.indexOf(':');
        if (delimiterIdx === -1) continue;

        const modelSource = rawPayload.substring(0, delimiterIdx);
        const encodedToken = rawPayload.substring(delimiterIdx + 1);

        try {
          // Unescape the safe transmission layer encoding (restores spaces, tabs, and punctuation)
          const cleanToken = decodeURIComponent(encodedToken);
          onToken(cleanToken, modelSource);
        } catch (decodeErr) {
          // Safe fallback: if decoding fails, pass the raw text along so we don't crash the screen
          onToken(encodedToken, modelSource);
        }
      }
    }
  })
  .catch((err) => {
    // If we deliberately closed the line ourselves, ignore the error. Otherwise, report it.
    if (err.name !== 'AbortError' && onError) {
      onError(err);
    }
  });

  // Returns a simple function that can be called to close down this stream instantly at any time
  return () => {
    controller.abort();
  };
}
