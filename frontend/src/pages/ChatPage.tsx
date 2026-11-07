import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Bot, Send, Square } from 'lucide-react'
// Standardize layout structures and custom controls from the central registry
import { TabPanel } from '../components/layout/TabPanel'
import { DropdownMenu, Button, AlertCard, CodeBlock } from '../components/ui'
import { useChatStream } from '../hooks/useChatStream'
import { searchSessions } from '../services/api'
import type { SessionSummary } from '../lib/types'

interface ChatPageProps {
  refreshSignal: number
}

export default function ChatPage({ refreshSignal }: ChatPageProps) {
  const { chatHistory: messages, isLoading: isSending, sendMessage, abortGeneration, clearHistory } = useChatStream()
  const [inputVal, setInputVal] = useState('')
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [scopeId, setScopeId] = useState('all')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Fetch updated sessions to track which data points remain available to talk about
  useEffect(() => {
    searchSessions('').then((list) => {
      setSessions(list)
      setScopeId((current) => (current === 'all' || list.some((s) => s.id === current) ? current : 'all'))
    })
  }, [refreshSignal])

  // Keep the focus scrolling forward naturally whenever new text streaming chunks arrive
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
    // TabPanel grants immediate scroll isolation boundaries (protecting active streaming sockets)
    <TabPanel className="flex h-full flex-col p-0" isFluid={true}>
      
      {/* Top filter and configuration navbar area */}
      <div className="flex shrink-0 items-center gap-4 border-b border-stroke px-10 pb-5 pt-10 select-none">
        <span className="text-[24px] text-txt-muted font-semibold">Ask about</span>
        
        {/* Input selector with custom parameter DropdownMenu
            TODO: Use this to add tool call pre-filling! */}
        <div className="w-[320px]">
          <DropdownMenu
            options={scopeOptions}
            selectedValue={scopeId}
            onChange={setScopeId}
            labelPlaceholder="Select target logs..."
          />
        </div>

        {messages.length > 0 && (
          <Button
            variant="secondary"
            onClick={clearHistory}
            disabled={isSending}
            className="ml-auto h-[56px] px-6 text-[20px] font-bold rounded-[12px] border border-stroke bg-surface-card"
          >
            New chat
          </Button>
        )}
      </div>

      {/* Main conversation history loop */}
      <div className="min-h-0 flex-1 overflow-y-auto px-10 py-8" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center select-none">
            <Bot className="h-16 w-16 text-txt-muted" strokeWidth={1.5} aria-hidden="true" />
            <p className="text-[32px] font-bold text-white tracking-tight">Ask Anomalous about your log files</p>
            <p className="max-w-[560px] text-[20px] text-txt-muted font-medium leading-relaxed">
              Pick a session above to ask about one result, or leave it on "All logs" for a general question.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-[900px] space-y-5">
            {messages.map((msg) => {
              if (msg.role === 'assistant' && msg.content === '' && !isSending) return null

              /* Structural diagnostic design alert cards */
              if (msg.role === 'error') {
                return (
                  <AlertCard key={msg.id} variant="error" className="design-alert-row-error p-4">
                    <p className="text-[18px] text-white font-medium">{msg.content}</p>
                  </AlertCard>
                )
              }

              if (msg.role === 'user') {
                return (
                  <div
                    key={msg.id}
                    className="ml-auto w-fit max-w-[80%] whitespace-pre-wrap rounded-[16px] border border-stroke bg-surface-card/40 px-5 py-3 text-[20px] text-white font-medium"
                  >
                    {msg.content}
                  </div>
                )
              }

              return (
                <div key={msg.id} className="rounded-[16px] bg-surface-card p-5 text-[18px] leading-relaxed text-white font-medium">
                  {/* Safely inject streaming Markdown blocks alongside the native code primitives */}
                  <ReactMarkdown
                    components={{
                      pre: ({ children }) => <div className="my-3 w-full overflow-hidden rounded-lg">{children}</div>,
                      code: ({ className, children, ...props }) => {
                        const codeString = String(children).replace(/\n$/, '')
                        if (className) {
                          return (
                            <CodeBlock 
                              code={codeString} 
                              language={className.replace('language-', '')} 
                            />
                          )
                        }
                        return (
                          <code className="rounded bg-surface border border-stroke px-1.5 py-0.5 font-mono text-[15px] text-white font-semibold" {...props}>
                            {children}
                          </code>
                        )
                      },
                      ul: ({ children }) => <ul className="my-2 list-disc space-y-1.5 pl-6">{children}</ul>,
                      ol: ({ children }) => <ol className="my-2 list-decimal space-y-1.5 pl-6">{children}</ol>,
                      p: ({ children }) => <p className="mb-2.5 last:mb-0 leading-relaxed">{children}</p>,
                      strong: ({ children }) => <strong className="font-bold text-white tracking-wide">{children}</strong>,
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                </div>
              )
            })}

            {isSending && (
              <p className="flex items-center gap-2.5 text-[18px] text-txt-muted font-medium select-none">
                <Bot className="h-5 w-5 animate-pulse-subtle text-accent" aria-hidden="true" />
                <span>Thinking...</span>
              </p>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input message dispatch submission layer */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          handleSend()
        }}
        className="shrink-0 px-10 pb-6 pt-4"
      >
        <div className="mx-auto flex max-w-[900px] items-end gap-3 rounded-[16px] border border-stroke bg-surface-card p-3 focus-within:ring-2 focus-within:ring-stroke/20">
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
            className="max-h-40 min-h-[52px] flex-1 resize-none bg-transparent p-2 text-[20px] text-white placeholder:text-txt-muted focus:outline-none disabled:opacity-60 font-sans tracking-wide leading-relaxed"
          />
          
          {/* Universal custom buttons with smooth tap scale responses */}
          {isSending ? (
            <Button
              type="button"
              variant="destructive"
              onClick={abortGeneration}
              aria-label="Stop the answer text stream generation loop"
              className="flex h-[52px] w-[52px] items-center justify-center p-0 rounded-[12px] shrink-0 bg-[var(--status-error-bg)] border border-[var(--status-error-line)]"
            >
              <Square className="h-5 w-5 fill-current text-[var(--status-error-icon)]" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="submit"
              variant="primary"
              disabled={!inputVal.trim()}
              aria-label="Send prompt message stream"
              className="flex h-[52px] w-[52px] items-center justify-center p-0 rounded-[12px] shrink-0"
            >
              <Send className="h-5 w-5 text-surface" aria-hidden="true" />
            </Button>
          )}
        </div>
      </form>
    </TabPanel>
  )
}
