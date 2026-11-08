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
import { buildCommandMessage, buildScopedQuestion, isSlashCommand, parseCommand, LOG_FILE_PATTERN } from '../lib/slashCommands'

interface ChatPageProps {
  refreshSignal: number
}

export default function ChatPage({ refreshSignal }: ChatPageProps) {
  // Pull real-time context streaming hook vectors
  const { chatHistory: messages, isLoading: isSending, sendMessage, abortGeneration, clearHistory } = useChatStream()
  const [inputVal, setInputVal] = useState('')
  const [sessions, setSessions] = useState<QueueItem[]>([])
  const [scopeId, setScopeId] = useState('all')
  // Short message under the input when a command can't be sent
  const [commandHint, setCommandHint] = useState<string | null>(null)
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
    { value: 'all', label: 'All log files' },
    ...sessions
      .filter((s) => !!(s as any).uuid) // Only expose successfully registered files
      .map((s) => {
        const targetPath = s.file_path || (s as any).relative_file_path || '';
        const nameLabel = (s as any).file_name || targetPath.split('/').pop() || 'Log Target';
        return { value: targetPath, label: nameLabel };
      })
  ]

  // Log files the assistant's tools can use (stored .log files with a name the router accepts)
  const logFiles = sessions
    .filter((s) => !!(s as any).uuid)
    .map((s) => s.file_path || (s as any).relative_file_path || '')
    .filter((path) => LOG_FILE_PATTERN.test(path))

  // Just keep what the user types; commands are only turned into requests when sent
  const handleInputChange = (value: string) => {
    setInputVal(value)
    if (commandHint) setCommandHint(null)
  }

  const handleSend = () => {
    const text = inputVal.trim()
    if (!text || isSending) return
    const scopeFile = scopeId !== 'all' ? scopeId : undefined

    if (isSlashCommand(text)) {
      // Check the command first, so a mistake gets a clear hint instead of a confused answer
      const parsed = parseCommand(text, logFiles, scopeFile)
      if (!parsed.ok) {
        setCommandHint(parsed.message)
        return
      }
      // The bubble shows what the user typed; the backend gets the full request with the exact tool call
      sendMessage(buildCommandMessage(parsed.value), text)
    } else if (scopeFile) {
      // A normal question about the file picked in "Ask about"
      sendMessage(buildScopedQuestion(text, scopeFile), text)
    } else {
      sendMessage(text)
    }

    setInputVal('')
    setCommandHint(null)
  }

  return (
    // TabPanel grants immediate scroll isolation boundaries protecting long-running socket lines
    <TabPanel className="flex h-full flex-col p-0" isFluid={true}>
      
      {/* Top filter and configuration navbar control bar area */}
      <div className="flex shrink-0 items-center gap-4 border-b border-stroke px-10 pb-5 pt-10 select-none">
        <span className="text-[24px] text-txt-muted">Ask about</span>
        
        {/* Selector panel allows anchoring prompts to a standalone repository track */}
        <div className="w-[320px]">
          <DropdownMenu
            size="large"
            options={scopeOptions}
            selectedValue={scopeId}
            onChange={setScopeId}
            labelPlaceholder="Choose a log file..."
          />
        </div>

        {messages.length > 0 && (
          <Button
            variant="secondary"
            onClick={clearHistory}
            disabled={isSending}
            className="ml-auto h-[56px] px-6 text-[20px] font-bold rounded-[10px] border border-stroke bg-transparent hover:bg-surface-card"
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
            <p className="text-[32px] font-bold text-txt-primary">Ask Anomalous about your log files</p>
            <p className="max-w-[560px] text-[20px] text-txt-muted leading-relaxed">
              Pick a log file above to ask about that file, or leave it on "All log files" for a general question.
              Type / to see quick commands, like /check to look for anomalies.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-[900px] space-y-5">
            {messages.map((msg) => {
              if (msg.role === 'assistant' && msg.content === '' && !isSending) return null

              {/* Render clear diagnostic error alert cards */}
              if (msg.role === 'error') {
                return (
                  <AlertCard key={msg.id} variant="error" className="p-4">
                    <p className="text-[18px] text-txt-primary">{msg.content}</p>
                  </AlertCard>
                )
              }

              if (msg.role === 'user') {
                return (
                  <div
                    key={msg.id}
                    className="ml-auto w-fit max-w-[80%] whitespace-pre-wrap rounded-[16px] border border-stroke px-5 py-3 text-[20px] text-txt-primary"
                  >
                    {msg.content}
                  </div>
                )
              }

              return (
                <div key={msg.id} className="rounded-[16px] bg-surface-card p-5 text-[18px] leading-relaxed text-txt-primary">
                  
                  {/* Visual model source indicator chips (router vs parser tags) */}
                  {msg.modelSource && (
                    // Small label showing which AI step wrote this part (finding files, or writing the answer)
                    <div className="mb-3 text-[14px] font-semibold text-txt-muted">
                      {msg.modelSource === 'router' ? 'Finding the right files' : 'Answer'}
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
                          <code className="rounded bg-surface border border-stroke px-1.5 py-0.5 font-mono text-[15px] text-txt-primary" {...props}>
                            {children}
                          </code>
                        )
                      },
                      ul: ({ children }) => <ul className="my-2 list-disc space-y-1.5 pl-6">{children}</ul>,
                      ol: ({ children }) => <ol className="my-2 list-decimal space-y-1.5 pl-6">{children}</ol>,
                      p: ({ children }) => <p className="mb-2.5 last:mb-0 leading-relaxed">{children}</p>,
                      strong: ({ children }) => <strong className="font-bold">{children}</strong>,
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                </div>
              )
            })}

            {isSending && (
              <p className="flex items-center gap-2.5 text-[18px] text-txt-muted select-none">
                <Bot className="h-5 w-5 animate-pulse text-[var(--status-success)]" aria-hidden="true" />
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
            placeholder={isSending ? 'Writing the answer...' : 'Ask a question, or type / for commands...'}
          />
          {/* Explains why a command wasn't sent, and how to fix it */}
          {commandHint && (
            <p role="alert" className="mt-2 px-1 text-[16px] text-[var(--status-error)]">{commandHint}</p>
          )}
        </div>
      </div>
    
    </TabPanel>
  )
}
