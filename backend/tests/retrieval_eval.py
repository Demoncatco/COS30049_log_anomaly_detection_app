# Measures whether vector search finds the right log chunks. Each labelled query has a
# pattern that marks which indexed chunks are relevant, and we report recall@5, hit@5
# and MRR on one HDFS file and one OpenStack file, indexed through the real LogIndexer.
#
# Run from backend/:
#   python tests/retrieval_eval.py build-fixture --hdfs-log ../model/data/raw/HDFS.log   (once)
#   python tests/retrieval_eval.py run                    (nomic embedding model)
#   python tests/retrieval_eval.py run --embedder keyword (keyword baseline, no model needed)

from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import re
import sqlite3
import sys
import types
import tempfile
import time
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Sequence

import anyio
import numpy as np

BACKEND = Path(__file__).resolve().parents[1]
REPO = BACKEND.parent
sys.path.insert(0, str(BACKEND))

# The keyword baseline needs no model, but api.vault still imports llama_cpp via core.errors
try:
    import llama_cpp  # noqa: F401
except ImportError:
    _stub = types.ModuleType("llama_cpp")
    _stub.Llama, _stub.llama_backend_free = None, (lambda: None)
    sys.modules["llama_cpp"] = _stub

HDFS_FIXTURE = BACKEND / "tests" / "fixtures" / "hdfs_eval.log"
OPENSTACK_LOG = REPO / "model" / "data" / "reference" / "loghub_openstack" / "openstack_abnormal.log.gz"
RESULTS_DIR = BACKEND / "tests" / "results"
K = 5


@dataclass(frozen=True)
class LabelledQuery:
    dataset: str       # "hdfs" or "openstack"
    query: str         # Worded as a user would ask, not copied from the log text
    relevant: str      # Regex; a chunk is relevant if its indexed (masked) text matches


QUERIES: List[LabelledQuery] = [
    LabelledQuery("hdfs", "which blocks failed to be deleted", r"Unexpected error trying to delete block"),
    LabelledQuery("hdfs", "replication of a block timed out", r"PendingReplicationMonitor timed out"),
    LabelledQuery("hdfs", "errors while writing a block through the pipeline", r"writeBlock .*received exception|Exception writing block .*to mirror"),
    LabelledQuery("hdfs", "client errors while a block was being served", r"Got exception while serving"),
    LabelledQuery("hdfs", "block copied over to another datanode", r"Transmitted block|Starting thread to transfer block"),
    LabelledQuery("hdfs", "an empty packet arrived for a block", r"Receiving empty packet"),
    LabelledQuery("hdfs", "duplicate report that a block copy was stored", r"Redundant addStoredBlock"),
    LabelledQuery("hdfs", "packet responder thread was interrupted", r"PacketResponder .*Interrupted"),
    LabelledQuery("hdfs", "namenode allocated a new block for a file", r"allocateBlock"),
    LabelledQuery("openstack", "how long did the virtual machine take to build", r"seconds to build instance"),
    LabelledQuery("openstack", "virtual machine was shut down and terminated", r"Terminating instance|Instance destroyed successfully"),
    LabelledQuery("openstack", "instance files were deleted from disk", r"Deleting instance files|Deletion of .* complete"),
    LabelledQuery("openstack", "free memory and disk space on the compute host", r"Total memory:|Total disk:|Final resource view"),
    LabelledQuery("openstack", "unused cached images were removed", r"Removable base files|Removing base or swap file"),
    LabelledQuery("openstack", "API error because no instances were found", r"HTTP exception thrown"),
    LabelledQuery("openstack", "cpu affinity not supported error", r"cpu affinity is not supported"),
    LabelledQuery("openstack", "power state sync between the database and hypervisor", r"sync_power_state|synchronizing instance power states"),
]


class KeywordEmbedder:
    """
    Baseline that hashes words into a fixed-size count vector, so cosine similarity becomes
    keyword overlap. If the embedding model can't beat this, it isn't earning its place.
    """

    def __init__(self, dimension: int = 1024):
        self.dimension = dimension

    def _vector(self, text: str) -> np.ndarray:
        vec = np.zeros(self.dimension, dtype=np.float32)
        for word in re.findall(r"[a-z][a-z_]{2,}", text.lower()):
            digest = hashlib.blake2b(word.encode(), digest_size=8).digest()
            vec[int.from_bytes(digest[:4], "little") % self.dimension] += 1.0
        vec = np.log1p(vec)
        norm = float(np.linalg.norm(vec))
        return vec / norm if norm > 0 else vec

    async def embed_documents(self, texts: Sequence[str]) -> np.ndarray:
        if not texts:
            return np.empty((0, self.dimension), dtype=np.float32)
        return np.vstack([self._vector(t) for t in texts])

    async def embed_query(self, text: str) -> np.ndarray:
        return self._vector(text)


