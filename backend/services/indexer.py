# Turns vault log files into vectors for the vector store. Each file is read in 20-line
# chunks, masked so repeated patterns collapse into one document, scanned for injected
# instructions, embedded in small batches and saved. Jobs are capped so a flood of
# uploads gets a 503 instead of exhausting memory or blocking search.

from __future__ import annotations

import gzip
import hashlib
import logging
import os
import re
import time
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Protocol, Sequence, Tuple

import anyio
import anyio.abc
import numpy as np

from api.vault import VAULT_PATH, VaultLogManager
from core.errors import SecuritySandboxViolation
from services.vector_store import VectorRecord, VectorStore, VectorStoreFullError
from tools.cli_sessions import skeleton  # Moves to services/hdfs_parsing.py with the shared parsing work

logger = logging.getLogger("LogIndexer")

CHUNK_LINES = 20
MAX_LINE_CHARS = 1000                     # Longer lines are cut, so one line can't dominate a chunk
MAX_CHUNKS_PER_FILE = int(os.getenv("INDEX_MAX_CHUNKS_PER_FILE", "5000"))   # Unique chunks kept per file
MAX_LINES_PER_FILE = int(os.getenv("INDEX_MAX_LINES_PER_FILE", "1000000"))  # Lines read before giving up
MAX_CONCURRENT_JOBS = int(os.getenv("INDEX_MAX_CONCURRENT_JOBS", "1"))
MAX_ACTIVE_JOBS = int(os.getenv("INDEX_MAX_ACTIVE_JOBS", "8"))              # Queued plus running
EMBED_BATCH = 32                          # Small batches let search queries reach the embedder between them
SETTLE_SECONDS = 0.5                      # Waits for a file write to finish before reading it
INDEXABLE_SUFFIXES = (".log", ".gz", ".zip")

# Identifiers that differ on every line; masking them lets identical patterns deduplicate
# Lookarounds rather than \b, so ids inside names like "<uuid>_del" are still caught
UUID_RE = re.compile(r"(?<![0-9a-fA-F])[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?![0-9a-fA-F])")
LONG_HEX_RE = re.compile(r"(?<![0-9a-zA-Z])[0-9a-fA-F]{16,}(?![0-9a-zA-Z])")
# Runs like "<n>-<n>-<n> <n>:<n>:<n>.<n>" (a masked timestamp) carry no meaning but cost many tokens
PLACEHOLDER_RUN_RE = re.compile(r"<(n|id)>(?:[\s.:,/_\-]*<(?:n|id)>)+")
BLOCK_ID_RE = re.compile(r"blk_-?\d+")


class Embedder(Protocol):
    """The part of LocalModelContext the indexer needs, so tests can pass a fake."""
    async def embed_documents(self, texts: Sequence[str]) -> np.ndarray: ...


class IndexerBusyError(RuntimeError):
    """Raised when the job queue or the index is full (the API returns a 503)."""


@dataclass
class IndexJob:
    """Progress of one file, reported by /api/logs/index/status."""
    file_path: str
    status: str = "queued"           # queued, running, indexed, unchanged, removed, failed
    rerun: bool = False              # Set when the file changes again while being indexed
    lines_read: int = 0
    chunks: int = 0                  # Unique chunks after masking
    duplicates: int = 0              # Chunks skipped because their masked text was already seen
    added: int = 0
    flagged: int = 0                 # Chunks containing suspected injected instructions
    truncated: bool = False
    detail: str = ""
    updated_at: float = field(default_factory=time.time)

    def public(self) -> Dict[str, Any]:
        data = {k: v for k, v in self.__dict__.items() if k != "rerun"}
        data["updated_at"] = round(self.updated_at, 3)
        return data


def mask_line(line: str) -> str:
    """Masks ids, block ids and numbers so lines that differ only in values match."""
    line = BLOCK_ID_RE.sub("blk_<*>", line)  # Before the hex rule, which would eat the digits
    line = UUID_RE.sub("<id>", line)
    line = LONG_HEX_RE.sub("<id>", line)
    line = skeleton(line)
    return PLACEHOLDER_RUN_RE.sub(r"<\1>", line)


