# Runs the Assignment 2 models on an uploaded HDFS log, entirely in memory: clean, parse,
# group into block sessions, build the 41 features, then score. The Random Forest gives each
# session its anomaly score, KMeans names the pattern of flagged sessions, the N-gram model
# finds the first surprising step, and the lifecycle invariants show missing steps.
# Results are cached by file content hash and model version, outside the vault.

from __future__ import annotations

import hashlib
import json
import logging
import os
import time
from collections import Counter, OrderedDict
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import anyio
import numpy as np
from pydantic import BaseModel, Field

from core.model_integrity import ModelIntegrityError, VerifiedFiles
from services.explain import cluster_name
from services.hdfs_parsing import TemplateMatcher, build_sessions, extract, feature_names, load_templates, to_epoch

logger = logging.getLogger("DetectionService")

MODELS_DIR = Path(__file__).resolve().parents[1] / "models"
ANALYSIS_DIR = Path(__file__).resolve().parents[1] / "data" / "analysis"   # Outside vault/, like the index
THRESHOLD = 0.5                     # Kept at the default, as in Assignment 2 (not tuned on test data)
MAX_LINES = int(os.getenv("DETECT_MAX_LINES", "2000000"))
MAX_SESSIONS = int(os.getenv("DETECT_MAX_SESSIONS", "100000"))
MAX_WAITING = int(os.getenv("DETECT_MAX_WAITING", "2"))    # Analyses allowed to queue behind the running one
MAX_STORED_EVENTS = 200
END_OF_LOG_SHARE = 0.10             # Last 10% of the log's time span counts as "near the end"
REPLICATION_EVENTS = {"E25", "E18", "E16"}
DELETION_EVENTS = {"E21", "E23"}

REQUIRED_FILES = (
    "random_forest.joblib", "anomaly_clusters.joblib", "ngram_next_event.joblib",
    "feature_columns.json", "HDFS_log_templates.csv",
    "transforms.py", "normal_detectors.py", "feature_labels.py",
)


class AnalysisBusyError(RuntimeError):
    """Raised when too many analyses are queued (the API returns a 503)."""


# --- result models (also the API response shapes) --------------------------------

class FirstSurprise(BaseModel):
    position: int = Field(..., description="0-based step where the N-gram model was first surprised.")
    event: str = Field(..., description="The event that happened ('</s>' means the session ended).")
    expected: List[str] = Field(default_factory=list, description="Events normal sessions usually had here.")


class SessionSummary(BaseModel):
    block_id: str
    score: float = Field(..., description="Random Forest probability that the session is anomalous.")
    flagged: bool
    cluster: Optional[int] = None
    cluster_name: Optional[str] = None
    ngram_flag: bool = Field(False, description="The N-gram model (trained on normal sessions only) also found it unusual.")
    num_events: int
    duration_sec: int
    error_events: int
    caveats: List[str] = Field(default_factory=list)
    first_line: int
    last_line: int


class SessionDetail(SessionSummary):
    first_timestamp: str
    last_timestamp: str
    invariants: Dict[str, int] = Field(default_factory=dict)
    first_surprise: Optional[FirstSurprise] = None
    events: List[str] = Field(default_factory=list, description="Event IDs in order (first 200).")
    events_truncated: bool = False


class FileAnalysis(BaseModel):
    file_path: str
    file_hash: str
    model_version: str
    analysed_at: float
    log_format: str
    supported: bool
    message: str = ""
    lines_read: int = 0
    unmatched_lines: int = 0
    malformed_lines: int = 0
    truncated: bool = False
    took_sec: float = 0.0
    sessions_total: int = 0
    anomalies: int = 0
    low_confidence: int = 0
    clusters: Dict[str, int] = Field(default_factory=dict)
    sessions: List[SessionDetail] = Field(default_factory=list)


# --- models -------------------------------------------------------------------------

@dataclass
class ModelBundle:
    random_forest: Any
    clusters: Any
    ngram: Any
    labels: Any                 # feature_labels module: EVENT_DESCRIPTIONS, readable()
    matcher: TemplateMatcher
    event_ids: List[str]
    error_ids: set
    feature_columns: List[str]
    version: str


