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
  /** Runs before the input's own key handling (e.g. arrow keys for suggestions). Call e.preventDefault() to stop the default. */
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void
  /** Extra attributes for the text box, e.g. aria attributes that link it to a suggestion list */
  inputProps?: React.TextareaHTMLAttributes<HTMLTextAreaElement>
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
  className,
  onKeyDown,
  inputProps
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
    // Let the page handle the key first (e.g. choosing a suggestion); stop here if it did
    onKeyDown?.(e)
    if (e.defaultPrevented) return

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
        "w-full bg-surface-card border border-stroke rounded-[16px] p-3 flex items-end gap-3 transition-all duration-150",
        "focus-within:border-stroke-hover focus-within:ring-2 focus-within:ring-accent/40",
        className
      )}
    >
      <div className="flex-1 relative">
        <label htmlFor="registry-chat-input" className="sr-only">
          Message
        </label>
        <textarea
          {...inputProps}
          id="registry-chat-input"
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isProcessing ? 'Waiting for inference response...' : placeholder}
          disabled={isProcessing}
          rows={1}
          className="w-full max-h-40 min-h-[48px] resize-none !bg-transparent !border-0 py-2.5 px-3 text-[18px] text-txt-primary focus:!outline-none disabled:text-txt-muted font-sans leading-relaxed"
        />
      </div>

      <div className="flex shrink-0 items-center justify-center self-end pb-0.5">
        {isProcessing && onAbort ? (
          <Button
            type="button"
            variant="destructive"
            onClick={onAbort}
            aria-label="Stop the answer"
            className="h-12 w-12 p-0 rounded-[12px] flex items-center justify-center"
          >
            <Square className="h-4 w-4 fill-current" aria-hidden="true" />
          </Button>
        ) : (
          // Blue send button with a white icon, readable in both themes
          <Button
            type="submit"
            variant="primary"
            disabled={!value.trim() || isProcessing}
            aria-label="Send message"
            className="h-12 w-12 p-0 rounded-[12px] flex items-center justify-center !bg-accent !text-white"
          >
            <Send className="h-5 w-5" aria-hidden="true" />
          </Button>
        )}
      </div>
    </form>
  )
}
