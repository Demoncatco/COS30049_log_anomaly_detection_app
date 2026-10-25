import { cn } from '../../lib/utils'

interface MetricCardProps {
  /** Structural metric title assigned directly as header data */
  label: string
  /** Explicit oversized metric payload calculation string */
  value: string | number
  /** Additional subtext tracking parameters or telemetry offsets */
  subtext?: string
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Standard display panel widget to expose critical model telemetry parameters.
 * Squares out boundary grids uniformly to support seamless integration inside matrix layouts.
 */
export function MetricCard({ label, value, subtext, className }: MetricCardProps) {
  return (
    <div className={cn("border border-stroke bg-surface-card p-5 rounded-xl flex flex-col justify-between shadow-sm select-none", className)}>
      <div className="space-y-1">
        <span className="block text-[10px] font-bold text-txt-muted uppercase tracking-wider leading-none">{label}</span>
        <span className="block text-2xl font-bold tracking-tight text-txt-primary font-mono">{value}</span>
      </div>
      {subtext && <span className="block text-xs text-txt-muted font-medium mt-2 pt-1 border-t border-stroke">{subtext}</span>}
    </div>
  )
}
