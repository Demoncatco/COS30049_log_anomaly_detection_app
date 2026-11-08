// Horizontal bar chart answering "what kinds of anomaly were found?". Each bar is one of the
// six KMeans anomaly patterns from Assignment 2, with its meaning shown in the readout when
// the bar is hovered or focused. Built from divs so long pattern names wrap on phones.

import { useState } from 'react'

interface PatternBarChartProps {
  /** Pattern name -> number of flagged sessions in that pattern */
  counts: Record<string, number>
  /** Optional plain-language meaning for each pattern name */
  descriptions?: Record<string, string>
}

export function PatternBarChart({ counts, descriptions = {} }: PatternBarChartProps) {
  const [active, setActive] = useState<string | null>(null)
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1])
  const max = Math.max(1, ...entries.map(([, n]) => n))
  const total = entries.reduce((a, [, n]) => a + n, 0)

  if (entries.length === 0) {
    return <p className="text-base text-txt-muted">No flagged sessions, so there are no anomaly patterns to show.</p>
  }

  return (
    <figure className="m-0 w-full" aria-label={`Flagged sessions by anomaly pattern, ${total} in total`}>
      <ul className="space-y-3" role="list">
        {entries.map(([name, n]) => (
          <li key={name}>
            <button
              type="button"
              onMouseEnter={() => setActive(name)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(name)}
              onBlur={() => setActive(null)}
              title={descriptions[name] ?? name}
              aria-label={`${name}: ${n} sessions (${Math.round((n / total) * 100)}% of flagged)`}
              className="w-full text-left rounded-md p-1 -m-1 outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <div className="flex justify-between gap-4 text-sm mb-1">
                <span className="font-medium text-txt-primary">{name}</span>
                <span className="text-txt-muted tabular-nums shrink-0">{n.toLocaleString()} · {Math.round((n / total) * 100)}%</span>
              </div>
              <div className="h-3 w-full rounded-full bg-surface border border-stroke/40 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--status-error-icon)] transition-opacity"
                  style={{ width: `${(n / max) * 100}%`, opacity: active === null || active === name ? 1 : 0.45 }}
                />
              </div>
            </button>
          </li>
        ))}
      </ul>
      <figcaption className="mt-4 text-sm text-txt-muted min-h-[2.5rem]" aria-live="polite">
        {active
          ? <><span className="font-semibold text-txt-primary">{active}.</span> {descriptions[active] ?? ''}</>
          : 'Bar length is the number of flagged sessions in each pattern. Hover or tab to a pattern for its meaning.'}
      </figcaption>
    </figure>
  )
}