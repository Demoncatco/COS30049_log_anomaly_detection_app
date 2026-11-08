import { useEffect, useState } from 'react'
import { getAgentState } from '../services/api'

// How often to check while waiting. Short, so the app opens soon after the backend finishes loading.
const CHECK_EVERY_MS = 2000

/**
 * Checks /health until the backend answers, then stops.
 * The backend only starts answering after its models and index have loaded,
 * so an answer means the pages can safely start asking for data.
 */
export function useBackendReady() {
  const [ready, setReady] = useState(false)
  const [waitedSec, setWaitedSec] = useState(0)

  useEffect(() => {
    if (ready) return
    let cancelled = false
    const startedAt = Date.now()

    const check = () => {
      getAgentState()
        .then(() => { if (!cancelled) setReady(true) })
        .catch(() => { if (!cancelled) setWaitedSec(Math.round((Date.now() - startedAt) / 1000)) })
    }

    check()
    const timerId = window.setInterval(check, CHECK_EVERY_MS)
    return () => {
      cancelled = true
      clearInterval(timerId)
    }
  }, [ready])

  return { ready, waitedSec }
}