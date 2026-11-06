# Builds realistic raw HDFS log text from real Loghub event sequences, for tests. Each event
# is rendered from its official template, and every rendered line is checked to parse back to
# the same event, so the tests exercise the real parser rather than a shortcut.

import csv
import random
from pathlib import Path

from services.hdfs_parsing import BLOCK_ID_RE, TemplateMatcher, stamp_to_seconds

BACKEND = Path(__file__).resolve().parents[1]
SAMPLE = BACKEND.parent / "model" / "data" / "processed" / "hdfs_sessions_sample.csv"
TEMPLATES = BACKEND / "models" / "HDFS_log_templates.csv"


def _render(template: str, block_id: str, rng: random.Random) -> str:
    pieces = template.split("[*]")
    out, used_block = [pieces[0]], False
    for piece in pieces[1:]:
        if not used_block:
            out.append(f" {block_id} ")
            used_block = True
        else:
            out.append(f" 10.250.{rng.randint(1, 20)}.{rng.randint(1, 250)}:50010 ")
        out.append(piece)
    return " ".join("".join(out).split())


def load_sample(limit=None):
    with open(SAMPLE, encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    return rows[:limit] if limit else rows


def render_log(rows, seed: int = 7) -> str:
    """Interleaves the sessions' lines in time order, like a real HDFS log."""
    rng = random.Random(seed)
    matcher = TemplateMatcher(TEMPLATES)
    templates = {}
    with open(TEMPLATES, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            templates[r["EventId"]] = r["EventTemplate"]

    lines = []
    for order, row in enumerate(rows):
        events = row["EventSequence"].split()
        start, end = stamp_to_seconds(row["FirstTimestamp"]), stamp_to_seconds(row["LastTimestamp"])
        times = sorted([start, end] + [rng.randint(start, end) for _ in range(max(0, len(events) - 2))])[:len(events)]
        for i, event in enumerate(events):
            message = _render(templates[event], row["BlockId"], rng)
            assert matcher.match(message) == event and BLOCK_ID_RE.search(message), (event, message)
            t = times[i] if len(events) > 1 else start
            import time as _t
            stamp = _t.strftime("%y%m%d %H%M%S", _t.gmtime(t))
            lines.append((t, order, i, f"{stamp} {rng.randint(1, 300)} INFO dfs.DataNode: {message}"))
    lines.sort()
    return "\n".join(line for *_, line in lines) + "\n"