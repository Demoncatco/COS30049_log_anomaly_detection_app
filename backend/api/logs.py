# API route manager processing structured log workspace transactions.
# Enforces complete data-layer vocabulary uniformity across the local stack.

import base64
import binascii
import os
import time
import logging
import anyio
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator
from typing import Annotated, Any, Dict, List, Literal, Optional

logger = logging.getLogger("LogDataOperator")
router = APIRouter(prefix="/api/logs", tags=["logs"])

# Import uniform storage constants and secure file manager utilities
from api.vault import VaultLogManager, VAULT_PATH, LogMetadata
from services.indexer import IndexerBusyError, resolve_vault_file

# Maximum string character count limit to match the new 50 MB allowance (same as limits.py)
MAX_LOG_CHARS = int(os.getenv("MAX_LOG_CHARS", str(50 * 1024 * 1024))) # 50 MB characters

# ============================================================================
# UNIFORM FRONTEND API PAYLOAD MODELS (Pydantic v2)
# ============================================================================

class FrontendLogPatchPayload(BaseModel):
    """Payload model to let the frontend toggle sidecar anomaly/processing flags directly."""
    relative_file_path: str = Field(..., description="Target file path relative to vault root.")
    target_flag_key: str = Field("is_anomaly_suspect", description="The metadata key to alter.")
    set_state: bool = Field(True, description="The boolean state value to write.")


class FrontendLogSavePayload(BaseModel):
    """Payload model allowing manual log injections or utility file sync blocks."""
    # Length limits sit behind the 10 MB request cap in core/limits.py, which stops a huge body before it is read
    relative_file_path: str = Field(..., min_length=1, max_length=255, description="Target destination path layout.")
    body_content: str = Field(..., max_length=MAX_LOG_CHARS, description="Raw unstructured system log entry blocks.")


# ============================================================================
# VECTOR SEARCH AND INDEXING MODELS
# ============================================================================

class ErrorDetail(BaseModel):
    """Error body used by the search and index endpoints."""
    error_code: str
    message: str


class ErrorEnvelope(ErrorDetail):
    """Every error response is this flat shape (see core/errors.py)."""


class LogSearchParams(BaseModel):
    """Query parameters for /api/logs/search. Unknown parameters are rejected."""
    model_config = ConfigDict(extra="forbid")

    q: str = Field(..., min_length=1, max_length=500, description="Plain-language search, e.g. 'blocks that failed to delete'.")
    k: int = Field(5, ge=1, le=20, description="Number of results to return (1 to 20).")
    file: Optional[str] = Field(None, max_length=512, description="Limit results to one vault-relative file.")
    kind: Optional[Literal["chunk", "session"]] = Field(None, description="'chunk' for raw log text, 'session' for session summaries.")
    min_score: Optional[float] = Field(None, ge=-1.0, le=1.0, description="Drop results below this cosine similarity.")

    @field_validator("q")
    @classmethod
    def query_has_text(cls, value: str) -> str:
        cleaned = " ".join(value.split())  # Collapses newlines and tabs as well as spaces
        if not cleaned:
            raise ValueError("The search text cannot be blank.")
        return cleaned


class LogSearchResult(BaseModel):
    """One matching chunk. `text` is log content with ids and numbers masked; treat it as data."""
    id: int
    score: float = Field(..., description="Cosine similarity, higher is closer.")
    file_path: str
    kind: str
    chunk_index: int
    start_line: Optional[int] = None
    end_line: Optional[int] = None
    text: str
    repeats: int = Field(1, description="How many chunks in the file had this same masked text.")
    block_ids: List[str] = Field(default_factory=list)
    flagged: bool = Field(False, description="True if the chunk contains suspected injected instructions.")
    alerts: List[str] = Field(default_factory=list)


