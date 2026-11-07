// RESERVED BY BACKEND DEVELOPERS (please do not modify if you're a frontend developer)!
// If you're missing anything, or need to recommend changes, do so in your commit descriptions.
// TODO: Connect to the backend endpoints...

// Mock data access layer for Anomalous.
//
// The backend only exposes the chat stream (/api/chat/stream, used by hooks/useChatStream.ts) and /api/hardware/specs so far.
// Everything below returns realistic mock data after a short delay instead of calling fetch(...).
// The function names, parameters and return types are written as the real contract.
// When the backend endpoints exist, only the INSIDE of each function needs to change.
//
// Search "TODO(api)" to find every spot that needs wiring to the backend.

import type { QueueItem, SessionSummary, SessionDetail, AgentState, RecentAlert } from '../lib/types'

function delay<T>(value: T, ms = 300): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms))
}

// ---- Mock data store (in memory, resets when the page is refreshed) -------

const mockSessions: SessionDetail[] = [
  {
    id: '4555',
    displayName: 'Session 4555',
    hasAnomalies: false,
    anomalyCount: 0,
    createdAtUtc: '2026-08-23T04:02:00Z',
    createdAtDisplay: 'Aug 23, 12:02pm',
    sizeKb: 142,
    logFiles: ['network_log.csv'],
    searchQuery: 'column: ip',
    modelUsed: 'LogBERT-small',
    processingTimeSec: 3.1,
    tokensUsedEstimate: 980,
    summary: 'No unusual activity was found in this session.',
    anomalies: [],
  },
  {
    id: '4557',
    displayName: 'Session 4557',
    hasAnomalies: true,
    anomalyCount: 2,
    createdAtUtc: '2026-08-23T06:14:00Z',
    createdAtDisplay: 'Aug 23, 2:20pm',
    sizeKb: 184,
    logFiles: ['network_log.csv', 'auth_log.csv', 'employee_directory_2026.csv'],
    searchQuery: 'column: ip',
    modelUsed: 'LogBERT-small',
    processingTimeSec: 4.2,
    tokensUsedEstimate: 1240,
    summary:
      'This session shows two unusual patterns: a login at an atypical time, and repeated failed access attempts from one address. Review the anomalies below for details.',
    anomalies: [
      { title: 'Unusual login time', description: 'User ran28 signed in at 3:14am, outside their normal pattern.' },
      { title: 'Repeated failed access', description: '6 failed attempts from ip 192.168.1.44 within 2 minutes.' },
    ],
  },
  {
    id: '4558',
    displayName: 'Session 4558',
    hasAnomalies: false,
    anomalyCount: 0,
    createdAtUtc: '2026-08-23T06:02:00Z',
    createdAtDisplay: 'Aug 23, 2:02pm',
    sizeKb: 97,
    logFiles: ['network_log.csv'],
    searchQuery: 'column: ip',
    modelUsed: 'LogBERT-small',
    processingTimeSec: 2.4,
    tokensUsedEstimate: 710,
    summary: 'No unusual activity was found in this session.',
    anomalies: [],
  },
]

const savedSessionIds = new Set<string>()

let mockQueue: QueueItem[] = [
  { id: 'q1', fileName: 'network_log.csv', progress: 100, status: 'done' },
  { id: 'q2', fileName: 'auth_log.csv', progress: 100, status: 'done' },
  { id: 'q3', fileName: 'user_logs_175300.csv', progress: 45, status: 'parsing' },
  { id: 'q4', fileName: 'employee_directory_2026.csv', progress: 0, status: 'queued' },
]

let agentRunning = true
let agentModel = 'llama3.2:1b'
const availableModels = [
  { value: 'llama3.2:1b', label: 'llama 3.2:1b' },
  { value: 'qwen2.5-coder-3b', label: 'qwen2.5 coder 3b' },
]

let mockAlerts: RecentAlert[] = [
  { sessionId: '4557', label: 'Session 4557', anomalyCount: 2, timeAgo: '2m ago' },
  { sessionId: '4558', label: 'Session 4558', anomalyCount: 0, timeAgo: '6m ago' },
]

// Mock-only: pretend the agent parses files at a few percent per second,
// one file at a time, only while it is running. Called whenever the queue or
// agent status is read, so progress moves on its own during a demo.
const PERCENT_PER_SECOND = 4
let lastTick = Date.now()

