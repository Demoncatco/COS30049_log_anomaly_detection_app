import { useState, useEffect, useRef } from 'react'
import { ChevronDown, Check } from 'lucide-react'
import { cn } from '../../lib/utils'

interface DropdownOption {
  value: string
  label: string
}

interface DropdownMenuProps {
  options: DropdownOption[]
  selectedValue: string
  onChange: (value: string) => void
  labelPlaceholder?: string
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Standard custom options selector popover module.
 * Incorporates hardware accelerated fade animations and out-of-bounds boundary filters.
 */
export function DropdownMenu({ options, selectedValue, onChange, labelPlaceholder = "Select option", className }: DropdownMenuProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const currentLabel = options.find(opt => opt.value === selectedValue)?.label || labelPlaceholder

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsOpen(false)
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  return (
    <div className={cn("relative inline-block text-left w-full max-w-xs", className)} ref={containerRef}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-3.5 h-9 bg-surface border border-stroke hover:border-stroke-hover text-xs font-medium text-txt-primary rounded-lg transition active:scale-[0.995] outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 select-none cursor-pointer"
      >
        <span className="truncate pr-2 leading-none flex items-center h-full">{currentLabel}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 text-txt-muted transition-transform duration-200 shrink-0", isOpen && "rotate-180")} />
      </button>

      {isOpen && (
        <ul role="listbox" className="absolute left-0 mt-1.5 w-full bg-surface border border-stroke rounded-lg shadow-2xl py-1 z-50 focus:outline-none animate-popover-slide max-h-60 overflow-y-auto will-change-transform">
          {options.map((option) => {
            const isSelected = option.value === selectedValue
            return (
              <li
                key={option.value}
                role="option"
                aria-selected={isSelected}
                onClick={() => { onChange(option.value); setIsOpen(false) }}
                className={cn(
                  "flex items-center justify-between px-3.5 py-2 text-xs cursor-pointer select-none transition-colors",
                  isSelected ? "bg-surface-card text-emerald-400 font-semibold" : "text-txt-muted hover:bg-surface-card hover:text-txt-primary"
                )}
              >
                <span className="truncate pr-2">{option.label}</span>
                {isSelected && <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
