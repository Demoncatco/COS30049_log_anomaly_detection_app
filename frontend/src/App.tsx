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

// Reduce infrastructure telemetry polling frequency to 15 seconds
const AGENT_POLL_MS = 15000

export default function App() {
  // Establish current runtime color preferences on a single document tree layer
  const { theme, toggleTheme } = useTheme()

  // Synchronize system navigation states with unified layout router keys
  const [activePage, setActivePage] = useState<PageId>('upload')
  
  // Real layout file pathways used to isolate active records
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)

  // Bumping this signal token variable tells background tabs to sync records when data deletes
  const [sessionsRefreshSignal, setSessionsRefreshSignal] = useState(0)

  // Inference worker status state cache used to drive continuous sidebar indicator badges
  const [agent, setAgent] = useState<AgentState | null>(null)
  const [isAgentBusy, setIsAgentBusy] = useState(false)

  // Verify container backend status flags continuously on an isolated async interval loop
  useEffect(() => {
    let cancelled = false
    let timerId: number | null = null; // Browser-safe numeric tracker type

    const poll = () => {
      getAgentState()
        .then((health) => {
          if (cancelled) return
          
          const structuredState: AgentState = {
            status: health.status === 'ready' ? 'running' : 'idle',
            model: health.router_model || 'GGUF Router Pool',
            availableModels: [
              { value: 'router', label: `Router: ${health.router_model}` },
              { value: 'parser', label: `Parser: ${health.parser_model}` }
            ],
            processorUse: health.vector_store === 'ready' ? 'Moderate' : 'Low',
            memoryUse: health.indexer === 'ready' ? 'Moderate' : 'Low',
            recentAlerts: []
          }
          setAgent(structuredState)
        })
        .catch((err) => {
          console.warn("FastAPI gateway is offline. De-escalating telemetry loops.", err)
          if (timerId !== null) {
            clearInterval(timerId) // Gracefully clear interval loops when the server is turned off
          }
        })
    }

    poll()
    timerId = window.setInterval(poll, AGENT_POLL_MS)

    return () => {
      cancelled = true
      if (timerId !== null) clearInterval(timerId)
    }
  }, [])

  // Explicit layout callbacks to protect active routing operations from garbage collection
  const openSession = useCallback(async (relativeFilePath: string) => {
    setSelectedFilePath(relativeFilePath)
    
    const lowerName = relativeFilePath.toLowerCase()
    const isStandardCSV = lowerName.endsWith('.csv') || lowerName.endsWith('.csv.gz')
    
    // If the chosen asset is a table spreadsheet, skip the backend analysis endpoint entirely
    // to prevent Pydantic rejections, and immediately assign the safe default token string
    if (isStandardCSV) {
      setSelectedBlockId("blk_0")
    } else {
      try {
        const { runAnalysis } = await import('./services/api')
        const summaryData = await runAnalysis(relativeFilePath)
        
        // Extract index 0 from the array pool to find the block_id property securely
        if (summaryData && summaryData.top_flagged && summaryData.top_flagged.length > 0) {
          setSelectedBlockId(summaryData.top_flagged[0].block_id) 
        } else {
          setSelectedBlockId("blk_0") // Clear files fall back to the safe regex token mapping
        }
      } catch (err) {
        console.error("Failed to automatically initialize target block overview matrices:", err)
        setSelectedBlockId("blk_0")
      }
    }
    
    setActivePage('results')
  }, [])

  const goToUpload = useCallback(() => {
    setSelectedFilePath(null)
    setSelectedBlockId(null)
    setActivePage('upload')
  }, [])

  const handleToggleAgent = async () => {
    if (!agent) return
    setIsAgentBusy(true)
    // Run simple legacy toggle fallback wrapper streams cleanly
    const fallbackResult = agent.status === 'running' ? await stopAgent() : await startAgent();
    setAgent((prev) => prev ? { ...prev, status: fallbackResult.status === 'ready' ? 'running' : 'idle' } : null);
    setIsAgentBusy(false)
  }

  const handleChangeModel = async (modelPath: string) => {
    // Triggers hot-swapping down into our central gateway routing weights
    const result = await setAgentModel('router', modelPath)
    if (result.status === 'success') {
      setSessionsRefreshSignal((n) => n + 1)
    }
  }

  // Compile active workflow views inside an evaluation matrix for the persistent tab manager
  const dashboardTabs = [
    {
      id: 'upload',
      content: <UploadPage onOpenSession={openSession} refreshSignal={sessionsRefreshSignal} />
    },
    {
      id: 'results',
      content: (
        <ResultsPage
          relativeFilePath={selectedFilePath}
          blockId={selectedBlockId}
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
