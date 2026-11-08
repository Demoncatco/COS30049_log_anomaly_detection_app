# Regression test for the Windows "codec can't encode character '\U0001f9ed'" crash: log
# lines with emoji hit streams opened in cp1252 (the console, or llama-cpp's devnull files
# while a model loads) and raised instead of printing.

import io
import os
import sys
import types

import pytest

from core import console


def cp1252_stream() -> io.TextIOWrapper:
    return io.TextIOWrapper(io.BytesIO(), encoding="cp1252", errors="strict")


def test_cp1252_stream_reproduces_the_crash():
    with pytest.raises(UnicodeEncodeError):
        cp1252_stream().write("🧭 Indexed hdfs_demo_anomalies.log")


def test_console_streams_accept_emoji(monkeypatch):
    out, err = cp1252_stream(), cp1252_stream()
    monkeypatch.setattr(sys, "stdout", out)
    monkeypatch.setattr(sys, "stderr", err)
    console.make_console_utf8_safe()
    err.write("🧭 Indexed hdfs_demo_anomalies.log\n")
    err.flush()
    assert "🧭".encode("utf-8") in err.buffer.getvalue()


def test_llama_devnull_files_are_replaced(monkeypatch):
    utils = types.ModuleType("llama_cpp._utils")
    utils.outnull_file = open(os.devnull, "w", encoding="cp1252")
    utils.errnull_file = open(os.devnull, "w", encoding="cp1252")
    package = types.ModuleType("llama_cpp")
    package._utils = utils
    monkeypatch.setitem(sys.modules, "llama_cpp", package)
    monkeypatch.setitem(sys.modules, "llama_cpp._utils", utils)

    console.make_console_utf8_safe()
    for name in ("outnull_file", "errnull_file"):
        getattr(utils, name).write("🧭 written while a model loads\n")  # Raised before the fix