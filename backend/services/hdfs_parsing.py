# HDFS parsing shared by the CLI (cli_sessions, cli_features) and the server (detection,
# indexer). Moved here from the CLI tools so the server builds exactly the same events and
# features as the pipeline that was validated against Loghub on all 575,061 blocks.

from __future__ import annotations

import csv
import gzip
import re
from calendar import timegm
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional

BLOCK_ID_RE = re.compile(r"blk_-?\d+")
STAMP_RE = re.compile(r"^\d{12}$")

# Templates whose wording reports a problem. Derived from template text rather than hand-picked,
# so the rule is explainable. Note: E4 ("Got exception while serving") matches, but also occurs in
# about a third of normal sessions (clients disconnecting mid-read), so the model must weigh it.
ERROR_WORDS = re.compile(r"exception|error|fail|interrupt|timed out", re.IGNORECASE)


def open_text(path, mode: str = "r"):
    """Opens plain or gzipped text files transparently."""
    path = Path(path)
    if path.suffix == ".gz":
        return gzip.open(path, mode + "t", encoding="utf-8", newline="")
    return open(path, mode, encoding="utf-8", newline="")


class TemplateMatcher:
    """Assigns an event ID to a log message using the official Loghub template file."""

    def __init__(self, template_path: Path):
        self.templates = []  # (specificity, event_id, anchor, compiled_regex)
        with open_text(template_path) as f:
            for row in csv.DictReader(f):
                event_id, template = row["EventId"].strip(), row["EventTemplate"].strip()
                pieces = [p for p in template.split("[*]") if p]
                pattern = ".*?".join(re.escape(p) for p in pieces)
                if not template.startswith("[*]"):
                    pattern = "^" + pattern
                if not template.endswith("[*]"):
                    pattern = pattern + "$"
                anchor = max(pieces, key=len)
                specificity = sum(len(p) for p in pieces)
                self.templates.append((specificity, event_id, anchor, re.compile(pattern, re.DOTALL)))
        self.templates.sort(key=lambda t: t[0], reverse=True)

    @property
    def event_ids(self) -> list[str]:
        return [t[1] for t in self.templates]

    def match(self, message: str) -> Optional[str]:
        for _, event_id, anchor, regex in self.templates:
            if anchor in message and regex.search(message):
                return event_id
        return None


_EPOCH_CACHE: dict[str, int] = {}

def to_epoch(stamp: str) -> int:
    """Converts an HDFS 'yymmddHHMMSS' stamp to epoch seconds"""
    value = _EPOCH_CACHE.get(stamp)
    if value is None:
        yy, mo, dd, hh, mi, ss = (int(stamp[i:i + 2]) for i in range(0, 12, 2))
        value = timegm((2000 + yy, mo, dd, hh, mi, ss, 0, 0, 0))
        if len(_EPOCH_CACHE) < 500_000:  # Bounded, since the server sees untrusted stamps
            _EPOCH_CACHE[stamp] = value
    return value


def skeleton(message: str) -> str:
    """Masks variable parts so unmatched lines can be grouped into readable patterns."""
    message = BLOCK_ID_RE.sub("blk_<*>", message)
    return re.sub(r"\d+(?:[.:]\d+)*", "<n>", message)


def load_templates(path: Path) -> tuple[list[str], set[str]]:
    """Returns event IDs in numeric order (E1..E29) and the subset whose text reports a problem."""
    with open_text(path) as f:
        rows = list(csv.DictReader(f))
    event_ids = sorted((r["EventId"].strip() for r in rows), key=lambda e: int(e[1:]))
    error_ids = {r["EventId"].strip() for r in rows if ERROR_WORDS.search(r["EventTemplate"])}
    return event_ids, error_ids


def stamp_to_seconds(stamp: str) -> int:
    """'yymmddHHMMSS' -> epoch seconds (exact across month and year boundaries)."""
    yy, mo, dd, hh, mi, ss = (int(stamp[i:i + 2]) for i in range(0, 12, 2))
    return timegm((2000 + yy, mo, dd, hh, mi, ss, 0, 0, 0))


def feature_names(event_ids: list[str], has_intervals: bool) -> list[str]:
    names = [f"f_cnt_{e}" for e in event_ids]
    names += ["f_num_events", "f_num_unique_events", "f_duration_sec"]
    if has_intervals:
        names += ["f_max_gap_sec", "f_mean_gap_sec"]
    names += [
        "f_inv_unfinished_receives",     # E5 - (E9 + E6)
        "f_inv_unrecorded_receives",     # E5 - E26
        "f_inv_undeleted_invalidations", # E23 - E21
        "f_missing_completion",          # no E9 and no E6
        "f_missing_namenode_record",     # no E26
        "f_num_error_events",
        "f_ends_in_error",
    ]
    return names


