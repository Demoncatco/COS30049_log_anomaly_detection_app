import React from 'react'
import { Sparkles } from 'lucide-react'
import { cn } from '../../lib/utils'

interface SummaryCardProps {
  /** Analytical insight narrative or plain-language model summary text block string */
  text: string
  /** Controls background highlight weighting configurations and adds a functional sparkle visual anchor */
  variant?: 'default' | 'highlighted'
  /** Optional layout modifier classes for external macro-grid alignments */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * High-priority textual insight container optimizing summary readability.
 * Features oversized line height properties to deliver scannable plain-language content.
 */
export function SummaryCard({ text, variant = 'default', className }: SummaryCardProps) {
  return (
    <div
      className={cn(
        "w-full rounded-xl p-5 border flex gap-4 items-start shadow-xs transition-all duration-150 animate-fade-in",
        variant === 'default'
          ? "bg-surface-card border-stroke"
          : "bg-surface border-stroke-hover shadow-md relative overflow-hidden after:absolute after:inset-y-0 after:left-0 after:w-1 after:bg-[var(--status-success)]",
        className
      )}
    >
      {/* Decorative prompt metadata anchor symbol highlighting automated summaries */}
      {variant === 'highlighted' && (
        <div 
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-badge-success-bg border border-[var(--status-success-line)] transition-colors duration-200"
          aria-hidden="true"
        >
          <Sparkles className="h-4 w-4 text-[var(--status-success)]" strokeWidth={1.75} />
        </div>
      )}

      <div className="flex-1 space-y-1 min-w-0">
        {variant === 'highlighted' && (
          <span className="text-[11px] font-bold tracking-wider text-txt-muted uppercase select-none block pb-1">
            Automated Executive Conclusion
          </span>
        )}
        <p className="text-base sm:text-lg font-medium tracking-wide text-txt-primary leading-relaxed whitespace-pre-wrap break-words">
          {text}
        </p>
      </div>
    </div>
  )
}
