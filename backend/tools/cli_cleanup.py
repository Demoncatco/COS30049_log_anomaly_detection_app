# tools/cli_cleanup.py
#
# Automated server port cleanup toolkit.
# Scans, identifies, and unlinks stray socket allocations holding open local ports.

import os
import re
import sys
import subprocess
import typer
from rich.console import Console
from rich.table import Table

# Initialize local tracking context variables to match standard layout tracking blueprints
cli = typer.Typer(help="🔌 Server Socket Janitor: Disconnects leaked server loops holding local ports.")
console = Console()


def discover_and_kill_port_owners(port: int) -> bool:
    """
    Locates matching socket descriptors using low-level OS diagnostic utilities
    and issues forceful termination flags to clear out frozen port allocations.
    """
    zombie_found = False
    
    if os.name == "nt":
        # Windows target path (parse netstat structural connection table)
        try:
            output = subprocess.check_output("netstat -ano -p tcp", shell=True, text=True)
            # Match localized listening socket blocks for the given port parameter index
            pattern = re.compile(rf"TCP\s+(?:\[::\]|127\.0\.0\.1|0\.0\.0\.0):{port}\s+\S+\s+LISTENING\s+(\d+)")
            
            pids_to_kill = set()
            for line in output.splitlines():
                match = pattern.search(line)
                if match:
                    pids_to_kill.add(match.group(1))
            
            for pid in pids_to_kill:
                console.print(f"[bold red]💥 Found zombie backend process tracking on PID {pid}. Terminating tree...[/bold red]")
                subprocess.run(f"taskkill /F /T /PID {pid}", shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                zombie_found = True
        except Exception as e:
            console.print(f"[red]Failed searching Netstat connection tables: {e}[/red]")
            
    else:
        # UNIX-Like Fallback (macOS / Linux): Leverage lsof diagnostics 
        try:
            output = subprocess.check_output(f"lsof -t -i TCP:{port}", shell=True, text=True)
            pids = [line.strip() for line in output.splitlines() if line.strip()]
            
            for pid in pids:
                console.print(f"[bold red]💥 Found socket leak on Unix PID {pid}. Issuing SIGKILL...[/bold red]")
                subprocess.run(f"kill -9 {pid}", shell=True)
                zombie_found = True
        except subprocess.CalledProcessError:
            pass  # lsof returns exit status 1 if no sockets match the filter constraints
            
    return zombie_found


@cli.command("free")
def clear_ports(
    ports_list: list[int] = typer.Argument(
        [8000, 5173, 3000, 3001], 
        help="Target index integer ports allocation pool to check and clear out."
    )
) -> None:
    """
    Scans a discrete list of network socket targets and flushes out stale daemon references.
    """
    console.print("\n[bold cyan]🔍 Scanning local infrastructure loops for orphan ports...[/bold cyan]")
    
    summary_table = Table(title="Port Cleanup Resolution Matrix", show_header=True)
    summary_table.add_column("Socket Target", style="cyan")
    summary_table.add_column("Integrity Status", style="yellow")
    summary_table.add_column("Action Taken", style="green")

    for port in ports_list:
        cleared = discover_and_kill_port_owners(port)
        if cleared:
            summary_table.add_row(f"TCP:{port}", "LOCKED (ORPHANED)", "FORCEFULLY RESET")
        else:
            summary_table.add_row(f"TCP:{port}", "AVAILABLE", "PASSED (NO ACTION)")

    console.print(summary_table)
    console.print("[bold green]✨ Socket cleanup sweep complete.[/bold green]\n")


if __name__ == "__main__":
    cli()
