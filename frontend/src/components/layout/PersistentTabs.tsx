import React from 'react'
import { cn } from '../../lib/utils'

interface TabItem {
  id: string
  content: React.ReactNode
}

interface PersistentTabsProps {
  /** List array holding full content views assigned to concurrent sub-panels */
  tabs: TabItem[]
  /** Controlled selection tracking token mapping active visibility context */
  activeTabId: string
  /** Structural class extension hooks for broad external layout adjustments */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Background visibility management and lifecycle preservation framework.
 * Concurrently mounts all views to protect active running processes from unmounting cycles.
 */
export function PersistentTabs({ tabs, activeTabId, className }: PersistentTabsProps) {
  return (
    <div className={cn("w-full h-full relative", className)}>
      {tabs.map((tab) => {
        const isActive = tab.id === activeTabId

        return (
          <div
            key={tab.id}
            role="tabpanel"
            id={`panel-${tab.id}`}
            aria-labelledby={`tab-${tab.id}`}
            aria-hidden={!isActive}
            className={cn(
              "absolute inset-0 w-full h-full",
              isActive 
                ? "block z-10 animate-fade-in" 
                : "hidden z-0"
            )}
          >
            {tab.content}
          </div>
        )
      })}
    </div>
  )
}