def load_models(models_dir: Path = MODELS_DIR) -> ModelBundle:
    """
    Verifies every file against MANIFEST.sha256, then loads the models once. Raises
    ModelIntegrityError on any mismatch, which stops the server from starting.
    """
    files = VerifiedFiles(models_dir, REQUIRED_FILES)

    # Bare-name modules the pickles import, loaded from verified bytes before any unpickling
    files.load_module("transforms.py")
    files.load_module("normal_detectors.py")
    labels = files.load_module("feature_labels.py")

    files.read("HDFS_log_templates.csv")  # Verified before the matcher reads it
    templates = models_dir / "HDFS_log_templates.csv"
    event_ids, error_ids = load_templates(templates)
    feature_columns = json.loads(files.read("feature_columns.json"))
    if feature_columns != feature_names(event_ids, has_intervals=True):
        raise ModelIntegrityError("feature_columns.json does not match the features this server builds.")

    bundle = ModelBundle(
        random_forest=files.load_joblib("random_forest.joblib"),
        clusters=files.load_joblib("anomaly_clusters.joblib"),
        ngram=files.load_joblib("ngram_next_event.joblib"),
        labels=labels,
        matcher=TemplateMatcher(templates),
        event_ids=event_ids,
        error_ids=error_ids,
        feature_columns=feature_columns,
        version=files.version,
    )
    if getattr(bundle.random_forest, "n_features_in_", len(feature_columns)) != len(feature_columns):
        raise ModelIntegrityError("random_forest.joblib expects a different number of features.")
    # The service runs one analysis at a time; one core per prediction keeps the API responsive
    if hasattr(bundle.random_forest, "n_jobs"):
        bundle.random_forest.n_jobs = 1
    logger.info("🔐 Models verified and loaded (version %s)", bundle.version)
    return bundle


# --- analysis ---------------------------------------------------------------------------

def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def analyse_lines(lines, file_path: str, file_hash: str, log_format: str, bundle: ModelBundle) -> FileAnalysis:
    """The whole pipeline for one file. Blocking; run it in a worker thread."""
    started = time.perf_counter()
    traces, stats = build_sessions(lines, bundle.matcher, max_lines=MAX_LINES, max_sessions=MAX_SESSIONS)
    result = FileAnalysis(
        file_path=file_path, file_hash=file_hash, model_version=bundle.version, analysed_at=time.time(),
        log_format=log_format, supported=bool(traces), lines_read=stats.lines_read,
        unmatched_lines=stats.unmatched, malformed_lines=stats.malformed, truncated=stats.truncated,
    )
    if not traces:
        result.message = (
            f"No HDFS block sessions were found (the file looks like '{log_format}'). The detection "
            "models were trained on HDFS logs, so only search is available for this file."
        )
        result.took_sec = round(time.perf_counter() - started, 3)
        return result

    block_ids = list(traces)
    rows = [extract(traces[b].as_row(), bundle.event_ids, bundle.error_ids, True) for b in block_ids]
    X = np.asarray(rows, dtype=float)
    col = {name: i for i, name in enumerate(bundle.feature_columns)}

    scores = bundle.random_forest.predict_proba(X)[:, 1]
    flagged = scores >= THRESHOLD
    clusters = np.full(len(block_ids), -1)
    if flagged.any():
        clusters[flagged] = bundle.clusters.predict(X[flagged])

    # The log's time span decides which sessions sit near its end
    log_start, log_end = to_epoch(stats.first_stamp), to_epoch(stats.last_stamp)
    near_end = log_end - max(1, int((log_end - log_start) * END_OF_LOG_SHARE))

    ngram_cache: Dict[Tuple[str, ...], Tuple[bool, Any]] = {}
    sessions: List[SessionDetail] = []
    for i, block_id in enumerate(block_ids):
        trace = traces[block_id]
        key = tuple(trace.events)
        if key not in ngram_cache:
            surprise = bundle.ngram.first_surprise(key)
            ngram_cache[key] = (surprise is not None, surprise)
        ngram_flag, surprise = ngram_cache[key]

        events = set(trace.events)
        caveats = []
        if events & REPLICATION_EVENTS:
            caveats.append("re_replication")
        if not events & DELETION_EVENTS and to_epoch(trace.last_stamp) >= near_end:
            caveats.append("end_of_log")

        cluster = int(clusters[i]) if clusters[i] >= 0 else None
        sessions.append(SessionDetail(
            block_id=block_id,
            score=round(float(scores[i]), 4),
            flagged=bool(flagged[i]),
            cluster=cluster,
            cluster_name=cluster_name(cluster),
            ngram_flag=ngram_flag,
            num_events=len(trace.events),
            duration_sec=int(X[i, col["f_duration_sec"]]),
            error_events=int(X[i, col["f_num_error_events"]]),
            caveats=caveats,
            first_line=trace.first_line,
            last_line=trace.last_line,
            first_timestamp=trace.first_stamp,
            last_timestamp=trace.last_stamp,
            invariants={
                "unfinished_receives": int(X[i, col["f_inv_unfinished_receives"]]),
                "unrecorded_receives": int(X[i, col["f_inv_unrecorded_receives"]]),
                "undeleted_invalidations": int(X[i, col["f_inv_undeleted_invalidations"]]),
            },
            first_surprise=FirstSurprise(position=surprise[0], event=surprise[2], expected=list(surprise[3])[:5])
            if surprise else None,
            events=trace.events[:MAX_STORED_EVENTS],
            events_truncated=len(trace.events) > MAX_STORED_EVENTS,
        ))

    # Highest scores first, so lists and the agent see the most suspicious sessions first
    sessions.sort(key=lambda s: -s.score)
    result.sessions = sessions
    result.sessions_total = len(sessions)
    result.anomalies = int(flagged.sum())
    result.low_confidence = sum(1 for s in sessions if s.flagged and s.caveats)
    result.clusters = dict(Counter(s.cluster_name for s in sessions if s.cluster_name).most_common())
    result.took_sec = round(time.perf_counter() - started, 3)
    return result


