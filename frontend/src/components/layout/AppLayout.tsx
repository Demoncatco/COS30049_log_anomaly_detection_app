import React from 'react'

interface AppLayoutProps {
  /** Main feature content layout view or panel array */
  children: React.ReactNode
  /** Top banner navbar element spanning full viewport width */
  topBar?: React.ReactNode
}

/**
 * COMPONENT SUMMARY:
 * AppLayout acts as the primary app boundary box.
 * It enforces structural rigidity ('h-screen w-screen overflow-hidden') to prevent 
 * unintended browser scrolling or desktop content jumping when streaming LLM responses.
 */
export function AppLayout({ children, topBar }: AppLayoutProps) {
  return (
    <div className="h-screen w-screen overflow-hidden bg-surface text-txt-primary font-sans flex flex-col antialiased selection:bg-zinc-800 selection:text-txt-primary">
      {topBar && (
        <header className="h-14 w-full border-b border-stroke bg-surface/80 backdrop-blur flex items-center px-6 shrink-0 z-40 select-none">
          {topBar}
        </header>
      )}
      <div className="flex-1 w-full relative flex overflow-hidden bg-surface">
        {children}
      </div>
    </div>
  )
}