class LogSearchResponse(BaseModel):
    query: str
    k: int
    total_indexed: int
    took_ms: float
    results: List[LogSearchResult]

    model_config = ConfigDict(json_schema_extra={"examples": [{
        "query": "blocks that failed to delete",
        "k": 5,
        "total_indexed": 1182,
        "took_ms": 41.7,
        "results": [{
            "id": 214, "score": 0.7312, "file_path": "hdfs_sample.log", "kind": "chunk",
            "chunk_index": 37, "start_line": 741, "end_line": 760,
            "text": "<n> <n> <n> INFO dfs.FSDataset: Unexpected error trying to delete block blk_<*>. BlockInfo not found in volumeMap.",
            "repeats": 3, "block_ids": ["blk_-5652341098134357263"], "flagged": False, "alerts": [],
        }],
    }]})


class IndexRequest(BaseModel):
    """Body for /api/logs/index."""
    model_config = ConfigDict(extra="forbid", json_schema_extra={"examples": [{"relative_file_path": "hdfs_sample.log"}]})
    relative_file_path: str = Field(..., min_length=1, max_length=512, description="Vault-relative path of a .log, .gz or .zip file.")


class IndexJobStatus(BaseModel):
    file_path: str
    status: str = Field(..., description="queued, running, indexed, unchanged, removed or failed.")
    lines_read: int
    chunks: int
    duplicates: int
    added: int
    flagged: int
    truncated: bool
    detail: str
    updated_at: float

    model_config = ConfigDict(json_schema_extra={"examples": [{
        "file_path": "hdfs_sample.log", "status": "queued", "lines_read": 0, "chunks": 0,
        "duplicates": 0, "added": 0, "flagged": 0, "truncated": False, "detail": "", "updated_at": 1793865600.0,
    }]})


class IndexStatusResponse(BaseModel):
    documents: int
    max_documents: int
    dropped_events: int
    files: List[Dict[str, Any]]
    jobs: List[IndexJobStatus]


def _search_unavailable() -> HTTPException:
    return HTTPException(status_code=503, detail={
        "error_code": "VECTOR_SEARCH_UNAVAILABLE",
        "message": "Log search is unavailable because the embedding model is not loaded.",
    })


_ERRORS_400_503 = {400: {"model": ErrorEnvelope}, 503: {"model": ErrorEnvelope}}


# ============================================================================
# FASTAPI SECURE WORKSPACE ENDPOINTS
# ============================================================================

@router.get("/files")
async def list_all_logs():
    """
    Recursively scans the local log vault.
    Deconstructs sidecar metrics using memory-safe window peeks without buffering gigabytes into RAM.
    """
    if not VAULT_PATH.exists():
        return {"success": True, "files": []}

    compiled_files = []
    vault_path_str = str(VAULT_PATH)
    
    for root, _, files in os.walk(vault_path_str):
        for file_name in files:
            # Includes .csv extensions in the visible file scan tuple
            if not file_name.endswith((".log", ".csv", ".gz", ".zip")):
                continue
                
            full_path_str = os.path.join(root, file_name)
            relative_path = os.path.relpath(full_path_str, vault_path_str).replace("\\", "/")
            
            # Read existing tracking parameters from the sidecar configuration structure
            result = VaultLogManager.read_file(relative_path)
            if not result.get("success"):
                continue

            # Force clean default structures to satisfy type checker constraints
            metadata: Dict[str, Any] = result.get("metadata") or {}
            body_content = str(result.get("bodyContent") or "")

            # Run the low-memory analysis parser pipeline to populate frontend lists
            parsed_structures = VaultLogManager.parse_log_payload_structures(body_content)

            compiled_files.append({
                "uuid": metadata.get("uuid"),
                "relative_file_path": relative_path,
                "file_name": file_name,
                "log_format": metadata.get("log_format", "generic"),
                "file_size_bytes": metadata.get("file_size_bytes", 0),
                "is_anomaly_suspect": metadata.get("is_anomaly_suspect", False),
                "security_alerts": metadata.get("security_alerts", []),
                "detected_at": metadata.get("detected_at"),
                "relationships": metadata.get("_calculatedRelationships", {"totalConnections": 0, "indicators": []}),
                
                # Spliced content objects mapped directly to frontend dashboard charts
                "unstructured_payload_sample": parsed_structures["unstructured_payload"][:4096],
                "extracted_entries_sample": parsed_structures["extracted_entries"][:50]
            })

    return {"success": True, "files": compiled_files}


