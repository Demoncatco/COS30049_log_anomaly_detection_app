# tools/cli_tree.py
#
# Codebase tree visualizer component plugin.
# Integrates seamlessly into the main command pipeline framework.

import json
from enum import Enum
from pathlib import Path
from typing import Optional
import typer
from rich.console import Console
from rich.progress import Progress, SpinnerColumn, TextColumn
from rich.tree import Tree

# Import structural utilities from the parent CLI engine
from cli import format_local_path

# Structural signature matching the command scaffold registration system in cli.py
cli = typer.Typer(help="🌲 High-throughput visualization engine for rendering structured codebase trees.")
console = Console()

class TreeOption(str, Enum):
    SMART = "smart"         # Balanced approach: excludes noise, retains structural files
    STRICT = "strict"       # Filter mode: explicitly includes only target codebase extensions
    FULL = "full"           # Raw dump mode: lists everything without restriction

# Comprehensive preset collections for high-volume exclusion matching
DEFAULT_EXCLUSIONS = {
    "node_modules", "__pycache__", ".venv", "venv", ".git", ".idea", 
    ".vscode", "dist", "build", ".egg-info", ".mypy_cache"
}

# Explicit codebase source file target lists for connecting frontend/backend systems
TARGET_EXTENSIONS = {
    ".py", ".tsx", ".ts", ".json", ".toml", ".js", ".jsx", 
    ".css", ".html", ".md", ".yaml", ".yml", ".env"
}

def build_tree_recursive(
    current_path: Path, 
    tree_node: Tree, 
    option: TreeOption, 
    custom_excludes: set[str],
    custom_includes: set[str],
    tracked_exclusions: Optional[dict] = None
) -> bool:
    """
    Recursively scans the filesystem hierarchy, applying selective filter routing rules.
    Tracks hit exclusions dynamically to log inside the metadata telemetry layout block.
    """
    if not current_path.exists():
        return False

    name = current_path.name
    
    # Evaluate global and custom folder/file exclusion filters
    if option in (TreeOption.SMART, TreeOption.STRICT):
        if name in DEFAULT_EXCLUSIONS or name in custom_excludes:
            if tracked_exclusions is not None:
                tracked_exclusions["folders"].add(name)
            return False

    # Route logic based on directories versus standard files
    if current_path.is_dir():
        has_visible_children = False
        
        try:
            sorted_items = sorted(current_path.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower()))
        except PermissionError:
            return False

        dir_display_name = f"[bold blue]📁 {name}/[/]"
        sub_tree = Tree(dir_display_name)

        for item in sorted_items:
            is_child_visible = build_tree_recursive(
                item, sub_tree, option, custom_excludes, custom_includes, tracked_exclusions
            )
            if is_child_visible:
                has_visible_children = True

        if option == TreeOption.STRICT and not has_visible_children:
            return False
            
        if option != TreeOption.STRICT or has_visible_children:
            tree_node.add(sub_tree)
            return True
            
        return has_visible_children

    else:
        suffix = current_path.suffix.lower()
        
        # In Strict mode, filter down to target subsets
        if option == TreeOption.STRICT:
            if suffix not in TARGET_EXTENSIONS and suffix not in custom_includes:
                if tracked_exclusions is not None:
                    tracked_exclusions["files"].add(suffix if suffix else "no-extension")
                return False
        
        # In Smart mode, track non-codebase extensions that get bypassed
        elif option == TreeOption.SMART:
            if suffix not in TARGET_EXTENSIONS:
                if tracked_exclusions is not None:
                    tracked_exclusions["files"].add(suffix if suffix else "no-extension")

        file_display_name = f"[green]📄 {name}[/]"
        tree_node.add(file_display_name)
        return True

