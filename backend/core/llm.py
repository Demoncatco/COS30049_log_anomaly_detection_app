# core/llm.py
import gc
import anyio
import logging
import atexit
from pathlib import Path
from typing import Dict, Any, List, Optional, AsyncGenerator, Sequence
from pydantic import BaseModel, Field
from llama_cpp import Llama

logger = logging.getLogger("LLMReasoning")

class ModelLoadError(Exception):
    """Raised when a local GGUF model binary is missing from disk paths."""

class LLMConfig(BaseModel):
    """Strict execution model parameter tracker matching Pydantic v2 specs."""
    router_model_path: str = "models/MiniCPM5-1B-Agentic-Tooluse-v3.Q4_K_M.gguf"
    parser_model_path: str = "models/AnomalousInvestigator-2B-v1.gguf"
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
    """Manages the memory lifecycle of both the intent router and deep parser models safely."""
    
    def __init__(self, config: LLMConfig):
        self.config = config
        self.router: Optional[Llama] = None
        self.parser: Optional[Llama] = None
        self.lock = anyio.Lock()

        self._load_router_sync(self.config.router_model_path)
        self._load_parser_sync(self.config.parser_model_path)

        atexit.register(self.close)

    def _load_router_sync(self, model_path: str) -> None:
        if not Path(model_path).is_file():
            raise ModelLoadError(f"Target router GGUF missing at path: {model_path}")
            
        self.router = Llama(
            model_path=model_path,
            n_ctx=self.config.router_n_ctx,
            n_threads=self.config.n_threads,
            n_threads_batch=self.config.n_threads_batch,
            n_batch=self.config.n_batch,
            n_ubatch=self.config.n_ubatch,
            n_gpu_layers=self.config.n_gpu_layers,
            type_k=0, 
            type_v=0, 
            use_mmap=self.config.use_mmap,
            use_mlock=self.config.use_mlock,
            verbose=self.config.verbose,
        )
        self.config.router_model_path = model_path

    def _load_parser_sync(self, model_path: str) -> None:
        if not Path(model_path).is_file():
            raise ModelLoadError(f"Target parser GGUF missing at path: {model_path}")

        self.parser = Llama(
            model_path=model_path,
            n_ctx=self.config.n_ctx,
            n_threads=self.config.n_threads,
            n_threads_batch=self.config.n_threads_batch,
            n_batch=self.config.n_batch,
            n_ubatch=self.config.n_ubatch,
            n_gpu_layers=self.config.n_gpu_layers,
            type_k=0, 
            type_v=0,
            use_mmap=self.config.use_mmap,
            use_mlock=self.config.use_mlock,
            verbose=self.config.verbose,
        )
        self.config.parser_model_path = model_path

    async def update_model_selection(self, model_type: str, new_path: str) -> None:
        async with self.lock:
            if model_type.lower() == "router":
                if self.config.router_model_path == new_path and self.router is not None: 
                    return
                self.router = None
                gc.collect()
                await anyio.to_thread.run_sync(self._load_router_sync, new_path)
            elif model_type.lower() == "parser":
                if self.config.parser_model_path == new_path and self.parser is not None: 
                    return
                self.parser = None
                gc.collect()
                await anyio.to_thread.run_sync(self._load_parser_sync, new_path)
            else:
                raise ValueError(f"Unknown model selection type: {model_type}")

    async def run_router_completion(self, messages: Sequence[Dict[str, Any]], temperature: float = 0.0, max_tokens: int = 256) -> Dict[str, Any]:
        """Runs short tool intent classification routing tasks securely inside thread pools."""
        if self.router is None:
            raise ModelLoadError("Router engine execution requested while unmounted.")
        
        # Unpack items to avoid invariant list compilation errors
        cast_messages = [dict(m) for m in messages]

        def _blocking_call() -> Any:
            # Asserts verify internal states cleanly for Pylance type tracking
            assert self.router is not None
            return self.router.create_chat_completion(
                messages=cast_messages,  # type: ignore
                temperature=temperature, 
                max_tokens=max_tokens, 
                stream=False
            )
        result = await anyio.to_thread.run_sync(_blocking_call)
        return dict(result)

    async def run_parser_completion(self, messages: Sequence[Dict[str, Any]], temperature: float = 0.0, max_tokens: int = 512) -> Dict[str, Any]:
        """Runs full logs extraction context completions securely inside thread pools."""
        if self.parser is None:
            raise ModelLoadError("Parser engine execution requested while unmounted.")

        cast_messages = [dict(m) for m in messages]

        def _blocking_call() -> Any:
            assert self.parser is not None
            return self.parser.create_chat_completion(
                messages=cast_messages,  # type: ignore
                temperature=temperature, 
                max_tokens=max_tokens, 
                stream=False
            )
        result = await anyio.to_thread.run_sync(_blocking_call)
        return dict(result)

    async def run_parser_stream(self, messages: Sequence[Dict[str, Any]], temperature: float, max_tokens: int, top_p: float) -> AsyncGenerator[Dict[str, Any], None]:
        """Memory-safe asynchronous generator stream wrapper forwarding inference outputs chunk-by-chunk."""
        if self.parser is None:
            raise ModelLoadError("Parser engine requested while unmounted.")

        cast_messages = [dict(m) for m in messages]
        
        # Correctly import memory streams directly out of the proper internal anyio path layout
        from anyio.streams.memory import MemoryObjectSendStream, MemoryObjectReceiveStream
        send_stream, receive_stream = anyio.create_memory_object_stream(max_buffer_size=16)

        def _blocking_generator_consumer(s_stream: MemoryObjectSendStream[dict[str, Any]]) -> None:
            with s_stream:
                assert self.parser is not None
                sync_stream = self.parser.create_chat_completion(
                    messages=cast_messages,  # type: ignore
                    temperature=temperature, 
                    max_tokens=max_tokens, 
                    top_p=top_p, 
                    stream=True
                )
                for chunk in sync_stream:
                    anyio.from_thread.run(s_stream.send, dict(chunk))  # type: ignore

        # Execute thread pipeline using an isolated, standard AnyIO worker thread routine
        async def _run_in_background() -> None:
            async with anyio.create_task_group() as tg:
                tg.start_soon(lambda: anyio.to_thread.run_sync(_blocking_generator_consumer, send_stream))

        await anyio.to_thread.run_sync(lambda: anyio.from_thread.run(_run_in_background))

        async with receive_stream:
            async for chunk in receive_stream:
                yield chunk

    def close(self) -> None:
        """
        Explicitly releases native C++ compute threads and memory maps.
        Prevents parent process shutdown blocks during terminal exits.
        """
        # Enforce an idempotent check to avoid double-free loops if called twice
        if self.router is None and self.parser is None:
            return

        print("\n🧠 [atexit] Unmounting asymmetric GGUF engines and joining thread pools...")
        
        if self.router is not None:
            try:
                if hasattr(self.router, "close"):
                    self.router.close()
                elif hasattr(self.router, "__del__"):
                    self.router.__del__()
            except Exception:
                pass
            self.router = None

        if self.parser is not None:
            try:
                if hasattr(self.parser, "close"):
                    self.parser.close()
                elif hasattr(self.parser, "__del__"):
                    self.parser.__del__()
            except Exception:
                pass
            self.parser = None

        gc.collect()
        print("🔒 [atexit] Native GGUF model contexts destroyed cleanly.")
