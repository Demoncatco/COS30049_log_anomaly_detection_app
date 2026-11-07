import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, File } from 'lucide-react'
// Pull official organizational layouts and UI blocks from the system registry
import { TabPanel } from '../components/layout/TabPanel'
import { Button, Badge, AlertCard, DetailTable, Modal } from '../components/ui'
import { deleteSession, getSessionDetail, saveSession } from '../services/api'
import type { SessionDetail } from '../lib/types'

interface ResultsPageProps {
  sessionId: string | null
  onBack: () => void
  onDeleted: () => void
}

export default function ResultsPage({ sessionId, onBack, onDeleted }: ResultsPageProps) {
  const [session, setSession] = useState<SessionDetail | null>(null)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  // Reload session settings whenever the primary tracker token reference updates
  useEffect(() => {
    setIsDeleteOpen(false)
    if (!sessionId) {
      setSession(null)
      setHasLoaded(false)
      return
    }
    setHasLoaded(false)
    getSessionDetail(sessionId).then((result) => {
      setSession(result)
      setHasLoaded(true)
    })
  }, [sessionId])

  const handleSave = async () => {
    if (!session) return
    setIsSaving(true)
    await saveSession(session.id)
    setSession({ ...session, isSaved: true })
    setIsSaving(false)
  }

  const handleConfirmDelete = async () => {
    if (!session) return
    setIsDeleting(true)
    await deleteSession(session.id)
    setIsDeleting(false)
    setIsDeleteOpen(false)
    onDeleted()
  }

  // Fallback structural panel for non-existent references or missing database records
  if (!sessionId || (hasLoaded && !session)) {
    return (
      <TabPanel className="flex h-full items-center justify-center p-10">
        <div className="max-w-[520px] space-y-5 text-center">
          <p className="text-[28px] font-bold text-white">
            {sessionId ? 'This session could not be found' : 'No session selected'}
          </p>
          <p className="text-[20px] text-txt-muted">
            {sessionId
              ? 'It may have been deleted. Go back and pick a session from the current list.'
              : 'Choose a session on the Upload & search page to see its results here.'}
          </p>
          <Button variant="secondary" onClick={onBack} className="h-[55px] text-[22px] px-6">
            Go to Upload &amp; search
          </Button>
        </div>
      </TabPanel>
    )
  }

  if (!hasLoaded || !session) {
    return (
      <TabPanel className="p-10">
        <p className="text-[22px] text-txt-muted">Loading session...</p>
      </TabPanel>
    )
  }

  // Map flat metadata configurations into the specialized metadata list array
  const technicalDetailsData = [
    { key: 'Session ID', value: session.id },
    { key: 'Size', value: `${session.sizeKb} KB` },
    { key: 'Search query', value: session.searchQuery },
    { key: 'Model used', value: session.modelUsed },
    { key: 'Processing time', value: `${session.processingTimeSec}s` },
    { key: 'Tokens used', value: `~${session.tokensUsedEstimate.toLocaleString()}` },
    { key: 'Timestamp (UTC)', value: session.createdAtUtc },
  ]

  return (
    // TabPanel grants immediate scroll isolation boundaries protecting layout shifts
    <TabPanel className="h-full overflow-y-auto p-0" isFluid={true}>
      <div className="max-w-[1000px] px-10 pb-12 pt-12">
        
        {/* Navigation action backlink control */}
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-[28px] text-txt-muted transition hover:text-white cursor-pointer mb-6 font-semibold"
        >
          <ArrowLeft className="h-7 w-7" strokeWidth={1.5} aria-hidden="true" />
          Back to sessions
        </button>

        {/* Header block: Title parameters alongside interactive persistent controls */}
        <div className="flex items-start justify-between gap-6 w-full">
          <h1 className="text-[42px] font-bold leading-tight text-white">{session.displayName}</h1>
          <div className="mt-2 flex shrink-0 gap-6">
            <Button 
              variant="secondary" 
              onClick={handleSave} 
              isLoading={isSaving}
              disabled={session.isSaved}
              className="h-[55px] text-[28px] px-6 font-bold bg-surface-card rounded-[12px] border border-stroke"
            >
              {session.isSaved ? 'Saved' : 'Save'}
            </Button>
            <Button 
              variant="destructive" 
              onClick={() => setIsDeleteOpen(true)} 
              className="h-[55px] text-[28px] px-6 font-bold rounded-[12px] bg-[var(--status-error-bg)] border border-[var(--status-error-line)]"
            >
              Delete
            </Button>
          </div>
        </div>

        <p className="mt-6 text-[18px] text-txt-muted font-medium">
          <time dateTime={session.createdAtUtc}>{session.createdAtDisplay}</time>
        </p>

        {/* Data origin section: Custom capsule pill designs */}
        <div aria-label="Log files used" className="mt-4 flex flex-wrap gap-3">
          {session.logFiles.map((fileName) => (
            <Badge key={fileName} variant="neutral" className="bg-transparent border border-stroke rounded-full px-3 py-1">
              <span className="flex items-center gap-2 text-[18px] text-white">
                <File className="h-5 w-5 text-txt-muted" strokeWidth={1.5} aria-hidden="true" />
                {fileName}
              </span>
            </Badge>
          ))}
        </div>

        {/* Narrative model summary output */}
        <p className="mt-8 text-[24px] leading-[1.3] text-white font-medium">{session.summary}</p>

        {/* Diagnostic parsing result streams: Linked to custom dashed layouts */}
        <div aria-label="Anomalies" className="mt-8 space-y-6">
          {session.anomalies.length === 0 ? (
            <AlertCard variant="info" className="design-alert-row-success p-5">
              <div className="flex items-center gap-4">
                <CheckCircle2 className="h-10 w-10 shrink-0 text-[var(--status-success)]" strokeWidth={2} aria-hidden="true" />
                <p className="text-[24px] text-white font-bold">No anomalies were found in this session.</p>
              </div>
            </AlertCard>
          ) : (
            session.anomalies.map((a) => (
              <AlertCard key={a.title} variant="error" className="design-alert-row-error p-5">
                <div className="flex items-start gap-4">
                  <AlertTriangle className="h-10 w-10 shrink-0 text-[var(--status-error-icon)] mt-1" strokeWidth={2} aria-hidden="true" />
                  <div>
                    <p className="text-[24px] font-bold text-white leading-tight">
                      <span className="sr-only">Anomaly: </span>
                      {a.title}
                    </p>
                    <p className="mt-1.5 text-[18px] text-white/90 font-medium">{a.description}</p>
                  </div>
                </div>
              </AlertCard>
            ))
          )}
        </div>

        {/* Progressive disclosure section: Technical parameter table */}
        <details className="group mt-8 rounded-[12px] border border-stroke bg-surface-card p-5">
          <summary className="flex cursor-pointer list-none items-center gap-3 text-[20px] font-bold text-white focus:outline-none">
            <svg viewBox="0 0 10 8" className="h-3.5 w-4 -rotate-90 transition-transform group-open:rotate-0 text-txt-muted" aria-hidden="true">
              <path d="M0 0 H10 L5 8 Z" fill="currentColor" />
            </svg>
            Technical details
          </summary>
          <div className="mt-4 border-t border-stroke/40 pt-4">
            {/* DetailTable wraps expressions securely to prevent hash keys from breaking grids */}
            <DetailTable data={technicalDetailsData} />
          </div>
        </details>
      </div>

      {/* Global modal layer aligned to custom blur overlay filters */}
      <Modal
        isOpen={isDeleteOpen}
        title="Delete this session?"
        onClose={() => setIsDeleteOpen(false)}
        maxWidthClass="max-w-xl design-backdrop-blur"
      >
        <div className="space-y-6">
          <p className="text-[20px] text-white/90 leading-relaxed font-medium">
            "{session.displayName}" and its results will be permanently removed. This can't be undone.
          </p>
          <div className="flex justify-center gap-4 pt-2">
            <Button 
              variant="secondary" 
              onClick={() => setIsDeleteOpen(false)} 
              disabled={isDeleting}
              className="h-[44px] text-[20px] font-bold px-6 rounded-[10px] border border-stroke"
            >
              Cancel
            </Button>
            <Button 
              variant="destructive" 
              onClick={handleConfirmDelete} 
              isLoading={isDeleting}
              className="h-[44px] text-[20px] font-bold px-6 rounded-[10px] bg-[var(--status-error-bg)] border border-[var(--status-error-line)] flex items-center gap-2"
            >
              <AlertTriangle className="h-5 w-5 text-[var(--status-error-icon)]" />
              <span>Delete session</span>
            </Button>
          </div>
        </div>
      </Modal>
    </TabPanel>
  )
}
