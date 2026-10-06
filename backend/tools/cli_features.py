import csv
import gzip
import hashlib
import math
import re
from calendar import timegm
from collections import Counter
from pathlib import Path
from typing import Optional
import typer
from rich.console import Console
from rich.table import Table

from cli import format_local_path

cli = typer.Typer(help="🧮 Turns block sessions into fixed-length numeric feature vectors.")
console = Console()

csv.field_size_limit(2**31 - 1)  # long EventSequence fields (2**31 - 1 is safe on Windows)

# Templates whose wording reports a problem. Derived from template text rather than hand-picked,
# so the rule is explainable. Note: E4 ("Got exception while serving") matches, but also occurs in
# about a third of normal sessions (clients disconnecting mid-read), so the model must weigh it.
ERROR_WORDS = re.compile(r"exception|error|fail|interrupt|timed out", re.IGNORECASE)

META_COLUMNS = ["BlockId", "Label", "Split", "EvalAnomalyType", "SequenceHash"]


def open_text(path, mode: str = "r"):
    """Opens plain or gzipped text files transparently."""
    path = Path(path)
    if path.suffix == ".gz":
        return gzip.open(path, mode + "t", encoding="utf-8", newline="")
    return open(path, mode, encoding="utf-8", newline="")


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


def load_types(reference: Path) -> dict[str, str]:
    """Loghub anomaly subtype codes."""
    with open_text(reference) as f:
        return {r["BlockId"]: (str(int(float(r["Type"]))) if r["Type"] else "") for r in csv.DictReader(f)}


@cli.command("build")
def build(
    sessions_file: Path = typer.Option(..., "--sessions", "-s", help="Session CSV from 'anomalous sessions build' (.csv or .csv.gz)."),
    templates: Path = typer.Option(..., "--templates", "-t", help="HDFS_log_templates.csv (defines E1..E29 and the error events)."),
    output_file: Path = typer.Option(..., "--output", "-o", help="Feature CSV to write (.csv or .csv.gz)."),
    split_quantile: Optional[float] = typer.Option(None, "--split-quantile", help="Time-based split: sessions starting before this quantile of start times are 'train', the rest 'test' (e.g. 0.7)."),
    reference: Optional[Path] = typer.Option(None, "--reference", "-r", help="Event_traces.csv(.gz): adds EvalAnomalyType for evaluation (never used as a feature)."),
    check_matrix: Optional[Path] = typer.Option(None, "--check-matrix", help="Event_occurrence_matrix.csv(.gz): confirm our event counts reproduce Loghub's."),
):
    """
    Converts each session's event sequence into a fixed-length numeric vector:
    event counts, size, timing, lifecycle-invariant residuals, and error indicators.
    """
    for path in (sessions_file, templates, reference, check_matrix):
        if path is not None and not path.exists():
            console.print(f"[bold red]Error:[/] File not found: '{path}'")
            raise typer.Exit(code=1)
    if split_quantile is not None and not 0 < split_quantile < 1:
        console.print("[bold red]Error:[/] --split-quantile must be between 0 and 1.")
        raise typer.Exit(code=1)

    event_ids, error_ids = load_templates(templates)
    console.print(f"[bold green]🧮 Building features...[/] {len(event_ids)} event types, "
                  f"error events: {', '.join(sorted(error_ids, key=lambda e: int(e[1:])))}")

    # Pass 1 (only when splitting): find the time cutoff
    cutoff = None
    if split_quantile is not None:
        with open_text(sessions_file) as f:
            starts = sorted(r["FirstTimestamp"] for r in csv.DictReader(f))
        cutoff = starts[int(split_quantile * len(starts))]

    types = load_types(reference) if reference else {}

    with open_text(sessions_file) as f:
        reader = csv.DictReader(f)
        has_intervals = "TimeIntervals" in (reader.fieldnames or [])
        names = feature_names(event_ids, has_intervals)
        split_counts: Counter = Counter()

        with open_text(output_file, "w") as out:
            writer = csv.writer(out)
            writer.writerow(META_COLUMNS + names)
            for row in reader:
                split = ("train" if row["FirstTimestamp"] < cutoff else "test") if cutoff else ""
                split_counts[(split, row["Label"])] += 1
                seq_hash = hashlib.md5(row["EventSequence"].encode()).hexdigest()[:16]
                writer.writerow([row["BlockId"], row["Label"], split, types.get(row["BlockId"], ""), seq_hash]
                                + extract(row, event_ids, error_ids, has_intervals))

    summary = Table(title="Feature Build Summary", show_header=True)
    summary.add_column("Property", style="cyan")
    summary.add_column("Value", style="yellow")
    summary.add_row("Sessions", f"{sum(split_counts.values()):,}")
    summary.add_row("Features per session", f"{len(names)}" + ("" if has_intervals else " (no TimeIntervals column: gap features skipped)"))
    if cutoff:
        summary.add_row("Time cutoff (FirstTimestamp)", cutoff)
        for split in ("train", "test"):
            n, a = split_counts[(split, "Normal")], split_counts[(split, "Anomaly")]
            summary.add_row(f"{split.title()} set", f"{n + a:,} ({n:,} Normal / {a:,} Anomaly, {a / max(n + a, 1):.2%} anomalous)")
    summary.add_row("Anomaly types attached", "yes (EvalAnomalyType, evaluation only)" if reference else "no")
    summary.add_row("Output", format_local_path(output_file))
    console.print(summary)

    if check_matrix is not None:
        check(features_file=output_file, matrix=check_matrix)


@cli.command("check")
def check(
    features_file: Path = typer.Option(..., "--features", "-f", help="Feature CSV from 'features build'."),
    matrix: Path = typer.Option(..., "--matrix", "-m", help="Loghub Event_occurrence_matrix.csv(.gz)."),
):
    """Confirms our per-session event counts equal Loghub's Event_occurrence_matrix."""
    console.print("[bold green]🔎 Checking counts against Loghub's occurrence matrix...[/]")
    with open_text(matrix) as f:
        reader = csv.DictReader(f)
        event_cols = [c for c in reader.fieldnames if re.fullmatch(r"E\d+", c)]
        reference = {r["BlockId"]: [int(r[e]) for e in event_cols] for r in reader}

    compared = mismatched = missing = 0
    examples = []
    with open_text(features_file) as f:
        for row in csv.DictReader(f):
            ref = reference.get(row["BlockId"])
            if ref is None:
                missing += 1
                continue
            compared += 1
            ours = [int(row.get(f"f_cnt_{e}", 0)) for e in event_cols]
            if ours != ref:
                mismatched += 1
                if len(examples) < 5:
                    diff = [f"{e}: ours {o} vs {r}" for e, o, r in zip(event_cols, ours, ref) if o != r]
                    examples.append((row["BlockId"], ", ".join(diff[:4])))

    table = Table(title="Count Check Against Event_occurrence_matrix", show_header=True)
    table.add_column("Check", style="cyan")
    table.add_column("Result", style="yellow")
    table.add_row("Blocks compared", f"{compared:,}")
    table.add_row("Identical count vectors", f"{compared - mismatched:,}")
    table.add_row("Mismatched", f"{mismatched:,}")
    table.add_row("Blocks not in matrix", f"{missing:,}")
    console.print(table)
    for block_id, diff in examples:
        console.print(f"[red]✗ {block_id}[/] {diff}")

    if mismatched or missing:
        console.print("[bold red]❌ Count check failed.[/]")
        raise typer.Exit(code=1)
    console.print("[bold green]✨ Event counts reproduce Loghub's matrix exactly.[/]")