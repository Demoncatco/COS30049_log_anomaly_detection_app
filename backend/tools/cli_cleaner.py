import csv
import re
from enum import Enum
from pathlib import Path
from typing import Optional
import typer
from rich.console import Console
from rich.progress import Progress, SpinnerColumn, TextColumn
from rich.table import Table

# Structural signature matching the command scaffold system in cli.py
cli = typer.Typer(help="🧹 High-throughput streaming engine for cleaning unstructured logs.")
console = Console()

class DefaultPreset(str, Enum):
    VPC = "vpc"
    W3C = "w3c"
    GENERIC = "generic"

# Low-overhead structure layouts to save developers manually passing 10+ column names
PRESET_COLUMNS = {
    DefaultPreset.VPC: ["version", "account_id", "interface_id", "src_addr", "dst_addr", "src_port", "dst_port", "protocol", "packets", "bytes", "start_time", "end_time", "action", "log_status"],
    DefaultPreset.W3C: ["date", "time", "client_ip", "username", "server_ip", "port", "method", "uri", "status", "bytes"],
    DefaultPreset.GENERIC: ["timestamp", "level", "message"]
}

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

    # Use the column template derived from the user's selected preset
    columns = PRESET_COLUMNS[preset]

    # Pre-compile regex filters if user specifies fuzzy query strings
    search_pattern = None
    if keywords:
        joined_keywords = "|".join(re.escape(k) for k in keywords)
        search_pattern = re.compile(joined_keywords, re.IGNORECASE)

    console.print(f"[bold green]🚀 Initializing cleaner pipeline...[/] Target Preset: [cyan]{preset.value}[/]")

    total_written = 0

    # Stream handling context block: opens both files simultaneously to pipe lines iteratively
    with open(input_file, "r", encoding="utf-8", errors="ignore") as infile, \
         open(output_file, "w", newline="", encoding="utf-8") as outfile:
        
        writer = csv.writer(outfile)
        writer.writerow(columns)  # Append structural schema column definitions

        # Lightweight non-blocking spinner visualization UI context
        with Progress(
            SpinnerColumn(),
            TextColumn("[progress.description]{task.description}"),
            transient=True
        ) as progress:
            task = progress.add_task(description="Streaming and refining log arrays...", total=None)

            # Core processing circuit loop
            for line in infile:
                clean_line = line.strip()
                if not clean_line:
                    continue

                # Execute regex evaluation to ditch non-matching string patterns early
                if search_pattern and not search_pattern.search(clean_line):
                    continue

                # Tokenize layout strings using common dividers (spaces, brackets, commas)
                parts = [p for p in re.split(r'[\s\[\]\(\),]+', clean_line) if p]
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
    
    summary_table.add_row("Output Path Target", str(output_file.resolve()))
    summary_table.add_row("Assigned Schema Columns", f"{len(columns)} keys ({', '.join(columns[:3])}...)")
    summary_table.add_row("Applied Keyword Filter Rules", ", ".join(keywords) if keywords else "None (Processed all lines)")
    
    console.print(summary_table)
