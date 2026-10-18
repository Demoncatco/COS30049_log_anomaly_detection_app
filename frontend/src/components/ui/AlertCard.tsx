import React from 'react'
import { AlertTriangle, AlertCircle, Info } from 'lucide-react'
import { cn } from '../../lib/utils'

interface AlertCardProps {
  children: React.ReactNode
  variant?: 'info' | 'warning' | 'error'
  technicalLog?: string
}

/**
 * COMPONENT SUMMARY:
 * Dedicated warning module isolating system faults or parameter alerts.
 * Uses adaptive theme variables to keep status text readable in light or dark backgrounds.
 */
export function AlertCard({ children, variant = 'warning', technicalLog }: AlertCardProps) {
  const config = {
    info: { icon: Info, style: "border-blue-500 bg-blue-950/10 text-[color:var(--status-info)]" },
    warning: { icon: AlertTriangle, style: "border-amber-500 bg-amber-950/10 text-[color:var(--status-warning)]" },
    error: { icon: AlertCircle, style: "border-red-500 bg-badge-error-bg text-[color:var(--status-error)]" }
  }

  const activeConfig = config[variant]
  const IconComponent = activeConfig.icon

  return (
    <div className={cn("w-full border border-l-4 border-stroke rounded-r-xl rounded-l-md p-4 animate-fade-in flex flex-col gap-3", activeConfig.style)}>
      <div className="flex items-start gap-3">
        <IconComponent className="h-4 w-4 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed flex-1 text-txt-primary">
          {children}
        </div>
      </div>

      {technicalLog && (
        <div className="border-t border-stroke/40 pt-2.5">
          <pre className="p-3 bg-zinc-900 border border-stroke rounded-lg text-[10px] font-mono text-zinc-100 overflow-x-auto select-all leading-normal flex flex-col">
            <code>
              {technicalLog.split('\\n').map((line, idx) => (
                <span key={idx} className="block min-h-[1rem]">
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
