import React from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '../../lib/utils'

interface ClickableCardProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual dashboard parameters or nested text metadata blocks */
  children: React.ReactNode
  /** Injects an absolute right directional pointer signaling navigation click options */
  showArrow?: boolean
}

/**
 * COMPONENT SUMMARY:
 * Interactive navigation data panel link card.
 * Adds deep horizontal hover transitions, accessibility outlines, and line-wrap scrollers.
 */
export function ClickableCard({ 
  children, 
  showArrow = true, 
  className, 
  type = "button", 
  ...props 
}: ClickableCardProps) {
  return (
    <button
      type={type}
      className={cn(
        "w-full text-left p-5 rounded-xl border border-stroke bg-surface-card select-none cursor-pointer flex items-center justify-between group",
        "transition-all duration-150 hover:border-stroke-hover hover:bg-surface-card/60 active:scale-[0.995]",
        className
      )}
      {...props}
    >
      {/* 
        🛠️ THE FIX ENVELOPE: 
        whitespace-nowrap eliminates line wrapping completely.
        overflow-x-auto combined with scrollbar-thin creates clean horizontal scrollers if columns compress.
      */}
      <div className="flex-1 min-w-0 overflow-x-auto scrollbar-thin whitespace-nowrap pr-2 text-txt-primary">
        {children}
      </div>
      
      {showArrow && (
        <ChevronRight 
          className="h-5 w-5 text-txt-muted group-hover:text-txt-primary group-focus-visible:text-txt-primary transition-colors duration-150 shrink-0 ml-4 motion-safe:group-hover:translate-x-0.5" 
          aria-hidden="true"
        />
      )}
    </button>
  )
}
