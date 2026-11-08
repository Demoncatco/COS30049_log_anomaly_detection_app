import { useCallback, useState } from 'react'

// Core structural layout wrappers imported directly from the architectural design kit
import { AppLayout, PersistentTabs, Sidebar, type PageId } from './components/layout'

// Aligned file paths pointing directly to the consolidated view modules
import UploadPage from './pages/UploadPage'
import ResultsPage from './pages/ResultsPage'
import MonitorPage from './pages/MonitorPage'
import ChatPage from './pages/ChatPage'
import StartingPage from './pages/StartingPage'

// Model switching (kept for a future settings panel)
import { setAgentModel } from './services/api'

// Gathers backend status, current file and recent results for the Monitor page and sidebar
import { useAgentMonitor } from './hooks/useAgentMonitor'

// Holds the app on a "Starting Anomalous" page until the backend answers
import { useBackendReady } from './hooks/useBackendReady'

// Centralized design system token sheets and global input sanitization base layers
import './styles/index.css'

// Runtime zero-rebuild theme toggle context subscription logic hook
import { useTheme } from './hooks/useTheme'

export default function App() {
  // Establish current runtime color preferences on a single document tree layer
  const { theme, toggleTheme } = useTheme()

  // Wait for the backend before showing the pages, so their first requests don't fail
  const { ready: backendReady, waitedSec } = useBackendReady()

  // Synchronize system navigation states with unified layout router keys
  const [activePage, setActivePage] = useState<PageId>('upload')
  
  // Real layout file pathways used to isolate active records
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)

  // Bumping this signal tells the other tabs to reload their file lists (after an upload finishes indexing, or a delete)
  const [sessionsRefreshSignal, setSessionsRefreshSignal] = useState(0)

  // Backend status, current file and recent results. Re-checks straight away when a file is deleted.
  // fileChecks is shared with the Upload page so both pages show the same anomaly result for a file.
  const { agent, isBusy: isAgentBusy, toggleAgent: handleToggleAgent, fileChecks } = useAgentMonitor(sessionsRefreshSignal)

  // Explicit layout callbacks to protect active routing operations from garbage collection
  const openSession = useCallback((relativeFilePath: string) => {
    // Opening a file always lands on its overview (summary, charts and session table).
    // The results page now loads its own data
    setSelectedFilePath(relativeFilePath)
    setSelectedBlockId(null)
    setActivePage('results')
  }, [])

  // A file finished indexing (or was removed): tell the other tabs to reload their file lists
  const handleIndexedFilesChange = useCallback(() => {
    setSessionsRefreshSignal((n) => n + 1)
  }, [])

  const goToUpload = useCallback(() => {
    setSelectedFilePath(null)
    setSelectedBlockId(null)
    setActivePage('upload')
  }, [])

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
      content: (
        <UploadPage
          onOpenSession={openSession}
          refreshSignal={sessionsRefreshSignal}
          fileChecks={fileChecks}
          onIndexedFilesChange={handleIndexedFilesChange}
        />
      )
    },
    {
      id: 'results',
      content: (
        <ResultsPage
          relativeFilePath={selectedFilePath}
          blockId={selectedBlockId}
          onOpenSession={openSession} // lets files listed on the Results landing page open directly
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
          <span className="animate-pulse-subtle">Checking Anomalous's status...</span>
        </div>
      )
    },
    {
      id: 'chat',
      content: <ChatPage refreshSignal={sessionsRefreshSignal} />
    }
  ]

  // Every hook above has run, so it's safe to return early here
  if (!backendReady) return <StartingPage waitedSec={waitedSec} />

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