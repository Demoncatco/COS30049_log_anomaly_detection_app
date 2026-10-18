import React from 'react'
import { cn } from '../../lib/utils'

interface TaskRowProps {
  /** Unique label identifier mapping the active process task name */
  title: string
  /** Subtext description tracking current step state or elapsed durations */
  subtitle: string
  /** Right-aligned component container anchor to house context status elements */
  statusIndicator?: React.ReactNode
  /** Alternates structural layout colors based on model prioritization variables */
  variant?: 'default' | 'active' | 'completed'
}

/**
 * COMPONENT SUMMARY:
 * Individual item node for sequential queues.
 * Aligns labels, identifiers, and progress indicators across a single row container.
 */
interface TaskRowProps {
  title: string
  subtitle: string
  statusIndicator?: React.ReactNode
  variant?: 'default' | 'active' | 'completed'
}

export function TaskRow({ title, subtitle, statusIndicator, variant = 'default' }: TaskRowProps) {
  return (
    <div className={cn(
      "w-full flex items-center justify-between p-3 rounded-lg border transition animate-fade-in select-none",
      variant === 'active' && "bg-emerald-950/10 border-emerald-900/30 shadow-sm",
      variant === 'completed' && "bg-surface-card border-stroke opacity-50",
      variant === 'default' && "bg-surface border-stroke hover:border-stroke-hover"
    )}>
      <div className="flex flex-col gap-0.5 min-w-0 pr-4">
        <span className={cn("text-xs font-semibold tracking-tight truncate", variant === 'active' ? "text-emerald-400" : "text-txt-primary")}>{title}</span>
        <span className="text-[10px] text-txt-muted truncate leading-none">{subtitle}</span>
      </div>
      {statusIndicator && <div className="shrink-0 flex items-center">{statusIndicator}</div>}
    </div>
  )
}
