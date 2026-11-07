# Caps the size of every request body before FastAPI reads it. FastAPI sets no limit of its
# own, so without this a single upload could fill memory before any validation runs. Bodies
# that declare a Content-Length are refused straight away; chunked bodies are counted as
# they arrive and cut off at the limit.

import json
import os

# Base packet constraint ceiling is 50 MB to prevent FastAPI's body parser from throwing 400 errors
MAX_BODY_BYTES = int(os.getenv("MAX_BODY_BYTES", str(50 * 1024 * 1024))) # 50 MB


class BodySizeLimitMiddleware:
    """Pure ASGI middleware, so it also covers streaming and chunked requests."""

    def __init__(self, app, max_bytes: int = MAX_BODY_BYTES):
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        for name, value in scope.get("headers", []):
            if name == b"content-length":
                try:
                    declared = int(value)
                except ValueError:
                    return await self._reject(send, 400, "INVALID_CONTENT_LENGTH", "Content-Length is not a number.")
                if declared > self.max_bytes:
                    return await self._reject(send, 413, "PAYLOAD_TOO_LARGE", self._message())

        received = 0
        rejected = False

        async def counted_receive():
            nonlocal received, rejected
            if rejected:
                return {"type": "http.disconnect"}
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_bytes:
                    # Answer 413 ourselves and tell the app the client left. Raising here would
                    # be caught by FastAPI's body parser and turned into a vague 400.
                    rejected = True
                    await self._reject(send, 413, "PAYLOAD_TOO_LARGE", self._message())
                    return {"type": "http.disconnect"}
            return message

        async def guarded_send(message):
            if not rejected:  # The app's own reply to the cut-off body is dropped
                await send(message)

        await self.app(scope, counted_receive, guarded_send)

    def _message(self) -> str:
        return f"Request body is larger than the {self.max_bytes // (1024 * 1024)} MB limit."

    @staticmethod
    async def _reject(send, status: int, code: str, message: str) -> None:
        body = json.dumps({"error_code": code, "message": message}).encode()
        await send({"type": "http.response.start", "status": status,
                    "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]})
        await send({"type": "http.response.body", "body": body})