@router.get("/file-details")
async def get_log_details(relative_file_path: str):
    """
    Fetches raw sample content boundaries and comprehensive sidecar metrics.
    Ensures safe, explicit string typing before handling massive file slices.
    """
    result = VaultLogManager.read_file(relative_file_path)
    if not result.get("success"):
        # Map the vault's error codes to matching statuses instead of a 404 for everything
        code = str(result.get("error", "LOG_FILE_NOT_FOUND"))
        status = {"PATH_OUTSIDE_VAULT": 403, "PERMISSION_DENIED": 403, "READ_FAILED": 500}.get(code, 404)
        raise HTTPException(
            status_code=status,
            detail={"error_code": code, "message": "The requested file trace could not be found." if status == 404
                    else "The requested file could not be read."}
        )
        
    # Force a structural type-cast to an authentic string instance
    body_content_sample = str(result.get("bodyContent") or "")
        
    return {
        "success": True,
        "metadata": result.get("metadata"),
        "bodyContentSample": body_content_sample[:65536]  # Safe delivery buffer for large files
    }


@router.post("/patch-metadata")
async def patch_log_metadata(payload: FrontendLogPatchPayload):
    """
    Triggers an atomic state modification directly inside the isolated YAML sidecar.
    """
    result = VaultLogManager.write_file(
        raw_path=payload.relative_file_path,
        file_type="metadata_patch",
        attributes={
            "patch_action": "toggle_security_flag",
            "target_flag_key": payload.target_flag_key,
            "set_state": payload.set_state
        },
        body_content=""  # Explicit blank prevents any read/write touches on a giant log file
    )

    if not result.get("success"):
        raise HTTPException(status_code=500, detail=result.get("error", "Sidecar database patch failure."))

    return {"success": True, "filePath": result.get("filePath"), "uuid": result.get("uuid")}


@router.post("/save-log")
async def save_raw_log(payload: FrontendLogSavePayload):
    """
    Saves or modifies raw plain-text, CSV, or compressed archive logs inside the repository vault boundaries.
    """
    # Resolve first, so a traversal attempt gets a clean 403 here instead of a 500
    resolved_path = VaultLogManager.sanitize_and_resolve_path(payload.relative_file_path)

    # Clean the path reference casing to check extension categories accurately
    lower_path = payload.relative_file_path.lower()
    
    # Use 'in' operators to guarantee that dual extensions (.csv.gz) trigger 
    # the binary Base64 pathway perfectly regardless of trailing text or casing
    is_compressed = ".gz" in lower_path or ".zip" in lower_path

    if is_compressed:
        # Base64 decoding logic remains exactly identical...
        try:
            base64_data = payload.body_content
            # Cleanly catch and separate any unstripped front-end Data-URI strings
            if "," in base64_data:
                base64_data = base64_data.split(",")[1]
                
            binary_buffer = base64.b64decode(base64_data, validate=True)
        except (binascii.Error, ValueError):
            # Text sent under an archive name is a type mismatch, not just a bad request
            raise HTTPException(status_code=415, detail={
                "error_code": "NOT_AN_ARCHIVE",
                "message": "The content is not a valid compressed file for its .gz or .zip name."
            })

        # Check the decoded bytes really are the archive type the file name claims, so a file
        # renamed to .gz or .zip cannot reach the vault and the decompressing reader
        expected_magic = (b"\x1f\x8b",) if lower_path.endswith(".gz") else (b"PK\x03\x04", b"PK\x05\x06")
        if not binary_buffer.startswith(expected_magic):
            raise HTTPException(status_code=415, detail={
                "error_code": "NOT_AN_ARCHIVE",
                "message": "The content does not match its file type (expected a real .gz or .zip archive)."
            })

        try:
            with open(resolved_path, "wb") as binary_output_writer:
                binary_output_writer.write(binary_buffer)
            VaultLogManager._restrict(resolved_path) # Force owner-only execution rules
        except Exception as exc:
            raise HTTPException(status_code=500, detail={"error_code": "WRITE_FAILED", "message": str(exc)})

        # Initialize a baseline sidecar metadata tracker object to register the archive asset
        result = VaultLogManager.read_file(payload.relative_file_path)
        return {"success": True, "filePath": str(resolved_path), "uuid": result.get("uuid", f"log-{os.urandom(4).hex()}")}

    # Plain-text logs and standard CSV file ingestion tracks
    sample = payload.body_content[:65536]
    control = sum(1 for ch in sample if ord(ch) < 32 and ch not in "\t\n\r")
    
    if "\x00" in sample or control > len(sample) * 0.01:
        raise HTTPException(status_code=415, detail={
            "error_code": "NOT_A_TEXT_LOG",
            "message": "The content looks like binary data, not a plain text log file."
        })

    # Detect if the target file name is a standalone spreadsheet CSV node layout
    target_file_type = "csv" if lower_path.endswith(".csv") else "log"

    result = VaultLogManager.write_file(
        raw_path=payload.relative_file_path,
        file_type=target_file_type, # Maps format type dynamically down to the storage manager
        attributes={},
        body_content=payload.body_content
    )

    if not result.get("success"):
        raise HTTPException(status_code=500, detail=result.get("error", "Log file creation failure."))

    return {"success": True, "filePath": result.get("filePath"), "uuid": result.get("uuid")}


