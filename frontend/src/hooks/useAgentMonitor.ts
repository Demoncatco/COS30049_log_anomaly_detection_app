// src/hooks/useAgentMonitor.ts
//
// Collects everything the Monitor page and the sidebar status pill need, from real backend data:
// - whether the backend is reachable and ready
// - processor and memory use (shown as plain words)
// - which file is being analysed right now
// - recent results: how many anomalies each log file has, or why it couldn't be checked
// - the same result for every file, so the Upload page can colour its rows to match
//
// It checks again every 15 seconds, and straight away when a file is deleted.

import { useCallback, useEffect, useRef, useState } from 'react'
import { getAgentState, getHardwareSpecs, runAnalysis, searchSessions, startAgent, stopAgent } from '../services/api'
import type { AgentState, QueueItem, RecentAlert, ResourceLevel } from '../lib/types'

const POLL_MS = 15000
const MAX_RECENT_ALERTS = 5

// What we learned about one file, kept so each file is only analysed once (until it changes)
type CheckResult =
  | { kind: 'checked'; anomalies: number }
  | { kind: 'unsupported' }
  | { kind: 'failed' }

// Shared with the Upload page: a file's result, or 'checking' while it's being analysed
export type FileCheck = CheckResult | { kind: 'checking' }

// Turns a usage percentage into a plain word for non-technical users.
// Shows 'Unknown' while the backend doesn't send live usage figures.
function toLevel(percent: unknown): ResourceLevel {
  if (typeof percent !== 'number' || Number.isNaN(percent)) return 'Unknown'
  if (percent < 35) return 'Low'
  if (percent < 70) return 'Moderate'
  return 'High'
}

// The backend calls the file's location "relative_file_path"; older code used other names
const pathOf = (f: QueueItem): string =>
  f.file_path || (f as any).relative_file_path || (f as any).filePath || ''

const nameOf = (f: QueueItem): string => (f as any).file_name || pathOf(f).split('/').pop() || pathOf(f)

// When the file was stored, in milliseconds (the backend may send seconds or a date string)
function storedAt(f: QueueItem): number | undefined {
  const raw = (f as any).updated_at ?? (f as any).detected_at
  if (typeof raw === 'number') return raw < 1e12 ? raw * 1000 : raw
  if (typeof raw === 'string') {
    const ms = Date.parse(raw)
    return Number.isNaN(ms) ? undefined : ms
  }
  return undefined
}

