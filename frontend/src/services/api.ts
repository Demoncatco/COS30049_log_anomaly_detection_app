// frontend/src/services/api.ts
//
// Consolidated Frontend Client Service Layer.
// Maps clean TypeScript promises to secure sandboxed FastAPI backend gateways.

import type { 
  QueueItem,
  AnalysisOverviewResponse,
  SessionPageResponse,
  SessionExplainedResponse,
  ModelSelectionResponse,
  SystemHealthResponse
} from '../lib/types'

// Use the local Vite proxy path instead of hardcoding absolute ports or loopback IPs
const API_BASE = '/api';

/**
 * Turns a failed response into an Error carrying the backend's plain-language message
 * ({ error_code, message }), so pages can show it instead of a bare status code.
 */
async function toApiError(response: Response, fallback: string): Promise<Error> {
  try {
    const body = await response.json();
    const info = body?.detail && typeof body.detail === 'object' && !Array.isArray(body.detail) ? body.detail : body;
    if (typeof info?.message === 'string') return new Error(info.message);
  } catch {
    // Body was not JSON; fall through to the generic message
  }
  return new Error(`${fallback} (HTTP ${response.status})`);
}

// ---- Host Capacity Profiler & Health Telemetry -----------------------------

/**
 * Queries host hardware specs to set bounds for low-RAM AI orchestration models.
 */
export async function getHardwareSpecs(): Promise<any> {
  // Vite maps this directly to http://127.0.0
  const response = await fetch(`${API_BASE}/hardware/specs`);
  if (!response.ok) throw new Error("Could not load system telemetry specs.");
  return response.json();
}

/**
 * Requests a direct server health diagnostic baseline verification check.
 * Maps operational states of local vectors caches and active model paths.
 */
export async function getAgentState(): Promise<SystemHealthResponse> {
  // Vite will safely tunnel this to http://127.0.0
  const response = await fetch('/health');
  if (!response.ok) throw new Error("Could not load container agent telemetry state.");
  return response.json();
}

// ---- Log & Workspace Management Interfaces ---------------------------------

/**
 * Transmits raw text log traces, CSV spreadsheets, and compressed archives (.zip, .gz, .csv.gz)
 * securely downstream to the local repository vault using clean JSON payloads.
 */
export async function uploadLogFile(file: File[]): Promise<QueueItem> {
  // Extract index 0 from the array pool to find a single File object safely
  const targetFile = file[0]; 
  
  if (!targetFile) {
    throw new Error("No file resource payload detected in upload array stream.");
  }

  const lowerName = targetFile.name.toLowerCase();
  
  // Use .includes() to catch .gz inside any compound extension style like .csv.gz
  const isCompressed = lowerName.includes('.gz') || lowerName.includes('.zip');

  let bodyPayloadString = '';

  if (isCompressed) {
    // Encodes binary archive bytes into a clean text string for safe JSON transit
    bodyPayloadString = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const resultString = reader.result as string;
        // Extract index 1 to pull the pure flat base64 payload data string
        if (resultString.includes(',')) {
          resolve(resultString.split(',')[1]);
        } else {
          resolve(resultString);
        }
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(targetFile); // Reads the raw binary blob safely
    });
  } else {
    // Standard text files and CSV spreadsheets read as normal plain text strings
    bodyPayloadString = await targetFile.text();
  }

  const payload = {
    relative_file_path: targetFile.name,
    body_content: bodyPayloadString
  };

  const response = await fetch('/api/logs/save-log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error(`Server tracking rejected resource: ${response.status}`);
  }

  return response.json();
}

/**
 * Scans the active local repository globally to list processing files.
 */
export async function searchSessions(): Promise<QueueItem[]> {
  const response = await fetch(`${API_BASE}/logs/files`);
  const data = await response.json();
  if (!data.success) return [];
  return data.files || [];
}

/**
 * Persists customized anomaly or review tracking flags down to isolated YAML sidecars.
 */
export async function saveSession(relativeFilePath: string, state: boolean = true): Promise<any> {
  const response = await fetch(`${API_BASE}/logs/patch-metadata`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      relative_file_path: relativeFilePath,
      target_flag_key: 'is_anomaly_suspect',
      set_state: state
    })
  });
  return response.json();
}


// ---- Advanced Reasoning & Clustering Analysis ------------------------------

/**
 * Triggers analysis or retrieves cached overview data for a single vault file.
 */
export async function runAnalysis(relativeFilePath: string): Promise<AnalysisOverviewResponse> {
  // Construct an isolated object with ONLY the relative_file_path string key to satisfy extra="forbid"
  const payloadDataBody = {
    relative_file_path: String(relativeFilePath)
  };

  const response = await fetch(`${API_BASE}/analysis/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payloadDataBody) // Passes a perfect 1-key payload schema structure
  });

  if (!response.ok) {
    throw await toApiError(response, 'The analysis could not be run');
  }

  return response.json();
}

/**
 * Pages through a file's extracted session block summaries, highest anomaly score first.
 */
export async function listSessions(
  relativeFilePath: string,
  flaggedOnly: boolean = false,
  offset: number = 0,
  limit: number = 50
): Promise<SessionPageResponse> {
  const params = new URLSearchParams({
    relative_file_path: relativeFilePath,
    flagged_only: flaggedOnly.toString(),
    offset: offset.toString(),
    limit: limit.toString()
  });

  const response = await fetch(`${API_BASE}/analysis/sessions?${params}`);
  if (!response.ok) throw await toApiError(response, 'Could not load the session list');
  return response.json();
}

/**
 * Fetches deep block details paired with plain-language diagnostic summaries.
 */
export async function getSessionDetail(relativeFilePath: string, blockId: string): Promise<SessionExplainedResponse> {
  const params = new URLSearchParams({
    relative_file_path: relativeFilePath,
    block_id: blockId
  });
  const response = await fetch(`${API_BASE}/analysis/session?${params}`);
  if (!response.ok) throw await toApiError(response, 'Could not load this session');
  return response.json();
}


// ---- Hot Model Configuration Toggles ---------------------------------------

/**
 * Hot-swaps underlying active GGUF model weights without requiring an API server reboot.
 */
export async function setAgentModel(modelType: 'router' | 'parser', modelPath: string): Promise<ModelSelectionResponse> {
  const response = await fetch(`${API_BASE}/model/select`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model_type: modelType,
      model_path: modelPath
    })
  });
  return response.json();
}

// Simple placeholder fallback hooks to satisfy legacy interface layouts cleanly
export async function startAgent(): Promise<{ status: string }> { return { status: 'ready' }; }
export async function stopAgent(): Promise<{ status: string }> { return { status: 'idle' }; }


// ---- Secure Workspace Eviction Hooks --------------------------------------

/**
 * Safely removes a raw master log, adjacent sidecars, and indexed vectors from disk.
 * Exported under duplicate names to resolve matches on both UploadPage and ResultsPage.
 */
export async function deleteLogFile(relativeFilePath: string): Promise<{ success: boolean; vectors_removed: number }> {
  const response = await fetch(`${API_BASE}/logs/delete-log?relative_file_path=${encodeURIComponent(relativeFilePath)}`, {
    method: 'DELETE'
  });
  return response.json();
}

export async function deleteSession(relativeFilePath: string): Promise<any> {
  return deleteLogFile(relativeFilePath);
}