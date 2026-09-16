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
    help="🎰 [bold magenta]Network Analytics Toolsuite[/]",
    rich_markup_mode="rich"
)

def register_subtools():
    """
    Scans the local 'tools' subfolder, dynamically registers any Python module starting with 'cli_'.
    Enforces absolute path mapping to ensure cross-directory execution safety.
    """
    # 1. Calibrate path context relative to this file's physical location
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
    for module_info in pkgutil.iter_modules([str(tools_dir)]):
        if module_info.name.startswith("cli_"):
            try:
                # Dynamically bind the relative module path profile to memory
                module_path = f"tools.{module_info.name}"
                module = importlib.import_module(module_path)
                
                # Verify structural presence of a valid Typer command sub-application instance 
                if hasattr(module, "cli") and isinstance(module.cli, typer.Typer):
                    # Clean up file-system underscores to present a modern user interface syntax
                    # Example: 'cli_log_parser' becomes a call target of 'log-parser'
                    friendly_name = module_info.name.replace("cli_", "").replace("_", "-")
                    
                    # Nest the extracted sub-tool straight under the primary app tree
                    main_app.add_typer(module.cli, name=friendly_name)
            
            except Exception as e:
                # Log compilation flaws or broken dependencies explicitly without breaking sibling modules
                console.print(f"[bold red]Warning:[/] Failed to dynamically initialize module '{module_info.name}': {e}")

# Process sub-tool discovery structures prior to interface generation sequences
register_subtools()

@main_app.callback(invoke_without_command=True)
def fallback_help_trigger(ctx: typer.Context):
    """
    Ensures running the script directly without subcommands cleanly provides system instructions.
    """
    if ctx.invoked_subcommand is None:
        console.print(ctx.get_help())

def main():
    """
    Main entry point execution hook.
    """
    main_app()

if __name__ == "__main__":
    main()
