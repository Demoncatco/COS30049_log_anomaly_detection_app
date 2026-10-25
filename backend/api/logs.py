# api/logs.py
#
# API route manager processing structured log workspace transactions.
# Enforces complete data-layer vocabulary uniformity across the local stack.

import os
import logging
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import List, Optional

logger = logging.getLogger("LogDataOperator")
router = APIRouter(prefix="/api/logs", tags=["logs"])

# Import uniform storage constants and secure file manager utilities
from api.vault import VaultLogManager, VAULT_PATH, LogMetadata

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
    relative_file_path: str = Field(..., description="Target destination path layout.")
    body_content: str = Field(..., description="Raw unstructured system log entry blocks.")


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
            # Only reveal primary targets to the UI (keep the sidecar .yaml sheets hidden)
            if not file_name.endswith((".log", ".gz", ".zip")):
                continue
                
            full_path_str = os.path.join(root, file_name)
            relative_path = os.path.relpath(full_path_str, vault_path_str).replace("\\", "/")
            
            # Read existing tracking parameters from the sidecar configuration structure
            result = VaultLogManager.read_file(relative_path)
            if not result.get("success"):
                continue

            # Force clean default structures to satisfy type checker constraints
            metadata: Dict[str, Any] = result.get("metadata") or {}
            body_content: str = str(result.get("bodyContent") or "")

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
                "unstructured_payload_sample": parsed_structures["unstructured_payload"][:4096],  # Strict clip guard for UI snappiness
                "extracted_entries_sample": parsed_structures["extracted_entries"][:50]  # Cap list loops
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
        raise HTTPException(
            status_code=404, 
            detail=str(result.get("error", "The requested file trace could not be found."))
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
    Saves or modifies plain text synthetic logs inside the repository vault boundaries.
    """
    result = VaultLogManager.write_file(
        raw_path=payload.relative_file_path,
        file_type="log",
        attributes={},
        body_content=payload.body_content
    )

    if not result.get("success"):
        raise HTTPException(status_code=500, detail=result.get("error", "Log file creation failure."))

    return {"success": True, "filePath": result.get("filePath"), "uuid": result.get("uuid")}


@router.delete("/delete-log")
async def delete_log_file(relative_file_path: str):
    """
    Safely resolves path queries against the secure sandbox layer and unlinks both source and sidecars.
    """
    resolved_path = VaultLogManager.sanitize_and_resolve_path(relative_file_path)
    
    if not resolved_path.exists():
        raise HTTPException(status_code=404, detail="The file footprint signature does not match any local vault records.")
        
    # Unlink the main raw resource file (.log / .gz / .zip)
    os.remove(resolved_path)
    
    # Clean up the adjacent sidecar tracking sheets synchronously to prevent dead nodes
    meta_path = resolved_path.with_suffix(".yaml")
    if meta_path.exists():
        os.remove(meta_path)
        
    logger.info(f"Cleanly unlinked raw log and tracking sidecars for: {relative_file_path}")
    return {"success": True, "message": "Successfully unlinked secure workspace record trace."}
