import React from 'react'
import { Layers } from 'lucide-react'
import { cn } from '../../lib/utils'

interface TaskQueueProps {
  /** Staged operational execution log rows or thread process lists */
  children: React.ReactNode
  /** Count evaluation number driving neutral standby views when empty */
  count: number
  /** Max vertical sizing constraint before containing internal scroll bounds */
  maxHeightClass?: string
  /** Customizable fallback descriptor helper message displayed inside empty queues */
  emptyMessage?: string
  /** Structural class extension hooks for broad external grid adjustments */
  className?: string
  /** 'plain' drops the boxed header so rows sit straight on the page, as in the Figma design */
  variant?: 'panel' | 'plain'
}

/**
 * COMPONENT SUMMARY:
 * Sequential asynchronous pipeline container slot.
 * Stacks background threads vertically within a clean scrolling panel to isolate process sequences.
 */
export function TaskQueue({ 
  children, 
  count, 
  maxHeightClass = "max-h-[350px]", 
  emptyMessage = "Pipeline infrastructure standby",
  className,
  variant = 'panel'
}: TaskQueueProps) {
  // Plain version: just the list of rows, or a short message when there is nothing yet
  if (variant === 'plain') {
    return (
      <div className={cn("w-full", className)}>
        {count === 0 ? (
          <p className="text-[20px] text-txt-muted">{emptyMessage}</p>
        ) : (
          children
        )}
      </div>
    )
  }

  return (
    <div className={cn("w-full border border-stroke bg-surface-card/20 rounded-xl overflow-hidden flex flex-col shadow-xs transition-all duration-150 animate-fade-in", className)}>
      {/* Header bar mapping full queue parameter metadata tracking metrics */}
      <header className="px-4 py-3 border-b border-stroke bg-surface-card flex items-center justify-between select-none">
        <div className="flex items-center gap-2 text-[11px] font-bold text-txt-muted uppercase tracking-wider">
          <Layers className="h-4 w-4 text-txt-muted" aria-hidden="true" />
          <span>Execution Sequence Queue</span>
        </div>
        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-surface border border-stroke text-txt-primary">
          {count} Active
        </span>
      </header>
      
      {/* Main scrolling sequence box containing hardware friendly scrollbars */}
      <div className={cn("overflow-y-auto w-full p-3 space-y-2.5 min-h-[90px] scrollbar-thin", maxHeightClass)}>
        {count === 0 ? (
          <div className="h-24 w-full flex flex-col items-center justify-center text-center p-4 animate-pulse-subtle">
            <p className="text-xs text-txt-muted font-semibold tracking-wide">
              {emptyMessage}
            </p>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  )
}
