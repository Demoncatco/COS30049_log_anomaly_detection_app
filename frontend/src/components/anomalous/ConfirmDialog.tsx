// DEPRECIATED!
// ALL FUNCTIONALITY WAS INTEGRATED INTO:
// src/components/layout and src/components/ui
// CHECK docs/ComponentRegistry.md FOR OVERVIEW

import { useEffect, useId, useRef } from 'react'
import { AlertTriangle, Trash2 } from 'lucide-react'

interface ConfirmDialogProps {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}

// Delete confirmation dialog from the Figma design (Nielsen: error
// prevention). The page behind it is blurred, focus starts on Cancel (the
// safe choice), and Escape or clicking outside also cancels.
export function ConfirmDialog({ open, title, message, confirmLabel, busy = false, onCancel, onConfirm }: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const onCancelRef = useRef(onCancel)
  const titleId = useId()
  const messageId = useId()

  // Keep the latest onCancel without re-running the effect below on every
  // render (which would keep pulling focus back to the Cancel button).
  useEffect(() => {
    onCancelRef.current = onCancel
  }, [onCancel])

  useEffect(() => {
    if (!open) return
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancelRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/10 backdrop-blur-[6px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        className="flex w-[560px] max-w-[90vw] gap-3 rounded-[20px] border border-[var(--an-line)] bg-[var(--an-raised)] p-4 shadow-2xl"
      >
        <AlertTriangle className="h-[68px] w-[68px] shrink-0 text-[var(--an-red-icon)]" strokeWidth={1} aria-hidden="true" />
        <div className="min-w-0">
          <h2 id={titleId} className="mt-1 text-[36px] font-bold leading-tight text-white">
            {title}
          </h2>
          <p id={messageId} className="mt-3 text-[20px] leading-snug text-[var(--an-text-2)]">
            {message}
          </p>
          <div className="mt-5 flex gap-5">
            <button
              ref={cancelRef}
              type="button"
              onClick={onCancel}
              className="h-[50px] rounded-[8px] border border-[var(--an-line)] px-8 text-[20px] font-bold text-white transition hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--an-blue)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={busy}
              className="flex h-[50px] items-center gap-2 rounded-[6px] border border-[var(--an-red-text)] bg-[var(--an-red)] px-4 text-[20px] font-bold text-[var(--an-red-text)] transition hover:brightness-125 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--an-blue)]"
            >
              <Trash2 className="h-5 w-5" aria-hidden="true" />
              {busy ? 'Deleting...' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
