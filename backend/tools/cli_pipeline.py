import sys
from enum import Enum
from pathlib import Path
import typer
from rich.console import Console

# Import the structural context objects directly from sibling files
from tools.cli_cleaner import clean, DefaultPreset
from tools.cli_sim import generate, LogStyle
from tools.cli_verify import check, LogStyle as VerifyStyle

# Structural signature matching the command scaffold system in cli.py
cli = typer.Typer(help="🔗 Automated end-to-end processing pipeline orchestrator.")
console = Console()

class PipelinePreset(str, Enum):
    VPC = "vpc"
    W3C = "w3c"

@cli.command("run-test")
def run_test(
    preset: PipelinePreset = typer.Option(PipelinePreset.VPC, "--preset", "-p", help="The structural target network layout to test."),
    count: int = typer.Option(500, "--count", "-c", help="Number of baseline log lines to pass through the test matrix.")
):
    """
    Executes an end-to-end integration run across the entire toolsuite environment.
    Simulates logs -> Sanitizes dataset -> Validates output token integrity.
    """
    console.print(f"[bold red]🔄 Starting Integration Pipeline Test Module[/] (Preset: [cyan]{preset.value}[/])\n")
    
    # Establish local paths for runtime artifacts
    working_dir = Path("./.pipeline_cache")
    working_dir.mkdir(exist_ok=True)
    
    simulated_raw = working_dir / f"raw_simulated_{preset.value}.log"
    cleaned_csv = working_dir / f"cleaned_output_{preset.value}.csv"
    
    # Translate pipeline configurations into individual tool schemas
    sim_style = LogStyle.VPC if preset == PipelinePreset.VPC else LogStyle.W3C
    clean_preset = DefaultPreset.VPC if preset == PipelinePreset.VPC else DefaultPreset.W3C
    verify_style = VerifyStyle.VPC if preset == PipelinePreset.VPC else VerifyStyle.W3C

    try:
        # -------------------------------------------------------------------------
        # STAGE 1: INGESTION SIMULATION
        # -------------------------------------------------------------------------
        console.print("[bold yellow]📍 [Stage 1/3]: Spawning Synthetic Data...[/]")
        generate(style=sim_style, count=count, output=simulated_raw)
        console.print(f"   [dim]Created -> {simulated_raw}[/]\n")

        # -------------------------------------------------------------------------
        # STAGE 2: PIPELINE SANITIZATION
        # -------------------------------------------------------------------------
        console.print("[bold yellow]📍 [Stage 2/3]: Processing Unstructured Data Streams...[/]")
        # We simulate passing the messy text data down to the log cleaning logic
        clean(input_file=simulated_raw, output_file=cleaned_csv, preset=clean_preset, keywords=None)
        console.print(f"   [dim]Refactored -> {cleaned_csv}[/]\n")

        # -------------------------------------------------------------------------
        # STAGE 3: DATASETS VERIFICATION
        # -------------------------------------------------------------------------
        console.print("[bold yellow]📍 [Stage 3/3]: Validating Tokenizer Matrix Alignment...[/]")
        check(file_path=cleaned_csv, style=verify_style)
        
        # -------------------------------------------------------------------------
        # COMPLETION WRAP-UP
        # -------------------------------------------------------------------------
        console.print("\n[bold green]🥇 Integration Pipeline Matrix Successful![/]")
        console.print(f"All testing files generated, cleaned, and approved for LoRA token loops.\n")

    except Exception as err:
        console.print(f"\n[bold red]💥 Pipeline Runtime Fault Event Encountered:[/] {err}")
        sys.exit(1)
