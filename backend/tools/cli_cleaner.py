import csv
import json
import re
from enum import Enum
from pathlib import Path
from typing import Optional
import typer
from rich.console import Console
from rich.progress import Progress, SpinnerColumn, TextColumn
from rich.table import Table

from cli import format_local_path

# Structural signature matching the command scaffold system in cli.py
cli = typer.Typer(help="🧹 High-throughput streaming engine for cleaning unstructured logs.")
console = Console()

class DefaultPreset(str, Enum):
    VPC = "vpc"             # Cloud space-separated format
    W3C = "w3c"             # Standard web proxy CSV format
    CLF = "clf"             # Apache/Nginx standard format
    SYSLOG = "syslog"       # RFC 5424 infrastructure format
    SIEM = "siem"           # Structured JSON for SIEM format
    HDFS = "hdfs"           # Hadoop Distributed File System format
    GENERIC = "generic"     # For unrecognized formats

# Low-overhead structure layouts to save developers manually passing 10+ column names
PRESET_COLUMNS = {
    DefaultPreset.VPC: ["version", "account_id", "interface_id", "src_addr", "dst_addr", "src_port", "dst_port", "protocol", "packets", "bytes", "start_time", "end_time", "action", "log_status"],
    DefaultPreset.W3C: ["date", "time", "client_ip", "username", "server_ip", "port", "method", "uri", "status", "bytes"],
    DefaultPreset.CLF: ["remote_addr", "ident", "remote_user", "timestamp", "request", "status", "body_bytes_sent"],
    DefaultPreset.SYSLOG: ["priority", "version", "timestamp", "hostname", "app_name", "proc_id", "msg_id", "message"],
    DefaultPreset.SIEM: ["timestamp", "source_ip", "source_port", "destination_ip", "destination_port", "transport", "bytes", "username", "dataset", "outcome"],
    DefaultPreset.HDFS: ["date", "time", "thread_id", "level", "component", "message"],
    DefaultPreset.GENERIC: ["timestamp", "level", "message"]
}

# Structural regex patterns matching complex network sequence layouts
REGEX_PATTERNS = {
    # CLF matches: host ident authuser [date] "request" status bytes
    DefaultPreset.CLF: re.compile(r'^([^ ]+) ([^ ]+) ([^ ]+) \[(.*?)\] "(.*?)" (\d+) (\d+|-)'),
    # Syslog matches: <PRI>VERSION TIMESTAMP HOSTNAME APP-NAME PROCID MSGID STRUCTURED-DATA MSG
    DefaultPreset.SYSLOG: re.compile(r'^<(\d+)>(\d+) ([^ ]+) ([^ ]+) ([^ ]+) ([^ ]+) ([^ ]+) (?:-|\[.*?\]) (.*)$'),
}

def parse_line_by_preset(line: str, preset: DefaultPreset) -> Optional[list[str]]:
    """
    Parses an incoming raw text log string using an explicit template rule profile.
    Sustainably drops variable text header rows by evaluating element type patterns.
    """
    # GUARD 1: Drop native metadata directive flags instantly (#Fields, #Version, etc.)
    if line.startswith(("#", "//")):
        return None

    # Pre-split the line by spaces to evaluate the first element's structure
    raw_parts = [p for p in line.split(" ") if p]
    if not raw_parts:
        return None

    # GUARD 2: Drop the row if the first element matches common header labels
    # Real data starts with dates (2026...), IPs (192...), numbers (2), or bracketed targets
    known_header_labels = {"date", "version", "remote_addr", "timestamp", "priority"}
    if raw_parts[0].lower() in known_header_labels:
        return None

    # JSON parser path
    if preset == DefaultPreset.SIEM:
        try:
            data = json.loads(line)
            return [
                str(data.get("@timestamp", "N/A")),
                str(data.get("source", {}).get("ip", "N/A")),
                str(data.get("source", {}).get("port", "N/A")),
                str(data.get("destination", {}).get("ip", "N/A")),
                str(data.get("destination", {}).get("port", "N/A")),
                str(data.get("network", {}).get("transport", "N/A")),
                str(data.get("network", {}).get("bytes", "N/A")),
                str(data.get("user", {}).get("name", "N/A")),
                str(data.get("event", {}).get("dataset", "N/A")),
                str(data.get("event", {}).get("outcome", "N/A"))
            ]
        except json.JSONDecodeError:
            return None

    # Dedicated regex parsers for compound formats (like CLF and Syslog)
    if preset in REGEX_PATTERNS:
        match = REGEX_PATTERNS[preset].match(line)
        if match:
            return list(match.groups())
        return None

    # Standard space/comma CSV parsers (for VPC/W3C/HDFS/Generic log formats)
    if preset == DefaultPreset.W3C or preset == DefaultPreset.HDFS:
        # Strip trailing punctuation from components like 'dfs.DataNode$DataXceiver:'
        if preset == DefaultPreset.HDFS and len(raw_parts) >= 5 and raw_parts[4].endswith(":"):
            raw_parts[4] = raw_parts[4][:-1]
        return raw_parts
    
    # Default space separation split (for VPC and Generic space arrays)
    return raw_parts

