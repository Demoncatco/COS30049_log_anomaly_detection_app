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
 * Left sidebar from the Figma design: logo, page links, and the agent status pill right under them.
 * The light/dark switch sits at the bottom, out of the way of the main links.
 */
export function Sidebar({ activePage, onNavigate, agentRunning, theme, onToggleTheme }: SidebarProps) {
  return (
    <aside className="flex h-full w-[280px] shrink-0 flex-col border-r border-stroke px-3 pt-4 pb-5 select-none">
      <div className="mb-8 flex flex-col items-center gap-1">
        <SpinningShieldLogo size={78} />
        <span className="text-[22px] font-bold text-txt-primary">Anomalous</span>
      </div>

      <nav aria-label="Main" className="flex flex-col gap-6">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = id === activePage
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex h-[60px] w-full items-center gap-3 whitespace-nowrap rounded-[18px] px-4 text-left text-[20px] font-bold transition-colors duration-150 cursor-pointer',
                isActive ? 'bg-surface-card text-txt-primary' : 'text-txt-muted hover:bg-surface-card/50 hover:text-txt-primary'
              )}
            >
              <Icon className={cn('h-8 w-8 shrink-0', isActive ? 'text-accent' : 'text-txt-muted')} strokeWidth={1.5} />
              {label}
            </button>
          )
        })}
      </nav>

      {/* Agent status, placed right under the links as in the Figma design so it's always in view */}
      {agentRunning !== null && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            'mt-12 flex h-[60px] items-center gap-3 rounded-[18px] px-5 text-[20px] font-bold',
            agentRunning
              ? 'bg-[var(--status-success-bg)] text-[var(--status-success)]'
              : 'border border-stroke text-txt-muted'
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