class DetectionService:
    """Caches results and makes sure only one analysis runs at a time."""

    def __init__(self, bundle: ModelBundle, vault: Optional[Path] = None, cache_dir: Path = ANALYSIS_DIR,
                 memory_slots: int = 8):
        from api.vault import VAULT_PATH
        self.bundle = bundle
        self.vault = Path(vault or VAULT_PATH).resolve()
        self.cache_dir = Path(cache_dir)
        self._limiter = anyio.CapacityLimiter(1)
        self._waiting = 0
        self._memory: "OrderedDict[str, FileAnalysis]" = OrderedDict()  # Latest result per vault path
        self._memory_slots = memory_slots

    async def analyse(self, raw_path: str) -> FileAnalysis:
        """Returns the analysis for a vault file, from cache when the file is unchanged."""
        from services.indexer import resolve_vault_file
        path, rel = resolve_vault_file(raw_path, self.vault)
        if not path.is_file():
            raise FileNotFoundError(rel)

        file_hash = await anyio.to_thread.run_sync(file_sha256, path)
        cached = self._memory.get(rel)
        if cached and cached.file_hash == file_hash and cached.model_version == self.bundle.version:
            self._memory.move_to_end(rel)
            return cached

        if self._waiting >= MAX_WAITING:
            raise AnalysisBusyError(f"{MAX_WAITING} analyses are already waiting. Try again shortly.")
        self._waiting += 1
        try:
            async with self._limiter:
                result = await anyio.to_thread.run_sync(self._load_or_run, path, rel, file_hash)
        finally:
            self._waiting -= 1
        self._remember(rel, result)
        return result

    def peek(self, raw_path: str) -> Optional[FileAnalysis]:
        """The in-memory result for a file, without re-hashing it."""
        from services.indexer import resolve_vault_file
        return self._memory.get(resolve_vault_file(raw_path, self.vault)[1])

    def find_session(self, block_id: str) -> Optional[Tuple[FileAnalysis, SessionDetail]]:
        """Looks up a block across recently analysed files (newest first)."""
        for analysis in reversed(self._memory.values()):
            for session in analysis.sessions:
                if session.block_id == block_id:
                    return analysis, session
        return None

    def forget(self, rel: str) -> None:
        self._memory.pop(rel, None)

    def _remember(self, rel: str, result: FileAnalysis) -> None:
        self._memory[rel] = result
        self._memory.move_to_end(rel)
        while len(self._memory) > self._memory_slots:
            self._memory.popitem(last=False)

    def _cache_path(self, file_hash: str) -> Path:
        return self.cache_dir / f"{file_hash}-{self.bundle.version}.json"

    def _load_or_run(self, path: Path, rel: str, file_hash: str) -> FileAnalysis:
        cache_path = self._cache_path(file_hash)
        if cache_path.is_file():
            try:
                cached = FileAnalysis.model_validate_json(cache_path.read_bytes())
                return cached.model_copy(update={"file_path": rel})
            except Exception as exc:
                logger.warning("Ignoring unreadable analysis cache %s: %s", cache_path.name, exc)

        from api.vault import VaultLogManager
        from services.indexer import iter_log_lines
        sample, _ = VaultLogManager.peek_file_stream(path, peek_bytes=4096)
        result = analyse_lines(iter_log_lines(path), rel, file_hash, VaultLogManager.identify_format(sample), self.bundle)
        logger.info("🔎 Analysed %s: %d sessions, %d flagged in %.1f s",
                    rel, result.sessions_total, result.anomalies, result.took_sec)
        self._write_cache(cache_path, result)
        return result

    def _write_cache(self, cache_path: Path, result: FileAnalysis) -> None:
        try:
            self.cache_dir.mkdir(parents=True, exist_ok=True)
            try:
                os.chmod(self.cache_dir, 0o700)
            except OSError:
                pass
            tmp = cache_path.with_suffix(".tmp")
            tmp.write_text(result.model_dump_json(), encoding="utf-8")
            os.replace(tmp, cache_path)  # Atomic, so a crash never leaves a half-written cache
        except OSError as exc:
            logger.warning("Could not write analysis cache: %s", exc)