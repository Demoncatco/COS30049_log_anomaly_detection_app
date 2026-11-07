import React from 'react'
import { cn } from '../../lib/utils'

interface BadgeProps {
  /** Target text string or visual status markers */
  children: React.ReactNode
  /** Mapped semantic status category matching global design system tokens */
  variant?: 'success' | 'warning' | 'error' | 'neutral'
  /** Toggles an asynchronous background alert pulse ring overlay graphic */
  isAlert?: boolean
  /** Structural class utility hooks for fine-tuning text casing or tracking */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Status tracking categorization pill.
 * Uses specific layout alignment primitives to prevent tags from altering baseline heights.
 */
export function Badge({ children, variant = 'neutral', isAlert = false, className }: BadgeProps) {
  const shortcuts = {
    neutral: "bg-surface-card border-stroke text-txt-primary",
    success: "bg-[var(--status-success-bg)] border-[var(--status-success-line)] text-[var(--status-success)]",
    warning: "bg-badge-warning-bg border-[var(--status-warning)] text-[var(--status-warning)]",
    error: "bg-[var(--status-error-bg)] border-[var(--status-error-line)] text-[var(--status-error)]"
  }

  return (
    <span 
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-1 border text-sm font-semibold rounded-md select-none tracking-wide whitespace-nowrap align-middle transition-colors duration-200 shadow-xs",
        shortcuts[variant],
        className
      )}
    >
      {isAlert && (
        <span 
          className={cn(
            "relative flex h-1.5 w-1.5 shrink-0",
            variant === 'neutral' && "text-txt-muted",
            variant === 'success' && "text-[var(--status-success)]",
            variant === 'warning' && "text-[var(--status-warning)]",
            variant === 'error' && "text-[var(--status-error-icon)]"
          )}
        >
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 bg-current" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-current" />
        </span>
      )}
      <span>{children}</span>
    </span>
  )
}
