import { Search, X } from 'lucide-react'
import { cn } from '../../lib/utils'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Search bar component leveraging Tailwind's group and focus states.
 * Enforces rigid matching dimensions to seamlessly balance adjacent selector components.
 */
export function SearchBar({ value, onChange, placeholder = "Search resources...", className }: SearchBarProps) {
  return (
    <div className={cn("relative w-full max-w-md group", className)}>
      <div className="absolute top-0 h-9 left-0 pl-3 flex items-center pointer-events-none text-txt-muted group-focus-within:text-emerald-500 transition-colors">
        <Search className="h-3.5 w-3.5" />
      </div>
      
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-9 bg-surface border border-stroke text-txt-primary placeholder-txt-muted text-xs rounded-lg pl-9 pr-9 py-2 focus:outline-none focus:border-stroke-hover transition focus:ring-2 focus:ring-emerald-500/10"
      />

      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute top-0 h-9 right-0 pr-2.5 flex items-center text-txt-muted hover:text-txt-primary transition cursor-pointer"
          aria-label="Clear context filter input"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}