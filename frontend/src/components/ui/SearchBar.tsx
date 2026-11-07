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
  className 
}: SearchBarProps) {
  return (
    <div className={cn("relative w-full group select-none", className)}>
      {/* Absolute left graphic anchor tint tracking focus states */}
      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-txt-muted group-focus-within:text-accent transition-colors duration-150">
        <Search className="h-4 w-4" aria-hidden="true" />
      </div>
      
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full min-h-[38px] text-xs font-medium rounded-lg pl-10 pr-10 py-2.5"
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
