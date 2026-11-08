import React, { useState, useEffect, useRef } from 'react'
import { GripVertical } from 'lucide-react'
import { cn } from '../../lib/utils'

interface ResizableSplitterProps {
  /** The content panel positioned on the left side of the screen */
  leftPanel: React.ReactNode
  /** The content panel positioned on the right side of the screen */
  rightPanel: React.ReactNode
  /** Initial percentage width allocated to the left panel (e.g. 50 maps to 50%) */
  initialLeftWidth?: number
  /** Absolute minimum width constraints in percentages to protect layouts from squishing */
  minPercentage?: number
  /** Absolute maximum width constraints in percentages before panels collapse */
  maxPercentage?: number
  /** Structural class extension hooks for broad layout adjustments */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Generic dual-panel layout splitter containing a click-and-drag resize column.
 * Handles mouse and touch tracking loops to smoothly resize screen sections.
 */
export function ResizableSplitter({
  leftPanel,
  rightPanel,
  initialLeftWidth = 50,
  minPercentage = 25,
  maxPercentage = 75,
  className
}: ResizableSplitterProps) {
  // Track the dynamic width percentage of the left panel workspace in state memory
  const [leftWidth, setLeftWidth] = useState(initialLeftWidth)
  // Flag indicating whether the operator is actively dragging the slider bar handle
  const [isDragging, setIsDragging] = useState(false)
  
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isDragging) return

    const handlePointerMove = (e: PointerEvent) => {
      const container = containerRef.current
      if (!container) return

      // Measure the structural bounding box coordinates of the outer layout container
      const rect = container.getBoundingClientRect()
      
      // Calculate cursor position coordinates relative to the left edge of the page canvas
      const relativeX = e.clientX - rect.left
      
      // Convert raw pixel dimensions smoothly into percentage weights
      const percentage = (relativeX / rect.width) * 100
      
      // Clamp values strictly between the safety thresholds to prevent layout breaks
      const clampedPercentage = Math.min(Math.max(percentage, minPercentage), maxPercentage)
      
      setLeftWidth(clampedPercentage)
    }

    const handlePointerUp = () => {
      setIsDragging(false)
      // Unfreeze standard browser text cursor actions once the click release triggers
      document.body.style.removeProperty('user-select')
      document.body.style.removeProperty('-webkit-user-select')
    }

    // Capture movements globally across full browser bounds so clicks don't slip off
    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
    }
  }, [isDragging, minPercentage, maxPercentage])

  // Arrow keys move the divider too, so it works without a mouse
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const step = e.key === 'ArrowLeft' ? -2 : 2
    setLeftWidth((w) => Math.min(Math.max(w + step, minPercentage), maxPercentage))
  }

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault()
    setIsDragging(true)
    // Lock character choices to prevent ugly highlighted text lines while drifting
    document.body.style.userSelect = 'none'
    document.body.style.webkitUserSelect = 'none'
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        "flex w-full h-full min-h-full items-stretch select-none relative",
        isDragging && "cursor-col-resize", // Changes full screen pointer tip while dragging
        className
      )}
    >
      {/* ⬅️ Left panel slot container with dynamic percentage width bindings */}
      <div 
        style={{ width: `${leftWidth}%` }} 
        className="h-full min-w-0 shrink-0 relative flex flex-col"
      >
        {leftPanel}
      </div>

      {/* Divider: a thin full-height line (as in the Figma design) inside a wider, easy-to-grab area */}
      <div
        onPointerDown={handlePointerDown}
        onKeyDown={handleKeyDown}
        tabIndex={0}
        className="relative z-30 flex w-[9px] -mx-[4px] shrink-0 cursor-col-resize items-stretch justify-center group outline-none"
        aria-label="Resize the two columns. Use the left and right arrow keys."
        role="separator"
        aria-orientation="vertical"
        aria-valuenow={Math.round(leftWidth)}
        aria-valuemin={minPercentage}
        aria-valuemax={maxPercentage}
      >
        <div className={cn(
          "w-px h-full bg-stroke transition-colors duration-150 group-hover:bg-stroke-hover group-focus-visible:bg-accent",
          isDragging && "bg-accent"
        )} />
        {/* Small grip that appears on hover or keyboard focus, so people can tell it can be dragged */}
        <div className={cn(
          "absolute top-1/2 -translate-y-1/2 h-10 w-5 rounded-md border border-stroke bg-surface-card flex items-center justify-center transition-opacity duration-150 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
          isDragging && "opacity-100"
        )}>
          <GripVertical className="h-3 w-3 text-txt-muted" aria-hidden="true" />
        </div>
      </div>

      {/* ➡️ Right panel slot container taking up the remainder flex space */}
      <div className="flex-1 min-w-0 h-full flex flex-col">
        {rightPanel}
      </div>
    </div>
  )
}