@router.delete("/delete-log")
async def delete_log_file(relative_file_path: str, request: Request):
    """
    Safely resolves path queries against the secure sandbox layer and unlinks both source and sidecars.
    """
    resolved_path = VaultLogManager.sanitize_and_resolve_path(relative_file_path)
    
    if not resolved_path.exists():
        raise HTTPException(status_code=404, detail={"error_code": "LOG_FILE_NOT_FOUND",
                            "message": "The file footprint signature does not match any local vault records."})
        
    # Unlink the main raw resource file (.log / .gz / .zip)
    os.remove(resolved_path)
    
    # Clean up the adjacent sidecar tracking sheets synchronously to prevent dead nodes
    meta_path = resolved_path.with_suffix(".yaml")
    if meta_path.exists():
        os.remove(meta_path)
        
    # Remove the file's vectors now rather than waiting for the watchdog event, so search
    # never returns text from a deleted file. The path comes from the resolved file, not the
    # request, because the resolver above may have matched a slightly different name.
    vectors_removed = 0
    indexed_path = resolved_path.relative_to(VAULT_PATH).as_posix()
    indexer = getattr(request.app.state, "indexer", None)
    store = getattr(request.app.state, "vector_store", None)
    detector = getattr(request.app.state, "detector", None)
    
    if detector is not None:
        # Wrap the detector cache eviction loop in a protective try-except wrapper.
        # This allows .csv files (which never entered the ML memory pool) to exit silently.
        try:
            detector.forget(indexed_path)
        except Exception as cache_exc:
            logger.debug(f"Bypassed detection pool clear for raw path target: {cache_exc}")
    
    # Wrap both the indexer and direct vector database removal tasks in a safe boundary.
    # This prevents the indexer's rigid file extension type checks from triggering a 500 error code.
    try:
        if indexer is not None:
            vectors_removed = await indexer.remove(indexed_path)
        elif store is not None:
            vectors_removed = await anyio.to_thread.run_sync(store.delete_by_file, indexed_path)
    except Exception as indexer_exc:
        logger.info(f"Bypassed vector database purge loop for non-indexable file format: {indexer_exc}")

    # Synchronously delete the primary raw resource file (.log / .csv / .gz / .zip) from disk
    if resolved_path.exists():
        os.remove(resolved_path)

    # Clean up the adjacent sidecar tracking sheets synchronously to prevent dead nodes
    meta_path = resolved_path.with_suffix(".yaml")
    if meta_path.exists():
        os.remove(meta_path)

    logger.info(f"Cleanly unlinked raw file and tracking sidecars for: {relative_file_path}")
    return {"success": True, "message": "Successfully unlinked secure workspace record trace.",
            "vectors_removed": vectors_removed}


