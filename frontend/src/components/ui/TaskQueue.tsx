import React from 'react'
import { Layers } from 'lucide-react'
import { cn } from '../../lib/utils'

interface TaskQueueProps {
  children: React.ReactNode
  /** Absolute count of active elements inside the structural pipeline array */
  count: number
  /** Max vertical sizing constraint before containing internal scroll bounds */
  maxHeightClass?: string
}

/**
 * COMPONENT SUMMARY:
 * Sequential wrapper designed to stack background thread pipeline states.
 * Isolates multi-row processes vertically without spilling or causing viewport jitter.
 */
export function TaskQueue({ children, count, maxHeightClass = "max-h-[350px]" }: TaskQueueProps) {
  return (
    <div className="w-full border border-stroke bg-surface rounded-xl overflow-hidden flex flex-col">
      <header className="px-4 py-2.5 border-b border-stroke bg-surface-card flex items-center justify-between select-none">
        <div className="flex items-center gap-2 text-[10px] font-bold text-txt-muted uppercase tracking-wider">
          <Layers className="h-3.5 w-3.5 text-txt-muted" />
          <span>Execution Sequence Queue</span>
        </div>
        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-surface border border-stroke text-txt-primary">
          {count} Active
        </span>
      </header>
      <div className={cn("overflow-y-auto w-full p-2 space-y-1.5 min-h-[90px]", maxHeightClass)}>
        {count === 0 ? (
          <div className="h-20 w-full flex flex-col items-center justify-center text-center p-4 animate-fade-in">
            <p className="text-xs text-txt-muted font-medium">Pipeline infrastructure standby</p>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  )
}
