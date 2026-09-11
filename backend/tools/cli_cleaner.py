import csv
import re
from pathlib import Path
from typing import List, Optional
import typer
from rich.console import Console
from rich.progress import Progress, SpinnerColumn, TextColumn, BarColumn, TaskProgressColumn
from rich.table import Table

# Initialize the Typer app and the Rich console for terminal styling
cli = typer.Typer(help="Anomalous Log Processing Engine")
console = Console()

@cli.command()
def parse_logs(
    input_file: Path = typer.Argument(..., help="The path to the messy text log file you want to read."),
    output_file: Path = typer.Argument(..., help="The path where the clean CSV file should be saved."),
    columns: list[str] = typer.Option(
        None,  # Defaults to None so we can safely load fallbacks inside the function
        "--column", "-c", 
        help="Custom headers for your CSV. Add multiple like: -c time -c error"
    ),
    keywords: Optional[list[str]] = typer.Option(
        None, 
        "--find", "-f", 
        help="Fuzzy search terms. Filters logs to rows matching these words (case-insensitive)."
    )
):
    """
    Transforms unstructured log files into structured CSVs with custom filters.
    """
    # Fallback default columns if the user did not pass custom -c flags
    if not columns:
        columns = ["timestamp", "level", "message"]

    # 1. Validation Checks
    if not input_file.exists():
        console.print(f"[bold red]Error:[/] The log file '{input_file}' was not found.")
        raise typer.Exit(code=1)

    # Compile fuzzy search patterns
    search_pattern = None
    if keywords:
        # Join words with '|' (regex OR operator) and make it case-insensitive
        joined_keywords = "|".join(re.escape(k) for k in keywords)
        search_pattern = re.compile(joined_keywords, re.IGNORECASE)

    # Read and filter Logs
    matched_lines = []
    
    # We display non-blocking progress bar while scanning files
    with Progress(
        SpinnerColumn(),
        TextColumn("[progress.description]{task.description}"),
        BarColumn(),
        TaskProgressColumn(),
        console=console
    ) as progress:
        
        task = progress.add_task("[cyan]Scanning log files...", total=None)
        
        with open(input_file, "r", encoding="utf-8", errors="ignore") as infile:
            for line in infile:
                # Strip out whitespace from the edges of the text line
                clean_line = line.strip()
                if not clean_line:
                    continue
                
                # Skip lines that don't match fuzzy search words (if provided)
                if search_pattern and not search_pattern.search(clean_line):
                    continue
                
                matched_lines.append(clean_line)
        
        progress.update(task, completed=100, description="[green]Scan complete!")

    # Early escape if nothing matched the search criteria
    if not matched_lines:
        console.print("[yellow]No log lines matched those search filters![/yellow]")
        raise typer.Exit()

    # Data extraction logic 
    # Split lines by common log characters (brackets, spaces, tabs)
    structured_rows = []
    for line in matched_lines:
        # Split by spaces, brackets, or commas, filtering out empty snippets
        parts = [p for p in re.split(r'[\s\[\]\(\),]+', line) if p]
        
        # Ensure our extracted data row perfectly matches the length of the requested CSV columns
        row_dict = {}
        for i, col_name in enumerate(columns):
            if i < len(parts):
                row_dict[col_name] = parts[i]
            else:
                # Fill in empty space if the log line was shorter than the requested columns
                row_dict[col_name] = "N/A" 
        
        # Append any leftover text to the final column safely without corrupting the initial extraction
        if len(parts) > len(columns):
            leftover_text = " ".join(parts[len(columns):])
            row_dict[columns[-1]] = f"{row_dict[columns[-1]]} {leftover_text}"
            
        structured_rows.append(row_dict)

    # Write data to CSV
    with open(output_file, "w", newline="", encoding="utf-8") as outfile:
        writer = csv.DictWriter(outfile, fieldnames=columns)
        writer.writeheader()
        writer.writerows(structured_rows)

    # Render success screen
    console.print(f"\n[bold green]✓ Successfully processed {len(structured_rows)} rows![/bold green]\n")
    
    summary_table = Table(title="CSV Generation Summary", show_header=True, header_style="bold magenta")
    summary_table.add_column("Output Path", style="dim")
    summary_table.add_column("Columns Saved", style="cyan")
    summary_table.add_column("Active Filters", style="yellow")

    active_filters = ", ".join(keywords) if keywords else "None (kept all rows)"
    columns_preview = ", ".join(columns)
    
    summary_table.add_row(str(output_file), columns_preview, active_filters)
    console.print(summary_table)
