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
        "w-full select-text", 
        className
      )}
    >
      <dl className="flex flex-col gap-2 w-full">
        {data.map((row, idx) => (
          <div key={idx} className="flex items-baseline justify-between gap-6 text-[18px]">
            {/* Label on the left */}
            <dt className="text-txt-primary shrink-0">{row.key}</dt>
            {/* Value on the right; long ids wrap instead of breaking the layout */}
            <dd className="text-txt-primary text-right break-all">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
