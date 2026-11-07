# Embedding spike that checks llama-cpp-python runs the embedding GGUF on this machine,
# that it still works with the router loaded, and that the vector store saves real vectors.
# Run from the backend folder with `anomalous embed spike`.

import platform
import sys
import tempfile
import time
from pathlib import Path

import typer
from rich.console import Console
from rich.markup import escape
from rich.table import Table

cli = typer.Typer(help="🧭 Embedding model checks for the vector store.")
console = Console()

# Masked HDFS-style chunks; the query below should rank "delete_fail" first
SAMPLE_CHUNKS = {
    "write": "Receiving block blk_<*> src: /<n> dest: /<n>\nPacketResponder <n> for block blk_<*> terminating",
    "delete_fail": "BLOCK* NameSystem.delete: blk_<*> is added to invalidSet\nUnexpected error trying to delete block blk_<*>. BlockInfo not found in volumeMap.",
    "serve_error": "Got exception while serving blk_<*> to /<n>:\njava.io.IOException: Connection reset by peer",
    "replicate": "BLOCK* ask <n> to replicate blk_<*> to datanode(s) <n>\nStarting thread to transfer block blk_<*> to <n>",
}
SAMPLE_QUERY = "which blocks failed to be deleted"
EXPECTED_TOP = "delete_fail"


@cli.command("spike")
def spike(
    model_path: Path = typer.Option(
        Path("models/nomic-embed-text-v1.5.Q4_K_M.gguf"), "--model", "-m",
        help="Embedding GGUF to test.",
    ),
    router_path: Path = typer.Option(
        Path("models/MiniCPM5-1B-Agentic-Tooluse-v3.Q4_K_M.gguf"), "--router", "-r",
        help="Router GGUF used for the coexistence check (skipped if missing).",
    ),
    threads: int = typer.Option(4, "--threads", "-t", help="CPU threads for llama.cpp."),
) -> None:
    """Loads the embedder, embeds sample chunks, checks ranking and storage."""
    results = Table(title="Embedding spike", show_lines=False)
    results.add_column("Check")
    results.add_column("Result")

    results.add_row("Python", f"{platform.python_version()} ({sys.implementation.name})")

    # Imported here so `anomalous --help` works without the [llm] extra
    try:
        import llama_cpp
        import numpy as np
        from core.llm import LLMConfig, LocalModelContext
        from services.vector_store import NumpySQLiteVectorStore, VectorRecord
    except Exception as exc:
        console.print(f"[bold red]✗ Import failed:[/] {escape(str(exc))}")
        # Square brackets are escaped so Rich prints them instead of treating [llm] as markup
        console.print("Install the local model extra first:  pip install -e .\\[llm]")
        raise typer.Exit(1)
    results.add_row("llama-cpp-python", getattr(llama_cpp, "__version__", "unknown"))
    results.add_row("numpy", np.__version__)

    if not model_path.is_file():
        console.print(f"[bold red]✗ Embedding model not found:[/] {model_path}")
        console.print("Download nomic-embed-text-v1.5.Q4_K_M.gguf into backend/models (see models/README.md).")
        raise typer.Exit(1)

    config = LLMConfig(
        embed_model_path=str(model_path),
        router_model_path=str(router_path),
        n_threads=threads,
        n_threads_batch=threads,
    )
    ctx = LocalModelContext(config)

    start = time.perf_counter()
    model = ctx.load_embedder()
    results.add_row("Load time", f"{time.perf_counter() - start:.2f} s")
    dimension = model.n_embd()
    results.add_row("Dimension", str(dimension))

    names = list(SAMPLE_CHUNKS)
    start = time.perf_counter()
    doc_vectors = ctx.embed_texts_sync([SAMPLE_CHUNKS[n] for n in names])
    elapsed = time.perf_counter() - start
    results.add_row("Batch shape", str(tuple(doc_vectors.shape)))
    results.add_row("Per chunk", f"{elapsed / len(names) * 1000:.0f} ms")
    norms = np.linalg.norm(doc_vectors, axis=1)
    results.add_row("Unit length", "yes" if np.allclose(norms, 1.0, atol=1e-3) else f"no ({norms})")

    query_vector = ctx.embed_texts_sync([SAMPLE_QUERY], is_query=True)[0]
    scores = doc_vectors @ query_vector
    ranking = [names[i] for i in np.argsort(-scores)]
    ranked_ok = ranking[0] == EXPECTED_TOP
    results.add_row(
        "Ranking",
        f"{'[green]✓[/]' if ranked_ok else '[yellow]?[/]'} "
        + ", ".join(f"{n}={scores[names.index(n)]:.3f}" for n in ranking),
    )


    single_before = ctx.embed_texts_sync([SAMPLE_CHUNKS[names[0]]])[0]
    batch_vs_single = float(single_before @ doc_vectors[0])
    results.add_row("Batch vs single", f"cosine = {batch_vs_single:.4f} (small drift is expected)")

    # The embedder should give the same vectors with the router loaded. Both sides are
    # single-text calls, so any difference comes from the router and not from batch size.
    if router_path.is_file():
        try:
            ctx.load_router()
            single_after = ctx.embed_texts_sync([SAMPLE_CHUNKS[names[0]]])[0]
            same = float(single_after @ single_before)
            mark = "[green]✓[/]" if same > 0.9999 else "[red]✗[/]"
            results.add_row("With router loaded", f"{mark} cosine to run without router = {same:.6f}")
        except Exception as exc:
            results.add_row("With router loaded", f"[red]✗ {escape(str(exc))}[/]")
    else:
        results.add_row("With router loaded", "skipped (router GGUF not found)")

    with tempfile.TemporaryDirectory() as tmp:
        store = NumpySQLiteVectorStore(ctx.embedding_model_name, dimension, db_path=Path(tmp) / "spike.sqlite3")
        store.add(
            [VectorRecord(file_path="spike.log", chunk_index=i, text=SAMPLE_CHUNKS[n], content_hash=n)
             for i, n in enumerate(names)],
            doc_vectors,
        )
        top = store.search(query_vector, k=1)[0]
        results.add_row("Vector store", f"top hit chunk {top.chunk_index} ({names[top.chunk_index]}), score {top.score}")
        store.close()

    ctx.close()
    console.print(results)
    if not ranked_ok:
        console.print("[yellow]Ranking was off on this tiny sample. Not a failure on its own; "
                      "the retrieval evaluation on Friday is the real test.[/]")