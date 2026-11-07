// src/pages/ResultsPage.tsx
//
// Deep Diagnostic Inspection Layout Module.
// Parses complex multi-model clustering metrics into clear, human-readable explanations.
//
// The page has three views. With no file chosen it lists indexed files. With a file chosen it
// shows the overview: the backend's summary, two charts (score distribution and anomaly
// patterns) and a paged table of every session with its anomaly score. Choosing a session
// opens its detail view, with the verdict and confidence first, then the explanation and the
// event sequence with the N-gram model's first unexpected step highlighted.

import { useEffect, useState } from 'react'
import { ArrowLeft, File, CheckCircle2, AlertTriangle, ChevronLeft, ChevronRight, Info, RotateCw, Flag } from 'lucide-react'
// Pull official organizational layouts and UI blocks from the system registry
import { TabPanel } from '../components/layout/TabPanel'
import { Button, Badge, DetailTable, Modal, MetricCard, SearchBar, ClickableCard, ScoreHistogram, PatternBarChart } from '../components/ui'
import { deleteSession, getSessionDetail, saveSession, runAnalysis, searchSessions, listSessions } from '../services/api'
import type { SessionExplainedResponse, AnalysisOverviewResponse, QueueItem, SessionPageResponse } from '../lib/types'
import { describeEvent, ERROR_EVENTS, PATTERN_DESCRIPTIONS } from '../lib/eventLabels'

interface ResultsPageProps {
  relativeFilePath: string | null // Real vault files paths replace fake session sequence serial keys
  blockId: string | null          // Aligns with the backend's strict regex block signature
  onBack: () => void
  onDeleted: () => void
  onOpenSession?: (relativeFilePath: string) => void // Dynamic callback used to pivot files from our landing grid
}

const PAGE_SIZE = 25
const FLAG_THRESHOLD = 0.5 // Random Forest probability at which the backend flags a session

// Shared Tailwind strings so every view uses the same type scale and spacing
const H1 = 'text-3xl sm:text-[42px] font-bold leading-tight text-txt-display break-all'
const H2 = 'text-xl sm:text-[24px] font-bold text-txt-display tracking-tight'
const CARD = 'rounded-[12px] border border-stroke bg-surface-card p-5 sm:p-6'
const BACK_LINK = 'flex items-center gap-2 text-lg sm:text-[22px] text-txt-muted transition hover:text-txt-display cursor-pointer mb-6 font-semibold rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'

/** Groups repeated events ("E5 E5 E5") into runs so long sessions stay readable. */
function toRuns(events: string[]) {
  const runs: { event: string; start: number; count: number }[] = []
  events.forEach((e, i) => {
    const last = runs[runs.length - 1]
    if (last && last.event === e) last.count += 1
    else runs.push({ event: e, start: i, count: 1 })
  })
  return runs
}

