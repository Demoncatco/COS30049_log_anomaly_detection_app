# cli.py
#
# Standalone primary command pipeline orchestrator.
# Automatically tracks down and hooks up plugin-based 'cli_' tool modules.

import importlib
import pkgutil
import sys
from pathlib import Path
import typer
from rich.console import Console

# Initialize the main console container for consistent styling
console = Console()

# Instantiate the primary umbrella command entry point
main_app = typer.Typer(
    help="🎰 [bold magenta]Anomalous Analytics Toolsuite[/]",
    rich_markup_mode="rich"
)

def format_local_path(target_path: Path) -> str:
    """
    Standardizes any path to a clean, project-relative string using forward slashes.
    Avoids try blocks and eliminates mixed slash bugs (like ./.pipeline_cache\\log).
    """
    project_root = Path(__file__).resolve().parent
    resolved_target = target_path.resolve()
    
    if resolved_target.is_relative_to(project_root):
        # Using .as_posix() guarantees clean forward slashes on both Windows and Linux
        relative = resolved_target.relative_to(project_root).as_posix()
        return f"./{relative}"
        
    return resolved_target.as_posix()

def register_subtools() -> None:
    """
    Scans the local 'tools' subfolder, dynamically registers any Python module starting with 'cli_'.
    Enforces absolute path mapping to ensure cross-directory execution safety.
    """
    # 1. Calibrate path relative to this file's physical location
    current_dir = Path(__file__).parent.resolve()
    tools_dir = current_dir / "tools"

    # Inject the backend directory into runtime path to guarantee absolute imports resolve cleanly
    if str(current_dir) not in sys.path:
        sys.path.insert(0, str(current_dir))

    # Exit quietly if the 'tools' folder doesn't exist
    if not tools_dir.exists():
        console.print(f"[bold yellow]Warning:[/] Expected subfolder directory not found: '{tools_dir}'")
        return

    # 2. Iterate and inspect python packages resting inside the target subdirectory context
    # Passing explicit strings ensures cross-platform compatibility across OS boundaries
    for module_info in pkgutil.iter_modules([str(tools_dir)]):
        if module_info.name.startswith("cli_"):
            try:
                # Dynamically bind the relative module path to memory
                module_path = f"tools.{module_info.name}"
                module = importlib.import_module(module_path)
                
                # Verify structural presence of a valid Typer command sub-application instance 
                if hasattr(module, "cli"):
                    sub_cli = getattr(module, "cli")
                    if isinstance(sub_cli, typer.Typer):
                        # Clean up file-system underscores to present a modern user interface syntax
                        # Example: 'cli_cleaner.py' maps directly to the command call target 'cleaner'
                        friendly_name = module_info.name.replace("cli_", "").replace("_", "-")
                        
                        # Nest the extracted sub-tool straight under the primary app tree
                        main_app.add_typer(sub_cli, name=friendly_name)
            
            except Exception as e:
                # Log compilation flaws or broken dependencies explicitly without breaking sibling modules
                console.print(f"[bold red]Warning:[/] Failed to dynamically initialize module '{module_info.name}': {e}")

@main_app.callback(invoke_without_command=True)
def fallback_help_trigger(ctx: typer.Context) -> None:
    """
    Ensures running the script directly without subcommands provides clean system instructions.
    """
    if ctx.invoked_subcommand is None:
        console.print(ctx.get_help())

def main() -> None:
    """
    Main entry point execution hook.
    Sub-tools are registered here rather than at import time to preserve efficiency.
    Safely isolates global interpreter configurations to ensure clean terminal exits.
    """
    import os
    import sys
    import warnings

    # Force the warnings engine to silence low-level interpreter resource
    # and runtime diagnostic logs before any execution blocks evaluate.
    warnings.simplefilter("ignore", category=ResourceWarning)
    warnings.simplefilter("ignore", category=DeprecationWarning)
    os.environ["PYTHONWARNINGS"] = "ignore"

    try:
        register_subtools()
        main_app()
    except KeyboardInterrupt:
        # Catch terminal interrupt signals cleanly and exit the process silently
        try:
            sys.stderr = open(os.devnull, "w")
        except Exception:
            pass
        sys.exit(0)
    except Exception as e:
        console.print(f"[bold red]Critical system failure:[/] {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
