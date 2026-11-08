// src/pages/ChatPage.tsx
//
// Conversational AI Assistant Inspection Panel.
// Integrates live multi-agent token stream connections with scoped workspace context selections.

import { useEffect, useMemo, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Bot } from 'lucide-react'
// Standardize layout structures and custom controls from the central registry
import { TabPanel } from '../components/layout/TabPanel'
import { DropdownMenu, Button, AlertCard, CodeBlock, ChatInputBar, CommandSuggestions } from '../components/ui'
import { useChatStream } from '../hooks/useChatStream'
import { runAnalysis, searchSessions } from '../services/api'
import type { QueueItem } from '../lib/types'
import { buildCommandMessage, buildScopedQuestion, findCommand, getSuggestions, isSlashCommand, parseCommand, LOG_FILE_PATTERN } from '../lib/slashCommands'
import type { Suggestion } from '../lib/slashCommands'
import { splitForDisplay } from '../lib/chatDisplay'

const SUGGESTIONS_ID = 'chat-command-suggestions'
const BLOCK_ID_IN_TEXT = /blk_-?[0-9]{1,20}/g

interface ChatPageProps {
  refreshSignal: number
}

export default function ChatPage({ refreshSignal }: ChatPageProps) {
  // Pull real-time context streaming hook vectors
  const { chatHistory: messages, isLoading: isSending, sendMessage, abortGeneration, clearHistory } = useChatStream()
  const [inputVal, setInputVal] = useState('')
  const [sessions, setSessions] = useState<QueueItem[]>([])
  const [scopeId, setScopeId] = useState('all')
  // Short message under the input when a command can't be sent (e.g. missing file name)
  const [commandHint, setCommandHint] = useState<string | null>(null)
  // Tab completion: which suggestion is highlighted, and whether the user closed the list with Esc
  const [activeIndex, setActiveIndex] = useState(0)
  const [suggestionsClosed, setSuggestionsClosed] = useState(false)
  // Flagged block ids from each analysed log file, used to suggest ids for /explain
  const [flaggedBlocks, setFlaggedBlocks] = useState<Record<string, string[]>>({})
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Reload the stored files whenever another tab says the list changed (upload finished indexing, or a delete)
  useEffect(() => {
    let cancelled = false
    searchSessions()
      .then((list) => {
        if (cancelled) return
        setSessions(list)
        // Forget flagged block ids from before, in case a file was replaced or removed
        setFlaggedBlocks({})
        // Keep the "Ask about" choice only if that file is still in the dropdown (i.e. still indexed)
        setScopeId((current) => {
          if (current === 'all') return current
          const stillListed = list.some((s) => !!(s as any).uuid && (s.file_path || (s as any).relative_file_path || '') === current)
          return stillListed ? current : 'all'
        })
      })
      .catch(() => {}) // backend offline: keep the current list, the next refresh will try again
    return () => { cancelled = true }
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
  const scopeFile = scopeId !== 'all' ? scopeId : undefined

  // When the user starts typing /explain, look up flagged blocks in the log files (results are cached by the backend)
  const firstWord = inputVal.trimStart().split(/\s+/)[0]
  const isExplaining = findCommand(firstWord)?.tool === 'explain_session'
  const isSearching = findCommand(firstWord)?.tool === 'search_logs'
  useEffect(() => {
    if (!isExplaining) return
    const targets = (scopeFile && logFiles.includes(scopeFile) ? [scopeFile] : logFiles).slice(0, 5)
    targets
      .filter((file) => !(file in flaggedBlocks))
      .forEach((file) => {
        runAnalysis(file)
          .then((overview) => {
            const ids = overview.supported === false ? [] : (overview.top_flagged ?? []).filter((s) => s.flagged).map((s) => s.block_id)
            setFlaggedBlocks((prev) => ({ ...prev, [file]: ids }))
          })
          .catch(() => setFlaggedBlocks((prev) => ({ ...prev, [file]: [] })))
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isExplaining, scopeFile, logFiles.join('|')])

  // Block ids to suggest: ones mentioned in this chat (newest first), then flagged ones from analysed files
  const knownBlocks = useMemo(() => {
    const seen = new Set<string>()
    const list: { id: string; source: string }[] = []
    for (const msg of [...messages].reverse()) {
      for (const id of msg.content.match(BLOCK_ID_IN_TEXT) ?? []) {
        if (!seen.has(id)) { seen.add(id); list.push({ id, source: 'mentioned in this chat' }) }
      }
    }
    for (const [file, ids] of Object.entries(flaggedBlocks)) {
      for (const id of ids) {
        if (!seen.has(id)) { seen.add(id); list.push({ id, source: `flagged in ${file}` }) }
      }
    }
    return list
  }, [messages, flaggedBlocks])

  // Suggestions for what's typed so far (empty when there's nothing useful to suggest)
  const suggestions = useMemo(
    () => (suggestionsClosed || isSending ? [] : getSuggestions(inputVal, { files: logFiles, scopeFile, blocks: knownBlocks })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inputVal, suggestionsClosed, isSending, logFiles.join('|'), scopeFile, knownBlocks]
  )
  const choosable = suggestions.filter((s) => s.kind !== 'hint')
  const highlighted = choosable.length ? Math.min(activeIndex, choosable.length - 1) : -1
  const highlightedSuggestion = highlighted >= 0 ? choosable[highlighted] : undefined
  const highlightedPosition = highlightedSuggestion ? suggestions.indexOf(highlightedSuggestion) : -1

  // Example commands shown on the empty chat screen, using a real file name when there is one
  const exampleFile = scopeFile && logFiles.includes(scopeFile) ? scopeFile : logFiles[0]
  const exampleCommands = [
    { text: '/files', label: '/files', tip: 'See the stored log files' },
    { text: exampleFile ? `/check ${exampleFile}` : '/check ', label: exampleFile ? `/check ${exampleFile}` : '/check', tip: 'Check a file for anomalies' },
    { text: '/search error', label: '/search error', tip: 'Find where something happened' },
    { text: '/', label: '/help', tip: 'See all commands' },
  ]
  // Puts an example into the input (without sending), so the user can see it and press Enter
  const applyExample = (text: string) => {
    handleInputChange(text)
    document.getElementById('registry-chat-input')?.focus()
  }

  // Just keep what the user types; commands are only turned into requests when sent
  const handleInputChange = (value: string) => {
    setInputVal(value)
    setActiveIndex(0)
    setSuggestionsClosed(false)
    if (commandHint) setCommandHint(null)
  }

  // Fills in the chosen command, file name or block id
  const pickSuggestion = (s: Suggestion) => {
    if (!s.insertText) return
    setInputVal(s.insertText)
    setActiveIndex(0)
    setSuggestionsClosed(false)
    if (commandHint) setCommandHint(null)
  }

  // Keyboard control for the suggestions: arrows move, Tab/Enter choose, Esc closes
  const handleSuggestionKeys = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (suggestions.length === 0) return
    if (e.key === 'Escape') {
      e.preventDefault()
      setSuggestionsClosed(true)
      return
    }
    if (choosable.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((highlighted + 1) % choosable.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((highlighted - 1 + choosable.length) % choosable.length)
    } else if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
      // In /search the file name is optional, so Enter sends the words as typed. Tab still fills in a file name.
      if (e.key === 'Enter' && isSearching && highlightedSuggestion?.kind === 'file') return
      e.preventDefault()
      if (highlightedSuggestion) pickSuggestion(highlightedSuggestion)
    }
  }

  const handleSend = () => {
    const text = inputVal.trim()
    if (!text || isSending) return

    if (isSlashCommand(text)) {
      // Check the command first, so a mistake gets a clear hint instead of a confused answer
      const parsed = parseCommand(text, logFiles, scopeFile)
      if (!parsed.ok) {
        setCommandHint(parsed.message)
        return
      }
      // Commands that run here in the app, without asking the backend
      if (parsed.value.command.name === '/help') {
        handleInputChange('/') // opens the full command list
        return
      }
      if (parsed.value.command.name === '/clear') {
        clearHistory()
        handleInputChange('')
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
              Or try a quick command:
            </p>
            {/* Clickable examples help new users get started */}
            <div className="mt-2 flex max-w-[760px] flex-wrap justify-center gap-3">
              {exampleCommands.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => applyExample(ex.text)}
                  title={ex.tip}
                  className="rounded-[12px] border border-stroke px-4 py-2.5 text-left transition hover:bg-surface-card focus-visible:outline-2 focus-visible:outline-accent cursor-pointer"
                >
                  <span className="block font-mono text-[16px] font-semibold text-txt-primary">{ex.label}</span>
                  <span className="block text-[14px] text-txt-muted">{ex.tip}</span>
                </button>
              ))}
            </div>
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

              // Plain-word version for users; the technical part (prompt dump, tool names) is folded away
              const { shown, technical } = splitForDisplay(msg.content, msg.modelSource)
              const markdownParts = {
                pre: ({ children }: any) => <div className="my-3 w-full overflow-hidden rounded-lg">{children}</div>,
                code: ({ className, children, ...props }: any) => {
                  const codeString = String(children).replace(/\n$/, '')
                  if (className) {
                    return <CodeBlock code={codeString} language={className.replace('language-', '')} />
                  }
                  return (
                    <code className="rounded bg-surface border border-stroke px-1.5 py-0.5 font-mono text-[15px] text-txt-primary" {...props}>
                      {children}
                    </code>
                  )
                },
                ul: ({ children }: any) => <ul className="my-2 list-disc space-y-1.5 pl-6">{children}</ul>,
                ol: ({ children }: any) => <ol className="my-2 list-decimal space-y-1.5 pl-6">{children}</ol>,
                p: ({ children }: any) => <p className="mb-2.5 last:mb-0 leading-relaxed">{children}</p>,
                strong: ({ children }: any) => <strong className="font-bold">{children}</strong>,
              }

              return (
                <div key={msg.id} className="rounded-[16px] bg-surface-card p-5 text-[18px] leading-relaxed text-txt-primary">
                  
                  {/* Visual model source indicator chips (router vs parser tags) */}
                  {msg.modelSource && (
                    // Small label showing which AI step wrote this part (finding files, or writing the answer)
                    <div className="mb-3 text-[14px] font-semibold text-txt-muted">
                      {/* The backend sends "ROUTER" / "PARSER", so compare without caring about capitals */}
                      {msg.modelSource?.toLowerCase() === 'router' ? 'Finding the right files' : 'Answer'}
                    </div>
                  )}

                  <ReactMarkdown components={markdownParts}>{shown}</ReactMarkdown>

                  {/* Hidden by default: useful for developers, noise for everyday users */}
                  {technical && (
                    <details className="mt-3 rounded-[10px] border border-dotted border-stroke px-4 py-2 text-[15px] text-txt-muted">
                      <summary className="cursor-pointer select-none font-semibold">Technical details</summary>
                      <div className="mt-2 text-[14px]">
                        <ReactMarkdown components={markdownParts}>{technical}</ReactMarkdown>
                      </div>
                    </details>
                  )}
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
        <div className="relative mx-auto max-w-[900px]">
          {/* Command suggestions sit just above the input */}
          {suggestions.length > 0 && (
            <CommandSuggestions
              id={SUGGESTIONS_ID}
              suggestions={suggestions}
              activeIndex={highlightedPosition}
              onPick={pickSuggestion}
              onHover={(i) => setActiveIndex(choosable.indexOf(suggestions[i]))}
              className="absolute bottom-full left-0 z-30 mb-2"
            />
          )}
          <ChatInputBar 
            onKeyDown={handleSuggestionKeys}
            inputProps={{
              'aria-autocomplete': 'list',
              'aria-controls': suggestions.length > 0 ? SUGGESTIONS_ID : undefined,
              'aria-activedescendant': highlightedPosition >= 0 ? `${SUGGESTIONS_ID}-option-${highlightedPosition}` : undefined,
            }}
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