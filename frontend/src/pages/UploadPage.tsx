// src/pages/UploadPage.tsx
//
// Workspace File Ingestion & Discovery Page Module.
// Coordinates local disk uploads with asynchronous backend pipeline validation polling queues.

import { useEffect, useState } from 'react'
// Import structural and atomic design system components from the core registry
import { TabPanel } from '../components/layout/TabPanel'
import { Dropzone, SearchBar, TaskQueue, TaskRow, ClickableCard, ProgressBar, ResizableSplitter, Badge } from '../components/ui'
import { searchSessions, uploadLogFile } from '../services/api'
import type { QueueItem } from '../lib/types'

interface UploadPageProps {
  onOpenSession: (relativeFilePath: string) => void
  refreshSignal: number
}

// Background polling frequency (3 seconds) for responsive status updates
const QUEUE_POLL_MS = 3000

export default function UploadPage({ onOpenSession, refreshSignal }: UploadPageProps) {
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [query, setQuery] = useState<string>('')

  // Automatically check the background server logs directory for workspace updates
  useEffect(() => {
    let cancelled = false
    let timerId: number | null = null // Browser-safe numeric tracker type

    const load = () => {
      searchSessions()
        .then((q) => {
          if (!cancelled) setQueue(q)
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
    searchSessions().then(setQueue).catch(() => {})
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
      <h2 className="text-[28px] font-semibold text-txt-muted tracking-tight">Upload a log file</h2>
      
      {/* Universal uploader widget accepts structured network logs and binary archives */}
      <Dropzone 
        onFilesAccepted={handleFile}
        acceptedMimeTypes={[
          'text/plain', 
          'text/csv', 
          'application/x-gzip', 
          'application/gzip', 
          'application/zip', 
          '.csv', 
          '.log', 
          '.gz', 
          '.zip'
        ]}
        promptMessage="Choose Log, CSV, or Archive (.zip, .gz)"
        helperMessage=""
        className="h-[120px] bg-transparent border-stroke text-txt-primary"
      />
      
      <h2 className="mt-16 text-[28px] font-semibold text-txt-muted tracking-tight">Queue</h2>
      
      {/* Displays processing records on disk without reading whole gigabyte files into memory */}
      <TaskQueue count={queue.length} emptyMessage="No log files in pipeline. Choose a log file above to start.">
        {queue.length > 0 && (
          <div className="mt-3 space-y-5">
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
                <div className="h-4 w-4 border-2 border-[var(--status-success)] border-t-transparent rounded-full animate-spin" />
              );

              if (isFullyIndexed || item?.status === 'indexed' || item?.status === 'unchanged') {
                progressValue = 100;
                subtitleStatusMessage = "Analysis Complete (Indexed)";
                rowVariant = 'completed';
                customIndicatorNode = (
                  <svg className="h-5 w-5 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                );
              } else if (item?.status === 'queued') {
                progressValue = 15;
                subtitleStatusMessage = "Staged in database queue...";
                rowVariant = 'default';
                customIndicatorNode = (
                  <div className="h-2 w-2 rounded-full bg-txt-muted animate-pulse" />
                );
              }

              const elementKey = targetPath || `queue-item-idx-${idx}`;

              return (
                <div key={elementKey} className="space-y-2">
                  <TaskRow 
                    title={fileName} 
                    subtitle={subtitleStatusMessage}
                    variant={rowVariant}
                    statusIndicator={customIndicatorNode}
                  />
                  <ProgressBar progress={progressValue} />
                </div>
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
      <h2 className="text-[28px] font-semibold text-txt-muted tracking-tight">Search by</h2>
      
      <div className="mt-3 custom-search-wrapper">
        <SearchBar 
          value={query}
          onChange={(q: string) => setQuery(q)}
          placeholder="ip, username, or error keyword..."
        />
      </div>

      <h2 className="mt-16 text-[28px] font-semibold text-txt-muted tracking-tight">Matching sessions</h2>
      
      {/* Verify container size against authentic indexed records only */}
      {queue.filter(item => (item as any).file_name && (item as any).uuid !== null && (item as any).uuid !== undefined).length === 0 ? (
        <p className="mt-3 text-[20px] text-txt-muted">No sessions ready for review.</p>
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
              const isSuspect = (s as any).is_anomaly_suspect === true || ((s as any).security_alerts?.length > 0);
              const alertsCount = (s as any).security_alerts?.length || 0;
              const elementKey = targetPath || `search-session-idx-${idx}`;

              return (
                <ClickableCard 
                  key={elementKey} 
                  showArrow={true}
                  onClick={() => onOpenSession(targetPath)}
                  className={isSuspect ? "design-alert-row-error" : "design-alert-row-success"}
                >
                  <div className="flex justify-between items-center w-full pr-2 text-white">
                    <span className="text-[24px] font-bold">{displayName}</span>
                    <span className="text-[20px] text-white/90">
                      {isSuspect ? `${alertsCount} flags` : 'clear'}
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
    <TabPanel isFluid={true} className="p-0 w-full min-h-full flex items-start overflow-hidden">
      <ResizableSplitter 
        leftPanel={fileUploadColumn} 
        rightPanel={searchSessionsColumn}
        initialLeftWidth={50} 
        minPercentage={25}    
        maxPercentage={75}    
      />
    </TabPanel>
  )
}
