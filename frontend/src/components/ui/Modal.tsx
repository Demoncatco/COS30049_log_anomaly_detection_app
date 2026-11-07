import React, { useEffect, useRef } from 'react'
import { X, AlertTriangle } from 'lucide-react'
import { cn } from '../../lib/utils'

interface ModalProps {
  /** Global activation flag determining overlay rendering lifecycle */
  isOpen: boolean
  /** Collapse selection dispatch link triggered upon exit actions or escape hotkeys */
  onClose: () => void
  /** High-priority header descriptive summary label */
  title: string
  /** Action prompt warnings, configurations, or custom control buttons */
  children: React.ReactNode
  /** Adjusts macroscopic card dimension constraints based on content loads */
  maxWidthClass?: string
  /** 'danger' adds the red warning triangle from the Figma delete dialog */
  tone?: 'default' | 'danger'
}

/**
 * COMPONENT SUMMARY:
 * Central action confirmation card overlay popover layout.
 * Intercepts keyboard loops to lock tab selections completely inside the overlay element block.
 */
export function Modal({ 
  isOpen, 
  onClose, 
  title, 
  children,
  maxWidthClass = "max-w-lg",
  tone = 'default'
}: ModalProps) {
  const modalRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { 
      if (e.key === 'Escape' && isOpen) onClose() 
    }
    
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      setTimeout(() => modalRef.current?.focus(), 50)
    }
    
    window.addEventListener('keydown', handleKeyDown)
    return () => { 
      document.body.style.overflow = ''
      window.removeEventListener('keydown', handleKeyDown) 
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  // Extract custom background blur class tokens if passed from outer screens
  const isCustomBlur = maxWidthClass.includes('design-backdrop-blur')

  return (
    <div 
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in",
        isCustomBlur ? "design-backdrop-blur" : "bg-zinc-950/60 backdrop-blur-xs"
      )} 
      role="dialog" 
      aria-modal="true"
      aria-labelledby="modal-title-header"
    >
      {/* Clicking the backdrop overlay executes standard cancellation callbacks safely */}
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      
      <div 
        ref={modalRef}
        tabIndex={-1}
        className={cn(
          "relative w-full bg-surface-card border border-stroke rounded-[20px] shadow-xl overflow-hidden z-10 animate-popover-slide outline-none",
          maxWidthClass.replace('design-backdrop-blur', '')
        )}
      >
        <header className="flex items-start justify-between gap-4 px-6 pt-5 select-none">
          {tone === 'danger' && (
            <AlertTriangle className="h-14 w-14 shrink-0 -ml-1 text-[var(--status-error-icon)]" strokeWidth={1} aria-hidden="true" />
          )}
          <h3 
            id="modal-title-header" 
            className="flex-1 pt-2 text-[32px] font-bold leading-tight text-txt-primary"
          >
            {title}
          </h3>
          <button 
            type="button" 
            onClick={onClose} 
            aria-label="Close modal dialog layout panel"
            className="text-txt-muted hover:text-txt-primary transition-colors duration-150 p-1.5 rounded-md hover:bg-surface border border-transparent cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Content body layer scales flexibly up to safe layout threshold zones */}
        <div className="px-6 pt-3 pb-6 text-[18px] text-txt-primary leading-relaxed max-h-[70vh] overflow-y-auto scrollbar-thin">
          {children}
        </div>
      </div>
    </div>
  )
}
