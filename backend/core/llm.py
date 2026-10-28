# core/llm.py
import gc
import anyio
import logging
import atexit
from pathlib import Path
from typing import Dict, Any, List, Optional, AsyncGenerator, Sequence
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
    router_n_ctx: int = 1024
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
        self.lock = anyio.Lock()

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

    async def update_model_selection(self, model_type: str, new_path: str) -> None:
        async with self.lock:
            if model_type.lower() == "router":
                self.unload_router()
                self.config.router_model_path = new_path
            elif model_type.lower() == "parser":
                self.unload_parser()
                self.config.parser_model_path = new_path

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
        try:
            llama_backend_free()
        except Exception:
            pass
        print("🔒 Asymmetric GGUF runtime context destroyed cleanly.")
