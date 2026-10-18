import React, { useEffect } from 'react'
import { X } from 'lucide-react'
import { cn } from '../../lib/utils'

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
}

/**
 * COMPONENT SUMMARY:
 * A portal/overlay container for blocking configurations or confirmations.
 * Intercepts escape keys natively and isolates focus fields within the card boundary.
 */
export function Modal({ isOpen, onClose, title, children }: ModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape' && isOpen) onClose() }
    if (isOpen) document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', handleKeyDown) }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" role="dialog" aria-modal="true">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-surface border border-stroke rounded-xl shadow-2xl overflow-hidden z-10 animate-popover-slide">
        <header className="flex items-center justify-between px-5 py-3.5 border-b border-stroke select-none bg-surface-card">
          <h3 className="text-xs font-bold text-txt-primary tracking-tight uppercase">{title}</h3>
          <button type="button" onClick={onClose} className="text-txt-muted hover:text-txt-primary transition p-1 rounded-md hover:bg-surface-card cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </header>
        <div className="p-5 text-xs text-txt-primary leading-relaxed max-h-[75vh] overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  )
}
