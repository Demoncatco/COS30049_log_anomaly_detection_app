// src/pages/UploadPage.tsx
//
// Workspace File Ingestion & Discovery Page Module.
// Coordinates local disk uploads with asynchronous backend pipeline validation polling queues.

import { useEffect, useRef, useState } from 'react'
// Import structural and atomic design system components from the core registry
import { TabPanel } from '../components/layout/TabPanel'
import { Dropzone, SearchBar, TaskQueue, TaskRow, ClickableCard, ResizableSplitter } from '../components/ui'
import { searchSessions, uploadLogFile } from '../services/api'
import type { QueueItem } from '../lib/types'
import type { FileCheck } from '../hooks/useAgentMonitor'

interface UploadPageProps {
  onOpenSession: (relativeFilePath: string) => void
  refreshSignal: number
  // Anomaly result for each file (same as the Monitor page), keyed by file path
  fileChecks?: Record<string, FileCheck>
  // Called when a file finishes indexing (or disappears), so other tabs can reload their file lists
  onIndexedFilesChange?: () => void
}

// Lets long file names wrap after "_" or "." (e.g. "raw_simulated_" / "hdfs.log") instead of mid-word
function withLineBreaks(name: string) {
  return name.split(/(?<=[_.])/).map((part, i) => (
    <span key={i}>{part}<wbr /></span>
  ))
}

// Decides a session row's colour and wording from the anomaly check.
// Red or green only for a real result; anything not checked gets a neutral row, so it is never wrongly "Clear".
function describeCheck(check: FileCheck | undefined, filePath: string): { tone: 'flag' | 'clear' | 'neutral'; text: string } {
  if (check?.kind === 'checked') {
    if (check.anomalies > 0) {
      return { tone: 'flag', text: `${check.anomalies} ${check.anomalies === 1 ? 'anomaly' : 'anomalies'}` }
    }
    return { tone: 'clear', text: 'Clear' }
  }
  if (check?.kind === 'checking') return { tone: 'neutral', text: 'Checking...' }
  if (check?.kind === 'unsupported') return { tone: 'neutral', text: 'Not supported yet' }
  if (check?.kind === 'failed') return { tone: 'neutral', text: "Couldn't check" }
  if (/\.csv(\.gz)?$/i.test(filePath)) return { tone: 'neutral', text: 'Not checked' } // the models don't read CSV files
  return { tone: 'neutral', text: 'Waiting to be checked' }
}

// Background polling frequency (3 seconds) for responsive status updates
const QUEUE_POLL_MS = 3000