// Friendly "5m ago" label
function timeAgo(ms: number | undefined): string {
  if (!ms) return ''
  const minutes = Math.floor((Date.now() - ms) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

const isStored = (f: QueueItem) => f.uuid !== null && f.uuid !== undefined // the backend has finished saving it
const isSpreadsheet = (path: string) => /\.csv(\.gz)?$/i.test(path) // anomaly detection doesn't run on CSV files

export function useAgentMonitor(refreshSignal: number) {
  const [agent, setAgent] = useState<AgentState | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  // Anomaly result for every log file, keyed by file path (used by the Upload page)
  const [fileChecks, setFileChecks] = useState<Record<string, FileCheck>>({})

  // Remembers that the user pressed Stop, so the next check doesn't switch it back on by itself
  const stoppedByUser = useRef(false)
  // Results we already have, so each file is analysed once (and again only if it changes)
  const checkResults = useRef(new Map<string, CheckResult>())
  // Stops a slow check from overlapping with the next one
  const isChecking = useRef(false)
  // Only warn once in the browser console when the backend is offline
  const warnedOffline = useRef(false)

  const refresh = useCallback(async () => {
    if (isChecking.current) return
    isChecking.current = true
    try {
      // 1. Is the backend there and ready?
      let connected = false
      let backendReady = false
      let availableModels: AgentState['availableModels'] = []
      try {
        const health = await getAgentState()
        connected = true
        backendReady = health.status === 'ready'
        availableModels = [
          { value: 'router', label: `Router: ${health.router_model}` },
          { value: 'parser', label: `Parser: ${health.parser_model}` },
        ]
        warnedOffline.current = false
      } catch (err) {
        if (!warnedOffline.current) {
          console.warn('Anomalous backend is not reachable yet. Will keep checking quietly.', err)
          warnedOffline.current = true
        }
      }

      // 2. Live processor and memory use (only if the backend includes them)
      let processorUse: ResourceLevel = 'Unknown'
      let memoryUse: ResourceLevel = 'Unknown'
      if (connected) {
        try {
          const specs = await getHardwareSpecs()
          processorUse = toLevel(specs?.cpu_percent)
          memoryUse = toLevel(specs?.memory_percent)
        } catch {
          // Leave both as 'Unknown'
        }
      }

      // 3. Files in the vault
      let files: QueueItem[] = []
      if (connected) {
        try {
          files = await searchSessions()
        } catch {
          // Show no files rather than old ones
        }
      }

      const isRunningNow = () => backendReady && !stoppedByUser.current

      // A file the backend is still saving (if the backend reports that stage)
      const stillSaving = files.find((f) => !isStored(f) || f.status === 'running' || f.status === 'queued')
      const savingRow = stillSaving
        ? { name: nameOf(stillSaving), progress: stillSaving.status === 'queued' ? 15 : 65, stage: 'waiting' as const }
        : undefined

      // Every log file, newest first (CSV files are skipped: the models don't read them)
      const allLogs = files
        .filter((f) => isStored(f) && pathOf(f) && !isSpreadsheet(pathOf(f)))
        .sort((a, b) => (storedAt(b) || 0) - (storedAt(a) || 0))
      // Only the newest few are listed under "Recent alerts"
      const newestLogs = allLogs.slice(0, MAX_RECENT_ALERTS)

      const cacheKey = (f: QueueItem) => `${pathOf(f)}@${(f as any).detected_at ?? f.updated_at ?? ''}@${(f as any).file_size_bytes ?? ''}`

      // Turns what we know so far into rows for "Recent alerts"
      const buildAlerts = (): RecentAlert[] =>
        newestLogs.flatMap((f) => {
          const result = checkResults.current.get(cacheKey(f))
          if (!result) return []
          return [{
            sessionId: pathOf(f), // opening an alert opens this file on the Results page
            label: nameOf(f),
            anomalyCount: result.kind === 'checked' ? result.anomalies : 0,
            timeAgo: timeAgo(storedAt(f)),
            outcome: result.kind,
          }]
        })

      // Puts the latest information on screen (Monitor page, sidebar, and Upload page rows)
      const publish = (currentFile: AgentState['currentFile'], checkingPath?: string) => {
        const checks: Record<string, FileCheck> = {}
        for (const f of allLogs) {
          const result = checkResults.current.get(cacheKey(f))
          if (result) checks[pathOf(f)] = result
          else if (pathOf(f) === checkingPath) checks[pathOf(f)] = { kind: 'checking' }
        }
        setFileChecks(checks)
        setAgent({
          status: isRunningNow() ? 'running' : 'idle',
          model: availableModels[0]?.label ?? '',
          availableModels,
          processorUse,
          memoryUse,
          currentFile: isRunningNow() ? currentFile : undefined,
          recentAlerts: buildAlerts(),
          connected,
        })
      }

      // Show what we already know straight away, then analyse any new files one at a time
      publish(savingRow)

      for (const file of allLogs) {
        if (!isRunningNow()) break // the user pressed Stop
        const key = cacheKey(file)
        if (checkResults.current.has(key)) continue

        // Show this file under "Currently parsing" while it's being analysed
        publish({ name: nameOf(file), progress: 65, stage: 'processing' }, pathOf(file))

        let result: CheckResult
        try {
          const overview = await runAnalysis(pathOf(file))
          result = overview && overview.supported !== false
            ? { kind: 'checked', anomalies: overview.anomalies ?? 0 }
            : { kind: 'unsupported' }
        } catch {
          result = { kind: 'failed' }
        }
        checkResults.current.set(key, result)
        publish(savingRow) // add the new result to "Recent alerts" right away
      }

      publish(savingRow)
    } finally {
      isChecking.current = false
    }
  }, [])

  // Check now, then every 15 seconds. Also re-check straight away after a delete (refreshSignal changes).
  useEffect(() => {
    refresh()
    const timerId = window.setInterval(refresh, POLL_MS)
    return () => window.clearInterval(timerId)
  }, [refresh, refreshSignal])

  // Start/Stop: pauses or resumes the app's automatic checks of new files.
  // TODO(backend): startAgent/stopAgent in api.ts are placeholders until the backend has a real pause.
  const toggleAgent = useCallback(async () => {
    if (!agent) return
    setIsBusy(true)
    const shouldStop = agent.status === 'running'
    stoppedByUser.current = shouldStop
    // Update the screen straight away, even if a check is already in progress
    setAgent((prev) =>
      prev ? { ...prev, status: shouldStop ? 'idle' : 'running', currentFile: shouldStop ? undefined : prev.currentFile } : prev
    )
    try {
      await (shouldStop ? stopAgent() : startAgent())
    } finally {
      await refresh()
      setIsBusy(false)
    }
  }, [agent, refresh])

  return { agent, isBusy, toggleAgent, fileChecks }
}
