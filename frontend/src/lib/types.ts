// Shared types for Anomalous frontend.
// These shapes are inferred from the Figma design and the Results-page field
// requirements agreed with the team. They will need light adjustment once the
// real FastAPI contract (src/services) is confirmed.

export type QueueStatus = 'queued' | 'parsing' | 'done' | 'error'

export interface QueueItem {
  id: string
  fileName: string
  progress: number // 0-100
  status: QueueStatus
}

export interface SessionSummary {
  id: string            // e.g. "4557"
  displayName: string   // e.g. "Session 4557"
  hasAnomalies: boolean // drives the green/red row colour on the search page
  anomalyCount: number
}

export interface AnomalyFinding {
  title: string
  description: string
}

export interface SessionDetail extends SessionSummary {
  createdAtUtc: string      // ISO 8601
  createdAtDisplay: string  // friendly local string, e.g. "Aug 23, 2:20pm"
  sizeKb: number
  logFiles: string[]
  searchQuery: string
  modelUsed: string
  processingTimeSec: number
  tokensUsedEstimate: number
  summary: string
  anomalies: AnomalyFinding[]
  isSaved?: boolean
}

export type AgentStatus = 'idle' | 'running'
export type ResourceLevel = 'Low' | 'Moderate' | 'High'

export interface RecentAlert {
  sessionId: string
  label: string        // "Session 4557"
  anomalyCount: number // 0 means clear
  timeAgo: string       // "2m ago"
}

export interface AgentState {
  status: AgentStatus
  model: string
  availableModels: { value: string; label: string }[]
  processorUse: ResourceLevel
  memoryUse: ResourceLevel
  currentFile?: { name: string; progress: number }
  recentAlerts: RecentAlert[]
}
