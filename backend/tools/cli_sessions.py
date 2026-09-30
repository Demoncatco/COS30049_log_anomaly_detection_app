import csv
import gzip
import re
from calendar import timegm
from collections import Counter
from pathlib import Path
from typing import Optional
import typer
from rich.console import Console
from rich.progress import Progress, SpinnerColumn, TextColumn
from rich.table import Table

from cli import format_local_path

cli = typer.Typer(help="🧩 Groups cleaned HDFS log lines into block sessions of structured events.")
console = Console()

# Long sessions produce very long EventSequence fields; lift the csv default (128 KB).
# 2**31 - 1 rather than sys.maxsize, which overflows on Windows.
csv.field_size_limit(2**31 - 1)

BLOCK_ID_RE = re.compile(r"blk_-?\d+")
SESSION_COLUMNS = ["BlockId", "Label", "NumEvents", "NumUniqueEvents",
                   "EventSequence", "FirstTimestamp", "LastTimestamp"]


def open_text(path: Path, mode: str = "r"):
    """Opens plain or gzipped text files transparently"""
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
        _EPOCH_CACHE[stamp] = value
    return value


def skeleton(message: str) -> str:
    """Masks variable parts so unmatched lines can be grouped into readable patterns."""
    message = BLOCK_ID_RE.sub("blk_<*>", message)
    return re.sub(r"\d+(?:[.:]\d+)*", "<n>", message)


def load_labels(path: Path) -> dict[str, str]:
    with open_text(path) as f:
        return {row["BlockId"]: row["Label"] for row in csv.DictReader(f)}


@cli.command("build")
def build(
    input_file: Path = typer.Option(..., "--input", "-i", help="Cleaned line CSV from 'anomalous cleaner clean --preset hdfs'."),
    templates: Path = typer.Option(..., "--templates", "-t", help="Loghub HDFS_log_templates.csv (EventId, EventTemplate)."),
    output_file: Path = typer.Option(..., "--output", "-o", help="Session CSV to write (.csv or .csv.gz)."),
    labels_file: Optional[Path] = typer.Option(None, "--labels", "-l", help="anomaly_label.csv(.gz). Omit for unlabeled (inference) data."),
    intervals: bool = typer.Option(False, "--intervals", help="Add a TimeIntervals column (seconds between consecutive events)."),
    unmatched_file: Optional[Path] = typer.Option(None, "--unmatched", help="Write every line that matched no template here, for inspection."),
    validate_against: Optional[Path] = typer.Option(None, "--validate-against", help="Loghub Event_traces.csv(.gz) to check the result against."),
):
    """Streams cleaned HDFS lines, assigns each an event ID from the official templates,and groups events into one session per block ID."""
    for path in (input_file, templates, labels_file):
        if path is not None and not path.exists():
            console.print(f"[bold red]Error:[/] File not found: '{path}'")
            raise typer.Exit(code=1)

    matcher = TemplateMatcher(templates)
    console.print(f"[bold green]🧩 Building sessions...[/] {len(matcher.templates)} templates loaded")

    sessions: dict[str, list[str]] = {}
    first_seen: dict[str, str] = {}
    last_seen: dict[str, str] = {}
    gaps: dict[str, list[int]] = {}
    event_counts: Counter = Counter()
    unmatched_patterns: Counter = Counter()
    lines_read = no_block = unmatched = 0

    unmatched_out = open_text(unmatched_file, "w") if unmatched_file else None
    try:
        with open_text(input_file) as infile, Progress(
            SpinnerColumn(), TextColumn("[progress.description]{task.description}"), transient=True
        ) as progress:
            task = progress.add_task("Matching templates...", total=None)
            reader = csv.DictReader(infile)
            missing = {"date", "time", "message"} - set(reader.fieldnames or [])
            if missing:
                console.print(f"[bold red]Error:[/] Input is missing columns {sorted(missing)}. "
                              "Run it through 'anomalous cleaner clean --preset hdfs' first.")
                raise typer.Exit(code=1)

            for row in reader:
                lines_read += 1
                if lines_read % 250_000 == 0:
                    progress.update(task, description=f"Matching templates... {lines_read:,} lines")

                message = row["message"]
                block_ids = list(dict.fromkeys(BLOCK_ID_RE.findall(message)))  
                if not block_ids:
                    no_block += 1
                    continue

                event_id = matcher.match(message)
                if event_id is None:
                    unmatched += 1
                    unmatched_patterns[skeleton(message)] += 1
                    if unmatched_out:
                        unmatched_out.write(message + "\n")
                    continue

                stamp = row["date"] + row["time"]
                for block_id in block_ids:
                    seq = sessions.get(block_id)
                    if seq is None:
                        sessions[block_id] = [event_id]
                        first_seen[block_id] = stamp
                        if intervals:
                            gaps[block_id] = []
                    else:
                        seq.append(event_id)
                        if intervals:
                            gaps[block_id].append(to_epoch(stamp) - to_epoch(last_seen[block_id]))
                    last_seen[block_id] = stamp
                event_counts[event_id] += 1
    finally:
        if unmatched_out:
            unmatched_out.close()

    labels = load_labels(labels_file) if labels_file else {}
    columns = SESSION_COLUMNS + (["TimeIntervals"] if intervals else [])
    label_counts: Counter = Counter()

    with open_text(output_file, "w") as outfile:
        writer = csv.writer(outfile)
        writer.writerow(columns)
        for block_id, seq in sessions.items():
            label = labels.get(block_id, "Unknown")
            label_counts[label] += 1
            row = [block_id, label, len(seq), len(set(seq)), " ".join(seq),
                   first_seen[block_id], last_seen[block_id]]
            if intervals:
                row.append(" ".join(map(str, gaps[block_id])))
            writer.writerow(row)

    # Summary dashboard
    summary = Table(title="Session Build Summary", show_header=True)
    summary.add_column("Property", style="cyan")
    summary.add_column("Value", style="yellow")
    summary.add_row("Lines read", f"{lines_read:,}")
    summary.add_row("Lines without a block ID (skipped)", f"{no_block:,}")
    summary.add_row("Lines matching no template (skipped)", f"{unmatched:,}")
    summary.add_row("Sessions written", f"{len(sessions):,}")
    summary.add_row("Labels", ", ".join(f"{k}: {v:,}" for k, v in label_counts.most_common()))
    summary.add_row("Event types seen", f"{len(event_counts)} of {len(matcher.templates)}")
    summary.add_row("Output", format_local_path(output_file))
    console.print(summary)

    if unmatched_patterns:
        table = Table(title="Most common unmatched line patterns", show_header=True)
        table.add_column("Count", style="yellow", justify="right")
        table.add_column("Pattern (numbers masked)", style="dim")
        for pattern, count in unmatched_patterns.most_common(5):
            table.add_row(f"{count:,}", pattern[:110])
        console.print(table)

    if labels_file and label_counts.get("Unknown"):
        console.print(f"[bold yellow]⚠️  {label_counts['Unknown']:,} sessions had no label in {labels_file.name}.[/]")

    if validate_against is not None:
        validate(sessions_file=output_file, reference=validate_against, subset=False)


