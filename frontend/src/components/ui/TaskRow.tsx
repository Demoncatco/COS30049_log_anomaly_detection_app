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
  className
}: TaskRowProps) {
  return (
    <div 
      className={cn(
        "w-full flex items-center justify-between p-3.5 rounded-lg border select-none transition-all duration-150 animate-fade-in gap-4 shadow-xs",
        variant === 'active' && "bg-badge-success-bg border-[var(--status-success-line)]",
        variant === 'completed' && "bg-surface-card border-stroke text-txt-muted",
        variant === 'default' && "bg-surface border-stroke hover:border-border-hover",
        className
      )}
    >
      {/* Informational Text Content Envelope Block */}
      <div className="flex flex-col gap-1 flex-1 min-w-0">
        <span 
          className={cn(
            "text-sm font-semibold tracking-wide truncate", 
            variant === 'active' ? "text-[var(--status-success)]" : "text-txt-primary",
            variant === 'completed' && "text-txt-muted line-through decoration-stroke"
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
