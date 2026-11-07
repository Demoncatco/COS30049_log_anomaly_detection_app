// DEPRECIATED!
// FUNCTIONALITY WAS INTEGRATED INTO:
// src/components/layout and src/components/ui
// CHECK docs/ComponentRegistry.md FOR OVERVIEW
// TODO: Some things may have been missed during transfer in this specific file (double check)

import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, ChevronRight } from 'lucide-react'

// Small building blocks shared by the Anomalous pages. Sizes and colours
// follow the Figma frames (designed at 1440 x 1024).

export function SectionLabel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <h2 className={`text-[28px] leading-tight text-[var(--an-text-2)] ${className}`}>{children}</h2>
}

// "Progress bar as background" row from the design: the navy fill grows
// behind the file name. The text colour never changes, so it stays readable
// at every fill level (this was a contrast risk raised in the design report).
export function ProgressRow({ label, progress, size = 'md' }: { label: string; progress: number; size?: 'md' | 'lg' }) {
  const pct = Math.max(0, Math.min(100, Math.round(progress)))
  const height = size === 'lg' ? 'h-[85px] text-[32px]' : 'h-[65px] text-[28px]'
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={`${label}, ${pct}% parsed`}
      className={`relative overflow-hidden rounded-[16px] border border-[var(--an-line)] ${height}`}
    >
      <div
        className="absolute inset-y-0 left-0 bg-[var(--an-navy)] transition-[width] duration-700 ease-out"
        style={{ width: `${pct}%` }}
      />
      <span className="relative flex h-full items-center px-6 text-white truncate">{label}</span>
    </div>
  )
}

// Green row = no anomalies, dark red row = anomalies found. The small icon is
// an addition to the Figma design: the design report noted that colour alone
// is not enough for colour-blind users and suggested adding an icon here.
export function SessionRow({
  name,
  anomalyCount,
  onClick,
}: {
  name: string
  anomalyCount: number
  onClick: () => void
}) {
  const hasAnomalies = anomalyCount > 0
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${name}, ${hasAnomalies ? `${anomalyCount} anomalies` : 'no anomalies'}. Open results`}
      className={`w-full h-[65px] flex items-center justify-between rounded-[12px] border px-3 text-left transition hover:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--an-blue)] ${
        hasAnomalies
          ? 'bg-[var(--an-red)] border-[var(--an-red-line)]'
          : 'bg-[var(--an-green)] border-[var(--an-green-line)]'
      }`}
    >
      <span className="flex items-center gap-3 min-w-0">
        {hasAnomalies ? (
          <AlertTriangle className="h-6 w-6 shrink-0 text-white/80" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <CheckCircle2 className="h-6 w-6 shrink-0 text-white/80" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span className="text-[30px] font-bold text-white truncate">{name}</span>
      </span>
      <ChevronRight className="h-8 w-8 shrink-0 text-white" strokeWidth={1.25} aria-hidden="true" />
    </button>
  )
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>

export function OutlineButton({ className = '', ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={`rounded-[16px] border border-[var(--an-line)] px-6 font-bold text-white transition hover:bg-white/5 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--an-blue)] ${className}`}
    />
  )
}

// tone "soft" = the Delete button on the Results page,
// tone "solid" = the Stop Agent and Delete session buttons.
export function DangerButton({ tone = 'solid', className = '', ...rest }: ButtonProps & { tone?: 'soft' | 'solid' }) {
  const colours =
    tone === 'soft'
      ? 'bg-[var(--an-red-soft)] border-[var(--an-red-line)]'
      : 'bg-[var(--an-red)] border-[var(--an-red-text)]'
  return (
    <button
      type="button"
      {...rest}
      className={`flex items-center gap-2 rounded-[16px] border px-4 font-bold text-[var(--an-red-text)] transition hover:brightness-125 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--an-blue)] ${colours} ${className}`}
    />
  )
}

export function SuccessButton({ className = '', ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={`flex items-center gap-2 rounded-[16px] border border-[var(--an-green-text)] bg-[var(--an-green)] px-4 font-bold text-[var(--an-green-text)] transition hover:brightness-125 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--an-blue)] ${className}`}
    />
  )
}

// Small "Running" / "Idle" pill shown at the top right of the Monitor page.
export function StatusPill({ running }: { running: boolean }) {
  return (
    <span
      role="status"
      className={`inline-flex h-[38px] items-center rounded-full border px-5 text-[16px] ${
        running
          ? 'border-[var(--an-green-text)] bg-[var(--an-green)] text-[var(--an-green-text)]'
          : 'border-[var(--an-line)] text-[var(--an-text-2)]'
      }`}
    >
      {running ? 'Running' : 'Idle'}
    </span>
  )
}
