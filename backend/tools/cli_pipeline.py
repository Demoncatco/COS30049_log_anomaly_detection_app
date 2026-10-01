import sys
from enum import Enum
from pathlib import Path
import typer
from rich.console import Console
from rich.panel import Panel
from rich.rule import Rule

# Import the structural context objects directly from sibling files
from tools.cli_cleaner import clean, DefaultPreset
from tools.cli_sim import generate, LogStyle
from tools.cli_verify import check, LogStyle as VerifyStyle

# Structural signature matching the command scaffold system in cli.py
cli = typer.Typer(help="🔗 Automated end-to-end processing pipeline orchestrator.")
console = Console()

class PipelinePreset(str, Enum):
    VPC = "vpc"             # Cloud space-separated format
    W3C = "w3c"             # Standard web proxy CSV format
    CLF = "clf"             # Apache/Nginx standard format
    SYSLOG = "syslog"       # RFC 5424 infrastructure format
    SIEM = "siem"           # Structured JSON for SIEM format
    HDFS = "hdfs"           # Hadoop Distributed File System format
    ALL = "all"             # Batch processing for all formats

def display_file_preview(file_path: Path, label: str, line_count: int = 6):
    """Prints a clear terminal layout preview pane showing head lines of target text arrays."""
    if not file_path.exists():
        return
        
    with open(file_path, "r", encoding="utf-8") as f:
        preview_lines = [f.readline().strip() for _ in range(line_count)]
        preview_lines = [line for line in preview_lines if line]
        
    preview_block = "\n".join(preview_lines)
    console.print(Panel(
        f"[dim]{preview_block}[/]", 
        title=f"👀 {label} preview (first {line_count} rows)", 
        title_align="left", 
        border_style="cyan"
    ))

def execute_single_pipeline(preset_name: str, count: int, show_output: bool, working_dir: Path):
    """Runs the full simulation, cleaning, and validation loop for a single specified preset."""
    console.print(Rule(title=f"[bold]Format: {preset_name.lower()}[/]", style="magenta"))
    console.print()
    
    simulated_raw = working_dir / f"raw_simulated_{preset_name.lower()}.log"
    cleaned_csv = working_dir / f"cleaned_output_{preset_name.lower()}.csv"
    
    # Map configurations back to structural utility classes
    sim_style = LogStyle[preset_name]
    clean_preset = DefaultPreset[preset_name]
    verify_style = VerifyStyle[preset_name]

    # STAGE 1: INGESTION SIMULATION (cli_sim.py)
    console.print("[bold yellow]📍 [Stage 1/3]: Spawning synthetic data...[/]")
    generate(style=sim_style, count=count, output=simulated_raw)
    console.print(f"   [dim]Created -> {simulated_raw}[/]\n")

    if show_output:
        display_file_preview(simulated_raw, f"Raw {preset_name} data log")
        console.print()

    # STAGE 2: PIPELINE SANITIZATION (cli_clean.py)
    console.print("[bold yellow]📍 [Stage 2/3]: Processing unstructured data...[/]")
    clean(input_file=simulated_raw, output_file=cleaned_csv, preset=clean_preset, keywords=None)
    console.print(f"   [dim]Refactored -> {cleaned_csv}[/]\n")

    if show_output:
        display_file_preview(cleaned_csv, f"Cleaned {preset_name} output CSV")
        console.print()

    # STAGE 3: DATASETS VERIFICATION (cli_verify.py)
    console.print("[bold yellow]📍 [Stage 3/3]: Validating tokenizer alignment...[/]")
    check(file_path=cleaned_csv, style=verify_style)
    console.print(f"[bold green]✔ Format verified successfully ({preset_name.lower()})[/]\n")


@cli.command("run-test")
def run_test(
    preset: PipelinePreset = typer.Option(PipelinePreset.VPC, "--preset", "-p", help="The structural target network layout to test."),
    count: int = typer.Option(500, "--count", "-c", help="Number of baseline log lines to pass through the test matrix."),
    show_output: bool = typer.Option(True, "--output/--no-output", "-o", help="Show or hide the terminal preview blocks.")
):
    """
    Executes an end-to-end integration run across the entire toolsuite environment.
    Simulates logs -> Sanitizes dataset -> Validates output token integrity.
    """
    console.print(f"[bold red]🔄 Starting pipeline test [/]\n")
    
    # Establish local paths for runtime artifacts
    working_dir = Path("./.pipeline_cache")
    working_dir.mkdir(exist_ok=True)

    # Determine execution targets based on user choices
    if preset == PipelinePreset.ALL:
        # Collect all formats, skipping the literal 'ALL' enum member hook itself
        targets = [member for member in PipelinePreset if member != PipelinePreset.ALL]
    else:
        targets = [preset]

    try:
        # Sequentially evaluate all requested frameworks
        for target_preset in targets:
            execute_single_pipeline(
                preset_name=target_preset.name,
                count=count,
                show_output=show_output,
                working_dir=working_dir
            )
        
        # Announce completion success
        console.print(Rule(style="magenta"))
        console.print("\n[bold green]🥇 All pipeline runs completed successfully![/]")
        console.print(f"All testing datasets generated, cleaned, and approved for LoRA token loops.\n")

    except typer.Exit as exit_event:
        exit_code = exit_event.exit_code
        if exit_code != 0:
            console.print(f"\n[bold red]💥 Pipeline terminated abnormally![/] One of the subcommands encountered a validation exception.")
        else:
            console.print(f"\n[bold red]💥 Pipeline stopped early![/] A stage finished without producing any data for the next stage.")
        sys.exit(exit_code or 1)

    except Exception as err:
        console.print(f"\n[bold red]💥 Pipeline fault encountered:[/] {err}")
        sys.exit(1)