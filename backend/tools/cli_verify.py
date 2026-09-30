import csv
import gzip
import re
from enum import Enum
from pathlib import Path
import typer
from rich.console import Console
from rich.table import Table

# Structural signature matching the command scaffold system in cli.py
cli = typer.Typer(help="🔍 Validation pipeline tool for tokenizer data integrity.")
console = Console()

class LogStyle(str, Enum):
    VPC = "vpc"             # Cloud space-separated format
    W3C = "w3c"             # Standard web proxy CSV format
    CLF = "clf"             # Apache/Nginx standard format
    SYSLOG = "syslog"       # RFC 5424 infrastructure format
    SIEM = "siem"           # Structured JSON for SIEM format
    HDFS = "hdfs"           # Hadoop Distributed File System format
    HDFS_SESSIONS = "hdfs-sessions"  # Block sessions from 'anomalous sessions build'

# Long EventSequence fields exceed the csv default limit (2**31 - 1 is safe on Windows)
csv.field_size_limit(2**31 - 1)

# Session-level rules for the HDFS_SESSIONS style
SESSION_HEADER = ["BlockId", "Label", "NumEvents", "NumUniqueEvents", "EventSequence", "FirstTimestamp", "LastTimestamp"]
BLOCK_ID_PATTERN = re.compile(r"^blk_-?\d+$")
EVENT_ID_PATTERN = re.compile(r"^E([1-9]|1\d|2\d)$")  
STAMP_PATTERN = re.compile(r"^\d{12}$")                
TRAINING_LABELS = {"Normal", "Anomaly"}

# Strict structural validation schemas specifying exactly how many fields each CSV layout must contain
EXPECTED_FIELD_COUNTS = {
    LogStyle.VPC: 14,
    LogStyle.W3C: 10,
    LogStyle.CLF: 7,
    LogStyle.SYSLOG: 8,
    LogStyle.SIEM: 10,
    LogStyle.HDFS: 6,
    LogStyle.HDFS_SESSIONS: 7   
}

def check_log_row_integrity(row_idx: int, row: list[str], style: LogStyle) -> str | None:
    """
    Validates CSV-parsed log structures and data properties based on format constraints.
    Acts as a strict pre-flight gatekeeper to secure downstream token alignment.
    """
    if style == LogStyle.HDFS_SESSIONS:
        return check_session_row(row_idx, row)

    expected_count = EXPECTED_FIELD_COUNTS[style]
    
    # Core Guardrail 1: Field count confirmation checking column length matching rules
    if len(row) != expected_count:
        return f"Line {row_idx}: Structural alignment mismatch (Expected {expected_count} fields, found {len(row)})"

    # Core Guardrail 2: Format-specific deep network data type syntax verification checks
    if style == LogStyle.W3C:
        # Validate HTTP status column token property limits
        status_code = row[8]
        if status_code != "N/A" and (not status_code.isdigit() or not (100 <= int(status_code) <= 599)):
            return f"Line {row_idx}: Malformed HTTP status transaction code found ('{status_code}')"

    elif style == LogStyle.CLF:
        # Validate Apache/Nginx status column integer token matching parameters
        status_code = row[5]
        if status_code != "N/A" and (not status_code.isdigit() or not (100 <= int(status_code) <= 599)):
            return f"Line {row_idx}: Malformed CLF server performance code encountered ('{status_code}')"

    elif style == LogStyle.VPC:
        # Validate protocol definitions are safe positive whole integers (like TCP=6, UDP=17)
        protocol = row[7]
        if protocol != "N/A" and not protocol.isdigit():
            return f"Line {row_idx}: Invalid VPC network protocol data property type ('{protocol}')"

    elif style == LogStyle.SYSLOG:
        # Validate syslog priority header properties are integer boundaries
        priority = row[0]
        if priority != "N/A" and not priority.isdigit():
            return f"Line {row_idx}: Malformed infrastructure priority sequence header ('{priority}')"

    elif style == LogStyle.SIEM:
        # Validate network throughput bytes are cleanly formatted numbers
        network_bytes = row[6]
        if network_bytes != "N/A" and not network_bytes.isdigit():
            return f"Line {row_idx}: Non-numeric data tracking telemetry encountered ('{network_bytes}')"

    elif style == LogStyle.HDFS:
        # Validate thread IDs are safe numeric integer structures
        thread_id = row[2]
        if thread_id != "N/A" and not thread_id.isdigit():
            return f"Line {row_idx}: Non-numeric HDFS execution thread routing signature found ('{thread_id}')"

    return None