/** Horizontal score bar with the flagging threshold marked, used in the table and the detail view. */
function ScoreBar({ score, large = false }: { score: number; large?: boolean }) {
  const flagged = score >= FLAG_THRESHOLD
  return (
    <div className={`relative w-full rounded-full bg-surface border border-stroke/40 ${large ? 'h-4' : 'h-2'}`} aria-hidden="true">
      <div
        className="h-full rounded-full"
        style={{ width: `${Math.max(score * 100, 2)}%`, background: flagged ? 'var(--status-error-icon)' : 'var(--color-accent-blue)' }}
      />
      <div className="absolute top-[-3px] bottom-[-3px] w-[2px] bg-[var(--status-warning)]" style={{ left: `${FLAG_THRESHOLD * 100}%` }} />
    </div>
  )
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

  // Overview, session table and detail view state
  const [overviewError, setOverviewError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)         // Bumped by "Try again" buttons
  const [activeBlock, setActiveBlock] = useState<string | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [sessionPage, setSessionPage] = useState<SessionPageResponse | null>(null)
  const [flaggedOnly, setFlaggedOnly] = useState(true)
  const [pageOffset, setPageOffset] = useState(0)
  const [listLoading, setListLoading] = useState(false)
  const [listError, setListError] = useState<string | null>(null)

  // Pull all files on boot to support the fallback landing state statistics
  useEffect(() => {
    if (!relativeFilePath) {
      searchSessions().then(setAllFiles).catch(() => {})
    }
  }, [relativeFilePath])

  // A new file (or a block chosen elsewhere, such as a Monitor alert) resets the views
  useEffect(() => {
    setIsDeleteOpen(false)
    setActiveBlock(blockId && blockId !== 'blk_0' ? blockId : null)
    setPageOffset(0)
    setSessionPage(null)
    setLocalSavedState(false)
  }, [relativeFilePath, blockId])

  // Load the file overview (summary, counts, chart data)
  useEffect(() => {
    if (!relativeFilePath) {
      setDataPayload(null)
      setFileOverview(null)
      setHasLoaded(false)
      return
    }
    let cancelled = false
    setHasLoaded(false)
    setOverviewError(null)
    const lowerName = relativeFilePath.toLowerCase()
    const isStandardCSV = lowerName.endsWith('.csv') || lowerName.endsWith('.csv.gz')

    // ✅ THE COMPATIBILITY INTERCEPTOR:
    // If the file is a spreadsheet table, bypass the ML anomaly engine entirely
    // and draw a clean, secure data overview panel using local storage metrics
    if (isStandardCSV) {
      setFileOverview({
        file_path: relativeFilePath,
        summary: `This spreadsheet repository target was indexed successfully. Automated session clustering is exclusive to un-delimited system logs, but plain-language vector searching remains fully active for this asset.`,
        supported: false,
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
      setHasLoaded(true)
      return
    }

    runAnalysis(relativeFilePath)
      .then((overview) => {
        if (cancelled) return
        setFileOverview(overview)
        setFlaggedOnly(overview.anomalies > 0) // Open on the flagged sessions when there are any
        setHasLoaded(true)
      })
      .catch((err: Error) => {
        if (cancelled) return
        setFileOverview(null)
        setOverviewError(err.message || 'The analysis could not be run.')
        setHasLoaded(true)
      })
    return () => { cancelled = true }
  }, [relativeFilePath, reloadToken])

  // Load one page of the session table whenever the filter or page changes
  useEffect(() => {
    if (!relativeFilePath || !fileOverview?.supported || fileOverview.sessions_total === 0) return
    let cancelled = false
    setListLoading(true)
    setListError(null)
    listSessions(relativeFilePath, flaggedOnly, pageOffset, PAGE_SIZE)
      .then((page) => { if (!cancelled) setSessionPage(page) })
      .catch((err: Error) => { if (!cancelled) setListError(err.message) })
      .finally(() => { if (!cancelled) setListLoading(false) })
    return () => { cancelled = true }
  }, [relativeFilePath, fileOverview, flaggedOnly, pageOffset])

  // Deep anomalous block views
  useEffect(() => {
    if (!relativeFilePath || !activeBlock) {
      setDataPayload(null)
      return
    }
    let cancelled = false
    setDetailLoading(true)
    setDetailError(null)
    getSessionDetail(relativeFilePath, activeBlock)
      .then((result) => { if (!cancelled) setDataPayload(result) })
      .catch((err: Error) => {
        if (cancelled) return
        console.error("Deep session block fetch failed:", err)
        setDataPayload(null)
        setDetailError(err.message)
      })
      .finally(() => { if (!cancelled) setDetailLoading(false) })
    return () => { cancelled = true }
  }, [relativeFilePath, activeBlock, reloadToken])

  // Triggers an atomic file flag change inside the sandboxed database tracking layers
  const handleSave = async () => {
    if (!relativeFilePath) return
    setIsSaving(true)
    try {
      await saveSession(relativeFilePath, true)
      setLocalSavedState(true) // Reflects changes instantly across layout state matrices
    } finally {
      setIsSaving(false)
    }
  }

  // Instructs the storage manager to forcefully purge matching logs from disk
  const handleConfirmDelete = async () => {
    if (!relativeFilePath) return
    setIsDeleting(true)
    try {
      await deleteSession(relativeFilePath)
      setIsDeleteOpen(false)
      onDeleted() // Clones changes upstream into the view management hubs
    } finally {
      setIsDeleting(false)
    }
  }

  // ---- 📊 PREMIUM FULL-WIDTH EMPTY LANDING STATE ----
  if (!relativeFilePath) {
    // Calculate metric parameters on-the-fly from the core database collection array
    const verifiedReady = allFiles.filter(f => !!(f as any).uuid).length
    const totalLines = allFiles.reduce((acc, curr) => acc + (curr.lines_read || 0), 0)
    const suspectFiles = allFiles.filter(f => (f as any).is_anomaly_suspect === true || ((f as any).security_alerts?.length > 0)).length

    return (
      <TabPanel className="h-full overflow-y-auto px-4 sm:px-10 pb-12 pt-8 sm:pt-12" isFluid={true}>
        <div className="max-w-[1200px] mx-auto space-y-10">

          <div className="space-y-2">
            <h1 className={H1}>Diagnostic Inspection Hub</h1>
            <p className="text-base sm:text-[18px] text-txt-muted">Select an indexed log file below to see its sessions, anomaly scores and findings.</p>
          </div>

          {/* Micro-Grid metrics tier summarizing total workspace cluster footprints */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
            <MetricCard label="Indexed Logs Library" value={verifiedReady} subtext="Fully compiled sidecar sheets" />
            <MetricCard label="Total Monitored Lines" value={totalLines.toLocaleString()} subtext="Log lines parsed on disk" />
            <MetricCard label="Active Threat Flags" value={suspectFiles} variant={suspectFiles > 0 ? "large" : "default"} subtext="Logs matching security triggers" />
          </div>

          {/* Full-width interactive filtering search lane */}
          <div className="space-y-6 pt-4">
            <h2 className={H2}>Browse Investigated Workspaces</h2>
            <SearchBar value={searchQuery} onChange={setSearchQuery} placeholder="Search repositories by name or log format type..." />

            <div className="mt-4 space-y-4">
              {allFiles.filter(f => !f.uuid).length > 0 && (
                <p className="text-sm font-medium text-[var(--status-warning)] italic animate-pulse">⏳ Ingestion threads are busy synthesizing vector caches in the background.</p>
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
                      <div className="flex flex-wrap justify-between items-center gap-2 w-full pr-2 text-txt-display">
                        <div className="flex items-center gap-4 min-w-0">
                          <File className="h-6 w-6 text-txt-muted/80 shrink-0" />
                          <span className="text-lg sm:text-[22px] font-bold tracking-wide break-all">{displayName}</span>
                        </div>
                        <span className="text-base sm:text-[18px] font-medium">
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

  // Extract file naming attributes and metadata variables early to satisfy scope checks across all pathways
  const displayName = relativeFilePath.split('/').pop() || 'Log Target'

  const errorPanel = (message: string) => (
    <div role="alert" className={`${CARD} mt-6 border-[var(--status-error-line)] flex flex-col sm:flex-row sm:items-center gap-4`}>
      <AlertTriangle className="h-7 w-7 text-[var(--status-error-icon)] shrink-0" aria-hidden="true" />
      <p className="flex-1 text-base sm:text-lg text-txt-primary">{message}</p>
      <Button variant="secondary" onClick={() => setReloadToken((n) => n + 1)} className="flex items-center gap-2">
        <RotateCw className="h-4 w-4" aria-hidden="true" /> Try again
      </Button>
    </div>
  )

  // ---- 🚨 SESSION DETAIL VIEW ----
  if (activeBlock) {
    const session = dataPayload?.session
    const backToOverview = (
      <button type="button" onClick={() => setActiveBlock(null)} className={BACK_LINK}>
        <ArrowLeft className="h-6 w-6" aria-hidden="true" /> Back to all sessions in {displayName}
      </button>
    )

    if (detailLoading || (!session && !detailError)) {
      return (
        <TabPanel className="h-full overflow-y-auto px-4 sm:px-10 pt-8 sm:pt-12" isFluid={true}>
          {backToOverview}
          <p className="text-lg sm:text-[22px] text-txt-muted animate-pulse" role="status">Loading session {activeBlock}…</p>
        </TabPanel>
      )
    }
    if (!session || !dataPayload) {
      return (
        <TabPanel className="h-full overflow-y-auto px-4 sm:px-10 pt-8 sm:pt-12" isFluid={true}>
          {backToOverview}
          {errorPanel(detailError || 'This session could not be loaded.')}
        </TabPanel>
      )
    }

    const confidence = session.flagged ? session.score : 1 - session.score
    const surprise = session.first_surprise
    const runs = toRuns(session.events)
    const surpriseAtEnd = surprise && surprise.event === '</s>'
    const missingSteps = Object.entries(session.invariants || {}).filter(([, v]) => v > 0)

    const anomalousTechnicalDetailsData = [
      { key: 'Target Block Signature', value: session.block_id },
      { key: 'File Path Reference', value: dataPayload.file_path },
      { key: 'Anomaly score (Random Forest)', value: session.score.toFixed(3) },
      { key: 'N-gram model (normal-only)', value: session.ngram_flag ? 'Also found it unusual' : 'Nothing unusual found' },
      { key: 'Anomaly pattern (KMeans)', value: session.cluster_name ?? 'Not flagged' },
      { key: 'Events / duration', value: `${session.num_events} events over ${session.duration_sec} s` },
      { key: 'Error events', value: session.error_events },
      { key: 'Log lines', value: `${session.first_line.toLocaleString()} to ${session.last_line.toLocaleString()}` },
      { key: 'First / last timestamp', value: `${session.first_timestamp || '—'} / ${session.last_timestamp || '—'}` },
      { key: 'Invariants Discovered', value: missingSteps.length ? missingSteps.map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join('; ') : 'None missing' },
    ]

    return (
      <TabPanel className="h-full overflow-y-auto p-0" isFluid={true}>
        <div className="max-w-[1000px] px-4 sm:px-10 pb-12 pt-8 sm:pt-12">
          {backToOverview}

          <p className="text-sm sm:text-base text-txt-muted">Session (HDFS block) from {displayName}</p>
          <h1 className={H1}>{session.block_id}</h1>

          {/* The result is the most prominent element: verdict, score and confidence */}
          <section
            aria-label="Detection result"
            className={`${CARD} mt-6 ${session.flagged ? 'border-[var(--status-error-line)] bg-[var(--status-error-bg)]/30' : 'border-[var(--status-success-line)] bg-[var(--status-success-bg)]/30'}`}
          >
            <div className="flex flex-col md:flex-row md:items-center gap-6">
              <div className="flex items-center gap-4 flex-1">
                {session.flagged
                  ? <AlertTriangle className="h-12 w-12 text-[var(--status-error-icon)] shrink-0" aria-hidden="true" />
                  : <CheckCircle2 className="h-12 w-12 text-[var(--status-success)] shrink-0" aria-hidden="true" />}
                <div>
                  <p className="text-2xl sm:text-[34px] font-bold text-txt-display leading-tight">
                    {session.flagged ? 'Looks unusual' : 'Looks normal'}
                  </p>
                  <p className="text-base sm:text-lg text-txt-primary mt-1">
                    Model confidence <span className="font-bold">{Math.round(confidence * 100)}%</span>
                  </p>
                </div>
              </div>
              <div className="md:w-[320px] space-y-2">
                <div className="flex justify-between text-sm text-txt-muted">
                  <span>Anomaly score</span>
                  <span className="text-2xl font-bold text-txt-display tabular-nums">{session.score.toFixed(2)}</span>
                </div>
                <ScoreBar score={session.score} large />
                <p className="text-xs text-txt-muted">Sessions at or above {FLAG_THRESHOLD} (yellow mark) are flagged.</p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              {session.cluster_name && <Badge variant="error">Pattern: {session.cluster_name}</Badge>}
              <Badge variant={session.ngram_flag ? 'warning' : 'neutral'}>
                {session.ngram_flag ? 'Second model (N-gram) agrees' : 'Second model (N-gram) saw nothing unusual'}
              </Badge>
              {session.caveats.length > 0 && <Badge variant="warning">Lower confidence</Badge>}
            </div>
          </section>

          {/* Narrative multi-model summary reasoning text block output */}
          <section aria-labelledby="explain-heading" className="mt-8">
            <h2 id="explain-heading" className={H2}>What happened</h2>
            <p className="mt-3 text-base sm:text-[19px] leading-relaxed text-txt-primary whitespace-pre-wrap">{dataPayload.explanation}</p>
          </section>

          {/* Caveats disclosures section drawn if structural anomalies trigger warning tags */}
          {dataPayload.caveat_text && dataPayload.caveat_text.length > 0 && (
            <div className="mt-6 space-y-3">
              {dataPayload.caveat_text.map((caveat: string, idx: number) => (
                <p key={idx} className="flex gap-2 text-[16px] text-[var(--status-warning)] font-medium">
                  <Info className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" /> <span>Note: {caveat}</span>
                </p>
              ))}
            </div>
          )}

          {/* Event sequence, with repeated steps grouped and the first unexpected step marked */}
          <section aria-labelledby="events-heading" className="mt-8 space-y-4">
            <h2 id="events-heading" className={H2}>Event sequence</h2>
            <p className="text-sm text-txt-muted">
              Each row is one step in this block's life, in order. Error events are marked, and the row the N-gram model found most surprising is highlighted.
            </p>
            <ol className="rounded-[12px] border border-stroke bg-surface-card overflow-hidden divide-y divide-stroke/40">
              {runs.map((run) => {
                const isSurprise = !!surprise && !surpriseAtEnd && surprise.position >= run.start && surprise.position < run.start + run.count
                const isError = ERROR_EVENTS.has(run.event)
                const steps = run.count > 1 ? `Steps ${run.start + 1}–${run.start + run.count}` : `Step ${run.start + 1}`
                return (
                  <li key={run.start} className={`p-4 flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4 ${isSurprise ? 'bg-[var(--status-warning)]/15 border-l-4 border-[var(--status-warning)]' : ''}`}>
                    <span className="text-txt-muted text-sm sm:w-28 shrink-0 tabular-nums">{steps}</span>
                    <div className="flex-1">
                      <span className="font-mono text-sm text-txt-muted mr-2">{run.event}</span>
                      <span className="text-base text-txt-primary">{describeEvent(run.event)}</span>
                      {run.count > 1 && <span className="ml-2 text-sm font-semibold text-txt-muted">×{run.count}</span>}
                      {isError && (
                        <span className="ml-3 inline-flex items-center gap-1 text-sm font-semibold text-[var(--status-error)]">
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" /> error event
                        </span>
                      )}
                      {isSurprise && surprise && (
                        <p className="mt-2 text-sm text-[var(--status-warning)] font-medium">
                          First unexpected step. Normal sessions usually continue with {surprise.expected.slice(0, 3).map((e) => `${describeEvent(e)} (${e})`).join(', ') || 'something not seen in training'}.
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
              {surpriseAtEnd && surprise && (
                <li className="p-4 bg-[var(--status-warning)]/15 border-l-4 border-[var(--status-warning)]">
                  <p className="text-base text-txt-primary font-semibold">Session ends here</p>
                  <p className="mt-1 text-sm text-[var(--status-warning)] font-medium">
                    The N-gram model did not expect the session to stop. Normal sessions usually continue with {surprise.expected.slice(0, 3).map((e) => `${describeEvent(e)} (${e})`).join(', ') || 'more steps'}.
                  </p>
                </li>
              )}
            </ol>
            {session.events_truncated && (
              <p className="text-sm text-txt-muted">Only the first 200 events are shown.</p>
            )}
          </section>

          {/* Technical attribute metadata list block layout grids */}
          <details className="group mt-8 rounded-[12px] border border-stroke bg-surface-card p-5">
            <summary className="flex cursor-pointer list-none items-center gap-3 text-[20px] font-bold text-txt-display rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              <svg viewBox="0 0 10 8" className="h-3.5 w-4 -rotate-90 transition-transform group-open:rotate-0 text-txt-muted" aria-hidden="true"><path d="M0 0 H10 L5 8 Z" fill="currentColor" /></svg>
              Technical details
            </summary>
            <div className="mt-4 border-t border-stroke/40 pt-4 overflow-x-auto">
              <DetailTable data={anomalousTechnicalDetailsData} />
            </div>
          </details>
        </div>
      </TabPanel>
    )
  }

  // ---- 🌟 FILE OVERVIEW ----
  const backToFiles = (
    <button type="button" onClick={onBack} className={BACK_LINK}>
      <ArrowLeft className="h-6 w-6" aria-hidden="true" /> Back to files
    </button>
  )

  if (!hasLoaded) {
    return (
      <TabPanel className="h-full overflow-y-auto px-4 sm:px-10 pt-8 sm:pt-12" isFluid={true}>
        {backToFiles}
        <p className="text-lg sm:text-[22px] text-txt-muted animate-pulse" role="status">Running the detection models on {displayName}…</p>
      </TabPanel>
    )
  }

  if (!fileOverview) {
    return (
      <TabPanel className="h-full overflow-y-auto px-4 sm:px-10 pt-8 sm:pt-12" isFluid={true}>
        {backToFiles}
        <h1 className={H1}>{displayName}</h1>
        {errorPanel(overviewError || 'The analysis could not be run.')}
      </TabPanel>
    )
  }

  const hasAnomalies = fileOverview.supported && fileOverview.anomalies > 0
  const cleanTechnicalDetailsData = [
    { key: 'File Path Reference', value: fileOverview.file_path || '' },
    // Guard with optional chaining against empty or malformed server reloads
    { key: 'Log Format Detected', value: (fileOverview.log_format || 'GENERIC').toUpperCase() },
    { key: 'Total Lines Inspected', value: (fileOverview.lines_read || 0).toLocaleString() },
    { key: 'Lines not matching a template', value: (fileOverview.unmatched_lines || 0).toLocaleString() },
    { key: 'Processing Cost time', value: `${fileOverview.took_sec || 0}s` },
    { key: 'Model version', value: fileOverview.model_version },
  ]

  return (
    <TabPanel className="h-full overflow-y-auto p-0" isFluid={true}>
      <div className="max-w-[1100px] px-4 sm:px-10 pb-12 pt-8 sm:pt-12">
        {/* Navigation action lane control link back to landing catalog */}
        {backToFiles}

        {/* Header block: Title parameters alongside active eviction controls */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 w-full">
          <h1 className={H1}>{displayName}</h1>
          <div className="flex shrink-0 gap-3">
            <Button variant="secondary" onClick={handleSave} isLoading={isSaving} disabled={localSavedState} className="flex items-center gap-2">
              <Flag className="h-4 w-4" aria-hidden="true" /> {localSavedState ? 'Flagged for review' : 'Flag for review'}
            </Button>
            <Button variant="destructive" onClick={() => setIsDeleteOpen(true)} className="bg-[var(--status-error-bg)] border border-[var(--status-error-line)]">
              Delete file
            </Button>
          </div>
        </div>

        {/* Overall summary, coloured and iconed by outcome so it never relies on colour alone */}
        <div
          className={`${CARD} mt-6 flex items-start gap-4 ${!fileOverview.supported ? '' : hasAnomalies ? 'border-[var(--status-error-line)] bg-[var(--status-error-bg)]/30' : 'border-[var(--status-success-line)] bg-[var(--status-success-bg)]/30'}`}
        >
          {!fileOverview.supported
            ? <Info className="h-8 w-8 text-txt-muted shrink-0" aria-hidden="true" />
            : hasAnomalies
              ? <AlertTriangle className="h-8 w-8 text-[var(--status-error-icon)] shrink-0" aria-hidden="true" />
              : <CheckCircle2 className="h-8 w-8 text-[var(--status-success)] shrink-0" aria-hidden="true" />}
          <div>
            <h2 className="text-xl sm:text-[26px] font-bold text-txt-display leading-tight">
              {!fileOverview.supported
                ? 'Session analysis is not available for this file'
                : hasAnomalies
                  ? `${fileOverview.anomalies.toLocaleString()} unusual session${fileOverview.anomalies === 1 ? '' : 's'} found`
                  : 'No unusual sessions found'}
            </h2>
            <p className="mt-2 text-base sm:text-[19px] text-txt-primary leading-relaxed">{fileOverview.summary}</p>
          </div>
        </div>

        {fileOverview.supported && fileOverview.sessions_total > 0 && (
          <>
            <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard label="Sessions" value={fileOverview.sessions_total.toLocaleString()} subtext="HDFS blocks checked" />
              <MetricCard label="Flagged" value={fileOverview.anomalies.toLocaleString()} subtext={`${((fileOverview.anomalies / fileOverview.sessions_total) * 100).toFixed(1)}% of sessions`} />
              <MetricCard label="Cautions" value={fileOverview.low_confidence.toLocaleString()} subtext="Flagged, lower confidence" />
              <MetricCard label="Lines read" value={fileOverview.lines_read.toLocaleString()} subtext={fileOverview.truncated ? 'File was truncated' : `in ${fileOverview.took_sec}s`} />
            </div>

            {/* Two charts, each answering a different question about the results */}
            <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section aria-labelledby="hist-heading" className={CARD}>
                <h2 id="hist-heading" className={H2}>How suspicious are the sessions?</h2>
                <p className="mt-1 mb-4 text-sm text-txt-muted">Number of sessions in each anomaly-score band.</p>
                {fileOverview.score_bins && fileOverview.score_bins.length === 10
                  ? <ScoreHistogram bins={fileOverview.score_bins} threshold={FLAG_THRESHOLD} />
                  : <p className="text-sm text-txt-muted">Restart the backend to load the score distribution.</p>}
              </section>
              <section aria-labelledby="pattern-heading" className={CARD}>
                <h2 id="pattern-heading" className={H2}>What kinds of anomaly?</h2>
                <p className="mt-1 mb-4 text-sm text-txt-muted">Flagged sessions grouped into the six patterns learned in Assignment 2.</p>
                <PatternBarChart counts={fileOverview.clusters} descriptions={PATTERN_DESCRIPTIONS} />
              </section>
            </div>

            {/* Every session with its anomaly score; selecting one opens the detail view */}
            <section aria-labelledby="sessions-heading" className="mt-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h2 id="sessions-heading" className={H2}>Sessions</h2>
                  <p className="text-sm text-txt-muted">Highest anomaly score first. Select a session to see why.</p>
                </div>
                <div className="flex gap-2" role="group" aria-label="Session filter">
                  {[{ v: true, label: `Flagged (${fileOverview.anomalies.toLocaleString()})` }, { v: false, label: `All (${fileOverview.sessions_total.toLocaleString()})` }].map((opt) => (
                    <Button
                      key={String(opt.v)}
                      variant={flaggedOnly === opt.v ? 'primary' : 'secondary'}
                      aria-pressed={flaggedOnly === opt.v}
                      onClick={() => { setFlaggedOnly(opt.v); setPageOffset(0) }}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
              </div>

              {listError && errorPanel(listError)}

              {!listError && (
                <div className={`mt-4 rounded-[12px] border border-stroke bg-surface-card overflow-x-auto ${listLoading ? 'opacity-60' : ''}`} aria-busy={listLoading}>
                  <table className="w-full min-w-[720px] text-left text-sm sm:text-base">
                    <caption className="sr-only">Sessions in {displayName} with anomaly scores</caption>
                    <thead className="text-txt-muted border-b border-stroke/60">
                      <tr>
                        <th scope="col" className="px-4 py-3 font-semibold">Session (block)</th>
                        <th scope="col" className="px-4 py-3 font-semibold w-[200px]">Anomaly score</th>
                        <th scope="col" className="px-4 py-3 font-semibold">Result</th>
                        <th scope="col" className="px-4 py-3 font-semibold">Pattern</th>
                        <th scope="col" className="px-4 py-3 font-semibold text-right">Events</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stroke/40">
                      {sessionPage?.sessions.map((s) => (
                        <tr key={s.block_id} className="hover:bg-surface/60 cursor-pointer" onClick={() => setActiveBlock(s.block_id)}>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); setActiveBlock(s.block_id) }}
                              className="font-mono text-sm text-txt-display underline decoration-accent decoration-2 underline-offset-4 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent break-all text-left"
                            >
                              {s.block_id}
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <span className="tabular-nums font-semibold text-txt-display w-10">{s.score.toFixed(2)}</span>
                              <ScoreBar score={s.score} />
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            {s.flagged
                              ? <Badge variant="error">⚠ Unusual</Badge>
                              : <Badge variant="success">✓ Normal</Badge>}
                            {s.caveats.length > 0 && <span className="ml-2 text-xs text-[var(--status-warning)]">low confidence</span>}
                          </td>
                          <td className="px-4 py-3 text-txt-primary">{s.cluster_name ?? '—'}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-txt-primary">{s.num_events}</td>
                        </tr>
                      ))}
                      {sessionPage && sessionPage.sessions.length === 0 && (
                        <tr><td colSpan={5} className="px-4 py-6 text-center text-txt-muted">No sessions match this filter.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Paging controls */}
              {sessionPage && sessionPage.total > PAGE_SIZE && (
                <div className="mt-4 flex items-center justify-between gap-4 text-sm text-txt-muted">
                  <span>
                    Showing {(pageOffset + 1).toLocaleString()}–{Math.min(pageOffset + PAGE_SIZE, sessionPage.total).toLocaleString()} of {sessionPage.total.toLocaleString()}
                  </span>
                  <div className="flex gap-2">
                    <Button variant="secondary" disabled={pageOffset === 0 || listLoading} onClick={() => setPageOffset(Math.max(0, pageOffset - PAGE_SIZE))} aria-label="Previous page">
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous
                    </Button>
                    <Button variant="secondary" disabled={pageOffset + PAGE_SIZE >= sessionPage.total || listLoading} onClick={() => setPageOffset(pageOffset + PAGE_SIZE)} aria-label="Next page">
                      Next <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        {/* Progressive disclosure section containing safe layout width constraints */}
        <details className="group mt-8 rounded-[12px] border border-stroke bg-surface-card p-5">
          <summary className="flex cursor-pointer list-none items-center gap-3 text-[20px] font-bold text-txt-display rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <svg viewBox="0 0 10 8" className="h-3.5 w-4 -rotate-90 transition-transform group-open:rotate-0 text-txt-muted" aria-hidden="true"><path d="M0 0 H10 L5 8 Z" fill="currentColor" /></svg>
            Technical details
          </summary>
          <div className="mt-4 border-t border-stroke/40 pt-4 overflow-x-auto">
            <DetailTable data={cleanTechnicalDetailsData} />
          </div>
        </details>
      </div>

      {/* Global modal layer handles file cleanup confirmations smoothly */}
      <Modal isOpen={isDeleteOpen} title={`Delete ${displayName}?`} onClose={() => setIsDeleteOpen(false)} maxWidthClass="max-w-xl design-backdrop-blur">
        <div className="space-y-6">
          <p className="text-lg sm:text-[20px] text-txt-primary leading-relaxed font-medium">"{displayName}", its analysis results and its search index entries will be permanently removed. This can't be undone.</p>
          <div className="flex justify-center gap-4 pt-2">
            <Button variant="secondary" onClick={() => setIsDeleteOpen(false)} disabled={isDeleting} className="border border-stroke">Cancel</Button>
            <Button variant="destructive" onClick={handleConfirmDelete} isLoading={isDeleting} className="bg-[var(--status-error-bg)] border border-[var(--status-error-line)]">Delete file</Button>
          </div>
        </div>
      </Modal>
    </TabPanel>
  )
}