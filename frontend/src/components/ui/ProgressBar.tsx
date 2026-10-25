import { cn } from '../../lib/utils'

interface ProgressBarProps {
  /** Uncapped execution percentage value integer mapped (0 to 100) */
  progress: number
}

/**
 * COMPONENT SUMMARY:
 * Linear indicator designed for chunk processing tracks.
 * Employs hardware-accelerated property transformations (`will-change-transform`, `translate3d`)
 * to assure smooth, jitter-free performance loops during streaming loads.
 */
export function ProgressBar({ progress }: ProgressBarProps) {
  const clampedProgress = Math.min(Math.max(progress, 0), 100)
  const isDangerous = clampedProgress > 85
  const isWarning = clampedProgress > 60 && clampedProgress <= 85

  return (
    <div className="w-full h-1.5 bg-surface-card border border-stroke rounded-full overflow-hidden relative select-none">
      <div
        className={cn(
          "h-full rounded-full transition-transform duration-300 ease-out will-change-transform origin-left",
          isDangerous ? "bg-red-500" : isWarning ? "bg-amber-500" : "bg-emerald-500"
        )}
        style={{ transform: `scaleX(${clampedProgress / 100})`, transformOrigin: 'left' }}
      />
    </div>
  )
}
