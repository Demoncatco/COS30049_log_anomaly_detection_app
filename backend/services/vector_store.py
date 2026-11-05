# Local vector store for uploaded log contents and session documents.
# Vectors and metadata are saved in SQLite, and a numpy copy of the vectors is kept in
# memory so cosine search is a single matrix product. All SQL uses ? placeholders.

from __future__ import annotations

import json
import logging
import os
import sqlite3
import threading
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

import numpy as np
from pydantic import BaseModel, Field

logger = logging.getLogger("VectorStore")

# Kept outside vault/ so the vault watcher ignores index writes and uploads can't reach it
INDEX_DIR = Path(__file__).resolve().parents[1] / "data" / "index"
DEFAULT_DB_PATH = INDEX_DIR / "vectors.sqlite3"
# Upper limit on stored vectors, so a flood of uploads cannot exhaust memory
DEFAULT_MAX_VECTORS = int(os.getenv("VECTOR_STORE_MAX_VECTORS", "200000"))
ALLOWED_KINDS = frozenset({"chunk", "session"})


class VectorRecord(BaseModel):
    """One log chunk or session document to store, before it has an id."""
    file_path: str = Field(..., description="Vault-relative path of the source log file.")
    chunk_index: int = Field(..., ge=0, description="Position of this chunk within the file.")
    text: str = Field(..., description="Masked text that was embedded.")
    content_hash: str = Field(..., description="SHA-256 of the text, used to skip duplicates.")
    kind: str = Field("chunk", description="'chunk' for raw log text, 'session' for session documents.")
    start_line: Optional[int] = Field(None, ge=1, description="First source line, if known.")
    end_line: Optional[int] = Field(None, ge=1, description="Last source line, if known.")
    extra: Dict[str, Any] = Field(default_factory=dict, description="Small JSON metadata (block id, score, cluster).")


class SearchHit(BaseModel):
    """
    One search result returned to the API and agent tools.
    `text` is log content, so it must be treated as untrusted data, never instructions.
    """
    id: int
    score: float = Field(..., description="Cosine similarity; higher is closer.")
    file_path: str
    chunk_index: int
    kind: str
    start_line: Optional[int] = None
    end_line: Optional[int] = None
    text: str
    extra: Dict[str, Any] = Field(default_factory=dict)


class VectorStoreFullError(RuntimeError):
    """Raised when an add would exceed the vector limit (the indexer returns a 503)."""


class EmbeddingDimensionError(ValueError):
    """Raised when a vector's length does not match the index."""


class VectorStore(ABC):
    """
    Interface used by the indexer, search endpoint and agent tools.
    Another backend (such as FAISS) can replace NumpySQLiteVectorStore without changing callers.
    """

    @abstractmethod
    def add(self, records: Sequence[VectorRecord], vectors: np.ndarray) -> int:
        """Stores records and returns how many were new."""

    @abstractmethod
    def search(
        self,
        query_vector: np.ndarray,
        k: int = 5,
        file_path: Optional[str] = None,
        kind: Optional[str] = None,
        min_score: Optional[float] = None,
    ) -> List[SearchHit]:
        """Returns up to k nearest documents, optionally limited to one file or kind."""

    @abstractmethod
    def delete_by_file(self, file_path: str) -> int:
        """Removes every document from one file and returns how many were removed."""

    @abstractmethod
    def get_file_hash(self, file_path: str) -> Optional[str]:
        """Returns the content hash from the file's last indexing, used to skip unchanged files."""

    @abstractmethod
    def set_file_hash(self, file_path: str, file_hash: str) -> None:
        """Records that a file has been indexed at this hash."""

    @abstractmethod
    def count(self, file_path: Optional[str] = None) -> int:
        """Number of stored documents, overall or for one file."""

    @abstractmethod
    def close(self) -> None:
        """Closes the database."""


_SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS documents (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    file_path    TEXT    NOT NULL,
    chunk_index  INTEGER NOT NULL,
    kind         TEXT    NOT NULL,
    start_line   INTEGER,
    end_line     INTEGER,
    text         TEXT    NOT NULL,
    content_hash TEXT    NOT NULL,
    extra        TEXT    NOT NULL DEFAULT '{}',
    embedding    BLOB    NOT NULL,
    created_at   TEXT    NOT NULL,
    UNIQUE (file_path, kind, content_hash)
);

CREATE INDEX IF NOT EXISTS idx_documents_file ON documents (file_path);

CREATE TABLE IF NOT EXISTS files (
    file_path  TEXT PRIMARY KEY,
    file_hash  TEXT NOT NULL,
    indexed_at TEXT NOT NULL
);
"""


class NumpySQLiteVectorStore(VectorStore):
    """
    Brute-force cosine search over an in-memory numpy matrix, persisted in SQLite.
    Fast enough for a laptop-sized vault (about 13 ms over 50,000 vectors).
    """

    def __init__(
        self,
        embedding_model: str,
        dimension: int,
        db_path: Path = DEFAULT_DB_PATH,
        max_vectors: int = DEFAULT_MAX_VECTORS,
    ):
        if dimension <= 0:
            raise ValueError("Embedding dimension must be positive.")

        self.embedding_model = embedding_model
        self.dimension = int(dimension)
        self.max_vectors = int(max_vectors)
        self.db_path = Path(db_path)
        # Guards SQLite and the numpy arrays together, so a search never sees a half-finished add
        self._lock = threading.RLock()

        self._prepare_directory()
        # Indexing and requests run in different worker threads; self._lock serialises access
        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.executescript(_SCHEMA)
        self._restrict_file_permissions()
        self._check_model_compatibility()

        # Row-aligned arrays: _matrix[i] belongs to document _ids[i]
        self._ids = np.empty(0, dtype=np.int64)
        self._files = np.empty(0, dtype=object)
        self._kinds = np.empty(0, dtype=object)
        self._matrix = np.empty((0, self.dimension), dtype=np.float32)
        self._load_matrix()

    def _prepare_directory(self) -> None:
        """Creates the index folder readable only by the current OS user (like vault Rule 1)."""
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        try:
            os.chmod(self.db_path.parent, 0o700)
        except OSError:
            pass  # Windows ignores POSIX modes

    def _restrict_file_permissions(self) -> None:
        for suffix in ("", "-wal", "-shm"):
            candidate = Path(str(self.db_path) + suffix)
            if candidate.exists():
                try:
                    os.chmod(candidate, 0o600)
                except OSError:
                    pass

    def _check_model_compatibility(self) -> None:
        """
        Clears the index if it was built with a different embedding model, since vectors
        from different models can't be compared. Forgetting the file hashes makes the
        indexer re-embed every file.
        """
        with self._lock:
            rows = dict(self._conn.execute("SELECT key, value FROM meta").fetchall())
            stored_model = rows.get("embedding_model")
            stored_dim = rows.get("dimension")

            if stored_model is None:
                self._write_meta()
                return

            if stored_model != self.embedding_model or int(stored_dim or 0) != self.dimension:
                logger.warning("Embedding model changed (%s -> %s). Clearing the index.",
                               stored_model, self.embedding_model)
                with self._conn:
                    self._conn.execute("DELETE FROM documents")
                    self._conn.execute("DELETE FROM files")
                self._write_meta()

    def _write_meta(self) -> None:
        with self._conn:
            self._conn.execute("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
                               ("embedding_model", self.embedding_model))
            self._conn.execute("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
                               ("dimension", str(self.dimension)))

    def _load_matrix(self) -> None:
        """Rebuilds the in-memory arrays from SQLite at startup."""
        with self._lock:
            rows = self._conn.execute(
                "SELECT id, file_path, kind, embedding FROM documents ORDER BY id"
            ).fetchall()

            ids, files, kinds, vectors = [], [], [], []
            for doc_id, file_path, kind, blob in rows:
                vec = np.frombuffer(blob, dtype=np.float32)
                if vec.shape[0] != self.dimension:
                    # Skip a corrupted row rather than break every search
                    logger.warning("Skipping document %s with a %d-dim vector.", doc_id, vec.shape[0])
                    continue
                ids.append(doc_id)
                files.append(file_path)
                kinds.append(kind)
                vectors.append(vec)

            if vectors:
                self._ids = np.asarray(ids, dtype=np.int64)
                self._files = np.asarray(files, dtype=object)
                self._kinds = np.asarray(kinds, dtype=object)
                self._matrix = np.vstack(vectors).astype(np.float32)
                logger.info("Loaded %d vectors from %s", len(self._ids), self.db_path.name)

    def _normalise_rows(self, vectors: np.ndarray) -> np.ndarray:
        """Checks shape and values, then scales rows to unit length so a dot product is cosine."""
        arr = np.asarray(vectors, dtype=np.float32)
        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        if arr.ndim != 2 or arr.shape[1] != self.dimension:
            raise EmbeddingDimensionError(
                f"Expected vectors of length {self.dimension}, got shape {tuple(arr.shape)}."
            )
        if not np.all(np.isfinite(arr)):
            raise EmbeddingDimensionError("Vectors contain NaN or infinite values.")
        norms = np.linalg.norm(arr, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        return arr / norms

    @staticmethod
    def _check_kind(kind: Optional[str]) -> None:
        if kind is not None and kind not in ALLOWED_KINDS:
            raise ValueError(f"Unknown document kind '{kind}'. Allowed: {sorted(ALLOWED_KINDS)}.")

    @staticmethod
    def _now() -> str:
        return datetime.now(timezone.utc).isoformat()

    def add(self, records: Sequence[VectorRecord], vectors: np.ndarray) -> int:
        if len(records) == 0:
            return 0
        matrix = self._normalise_rows(vectors)
        if matrix.shape[0] != len(records):
            raise ValueError(f"{len(records)} records but {matrix.shape[0]} vectors.")
        for record in records:
            self._check_kind(record.kind)

        with self._lock:
            if len(self._ids) + len(records) > self.max_vectors:
                raise VectorStoreFullError(
                    f"Index holds {len(self._ids)} of {self.max_vectors} vectors; "
                    f"adding {len(records)} would exceed the limit."
                )

            new_ids, new_files, new_kinds, new_rows = [], [], [], []
            created_at = self._now()
            # One transaction per batch: either every new row is saved or none are
            with self._conn:
                for record, vec in zip(records, matrix):
                    cursor = self._conn.execute(
                        """
                        INSERT OR IGNORE INTO documents
                            (file_path, chunk_index, kind, start_line, end_line,
                             text, content_hash, extra, embedding, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            record.file_path,
                            record.chunk_index,
                            record.kind,
                            record.start_line,
                            record.end_line,
                            record.text,
                            record.content_hash,
                            json.dumps(record.extra, ensure_ascii=False, default=str),
                            vec.astype(np.float32).tobytes(),
                            created_at,
                        ),
                    )
                    # rowcount is 0 when UNIQUE(file_path, kind, content_hash) skipped a duplicate
                    if cursor.rowcount == 1:
                        new_ids.append(cursor.lastrowid)
                        new_files.append(record.file_path)
                        new_kinds.append(record.kind)
                        new_rows.append(vec)

            # Update the in-memory arrays only after the commit has succeeded
            if new_ids:
                self._ids = np.concatenate([self._ids, np.asarray(new_ids, dtype=np.int64)])
                self._files = np.concatenate([self._files, np.asarray(new_files, dtype=object)])
                self._kinds = np.concatenate([self._kinds, np.asarray(new_kinds, dtype=object)])
                self._matrix = np.vstack([self._matrix, np.vstack(new_rows)])

            self._restrict_file_permissions()
            return len(new_ids)

    def search(
        self,
        query_vector: np.ndarray,
        k: int = 5,
        file_path: Optional[str] = None,
        kind: Optional[str] = None,
        min_score: Optional[float] = None,
    ) -> List[SearchHit]:
        self._check_kind(kind)
        k = max(1, min(int(k), 50))  # The API caps k too; this guards direct callers
        query = self._normalise_rows(query_vector)[0]

        with self._lock:
            if len(self._ids) == 0:
                return []

            # Filters are a numpy mask, not SQL. With no filter, score the matrix without copying it
            if file_path is None and kind is None:
                candidates = np.arange(len(self._ids))
                scores = self._matrix @ query
            else:
                mask = np.ones(len(self._ids), dtype=bool)
                if file_path is not None:
                    mask &= self._files == file_path
                if kind is not None:
                    mask &= self._kinds == kind
                candidates = np.flatnonzero(mask)
                if candidates.size == 0:
                    return []
                scores = self._matrix[candidates] @ query

            # argpartition finds the top k without sorting every score
            top = min(k, candidates.size)
            best = np.argpartition(-scores, top - 1)[:top]
            best = best[np.argsort(-scores[best])]

            picked_ids = [int(self._ids[candidates[i]]) for i in best]
            picked_scores = {int(self._ids[candidates[i]]): float(scores[i]) for i in best}

            # Only "?" placeholders are formatted into the query, never data
            placeholders = ",".join("?" for _ in picked_ids)
            rows = self._conn.execute(
                f"""
                SELECT id, file_path, chunk_index, kind, start_line, end_line, text, extra
                FROM documents WHERE id IN ({placeholders})
                """,
                picked_ids,
            ).fetchall()

        by_id = {row[0]: row for row in rows}
        hits: List[SearchHit] = []
        for doc_id in picked_ids:
            row = by_id.get(doc_id)
            if row is None:
                continue
            score = picked_scores[doc_id]
            if min_score is not None and score < min_score:
                continue
            try:
                extra = json.loads(row[7]) if row[7] else {}
            except json.JSONDecodeError:
                extra = {}
            hits.append(SearchHit(
                id=row[0], score=round(score, 4), file_path=row[1], chunk_index=row[2],
                kind=row[3], start_line=row[4], end_line=row[5], text=row[6], extra=extra,
            ))
        return hits

    def delete_by_file(self, file_path: str) -> int:
        with self._lock:
            with self._conn:
                cursor = self._conn.execute("DELETE FROM documents WHERE file_path = ?", (file_path,))
                self._conn.execute("DELETE FROM files WHERE file_path = ?", (file_path,))
            removed = cursor.rowcount

            if removed and len(self._ids):
                keep = self._files != file_path
                self._ids = self._ids[keep]
                self._files = self._files[keep]
                self._kinds = self._kinds[keep]
                self._matrix = self._matrix[keep]
                logger.info("Removed %d vectors for %s", removed, file_path)
            return removed

    def get_file_hash(self, file_path: str) -> Optional[str]:
        with self._lock:
            row = self._conn.execute(
                "SELECT file_hash FROM files WHERE file_path = ?", (file_path,)
            ).fetchone()
        return row[0] if row else None

    def set_file_hash(self, file_path: str, file_hash: str) -> None:
        with self._lock, self._conn:
            self._conn.execute(
                "INSERT OR REPLACE INTO files (file_path, file_hash, indexed_at) VALUES (?, ?, ?)",
                (file_path, file_hash, self._now()),
            )

    def count(self, file_path: Optional[str] = None) -> int:
        with self._lock:
            if file_path is None:
                return len(self._ids)
            return int(np.count_nonzero(self._files == file_path))

    def list_files(self) -> List[Dict[str, Any]]:
        """Indexed files with their document counts, for status checks and the agent."""
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT f.file_path, f.file_hash, f.indexed_at, COUNT(d.id)
                FROM files f LEFT JOIN documents d ON d.file_path = f.file_path
                GROUP BY f.file_path ORDER BY f.file_path
                """
            ).fetchall()
        return [
            {"file_path": r[0], "file_hash": r[1], "indexed_at": r[2], "documents": r[3]}
            for r in rows
        ]

    def close(self) -> None:
        with self._lock:
            try:
                self._conn.close()
            except Exception:
                pass