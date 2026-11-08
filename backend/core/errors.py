# core/errors.py
import logging
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

# Reuse the uniform model definition to avoid overlap
from core.llm import ModelLoadError

logger = logging.getLogger("CentralizedErrorPipeline")

class InferenceError(Exception):
    """Raised when the model fails to process structural text context data maps."""

class SecuritySandboxViolation(PermissionError):
    """Raised when an operation attempts directory traversal or vault sandbox bypasses."""

class WorkspaceAlignmentError(RuntimeError):
    """Raised when the server process is executed from an incorrect structural directory layout."""

# Fallback error codes for HTTPExceptions raised with a plain string detail
_STATUS_CODES = {
    400: "BAD_REQUEST", 401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND",
    405: "METHOD_NOT_ALLOWED", 409: "CONFLICT", 413: "PAYLOAD_TOO_LARGE",
    415: "UNSUPPORTED_MEDIA_TYPE", 422: "INVALID_INPUT", 429: "TOO_MANY_REQUESTS",
    503: "SERVICE_UNAVAILABLE",
}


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

    # FastAPI wraps HTTPException details as {"detail": ...} and validation errors as a list of
    # internals, so these two handlers flatten both into the same {error_code, message} shape the
    # handlers above and the body-size middleware already use. One format for every error.
    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException):
        detail = exc.detail
        if isinstance(detail, dict) and "message" in detail:
            code = str(detail.get("error_code") or _STATUS_CODES.get(exc.status_code, "HTTP_ERROR"))
            message = str(detail["message"])
        else:
            code = _STATUS_CODES.get(exc.status_code, "HTTP_ERROR")
            message = str(detail) if detail else "The request could not be completed."
        return JSONResponse(status_code=exc.status_code, content={"error_code": code, "message": message},
                            headers=getattr(exc, "headers", None))

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(request: Request, exc: RequestValidationError):
        # Name the offending fields only; Pydantic's raw error list includes the submitted input
        fields = sorted({".".join(str(p) for p in err.get("loc", [])[1:]) or "body" for err in exc.errors()})
        return JSONResponse(
            status_code=422,
            content={"error_code": "INVALID_INPUT",
                     "message": f"Invalid or missing value for: {', '.join(fields[:5])}."},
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