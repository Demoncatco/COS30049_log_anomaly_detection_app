import React from 'react'
import { cn } from '../../lib/utils'

interface MetricCardProps {
  /** Upper system tracker title assigned directly as header data */
  label: string
  /** Oversized metric calculation or telemetry string value (e.g. "Moderate", "Low", "48.2 T/s") */
  value: string | number
  /** Lower explanation or operational context description text line */
  subtext?: string
  /** Adjusts typographic weights based on dashboard visual priorities */
  variant?: 'default' | 'large'
  /** Structural class utility hooks for broad external grid adjustments */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Statistical metrics telemetry widget.
 * Highlights high-priority performance calculations using high-contrast oversized typography tokens.
 */
export function MetricCard({ 
  label, 
  value, 
  subtext, 
  variant = 'default',
  className 
}: MetricCardProps) {
  return (
    <div 
      className={cn(
        "border border-stroke bg-surface-card p-5 rounded-xl flex flex-col shadow-xs select-none transition-colors duration-200 animate-fade-in",
        className
      )}
    >
      <div className="space-y-3 flex-1 flex flex-col justify-center">
        {/* Upper system tracker descriptor label */}
        <span className="block text-lg sm:text-xl lg:text-[28px] font-semibold text-txt-muted leading-tight tracking-tight">
          {label}
        </span>
        
        {/* 
          Oversized performance calculation display box.
          Uses text-txt-display to guarantee crisp, clean contrast across light and dark theme mode layers.
        */}
        <span 
          className={cn(
            "block font-bold tracking-tight text-txt-display leading-none",
            variant === 'default' ? "text-3xl sm:text-4xl" : "text-[64px]"
          )}
        >
          {value}
        </span>
      </div>

      {/* Optional contextual telemetry trace details */}
      {subtext && (
        <span className="block text-xs text-txt-muted font-normal mt-4 pt-3 border-t border-stroke tracking-wide">
          {subtext}
        </span>
      )}
    </div>
  )
}