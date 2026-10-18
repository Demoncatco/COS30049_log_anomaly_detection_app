import React from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '../../lib/utils'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Structural aesthetic layout mode preset */
  variant?: 'primary' | 'secondary' | 'destructive' | 'link'
  /** Injects an execution spinner state and locks interface inputs smoothly */
  isLoading?: boolean
}

/**
 * COMPONENT SUMMARY:
 * Consolidates layout buttons. Leverages active scale transformations
 * (`active:scale-[0.98]`) to avoid standard layout pixel-shifting anomalies.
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
  
  // Injects explicit layout controls to lock child items tightly on a single row
  const baseStyles = "inline-flex items-center justify-center gap-2 text-xs font-medium rounded-lg transition duration-150 active:scale-[0.98] outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 disabled:opacity-40 disabled:pointer-events-none select-none h-9 px-4 cursor-pointer whitespace-nowrap shrink-0"
  
  const variants = {
    primary: "bg-txt-primary text-surface hover:opacity-90 shadow-sm",
    secondary: "bg-surface border border-stroke text-txt-primary hover:border-stroke-hover hover:bg-surface-card",
    destructive: "bg-badge-error-bg border-red-900/20 text-[color:var(--status-error)] hover:bg-red-500/10",
    link: "text-txt-muted hover:text-txt-primary border-b border-transparent hover:border-stroke-hover active:scale-100 rounded-none px-0 h-auto"
  }

  return (
    <button type={type} disabled={isDisabled} className={cn(baseStyles, variants[variant], className)} {...props}>
      {isLoading && <Loader2 className="h-3 w-3 animate-spin text-current shrink-0" />}
      <span className="flex items-center justify-center gap-1.5 h-full w-full pointer-events-none">
        {children}
      </span>
    </button>
  )
}
