import React from 'react'
import { cn } from '../../lib/utils'

interface AppLayoutProps {
  /** Main feature content layout view or panel array */
  children: React.ReactNode
  /** Top banner navbar element spanning full viewport width */
  topBar?: React.ReactNode
  /** Custom utility classes for overriding macro-paddings or background behaviors */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * AppLayout acts as the definitive app boundary box.
 * Enforces strict window dimensions to prevent layout shifts or mobile scroll bouncing 
 * when high-throughput token pipelines write heavy structural content into view.
 */
export function AppLayout({ children, topBar, className }: AppLayoutProps) {
  return (
    <div 
      className={cn(
        "h-screen w-screen overflow-hidden bg-surface text-txt-primary font-sans flex flex-col antialiased",
        "selection:bg-stroke-hover selection:text-txt-primary transition-colors duration-200",
        className
      )}
    >
      {/* Absolute top navbar header layer mapping full horizontal workspace bounds */}
      {topBar && (
        <header className="h-14 w-full border-b border-stroke bg-surface-card/80 backdrop-blur-md flex items-center px-6 shrink-0 z-40 select-none">
          {topBar}
        </header>
      )}
      
      {/* Root core body viewport slot isolates streaming text tracks and sidebars */}
      <div className="flex-1 w-full relative flex overflow-hidden bg-surface">
        {children}
      </div>
    </div>
  )
}
