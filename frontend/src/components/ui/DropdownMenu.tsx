import React, { useState, useEffect, useRef } from 'react'
import { ChevronDown, Check } from 'lucide-react'
import { cn } from '../../lib/utils'

interface DropdownOption {
  value: string
  label: string
}

interface DropdownMenuProps {
  /** Target database option item lists containing model parameters */
  options: DropdownOption[]
  /** Controlled current parameters configuration selection token */
  selectedValue: string
  /** Upstream action dispatch trigger hook pipeline callback */
  onChange: (value: string) => void
  /** Standby label description helper text when no parameter registers */
  labelPlaceholder?: string
  /** Structural class utility hooks for wide layout width overrides */
  className?: string
  /** 'large' matches the big Figma dropdown. Defaults to 'default'. */
  size?: 'default' | 'large'
}

/**
 * COMPONENT SUMMARY:
 * Custom option selector popover dashboard selection button.
 * Maps text arrays smoothly into selections and relies on out-of-bounds click filters to collapse safely.
 */
export function DropdownMenu({ 
  options, 
  selectedValue, 
  onChange, 
  labelPlaceholder = "Select option", 
  className,
  size = 'default'
}: DropdownMenuProps) {
  const isLarge = size === 'large'
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const currentLabel = options.find(opt => opt.value === selectedValue)?.label || labelPlaceholder

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  return (
    <div className={cn("relative inline-block text-left w-full", className)} ref={containerRef}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "w-full flex items-center justify-between px-3.5 bg-surface-card border border-stroke text-txt-primary transition-all duration-150 active:scale-[0.995] select-none cursor-pointer focus-visible:border-stroke-hover",
          isLarge ? "min-h-[56px] text-[22px] font-bold rounded-[10px]" : "py-2.5 min-h-[38px] text-sm font-semibold rounded-lg"
        )}
      >
        <span className="truncate pr-4 leading-none flex items-center">{currentLabel}</span>
        <ChevronDown className={cn(isLarge ? "h-6 w-6" : "h-4 w-4", "text-txt-muted transition-transform duration-200 shrink-0 ml-auto", isOpen && "rotate-180")} />
      </button>

      {isOpen && (
        <ul 
          role="listbox" 
          className="absolute left-0 mt-2 w-full bg-surface-card border border-stroke rounded-lg shadow-xl py-1 z-50 focus:outline-none animate-popover-slide max-h-60 overflow-y-auto scrollbar-thin will-change-transform"
        >
          {options.map((option) => {
            const isSelected = option.value === selectedValue
            
            return (
              <li
                key={option.value}
                role="option"
                aria-selected={isSelected}
                tabIndex={0}
                onClick={() => { onChange(option.value); setIsOpen(false) }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onChange(option.value)
                    setIsOpen(false)
                  }
                }}
                className={cn(
                  "flex items-center justify-between px-3.5 py-2.5 cursor-pointer select-none transition-colors duration-150 rounded-md mx-1 my-0.5 focus-visible:outline-2 focus-visible:outline-accent",
                  isLarge ? "text-[18px]" : "text-xs",
                  isSelected 
                    ? "bg-surface font-bold" 
                    : "text-txt-primary hover:bg-surface"
                )}
              >
                <span className="truncate pr-4 font-medium text-txt-primary">{option.label}</span>
                {isSelected && <Check className="h-3.5 w-3.5 text-accent shrink-0 ml-auto" aria-hidden="true" />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
