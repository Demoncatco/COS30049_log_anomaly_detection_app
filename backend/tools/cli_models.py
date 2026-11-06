# Copies the trained models (and the code their pickles need) from model/ into backend/models,
# then writes MANIFEST.sha256. The server refuses to start if any listed file changes, so run
# `anomalous models sync` after retraining, and `anomalous models verify` to check by hand.

import shutil
from pathlib import Path

import typer
from rich.console import Console
from rich.table import Table

from core.model_integrity import ModelIntegrityError, VerifiedFiles, write_manifest

cli = typer.Typer(help="🔐 Copies trained models into the backend and checks their SHA-256 manifest.")
console = Console()

BACKEND = Path(__file__).resolve().parents[1]
REPO = BACKEND.parent
MODELS_DIR = BACKEND / "models"

# Source of truth stays in model/; backend/models holds verified copies the server loads
SOURCES = {
    "random_forest.joblib": REPO / "model" / "models" / "random_forest.joblib",
    "anomaly_clusters.joblib": REPO / "model" / "models" / "anomaly_clusters.joblib",
    "ngram_next_event.joblib": REPO / "model" / "models" / "ngram_next_event.joblib",
    "feature_columns.json": REPO / "model" / "models" / "feature_columns.json",
    "HDFS_log_templates.csv": REPO / "model" / "data" / "reference" / "loghub_hdfs_v1" / "HDFS_log_templates.csv",
    # Code the pickles import by bare name, plus the plain-language labels
    "normal_detectors.py": REPO / "model" / "src" / "models" / "normal_detectors.py",
    "transforms.py": REPO / "model" / "src" / "models" / "transforms.py",
    "feature_labels.py": REPO / "model" / "src" / "models" / "feature_labels.py",
}


@cli.command("sync")
def sync() -> None:
    """Copies model files from model/ into backend/models and rewrites MANIFEST.sha256."""
    missing = [str(src) for src in SOURCES.values() if not src.is_file()]
    if missing:
        console.print("[bold red]Missing source files:[/]\n  " + "\n  ".join(missing))
        raise typer.Exit(1)
    MODELS_DIR.mkdir(exist_ok=True)
    for name, src in SOURCES.items():
        shutil.copyfile(src, MODELS_DIR / name)
    entries = write_manifest(MODELS_DIR, SOURCES)

    table = Table(title="backend/models/MANIFEST.sha256")
    table.add_column("File")
    table.add_column("SHA-256 (first 16)")
    for name, digest in entries.items():
        table.add_row(name, digest[:16])
    console.print(table)


@cli.command("verify")
def verify() -> None:
    """Checks every file in MANIFEST.sha256, the same check the server runs at startup."""
    try:
        files = VerifiedFiles(MODELS_DIR, SOURCES)
        for name in files.manifest:
            files.read(name)
    except ModelIntegrityError as exc:
        console.print(f"[bold red]✗ {exc}[/]")
        raise typer.Exit(1)
    console.print(f"[bold green]✓ All {len(files.manifest)} model files match the manifest[/] (version {files.version})")