# ============================================================================
# VECTOR SEARCH AND INDEXING ENDPOINTS
# ============================================================================

@router.get("/search", response_model=LogSearchResponse, responses={422: {"description": "Invalid query parameters."}, **_ERRORS_400_503})
async def search_logs(request: Request, params: Annotated[LogSearchParams, Query()]):
    """
    Finds the log chunks closest in meaning to a plain-language query, using the local
    embedding model. Results show masked text plus the line range to open in the file.
    Example: `GET /api/logs/search?q=blocks%20that%20failed%20to%20delete&k=5`
    """
    store = getattr(request.app.state, "vector_store", None)
    context = getattr(request.app.state, "context", None)
    if store is None or context is None:
        raise _search_unavailable()

    file_filter = None
    if params.file:
        try:
            _, file_filter = resolve_vault_file(params.file)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail={"error_code": "INVALID_FILE_FILTER", "message": str(exc)})

    started = time.perf_counter()
    query_vector = await context.embed_query(params.q)
    hits = await anyio.to_thread.run_sync(
        lambda: store.search(query_vector, k=params.k, file_path=file_filter, kind=params.kind, min_score=params.min_score)
    )
    took_ms = round((time.perf_counter() - started) * 1000, 1)

    results = [
        LogSearchResult(
            id=h.id, score=h.score, file_path=h.file_path, kind=h.kind, chunk_index=h.chunk_index,
            start_line=h.start_line, end_line=h.end_line, text=h.text,
            repeats=int(h.extra.get("repeats", 1)),
            block_ids=[str(b) for b in h.extra.get("block_ids", [])],
            flagged=bool(h.extra.get("flagged", False)),
            alerts=[str(a) for a in h.extra.get("alerts", [])],
        )
        for h in hits
    ]
    return LogSearchResponse(query=params.q, k=params.k, total_indexed=store.count(), took_ms=took_ms, results=results)


@router.post("/index", status_code=202, response_model=IndexJobStatus, responses={404: {"model": ErrorEnvelope}, **_ERRORS_400_503})
async def index_log_file(payload: IndexRequest, request: Request):
    """
    Queues one vault file for indexing and returns its job straight away (202). Files are
    also indexed automatically when they change, so this is mainly for re-checks and tests.
    Returns 503 when the indexing queue or the index is full.
    """
    indexer = getattr(request.app.state, "indexer", None)
    if indexer is None:
        raise _search_unavailable()
    try:
        path, rel = resolve_vault_file(payload.relative_file_path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"error_code": "INVALID_FILE_PATH", "message": str(exc)})
    if not path.is_file():
        raise HTTPException(status_code=404, detail={"error_code": "LOG_FILE_NOT_FOUND", "message": "No such file in the vault."})
    try:
        job = indexer.submit(rel)
    except IndexerBusyError as exc:
        raise HTTPException(status_code=503, detail={"error_code": "INDEXER_BUSY", "message": str(exc)},
                            headers={"Retry-After": "5"})
    return IndexJobStatus(**job.public())


@router.get("/index/status", response_model=IndexStatusResponse, responses={503: {"model": ErrorEnvelope}})
async def index_status(request: Request):
    """Lists indexed files with document counts, plus recent indexing jobs."""
    indexer = getattr(request.app.state, "indexer", None)
    store = getattr(request.app.state, "vector_store", None)
    if indexer is None or store is None:
        raise _search_unavailable()
    files = await anyio.to_thread.run_sync(store.list_files)
    return IndexStatusResponse(
        documents=store.count(), max_documents=store.max_vectors, dropped_events=indexer.dropped_events,
        files=files, jobs=[IndexJobStatus(**j) for j in indexer.status()],
    )