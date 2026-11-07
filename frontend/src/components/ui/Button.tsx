import React from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '../../lib/utils'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Controls structural appearance using central theme color palettes */
  variant?: 'primary' | 'secondary' | 'destructive' | 'link'
  /** Injects an asynchronous spinning loader and freezes actions safely during processing loops */
  isLoading?: boolean
}

/**
 * COMPONENT SUMMARY:
 * Multi-variant design click control node.
 * Wraps labels and icons uniformly on a single horizontal row, integrating hardware-friendly micro-press scales.
 */
export function Button({ 
  children, 
  variant = 'primary', 
  isLoading = false, 
  className, 
  disabled, 
  type = 'button', 
  ...props 
}: ButtonProps) {
  const isDisabled = disabled || isLoading
  
  // Base configuration decouples hardcoded height and maps global focus rings
  const baseStyles = cn(
    "inline-flex items-center justify-center gap-2 text-xs font-semibold rounded-lg select-none whitespace-nowrap shrink-0 cursor-pointer",
    "py-2 px-4 min-h-[36px]",
    "transition-all duration-150 active:scale-[0.98]",
    "disabled:opacity-40 disabled:pointer-events-none"
  )
  
  const variants = {
    primary: "bg-txt-primary text-surface hover:opacity-90 shadow-sm",
    secondary: "bg-surface border border-stroke text-txt-primary hover:border-stroke-hover hover:bg-surface-card",
    destructive: "bg-[var(--status-error-bg)] border border-[var(--status-error-line)] text-[var(--status-error)] hover:bg-[var(--status-error-soft)] hover:border-[var(--status-error-icon)]",
    link: "text-txt-muted hover:text-txt-primary border-b border-transparent hover:border-stroke-hover active:scale-100 rounded-none p-0 min-h-0 h-auto"
  }

  return (
    <button 
      type={type} 
      disabled={isDisabled} 
      className={cn(baseStyles, variants[variant], className)} 
      {...props}
    >
      {isLoading && (
        <Loader2 
          className="h-3.5 w-3.5 animate-spin text-current shrink-0" 
          aria-hidden="true" 
        />
      )}
      <span className="flex items-center justify-center gap-1.5 pointer-events-none">
        {children}
      </span>
    </button>
  )
}
