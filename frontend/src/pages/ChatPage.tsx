import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { AlertTriangle, Bot, Send, Square } from 'lucide-react'
import { SelectBox } from '../components/anomalous'
import { useChatStream } from '../hooks/useChatStream'
import { searchSessions } from '../services/anomalousApi'
import type { SessionSummary } from '../lib/types'

interface ChatPageProps {
  // Bumped by App.tsx when a session is deleted, so the "Ask about" list
  // drops sessions that no longer exist.
  refreshSignal: number
}

// Chat page (added after the Figma design, so it reuses the same colours,
// outlines and type sizes as the other three pages).
//
// It uses the existing useChatStream hook, which talks to the real backend
// endpoint POST /api/chat/stream. Picking a session adds a short context note
// to the message, because the endpoint has no session parameter yet.
// TODO(api): send a real sessionId once the chat endpoint supports it.
export default function ChatPage({ refreshSignal }: ChatPageProps) {
  const { chatHistory: messages, isLoading: isSending, sendMessage, abortGeneration, clearHistory } = useChatStream()
  const [inputVal, setInputVal] = useState('')
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [scopeId, setScopeId] = useState('all')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    searchSessions('').then((list) => {
      setSessions(list)
      // If the selected session was deleted, fall back to "All logs"
      setScopeId((current) => (current === 'all' || list.some((s) => s.id === current) ? current : 'all'))
    })
  }, [refreshSignal])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const scopeOptions = [{ value: 'all', label: 'All logs' }, ...sessions.map((s) => ({ value: s.id, label: s.displayName }))]

  const handleSend = () => {
    const text = inputVal.trim()
    if (!text || isSending) return
    const scoped = sessions.find((s) => s.id === scopeId)
    sendMessage(scoped ? `[About ${scoped.displayName}] ${text}` : text)
    setInputVal('')
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-4 border-b border-[var(--an-line)] px-10 pb-5 pt-10">
        <span className="text-[24px] text-[var(--an-text-2)]">Ask about</span>
        <SelectBox
          ariaLabel="Which logs to ask about"
          options={scopeOptions}
          value={scopeId}
          onChange={setScopeId}
          className="w-[320px]"
        />
        {messages.length > 0 && (
          <button
            type="button"
            onClick={clearHistory}
            disabled={isSending}
            className="ml-auto h-[56px] rounded-[10px] border border-[var(--an-line)] px-5 text-[20px] font-bold transition hover:bg-white/5 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[var(--an-blue)]"
          >
            New chat
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-10 py-8" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <Bot className="h-14 w-14 text-[var(--an-text-2)]" strokeWidth={1.25} aria-hidden="true" />
            <p className="text-[28px] font-bold">Ask Anomalous about your log files</p>
            <p className="max-w-[560px] text-[20px] text-[var(--an-text-2)]">
              Pick a session above to ask about one result, or leave it on "All logs" for a general question.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-[900px] space-y-5">
            {messages.map((msg) => {
              if (msg.role === 'assistant' && msg.content === '' && !isSending) return null

              if (msg.role === 'error') {
                return (
                  <div
                    key={msg.id}
                    role="alert"
                    className="flex items-center gap-4 rounded-[10px] border-2 border-dotted border-[var(--an-red)] px-5 py-3"
                  >
                    <AlertTriangle className="h-8 w-8 shrink-0 text-[var(--an-red-icon)]" strokeWidth={1.25} aria-hidden="true" />
                    <p className="text-[18px] text-[var(--an-text-2)]">{msg.content}</p>
                  </div>
                )
              }

              if (msg.role === 'user') {
                return (
                  <div
                    key={msg.id}
                    className="ml-auto w-fit max-w-[80%] whitespace-pre-wrap rounded-[16px] border border-[var(--an-line)] px-5 py-3 text-[20px]"
                  >
                    {msg.content}
                  </div>
                )
              }

              return (
                <div key={msg.id} className="rounded-[16px] bg-[var(--an-raised)] px-5 py-4 text-[18px] leading-relaxed text-[var(--an-text-2)]">
                  <ReactMarkdown
                    components={{
                      pre: ({ children }) => (
                        <pre className="my-3 overflow-x-auto rounded-[10px] border border-[var(--an-line)] bg-[var(--an-bg)] p-4 font-mono text-[14px]">
                          {children}
                        </pre>
                      ),
                      code: ({ className, children, ...props }) =>
                        className ? (
                          <code className="block font-mono text-[14px]" {...props}>
                            {children}
                          </code>
                        ) : (
                          <code className="rounded bg-[var(--an-bg)] px-1.5 py-0.5 font-mono text-[15px]" {...props}>
                            {children}
                          </code>
                        ),
                      ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-6">{children}</ul>,
                      ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 pl-6">{children}</ol>,
                      p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                      strong: ({ children }) => <strong className="font-bold text-white">{children}</strong>,
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                </div>
              )
            })}

            {isSending && (
              <p className="flex items-center gap-2 text-[16px] text-[var(--an-muted)]">
                <Bot className="h-5 w-5 animate-pulse" aria-hidden="true" />
                Thinking...
              </p>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          handleSend()
        }}
        className="shrink-0 px-10 pb-6 pt-4"
      >
        <div className="mx-auto flex max-w-[900px] items-end gap-3 rounded-[16px] border border-[var(--an-line)] bg-[var(--an-raised)] p-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--an-blue)]">
          <label htmlFor="chat-input" className="sr-only">
            Message
          </label>
          <textarea
            id="chat-input"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
            placeholder={isSending ? 'Waiting for the answer...' : 'Ask about your log files...'}
            disabled={isSending}
            rows={1}
            className="max-h-40 min-h-[52px] flex-1 resize-none bg-transparent p-2 text-[20px] text-white placeholder:text-[var(--an-muted)] focus:outline-none disabled:opacity-60"
          />
          {isSending ? (
            <button
              type="button"
              onClick={abortGeneration}
              aria-label="Stop the answer"
              className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[12px] border border-[var(--an-red-text)] bg-[var(--an-red)] text-[var(--an-red-text)] transition hover:brightness-125"
            >
              <Square className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!inputVal.trim()}
              aria-label="Send message"
              className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[12px] bg-[var(--an-blue)] text-white transition hover:brightness-110 disabled:opacity-40"
            >
              <Send className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="mt-2 text-center text-[15px] text-[var(--an-muted)]">
          Runs locally on your computer. Answers can be wrong, so check important findings.
        </p>
      </form>
    </div>
  )
}
