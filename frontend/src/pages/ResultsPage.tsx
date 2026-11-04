import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, File } from 'lucide-react'
import { ConfirmDialog, DangerButton, OutlineButton } from '../components/anomalous'
import { deleteSession, getSessionDetail, saveSession } from '../services/anomalousApi'
import type { SessionDetail } from '../lib/types'

interface ResultsPageProps {
  sessionId: string | null
  onBack: () => void
  onDeleted: () => void
}

// Page 2 of the Figma design. Plain-language summary first, anomaly cards
// next, and the technical details hidden in a collapsible panel
// (progressive disclosure).
export default function ResultsPage({ sessionId, onBack, onDeleted }: ResultsPageProps) {
  const [session, setSession] = useState<SessionDetail | null>(null)
  // Separate from `session === null`, so "still loading" and "loaded but not
  // found" (e.g. a deleted session) show different messages.
  const [hasLoaded, setHasLoaded] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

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

  if (!sessionId || (hasLoaded && !session)) {
    return (
      <div className="flex h-full items-center justify-center p-10">
        <div className="max-w-[520px] space-y-5 text-center">
          <p className="text-[28px] font-bold">{sessionId ? 'This session could not be found' : 'No session selected'}</p>
          <p className="text-[20px] text-[var(--an-text-2)]">
            {sessionId
              ? 'It may have been deleted. Go back and pick a session from the current list.'
              : 'Choose a session on the Upload & search page to see its results here.'}
          </p>
          <OutlineButton onClick={onBack} className="h-[55px] text-[22px]">
            Go to Upload &amp; search
          </OutlineButton>
        </div>
      </div>
    )
  }

  if (!hasLoaded || !session) {
    return <p className="p-10 text-[22px] text-[var(--an-text-2)]">Loading session...</p>
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[1000px] px-8 pb-12 pt-12">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-[28px] text-[var(--an-text-2)] transition hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--an-blue)]"
        >
          <ArrowLeft className="h-7 w-7" strokeWidth={1.5} aria-hidden="true" />
          Back to sessions
        </button>

        <div className="flex items-start justify-between gap-6">
          <h1 className="text-[42px] font-bold leading-tight">{session.displayName}</h1>
          <div className="mt-2 flex shrink-0 gap-8">
            <OutlineButton onClick={handleSave} disabled={isSaving || session.isSaved} className="h-[55px] text-[28px]">
              {session.isSaved ? 'Saved' : isSaving ? 'Saving...' : 'Save'}
            </OutlineButton>
            <DangerButton tone="soft" onClick={() => setIsDeleteOpen(true)} className="h-[55px] text-[28px]">
              Delete
            </DangerButton>
          </div>
        </div>

        <p className="mt-10 text-[18px] text-[var(--an-text-2)]">
          <time dateTime={session.createdAtUtc}>{session.createdAtDisplay}</time>
        </p>

        {/* Log files this session was built from */}
        <ul aria-label="Log files used" className="mt-2 flex flex-wrap gap-2">
          {session.logFiles.map((fileName) => (
            <li
              key={fileName}
              className="flex h-[40px] items-center gap-2 rounded-[8px] border border-[var(--an-line)] px-2 text-[18px]"
            >
              <File className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
              {fileName}
            </li>
          ))}
        </ul>

        <p className="mt-8 text-[24px] leading-[1.3]">{session.summary}</p>

        <ul aria-label="Anomalies" className="mt-8 space-y-6">
          {session.anomalies.length === 0 ? (
            <li className="flex items-center gap-5 rounded-[10px] border-2 border-dotted border-[var(--an-green-line)] px-5 py-4">
              <CheckCircle2 className="h-10 w-10 shrink-0 text-[var(--an-green-text)]" strokeWidth={1.25} aria-hidden="true" />
              <p className="text-[24px]">No anomalies were found in this session.</p>
            </li>
          ) : (
            session.anomalies.map((a) => (
              <li
                key={a.title}
                className="flex items-center gap-5 rounded-[10px] border-2 border-dotted border-[var(--an-red)] px-5 py-3"
              >
                <AlertTriangle className="h-12 w-12 shrink-0 text-[var(--an-red-icon)]" strokeWidth={1} aria-hidden="true" />
                <div>
                  <p className="text-[24px]">
                    <span className="sr-only">Anomaly: </span>
                    {a.title}
                  </p>
                  <p className="mt-1 text-[18px] text-[var(--an-text-2)]">{a.description}</p>
                </div>
              </li>
            ))
          )}
        </ul>

        {/* Collapsed by default so everyday users see the plain summary first */}
        <details className="group mt-6 rounded-[10px] border border-dotted border-[var(--an-line)] px-5 py-3">
          <summary className="flex cursor-pointer list-none items-center gap-3 text-[20px] font-bold [&::-webkit-details-marker]:hidden">
            <svg viewBox="0 0 10 8" className="h-3.5 w-4 -rotate-90 transition-transform group-open:rotate-0" aria-hidden="true">
              <path d="M0 0 H10 L5 8 Z" fill="currentColor" />
            </svg>
            Technical details
          </summary>
          <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-2 pl-3 text-[18px]">
            {[
              ['Session ID', session.id],
              ['Size', `${session.sizeKb} KB`],
              ['Search query', session.searchQuery],
              ['Model used', session.modelUsed],
              ['Processing time', `${session.processingTimeSec}s`],
              ['Tokens used', `~${session.tokensUsedEstimate.toLocaleString()}`],
              ['Timestamp (UTC)', session.createdAtUtc],
            ].map(([key, value]) => (
              <div key={key} className="contents">
                <dt>{key}</dt>
                <dd className="text-right">{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>

      <ConfirmDialog
        open={isDeleteOpen}
        title="Delete this session?"
        message={`"${session.displayName}" and its results will be permanently removed. This can't be undone.`}
        confirmLabel="Delete session"
        busy={isDeleting}
        onCancel={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
