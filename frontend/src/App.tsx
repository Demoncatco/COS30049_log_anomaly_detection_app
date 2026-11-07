import { useCallback, useEffect, useState } from 'react'

// Core structural layout wrappers imported directly from the architectural design kit
import { AppLayout, PersistentTabs, Sidebar, type PageId } from './components/layout'

// Aligned file paths pointing directly to the consolidated view modules
import UploadPage from './pages/UploadPage'
import ResultsPage from './pages/ResultsPage'
import MonitorPage from './pages/MonitorPage'
import ChatPage from './pages/ChatPage'

// Local container state definitions and asynchronous API orchestration endpoints
import { getAgentState, setAgentModel, startAgent, stopAgent } from './services/api'
import type { AgentState } from './lib/types'

// Centralized design system token sheets and global input sanitization base layers
import './styles/index.css'

// Runtime zero-rebuild theme toggle context subscription logic hook
import { useTheme } from './hooks/useTheme'

const AGENT_POLL_MS = 4000

export default function App() {
  // Establish current runtime color preferences on a single document tree layer
  const { theme, toggleTheme } = useTheme()

  // Synchronize system navigation states with unified layout router keys
  const [activePage, setActivePage] = useState<PageId>('upload')
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)

  // Bumping this signal token variable tells background tabs to sync records when data deletes
  const [sessionsRefreshSignal, setSessionsRefreshSignal] = useState(0)

  // Inference worker status state cache used to drive continuous sidebar indicator badges
  const [agent, setAgent] = useState<AgentState | null>(null)
  const [isAgentBusy, setIsAgentBusy] = useState(false)

  // Verify container backend status flags continuously on an isolated async interval loop
  useEffect(() => {
    let cancelled = false
    const poll = () =>
      getAgentState().then((state) => {
        if (!cancelled) setAgent(state)
      })
    poll()
    const timer = setInterval(poll, AGENT_POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [])

  // Explicit layout callbacks to protect active routing operations from garbage collection
  const openSession = useCallback((sessionId: string) => {
    setSelectedSessionId(sessionId)
    setActivePage('results')
  }, [])

  const goToUpload = useCallback(() => {
    setSelectedSessionId(null)
    setActivePage('upload')
  }, [])

  const handleToggleAgent = async () => {
    if (!agent) return
    setIsAgentBusy(true)
    setAgent(agent.status === 'running' ? await stopAgent() : await startAgent())
    setIsAgentBusy(false)
  }

  const handleChangeModel = async (model: string) => {
    setAgent(await setAgentModel(model))
  }

  // Compile active workflow views inside an evaluation matrix for the persistent tab manager
  // TODO: Review performance of this tabulation method against usual path routing methods
  const dashboardTabs = [
    {
      id: 'upload',
      content: <UploadPage onOpenSession={openSession} refreshSignal={sessionsRefreshSignal} />
    },
    {
      id: 'results',
      content: (
        <ResultsPage
          sessionId={selectedSessionId}
          onBack={goToUpload}
          onDeleted={() => {
            goToUpload()
            setSessionsRefreshSignal((n) => n + 1)
          }}
        />
      )
    },
    {
      id: 'monitor',
      content: agent ? (
        <MonitorPage
          agent={agent}
          isBusy={isAgentBusy}
          onChangeModel={handleChangeModel}
          onToggleAgent={handleToggleAgent}
          onOpenAlertSession={openSession}
        />
      ) : (
        <div className="p-10 text-lg text-txt-muted flex items-center justify-center h-full w-full">
          <span className="animate-pulse-subtle">Synchronizing container agent status telemetry...</span>
        </div>
      )
    },
    {
      id: 'chat',
      content: <ChatPage refreshSignal={sessionsRefreshSignal} />
    }
  ]

  return (
    /* 
      AppLayout enforces complete horizontal/vertical viewport containment constraints 
      to absorb text parsing token streams and prevent browser window layout shifts.
    */
    <AppLayout>
      <div className="flex h-full w-full bg-surface text-txt-primary transition-colors duration-200">
        
        {/* 
          Left side panel monitors background system status variables continuously 
          while making accessibility switches available across all operational workspaces.
        */}
        <Sidebar
          activePage={activePage}
          onNavigate={setActivePage}
          agentRunning={agent ? agent.status === 'running' : null}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        {/* 
          All panels concurrently remain mounted inside the DOM render tree layer. 
          PersistentTabs intercepts view swaps, toggle-hiding panels using clean layout visibility macros 
          so that active sockets, typed strings, and text selections are never destroyed.
        */}
        <main className="relative h-full min-w-0 flex-1 bg-surface overflow-hidden">
          <PersistentTabs 
            tabs={dashboardTabs} 
            activeTabId={activePage} 
          />
        </main>
        
      </div>
    </AppLayout>
  )
}