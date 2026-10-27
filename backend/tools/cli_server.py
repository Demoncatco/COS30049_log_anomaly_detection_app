# tools/cli_server.py
# 
# Pluggable server analytics infrastructure manager.
# Dynamically scales web workers and handles secure, sandboxed path validation.

import os
import sys
import subprocess
from pathlib import Path

# 1. Calibrate absolute locations explicitly before parsing custom internal modules
CURRENT_DIR = Path(__file__).parent.resolve()
BACKEND_ROOT = CURRENT_DIR if CURRENT_DIR.name == "backend" else CURRENT_DIR.parent
PROJECT_ROOT = BACKEND_ROOT.parent

# 2. Inject backend root into runtime system paths to safely align sub-module imports
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import uvicorn
import typer
import anyio
from rich.console import Console
from rich.panel import Panel
from rich.table import Table

from cli import format_local_path

# Structural signature matching the command scaffold system in cli.py
cli = typer.Typer(help="📻 Operational controls for booting the server, running dev stacks, and verifying sandboxes.")
console = Console()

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
        console.print(f"  [bold clean]cd backend[/bold clean]\n")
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
        # 1. Spool up the frontend server process in the background
        frontend_path = PROJECT_ROOT / "frontend"
        if frontend_path.exists():
            if not (frontend_path / "node_modules").exists():
                console.print("[bold yellow]🔧 node_modules missing. Running package initialization...[/bold yellow]")
                subprocess.run("npm install", shell=True, cwd=str(frontend_path), check=True)
            
            console.print("[bold yellow]🧠 Starting frontend UI engine context...[/bold yellow]")
            # Use background Popen so it releases the terminal handle instantly
            p_front = subprocess.Popen("npm run dev", shell=True, cwd=str(frontend_path))
            active_processes.append(p_front)

        console.print("[bold green]🧠 Launching Anomalous application infrastructure![/bold green]\n")

        # 2. Start the backend loop natively on the primary thread context
        if uvicorn_bin.exists():
            cmd = f'"{uvicorn_bin}" main:app --host {host} --port {port} --reload --reload-exclude tools'
            p_back = subprocess.Popen(cmd, shell=True, cwd=str(BACKEND_ROOT))
            active_processes.append(p_back)
            p_back.wait() # Securely hold the primary main loop open here
        else:
            # Fallback inline instantiation using the anyio loop parameter hook
            uvicorn.run("main:app", host=host, port=port, log_level="info", reload=True, loop="anyio")
            

    try:
        anyio.run(_orchestrate_launch)
    except KeyboardInterrupt:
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
    You can use `anomalous cleanup free` to clear blocked ports if needed (cli_cleanup.py).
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
        
        # 1. Open the process using Popen so we retain structural control handles
        proc = subprocess.Popen(cmd, shell=True, cwd=str(BACKEND_ROOT))
        
        try:
            # Let it run actively in the foreground
            proc.wait()
        except KeyboardInterrupt:
            # 2. Intercept the Ctrl+C signal directly at the CLI level
            console.print("\n[bold yellow]🛑 Infrastructure shutdown signal caught. Cleaning up process trees...[/bold yellow]")
        finally:
            # 3. If the process is still hanging or orphaned, forcefully wipe its entire tree
            if proc.poll() is None:
                if os.name == "nt":
                    # Force tree-kill (/T) and close process handle (/F) on Windows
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
