import React from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '../../lib/utils'

interface ClickableCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode
  /** Injects an absolute right directional pointer signaling navigation click options */
  showArrow?: boolean
}

/**
 * COMPONENT SUMMARY:
 * Interactive detail control element mapped to change view frames or drill into configs.
 * Enforces correct focus rings and hover scale parameters smoothly.
 */
export function ClickableCard({ children, showArrow = true, className, ...props }: ClickableCardProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      className={cn(
        "w-full text-left p-4 rounded-xl border border-stroke bg-surface-card hover:border-stroke-hover transition duration-150 active:scale-[0.995] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 cursor-pointer flex items-center justify-between group select-none",
        className
      )}
      {...props}
    >
      <div className="flex-1 min-w-0 pr-4">{children}</div>
      {showArrow && <ChevronRight className="h-4 w-4 text-txt-muted group-hover:text-txt-primary transition shrink-0 ml-2" />}
    </div>
  )
}
