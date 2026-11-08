import { useEffect, useRef } from 'react'
import { Terminal, FileText, Fingerprint, Lightbulb } from 'lucide-react'
import { cn } from '../../lib/utils'
import type { Suggestion } from '../../lib/slashCommands'

interface CommandSuggestionsProps {
  /** Base id, so the chat input can point at the highlighted option for screen readers */
  id: string
  suggestions: Suggestion[]
  /** Index of the highlighted option */
  activeIndex: number
  /** Called when an option is chosen (click, Tab or Enter) */
  onPick: (suggestion: Suggestion) => void
  /** Called when the mouse moves over an option, so it becomes the highlighted one */
  onHover: (index: number) => void
  className?: string
}

// Small icon for each kind of suggestion
const ICONS = { command: Terminal, file: FileText, block: Fingerprint, hint: Lightbulb }

/**
 * List of slash-command suggestions shown above the chat input.
 * Helps new users discover the commands and fill in file names and block ids without typing them.
 */
export function CommandSuggestions({ id, suggestions, activeIndex, onPick, onHover, className }: CommandSuggestionsProps) {
  const listRef = useRef<HTMLUListElement>(null)

  // Keep the highlighted option in view when moving with the arrow keys
  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>(`#${CSS.escape(`${id}-option-${activeIndex}`)}`)
    active?.scrollIntoView({ block: 'nearest' })
  }, [id, activeIndex])

  if (suggestions.length === 0) return null
  const choosable = suggestions.some((s) => s.kind !== 'hint')

  return (
    <div
      className={cn(
        'w-full rounded-[14px] border border-stroke bg-surface-card shadow-xl overflow-hidden animate-popover-slide',
        className
      )}
    >
      {/* Short how-to line, also read out by screen readers when the list changes */}
      <p className="px-4 pt-2.5 pb-1.5 text-[13px] text-txt-muted select-none" aria-live="polite">
        {choosable ? 'Use ↑ ↓ to move, Tab or Enter to choose, Esc to close' : 'Tip'}
      </p>
      <ul id={id} ref={listRef} role="listbox" aria-label="Command suggestions" className="max-h-[300px] overflow-y-auto px-1.5 pb-1.5 scrollbar-thin">
        {suggestions.map((s, i) => {
          const Icon = ICONS[s.kind]
          const isHint = s.kind === 'hint'
          const isActive = i === activeIndex && !isHint
          return (
            <li
              key={s.id}
              id={`${id}-option-${i}`}
              role="option"
              aria-selected={isActive}
              aria-disabled={isHint || undefined}
              // Keep focus in the chat input when an option is clicked
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => !isHint && onPick(s)}
              onMouseEnter={() => !isHint && onHover(i)}
              className={cn(
                'flex items-start gap-3 rounded-[10px] px-3 py-2.5 select-none',
                isHint ? 'cursor-default text-txt-muted' : 'cursor-pointer',
                isActive && 'bg-surface ring-1 ring-accent/50'
              )}
            >
              <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', isActive ? 'text-accent' : 'text-txt-muted')} strokeWidth={1.75} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className={cn(isHint ? 'text-[15px]' : 'font-mono text-[16px] font-semibold text-txt-primary break-all')}>{s.label}</span>
                  {s.detail && <span className="font-mono text-[14px] text-txt-muted">{s.detail}</span>}
                </div>
                {s.description && <p className="text-[14px] text-txt-muted">{s.description}</p>}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
