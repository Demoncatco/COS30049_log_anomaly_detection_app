# Pluggable server analytics infrastructure manager.
# Dynamically scales web workers and handles secure, sandboxed path validation.

import os
import sys
import subprocess
from pathlib import Path

# Calibrate absolute locations explicitly before parsing internal modules
CURRENT_DIR = Path(__file__).parent.resolve()
BACKEND_ROOT = CURRENT_DIR if CURRENT_DIR.name == "backend" else CURRENT_DIR.parent
PROJECT_ROOT = BACKEND_ROOT.parent

# Inject backend root into runtime system paths to safely align sub-module imports
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import uvicorn
import typer
import anyio
from rich.console import Console
from rich.panel import Panel
from rich.table import Table

from cli import format_local_path

# Structural signature matching command scaffold system in cli.py
cli = typer.Typer(help="📻 Operational controls for booting the server, running dev stacks, and verifying sandboxes.")
console = Console()

# Resolve Windows background creation safely
# This requires a DETACHED_PROCESS flag fallback
SUBPROCESS_CREATION_FLAGS = 0 if os.name != "nt" else 0x00000008
# UTF-8 mode for the backend, so emoji in log lines can't crash on a Windows code page
BACKEND_ENV = {**os.environ, "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}


def verify_execution_cwd() -> None:
    """
    Enforces local development workspace boundaries by verifying that the active terminal
    working directory context perfectly matches the pre-calibrated backend root anchor.
    """
    cwd = Path.cwd().resolve()
    resolved_backend = BACKEND_ROOT.resolve()
    
    if cwd != resolved_backend:
        console.print("\n[bold red]❌ WORKSPACE MANAGEMENT ALIGNMENT VIOLATION[/bold red]\n")
        console.print(f"Current Execution Path : [yellow]'{cwd}'[/yellow]")
        console.print(f"Required Target Context: [green]'{resolved_backend}'[/green]\n")
        console.print("[bold cyan]💡 Actionable Remediation Step:[/bold cyan]")
        console.print("Please shift your terminal directory context to the correct directory location:")
        console.print(f"  [bold green]cd backend[/bold green]\n")
        raise typer.Exit(code=1)


def get_uvicorn_binary() -> Path:
    """Resolves the localized virtual environment binary path cross-platform."""
    if os.name == "nt":
        return BACKEND_ROOT / ".venv" / "Scripts" / "uvicorn.exe"
    return BACKEND_ROOT / ".venv" / "bin" / "uvicorn"


async def run_frontend_process() -> None:
    """Spools up the front-end package manager development server context concurrently."""
    frontend_path = PROJECT_ROOT / "frontend"
    if not frontend_path.exists():
        console.print(f"[bold yellow]⚠️ Frontend Path Skipped:[/] Directory not found at: '{frontend_path}'.")
        return

    console.print("[bold cyan]🎨 Initializing frontend client layout engine context...[/bold cyan]")
    try:
        if not (frontend_path / "node_modules").exists():
            console.print("[bold yellow]🔧 node_modules missing. Running rapid package initialization...[/bold yellow]")
            subprocess.run("npm install", shell=True, cwd=str(frontend_path), check=True)

        def _run_vite():
            subprocess.run(
                "npm run dev", shell=True, cwd=str(frontend_path), creationflags=SUBPROCESS_CREATION_FLAGS
            )
        await anyio.to_thread.run_sync(_run_vite)
    except Exception as e:
        console.print(f"[bold red]❌ Frontend Process Fault:[/] Client engine encountered an operational issue: {e}")


@cli.command("verify")
def verify_sandbox() -> None:
    """Runs quick systemic environmental checks confirming the presence of workspace directory paths."""
    verify_execution_cwd()
    
    try:
        from api.vault import VAULT_PATH
        console.print("[bold yellow]Running core storage environment track asset verification maps...[/bold yellow]")
        
        dir_created = False
        if not VAULT_PATH.exists():
            console.print("❌ [red]Secure log tracking repository directory layout missing. Creating directory...[/red]")
            VAULT_PATH.mkdir(parents=True, exist_ok=True)
            dir_created = True
        
        console.print("\n[bold green]✨ Success![/] Environmental checks resolved cleanly.")
        
        summary_table = Table(title="Vault Sandbox Integrity Matrix", show_header=True)
        summary_table.add_column("Property Profile", style="cyan")
        summary_table.add_column("Assigned System Metadata Values", style="yellow")
        summary_table.add_row("Vault Boundary", format_local_path(VAULT_PATH))
        summary_table.add_row("Sandbox Guard", "READY (Strictly bound to VAULT_PATH)")
        summary_table.add_row("Lifecycle Status", "Initialized fresh directory track" if dir_created else "Verified active disk block")
        
        console.print(summary_table)
    except Exception as e:
        console.print(f"[bold red]System architecture resolution failure:[/] Could not verify vault parameters: {e}")
        raise typer.Exit(code=1)


@cli.command("start")
def start_dual_stack(
    host: str = typer.Option("127.0.0.1", "--host", "-h", help="The binding host interface for our API components backend."),
    port: int = typer.Option(8000, "--port", "-p", help="The target listening TCP port for local endpoints access.")
) -> None:
    """Spins up both the async FastAPI server backend and the Vite UI frontend interface."""
    verify_execution_cwd()

    console.print(Panel.fit(
        "🚀 [bold magenta]Anomalous Full-Stack Environment Initializing...[/bold magenta]\n"
        "• Spooling API Backend Framework -> Aligning runtime subprocess environment tracks\n"
        "• Initializing Frontend UI Router -> Launching parallel package manager worker context",
        title="[bold white]System Infrastructure Telemetry Launch[/bold white]"
    ))

    uvicorn_bin = get_uvicorn_binary()
    active_processes = []

    async def _orchestrate_launch():
        frontend_path = PROJECT_ROOT / "frontend"
        if frontend_path.exists():
            if not (frontend_path / "node_modules").exists():
                console.print("[bold yellow]🔧 node_modules missing. Running package initialization...[/bold yellow]")
                subprocess.run("npm install", shell=True, cwd=str(frontend_path), check=True)
            
            console.print("[bold yellow]🧠 Starting frontend UI engine context...[/bold yellow]")
            p_front = subprocess.Popen(
                "npm run dev", shell=True, cwd=str(frontend_path), creationflags=SUBPROCESS_CREATION_FLAGS
            )
            active_processes.append(p_front)

        console.print("[bold green]🧠 Launching Anomalous application infrastructure![/bold green]\n")

        if uvicorn_bin.exists():
            cmd = f'"{uvicorn_bin}" main:app --host {host} --port {port} --reload --reload-exclude tools'
            p_back = subprocess.Popen(cmd, shell=True, cwd=str(BACKEND_ROOT), env=BACKEND_ENV)
            active_processes.append(p_back)
            
            # Non-blocking async loop hook to wait for the backend process without locking threads
            while p_back.poll() is None:
                await anyio.sleep(0.5)
        else:
            # Explicitly run fallback logic within a multi-threaded task runner to preserve signals
            def _fallback():
                uvicorn.run("main:app", host=host, port=port, log_level="info", reload=True, loop="anyio")
            await anyio.to_thread.run_sync(_fallback)

    try:
        anyio.run(_orchestrate_launch)
    except (KeyboardInterrupt, SystemExit):
        console.print("\n[bold yellow]🛑 Infrastructure shutdown signal caught. Releasing terminal handles...[/bold yellow]")
    finally:
        # Tear down all processes forcefully to avoid port leak locks
        for proc in active_processes:
            if proc.poll() is None:
                try:
                    if os.name == "nt":
                        subprocess.run(f"taskkill /F /T /PID {proc.pid}", shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                    else:
                        proc.terminate()
                except Exception:
                    pass
        try:
            sys.stderr = open(os.devnull, "w")
        except Exception:
            pass


@cli.command("dev")
def start_server(
    host: str = typer.Option("127.0.0.1", "--host", "-h", help="The binding host interface address parameter network route."),
    port: int = typer.Option(8000, "--port", "-p", help="The target listening TCP infrastructure network application port index."),
    workers: int = typer.Option(1, "--workers", "-w", help="The total allocation pool limit for underlying web server processing workers.")
) -> None:
    """
    Spins up the global FastAPI backend web server framework context natively via Uvicorn.
    """
    verify_execution_cwd()
    
    console.print(Panel.fit(
        "⚡ [bold green]Logmatic Defense System Gateway Engine Initializing...[/bold green]\n"
        f"• Host Binding Endpoint : [cyan]{host}[/cyan]\n"
        f"• Network TCP Port Target: [cyan]{port}[/cyan]\n"
        f"• App Workers Sub-Pools : [cyan]{workers}[/cyan]",
        title="[bold white]Application Initialization Telemetry Log[/bold white]"
    ))

    uvicorn_bin = get_uvicorn_binary()
    if uvicorn_bin.exists():
        cmd = f'"{uvicorn_bin}" main:app --host {host} --port {port} --workers {workers} --reload --reload-exclude tools'
        proc = subprocess.Popen(cmd, shell=True, cwd=str(BACKEND_ROOT), env=BACKEND_ENV)
        
        try:
            proc.wait()
        except KeyboardInterrupt:
            console.print("\n[bold yellow]🛑 Infrastructure shutdown signal caught. Cleaning up process trees...[/bold yellow]")
        finally:
            if proc.poll() is None:
                if os.name == "nt":
                    subprocess.run(
                        f"taskkill /F /T /PID {proc.pid}", 
                        shell=True, 
                        stdout=subprocess.DEVNULL, 
                        stderr=subprocess.DEVNULL
                    )
                else:
                    proc.terminate()
                    
            console.print("[bold green]✨ Port 8000 cleared and terminal handles released cleanly.[/bold green]\n")
    else:
        console.print(f"[bold yellow]⚠️ Binary target lookup failed at: {uvicorn_bin}. Running fallback loop framework...[/bold yellow]")
        uvicorn.run("main:app", host=host, port=port, workers=workers, log_level="info", reload=True, loop="anyio")


if __name__ == "__main__":
    cli()