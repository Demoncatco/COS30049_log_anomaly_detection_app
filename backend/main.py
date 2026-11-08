# Global API Gateway routing execution contexts for the local log parsing backend.
# Orchestrates non-blocking multi-threaded AI streaming and safe background listeners.

import logging
import os
import anyio
import psutil
from pathlib import Path

# The first processor reading is always 0.0, so take one now to make later readings real
psutil.cpu_percent(interval=None)
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

# Import the hardened error handlers, type-safe configurations, and engine components
from core.errors import register_error_handlers, WorkspaceAlignmentError
from core.llm import LocalModelContext, ModelLoadError, LLMConfig
from services.reasoning import ReasoningEngine
from services.vector_store import NumpySQLiteVectorStore
from services.indexer import LogIndexer
from services.detection import DetectionService, load_models
from services.actions import UnifiedActionManager

# Import the logs API router and async cross-thread events controller
from api.logs import router as logs_router
from api.events import router as events_router
from api.events import start_vault_watcher, stop_vault_watcher
from api.analysis import router as analysis_router
from core.limits import BodySizeLimitMiddleware

from core.console import make_console_utf8_safe

# Before any handler is created, so emoji in log lines can't crash a Windows console
make_console_utf8_safe()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("API")

# Ensure all telemetry logs appear in the main terminal window
logging.getLogger("RouterModelReasoning").propagate = True
logging.getLogger("ParserModelReasoning").propagate = True
logging.getLogger("LogDataOperator").propagate = True

# ============================================================================
# ASYMMETRIC LOG PIPELINE CONFIGURATION
# ============================================================================
ROUTER_MODEL_PATH = os.getenv(
    "ROUTER_MODEL_PATH",
    "models/MiniCPM5-1B-Agentic-Tooluse-v3.Q4_K_M.gguf",
)

PARSER_MODEL_PATH = os.getenv(
    "PARSER_MODEL_PATH",
    "models/qwen2.5-coder-3b-instruct-q4_k_m.gguf",
)

EMBED_MODEL_PATH = os.getenv(
    "EMBED_MODEL_PATH",
    "models/nomic-embed-text-v1.5.Q4_K_M.gguf",
)

MODEL_THREADS = int(os.getenv("MODEL_THREADS", "4"))
MODEL_THREADS_BATCH = int(os.getenv("MODEL_THREADS_BATCH", str(MODEL_THREADS)))
MODEL_BATCH = int(os.getenv("MODEL_BATCH", "512"))
MODEL_UBATCH = int(os.getenv("MODEL_UBATCH", "512"))
MODEL_CONTEXT = int(os.getenv("MODEL_CONTEXT", "4096"))
MODEL_GPU_LAYERS = int(os.getenv("MODEL_GPU_LAYERS", "0"))
MAX_INPUT_CHARS = int(os.getenv("MAX_INPUT_CHARS", "8000"))

# ============================================================================
# Unified API Schema (Pydantic v2)
# ============================================================================
from urllib.parse import quote  # Ensures token character streams encode securely

class ChatMessage(BaseModel):
    """Pydantic v2 payload model tracking structured client conversation rows."""
    role: str       # Restricts values to "user", "assistant", or "error"
    content: str    # Raw string content containing conversation details

class ChatResponse(BaseModel):
    """Provides type-safe string response containers back to the client interface."""
    response: str

class ErrorResponse(BaseModel):
    """Uniform structured tracking wrapper for systemic exception telemetries."""
    error_code: str
    message: str

class ChatRequest(BaseModel):
    """Validated input parameters for non-blocking local inference streams."""
    user_message: str = Field(..., min_length=1)
    history: List[ChatMessage] = Field(default_factory=list)
    temperature: float = 0.0
    max_tokens: int = 512
    top_p: float = 0.90

class ModelSelectionRequest(BaseModel):
    """Strict configuration model allowing programmatic mid-lifecycle model swapping."""
    model_type: str  # Must accept either "router" or "parser"
    model_path: str  # Example validation: "models/AnomalousParser-2B-v1.gguf"


