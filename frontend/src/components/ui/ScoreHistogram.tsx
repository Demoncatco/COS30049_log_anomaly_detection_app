// Bar chart answering "how suspicious are the sessions in this file?". Each bar counts the
// sessions whose anomaly score falls in a 0.1-wide band, with the 0.5 flagging threshold
// drawn as a dashed line. Plain SVG keeps it dependency-free; hovering or focusing a bar
// shows its exact count in the readout below, so it also works by keyboard and touch.

import { useState } from 'react'

interface ScoreHistogramProps {
  /** Ten counts, one per score band from 0.0-0.1 up to 0.9-1.0 */
  bins: number[]
  /** Score at or above which a session is flagged (0.5 for the Random Forest) */
  threshold?: number
}

const W = 460
const H = 250
const PAD = { top: 18, right: 12, bottom: 50, left: 46 }

export function ScoreHistogram({ bins, threshold = 0.5 }: ScoreHistogramProps) {
  const [active, setActive] = useState<number | null>(null)
  const max = Math.max(1, ...bins)
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const barW = plotW / bins.length
  const yTicks = [0, Math.ceil(max / 2), max]
  const total = bins.reduce((a, b) => a + b, 0)
  const thresholdX = PAD.left + threshold * plotW

  const bandLabel = (i: number) => `${(i / 10).toFixed(1)}–${((i + 1) / 10).toFixed(1)}`

  return (
    <figure className="m-0 w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto"
        role="img"
        aria-label={`Histogram of anomaly scores for ${total} sessions. Sessions at or above ${threshold} are flagged.`}
      >
        {/* Y axis gridlines and labels */}
        {yTicks.map((t) => {
          const y = PAD.top + plotH - (t / max) * plotH
          return (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="var(--border-stroke)" strokeOpacity={0.35} />
              <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize="13" fill="var(--text-muted)">{t}</text>
            </g>
          )
        })}

        {/* One bar per score band; bands at or above the threshold use the alert colour */}
        {bins.map((count, i) => {
          const h = (count / max) * plotH
          const x = PAD.left + i * barW + 3
          const flagged = i / 10 >= threshold
          return (
            <rect
              key={i}
              x={x}
              y={PAD.top + plotH - h}
              width={barW - 6}
              height={Math.max(h, count > 0 ? 2 : 0)}
              rx={3}
              fill={flagged ? 'var(--status-error-icon)' : 'var(--color-accent-blue)'}
              opacity={active === null || active === i ? 1 : 0.45}
              tabIndex={0}
              aria-label={`Score ${bandLabel(i)}: ${count} sessions${flagged ? ', flagged' : ''}`}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="cursor-pointer outline-none focus:stroke-[var(--border-hover)] focus:stroke-2"
            >
              <title>{`Score ${bandLabel(i)}: ${count} sessions`}</title>
            </rect>
          )
        })}

        {/* Flagging threshold */}
        <line x1={thresholdX} x2={thresholdX} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--status-warning)" strokeDasharray="5 4" strokeWidth={2} />
        <text x={thresholdX + 6} y={PAD.top + 12} fontSize="13" fill="var(--status-warning)">flag threshold {threshold}</text>

        {/* X axis band labels and axis titles */}
        {bins.map((_, i) => (
          <text key={i} x={PAD.left + i * barW + barW / 2} y={PAD.top + plotH + 18} textAnchor="middle" fontSize="13" fill="var(--text-muted)">
            {(i / 10).toFixed(1)}
          </text>
        ))}
        <text x={PAD.left + plotW / 2} y={H - 8} textAnchor="middle" fontSize="14" fill="var(--text-main)">Anomaly score (Random Forest probability)</text>
        <text x={14} y={PAD.top + plotH / 2} textAnchor="middle" fontSize="14" fill="var(--text-main)" transform={`rotate(-90 14 ${PAD.top + plotH / 2})`}>Sessions</text>
      </svg>

      {/* Legend plus a live readout for the hovered or focused bar */}
      <figcaption className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-txt-muted">
        <span className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-sm bg-[var(--color-accent-blue)]" /> Looks normal</span>
        <span className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-sm bg-[var(--status-error-icon)]" /> Flagged as unusual</span>
        <span className="font-medium text-txt-primary" aria-live="polite">
          {active !== null ? `Score ${bandLabel(active)}: ${bins[active].toLocaleString()} sessions` : 'Hover or tab to a bar for its count'}
        </span>
      </figcaption>
    </figure>
  )
}