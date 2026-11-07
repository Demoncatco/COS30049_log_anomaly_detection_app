# backend/api/analysis.py
#
# Endpoints for the results dashboard: run the detection models on a vault file, page
# through its sessions, and open one session with a plain-language explanation.

import logging
from typing import Annotated, Any, Dict, List, Optional, Union

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field

from services.detection import AnalysisBusyError, FileAnalysis, SessionDetail, SessionSummary
from services.explain import CAVEATS, explain_session, summarise_file

logger = logging.getLogger("AnalysisAPI")
router = APIRouter(prefix="/api/analysis", tags=["analysis"])

BLOCK_ID_REGEX = r"^blk_-?\d{1,20}$"


class ErrorDetail(BaseModel):
    error_code: str
    message: str


class ErrorEnvelope(ErrorDetail):
    """Every error response is this flat shape (see core/errors.py)."""


class AnalyseRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", json_schema_extra={"examples": [{"relative_file_path": "hdfs_sample.log"}]})
    relative_file_path: str = Field(..., min_length=1, max_length=512, description="Vault-relative .log, .gz or .zip file.")


class AnalysisOverview(BaseModel):
    """Everything about a file except the full session list."""
    file_path: str
    summary: str
    supported: bool
    log_format: str
    sessions_total: int
    anomalies: int
    low_confidence: int
    clusters: dict
    lines_read: int
    unmatched_lines: int
    truncated: bool
    took_sec: float
    model_version: str
    top_flagged: List[SessionSummary] = Field(..., description="Up to 20 highest-scoring flagged sessions.")
    score_bins: List[int] = Field(default_factory=list, description=(
        "Session counts per anomaly-score band (0.0-0.1 up to 0.9-1.0), for the results histogram."))

    model_config = ConfigDict(json_schema_extra={"examples": [{
        "file_path": "hdfs_sample.log",
        "summary": "11 of 200 sessions look unusual (5.5%). The most common pattern is 'Started, then silent' (3 sessions).",
        "supported": True, "log_format": "hdfs", "sessions_total": 200, "anomalies": 11, "low_confidence": 4,
        "clusters": {"Started, then silent": 3, "Write fails immediately": 3}, "lines_read": 4312,
        "unmatched_lines": 0, "truncated": False, "took_sec": 0.08, "model_version": "758937798411b534",
        "top_flagged": [{
            "block_id": "blk_-6195713037686055134", "score": 1.0, "flagged": True, "cluster": 3,
            "cluster_name": "Started, then silent", "ngram_flag": True, "num_events": 2, "duration_sec": 0,
            "error_events": 0, "caveats": [], "first_line": 812, "last_line": 840,
        }],
        "score_bins": [180, 6, 2, 1, 0, 1, 0, 1, 2, 7],
    }]})


class SessionPage(BaseModel):
    file_path: str
    total: int = Field(..., description="Sessions matching the filter.")
    offset: int
    limit: int
    sessions: List[SessionSummary]


class SessionExplained(BaseModel):
    file_path: str
    session: SessionDetail
    explanation: str
    caveat_text: List[str]


def _service(request: Request):
    service = getattr(request.app.state, "detector", None)
    if service is None:
        raise HTTPException(status_code=503, detail={
            "error_code": "DETECTION_UNAVAILABLE", "message": "The detection models are not loaded."})
    return service


async def _analyse(request: Request, raw_path: str) -> FileAnalysis:
    service = _service(request)
    try:
        return await service.analyse(raw_path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"error_code": "INVALID_FILE_PATH", "message": str(exc)})
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail={"error_code": "LOG_FILE_NOT_FOUND", "message": "No such file in the vault."})
    except AnalysisBusyError as exc:
        raise HTTPException(status_code=503, detail={"error_code": "ANALYSIS_BUSY", "message": str(exc)},
                            headers={"Retry-After": "10"})


# FIX 1: Explicitly cast dictionary keys as strings to satisfy the router schema constraints
_ERRORS: Dict[Union[int, str], Dict[str, Any]] = {
    400: {"model": ErrorEnvelope},
    404: {"model": ErrorEnvelope},
    503: {"model": ErrorEnvelope}
}


@router.post("/run", response_model=AnalysisOverview, responses=_ERRORS)
async def run_analysis(payload: AnalyseRequest, request: Request):
    """
    Runs the Random Forest, KMeans and N-gram models on one vault file and returns the
    overview. Results are cached by file content, so repeating this for an unchanged file
    is instant. Returns 503 when too many analyses are already waiting.
    """
    analysis = await _analyse(request, payload.relative_file_path)
    
    # FIX 2: Filter and project the full session matrices down into flat summaries cleanly
    flagged_sessions = [s for s in analysis.sessions if s.flagged][:20]
    summaries_list = [
        SessionSummary(**s.model_dump(exclude={"first_timestamp", "last_timestamp", "invariants",
                                                "first_surprise", "events", "events_truncated"}))
        for s in flagged_sessions
    ]

    # Ten 0.1-wide score bands over every session, so the frontend can draw the score
    # distribution without paging through the whole session list
    score_bins = [0] * 10
    for s in analysis.sessions:
        score_bins[min(int(s.score * 10), 9)] += 1

    return AnalysisOverview(
        **analysis.model_dump(exclude={"sessions", "file_hash", "analysed_at", "message", "malformed_lines"}),
        summary=summarise_file(analysis),
        top_flagged=summaries_list,
        score_bins=score_bins,
    )


@router.get("/sessions", response_model=SessionPage, responses=_ERRORS)
async def list_sessions(
    request: Request,
    relative_file_path: Annotated[str, Query(min_length=1, max_length=512)],
    flagged_only: bool = False,
    offset: Annotated[int, Query(ge=0, le=1_000_000)] = 0,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
):
    """Pages through a file's sessions, highest anomaly score first."""
    analysis = await _analyse(request, relative_file_path)
    chosen = [s for s in analysis.sessions if s.flagged or not flagged_only]
    page = [SessionSummary(**s.model_dump(exclude={"first_timestamp", "last_timestamp", "invariants",
                                                    "first_surprise", "events", "events_truncated"}))
            for s in chosen[offset:offset + limit]]
    return SessionPage(file_path=analysis.file_path, total=len(chosen), offset=offset, limit=limit, sessions=page)


@router.get("/session", response_model=SessionExplained, responses=_ERRORS)
async def get_session(
    request: Request,
    relative_file_path: Annotated[str, Query(min_length=1, max_length=512)],
    block_id: Annotated[str, Query(pattern=BLOCK_ID_REGEX, description="For example blk_-6195713037686055134.")],
):
    """One session in detail, with its event sequence and a plain-language explanation."""
    analysis = await _analyse(request, relative_file_path)
    session: Optional[SessionDetail] = next((s for s in analysis.sessions if s.block_id == block_id), None)
    if session is None:
        raise HTTPException(status_code=404, detail={"error_code": "SESSION_NOT_FOUND",
                                                     "message": "That block does not appear in this file."})
    service = _service(request)
    return SessionExplained(
        file_path=analysis.file_path, session=session,
        explanation=explain_session(session, service.bundle.labels),
        caveat_text=[CAVEATS[c] for c in session.caveats if c in CAVEATS],
    )