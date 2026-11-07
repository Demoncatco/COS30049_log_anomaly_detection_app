# api/events.py
import os
import anyio
import anyio.abc
import anyio.lowlevel
import json
import logging
from typing import Any
from fastapi import APIRouter, FastAPI
from fastapi.responses import StreamingResponse
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

from anyio.streams.memory import MemoryObjectSendStream, MemoryObjectReceiveStream
from api.vault import VAULT_PATH

logger = logging.getLogger("SystemWideSyncEngine")
router = APIRouter(prefix="/api/events", tags=["events"])

# Explicit type definitions to resolve typing.Any correctly
_subscribers: list[MemoryObjectSendStream[dict[str, Any]]] = []


class VaultChangeHandler(FileSystemEventHandler):
    """Intercepts log directories safely, normalizing parameters to clean strings."""
    def __init__(self, send_stream: MemoryObjectSendStream[dict[str, Any]], token: Any = None):
        self.send_stream = send_stream
        # Watchdog calls this handler from its own OS thread, which anyio doesn't know about.
        # Without the event loop token, from_thread.run raises and every event was silently lost.
        self.token = token

    def on_any_event(self, event) -> None:
        src_path_str = str(event.src_path)
        # Ignore metadata updates (.yaml sidecars) to break feedback loops
        if event.is_directory or src_path_str.endswith(".yaml"):
            return
        # Ignore read-only access (watchdog 5+ reports opens and closes). Otherwise the indexer
        # reading a file would trigger another indexing job for it, in an endless loop.
        if event.event_type in ("opened", "closed_no_write"):
            return
        
        action = "modified"
        if event.event_type == "created":
            action = "created"
        elif event.event_type == "deleted":
            action = "deleted"
            
        try:
            raw_src_path = os.path.abspath(src_path_str)
            raw_vault_path = os.path.abspath(VAULT_PATH)
            relative_file_path = str(os.path.relpath(raw_src_path, raw_vault_path)).replace("\\", "/")
            file_name = relative_file_path.split("/")[-1]
        except Exception:
            relative_file_path = src_path_str.replace("\\", "/")
            file_name = relative_file_path.split("/")[-1]

        payload = {
            "event": "vault-updated",
            "action": action,
            "relative_file_path": relative_file_path,
            "fileName": file_name
        }
        
        try:
            anyio.from_thread.run(self.send_stream.send, payload, token=self.token)
        except Exception:
            pass

        # A rename arrives as one "moved" event; report the new name as created so it gets indexed
        dest_path = getattr(event, "dest_path", None)
        if event.event_type == "moved" and dest_path:
            try:
                dest_rel = str(os.path.relpath(os.path.abspath(str(dest_path)), os.path.abspath(VAULT_PATH))).replace("\\", "/")
                anyio.from_thread.run(self.send_stream.send, {
                    "event": "vault-updated",
                    "action": "created",
                    "relative_file_path": dest_rel,
                    "fileName": dest_rel.split("/")[-1],
                }, token=self.token)
            except Exception:
                pass


async def broadcast_coordinator(receive_stream: MemoryObjectReceiveStream[dict[str, Any]], indexer: Any = None) -> None:
    """Receives file system changes and multiplexes them to active client channels."""
    # Using async with handles closing the receive stream context safely
    async with receive_stream:
        async for event_data in receive_stream:
            # Queue (or remove) the file in the vector index; this only schedules work, so it returns quickly
            if indexer is not None:
                await indexer.handle_vault_event(event_data)

            disconnected = []
            for send_stream in _subscribers:
                try:
                    await send_stream.send(event_data)
                except (anyio.BrokenResourceError, anyio.ClosedResourceError):
                    disconnected.append(send_stream)
            
            for dead_stream in disconnected:
                if dead_stream in _subscribers:
                    _subscribers.remove(dead_stream)
    logger.info("✔️ Asynchronous broadcast coordinator task closed down safely.")


async def event_generator(client_receive_stream: MemoryObjectReceiveStream[dict[str, Any]]):
    """Yields structured data text blocks formatting updates into native SSE channels."""
    async with client_receive_stream:
        try:
            async for event_data in client_receive_stream:
                yield f"data: {json.dumps(event_data)}\n\n"
        except anyio.get_cancelled_exc_class():
            logger.info("SSE Stream connection dropped cleanly.")


@router.get("/subscribe")
async def subscribe_to_vault_stream():
    """Hot subscription gateway providing server-sent logs updates to frontend clients."""
    send_stream, receive_stream = anyio.create_memory_object_stream(max_buffer_size=100)
    _subscribers.append(send_stream)
    return StreamingResponse(event_generator(receive_stream), media_type="text/event-stream")


async def start_vault_watcher(app: FastAPI, task_group: anyio.abc.TaskGroup) -> None:
    """Spins up background directory tracking watchers using structured task loops."""
    if not VAULT_PATH.exists():
        VAULT_PATH.mkdir(parents=True, exist_ok=True)

    master_send, master_receive = anyio.create_memory_object_stream(max_buffer_size=500)
    
    # Store references to the master stream on the application state tracking metadata
    app.state.master_send = master_send

    # The indexer (if the embedding model loaded) receives the same events as the dashboard
    task_group.start_soon(broadcast_coordinator, master_receive, getattr(app.state, "indexer", None))

    event_handler = VaultChangeHandler(master_send, anyio.lowlevel.current_token())
    
    app.state.observer = Observer()
    app.state.observer.daemon = True # Keeps thread footprints lightweight
    app.state.observer.schedule(event_handler, path=str(VAULT_PATH), recursive=True)
    app.state.observer.start()


async def stop_vault_watcher(app: FastAPI) -> None:
    """Gracefully handles multi-threaded teardown sequences to prevent shutdown hangs."""
    # 1. Break the open AnyIO stream loop first to unblock the lifespan TaskGroup container
    if hasattr(app.state, "master_send") and app.state.master_send is not None:
        try:
            app.state.master_send.close()
            logger.info("📡 Master broadcast memory pipe stream unlinked.")
        except Exception:
            pass
        app.state.master_send = None

    # 2. Stop the tracking Watchdog file listener OS threads safely
    if hasattr(app.state, "observer") and app.state.observer is not None:
        logger.info("🔒 Stopping real-time background file monitoring engine...")
        app.state.observer.stop()
        
        def _join_thread():
            app.state.observer.join(timeout=1.0)
            
        await anyio.to_thread.run_sync(_join_thread)
        logger.info("✔️ System-Wide File Observer thread released cleanly.")
        app.state.observer = None

    # 3. Clear out all active dashboard subscribers send allocations
    for send_stream in list(_subscribers):
        try:
            send_stream.close()
        except Exception:
            pass
    _subscribers.clear()