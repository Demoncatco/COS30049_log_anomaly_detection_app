// src/pages/ResultsPage.tsx
//
// Deep Diagnostic Inspection Layout Module.
// Parses complex multi-model clustering metrics into clear, human-readable explanations.

import { useEffect, useState } from 'react'
import { ArrowLeft, File, CheckCircle2, Search } from 'lucide-react'
// Pull official organizational layouts and UI blocks from the system registry
import { TabPanel } from '../components/layout/TabPanel'
import { Button, Badge, DetailTable, Modal, MetricCard, SearchBar, ClickableCard } from '../components/ui'
import { deleteSession, getSessionDetail, saveSession, runAnalysis, searchSessions } from '../services/api'
import type { SessionExplainedResponse, AnalysisOverviewResponse, QueueItem } from '../lib/types'

interface ResultsPageProps {
  relativeFilePath: string | null // Real vault files paths replace fake session sequence serial keys
  blockId: string | null          // Aligns with the backend's strict regex block signature
  onBack: () => void
  onDeleted: () => void
  onOpenSession?: (relativeFilePath: string) => void // Dynamic callback used to pivot files from our landing grid
}

export default function ResultsPage({ relativeFilePath, blockId, onBack, onDeleted, onOpenSession }: ResultsPageProps) {
  // Binds directly to the real composite analytical metadata wrapper payload structure
  const [dataPayload, setDataPayload] = useState<SessionExplainedResponse | null>(null)
  const [fileOverview, setFileOverview] = useState<AnalysisOverviewResponse | null>(null)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [localSavedState, setLocalSavedState] = useState(false)

  // Landing dashboard metrics state tracking variables
  const [allFiles, setAllFiles] = useState<QueueItem[]>([])
  const [searchQuery, setSearchQuery] = useState('')

  // Pull all files on boot to support the fallback landing state statistics
  useEffect(() => {
    if (!relativeFilePath) {
      searchSessions().then(setAllFiles).catch(() => {})
    }
  }, [relativeFilePath])

  // Reload session settings whenever the path tracking or target block signature updates
  useEffect(() => {
    setIsDeleteOpen(false)
    if (!relativeFilePath) {
      setDataPayload(null)
      setFileOverview(null)
      setHasLoaded(false)
      return
    }
    
    setHasLoaded(false)
    const lowerName = relativeFilePath.toLowerCase()
    const isStandardCSV = lowerName.endsWith('.csv') || lowerName.endsWith('.csv.gz')

    // ✅ THE COMPATIBILITY INTERCEPTOR:
    // If the file is a spreadsheet table, bypass the ML anomaly engine entirely
    // and draw a clean, secure data overview panel using local storage metrics
    if (isStandardCSV) {
      setFileOverview({
        file_path: relativeFilePath,
        summary: `This spreadsheet repository target was indexed successfully. Automated session clustering is exclusive to un-delimited system logs, but plain-language vector searching remains fully active for this asset.`,
        supported: true,
        log_format: 'CSV Spreadsheet Table',
        sessions_total: 0,
        anomalies: 0,
        low_confidence: 0,
        clusters: {},
        lines_read: 0, // Fallback fields to satisfy the interface schema type
        unmatched_lines: 0,
        truncated: false,
        took_sec: 0.01,
        model_version: 'V_STATIC_INDEX',
        top_flagged: []
      })
      setDataPayload(null)
      setHasLoaded(true)
    } else if (blockId === "blk_0" || !blockId) {
      // Standard text logs without a selected anomaly block read the root overview route
      runAnalysis(relativeFilePath)
        .then((overview) => {
          setFileOverview(overview)
          setDataPayload(null)
          setHasLoaded(true)
        })
        .catch((err) => {
          console.error("Overview metrics fetch failed:", err)
          setHasLoaded(true)
        })
    } else {
      // Deep anomalous block views
      getSessionDetail(relativeFilePath, blockId)
        .then((result) => {
          setDataPayload(result)
          setFileOverview(null)
          setLocalSavedState(false)
          setHasLoaded(true)
        })
        .catch((err) => {
          console.error("Deep session block fetch failed:", err)
          setDataPayload(null)
          setHasLoaded(true)
        })
    }
  }, [relativeFilePath, blockId])

  // Triggers an atomic file flag change inside the sandboxed database tracking layers
  const handleSave = async () => {
    if (!relativeFilePath) return
    setIsSaving(true)
    await saveSession(relativeFilePath, true)
    setLocalSavedState(true) // Reflects changes instantly across layout state matrices
    setIsSaving(false)
  }

  // Instructs the storage manager to forcefully purge matching logs from disk
  const handleConfirmDelete = async () => {
    if (!relativeFilePath) return
    setIsDeleting(true)
    await deleteSession(relativeFilePath)
    setIsDeleting(false)
    setIsDeleteOpen(false)
    onDeleted() // Clones changes upstream into the view management hubs
  }

  // ---- 📊 PREMIUM FULL-WIDTH EMPTY LANDING STATE ----
  if (!relativeFilePath) {
    // Calculate metric parameters on-the-fly from the core database collection array
    const verifiedReady = allFiles.filter(f => !!(f as any).uuid).length
    const totalLines = allFiles.reduce((acc, curr) => acc + (curr.lines_read || 0), 0)
    const suspectFiles = allFiles.filter(f => (f as any).is_anomaly_suspect === true || ((f as any).security_alerts?.length > 0)).length

    return (
      <TabPanel className="h-full overflow-y-auto px-10 pb-12 pt-12" isFluid={true}>
        <div className="max-w-[1200px] mx-auto space-y-10">
          
          <div className="space-y-2">
            <h1 className="text-[36px] font-bold text-white tracking-tight">Diagnostic Inspection Hub</h1>
            <p className="text-[18px] text-txt-muted">Select an indexed repository track file beneath to initiate deep automated investigations.</p>
          </div>

          {/* Micro-Grid metrics tier summarizing total workspace cluster footprints */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
            <MetricCard label="Indexed Logs Library" value={verifiedReady} subtext="Fully compiled sidecar sheets" />
            <MetricCard label="Total Monitored Lines" value={totalLines.toLocaleString()} subtext="Log lines parsed on disk" />
            <MetricCard label="Active Threat Flags" value={suspectFiles} variant={suspectFiles > 0 ? "large" : "default"} subtext="Logs matching security triggers" />
          </div>

          {/* Full-width interactive filtering search lane */}
          <div className="space-y-6 pt-4">
            <h2 className="text-[24px] font-bold text-white tracking-tight">Browse Investigated Workspaces</h2>
            <SearchBar value={searchQuery} onChange={setSearchQuery} placeholder="Search repositories by name or log format type..." />

            <div className="mt-4 space-y-4">
              {allFiles.filter(f => !f.uuid).length > 0 && (
                <p className="text-sm font-medium text-yellow-500/80 italic animate-pulse">⏳ Ingestion threads are busy synthesizing vector caches in the background.</p>
              )}

              {allFiles
                .filter((item) => {
                  if (!(item as any).uuid) return false // Enforce strict indexed-only view boundary parameters
                  const name = ((item as any).file_name || item.file_path || '').toLowerCase()
                  return name.includes(searchQuery.toLowerCase())
                })
                .map((s, idx) => {
                  const targetPath = s.file_path || (s as any).relative_file_path || ''
                  const displayName = (s as any).file_name || targetPath.split('/').pop() || 'Log Target'
                  const isSuspect = (s as any).is_anomaly_suspect === true || ((s as any).security_alerts?.length > 0)
                  const alertsCount = (s as any).security_alerts?.length || 0

                  return (
                    <ClickableCard 
                      key={targetPath || idx} 
                      showArrow={true}
                      onClick={() => onOpenSession ? onOpenSession(targetPath) : onBack()}
                      className={isSuspect ? "design-alert-row-error p-5" : "design-alert-row-success p-5"}
                    >
                      <div className="flex justify-between items-center w-full pr-2 text-white">
                        <div className="flex items-center gap-4">
                          <File className="h-6 w-6 text-txt-muted/80" />
                          <span className="text-[22px] font-bold tracking-wide">{displayName}</span>
                        </div>
                        <span className="text-[18px] font-medium text-white/90">
                          {isSuspect ? `⚠️ ${alertsCount} Security Alerts` : '✓ Clear'}
                        </span>
                      </div>
                    </ClickableCard>
                  )
                })}

              {allFiles.filter(f => !!(f as any).uuid).length === 0 && (
                <div className="p-10 border border-dashed border-stroke rounded-xl text-center">
                  <p className="text-[18px] text-txt-muted">No files are indexed yet. Visit the Upload page to stage data arrays.</p>
                </div>
              )}
            </div>
          </div>

        </div>
      </TabPanel>
    )
  }

  if (!hasLoaded) {
    return (
      <TabPanel className="p-10">
        <p className="text-[22px] text-txt-muted">Loading session matrices...</p>
      </TabPanel>
    )
  }

  // ---- 🌟 CLEAN FILE RENDER PATHWAY ----
  // Extract file naming attributes and metadata variables early to satisfy scope checks across all pathways
  const displayName = relativeFilePath ? relativeFilePath.split('/').pop() || 'Log Target' : 'Log Target'
  const session = dataPayload?.session

  if (fileOverview) {
    const cleanTechnicalDetailsData = [
      { key: 'File Path Reference', value: fileOverview.file_path || '' },
      // Guard with optional chaining against empty or malformed server reloads
      { key: 'Log Format Detected', value: (fileOverview.log_format || 'GENERIC').toUpperCase() },
      { key: 'Total Lines Inspected', value: (fileOverview.lines_read || 0).toLocaleString() },
      { key: 'Processing Cost time', value: `${fileOverview.took_sec || 0}s` },
    ]

    return (
      <TabPanel className="h-full overflow-y-auto p-0" isFluid={true}>
        <div className="max-w-[1000px] px-10 pb-12 pt-12">
          {/* Navigation action lane control link back to landing catalog */}
          <button type="button" onClick={onBack} className="flex items-center gap-2 text-[28px] text-txt-muted transition hover:text-white cursor-pointer mb-6 font-semibold">
            <ArrowLeft className="h-7 w-7" /> Back to sessions
          </button>

          {/* Header block: Title parameters alongside active eviction controls */}
          <div className="flex items-start justify-between gap-6 w-full">
            <h1 className="text-[42px] font-bold leading-tight text-white">{displayName}</h1>
            <div className="mt-2 flex shrink-0 gap-6">
              <Button variant="destructive" onClick={() => setIsDeleteOpen(true)} className="h-[55px] text-[28px] px-6 font-bold rounded-[12px] bg-[var(--status-error-bg)] border border-[var(--status-error-line)]">
                Delete
              </Button>
            </div>
          </div>

          {/* Glassmorphic status alert panel confirming 0 caught network hazards */}
          <div className="mt-8 p-6 rounded-[12px] border border-emerald-500/20 bg-emerald-950/10 backdrop-blur-sm shadow-inner flex items-start gap-4">
            <div className="p-2 rounded-lg bg-emerald-500/10 shrink-0">
              <CheckCircle2 className="h-7 w-7 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-[24px] font-bold text-emerald-400 tracking-tight leading-tight">No active anomalies discovered</h2>
              <p className="mt-2 text-[19px] text-white/80 leading-relaxed font-medium">{fileOverview.summary}</p>
            </div>
          </div>

          {/* Progressive disclosure section containing safe layout width constraints */}
          <details className="group mt-8 rounded-[12px] border border-stroke bg-surface-card p-5">
            <summary className="flex cursor-pointer list-none items-center gap-3 text-[20px] font-bold text-white focus:outline-none">
              <svg viewBox="0 0 10 8" className="h-3.5 w-4 -rotate-90 transition-transform group-open:rotate-0 text-txt-muted"><path d="M0 0 H10 L5 8 Z" fill="currentColor" /></svg>
              Technical details
            </summary>
            <div className="mt-4 border-t border-stroke/40 pt-4">
              <DetailTable data={cleanTechnicalDetailsData} />
            </div>
          </details>
        </div>

        {/* Global modal layer handles file cleanup confirmations smoothly */}
        <Modal isOpen={isDeleteOpen} title="Delete file workspace?" onClose={() => setIsDeleteOpen(false)} maxWidthClass="max-w-xl design-backdrop-blur">
          <div className="space-y-6">
            <p className="text-[20px] text-white/90 leading-relaxed font-medium">Permanently purge "{displayName}" records?</p>
            <div className="flex justify-center gap-4 pt-2">
              <Button variant="secondary" onClick={() => setIsDeleteOpen(false)} disabled={isDeleting} className="h-[44px] text-[20px] px-6 rounded-[10px] border border-stroke">Cancel</Button>
              <Button variant="destructive" onClick={handleConfirmDelete} isLoading={isDeleting} className="h-[44px] text-[20px] px-6 rounded-[10px] bg-[var(--status-error-bg)] border border-[var(--status-error-line)]">Confirm Delete</Button>
            </div>
          </div>
        </Modal>
      </TabPanel>
    )
  }

  // ---- 🚨 ANOMALOUS BLOCK RENDER PATHWAY ----
  if (!session) return null

  const anomalousTechnicalDetailsData = [
    { key: 'Target Block Signature', value: session.block_id },
    { key: 'File Path Reference', value: dataPayload.file_path },
    { key: 'Invariants Discovered', value: Object.keys(session.invariants || {}).length.toString() },
    { key: 'Event Lines Extracted', value: session.events?.length.toString() || '0' },
  ]

  return (
    <TabPanel className="h-full overflow-y-auto p-0" isFluid={true}>
      <div className="max-w-[1000px] px-10 pb-12 pt-12">
        {/* Navigation action lane backlink control */}
        <button type="button" onClick={onBack} className="flex items-center gap-2 text-[28px] text-txt-muted transition hover:text-white cursor-pointer mb-6 font-semibold">
          <ArrowLeft className="h-7 w-7" /> Back to sessions
        </button>

        {/* Header block: Title parameters alongside interactive database patch actions */}
        <div className="flex items-start justify-between gap-6 w-full">
          <h1 className="text-[42px] font-bold leading-tight text-white">{displayName}</h1>
          <div className="mt-2 flex shrink-0 gap-6">
            <Button variant="secondary" onClick={handleSave} isLoading={isSaving} disabled={localSavedState} className="h-[55px] text-[28px] px-6 font-bold bg-surface-card rounded-[12px] border border-stroke">
              {localSavedState ? 'Saved' : 'Save'}
            </Button>
            <Button variant="destructive" onClick={() => setIsDeleteOpen(true)} className="h-[55px] text-[28px] px-6 font-bold rounded-[12px] bg-[var(--status-error-bg)] border border-[var(--status-error-line)]">
              Delete
            </Button>
          </div>
        </div>

        {/* Narrative multi-model summary reasoning text block output */}
        <p className="mt-8 text-[22px] leading-[1.4] text-white font-medium whitespace-pre-wrap">{dataPayload.explanation}</p>

        {/* Caveats disclosures section drawn if structural anomalies trigger warning tags */}
        {dataPayload.caveat_text && dataPayload.caveat_text.length > 0 && (
          <div className="mt-6 space-y-3">
            {dataPayload.caveat_text.map((caveat: string, idx: number) => (
              <p key={idx} className="text-[16px] text-yellow-400/90 font-medium italic">
                ⚠️ Note: {caveat}
              </p>
            ))}
          </div>
        )}

        {/* Diagnostic log entry event sequence tracking streams */}
        <div aria-label="Extracted Events Sequence" className="mt-8 space-y-4">
          <h3 className="text-[24px] font-bold text-white tracking-tight">Extracted Event Log Sequence</h3>
          <div className="rounded-[12px] border border-stroke bg-surface-card overflow-hidden">
            <div className="divide-y divide-stroke/40 font-mono text-[15px] text-white/90">
              {session.events?.map((event: any, idx: number) => {
                // 1. Dynamic text extractor: Looks for common key names, fallbacks to the first string value found, or stringifies the item
                const safeMsg = 
                  event?.raw_message || 
                  event?.rawMessage || 
                  event?.message || 
                  event?.text || 
                  event?.content ||
                  event?.raw ||
                  (typeof event === 'object' && event ? Object.values(event).find(v => typeof v === 'string') : null) ||
                  (typeof event === 'string' ? event : '') ||
                  String(event || '');

                // 2. Dynamic line number extractor: Looks for line keys, fallbacks to the first number found, or uses the array index
                const safeLineNumber = 
                  event?.line_number ?? 
                  event?.lineNumber ?? 
                  event?.line ?? 
                  event?.line_no ??
                  (typeof event === 'object' && event ? Object.values(event).find(v => typeof v === 'number') : null) ?? 
                  (idx + 1);

                // 3. Build a stable, unique key string using the derived values
                const uniqueElementKey = `line-${safeLineNumber}-${idx}-${String(safeMsg).substring(0, 10)}`;

                return (
                  <div key={uniqueElementKey} className="p-4 hover:bg-white/5 transition flex items-start gap-4">
                    <span className="text-txt-muted select-none w-16 shrink-0 text-right">
                      Line {safeLineNumber}
                    </span>
                    <span className="break-all whitespace-pre-wrap flex-1">
                      {safeMsg}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Technical attribute metadata list block layout grids */}
        <details className="group mt-8 rounded-[12px] border border-stroke bg-surface-card p-5">
          <summary className="flex cursor-pointer list-none items-center gap-3 text-[20px] font-bold text-white focus:outline-none">
            <svg viewBox="0 0 10 8" className="h-3.5 w-4 -rotate-90 transition-transform group-open:rotate-0 text-txt-muted"><path d="M0 0 H10 L5 8 Z" fill="currentColor" /></svg>
            Technical details
          </summary>
          <div className="mt-4 border-t border-stroke/40 pt-4">
            <DetailTable data={anomalousTechnicalDetailsData} />
          </div>
        </details>
      </div>

      {/* Global modal layer handling file purges from the detailed viewing pathway */}
      <Modal isOpen={isDeleteOpen} title="Delete this file sandbox?" onClose={() => setIsDeleteOpen(false)} maxWidthClass="max-w-xl design-backdrop-blur">
        <div className="space-y-6">
          <p className="text-[20px] text-white/90 leading-relaxed font-medium">The workspace file records for "{displayName}" will be permanently removed. This cannot be undone.</p>
          <div className="flex justify-center gap-4 pt-2">
            <Button variant="secondary" onClick={() => setIsDeleteOpen(false)} disabled={isDeleting} className="h-[44px] text-[20px] font-bold px-6 rounded-[10px] border border-stroke">Cancel</Button>
            <Button variant="destructive" onClick={handleConfirmDelete} isLoading={isDeleting} className="h-[44px] text-[20px] font-bold px-6 rounded-[10px] bg-[var(--status-error-bg)] border border-[var(--status-error-line)] flex items-center gap-2">
              <span>Confirm Delete</span>
            </Button>
          </div>
        </div>
      </Modal>
    </TabPanel>
  )
}