def check_session_row(row_idx: int, row: list[str]) -> str | None:
    """
    Validates one block session: ID shape, training label, event IDs, and that the
    count columns agree with the sequence itself.
    """
    if len(row) not in (7, 8):
        return f"Line {row_idx}: Structural alignment mismatch (Expected 7 or 8 fields, found {len(row)})"

    block_id, label, num_events, num_unique, sequence, first, last = row[:7]
    if not BLOCK_ID_PATTERN.match(block_id):
        return f"Line {row_idx}: Malformed block ID ('{block_id}')"
    if label not in TRAINING_LABELS:
        return f"Line {row_idx}: Label must be Normal or Anomaly for training data (found '{label}')"

    events = sequence.split()
    if not events:
        return f"Line {row_idx}: Empty event sequence for {block_id}"
    bad = next((e for e in events if not EVENT_ID_PATTERN.match(e)), None)
    if bad:
        return f"Line {row_idx}: Unknown event ID '{bad}' in {block_id}"
    if not num_events.isdigit() or int(num_events) != len(events):
        return f"Line {row_idx}: NumEvents ({num_events}) disagrees with sequence length ({len(events)})"
    if not num_unique.isdigit() or int(num_unique) != len(set(events)):
        return f"Line {row_idx}: NumUniqueEvents ({num_unique}) disagrees with sequence ({len(set(events))})"
    if not (STAMP_PATTERN.match(first) and STAMP_PATTERN.match(last)):
        return f"Line {row_idx}: Timestamps must be 12-digit yymmddHHMMSS ('{first}', '{last}')"
    if first > last:
        return f"Line {row_idx}: FirstTimestamp is after LastTimestamp"

    if len(row) == 8:
        gaps = row[7].split()
        if len(gaps) != len(events) - 1:
            return f"Line {row_idx}: TimeIntervals should have {len(events) - 1} values, found {len(gaps)}"
        if any(not g.isdigit() for g in gaps):
            return f"Line {row_idx}: TimeIntervals must be non-negative whole seconds"

    return None


@cli.command("check")
def check(
    file_path: Path = typer.Option(..., "--file", "-f", help="Target dataset target file to inspect."),
    style: LogStyle = typer.Option(LogStyle.VPC, "--style", "-s", help="The expected log style layout structure.")
):
    """
    Scans a log dataset to ensure syntax compliance before LoRA tokenization.
    All variations are read via a standard CSV stream reader, after cleaning extraction.
    """
    if not file_path.exists():
        console.print(f"[bold red]Error:[/] Targeting non-existent directory profile: '{file_path}'")
        raise typer.Exit(code=1)

    console.print(f"[bold green]🔍 Auditing integrity rules...[/] File: [cyan]{file_path.name}[/], Target Style: [cyan]{style.value}[/]")
    
    errors = []
    total_lines = 0

    # Unified low-hardware memory streaming execution loop
    opener = gzip.open(file_path, "rt", encoding="utf-8", newline="") if file_path.suffix == ".gz" \
        else open(file_path, "r", encoding="utf-8", newline="")
    with opener as f:
        reader = csv.reader(f)
        header = next(reader, None)  # Extract and step past target CSV template column header labels
        if style == LogStyle.HDFS_SESSIONS and (header is None or header[:7] != SESSION_HEADER):
            errors.append(f"Line 1: Header should start with {', '.join(SESSION_HEADER)}")
        
        for idx, row in enumerate(reader, start=2):  # Line index accounting for header offsets
            # Ignore whitespace line exceptions smoothly
            if not row:
                continue
                
            total_lines += 1
            if error_msg := check_log_row_integrity(idx, row, style):
                errors.append(error_msg)

    # Output metric dashboard layout rendering pipeline
    if errors:
        console.print(f"\n[bold red]❌ Dataset Check Failed![/] Identified [red]{len(errors)}[/] issues inside [cyan]{total_lines}[/] evaluated records.\n")
        
        # Build UI layout display table to track breaking validation anomalies neatly
        table = Table(title="Dataset Discrepancy Diagnostics", style="red")
        table.add_column("Reported Log Anomalies", justify="left")
        
        # Limit terminal log tracking overflow to the top 15 validation exceptions
        for error in errors[:15]:
            table.add_row(error)
        
        console.print(table)
        if len(errors) > 15:
            console.print(f"[italic dim]... and {len(errors) - 15} more anomalies omitted from display console output.[/]")
        raise typer.Exit(code=1)
    else:
        console.print(f"[bold green]✨ Data integrity verified![/] [cyan]{total_lines}[/] lines structurally compliant and safe for tokenization.")