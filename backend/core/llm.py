import gc
import anyio
import logging
import atexit
import threading
from pathlib import Path
from typing import Dict, Any, List, Optional, AsyncGenerator, Sequence
import numpy as np
from pydantic import BaseModel
from llama_cpp import Llama, llama_backend_free

logger = logging.getLogger("LLMReasoning")

# Fallback upstream error (most errors are centralized in core/errors.py)
class ModelLoadError(Exception):
    """Raised when a local GGUF model binary is missing from disk paths."""

class LLMConfig(BaseModel):
    """
    Strict execution model parameters matching Pydantic v2 specs.
    This definition is a centralized template for downstream execution.
    """
    router_model_path: str = "models/MiniCPM5-1B-Agentic-Tooluse-v3.Q4_K_M.gguf"
    parser_model_path: str = "models/qwen2.5-coder-3b-instruct-q4_k_m.gguf"
    # Embedding model for the vector store (768 dimensions, ~81 MiB)
    embed_model_path: str = "models/nomic-embed-text-v1.5.Q4_K_M.gguf"
    embed_n_ctx: int = 2048           # Fits a 20-line log chunk with room to spare
    embed_batch_size: int = 16        # Texts per embed() call while indexing
    # nomic-embed-text needs these prefixes or retrieval quality drops; use "" for other models
    embed_document_prefix: str = "search_document: "
    embed_query_prefix: str = "search_query: "
    router_n_ctx: int = 2048          # Six-tool menu plus history and tool memos needs ~900 prompt tokens and 384 for the reply
    n_ctx: int = 4096
    n_threads: int = 4
    n_threads_batch: int = 4
    n_batch: int = 512
    n_ubatch: int = 512
    n_gpu_layers: int = 0
    use_mmap: bool = True
    use_mlock: bool = False
    verbose: bool = False