export default function UploadPage({ onOpenSession, refreshSignal, fileChecks = {}, onIndexedFilesChange }: UploadPageProps) {
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [query, setQuery] = useState<string>('')

  // Which files were fully indexed at the last poll, so we only notify when that set actually changes
  const indexedSignature = useRef<string | null>(null)
  const onIndexedChangeRef = useRef(onIndexedFilesChange)
  onIndexedChangeRef.current = onIndexedFilesChange

  // The Upload page polls every few seconds even when hidden, so it is the one place that notices
  // a new upload finishing. Other tabs (Chat's "Ask about" list) only reload when told to.
  const noteIndexedFiles = (list: QueueItem[], notify = true) => {
    const signature = list
      .filter((f) => f.uuid !== null && f.uuid !== undefined)
      .map((f) => `${f.file_path || (f as any).relative_file_path || ''}:${f.uuid}`)
      .sort()
      .join('|')
    const previous = indexedSignature.current
    indexedSignature.current = signature
    if (notify && previous !== null && previous !== signature) onIndexedChangeRef.current?.()
  }

  // Automatically check the background server logs directory for workspace updates
  useEffect(() => {
    let cancelled = false
    let timerId: number | null = null // Browser-safe numeric tracker type

    const load = () => {
      searchSessions()
        .then((q) => {
          if (cancelled) return
          setQueue(q)
          noteIndexedFiles(q)
        })
        .catch((err) => {
          console.warn("Backend server connection dropped. Halting file upload polling matrix.", err)
          if (timerId !== null) {
            clearInterval(timerId) // Stops background loops instantly if server goes offline
            timerId = null
          }
        })
    }

    load()
    timerId = window.setInterval(load, QUEUE_POLL_MS)

    return () => {
      cancelled = true
      if (timerId !== null) {
        clearInterval(timerId)
      }
    }
  }, [query])

  // Explicitly sync the workspace whenever a file is uploaded or deleted upstream
  useEffect(() => {
    // Another tab already knows about this change, so just record it (no need to notify back)
    searchSessions()
      .then((q) => {
        setQueue(q)
        noteIndexedFiles(q, false)
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSignal])

  // Intercepts locally dragged/selected user text logs and commits them to disk securely
  const handleFile = async (files: File[]) => {
    if (files.length > 0) {
      try {
        const queued = await uploadLogFile(files)
        // Optimistically add item to layout queue before the next polling tick matches it on disk
        setQueue((prev) => {
          const targetKey = queued.file_path || (queued as any).relative_file_path || (queued as any).filePath || '';
          const exists = prev.some(item => (item.file_path || (item as any).relative_file_path || (item as any).filePath) === targetKey);
          return exists ? prev : [...prev, queued];
        })
      } catch (err) {
        console.error("Failed to commit target log stream to disk sandbox:", err)
      }
    }
  };

  // 1. LEFT SIDEBAR: Handles uploading raw logs and tracking file status updates
  const fileUploadColumn = (
    <section aria-label="Upload" className="w-full h-full overflow-y-auto px-10 pb-10 pt-12">
      <h2 className="text-[28px] leading-tight text-txt-muted">Upload a log file</h2>
      
      {/* Only the file types the backend can read today (.zip and .gz are not supported yet) */}
      <div className="mt-3">
        <Dropzone 
          variant="prominent"
          onFilesAccepted={handleFile}
          acceptedMimeTypes={['text/plain', 'text/csv', '.log', '.csv', '.txt']}
          promptMessage="Choose log file"
          helperMessage=".log, .csv or .txt"
        />
      </div>
      
      <h2 className="mt-16 text-[28px] leading-tight text-txt-muted">Queue</h2>
      
      {/* Each row fills with navy as the file is processed (Figma design) */}
      <TaskQueue variant="plain" className="mt-3" count={queue.length} emptyMessage="No files yet. Choose a log file above to start.">
        {queue.length > 0 && (
          <div className="space-y-5">
            {queue.map((item, idx) => {
              const targetPath = item?.file_path || (item as any)?.relative_file_path || (item as any)?.filePath || '';
              const fileName = (item as any)?.file_name || targetPath.split('/').pop() || 'Processing log...';
              
              // A file is complete only if it comes from the server list (has file_name) AND its uuid is not null
              const isFrontendPlaceholder = !(item as any)?.file_name;
              const hasServerSidecar = (item as any)?.uuid !== null && (item as any)?.uuid !== undefined;
              const isFullyIndexed = !isFrontendPlaceholder && hasServerSidecar;

              let progressValue = 65;
              let subtitleStatusMessage = "Analyzing file layout stream & generating vectors...";
              let rowVariant: 'default' | 'active' | 'completed' = 'active';
              let customIndicatorNode = (
                <div className="h-6 w-6 border-2 border-txt-primary border-t-transparent rounded-full animate-spin" aria-hidden="true" />
              );

              if (isFullyIndexed || item?.status === 'indexed' || item?.status === 'unchanged') {
                progressValue = 100;
                subtitleStatusMessage = "Analysis Complete (Indexed)";
                rowVariant = 'completed';
                customIndicatorNode = (
                  <svg className="h-7 w-7 text-txt-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                );
              } else if (item?.status === 'queued') {
                progressValue = 15;
                subtitleStatusMessage = "Staged in database queue...";
                rowVariant = 'default';
                customIndicatorNode = (
                  <div className="h-2.5 w-2.5 rounded-full bg-txt-muted animate-pulse" aria-hidden="true" />
                );
              }

              const elementKey = targetPath || `queue-item-idx-${idx}`;

              return (
                <TaskRow 
                  key={elementKey}
                  title={fileName} 
                  subtitle={subtitleStatusMessage}
                  variant={rowVariant}
                  statusIndicator={customIndicatorNode}
                  progress={progressValue}
                />
              );
            })}
          </div>
        )}
      </TaskQueue>
    </section>
  )

  // 2. RIGHT SIDEBAR: Filtering panels and navigation triggers for processing results
  const searchSessionsColumn = (
    <section aria-label="Search" className="w-full h-full overflow-y-auto px-10 pb-10 pt-12">
      <h2 className="text-[28px] leading-tight text-txt-muted">Search by</h2>
      
      {/* The list below filters by file name, so the hint says exactly that */}
      <div className="mt-3">
        <SearchBar 
          size="large"
          value={query}
          onChange={(q: string) => setQuery(q)}
          placeholder="Search by file name..."
        />
      </div>

      <h2 className="mt-16 text-[28px] leading-tight text-txt-muted">Matching sessions</h2>
      
      {/* Verify container size against authentic indexed records only */}
      {queue.filter(item => (item as any).file_name && (item as any).uuid !== null && (item as any).uuid !== undefined).length === 0 ? (
        <p className="mt-3 text-[20px] text-txt-muted">No sessions ready yet. Uploaded files appear here once they are processed.</p>
      ) : (
        <div className="mt-3 space-y-5">
          {queue
            .filter((item) => {
              // Filter out frontend tokens and files whose sidecars haven't been compiled yet
              const isFrontendPlaceholder = !(item as any)?.file_name;
              const hasServerSidecar = (item as any)?.uuid !== null && (item as any)?.uuid !== undefined;
              if (isFrontendPlaceholder || !hasServerSidecar) return false;
              
              const targetPath = item?.file_path || (item as any)?.relative_file_path || '';
              const name = ((item as any)?.file_name || targetPath.split('/').pop() || '').toLowerCase();
              return name.includes(query.toLowerCase());
            })
            .map((s, idx) => {
              const targetPath = s.file_path || (s as any).relative_file_path || '';
              const displayName = (s as any).file_name || targetPath.split('/').pop() || 'Log Target';
              const { tone, text } = describeCheck(fileChecks[targetPath], targetPath);
              const elementKey = targetPath || `search-session-idx-${idx}`;
              const rowStyle =
                tone === 'flag' ? 'design-alert-row-error'
                : tone === 'clear' ? 'design-alert-row-success'
                : 'rounded-[12px] border border-stroke bg-transparent hover:bg-surface-card/50';

              return (
                // Red = anomalies found, green = checked and clear, outlined = not checked (with the reason).
                // The words on the right mean colour is never the only signal.
                <ClickableCard 
                  key={elementKey} 
                  showArrow={true}
                  onClick={() => onOpenSession(targetPath)}
                  className={`min-h-[65px] px-4 py-2 ${rowStyle}`}
                >
                  <div className="flex justify-between items-center gap-4 w-full">
                    {/* Long names wrap onto a second line instead of being cut off, so every file stays identifiable */}
                    <span className="min-w-0 text-[20px] font-bold leading-tight whitespace-normal break-words">{withLineBreaks(displayName)}</span>
                    <span className={`text-[18px] shrink-0 ${tone === 'neutral' ? 'text-txt-muted' : 'opacity-90'}`}>
                      {text}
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
    // Full-height page so each column scrolls on its own and the divider reaches the bottom
    <TabPanel isFluid={true} className="p-0 h-full">
      <ResizableSplitter 
        className="h-full"
        leftPanel={fileUploadColumn} 
        rightPanel={searchSessionsColumn}
        initialLeftWidth={50} 
        minPercentage={25}    
        maxPercentage={75}    
      />
    </TabPanel>
  )
}