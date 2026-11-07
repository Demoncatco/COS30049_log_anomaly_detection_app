// frontend/src/components/layout/ErrorBoundary.tsx
//
// Catches any error thrown while React renders the app and shows a fallback page with a
// reload button, so an unexpected failure never leaves the user on a blank screen.
// Error details go to the browser console only, never onto the page.

import { Component, type ErrorInfo, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unexpected interface error:', error, info.componentStack)
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <main role="alert" className="flex h-screen w-screen items-center justify-center bg-surface p-6 text-txt-primary">
        <div className="max-w-lg space-y-4 rounded-xl border border-stroke bg-surface-card p-8 text-center">
          <h1 className="text-2xl font-bold text-txt-display">Something went wrong</h1>
          <p className="text-base text-txt-muted">
            Anomalous hit an unexpected problem while showing this page. Your uploaded logs are safe. Reloading usually fixes it.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-accent px-5 py-2.5 font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            Reload Anomalous
          </button>
        </div>
      </main>
    )
  }
}