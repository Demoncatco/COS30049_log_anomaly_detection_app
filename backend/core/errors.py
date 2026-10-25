# core/errors.py
import logging
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

# Reuse the uniform model definition to avoid overlap
from core.llm import ModelLoadError

logger = logging.getLogger("CentralizedErrorPipeline")

class InferenceError(Exception):
    """Raised when the model fails to process structural text context data maps."""

class SecuritySandboxViolation(PermissionError):
    """Raised when an operation attempts directory traversal or vault sandbox bypasses."""

class WorkspaceAlignmentError(RuntimeError):
    """Raised when the server process is executed from an incorrect structural directory layout."""

def register_error_handlers(app: FastAPI):
    """
    Hooks global interception rules directly into the active FastAPI instance.
    Guarantees structural security and runtime exceptions are returned uniformly.
    """

    @app.exception_handler(WorkspaceAlignmentError)
    async def workspace_alignment_handler(request: Request, exc: WorkspaceAlignmentError):
        logger.critical("📐 Workspace Path Misalignment Flagged: %s", exc)
        return JSONResponse(
            status_code=500,
            content={
                "error_code": "WORKSPACE_MISALIGNMENT",
                "message": (
                    "Execution context error: The application server must be started "
                    "directly from inside the 'backend/' root folder directory."
                )
            }
        )

    @app.exception_handler(SecuritySandboxViolation)
    async def sandbox_violation_handler(request: Request, exc: SecuritySandboxViolation):
        logger.error("🛡️ Security Alert: Sandbox containment breach intercepted: %s", exc)
        return JSONResponse(
            status_code=403,
            content={
                "error_code": "VAULT_SANDBOX_BREACH",
                "message": "Access denied: The requested operation violates system path safety constraints."
            }
        )

    @app.exception_handler(PermissionError)
    async def permission_error_handler(request: Request, exc: PermissionError):
        logger.warning("🔒 Access Control Alert: OS file permissions blocked workspace thread: %s", exc)
        return JSONResponse(
            status_code=403,
            content={
                "error_code": "OS_PERMISSION_DENIED",
                "message": "Access denied: Server process lacks adequate OS permissions to interact with target asset."
            }
        )

    @app.exception_handler(ModelLoadError)
    async def model_load_handler(request: Request, exc: ModelLoadError):
        logger.critical("🚨 Critical Engine Fault: Core GGUF weight allocation broken: %s", exc)
        return JSONResponse(
            status_code=503,
            content={
                "error_code": "LOCAL_MODEL_UNMOUNTED",
                "message": "Local intelligence engine is unmounted. Verify that GGUF weights reside in the models directory."
            }
        )

    @app.exception_handler(InferenceError)
    async def inference_error_handler(request: Request, exc: InferenceError):
        logger.warning("🧠 Parsing inference pipeline failed at: %s", exc)
        return JSONResponse(
            status_code=500,
            content={
                "error_code": "INFERENCE_FAILED",
                "message": (
                    "The routing agent or deep parser encountered an execution fault. "
                    "Try optimizing your sequence or slicing your log stream payload."
                )
            }
        )

    @app.exception_handler(Exception)
    async def global_unexpected_handler(request: Request, exc: Exception):
        logger.exception("💥 Unexpected systemic runtime crash caught inside execution lifecycle block.")
        return JSONResponse(
            status_code=500,
            content={
                "error_code": "INTERNAL_ERROR",
                "message": "The system encountered an unexpected structural failure."
            }
        )