def load_reference(path: Path) -> dict[str, tuple[str, str]]:
    """Loads Loghub Event_traces"""
    label_map = {"Success": "Normal", "Fail": "Anomaly", "Normal": "Normal", "Anomaly": "Anomaly"}
    reference = {}
    with open_text(path) as f:
        for row in csv.DictReader(f):
            sequence = row["Features"].strip("[]").replace(",", " ").strip()
            reference[row["BlockId"]] = (label_map.get(row["Label"], row["Label"]), sequence)
    return reference


@cli.command("validate")
def validate(
    sessions_file: Path = typer.Option(..., "--sessions", "-s", help="Session CSV produced by 'sessions build'."),
    reference: Path = typer.Option(..., "--reference", "-r", help="Loghub Event_traces.csv(.gz)."),
    subset: bool = typer.Option(False, "--subset", help="Input was a sample of the log: don't fail on reference blocks we never saw."),
):
    """Compares built sessions against the official Loghub release."""
    for path in (sessions_file, reference):
        if not path.exists():
            console.print(f"[bold red]Error:[/] File not found: '{path}'")
            raise typer.Exit(code=1)

    console.print("[bold green]🔎 Validating against reference...[/]")
    ref = load_reference(reference)

    compared = seq_mismatch = label_mismatch = only_ours = 0
    examples = []
    seen = set()
    with open_text(sessions_file) as f:
        for row in csv.DictReader(f):
            block_id = row["BlockId"]
            seen.add(block_id)
            if block_id not in ref:
                only_ours += 1
                continue
            compared += 1
            ref_label, ref_seq = ref[block_id]
            if row["EventSequence"] != ref_seq:
                seq_mismatch += 1
                if len(examples) < 5:
                    examples.append((block_id, row["EventSequence"], ref_seq))
            if row["Label"] != "Unknown" and row["Label"] != ref_label:
                label_mismatch += 1

    only_reference = len(ref) - len(seen & ref.keys())
    matched = compared - seq_mismatch

    table = Table(title="Validation Against Loghub Reference", show_header=True)
    table.add_column("Check", style="cyan")
    table.add_column("Result", style="yellow")
    table.add_row("Blocks compared", f"{compared:,}")
    table.add_row("Identical event sequences", f"{matched:,} ({(matched / compared * 100) if compared else 0:.3f}%)")
    table.add_row("Sequence mismatches", f"{seq_mismatch:,}")
    table.add_row("Label mismatches", f"{label_mismatch:,}")
    table.add_row("Blocks only in our output", f"{only_ours:,}")
    table.add_row("Reference blocks we never saw", f"{only_reference:,}" + (" (expected: --subset)" if subset else ""))
    console.print(table)

    for block_id, ours, theirs in examples:
        console.print(f"[red]✗ {block_id}[/]\n   ours:      {ours[:120]}\n   reference: {theirs[:120]}")

    failed = seq_mismatch or label_mismatch or only_ours or (only_reference and not subset)
    if failed:
        console.print("[bold red]❌ Validation failed.[/]")
        raise typer.Exit(code=1)
    console.print("[bold green]✨ Sessions match the reference exactly.[/]")