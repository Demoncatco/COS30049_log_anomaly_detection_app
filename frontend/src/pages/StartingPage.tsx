// Shown while the backend is still starting, so the pages never load before there is data to load.
// The app opens by itself as soon as the backend answers.

import { ShieldLogo } from '../components/ui/BrandLogo'

// After this long, a short hint explains how to start the backend in case it isn't running at all
const HINT_AFTER_SEC = 20

interface StartingPageProps {
  waitedSec: number
}

export default function StartingPage({ waitedSec }: StartingPageProps) {
  const showHint = waitedSec >= HINT_AFTER_SEC

  return (
    <main className="flex h-screen w-screen flex-col items-center justify-center gap-6 bg-surface px-6 text-center text-txt-primary">
      <div className="animate-pulse-subtle motion-reduce:animate-none">
        <ShieldLogo size={96} />
      </div>

      {/* role="status" lets screen readers announce the change when the hint appears */}
      <div role="status" aria-live="polite" className="max-w-[520px] space-y-3">
        <h1 className="text-[32px] font-bold">Starting Anomalous</h1>
        <p className="text-[20px] leading-relaxed text-txt-muted">
          The detection models are loading. This page opens the app by itself when they're ready.
        </p>
        {showHint && (
          <p className="text-[18px] leading-relaxed text-txt-muted">
            This is taking longer than usual. Check that the backend is running, for example with{' '}
            <code className="rounded border border-stroke px-1.5 py-0.5 font-mono text-[16px] text-txt-primary">anomalous server start</code>.
          </p>
        )}
      </div>
    </main>
  )
}