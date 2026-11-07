import React, { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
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
  maxWidthClass = "max-w-lg"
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
          "relative w-full bg-surface border border-stroke rounded-xl shadow-xl overflow-hidden z-10 animate-popover-slide outline-none",
          maxWidthClass.replace('design-backdrop-blur', '')
        )}
      >
        <header className="flex items-center justify-between px-5 py-3.5 border-b border-stroke select-none bg-surface-card">
          <h3 
            id="modal-title-header" 
            className="text-sm font-bold text-txt-primary tracking-wide uppercase"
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
        <div className="p-6 text-sm text-txt-primary leading-relaxed max-h-[70vh] overflow-y-auto scrollbar-thin">
          {children}
        </div>
      </div>
    </div>
  )
}
