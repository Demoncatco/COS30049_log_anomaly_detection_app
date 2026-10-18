import { cn } from '../../lib/utils'

interface DetailRow {
  key: string
  value: string | number | React.ReactNode
}

interface DetailTableProps {
  /** Sequential array of structural key-value items mapped to compile rows */
  data: DetailRow[]
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Two-column list engineered to output backend attributes (like generation configs).
 * Employs strict word-break parameter structures to prevent overflow on long hashes or IDs.
 */
export function DetailTable({ data, className }: DetailTableProps) {
  return (
    <div className={cn("w-full border border-stroke rounded-xl bg-surface-card overflow-hidden select-text", className)}>
      <div className="grid grid-cols-1 divide-y divide-stroke">
        {data.map((row, idx) => (
          <div key={idx} className="grid grid-cols-3 p-3 items-baseline gap-4 hover:bg-surface/20 transition-colors">
            <span className="text-xs font-bold text-txt-muted tracking-tight select-none uppercase text-[10px]">{row.key}</span>
            <span className="text-xs font-mono text-txt-primary col-span-2 break-all leading-relaxed whitespace-pre-wrap">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
