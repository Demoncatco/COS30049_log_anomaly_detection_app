# Keeps log output from crashing on Windows. Python there opens text streams in the
# system code page (usually cp1252), which has no emoji, so a log line such as
# "🧭 Indexed ..." raises UnicodeEncodeError ("character maps to <undefined>") whenever
# it reaches one of those streams. Setting PYTHONUTF8=1 before the interpreter starts
# fixes this everywhere; this module covers the case where the backend is started
# without it, for example by running uvicorn directly.

from __future__ import annotations

import io
import os
import sys
from typing import Any


def _make_safe(stream: Any) -> None:
    """Switches a text stream to UTF-8 and never lets an unencodable character raise."""
    reconfigure = getattr(stream, "reconfigure", None)
    if reconfigure is None:
        return 
    try:
        reconfigure(encoding="utf-8", errors="backslashreplace")
    except (ValueError, io.UnsupportedOperation):
        try:
            reconfigure(errors="backslashreplace")
        except (ValueError, io.UnsupportedOperation):
            pass


def make_console_utf8_safe() -> None:
    """
    Makes stdout, stderr and llama-cpp-python's silencing streams emoji-safe.

    llama-cpp-python swaps sys.stdout and sys.stderr for files opened on os.devnull
    while a model loads (when verbose=False). Those files are opened with the default
    encoding and strict errors, so on Windows any emoji written while a model is
    loading, such as an indexer log line from the event loop, raised instead of
    being discarded. The router model is reloaded on every chat turn, so this hit
    /list and the other chat commands while the indexer was busy.
    """
    for stream in (sys.stdout, sys.stderr):
        _make_safe(stream)

    try:
        from llama_cpp import _utils as llama_utils
    except Exception:
        return  
    for name in ("outnull_file", "errnull_file"):
        current = getattr(llama_utils, name, None)
        if current is None or str(getattr(current, "encoding", "")).lower().replace("-", "") == "utf8":
            continue
        try:
            setattr(llama_utils, name, open(os.devnull, "w", encoding="utf-8", errors="backslashreplace"))
        except OSError:
            continue