function advanceQueue() {
  const now = Date.now()
  let budget = ((now - lastTick) / 1000) * PERCENT_PER_SECOND
  lastTick = now
  if (!agentRunning) return

  while (budget > 0) {
    let active = mockQueue.find((q) => q.status === 'parsing')
    if (!active) {
      const next = mockQueue.find((q) => q.status === 'queued')
      if (!next) return
      active = { ...next, status: 'parsing' }
      mockQueue = mockQueue.map((q) => (q.id === next.id ? active! : q))
    }
    const step = Math.min(budget, 100 - active.progress)
    const progress = active.progress + step
    const updated: QueueItem = { ...active, progress, status: progress >= 100 ? 'done' : 'parsing' }
    mockQueue = mockQueue.map((q) => (q.id === active!.id ? updated : q))
    budget -= step
  }
}

// ---- Upload & Search ------------------------------------------------------

// TODO(api): replace with a real upload endpoint (likely multipart/form-data POST).
export async function uploadLogFile(file: File): Promise<QueueItem> {
  const item: QueueItem = { id: crypto.randomUUID(), fileName: file.name, progress: 0, status: 'queued' }
  mockQueue = [...mockQueue, item]
  return delay(item)
}

// TODO(api): replace with GET /api/queue (or push updates via websocket/SSE).
export async function getQueue(): Promise<QueueItem[]> {
  advanceQueue()
  return delay(mockQueue, 150)
}

// TODO(api): replace with GET /api/sessions?column=<query>
// The mock ignores the query and returns every session; the real backend
// would filter by the CSV column name.
export async function searchSessions(_columnQuery: string): Promise<SessionSummary[]> {
  return delay(
    mockSessions.map((s) => ({
      id: s.id,
      displayName: s.displayName,
      hasAnomalies: s.hasAnomalies,
      anomalyCount: s.anomalyCount,
    })),
  )
}

// ---- Results --------------------------------------------------------------

// TODO(api): replace with GET /api/sessions/:id
export async function getSessionDetail(sessionId: string): Promise<SessionDetail | null> {
  const found = mockSessions.find((s) => s.id === sessionId)
  return delay(found ? { ...found, isSaved: savedSessionIds.has(found.id) } : null)
}

// TODO(api): replace with POST /api/sessions/:id/save
export async function saveSession(sessionId: string): Promise<void> {
  savedSessionIds.add(sessionId)
  return delay(undefined)
}

// TODO(api): replace with DELETE /api/sessions/:id
export async function deleteSession(sessionId: string): Promise<void> {
  const idx = mockSessions.findIndex((s) => s.id === sessionId)
  if (idx !== -1) mockSessions.splice(idx, 1)
  savedSessionIds.delete(sessionId)
  // A deleted session should not stay in Monitor's Recent alerts either
  mockAlerts = mockAlerts.filter((a) => a.sessionId !== sessionId)
  return delay(undefined)
}

// ---- Monitor --------------------------------------------------------------

function buildAgentState(): AgentState {
  advanceQueue()
  const active = mockQueue.find((q) => q.status === 'parsing')
  const busy = agentRunning && !!active
  return {
    status: agentRunning ? 'running' : 'idle',
    model: agentModel,
    availableModels,
    processorUse: busy ? 'Moderate' : 'Low',
    memoryUse: 'Low',
    currentFile: busy ? { name: active!.fileName, progress: Math.round(active!.progress) } : undefined,
    recentAlerts: mockAlerts,
  }
}

// TODO(api): replace with GET /api/agent/status (poll, or subscribe via websocket/SSE)
export async function getAgentState(): Promise<AgentState> {
  return delay(buildAgentState(), 150)
}

// TODO(api): replace with POST /api/agent/start
export async function startAgent(): Promise<AgentState> {
  advanceQueue() // settle progress up to now before resuming
  agentRunning = true
  return delay(buildAgentState())
}

// TODO(api): replace with POST /api/agent/stop
export async function stopAgent(): Promise<AgentState> {
  advanceQueue()
  agentRunning = false
  return delay(buildAgentState())
}

// TODO(api): replace with POST /api/agent/model { model }
export async function setAgentModel(model: string): Promise<AgentState> {
  agentModel = model
  return delay(buildAgentState())
}
