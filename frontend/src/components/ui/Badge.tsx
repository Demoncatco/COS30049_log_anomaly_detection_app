import { cn } from '../../lib/utils'

interface BadgeProps {
  children: React.ReactNode
  /** Context category configuration parameter */
  variant?: 'success' | 'warning' | 'error' | 'neutral'
  /** Toggles an asynchronous alert pulse ring layout overlay */
  isAlert?: boolean
}

/**
 * COMPONENT SUMMARY:
 * Highly optimized, layout-isolated structural tracking pill.
 * Incorporates fine-grain alignment primitives to prevent text tags from distorting line heights.
 */
export function Badge({ children, variant = 'neutral', isAlert = false }: BadgeProps) {
  const shortcuts = {
    neutral: "bg-surface-card border-stroke text-txt-muted",
    success: "bg-badge-success-bg border-emerald-900/20 text-[color:var(--status-success)]",
    warning: "bg-badge-warning-bg border-amber-900/20 text-[color:var(--status-warning)]",
    error: "bg-badge-error-bg border-red-900/20 text-[color:var(--status-error)]"
  }

  return (
    <span className={cn("inline-flex items-center gap-1.5 px-2 py-0.5 border text-[10px] font-bold rounded-md tracking-wider uppercase select-none font-mono whitespace-nowrap align-middle", shortcuts[variant])}>
      {isAlert && (
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 bg-current" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-current" />
        </span>
      )}
      <span>{children}</span>
    </span>
  )
}