# ============================================================================
# APPLICATION LIFECYCLE MANAGEMENT (AnyIO Coordinated)
# ============================================================================
@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Validates structural directory execution context, loads asymmetric GGUF 
    configurations inside isolated threads, and monitors files via structured task groups.
    """
    # 1. Enforce relative workspace layout restrictions BEFORE initializing models
    cwd = Path.cwd().resolve()
    if not (cwd / "main.py").exists() or cwd.name != "backend":
        raise WorkspaceAlignmentError(
            f"The application server cannot safely resolve relative assets when "
            f"executed from '{cwd}'. Shift shell targets into the 'backend/' directory folder."
        )

    # 1b. Verify every model file against models/MANIFEST.sha256, then load the models once.
    # Deliberately outside the try below: a tampered or missing model stops the server here.
    models = await anyio.to_thread.run_sync(load_models)

    app.state.context = None
    app.state.engine = None
    app.state.detector = DetectionService(models)
    app.state.vector_store = None
    app.state.indexer = None
    app.state.lifespan_tg = None

    # Open a single task group that encompasses the entire lifecycle of the app
    async with anyio.create_task_group() as tg:
        try:
            # 2. Map raw environment tracking records cleanly into a structured LLMConfig context model
            llm_settings = LLMConfig(
                router_model_path=ROUTER_MODEL_PATH,
                parser_model_path=PARSER_MODEL_PATH,
                embed_model_path=EMBED_MODEL_PATH,
                n_ctx=MODEL_CONTEXT,
                n_threads=MODEL_THREADS,
                n_threads_batch=MODEL_THREADS_BATCH,
                n_batch=MODEL_BATCH,
                n_ubatch=MODEL_UBATCH,
                n_gpu_layers=MODEL_GPU_LAYERS
            )

            # 3. Boot up the local model manager
            app.state.context = LocalModelContext(llm_settings)
            app.state.engine = ReasoningEngine(app.state.context)

            # 3b. Load the embedding model once and open the vector store at its dimension.
            # If the embedding GGUF is missing, chat still works and only search is unavailable.
            try:
                context: LocalModelContext = app.state.context
                dimension = await anyio.to_thread.run_sync(lambda: context.load_embedder().n_embd())
                app.state.vector_store = await anyio.to_thread.run_sync(
                    lambda: NumpySQLiteVectorStore(context.embedding_model_name, dimension)
                )
                logger.info("🧭 Vector store ready: %d documents, %d dimensions",
                            app.state.vector_store.count(), dimension)
            except ModelLoadError as exc:
                logger.warning("🧭 Vector search disabled: %s", exc)

            # 3c. Give the agent its read-only tools over the detection models and the index
            app.state.engine.actions = UnifiedActionManager(
                detector=app.state.detector,
                vector_store=app.state.vector_store,
                embedder=app.state.context if app.state.vector_store is not None else None,
            )

            logger.info(" \n" \
                        "🚀 Local models booted!\n" \
                        "   Router  = %s\n" \
                        "   Parser  = %s\n" \
                        "   Embedder = %s\n" \
                        "   Threads = %s",
                os.path.basename(ROUTER_MODEL_PATH),
                os.path.basename(PARSER_MODEL_PATH),
                os.path.basename(EMBED_MODEL_PATH),
                MODEL_THREADS,
            )

            # 4. Start the file watcher task inside the scoped lifespan task group
            app.state.lifespan_tg = tg

            # 4b. Start the indexer before the watcher so the watcher can hand it events,
            # then queue existing vault files (unchanged ones are skipped by hash)
            if app.state.vector_store is not None:
                app.state.indexer = LogIndexer(app.state.vector_store, app.state.context)
                await app.state.indexer.start(tg)
                queued = app.state.indexer.schedule_existing()
                logger.info("🧭 Indexer ready: checking %d vault files in the background", queued)

            await start_vault_watcher(app, tg)
            
            # Pass execution back to the FastAPI runtime
            yield  

        except (ModelLoadError, Exception) as exc:
            if isinstance(exc, anyio.get_cancelled_exc_class()):
                logger.info("📡 Application cancellation signal intercepted inside lifespan scope.")
            else:
                logger.critical("🚨 Multi-model lifecycle initialization crashed: %s", exc, exc_info=True)
            yield
            
        finally:
            # Deterministic cleanup phase when execution is stopped
            logger.info("🔒 Initiating structural server teardown procedures...")
            
            # Unlink filesystem watchers first, allowing background tasks to exit
            try:
                await stop_vault_watcher(app)
            except Exception as e:
                logger.warning("Observer teardown warning: %s", e)

            # Cancel indexing jobs before the index database they write to is closed
            if app.state.indexer is not None:
                app.state.indexer.stop()
                app.state.indexer = None

            # Close the index database before releasing the models
            if app.state.vector_store is not None:
                app.state.vector_store.close()
                app.state.vector_store = None

            # Clear memory weights reference trees completely
            app.state.engine = None
            app.state.detector = None
            app.state.context = None
            app.state.lifespan_tg = None
            
            logger.info("🔒 Local pipeline models and file system observer resources released cleanly.")


# ============================================================================
# FASTAPI APPLICATION INITIALIZATION
# ============================================================================
app = FastAPI(
    title="Anomalous",
    description="Local investigation dashboard for analyzing network traffic anomalies.",
    lifespan=lifespan,
)

# Attach the centralized exception router
register_error_handlers(app)

# Refuse oversized request bodies before they are read into memory (see core/limits.py)
app.add_middleware(BodySizeLimitMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173", 
        "http://127.0.0.1:5173",
        "http://localhost:3000"  # Safeguards alternative template platforms
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount the log management REST endpoints and async SSE subscription streams
app.include_router(logs_router)
app.include_router(events_router)
app.include_router(analysis_router)

# ============================================================================
# HARDWARE CAPACITY INTERCEPTION
# ============================================================================

@app.get("/api/hardware/specs")
async def get_hardware_specs():
    """
    Queries host hardware metrics to set boundaries for the low-RAM orchestration.
    Separates hyper-threaded logical blocks from physical hardware cores.
    """

    # TODO: This should probably be improved with safe best-practice techniques
    physical_cores = psutil.cpu_count(logical=False) or 4
    total_system_ram_bytes = psutil.virtual_memory().total
    total_system_ram_gb = round(total_system_ram_bytes / (1024 ** 3))
    
    # Calculate safety thresholds based on active memory footprint values
    safe_thread_default = max(1, physical_cores)
    max_context_limit = 32768 if total_system_ram_gb >= 32 else 8192
    
    return {
        "cores": physical_cores,
        "ram_gb": total_system_ram_gb,
        # Live usage of the whole computer (0-100), shown on the Monitor page as Low / Moderate / High
        "cpu_percent": psutil.cpu_percent(interval=None),
        "memory_percent": psutil.virtual_memory().percent,
        "defaults": {
            "threads": safe_thread_default,
            "context": 4096,
            "batch": 512
        },
        "ceilings": {
            "threads": physical_cores * 2,
            "context": max_context_limit
        }
    }

# ============================================================================
# DYNAMIC MODEL RE-MOUNTING
# ============================================================================

@app.post("/api/model/select")
async def select_model(request: ModelSelectionRequest):
    """
    Hot-swaps the engine's target GGUF models mid-lifecycle, without restarting the API server.
    """
    context: LocalModelContext = app.state.context
    if not context:
        raise HTTPException(status_code=503, detail="Local model allocation context is currently uninitialized.")
        
    try:
        # Offloads execution securely to thread worker pools via AnyIO
        await context.update_model_selection(
            model_type=request.model_type,
            new_path=request.model_path
        )
        return {
            "status": "success",
            "message": f"Successfully shifted pipeline target {request.model_type} to {os.path.basename(request.model_path)}"
        }
    except ModelLoadError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

# ============================================================================
# UTILITY VERIFICATION FILTERS
# ============================================================================

def get_engine() -> Optional[ReasoningEngine]:
    """Retrieves the globally mounted routing engine instance from application state."""
    return app.state.engine


def verify_engine_availability() -> ReasoningEngine:
    """
    Asserts that the local intelligence engine has fully allocated model weights.
    Fails cleanly via a 503 error if models are unmounted.
    """
    engine = get_engine()
    if engine is None:
        raise HTTPException(
            status_code=503,
            detail={
                "error_code": "MODEL_UNAVAILABLE",
                "message": "The offline local model orchestrator is currently unavailable.",
            },
        )
    return engine


def verify_message_length(message: str) -> None:
    """Prevents unbounded chat strings from bloating token processing costs."""
    if len(message) > MAX_INPUT_CHARS:
        raise HTTPException(
            status_code=413,
            detail={
                "error_code": "INPUT_TOO_LARGE",
                "message": f"Request payload is too large. Keep queries below {MAX_INPUT_CHARS} characters.",
            },
        )


# ============================================================================
# CHAT CORE REST & STREAMING SERVICE ENDPOINTS
# ============================================================================

@app.get("/health")
async def health_check_route():
    """Simple API gateway validation returning active deployment tracking filenames."""
    engine = get_engine()
    return {
        "status": "ready" if engine else "unavailable",
        "router_model": os.path.basename(ROUTER_MODEL_PATH),
        "parser_model": os.path.basename(PARSER_MODEL_PATH),
        "embedding_model": os.path.basename(EMBED_MODEL_PATH),
        "vector_store": "ready" if app.state.vector_store is not None else "unavailable",
        "indexer": "ready" if getattr(app.state, "indexer", None) is not None else "unavailable",
        "detection_models": app.state.detector.bundle.version if getattr(app.state, "detector", None) else "unavailable",
    }


@app.post("/api/chat", response_model=ChatResponse, responses={413: {"model": ErrorResponse}, 503: {"model": ErrorResponse}})
async def generic_chat_completion(request: ChatRequest):
    """
    Standard synchronous fallback endpoint.
    Aggregates chunk elements inside an array loop before delivering full string summaries.
    """
    engine = verify_engine_availability()
    verify_message_length(request.user_message)

    # Convert the type-safe chat request model entries into a dictionary structure list
    compiled_history = [m.model_dump() for m in request.history]
    full_response_tokens = []

    # Run stream loop block sequentially to compile raw chunks text
    async for _, token_delta in engine.generate_stream(
        user_message=request.user_message,
        history=compiled_history,
        temperature=request.temperature,
        max_tokens=request.max_tokens,
        top_p=request.top_p
    ):
        full_response_tokens.append(token_delta)

    return ChatResponse(response="".join(full_response_tokens))


@app.post("/api/chat/stream", responses={413: {"model": ErrorResponse}, 503: {"model": ErrorResponse}})
async def agentic_chat_token_stream(request: ChatRequest):
    """
    The main low-latency dashboard engine entrypoint.
    Streams Server-Sent Events (SSE) detailing multi-turn reasoning steps in real-time.
    """
    engine = verify_engine_availability()
    verify_message_length(request.user_message)

    async def event_generator():
        try:
            compiled_history = [m.model_dump() for m in request.history]
            
            async for model_source, token_delta in engine.generate_stream(
                user_message=request.user_message,
                history=compiled_history,
                temperature=request.temperature,
                max_tokens=request.max_tokens,
                top_p=request.top_p
            ):
                # Keep the structural routing colon unencoded so the UI text split works
                encoded_token = quote(token_delta)
                payload_string = f"{model_source}:{encoded_token}"
                
                yield f"data: {payload_string}\n\n"
        
        except anyio.get_cancelled_exc_class():
            logger.info("📡 Inbound token streaming line closed because frontend dashboard connection dropped.")
            raise 
        except Exception as exc:
            logger.error(f"❌ Streaming token sequence broken unexpectedly: {exc}", exc_info=True)
            yield f"data: [STREAM_ERROR]\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")
    