import type { ComponentType } from 'react'
import { Share, Folder, Monitor, MessageSquare, Lightbulb, Sun, Moon } from 'lucide-react'
import { SpinningShieldLogo } from '../ui/BrandLogo'
import { cn } from '../../lib/utils'

export type PageId = 'upload' | 'results' | 'monitor' | 'chat'

const NAV_ITEMS: { id: PageId; label: string; icon: ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { id: 'upload', label: 'Upload & search', icon: Share },
  { id: 'results', label: 'Results', icon: Folder },
  { id: 'monitor', label: 'Monitor', icon: Monitor },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
]

interface SidebarProps {
  activePage: PageId
  onNavigate: (page: PageId) => void
  agentRunning: boolean | null // null while the first status check is still loading
  /** Which theme is showing now */
  theme: 'light' | 'dark'
  /** Switches between light and dark mode */
  onToggleTheme: () => void
}

/**
 * COMPONENT SUMMARY:
 * Persistent left-hand workspace sidebar control menu.
 * Houses core application routing switches, localized process state indicators, and global theme toggles.
 * Below the md breakpoint it collapses to a 72px icon rail (labels move into aria-label and
 * title) so pages keep enough width on a phone-sized screen.
 */
export function Sidebar({ activePage, onNavigate, agentRunning, theme, onToggleTheme }: SidebarProps) {
  return (
    <aside className="flex h-full w-[72px] md:w-[280px] shrink-0 flex-col border-r border-stroke bg-surface-card/10 px-2 md:px-4 py-6 select-none justify-between">
      
      {/* Upper Brand Indicator Layer */}
      <div className="space-y-8">
        <div className="flex flex-col items-center gap-1.5 pt-2">
          <div className="hidden md:block"><SpinningShieldLogo size={78} /></div>
          <div className="md:hidden"><SpinningShieldLogo size={40} /></div>
          <span className="hidden md:inline text-xl font-bold tracking-tight text-txt-primary">Anomalous</span>
        </div>

        {/* Core Workspace Routing Grid Navigation Links */}
        <nav aria-label="Main system workflow navigation" className="flex flex-col gap-2.5">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = id === activePage
            
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={label}
                title={label}
                className={cn(
                  "flex h-[56px] items-center justify-center md:justify-start gap-3.5 whitespace-nowrap rounded-xl px-0 md:px-4 text-left text-base font-semibold transition-all duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-accent w-full",
                  isActive 
                    ? "bg-surface-card text-txt-primary font-bold shadow-xs" 
                    : "text-txt-muted hover:bg-surface-card/40 hover:text-txt-primary"
                )}
              >
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0 transition-colors duration-150", 
                    isActive ? "text-accent" : "text-txt-muted group-hover:text-txt-primary"
                  )}
                  strokeWidth={2}
                />
                <span className="hidden md:inline">{label}</span>
              </button>
            )
          })}
        </nav>
      </div>

      {/* Lower Dashboard Operations Status Controls Footers */}
      <div className="space-y-4">
        
        {/* Real-time Container Agent Activity Telemetry Pill */}
        {agentRunning !== null && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              "flex h-[52px] items-center justify-center md:justify-start gap-3.5 rounded-xl px-0 md:px-4 text-sm font-semibold border transition-all duration-200 shadow-xs select-none",
              agentRunning 
                ? "bg-badge-success-bg border-[var(--status-success-line)] text-[var(--status-success)]" 
                : "bg-surface-card border-stroke text-txt-muted"
            )}
          >
            <Lightbulb 
              className={cn(
                "h-5 w-5 shrink-0 transition-colors", 
                agentRunning ? "animate-pulse-subtle text-[var(--status-success)]" : "text-txt-muted"
              )} 
              strokeWidth={2} 
            />
            <span className="sr-only md:not-sr-only">{agentRunning ? 'Agent running' : 'Agent idle'}</span>
          </div>
        )}

        {/* Multi-variant Runtime Theme Switch Control Node */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Toggle to ${theme === 'dark' ? 'light' : 'dark'} mode accessibility configuration`}
          className="flex h-[52px] items-center justify-center md:justify-start gap-3.5 rounded-xl px-0 md:px-4 text-sm font-semibold border border-stroke bg-surface-card hover:border-border-hover text-txt-primary transition-all duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-accent w-full select-none"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-5 w-5 text-txt-muted" strokeWidth={2} aria-hidden="true" />
              <span className="hidden md:inline">Switch to Light mode</span>
            </>
          ) : (
            <>
              <Moon className="h-5 w-5 text-txt-muted" strokeWidth={2} aria-hidden="true" />
              <span className="hidden md:inline">Switch to Dark mode</span>
            </>
          )}
        >
          <Lightbulb className={cn('h-8 w-8 shrink-0', agentRunning && 'animate-pulse-subtle')} strokeWidth={1.5} aria-hidden="true" />
          {agentRunning ? 'Agent running' : 'Agent idle'}
        </div>
      )}

      {/* Light/dark switch, pushed to the bottom of the sidebar */}
      <button
        type="button"
        onClick={onToggleTheme}
        className="mt-auto flex h-[52px] w-full items-center gap-3 rounded-[18px] border border-stroke px-5 text-[17px] font-semibold text-txt-primary transition-colors duration-150 hover:bg-surface-card/50 cursor-pointer"
      >
        {theme === 'dark' ? (
          <Sun className="h-6 w-6 shrink-0 text-txt-muted" strokeWidth={1.5} aria-hidden="true" />
        ) : (
          <Moon className="h-6 w-6 shrink-0 text-txt-muted" strokeWidth={1.5} aria-hidden="true" />
        )}
        {theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      </button>
    </aside>
  )
}