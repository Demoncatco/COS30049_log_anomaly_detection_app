import React from 'react'
import { AlertTriangle, AlertCircle, Info } from 'lucide-react'
import { cn } from '../../lib/utils'

interface AlertCardProps {
  /** Human-readable issue description, warnings, or action prompt items */
  children: React.ReactNode
  /** Level of alert severity mapping semantic design tokens */
  variant?: 'info' | 'warning' | 'error'
  /** Raw backend trace text block. Automatically maps newline literals to distinct lines. */
  technicalLog?: string
  /** Structural class utility hooks for macro-grid spacing adjustments */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Icon-driven diagnostic status notification panel.
 * Implements sharp left-side border accents to instantly highlight parameter errors.
 */
export function AlertCard({ children, variant = 'warning', technicalLog, className }: AlertCardProps) {
  const config = {
    info: { 
      icon: Info, 
      style: "border-accent bg-surface-card text-txt-primary" 
    },
    warning: { 
      icon: AlertTriangle, 
      style: "border-[var(--status-warning)] bg-surface-card text-txt-primary" 
    },
    error: { 
      icon: AlertCircle, 
      style: "border-[var(--status-error-line)] bg-[var(--status-error-bg)] text-txt-primary" 
    }
  }

  const activeConfig = config[variant]
  const IconComponent = activeConfig.icon

  return (
    <div 
      className={cn(
        "w-full border border-l-4 border-stroke rounded-r-xl rounded-l-md p-4 animate-fade-in flex flex-col gap-3 transition-colors duration-200 shadow-sm",
        activeConfig.style,
        className
      )}
    >
      <div className="flex items-start gap-3">
        <IconComponent 
          className={cn(
            "h-4 w-4 shrink-0 mt-0.5",
            variant === 'error' && "text-[var(--status-error-icon)]",
            variant === 'warning' && "text-[var(--status-warning)]",
            variant === 'info' && "text-accent"
          )} 
        />
        <div className="text-sm leading-relaxed flex-1 text-txt-primary">
          {children}
        </div>
      </div>

      {technicalLog && (
        <div className="border-t border-stroke/40 pt-2.5">
          <pre className="p-3 bg-surface border border-stroke rounded-lg text-[11px] font-mono text-txt-primary overflow-x-auto select-all leading-normal flex flex-col">
            <code>
              {technicalLog.split('\n').map((line, idx) => (
                <span key={idx} className="block min-h-[1.2rem] break-all whitespace-pre-wrap">
                  {line}
                </span>
              ))}
            </code>
          </pre>
        </div>
      )}
    </div>
  )
}
