import { useCallback, useEffect, useState, type ReactNode } from 'react'

import { Sidebar, type PageId } from './components/anomalous'
import UploadSearchPage from './pages/UploadSearchPage'
import ResultsPage from './pages/ResultsPage'
import MonitorPage from './pages/MonitorPage'
import ChatPage from './pages/ChatPage'

import { getAgentState, setAgentModel, startAgent, stopAgent } from './services/anomalousApi'
import type { AgentState } from './lib/types'
import './styles/anomalous.css'

const AGENT_POLL_MS = 4000

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('upload')
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)

  // Every page stays mounted (see the page container below), so pages that
  // list sessions would never re-fetch on their own. Bumping this number
  // after a delete tells Upload & search and Chat to refresh their lists.
  const [sessionsRefreshSignal, setSessionsRefreshSignal] = useState(0)

  // Agent state lives here, not in MonitorPage, because the sidebar's agent
  // pill needs it on every page (visibility of system status).
  const [agent, setAgent] = useState<AgentState | null>(null)
  const [isAgentBusy, setIsAgentBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    const poll = () =>
      getAgentState().then((state) => {
        if (!cancelled) setAgent(state)
      })
    poll()
    // TODO(api): replace polling with a websocket/SSE subscription if the backend adds one.
    const timer = setInterval(poll, AGENT_POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [])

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

  const pages: Record<PageId, ReactNode> = {
    upload: <UploadSearchPage onOpenSession={openSession} refreshSignal={sessionsRefreshSignal} />,
    results: (
      <ResultsPage
        sessionId={selectedSessionId}
        onBack={goToUpload}
        onDeleted={() => {
          goToUpload()
          setSessionsRefreshSignal((n) => n + 1)
        }}
      />
    ),
    monitor: agent ? (
      <MonitorPage
        agent={agent}
        isBusy={isAgentBusy}
        onChangeModel={handleChangeModel}
        onToggleAgent={handleToggleAgent}
        onOpenAlertSession={openSession}
      />
    ) : (
      <p className="p-10 text-[22px] text-[var(--an-text-2)]">Loading agent status...</p>
    ),
    chat: <ChatPage refreshSignal={sessionsRefreshSignal} />,
  }

  return (
    <div className="anomalous-app flex h-screen w-screen overflow-hidden">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        agentRunning={agent ? agent.status === 'running' : null}
      />

      {/* All pages stay mounted and are only hidden, so a chat answer that is
          still streaming, or a half-typed search, survives switching pages. */}
      <main className="relative h-full min-w-0 flex-1">
        {(Object.keys(pages) as PageId[]).map((id) => (
          <div key={id} className={id === activePage ? 'h-full' : 'hidden'}>
            {pages[id]}
          </div>
        ))}
      </main>
    </div>
  )
}