@cli.command("generate")
def generate(
    root_dir: Path = typer.Option(Path("."), "--dir", "-d", help="Target entrypoint directory trajectory for the codebase scanning routine."),
    output_file: Optional[Path] = typer.Option(None, "--output", "-o", help="Target output text file for storing the generated tree layout format."),
    mode: TreeOption = typer.Option(TreeOption.SMART, "--mode", "-m", help="Filter configuration pattern mapping (smart, strict, full)."),
    exclude: Optional[list[str]] = typer.Option(None, "--exclude", "-e", help="Custom folder or file names to block from appearing inside directory trees."),
    include: Optional[list[str]] = typer.Option(None, "--include", "-i", help="Custom file extension signatures to enforce inside strict filtering loops.")
):
    """
    Transforms structural local directories into beautifully parsed, highly clean text project trees.
    Provides precise exclusion/inclusion routing protocols optimized for React/FastAPI architectures.
    """
    if not root_dir.exists() or not root_dir.is_dir():
        console.print(f"[bold red]Error:[/] Targeting non-existent directory profile: '{root_dir}'")
        raise typer.Exit(code=1)

    # Process and uniformize custom flags passed by the operator pipeline
    custom_excludes = set(exclude) if exclude else set()
    custom_includes = set(ext if ext.startswith(".") else f".{ext}" for ext in include) if include else set()

    # Track dynamically encountered items for the dynamic telemetry layout
    tracked_exclusions = {"folders": set(), "files": set()}

    # Resolve physical boundaries cleanly
    absolute_root = root_dir.resolve()
    current_working_dir = Path.cwd().resolve()

    # Compute terminal-relative string layout while preserving root folder identity
    try:
        if absolute_root == current_working_dir:
            terminal_relative_path = f"./{absolute_root.name}"
        else:
            terminal_relative_path = f"./{current_working_dir.name}/{absolute_root.relative_to(current_working_dir).as_posix()}"
    except ValueError:
        terminal_relative_path = format_local_path(root_dir)

    console.print(f"[bold green]🚀 Initializing structural tree scanner...[/] Target Root: [cyan]{terminal_relative_path}[/] Mode: [cyan]{mode.value}[/]")

    # Mount the clean contextual path representation to the root Rich layout node
    root_visual_name = f"[bold magenta]🏠 {terminal_relative_path}[/]"
    root_tree = Tree(root_visual_name)

    # Low-overhead processing indicator loop
    with Progress(
        SpinnerColumn(),
        TextColumn("[progress.description]{task.description}"),
        transient=True
    ) as progress:
        progress.add_task(description="Traversing and clean-filtering project paths...", total=None)

        try:
            items = sorted(absolute_root.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower()))
            
            # Phase 1: Build the true source code structural file path layouts
            for item in items:
                build_tree_recursive(item, root_tree, mode, custom_excludes, custom_includes, tracked_exclusions)
        except Exception as e:
            console.print(f"[bold red]Critical Scan Failure:[/] {str(e)}")
            raise typer.Exit(code=1)

    # Phase 2: Build an independent tree structure for exclusion telemetry if hits exist
    exclusion_tree = None
    if tracked_exclusions["folders"] or tracked_exclusions["files"]:
        exclusion_tree = Tree(f"[bold red]🚫 Excluded Items (Skipped via --mode {mode.value})[/]")
        
        if tracked_exclusions["folders"]:
            folder_node = exclusion_tree.add("[bold yellow]Folders Excluded:[/]")
            for f in sorted(tracked_exclusions["folders"]):
                folder_node.add(f"[red]❌ {f}/[/]")
                
        if tracked_exclusions["files"]:
            file_node = exclusion_tree.add("[bold yellow]File Types Filtered Out / Omitted By Mode:[/]")
            for ext in sorted(tracked_exclusions["files"]):
                file_node.add(f"[red]❌ *{ext}[/]")

    # Render structural output payloads
    if output_file:
        try:
            with open(output_file, "w", encoding="utf-8") as out:
                file_capture_console = Console(file=out, record=True, width=120, color_system=None)
                # Print code structure
                file_capture_console.print(root_tree)
                # Separator space and independent exclusion block
                if exclusion_tree:
                    file_capture_console.print("\n")
                    file_capture_console.print(exclusion_tree)
            
            formatted_output = format_local_path(output_file)
            console.print(f"[bold green]✨ Structural tree capture complete![/] Payload written to: [cyan]{formatted_output}[/]")
        except Exception as e:
            console.print(f"[bold red]IO Processing Failure:[/] Unable to manifest data to file destination -> {str(e)}")
            raise typer.Exit(code=1)
    else:
        console.print("\n")
        console.print(root_tree)
        if exclusion_tree:
            console.print("\n")
            console.print(exclusion_tree)
        console.print("\n")
