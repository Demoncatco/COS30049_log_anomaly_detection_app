import React from 'react'
import { cn } from '../../lib/utils'

interface DetailRow {
  key: string
  value: string | number | React.ReactNode
}

interface DetailTableProps {
  /** Configuration settings array maps containing structured key-value attribute metadata lists */
  data: DetailRow[]
  /** Optional layout modifier classes for external macro-grid alignments */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Two-column structural key-value attribute metadata list.
 * Uses strict word-break formatting rules to prevent long model hashes, tensor file IDs, or API paths from breaking grid layouts.
 */
export function DetailTable({ data, className }: DetailTableProps) {
  return (
    <div 
      className={cn(
        "w-full border border-stroke rounded-xl bg-surface-card overflow-hidden select-text shadow-xs", 
        className
      )}
    >
      <div className="flex flex-col divide-y divide-stroke w-full">
        {data.map((row, idx) => (
          <div 
            key={idx} 
            className="flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6 p-4 hover:bg-surface-card/40 transition-colors duration-150 animate-fade-in"
          >
            {/* Metadata attribute key text label block */}
            <span className="text-[11px] font-bold text-txt-muted tracking-wide uppercase select-none w-full sm:w-1/4 shrink-0 break-words">
              {row.key}
            </span>
            
            {/* Metadata value cell applying strict string wrapping constraints */}
            <span className="text-xs font-mono text-txt-primary flex-1 break-all leading-relaxed whitespace-pre-wrap">
              {row.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