@cli.command("clean")
def clean(
    input_file: Path = typer.Option(..., "--input", "-i", help="The path to the messy text log file."),
    output_file: Path = typer.Option(..., "--output", "-o", help="Target output file trajectory for the cleaned CSV."),
    preset: DefaultPreset = typer.Option(DefaultPreset.GENERIC, "--preset", "-p", help="Predefined network log layout structure."),
    keywords: Optional[list[str]] = typer.Option(None, "--find", "-f", help="Fuzzy filter terms. Retains rows matching these words (case-insensitive).")
):
    """
    Transforms unstructured log files into cleanly parsed, structurally consistent CSV datasets.
    Streams line-by-line to preserve low-end hardware memory.
    """
    if not input_file.exists():
        console.print(f"[bold red]Error:[/] Targeting non-existent directory profile: '{input_file}'")
        raise typer.Exit(code=1)

    # Use column template derived from the user's selected preset
    columns = PRESET_COLUMNS[preset]

    # Pre-compile regex filters if user specifies fuzzy query strings
    search_pattern = None
    if keywords:
        joined_keywords = "|".join(re.escape(k) for k in keywords)
        search_pattern = re.compile(joined_keywords, re.IGNORECASE)

    console.print(f"[bold green]🚀 Initializing cleaner pipeline...[/] Target Preset: [cyan]{preset.value}[/]")

    total_written = 0

    # Opens both files simultaneously to pipe lines iteratively
    with open(input_file, "r", encoding="utf-8", errors="ignore") as infile, \
         open(output_file, "w", newline="", encoding="utf-8") as outfile:
        
        writer = csv.writer(outfile)
        writer.writerow(columns)  # Append structural schema column definitions

        # Lightweight non-blocking spinner visualization
        with Progress(
            SpinnerColumn(),
            TextColumn("[progress.description]{task.description}"),
            transient=True
        ) as progress:
            task = progress.add_task(description="Streaming and refining log arrays...", total=None)

            # Core processing loop
            for line in infile:
                clean_line = line.strip()
                if not clean_line:
                    continue

                # Execute regex evaluation to ditch non-matching string patterns early
                if search_pattern and not search_pattern.search(clean_line):
                    continue

                # Execute smart parse routing block
                parts = parse_line_by_preset(clean_line, preset)
                if not parts:
                    continue

                # Equalize token arrays to guarantee strict column width properties
                row_data = []
                for i in range(len(columns)):
                    if i < len(parts):
                        # For the final column block, cleanly merge remaining trail strings
                        if i == len(columns) - 1 and len(parts) > len(columns):
                            row_data.append(" ".join(parts[i:]))
                        else:
                            row_data.append(parts[i])
                    else:
                        row_data.append("N/A")  # Backfill missing fragments safely

                writer.writerow(row_data)
                total_written += 1
                progress.advance(task)

    # Early escape if dataset matching criteria outputted zero rows
    if total_written == 0:
        console.print("[bold yellow]⚠️  Pipeline completed, but no rows matched the search parameters.[/]")
        raise typer.Exit()

    # Success dashboard generation
    console.print(f"\n[bold green]✨ Success![/] Cleaned and structured [cyan]{total_written}[/] records.")

    summary_table = Table(title="Data Extraction Context Matrix", show_header=True)
    summary_table.add_column("Property Profile", style="cyan")
    summary_table.add_column("Assigned System Metadata Values", style="yellow")

    # Display a summary table using relative file paths
    summary_table.add_row("Output Path Target", format_local_path(output_file))
    summary_table.add_row("Assigned Schema Columns", f"{len(columns)} keys ({', '.join(columns[:3])}...)")
    summary_table.add_row("Applied Keyword Filter Rules", ", ".join(keywords) if keywords else "None (Processed all lines)")
    
    console.print(summary_table)
