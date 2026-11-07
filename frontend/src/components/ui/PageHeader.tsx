import React from 'react'
import { ArrowLeft } from 'lucide-react'
import { cn } from '../../lib/utils'

interface PageHeaderProps {
  /** High-priority view descriptive header label text */
  title: string
  /** Subtitle context descriptions or subtext element blocks */
  subtitle?: string | React.ReactNode
  /** Callback parameter pipeline enabling step-back navigation workflows */
  onBack?: () => void
  /** Descriptive textual string fallback for the back element link */
  backLabel?: string
  /** Auxiliary node container hosting main control groups, badges, or buttons */
  actions?: React.ReactNode
  /** Structural class utility hooks for alignment or layout margin adjustments */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * High-level layout orchestrator providing standardized view titles.
 * Encapsulates progressive action fields alongside accessible row links.
 */
export function PageHeader({
  title,
  subtitle,
  onBack,
  backLabel = 'Back',
  actions,
  className
}: PageHeaderProps) {
  return (
    <div 
      className={cn(
        "w-full border-b border-stroke bg-surface-card/40 pb-5 pt-8 px-6 md:px-10 flex flex-col gap-3 select-none", 
        className
      )}
    >
      {/* Backlink Controller Navigation Node */}
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label={`${backLabel} navigation shortcut`}
          className="group w-fit flex items-center gap-1.5 text-xs font-semibold text-txt-muted transition-colors duration-150 hover:text-txt-primary cursor-pointer rounded-md outline-none"
        >
          <ArrowLeft 
            className="h-3.5 w-3.5 transition-transform duration-150 motion-safe:group-hover:-translate-x-0.5 text-txt-muted group-hover:text-txt-primary" 
            strokeWidth={2} 
            aria-hidden="true"
          />
          <span>{backLabel}</span>
        </button>
      )}

      {/* Main Row Content Layer: Title texts versus action controls matrix */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 w-full">
        <div className="space-y-1 min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-txt-primary truncate">
            {title}
          </h1>
          {subtitle && (
            <div className="text-sm text-txt-muted font-normal tracking-wide break-words">
              {subtitle}
            </div>
          )}
        </div>

        {/* Global actions placeholder wrapper */}
        {actions && (
          <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
            {actions}
          </div>
        )}
      </div>

    </div>
  )
}
