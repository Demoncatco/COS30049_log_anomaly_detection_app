import React from 'react'
import { cn } from '../../lib/utils'

interface TabPanelProps {
  /** Visual feature content elements assigned to the dashboard workspace views */
  children: React.ReactNode
  /** Utility class string extensions to override specific layout styles or grids */
  className?: string
  /** Toggles the internal layout centering envelope container */
  isFluid?: boolean
}

/**
 * COMPONENT SUMMARY:
 * Isolated page layout panel scroller container slot.
 * Implements clean scroll isolation boundaries to decouple views from sidebars.
 */
export function TabPanel({ children, className, isFluid = false }: TabPanelProps) {
  // Check if standard horizontal/vertical padding overrides are being cleared via custom layouts
  const hasZeroPadding = className?.includes('p-0')

  return (
    <div 
      className={cn(
        "h-full w-full overflow-y-auto bg-surface-card/10 motion-safe:scroll-smooth scrollbar-thin",
        !hasZeroPadding && "p-6 md:p-8" // Protect base view padding if p-0 isn't specified
      )}
    >
      <div 
        className={cn(
          "w-full pb-16 animate-fade-in transition-all duration-200",
          !className?.includes('grid') && !className?.includes('flex-row') && "flex flex-col gap-6 md:gap-8",
          !isFluid && "max-w-6xl mx-auto",
          className // Custom overrides (like grid grid-cols-2) map securely onto this layout block
        )}
      >
        {children}
      </div>
    </div>
  )
}
