import React from 'react'
import { cn } from '../../lib/utils'

interface TaskRowProps {
  /** Name of the current background thread pipeline thread process job */
  title: string
  /** Detailed status description, operational log updates, or runtime telemetry markers */
  subtitle: string
  /** Dynamic running spin symbols, status checkboxes, or action control icons */
  statusIndicator?: React.ReactNode
  /** Dictates active background row highlight focus color states matching semantic tokens */
  variant?: 'default' | 'active' | 'completed'
  /** Structural class utility hooks for custom micro-paddings or background property adjustments */
  className?: string
  /** When set (0-100), shows the Figma-style row with a navy progress fill behind the title */
  progress?: number
  /** Row size for the progress style: 'md' for the queue, 'lg' for the Monitor page */
  size?: 'md' | 'lg'
}

/**
 * COMPONENT SUMMARY:
 * Individual tracking pipeline context node layout card.
 * Binds names, tracking metrics, and active states cleanly into a single card block.
 */
export function TaskRow({ 
  title, 
  subtitle, 
  statusIndicator, 
  variant = 'default',
  className,
  progress,
  size = 'md'
}: TaskRowProps) {
  // Figma-style row: the fill grows behind the text, and the text colour never changes so it stays readable
  if (progress !== undefined) {
    const percent = Math.min(Math.max(Math.round(progress), 0), 100)
    return (
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={`${title}: ${subtitle}`}
        title={subtitle}
        className={cn(
          "relative w-full overflow-hidden rounded-[16px] border border-stroke select-none",
          size === 'lg' ? "h-[85px]" : "h-[65px]",
          className
        )}
      >
        <div
          className="absolute inset-y-0 left-0 bg-accent-fill transition-[width] duration-700 ease-out"
          style={{ width: `${percent}%` }}
        />
        <div className="relative flex h-full items-center justify-between gap-4 px-6">
          <span className={cn("truncate text-txt-primary", size === 'lg' ? "text-[32px]" : "text-[28px]")}>
            {title}
          </span>
          {statusIndicator && <span className="shrink-0 flex items-center">{statusIndicator}</span>}
        </div>
      </div>
    )
  }

  return (
    <div 
      className={cn(
        "w-full flex items-center justify-between p-3.5 rounded-lg border select-none transition-all duration-150 animate-fade-in gap-4 shadow-xs",
        variant === 'active' && "bg-badge-success-bg border-[var(--status-success-line)]",
        variant === 'completed' && "bg-surface-card border-stroke text-txt-muted",
        variant === 'default' && "bg-surface border-stroke hover:border-stroke-hover",
        className
      )}
    >
      {/* Informational Text Content Envelope Block */}
      <div className="flex flex-col gap-1 flex-1 min-w-0">
        <span 
          className={cn(
            "text-sm font-semibold tracking-wide truncate", 
            variant === 'active' ? "text-[var(--status-success)]" : "text-txt-primary",
            variant === 'completed' && "text-txt-muted"
          )}
        >
          {title}
        </span>
        <span className="text-xs font-normal text-txt-muted break-words leading-tight">
          {subtitle}
        </span>
      </div>
      
      {/* Right aligned custom operation indicator element anchor slot */}
      {statusIndicator && (
        <div className="shrink-0 flex items-center justify-center min-h-[20px] min-w-[20px]">
          {statusIndicator}
        </div>
      )}
    </div>
  )
}
