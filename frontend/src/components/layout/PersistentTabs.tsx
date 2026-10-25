import React from 'react'
import { cn } from '../../lib/utils'

interface TabItem {
  id: string
  content: React.ReactNode
}

interface PersistentTabsProps {
  /** Array containing full content nodes assigned to target workflows */
  tabs: TabItem[]
  /** Controlled active context identifier state */
  activeTabId: string
}

/**
 * COMPONENT SUMMARY:
 * Do NOT use classic conditional unmounting ({active === 'id' && <Component />}) for chats.
 * Unmounting kills background processes (like streaming threads, socket pipes).
 * PersistentTabs keeps all child frames mounted concurrently, toggle-hiding via Tailwind classes.
 */
export function PersistentTabs({ tabs, activeTabId }: PersistentTabsProps) {
  return (
    <div className="w-full h-full relative">
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className={cn(
            "absolute inset-0 w-full h-full transition-opacity duration-150",
            tab.id === activeTabId 
              ? "block opacity-100 pointer-events-auto z-10" 
              : "hidden opacity-0 pointer-events-none z-0"
          )}
        >
          {tab.content}
        </div>
      ))}
    </div>
  )
}