def extract(row: dict, event_ids: list[str], error_ids: set[str], has_intervals: bool) -> list:
    """One session -> one feature vector."""
    seq = row["EventSequence"].split()
    counts = Counter(seq)
    c = lambda e: counts.get(e, 0)

    values = [c(e) for e in event_ids]
    values += [len(seq), len(counts),
               stamp_to_seconds(row["LastTimestamp"]) - stamp_to_seconds(row["FirstTimestamp"])]
    if has_intervals:
        gaps = [int(g) for g in row["TimeIntervals"].split()]
        values += [max(gaps) if gaps else 0, round(sum(gaps) / len(gaps), 3) if gaps else 0]

    # HDFS block-lifecycle invariants. Each holds in >= 99.7% of normal sessions in the training
    # window (checked before modelling), so a non-zero residual means a lifecycle step went missing.
    values += [
        c("E5") - (c("E9") + c("E6")),  # every "Receiving block" should end in a "Received block"
        c("E5") - c("E26"),             # every received replica should be recorded by the NameNode
        c("E23") - c("E21"),            # every replica marked invalid should actually be deleted
        int(c("E9") + c("E6") == 0),
        int(c("E26") == 0),
        sum(counts[e] for e in error_ids if e in counts),
        int(bool(seq) and seq[-1] in error_ids),
    ]
    return values


# --- In-memory session building (server side) -----------------------------------

_HEADER_LABELS = {"date", "version", "remote_addr", "timestamp", "priority"}


def split_hdfs_line(line: str) -> Optional[tuple[str, str, str]]:
    """
    Splits one raw HDFS line into (date, time, message) the same way 'anomalous cleaner
    clean --preset hdfs' does: space-split, first five fields are columns, the rest is the
    message re-joined with single spaces. Returns None for headers and malformed stamps.
    """
    line = line.strip()
    if not line or line.startswith(("#", "//")):
        return None
    parts = [p for p in line.split(" ") if p]
    if parts[0].lower() in _HEADER_LABELS or len(parts) < 6:
        return None
    date, time_ = parts[0], parts[1]
    if not STAMP_RE.match(date + time_):
        return None
    return date, time_, " ".join(parts[5:])


@dataclass
class SessionTrace:
    events: List[str] = field(default_factory=list)
    gaps: List[int] = field(default_factory=list)
    first_stamp: str = ""
    last_stamp: str = ""
    first_line: int = 0
    last_line: int = 0

    def as_row(self) -> dict:
        """The CSV row shape that extract() expects, so features match the CLI exactly."""
        return {
            "EventSequence": " ".join(self.events),
            "FirstTimestamp": self.first_stamp,
            "LastTimestamp": self.last_stamp,
            "TimeIntervals": " ".join(map(str, self.gaps)),
        }


@dataclass
class SessionBuildStats:
    lines_read: int = 0
    no_block: int = 0
    unmatched: int = 0
    malformed: int = 0
    truncated: bool = False
    first_stamp: str = ""
    last_stamp: str = ""


def build_sessions(
    lines,
    matcher: TemplateMatcher,
    max_lines: int = 2_000_000,
    max_sessions: int = 200_000,
) -> tuple[Dict[str, SessionTrace], SessionBuildStats]:
    """
    Groups raw HDFS lines into one session per block, mirroring 'sessions build --intervals'.
    Caps on lines and sessions bound memory and time for untrusted uploads.
    """
    sessions: Dict[str, SessionTrace] = {}
    stats = SessionBuildStats()
    for line_no, line in enumerate(lines, start=1):
        if line_no > max_lines:
            stats.truncated = True
            break
        stats.lines_read = line_no
        parsed = split_hdfs_line(line)
        if parsed is None:
            stats.malformed += 1
            continue
        date, time_, message = parsed
        block_ids = list(dict.fromkeys(BLOCK_ID_RE.findall(message)))
        if not block_ids:
            stats.no_block += 1
            continue
        event_id = matcher.match(message)
        if event_id is None:
            stats.unmatched += 1
            continue

        stamp = date + time_
        if not stats.first_stamp or stamp < stats.first_stamp:
            stats.first_stamp = stamp
        if stamp > stats.last_stamp:
            stats.last_stamp = stamp
        for block_id in block_ids:
            trace = sessions.get(block_id)
            if trace is None:
                if len(sessions) >= max_sessions:
                    stats.truncated = True
                    continue
                sessions[block_id] = SessionTrace([event_id], [], stamp, stamp, line_no, line_no)
            else:
                trace.events.append(event_id)
                trace.gaps.append(to_epoch(stamp) - to_epoch(trace.last_stamp))
                trace.last_stamp = stamp
                trace.last_line = line_no
    return sessions, stats