def build_hdfs_fixture(source: Path, dest: Path, head_lines: int = 3000, per_query: int = 3, context: int = 9) -> Dict[str, int]:
    """
    Copies the first `head_lines` of the raw HDFS log, then adds up to `per_query` examples
    of each rarer event with `context` lines either side, so every query has an answer
    hidden among ordinary lines rather than packed together.
    """
    patterns = {q.query: re.compile(q.relevant, re.IGNORECASE) for q in QUERIES if q.dataset == "hdfs"}
    quota = {name: per_query for name in patterns}
    before: deque[str] = deque(maxlen=context)
    out: List[str] = []
    trailing = 0

    def count(line: str) -> bool:
        hit = False
        for name, regex in patterns.items():
            if regex.search(line):
                hit = hit or quota[name] > 0
                quota[name] = max(0, quota[name] - 1)
        return hit

    opener = gzip.open if source.suffix == ".gz" else open
    with opener(source, "rt", encoding="utf-8", errors="ignore") as f:
        for i, line in enumerate(f):
            if i < head_lines:
                out.append(line)
                count(line)
                continue
            if trailing > 0:
                out.append(line)
                count(line)
                trailing -= 1
            elif count(line):
                out.extend(before)
                out.append(line)
                before.clear()
                trailing = context
            else:
                before.append(line)
            if trailing == 0 and not any(quota.values()):
                break
            if i and i % 1_000_000 == 0:
                print(f"  scanned {i:,} lines, still looking for: {[n for n, v in quota.items() if v]}")

    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text("".join(out), encoding="utf-8")
    return {name: per_query - left for name, left in quota.items()}


async def _index_file(indexer, rel: str) -> dict:
    job = indexer.submit(rel)
    last_report = time.perf_counter()
    while job.status in ("queued", "running"):
        await anyio.sleep(0.2)
        if time.perf_counter() - last_report > 5 and job.chunks:
            print(f"    {rel}: embedded {job.added} of {job.chunks} chunks...")
            last_report = time.perf_counter()
    if job.status != "indexed":
        raise RuntimeError(f"Indexing {rel} ended as {job.status}: {job.detail}")
    return job.public()


def copy_head(src: Path, dest: Path, max_lines: int) -> None:
    """Copies the first max_lines lines (0 copies everything), decompressing .gz files."""
    opener = gzip.open if src.suffix == ".gz" else open
    with opener(src, "rt", encoding="utf-8", errors="ignore") as fin, open(dest, "w", encoding="utf-8") as fout:
        for i, line in enumerate(fin):
            if max_lines and i >= max_lines:
                break
            fout.write(line)


async def evaluate(embedder, db_dir: Path, files: Dict[str, Path], max_lines: int = 0) -> List[dict]:
    from services.indexer import LogIndexer
    from services.vector_store import NumpySQLiteVectorStore

    vault = db_dir / "vault"
    vault.mkdir()
    rel_paths = {}
    for dataset, src in files.items():
        rel = f"{dataset}_eval.log"
        # The HDFS fixture is already small and its rare examples sit at the end, so only OpenStack is cut
        copy_head(src, vault / rel, max_lines if dataset == "openstack" else 0)
        rel_paths[dataset] = rel

    probe = await embedder.embed_documents(["probe"])
    store = NumpySQLiteVectorStore(type(embedder).__name__, probe.shape[1], db_path=db_dir / "eval.sqlite3")
    rows: List[dict] = []
    try:
        async with anyio.create_task_group() as tg:
            indexer = LogIndexer(store, embedder, vault=vault, settle_seconds=0)
            await indexer.start(tg)
            for dataset, rel in rel_paths.items():
                started = time.perf_counter()
                job = await _index_file(indexer, rel)
                print(f"  {dataset}: {job['lines_read']:,} lines -> {job['added']} chunks "
                      f"({job['duplicates']} repeats folded) in {time.perf_counter() - started:.1f} s")
            indexer.stop()

        for q in QUERIES:
            rel = rel_paths[q.dataset]
            pattern = re.compile(q.relevant, re.IGNORECASE)
            top = store.search(await embedder.embed_query(q.query), k=K, file_path=rel)
            total_relevant = _count_relevant(store.db_path, rel, pattern)
            flags = [bool(pattern.search(h.text)) for h in top]
            first = next((i + 1 for i, f in enumerate(flags) if f), None)
            rows.append({
                "dataset": q.dataset,
                "query": q.query,
                "relevant_chunks": total_relevant,
                "relevant_in_top5": sum(flags),
                "recall_at_5": (sum(flags) / min(total_relevant, K)) if total_relevant else None,
                "hit_at_5": (1.0 if first else 0.0) if total_relevant else None,
                "reciprocal_rank": (1.0 / first if first else 0.0) if total_relevant else None,
                "top_score": top[0].score if top else None,
            })
    finally:
        store.close()
    return rows


def _count_relevant(db_path: Path, rel: str, pattern: re.Pattern) -> int:
    """Counts relevant chunks among everything indexed for the file (read-only connection)."""
    conn = sqlite3.connect(f"file:{db_path.as_posix()}?mode=ro", uri=True)
    try:
        texts = [r[0] for r in conn.execute("SELECT text FROM documents WHERE file_path = ?", (rel,))]
    finally:
        conn.close()
    return sum(1 for t in texts if pattern.search(t))