def compact_chunk(masked_lines: List[str]) -> str:
    """
    Writes each distinct masked line once, in first-seen order, with a repeat count. This
    keeps chunks well inside the embedding model's context, so the end of a chunk is not
    cut off and embedding is several times faster on busy logs.
    """
    counts: Dict[str, int] = {}
    for line in masked_lines:
        counts[line] = counts.get(line, 0) + 1
    return "\n".join(line if n == 1 else f"{line} (x{n})" for line, n in counts.items())


def resolve_vault_file(raw_path: str, vault: Path = VAULT_PATH) -> Tuple[Path, str]:
    """
    Strictly resolves a vault-relative path. Unlike VaultLogManager's fuzzy matching, a
    near-miss is rejected, because indexing the wrong file would put its text in search.
    """
    if not raw_path or len(raw_path) > 512 or "\x00" in raw_path:
        raise ValueError("A vault-relative file path of up to 512 characters is required.")
    clean = raw_path.replace("\\", "/").strip()
    if clean.startswith("/") or re.match(r"^[A-Za-z]:", clean):
        raise SecuritySandboxViolation("Absolute paths are not allowed.")

    vault = vault.resolve()
    resolved = (vault / clean).resolve()  # Follows symlinks, so a link out of the vault fails below
    if not resolved.is_relative_to(vault):
        raise SecuritySandboxViolation("Path escapes the vault.")
    if not resolved.name.lower().endswith(INDEXABLE_SUFFIXES):
        raise ValueError(f"Only {', '.join(INDEXABLE_SUFFIXES)} files can be indexed.")
    return resolved, resolved.relative_to(vault).as_posix()


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def iter_log_lines(path: Path) -> Iterator[str]:
    """Streams text lines from .log, .gz or the first log inside a .zip, without loading the file."""
    name = path.name.lower()
    if name.endswith(".gz"):
        with gzip.open(path, "rt", encoding="utf-8", errors="ignore") as f:
            yield from f
    elif name.endswith(".zip"):
        with zipfile.ZipFile(path, "r") as z:
            members = [n for n in z.namelist() if n.endswith(".log") or "." not in n.split("/")[-1]]
            if not members:
                return
            with z.open(members[0], "r") as raw:
                for line in raw:
                    yield line.decode("utf-8", errors="ignore")
    else:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            yield from f


def build_chunk_records(
    lines: Iterator[str],
    file_path: str,
    job: IndexJob,
    chunk_lines: int = CHUNK_LINES,
    max_chunks: int = MAX_CHUNKS_PER_FILE,
    max_lines: int = MAX_LINES_PER_FILE,
) -> List[VectorRecord]:
    """Groups lines into masked, deduplicated chunk records. Runs in a worker thread."""
    records: Dict[str, VectorRecord] = {}  # Keyed by masked-text hash, in first-seen order
    buffer: List[Tuple[int, str]] = []

    def flush() -> None:
        if not buffer:
            return
        raw = "\n".join(text for _, text in buffer)
        masked = compact_chunk([mask_line(text) for _, text in buffer])
        digest = hashlib.sha256(masked.encode("utf-8")).hexdigest()
        existing = records.get(digest)
        if existing is not None:
            existing.extra["repeats"] += 1
            job.duplicates += 1
        else:
            # Scanned on the raw text; flagged chunks stay searchable, because dropping
            # them would let an intruder hide lines just by adding trigger phrases
            alerts = VaultLogManager.detect_malicious_vectors(raw)
            extra: Dict[str, Any] = {
                "repeats": 1,
                "block_ids": list(dict.fromkeys(BLOCK_ID_RE.findall(raw)))[:20],
                "flagged": bool(alerts),
            }
            if alerts:
                extra["alerts"] = alerts[:5]
                job.flagged += 1
            records[digest] = VectorRecord(
                file_path=file_path, chunk_index=len(records), text=masked, content_hash=digest,
                kind="chunk", start_line=buffer[0][0], end_line=buffer[-1][0], extra=extra,
            )
        buffer.clear()

    for line_no, line in enumerate(lines, start=1):
        if line_no > max_lines or len(records) >= max_chunks:
            job.truncated = True
            break
        job.lines_read = line_no
        text = line.rstrip("\r\n")
        if not text.strip():
            continue
        buffer.append((line_no, text[:MAX_LINE_CHARS]))
        if len(buffer) == chunk_lines:
            flush()
    if len(records) < max_chunks:
        flush()

    job.chunks = len(records)
    return list(records.values())


