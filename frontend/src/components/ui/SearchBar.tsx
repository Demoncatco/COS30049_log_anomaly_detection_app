import React from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '../../lib/utils'

interface SearchBarProps {
  /** Current query filter character buffer string context token */
  value: string
  /** Input tracking string callback payload pipeline */
  onChange: (value: string) => void
  /** Standby textual helper description displayed inside empty inputs */
  placeholder?: string
  /** Structural class extension hooks for broad external layout adjustments */
  className?: string
  /** 'large' is the tall, filled Figma search box. Defaults to 'default'. */
  size?: 'default' | 'large'
}

/**
 * COMPONENT SUMMARY:
 * Real-time collection query text field filter.
 * Positions search graphics inside an input box to maintain strict vertical height thresholds.
 */
export function SearchBar({ 
  value, 
  onChange, 
  placeholder = "Search resources...", 
  className,
  size = 'default'
}: SearchBarProps) {
  const isLarge = size === 'large'
  return (
    <div className={cn("relative w-full group select-none", className)}>
      {/* Absolute left graphic anchor tint tracking focus states */}
      <div className={cn(
        "absolute inset-y-0 left-0 flex items-center pointer-events-none text-txt-muted group-focus-within:text-accent transition-colors duration-150",
        isLarge ? "pl-3" : "pl-3.5"
      )}>
        <Search className={isLarge ? "h-8 w-8" : "h-4 w-4"} strokeWidth={isLarge ? 1.25 : 2} aria-hidden="true" />
      </div>
      
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cn(
          "w-full pr-10",
          isLarge
            ? "h-[57px] rounded-[12px] border-input-line pl-16 text-[24px]"
            : "min-h-[38px] text-xs font-medium rounded-lg pl-10 py-2.5"
        )}
      />

      {/* Interactive text dismissal toggle button */}
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute inset-y-0 right-0 pr-3 flex items-center text-txt-muted hover:text-txt-primary border border-transparent focus-visible:border-stroke-hover rounded-r-lg transition-colors duration-150 cursor-pointer outline-none"
          aria-label="Clear active search context filter inputs"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