class LocalModelContext:
    """Manages the memory lifecycle of both engines using clean progressive allocations."""
    
    def __init__(self, config: LLMConfig):
        self.config = config
        self.router: Optional[Llama] = None
        self.parser: Optional[Llama] = None
        self.embedder: Optional[Llama] = None
        self.lock = anyio.Lock()

        # Embedding runs in worker threads, so it uses a thread lock to stop two calls
        # sharing one llama.cpp context at the same time
        self._embed_lock = threading.Lock()

        # FIX: Lazy load on demand inside the state machine turns instead of 
        # initializing them together here, which causes C ++ singleton context overrides.
        atexit.register(self.close)

    def load_router(self) -> Llama:
        """Ensures the router weights are isolated and active."""
        if self.router is not None:
            return self.router
            
        # Free any lingering parser allocations first to prevent overlap or high RAM spikes
        if self.parser is not None:
            self.unload_parser()

        if not Path(self.config.router_model_path).is_file():
            raise ModelLoadError(f"Target router GGUF missing at path: {self.config.router_model_path}")
            
        logger.info("🧠 Loading Isolated Router Instance: %s", Path(self.config.router_model_path).name)
        self.router = Llama(
            model_path=self.config.router_model_path,
            n_ctx=self.config.router_n_ctx,
            n_threads=self.config.n_threads,
            n_threads_batch=self.config.n_threads_batch,
            n_batch=self.config.n_batch,
            n_ubatch=self.config.n_ubatch,
            n_gpu_layers=self.config.n_gpu_layers,
            use_mmap=self.config.use_mmap,
            use_mlock=self.config.use_mlock,
            verbose=self.config.verbose,
        )
        return self.router

    def load_parser(self) -> Llama:
        """Ensures the parser weights are isolated and active."""
        if self.parser is not None:
            return self.parser
            
        # Free router to clear the singleton cache matrix cleanly
        if self.router is not None:
            self.unload_router()

        if not Path(self.config.parser_model_path).is_file():
            raise ModelLoadError(f"Target parser GGUF missing at path: {self.config.parser_model_path}")

        logger.info("🧠 Loading Isolated Parser Instance: %s", Path(self.config.parser_model_path).name)
        self.parser = Llama(
            model_path=self.config.parser_model_path,
            n_ctx=self.config.n_ctx,
            n_threads=self.config.n_threads,
            n_threads_batch=self.config.n_threads_batch,
            n_batch=self.config.n_batch,
            n_ubatch=self.config.n_ubatch,
            n_gpu_layers=self.config.n_gpu_layers,
            use_mmap=self.config.use_mmap,
            use_mlock=self.config.use_mlock,
            verbose=self.config.verbose,
        )
        return self.parser

    def load_embedder(self) -> Llama:
        """
        Loads the embedding model once and keeps it resident.
        Unlike the router and parser, it doesn't unload the other model, because it is
        small and swapping it on every indexing job would cost more than it saves.
        """
        if self.embedder is not None:
            return self.embedder

        if not Path(self.config.embed_model_path).is_file():
            raise ModelLoadError(f"Target embedding GGUF missing at path: {self.config.embed_model_path}")

        logger.info("🧠 Loading Resident Embedding Instance: %s", Path(self.config.embed_model_path).name)
        self.embedder = Llama(
            model_path=self.config.embed_model_path,
            embedding=True,
            n_ctx=self.config.embed_n_ctx,
            # Embedding models read a whole input at once, so it must fit in one micro-batch
            n_batch=self.config.embed_n_ctx,
            n_ubatch=self.config.embed_n_ctx,
            n_threads=self.config.n_threads,
            n_threads_batch=self.config.n_threads_batch,
            n_gpu_layers=self.config.n_gpu_layers,
            use_mmap=self.config.use_mmap,
            use_mlock=self.config.use_mlock,
            verbose=self.config.verbose,
        )
        return self.embedder

    @property
    def embedding_model_name(self) -> str:
        """Model file name, stored in the vector index so a model change is detected."""
        return Path(self.config.embed_model_path).name

    def embed_texts_sync(self, texts: Sequence[str], is_query: bool = False) -> np.ndarray:
        """
        Embeds texts into an (n, dim) matrix of unit-length rows.
        Blocking, so call it from a worker thread (embed_documents and embed_query do this).
        """
        prefix = self.config.embed_query_prefix if is_query else self.config.embed_document_prefix
        prepared = [prefix + str(t) for t in texts]

        with self._embed_lock:
            model = self.load_embedder()
            if not prepared:
                return np.empty((0, model.n_embd()), dtype=np.float32)

            rows: List[np.ndarray] = []
            step = max(1, self.config.embed_batch_size)
            for start in range(0, len(prepared), step):
                batch = prepared[start:start + step]
                raw = model.embed(batch, normalize=False, truncate=True)
                for vector in raw:
                    rows.append(self._pool_and_normalise(vector))

        return np.vstack(rows).astype(np.float32, copy=False)

    @staticmethod
    def _pool_and_normalise(vector: Any) -> np.ndarray:
        """Mean-pools per-token output (from GGUFs without pooling metadata), then normalises."""
        arr = np.asarray(vector, dtype=np.float32)
        if arr.ndim == 2:
            arr = arr.mean(axis=0)
        norm = float(np.linalg.norm(arr))
        return arr / norm if norm > 0 else arr

    async def embed_documents(self, texts: Sequence[str]) -> np.ndarray:
        """Embeds log chunks or session documents for indexing, off the event loop."""
        items = list(texts)
        return await anyio.to_thread.run_sync(lambda: self.embed_texts_sync(items, is_query=False))

    async def embed_query(self, text: str) -> np.ndarray:
        """Embeds one search query with the query prefix."""
        matrix = await anyio.to_thread.run_sync(lambda: self.embed_texts_sync([text], is_query=True))
        return matrix[0]

    def unload_router(self) -> None:
        if self.router is not None:
            try:
                self.router.close()
            except Exception:
                pass
            self.router = None
            gc.collect()

    def unload_parser(self) -> None:
        if self.parser is not None:
            try:
                self.parser.close()
            except Exception:
                pass
            self.parser = None
            gc.collect()

    def unload_embedder(self) -> None:
        with self._embed_lock:
            if self.embedder is not None:
                try:
                    self.embedder.close()
                except Exception:
                    pass
                self.embedder = None
                gc.collect()

    async def update_model_selection(self, model_type: str, new_path: str) -> None:
        async with self.lock:
            if model_type.lower() == "router":
                self.unload_router()
                self.config.router_model_path = new_path
            elif model_type.lower() == "parser":
                self.unload_parser()
                self.config.parser_model_path = new_path
            elif model_type.lower() == "embedder":
                # Vectors from different models can't be compared, so the vector store
                # clears itself when the model name changes and files get re-indexed
                await anyio.to_thread.run_sync(self.unload_embedder)
                self.config.embed_model_path = new_path

    async def run_router_completion(self, messages: Sequence[Dict[str, Any]], temperature: float = 0.0, max_tokens: int = 192) -> Dict[str, Any]:
        cast_messages = [dict(m) for m in messages]

        def _blocking_call() -> Any:
            # FIX: Pull cleanly from our hot-swappable loader method
            router_instance = self.load_router()
            return router_instance.create_chat_completion(
                messages=cast_messages,  # type: ignore
                temperature=temperature, 
                max_tokens=max_tokens, 
                stream=False
            )
        result = await anyio.to_thread.run_sync(_blocking_call)
        return dict(result)

    async def run_parser_stream(self, messages: Sequence[Dict[str, Any]], temperature: float, max_tokens: int, top_p: float) -> AsyncGenerator[Dict[str, Any], None]:
        cast_messages = [dict(m) for m in messages]

        def _get_iterator() -> Any:
            # FIX: Pull cleanly from our hot-swappable loader method
            parser_instance = self.load_parser()
            return parser_instance.create_chat_completion(
                messages=cast_messages,  # type: ignore
                temperature=temperature, 
                max_tokens=max_tokens, 
                top_p=top_p, 
                stream=True
            )

        iterator = await anyio.to_thread.run_sync(_get_iterator)

        while True:
            def _next_chunk():
                try:
                    return next(iterator)
                except StopIteration:
                    return None

            chunk = await anyio.to_thread.run_sync(_next_chunk)
            if chunk is None:
                break
            yield dict(chunk)

    def close(self) -> None:
        self.unload_router()
        self.unload_parser()
        self.unload_embedder()
        try:
            llama_backend_free()
        except Exception:
            pass
        print("🔒 Asymmetric GGUF runtime context destroyed cleanly.")