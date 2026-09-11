import importlib
import pkgutil
from pathlib import Path
import typer
from rich.console import Console

# Initialize the main console container
console = Console()
main_app = typer.Typer(
    help="Terminal Toolsuite",
    rich_markup_mode="rich"
)

def register_subtools():
    """
    Scans the 'tools' subfolder, dynamically registers any Python module starting with 'cli_'.
    """
    # Locate where the current file lives and target the 'tools' folder next to it
    current_dir = Path(__file__).parent
    tools_dir = current_dir / "tools"

    # Exit quietly if the 'tools' folder doesn't exist
    if not tools_dir.exists():
        return

    # Loop through all files and packages residing strictly inside the tools subfolder
    for module_info in pkgutil.iter_modules([str(tools_dir)]):
        if module_info.name.startswith("cli_"):
            try:
                # Dynamically import the script into memory (like 'tools.cli_cleaner')
                module_path = f"tools.{module_info.name}"
                module = importlib.import_module(module_path)
                
                # Look inside the imported script for a defined Typer application instance named 'cli'
                if hasattr(module, "cli") and isinstance(module.cli, typer.Typer):
                    # Clean up the display name for the terminal user interface
                    # Example: 'cli_log_parser' becomes 'log-parser'
                    friendly_name = module_info.name.replace("cli_", "").replace("_", "-")
                    
                    # Attach the script's commands directly underneath the main umbrella
                    main_app.add_typer(module.cli, name=friendly_name)
            
            except Exception as e:
                # Report any syntax errors but keep loading the other tools
                console.print(f"[bold red]Warning:[/] Failed to load tool '{module_info.name}': {e}")

# Trigger the dynamic discovery process before Typer loads the console
register_subtools()

def main():
    """
    Main execution hook mapped to the project entry point.
    """
    main_app()

if __name__ == "__main__":
    main()