class LogIndexer:
    """Schedules and runs indexing jobs for vault files on the server's task group."""

    def __init__(
        self,
        store: VectorStore,
        embedder: Embedder,
        vault: Path = VAULT_PATH,
        max_concurrent: int = MAX_CONCURRENT_JOBS,
        max_active: int = MAX_ACTIVE_JOBS,
        settle_seconds: float = SETTLE_SECONDS,
    ):
        self.store = store
        self.embedder = embedder
        self.vault = Path(vault).resolve()
        self.max_active = max_active
        self.settle_seconds = settle_seconds
        self._limiter = anyio.CapacityLimiter(max_concurrent)
        self._jobs: Dict[str, IndexJob] = {}
        self._jobs_tg: Optional[anyio.abc.TaskGroup] = None
        self._cancel_scope: Optional[anyio.CancelScope] = None
        self._stopping = False
        self.dropped_events = 0      # Watchdog events refused because the queue was full

    # --- lifecycle ---------------------------------------------------------

    async def start(self, task_group: anyio.abc.TaskGroup) -> None:
        """Opens a job task group inside the lifespan group, so stop() can cancel just the jobs."""
        await task_group.start(self._supervise)

    async def _supervise(self, *, task_status=anyio.TASK_STATUS_IGNORED) -> None:
        with anyio.CancelScope() as scope:
            self._cancel_scope = scope
            async with anyio.create_task_group() as tg:
                self._jobs_tg = tg
                task_status.started()
                await anyio.sleep_forever()

    def stop(self) -> None:
        self._stopping = True
        if self._cancel_scope is not None:
            self._cancel_scope.cancel()
        self._jobs_tg = None

    # --- scheduling ----------------------------------------------------------

    def _active_count(self) -> int:
        return sum(1 for j in self._jobs.values() if j.status in ("queued", "running"))

    def submit(self, raw_path: str) -> IndexJob:
        """
        Queues a file for indexing and returns its job. Raises IndexerBusyError when the
        queue or the index is full, and ValueError or SecuritySandboxViolation for bad paths.
        """
        if self._stopping or self._jobs_tg is None:
            raise IndexerBusyError("The indexer is not running.")
        _, rel = resolve_vault_file(raw_path, self.vault)

        job = self._jobs.get(rel)
        if job is not None and job.status in ("queued", "running"):
            # Coalesce repeated watchdog events: a running job re-reads the file once at the end
            if job.status == "running":
                job.rerun = True
            return job

        if self._active_count() >= self.max_active:
            raise IndexerBusyError(f"{self.max_active} indexing jobs are already queued. Try again shortly.")
        if self.store.count() >= getattr(self.store, "max_vectors", float("inf")):
            raise IndexerBusyError("The search index is full. Delete some log files first.")

        job = IndexJob(file_path=rel)
        self._jobs[rel] = job
        self._trim_history()
        self._jobs_tg.start_soon(self._run, job)
        return job

    def schedule_existing(self) -> int:
        """
        Starts a background pass over every vault file present at startup. It waits for
        free queue slots instead of hitting the cap, and unchanged files are skipped by hash.
        """
        if self._jobs_tg is None:
            return 0
        paths = [p for p in sorted(self.vault.rglob("*"))
                 if p.is_file() and p.name.lower().endswith(INDEXABLE_SUFFIXES)]
        self._jobs_tg.start_soon(self._catch_up, paths)
        return len(paths)

    async def _catch_up(self, paths: List[Path]) -> None:
        for path in paths:
            while self._active_count() >= self.max_active and not self._stopping:
                await anyio.sleep(0.5)
            if self._stopping:
                return
            try:
                self.submit(path.relative_to(self.vault).as_posix())
            except IndexerBusyError as exc:
                logger.info("🧭 Startup indexing stopped: %s", exc)
                return
            except (ValueError, SecuritySandboxViolation) as exc:
                logger.warning("🧭 Skipping %s at startup: %s", path.name, exc)

    async def handle_vault_event(self, event: Dict[str, Any]) -> None:
        """Called by the watchdog broadcaster for each vault change."""
        rel = str(event.get("relative_file_path") or "")
        if not rel.lower().endswith(INDEXABLE_SUFFIXES):
            return
        try:
            if event.get("action") == "deleted":
                await self.remove(rel)
            else:
                self.submit(rel)
        except IndexerBusyError as exc:
            self.dropped_events += 1
            logger.warning("🧭 Indexing event dropped for %s: %s", rel, exc)
        except (ValueError, SecuritySandboxViolation) as exc:
            logger.warning("🧭 Ignoring vault event for %s: %s", rel, exc)
        except Exception as exc:
            # Never let one bad event stop the broadcaster that feeds the dashboard
            logger.error("🧭 Vault event for %s failed: %s", rel, exc)

    async def remove(self, raw_path: str) -> int:
        """Removes a file's vectors (used by delete-log and watchdog deletes)."""
        _, rel = resolve_vault_file(raw_path, self.vault)
        job = self._jobs.get(rel)
        if job is not None and job.status == "running":
            job.rerun = True  # The job sees the file is gone and clears anything it added
        return await anyio.to_thread.run_sync(self.store.delete_by_file, rel)

    def status(self) -> List[Dict[str, Any]]:
        return [j.public() for j in sorted(self._jobs.values(), key=lambda j: -j.updated_at)]

    def _trim_history(self, keep: int = 50) -> None:
        finished = [j for j in self._jobs.values() if j.status not in ("queued", "running")]
        for old in sorted(finished, key=lambda j: j.updated_at)[:-keep or None]:
            self._jobs.pop(old.file_path, None)

    # --- execution -----------------------------------------------------------

    async def _run(self, job: IndexJob) -> None:
        await anyio.sleep(self.settle_seconds)
        async with self._limiter:
            job.status = "running"
            try:
                while True:
                    job.rerun = False
                    await self._index_once(job)
                    if not job.rerun or self._stopping:
                        break
            except VectorStoreFullError as exc:
                job.status, job.detail = "failed", "The search index is full."
                logger.warning("🧭 %s not fully indexed: %s", job.file_path, exc)
            except Exception as exc:
                # Details stay in the server log; status only shows a short reason
                job.status, job.detail = "failed", type(exc).__name__
                logger.error("🧭 Indexing failed for %s: %s", job.file_path, exc, exc_info=True)
            finally:
                job.updated_at = time.time()

    async def _index_once(self, job: IndexJob) -> None:
        path, rel = resolve_vault_file(job.file_path, self.vault)
        if not path.is_file():
            removed = await anyio.to_thread.run_sync(self.store.delete_by_file, rel)
            job.status, job.detail = "removed", f"{removed} documents removed"
            return

        file_hash = await anyio.to_thread.run_sync(file_sha256, path)
        if await anyio.to_thread.run_sync(self.store.get_file_hash, rel) == file_hash:
            job.status, job.detail = "unchanged", "Already indexed at this version."
            return

        for counter in ("lines_read", "chunks", "duplicates", "added", "flagged"):
            setattr(job, counter, 0)
        job.truncated = False
        records = await anyio.to_thread.run_sync(
            lambda: build_chunk_records(iter_log_lines(path), rel, job)
        )

        await anyio.to_thread.run_sync(self.store.delete_by_file, rel)
        for start in range(0, len(records), EMBED_BATCH):
            if self._stopping or job.rerun:
                return  # Superseded; the next pass starts again from a clean slate
            batch = records[start:start + EMBED_BATCH]
            vectors = await self.embedder.embed_documents([r.text for r in batch])
            job.added += await anyio.to_thread.run_sync(self.store.add, batch, vectors)
            job.updated_at = time.time()

        await anyio.to_thread.run_sync(self.store.set_file_hash, rel, file_hash)
        job.status = "indexed"
        job.detail = "Stopped at the per-file limit." if job.truncated else ""
        logger.info("🧭 Indexed %s: %d chunks (%d repeats folded, %d flagged)",
                    rel, job.added, job.duplicates, job.flagged)