def summarise(rows: List[dict]) -> List[dict]:
    summary = []
    for dataset in ("hdfs", "openstack", "all"):
        scored = [r for r in rows if r["recall_at_5"] is not None and dataset in ("all", r["dataset"])]
        if not scored:
            continue
        summary.append({
            "dataset": dataset,
            "queries": len(scored),
            "recall_at_5": round(float(np.mean([r["recall_at_5"] for r in scored])), 3),
            "hit_at_5": round(float(np.mean([r["hit_at_5"] for r in scored])), 3),
            "mrr": round(float(np.mean([r["reciprocal_rank"] for r in scored])), 3),
        })
    return summary


def print_results(rows: List[dict], summary: List[dict], label: str) -> None:
    from rich.console import Console
    from rich.table import Table

    console = Console()
    table = Table(title=f"Retrieval evaluation ({label}, k={K})")
    for col in ("Dataset", "Query", "Relevant", "In top 5", "Recall@5", "RR"):
        table.add_column(col)
    for r in rows:
        missing = r["recall_at_5"] is None
        table.add_row(
            r["dataset"], r["query"], str(r["relevant_chunks"]), str(r["relevant_in_top5"]),
            "[yellow]no relevant chunk[/]" if missing else f"{r['recall_at_5']:.2f}",
            "-" if missing else f"{r['reciprocal_rank']:.2f}",
        )
    console.print(table)

    totals = Table(title="Summary")
    for col in ("Dataset", "Queries", "Recall@5", "Hit@5", "MRR"):
        totals.add_column(col)
    for s in summary:
        totals.add_row(s["dataset"], str(s["queries"]), f"{s['recall_at_5']:.3f}", f"{s['hit_at_5']:.3f}", f"{s['mrr']:.3f}")
    console.print(totals)


def write_csv(rows: List[dict], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def make_embedder(kind: str, model_path: Optional[str], threads: Optional[int] = None):
    if kind == "keyword":
        return KeywordEmbedder(), "keyword baseline"
    if getattr(sys.modules.get("llama_cpp"), "Llama", None) is None:
        sys.exit("llama-cpp-python is not installed. Run: pip install -e .[llm]")
    from core.llm import LLMConfig, LocalModelContext
    import os
    settings = {"embed_model_path": model_path} if model_path else {}
    threads = threads or max(1, (os.cpu_count() or 4) // 2)  # Roughly the physical core count
    config = LLMConfig(**settings, n_threads=threads, n_threads_batch=threads)
    if not Path(config.embed_model_path).is_file():
        sys.exit(f"Embedding model not found at {config.embed_model_path}. See models/README.md.")
    return LocalModelContext(config), Path(config.embed_model_path).name


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    fixture = sub.add_parser("build-fixture", help="Cut the HDFS evaluation file from the raw HDFS.log.")
    fixture.add_argument("--hdfs-log", type=Path, default=REPO / "model" / "data" / "raw" / "HDFS.log")
    fixture.add_argument("--out", type=Path, default=HDFS_FIXTURE)

    run = sub.add_parser("run", help="Index both files and score every labelled query.")
    run.add_argument("--embedder", choices=("model", "keyword"), default="model")
    run.add_argument("--model-path", default=None, help="Embedding GGUF (defaults to LLMConfig).")
    run.add_argument("--hdfs", type=Path, default=HDFS_FIXTURE)
    run.add_argument("--openstack", type=Path, default=OPENSTACK_LOG)
    run.add_argument("--openstack-lines", type=int, default=4000,
                     help="OpenStack lines to use (0 = all 18,434). 4,000 covers every query and keeps a CPU run to a few minutes.")
    run.add_argument("--threads", type=int, default=None, help="CPU threads for the embedding model (default: physical cores).")
    args = parser.parse_args()

    if args.command == "build-fixture":
        if not args.hdfs_log.is_file():
            sys.exit(f"Raw HDFS log not found at {args.hdfs_log} (see model/data/MANIFEST.txt).")
        found = build_hdfs_fixture(args.hdfs_log, args.out)
        print(f"Wrote {args.out}")
        for name, n in found.items():
            print(f"  {n} example(s): {name}")
        return

    for label, path in (("HDFS", args.hdfs), ("OpenStack", args.openstack)):
        if not path.is_file():
            sys.exit(f"{label} evaluation file not found at {path}. Run build-fixture first for HDFS.")

    embedder, label = make_embedder(args.embedder, args.model_path, args.threads)
    with tempfile.TemporaryDirectory() as tmp:
        rows = anyio.run(evaluate, embedder, Path(tmp), {"hdfs": args.hdfs, "openstack": args.openstack}, args.openstack_lines)
    if hasattr(embedder, "close"):
        embedder.close()

    summary = summarise(rows)
    print_results(rows, summary, label)
    out = RESULTS_DIR / f"retrieval_eval_{args.embedder}.csv"
    write_csv(rows, out)
    write_csv(summary, out.with_name(out.stem + "_summary.csv"))
    print(f"Saved {out.relative_to(BACKEND).as_posix()} and its _summary.csv")


if __name__ == "__main__":
    main()