import React from 'react'
import { cn } from '../../lib/utils'

interface TabPanelProps {
  children: React.ReactNode
  /** Extensible utility string interface mapping specific view configurations override */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * TabPanel isolates a unique feature content screen viewport bounds.
 * It contains unified, independent vertical scroll boundaries ('overflow-y-auto') 
 * so that inner page sections scroll seamlessly without impacting sidebars or menus.
 */
export function TabPanel({ children, className }: TabPanelProps) {
  return (
    <div className={cn("h-full w-full overflow-y-auto p-6 md:p-8 bg-surface/30", className)}>
      <div className="max-w-6xl mx-auto w-full flex flex-col gap-8 pb-16">
        {children}
      </div>
    </div>
  )
}
