# Comprehensive API Endpoint Registry

This registry maps every operational entry point across the project's entire full-stack architecture.  
It outlines where route definitions live on the backend server alongside their matching execution hooks in the frontend interface.

---

## 1. LOG AND WORKSPACE MANAGEMENT INTERFACES

* PATH DISCOVERY WRAPPER (Recursively scans local workspace log folders)
  ├── Backend Route: `GET /api/logs/files`  (Defined in: backend/api/logs.py)
  └── Frontend Hook: `searchSessions()`     (Defined in: frontend/src/services/api.ts)

* DEEP SAMPLE TRACKER (Fetches configuration headers and clipped file windows)
  ├── Backend Route: `GET /api/logs/file-details`  (Defined in: backend/api/logs.py)
  └── Frontend Hook: `getLogDetails()`             (Updated from getSessionDetail to match real code)

* ATOMIC STATE PATCHER (Toggles security/anomaly flags inside YAML sidecars)
  ├── Backend Route: `POST /api/logs/patch-metadata`  (Defined in: backend/api/logs.py)
  └── Frontend Hook: `patchLogMetadata()`             (Updated from saveSession to match the active schema)

* RAW TEXT INGEST PORT (Saves plain-text, CSV, or Base64 compressed logs to the vault)
  ├── Backend Route: `POST /api/logs/save-log`  (Defined in: backend/api/logs.py)
  └── Frontend Hook: `uploadLogFile()`          (Defined in: frontend/src/services/api.ts)

* WORKSPACE CLEANUP GATEWAY (Synchronously unlinks files, sidecars, and vectors)
  ├── Backend Route: `DELETE /api/logs/delete-log`  (Defined in: backend/api/logs.py)
  └── Frontend Hook: `deleteSession()`              (Updated from deleteLogFile to align with frontend services)

---

## 2. ADVANCED REASONING AND RECURSIVE ANALYSIS

* **PIPELINE INFERENCE PORT** (Triggers KMeans/Random Forest models on a file)
  ├── Backend Route: `POST /api/analysis/run`  (Defined in: backend/api/analysis.py)
  └── Frontend Hook: `runAnalysis()`           (Defined in: frontend/src/services/api.ts)

* **SCORE-PRIORITIZED SESSION PAGE** (Lists sessions sorted highest anomaly first)
  ├── Backend Route: `GET /api/analysis/sessions`  (Defined in: backend/api/analysis.py)
  └── Frontend Hook: `listSessions()`              (Defined in: frontend/src/services/api.ts)

* **EXPLICIT DIAGNOSTIC INSPECTOR** (Returns file events plus plain-language summary)
  ├── Backend Route: `GET /api/analysis/session`  (Defined in: backend/api/analysis.py)
  └── Frontend Hook: `getSessionDetail()`         (Defined in: frontend/src/services/api.ts)

---

## 3. CORE SYSTEM INTELLIGENCE AND REAL-TIME STREAMING ORCHESTRATORS

* **SYNC EVENTS HUB** (SSE multi-threaded channel broadcasting directory changes)
  ├── Backend Route: `GET /api/events/subscribe`  (Defined in: backend/api/events.py)
  └── Frontend Hook: `EventSource Interface`      (Mapped inside watch loops)

* **ASYNC AGENT STREAM ENGINE** (Main low-latency multi-agent text generator)
  ├── Backend Route: `POST /api/chat/stream`  (Defined in: backend/main.py)
  └── Frontend Hook: `useChatStream()`        (Hooks connect directly to 'http://127.0.0.1:8000/api/chat/stream')

* **AGGREGATED INFRASTRUCTURE FALLBACK** (Standard non-streaming dialog aggregator)
  ├── Backend Route: `POST /api/chat`    (Defined in: backend/main.py)
  └── Frontend Hook: (Available as manual REST delivery block)

---

## 4. HOT CONFIGURATION AND TELEMETRY SYSTEMS

* **PHYSICAL LAYER SPECS TUNER** (Extracts CPU/RAM limits to set model bounds)
  ├── Backend Route: `GET /api/hardware/specs`  (Defined in: backend/main.py)
  └── Frontend Hook: `getHardwareSpecs()`       (Defined in: frontend/src/services/api.ts)

* **LIFECYCLE MODEL SWITCH** (Hot-swaps target GGUF weights without server reboots)
  ├── Backend Route: `POST /api/model/select`  (Defined in: backend/main.py)
  └── Frontend Hook: (Available for settings panel layout dashboard)

* **INSTANT PLATFORM VALIDATOR** (Simple heartbeat returning model manifest arrays)
  ├── Backend Route: `GET /health`  (Defined in: backend/main.py)
  └── Frontend Hook: (Used by deployment test suites and health checks)

---
