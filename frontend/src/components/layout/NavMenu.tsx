import React from 'react'
import { cn } from '../../lib/utils'

interface NavMenuTab {
  id: string
  label: string
  /** Lucide-react component definition schema */
  icon?: React.ComponentType<{ className?: string }>
}

interface NavMenuProps {
  tabs: NavMenuTab[]
  activeTabId: string
  /** Triggered hook callback mapping parent routing update events */
  onChange: (id: string) => void
}

/**
 * COMPONENT SUMMARY:
 * Handles horizontal tab navigation bounds.
 * Implements explicit flex layout properties to guard frame sizes from spilling.
 */
export function NavMenu({ tabs, activeTabId, onChange }: NavMenuProps) {
  return (
    <nav 
      role="tablist" 
      aria-label="Application sections"
      className="flex items-center gap-1 border-b border-stroke w-full bg-surface px-4 select-none shrink-0"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon
        const isActive = tab.id === activeTabId
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            aria-controls={`panel-${tab.id}`}
            id={`tab-${tab.id}`}
            onClick={() => onChange(tab.id)}
            className={cn(
              "flex items-center gap-2 px-4 h-12 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all relative outline-none focus-visible:bg-surface-card select-none shrink-0 cursor-pointer",
              isActive 
                ? "border-emerald-500 text-txt-primary font-bold" 
                : "border-transparent text-txt-muted hover:text-txt-primary hover:border-stroke-hover"
            )}
          >
            {Icon && (
              <div className="w-4 h-4 flex items-center justify-center shrink-0">
                <Icon className={cn("h-3.5 w-3.5 transition-colors", isActive ? "text-emerald-400" : "text-txt-muted")} />
              </div>
            )}
            <span>{tab.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
