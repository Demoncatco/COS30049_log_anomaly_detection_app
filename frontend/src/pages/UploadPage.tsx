import { useEffect, useState } from 'react'
// Import structural and atomic design system components from the core registry
import { TabPanel } from '../components/layout/TabPanel'
import { Dropzone, SearchBar, TaskQueue, TaskRow, ClickableCard, ProgressBar, ResizableSplitter } from '../components/ui'
import { getQueue, searchSessions, uploadLogFile } from '../services/api'
import type { QueueItem, SessionSummary } from '../lib/types'

interface UploadPageProps {
  onOpenSession: (sessionId: string) => void
  refreshSignal: number
}

const QUEUE_POLL_MS = 1500

export default function UploadPage({ onOpenSession, refreshSignal }: UploadPageProps) {
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [query, setQuery] = useState('')

  // Automatically check the background server queue for log updates on a safe interval timer loop
  useEffect(() => {
    let cancelled = false
    const load = () =>
      getQueue().then((q) => {
        if (!cancelled) setQueue(q)
      })
    load()
    const timer = setInterval(load, QUEUE_POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [])

  // Refresh active user search logs whenever the query string or refresh variable changes
  useEffect(() => {
    searchSessions(query).then(setSessions)
  }, [query, refreshSignal])

  // Safely intercept local user files and transmit them asynchronously to the server memory logs
  const handleFile = async (files: File[]) => {
    if (files.length > 0) {
      const queued = await uploadLogFile(files[0])
      setQueue((prev) => [...prev, queued])
    }
  }

  // 1. Pack the upload file forms and background logs queue neatly into a separate layout node variable block
  const fileUploadColumn = (
    <section aria-label="Upload" className="w-full h-full overflow-y-auto px-10 pb-10 pt-12">
      <h2 className="text-[28px] font-semibold text-txt-muted tracking-tight">Upload a log file</h2>
      
      {/* Universal drop uploader handles specific local plain text/csv type configurations */}
      <div className="mt-3">
        <Dropzone 
          onFilesAccepted={handleFile}
          acceptedMimeTypes={['text/plain', 'text/csv', '.csv']}
          promptMessage="Choose CSV file"
          helperMessage=""
          className="h-[120px] bg-transparent border-stroke text-txt-primary"
        />
      </div>

      <h2 className="mt-16 text-[28px] font-semibold text-txt-muted tracking-tight">Queue</h2>
      
      {/* TaskQueue automatically maps background layout elements sequentially */}
      <TaskQueue count={queue.length} emptyMessage="No files yet. Choose a CSV file above to start.">
        {queue.length > 0 && (
          <div className="mt-3 space-y-5">
            {queue.map((item) => (
              <div key={item.id} className="space-y-2">
                {/* TaskRow clusters individual background processes and active titles */}
                <TaskRow 
                  title={item.fileName} 
                  subtitle={`Processing: ${item.progress}%`}
                  variant={item.progress < 100 ? 'active' : 'completed'}
                />
                {/* ProgressBar runs hardware-accelerated animations alongside background tasks */}
                <ProgressBar progress={item.progress} />
              </div>
            ))}
          </div>
        )}
      </TaskQueue>
    </section>
  )

  // 2. Pack the query string filter controls and matching sessions feed into a secondary layout node variable block
  const searchSessionsColumn = (
    <section aria-label="Search" className="w-full h-full overflow-y-auto px-10 pb-10 pt-12">
      <h2 className="text-[28px] font-semibold text-txt-muted tracking-tight">Search by</h2>
      
      {/* SearchBar keeps standard input controls aligned to same strict height thresholds */}
      <div className="mt-3 custom-search-wrapper">
        <SearchBar 
          value={query}
          onChange={setQuery}
          placeholder="ip,username..."
        />
      </div>

      <h2 className="mt-16 text-[28px] font-semibold text-txt-muted tracking-tight">Matching sessions</h2>
      
      {sessions.length === 0 ? (
        <p className="mt-3 text-[20px] text-txt-muted">No sessions match yet.</p>
      ) : (
        /* ClickableCard delivers easy navigation deep link blocks with interactive hover transitions */
        <div className="mt-3 space-y-5">
          {sessions.map((s) => {
            const hasAnomalies = s.anomalyCount > 0
            return (
              <ClickableCard 
                key={s.id} 
                showArrow={true}
                onClick={() => onOpenSession(s.id)}
                className={hasAnomalies ? "design-alert-row-error" : "design-alert-row-success"}
              >
                <div className="flex justify-between items-center w-full pr-2 text-white">
                  <span className="text-[24px] font-bold">{s.displayName}</span>
                  <span className="text-[20px] text-white/90">
                    {hasAnomalies ? `${s.anomalyCount} anomalies` : 'clear'}
                  </span>
                </div>
              </ClickableCard>
            )
          })}
        </div>
      )}
    </section>
  )

  return (
    // TabPanel stays fluid, acting as a flexible carrier wrapper
    // Bypasses default layout boundaries to let the custom resizable columns fill the entire frame
    <TabPanel isFluid={true} className="p-0 w-full min-h-full flex items-start overflow-hidden">
      <ResizableSplitter 
        leftPanel={fileUploadColumn} 
        rightPanel={searchSessionsColumn}
        initialLeftWidth={50} // Splits screen real estate perfectly down the center by default
        minPercentage={25}    // Safety threshold prevents column clipping on tight resolutions
        maxPercentage={75}    // Upper threshold preserves proportional design balances
      />
    </TabPanel>
  )
}
