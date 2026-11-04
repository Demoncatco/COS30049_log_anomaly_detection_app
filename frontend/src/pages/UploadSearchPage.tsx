import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { CsvPicker, ProgressRow, SectionLabel, SessionRow } from '../components/anomalous'
import { getQueue, searchSessions, uploadLogFile } from '../services/anomalousApi'
import type { QueueItem, SessionSummary } from '../lib/types'

interface UploadSearchPageProps {
  onOpenSession: (sessionId: string) => void
  // Pages stay mounted when you switch tabs, so this page would otherwise
  // never re-fetch its session list. App.tsx bumps this number whenever a
  // session is deleted, which makes the list below refresh.
  refreshSignal: number
}

const QUEUE_POLL_MS = 1500

// Page 1 of the Figma design: two columns side by side, split by a divider.
// Left = upload + queue (system state), right = search + sessions (user query).
export default function UploadSearchPage({ onOpenSession, refreshSignal }: UploadSearchPageProps) {
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [query, setQuery] = useState('')

  // Keep the queue's progress bars moving while files are parsed.
  // TODO(api): swap polling for a websocket/SSE stream if the backend adds one.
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

  useEffect(() => {
    searchSessions(query).then(setSessions)
  }, [query, refreshSignal])

  const handleFile = async (file: File) => {
    const queued = await uploadLogFile(file)
    setQueue((prev) => [...prev, queued])
  }

  return (
    <div className="grid h-full grid-cols-2">
      {/* Left column: upload + queue */}
      <section aria-label="Upload" className="h-full min-w-0 overflow-y-auto border-r border-[var(--an-line)] px-10 pb-10 pt-12">
        <SectionLabel>Upload a log file</SectionLabel>
        <div className="mt-3">
          <CsvPicker onFile={handleFile} />
        </div>

        <SectionLabel className="mt-16">Queue</SectionLabel>
        {queue.length === 0 ? (
          <p className="mt-3 text-[20px] text-[var(--an-muted)]">No files yet. Choose a CSV file above to start.</p>
        ) : (
          <ul className="mt-3 space-y-5">
            {queue.map((item) => (
              <li key={item.id}>
                <ProgressRow label={item.fileName} progress={item.progress} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Right column: search + matching sessions */}
      <section aria-label="Search" className="h-full min-w-0 overflow-y-auto px-10 pb-10 pt-12">
        <label htmlFor="session-search">
          <SectionLabel>Search by</SectionLabel>
        </label>
        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-8 w-8 -translate-y-1/2 text-[var(--an-muted)]"
            strokeWidth={1.25}
            aria-hidden="true"
          />
          <input
            id="session-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ip,username..."
            className="h-[57px] w-full rounded-[12px] bg-[var(--an-raised)] pl-16 pr-4 text-[24px] text-white placeholder:text-[var(--an-muted)] focus:outline-2 focus:outline-offset-2 focus:outline-[var(--an-blue)]"
          />
        </div>

        <SectionLabel className="mt-16">Matching sessions</SectionLabel>
        {sessions.length === 0 ? (
          <p className="mt-3 text-[20px] text-[var(--an-muted)]">No sessions match yet.</p>
        ) : (
          <ul className="mt-3 space-y-5">
            {sessions.map((s) => (
              <li key={s.id}>
                <SessionRow name={s.displayName} anomalyCount={s.anomalyCount} onClick={() => onOpenSession(s.id)} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
