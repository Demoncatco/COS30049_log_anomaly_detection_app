import React from 'react'
import { cn } from '../../lib/utils'

interface ProgressBarProps {
  /** Mathematical scale target integer bound strictly between 0 and 100 */
  progress: number
  /** Toggles between standard accent loading tracks or adaptive hazard alert fills */
  variant?: 'default' | 'status'
  /** Structural class utility hooks for custom height or spacing adjustments */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Linear processing metrology track loader.
 * Leverages hardware-accelerated CSS transforms to achieve smooth animation loops without performance degradation.
 */
export function ProgressBar({ progress, variant = 'default', className }: ProgressBarProps) {
  const clampedProgress = Math.min(Math.max(progress, 0), 100)
  
  // High metric threshold logic applied only if explicit status alerting variant is selected
  const isDangerous = variant === 'status' && clampedProgress > 85
  const isWarning = variant === 'status' && clampedProgress > 60 && clampedProgress <= 85

  return (
    <div 
      role="progressbar"
      aria-valuenow={clampedProgress}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        "w-full h-2 bg-surface-card border border-stroke rounded-full overflow-hidden relative select-none shadow-xs",
        className
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-transform duration-300 ease-out will-change-transform origin-left",
          isDangerous 
            ? "bg-[var(--status-error-icon)]" 
            : isWarning 
              ? "bg-[var(--status-warning)]" 
              : "bg-[var(--color-accent-blue)]" // Defaults to clear system blue accent tracking line
        )}
        style={{ transform: `scaleX(${clampedProgress / 100})` }}
      />
    </div>
  )
}
