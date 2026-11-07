import React, { useRef, useEffect } from 'react'
import { Send, Square } from 'lucide-react'
import { cn } from '../../lib/utils'
import { Button } from './Button'

interface ChatInputBarProps {
  /** Current buffer character string value mapping the active user message */
  value: string
  /** String transformation tracking pipeline callback */
  onChange: (value: string) => void
  /** Upstream action dispatch trigger fired upon form submission or text submission hotkeys */
  onSend: () => void
  /** Global execution lock flag freezing interactive states during backend text streaming generation loops */
  isProcessing: boolean
  /** Asynchronous termination dispatch hook connection used to prematurely disconnect text pipes */
  onAbort?: () => void
  /** Placeholder descriptor helper text displayed inside empty inputs */
  placeholder?: string
  /** Structural class extension hooks for broad external grid adjustments */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Central conversational action interface container optimizing form state inputs.
 * Self-adjusts height thresholds naturally while managing complex multi-line text input tracking.
 */
export function ChatInputBar({
  value,
  onChange,
  onSend,
  isProcessing,
  onAbort,
  placeholder = 'Ask about your log files...',
  className
}: ChatInputBarProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Dynamically scale height coordinates upward based on content rows to prevent hidden scrolling text jumps
  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return

    // Re-adjust boundary sizes securely using the internal scroll height thresholds
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`
  }, [value])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!value.trim() || isProcessing) return
    onSend()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Intercept standalone Enter keyboard strikes safely while allowing multi-line shifts
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (value.trim() && !isProcessing) {
        onSend()
      }
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        "w-full bg-surface-card border border-stroke rounded-xl p-3 flex items-end gap-3 transition-all duration-150",
        "focus-within:border-border-hover focus-within:ring-2 focus-within:ring-stroke/20",
        className
      )}
    >
      <div className="flex-1 relative">
        <label htmlFor="registry-chat-input" className="sr-only">
          Message input stream prompt
        </label>
        <textarea
          id="registry-chat-input"
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isProcessing ? 'Waiting for inference response...' : placeholder}
          disabled={isProcessing}
          rows={1}
          className="w-full max-h-40 min-h-[44px] resize-none bg-transparent py-2 px-3 text-sm text-txt-primary placeholder:text-txt-muted focus:outline-none disabled:text-txt-muted font-sans tracking-wide leading-relaxed"
        />
      </div>

      <div className="flex shrink-0 items-center justify-center self-end pb-0.5">
        {isProcessing && onAbort ? (
          <Button
            type="button"
            variant="destructive"
            onClick={onAbort}
            aria-label="Terminate ongoing text stream process pipeline"
            className="h-10 w-10 p-0 rounded-lg flex items-center justify-center"
          >
            <Square className="h-4 w-4 fill-current text-white" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            type="submit"
            variant="primary"
            disabled={!value.trim() || isProcessing}
            aria-label="Dispatch message evaluation buffer upstream"
            className="h-10 w-10 p-0 rounded-lg flex items-center justify-center"
          >
            <Send className="h-4 w-4 text-white" aria-hidden="true" />
          </Button>
        )}
      </div>
    </form>
  )
}
