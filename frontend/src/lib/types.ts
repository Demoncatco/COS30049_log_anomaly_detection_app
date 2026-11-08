// Shared types for the frontend (aligned with FastAPI schemas)

export type QueueStatus = 'queued' | 'running' | 'indexed' | 'failed' | 'unchanged';
export type AgentStatus = 'idle' | 'running'
// 'Unknown' is shown until the backend reports live processor and memory use
export type ResourceLevel = 'Low' | 'Moderate' | 'High' | 'Unknown'

export interface QueueItem {
  file_path: string;
  status?: QueueStatus; // Optional to handle raw database library rows gracefully
  uuid?: string | null;  // Distinct tracking signature written by backend sidecar sheets
  lines_read: number;
  chunks: number;
  duplicates: number;
  added: number;
  flagged: number;
  truncated: boolean;
  detail: string;
  updated_at: number;
  // Sidecar metadata fields that /api/logs/files can include (see backend/api/vault.py LogMetadata)
  file_name?: string;
  relative_file_path?: string;
  is_anomaly_suspect?: boolean;
  security_alerts?: string[];
}

export interface SessionSummary {
  block_id: string       // Aligns with BLOCK_ID_REGEX validation layer
  score: number          // Higher is closer (0.0 to 1.0)
  flagged: boolean       // Drives layout colors natively
  cluster: number | null
  cluster_name: string | null
  ngram_flag: boolean
  num_events: number
  duration_sec: number
  error_events: number
  caveats: string[]
  first_line: number
  last_line: number
}

export interface AnomalyFinding {
  title: string
  description: string
}

export interface FirstSurprise {
  position: number       // 0-based step where the N-gram model was first surprised
  event: string          // The event that happened there ('</s>' means the session ended)
  expected: string[]     // Events that normal sessions usually had at this step
}

// Matches backend/services/detection.py SessionDetail: events are event IDs ("E5"), not log lines
export interface SessionDetail extends SessionSummary {
  first_timestamp: string
  last_timestamp: string
  invariants: Record<string, number>
  first_surprise?: FirstSurprise | null
  events: string[]
  events_truncated: boolean
}

// Unified schema combining analytical metadata wrapper outputs
export interface SessionExplainedResponse {
  file_path: string
  session: SessionDetail
  explanation: string     // The LLM-orchestrated diagnostic text
  caveat_text: string[]   // Clean parsed human-readable caveats
}

export interface AnalysisOverviewResponse {
  file_path: string
  summary: string
  supported: boolean
  log_format: string
  sessions_total: number
  anomalies: number
  low_confidence: number
  clusters: Record<string, number>
  lines_read: number
  unmatched_lines: number
  truncated: boolean
  took_sec: number
  model_version: string
  top_flagged: SessionSummary[]
  score_bins?: number[]  // Session counts per 0.1 score band, used by the results histogram
}

export interface SessionPageResponse {
  file_path: string
  total: number
  offset: number
  limit: number
  sessions: SessionSummary[]
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  content: string;
  modelSource?: string;
}

export interface RecentAlert {
  sessionId: string
  label: string
  anomalyCount: number
  timeAgo: string
  // 'checked' = analysed; 'unsupported' = not a format the models can read; 'failed' = the check didn't work
  outcome?: 'checked' | 'unsupported' | 'failed'
}

export interface AgentState {
  status: AgentStatus
  model: string
  availableModels: { value: string; label: string }[]
  processorUse: ResourceLevel
  memoryUse: ResourceLevel
  // File being worked on now. 'stage' is used for the wording, because the backend doesn't report an exact percentage yet.
  currentFile?: { name: string; progress: number; stage: 'waiting' | 'processing' }
  recentAlerts: RecentAlert[]
  // False when the app can't reach the backend, so the Monitor can say so instead of looking "idle"
  connected?: boolean
}

export interface ModelSelectionResponse {
  status: 'success' | 'error';
  message: string;
}

export interface SystemHealthResponse {
  status: 'ready' | 'unavailable';
  router_model: string;
  parser_model: string;
  embedding_model: string;
  vector_store: 'ready' | 'unavailable';
  indexer: 'ready' | 'unavailable';
  detection_models: string;
}