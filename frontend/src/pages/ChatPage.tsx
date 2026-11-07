// src/pages/ChatPage.tsx
//
// Conversational AI Assistant Inspection Panel.
// Integrates live multi-agent token stream connections with scoped workspace context selections.

import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Bot } from 'lucide-react'
// Standardize layout structures and custom controls from the central registry
import { TabPanel } from '../components/layout/TabPanel'
import { DropdownMenu, Button, AlertCard, CodeBlock, ChatInputBar } from '../components/ui'
import { useChatStream } from '../hooks/useChatStream'
import { searchSessions } from '../services/api'
import type { QueueItem } from '../lib/types'

interface ChatPageProps {
  refreshSignal: number
}

export default function ChatPage({ refreshSignal }: ChatPageProps) {
  // Pull real-time context streaming hook vectors
  const { chatHistory: messages, isLoading: isSending, sendMessage, abortGeneration, clearHistory } = useChatStream()
  const [inputVal, setInputVal] = useState('')
  const [sessions, setSessions] = useState<QueueItem[]>([])
  const [scopeId, setScopeId] = useState('all')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Fetch updated log files catalog to track which data blocks remain available for conversation
  useEffect(() => {
    searchSessions().then((list) => {
      setSessions(list)
      // Match target paths using file_path/relative_file_path
      setScopeId((current) => {
        const matchesExist = list.some((s) => {
          const pathKey = s.file_path || (s as any).relative_file_path || '';
          return pathKey === current;
        });
        return current === 'all' || matchesExist ? current : 'all';
      })
    })
  }, [refreshSignal])

  // Keep the viewport layout scrolled forward naturally whenever new text streaming chunks arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Map real file data items into clean layout parameter configurations for DropdownMenu
  const scopeOptions = [
    { value: 'all', label: 'All logs context' },
    ...sessions
      .filter((s) => !!(s as any).uuid) // Only expose successfully registered files
      .map((s) => {
        const targetPath = s.file_path || (s as any).relative_file_path || '';
        const nameLabel = (s as any).file_name || targetPath.split('/').pop() || 'Log Target';
        return { value: targetPath, label: nameLabel };
      })
  ]

  const handleInputChange = (value: string) => {
    // Intercept inline text patterns to inject explicit macro templates instantly
    if (value === '/list') {
      setInputVal('List all processing session blocks discovered in this log target.')
      return
    }
    if (value === '/anomalies') {
      setInputVal('Show me the high-priority anomaly findings and critical log alerts.')
      return
    }
    if (value === '/clear') {
      setInputVal('Confirm everything looks clear or if there are suspect security events.')
      return
    }
    setInputVal(value)
  }

  const handleSend = () => {
    const text = inputVal.trim()
    if (!text || isSending) return
    
    // Find the chosen path file signature inside our workspace collections
    const scoped = sessions.find((s) => {
      const pathKey = s.file_path || (s as any).relative_file_path || '';
      return pathKey === scopeId;
    })
    
    if (scoped) {
      const targetPath = scoped.file_path || (scoped as any).relative_file_path || '';
      const displayName = (scoped as any).file_name || targetPath.split('/').pop() || 'Log Target';
      
      // Pre-selection of tools and pre-fill of arguments for routing model
      // Forces the router reasoning trace to anchor parameters explicitly to the required keys
      const systemContextPrefix = 
        `[INSTRUCTION: TARGET_WORKSPACE_CONTEXT]\n` +
        `- target_tool_parameter: relative_file_path\n` +
        `- relative_file_path: "${targetPath}"\n` +
        `- file_display_name: "${displayName}"\n` +
        `[USER PROMPT]: ${text}`;
        
      sendMessage(systemContextPrefix)
    } else {
      // General broad questions use standard system prompt pathways
      sendMessage(text)
    }
    
    setInputVal('')
  }

  return (
    // TabPanel grants immediate scroll isolation boundaries protecting long-running socket lines
    <TabPanel className="flex h-full flex-col p-0" isFluid={true}>
      
      {/* Top filter and configuration navbar control bar area */}
      <div className="flex shrink-0 items-center gap-4 border-b border-stroke px-10 pb-5 pt-10 select-none">
        <span className="text-[24px] text-txt-muted font-semibold">Ask about</span>
        
        {/* Selector panel allows anchoring prompts to a standalone repository track */}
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
              Pick a log target above to ask a scoped question, or leave it on "All logs context" for cross-repository inquiries.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-[900px] space-y-5">
            {messages.map((msg) => {
              if (msg.role === 'assistant' && msg.content === '' && !isSending) return null

              {/* Render clear diagnostic error alert cards */}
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
                <div key={msg.id} className="rounded-[16px] bg-surface-card p-5 text-[18px] leading-relaxed text-white font-medium shadow-xs">
                  
                  {/* Visual model source indicator chips (router vs parser tags) */}
                  {msg.modelSource && (
                    <div className="mb-3 text-xs font-mono font-bold tracking-wider text-txt-muted uppercase">
                      ⚡ Agent Core: {msg.modelSource}
                    </div>
                  )}

                  {/* Safely inject streaming Markdown blocks alongside native CodeBlock primitives */}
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
                      ul: ({ children }) => <ul className="my-2 list-disc space-y-1.5 pl-6 text-white/90">{children}</ul>,
                      ol: ({ children }) => <ol className="my-2 list-decimal space-y-1.5 pl-6 text-white/90">{children}</ol>,
                      p: ({ children }) => <p className="mb-2.5 last:mb-0 leading-relaxed text-white/90">{children}</p>,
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
                <Bot className="h-5 w-5 className='animate-pulse' text-emerald-400" aria-hidden="true" />
                <span className="animate-pulse">Thinking...</span>
              </p>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Listens for active slash shorthand pre-fills */}
      <div className="shrink-0 px-10 pb-6 pt-4">
        <div className="mx-auto max-w-[900px]">
          <ChatInputBar 
            value={inputVal}
            onChange={handleInputChange}
            onSend={handleSend}
            isProcessing={isSending}
            onAbort={abortGeneration}
            placeholder={isSending ? 'Generating real-time agent diagnostics response...' : 'Type /list, /anomalies, or ask a question...'}
          />
        </div>
      </div>
    
    </TabPanel>
  )
}
