import csv
from enum import Enum
from pathlib import Path
import typer
from rich.console import Console
from rich.table import Table

# Structural signature matching the command scaffold system in cli.py
cli = typer.Typer(help="🔍 Validation pipeline tool for tokenizer data integrity.")
console = Console()

class LogStyle(str, Enum):
    VPC = "vpc"
    W3C = "w3c"

def check_vpc_line(row_idx: int, line: str) -> str | None:
    """Validates raw text space-separated VPC line structure."""
    parts = line.strip().split(" ")
    # Standard VPC configuration expects exactly 14 key columns
    if len(parts) != 14:
        return f"Line {row_idx}: Invalid metric length (Expected 14 fields, found {len(parts)})"
    return None

def check_w3c_line(row_idx: int, row: list[str]) -> str | None:
    """Validates CSV parsed W3C row values and data properties."""
    # Standard W3C profile configuration expects exactly 10 metric columns
    if len(row) != 10:
        return f"Line {row_idx}: Structural alignment mismatch (Expected 10 fields, found {len(row)})"
    
    # Low-overhead content syntax evaluation example (HTTP code parsing verification)
    status_code = row[8]
    if not status_code.isdigit() or not (100 <= int(status_code) <= 599):
        return f"Line {row_idx}: Malformed HTTP transaction code found ('{status_code}')"
    return None

@cli.command("check")
def check(
    file_path: Path = typer.Option(..., "--file", "-f", help="Target dataset target file to inspect."),
    style: LogStyle = typer.Option(LogStyle.VPC, "--style", "-s", help="The expected log style layout structure.")
):
    """
    Scans a log dataset to ensure syntax compliance before LoRA tokenization.
    """
    if not file_path.exists():
        console.print(f"[bold red]Error:[/] Targeting non-existent directory profile: '{file_path}'")
        raise typer.Exit(code=1)

    console.print(f"[bold green]🔍 Auditing integrity rules...[/] File: [cyan]{file_path.name}[/], Target Style: [cyan]{style.value}[/]")
    
    errors = []
    total_lines = 0

    # Low hardware memory footprint parsing runtime loop
    with open(file_path, "r", encoding="utf-8") as f:
        if style == LogStyle.W3C:
            # Leverage standard stream readers for CSV file layout types
            reader = csv.reader(f)
            header = next(reader, None) # Pull out and bypass metadata headers
            
            for idx, row in enumerate(reader, start=2): # Line index accounting for header offsets
                total_lines += 1
                if error_msg := check_w3c_line(idx, row):
                    errors.append(error_msg)
        else:
            # Handle plain space-separated text streams natively
            header = f.readline()
            
            for idx, line in enumerate(f, start=2):
                if not line.strip():
                    continue
                total_lines += 1
                if error_msg := check_vpc_line(idx, line):
                    errors.append(error_msg)

    # Output dashboard rendering pipeline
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
        console.print(f"[bold green]✨ Data Integrity Verified![/] [cyan]{total_lines}[/] lines structurally compliant and safe for tokenization.")
