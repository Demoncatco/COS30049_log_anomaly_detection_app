// DEPRECIATED!
// ALL FUNCTIONALITY WAS INTEGRATED INTO:
// src/components/layout and src/components/ui
// CHECK docs/ComponentRegistry.md FOR OVERVIEW
// This file became src/components/layout/Sidebar.tsx

import type { ComponentType } from 'react'
import { Share, Folder, Monitor, MessageSquare, Lightbulb } from 'lucide-react'
import { ShieldLogo } from './ShieldLogo'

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
  agentRunning: boolean | null // null while the first status check is loading
}

// Persistent left sidebar from the Figma design. The agent pill is repeated
// here (as well as on the Monitor page) so the user can always see whether
// the agent is working, whichever page they are on.
export function Sidebar({ activePage, onNavigate, agentRunning }: SidebarProps) {
  return (
    <aside className="flex h-full w-[280px] shrink-0 flex-col border-r border-[var(--an-line)] px-3 pt-4">
      <div className="mb-8 flex flex-col items-center gap-1">
        <ShieldLogo size={78} />
        <span className="text-[22px] font-bold">Anomalous</span>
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
              className={`flex h-[60px] items-center gap-3 whitespace-nowrap rounded-[18px] px-4 text-left text-[20px] font-bold transition focus-visible:outline-2 focus-visible:outline-[var(--an-blue)] ${
                isActive ? 'bg-[var(--an-raised)] text-white' : 'text-[var(--an-text-2)] hover:bg-white/5'
              }`}
            >
              <Icon
                className={`h-8 w-8 shrink-0 ${isActive ? 'text-[var(--an-blue)]' : 'text-[var(--an-text-2)]'}`}
                strokeWidth={1.5}
              />
              {label}
            </button>
          )
        })}
      </nav>

      {agentRunning !== null && (
        <div
          role="status"
          aria-live="polite"
          className="mt-14 flex h-[60px] items-center gap-3 rounded-[18px] bg-[var(--an-green)] px-5 text-[20px] font-bold text-[var(--an-green-text)]"
        >
          <Lightbulb className={`h-8 w-8 shrink-0 ${agentRunning ? 'animate-pulse' : ''}`} strokeWidth={1.5} />
          {agentRunning ? 'Agent running' : 'Agent idle'}
        </div>
      )}
    </aside>
  )
}
