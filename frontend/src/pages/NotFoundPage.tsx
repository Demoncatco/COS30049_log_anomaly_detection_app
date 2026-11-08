// frontend/src/pages/NotFoundPage.tsx
//
// Shown for any address other than the app's root, since Anomalous is a single-page app
// whose views are tabs rather than URLs. Offers one clear way back to the start.

export default function NotFoundPage() {
  return (
    <main className="flex h-screen w-screen items-center justify-center bg-surface p-6 text-txt-primary">
      <div className="max-w-lg space-y-4 rounded-xl border border-stroke bg-surface-card p-8 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-txt-muted">Error 404</p>
        <h1 className="text-2xl font-bold text-txt-display">This page doesn't exist</h1>
        <p className="text-base text-txt-muted">
          The address you opened isn't part of Anomalous. Your logs and results are still available from the start page.
        </p>
        <a
          href="/"
          className="inline-block rounded-lg bg-accent px-5 py-2.5 font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
        >
          Go to Anomalous
        </a>
      </div>
    </main>
  )
}