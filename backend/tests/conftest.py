# Shared pytest setup. Puts backend/ on the import path, and stands in for llama_cpp when
# the [llm] extra isn't installed, because api.vault imports core.llm through core.errors.
# Tests never run a real model; anything that needs one uses a fake embedder instead.

import sys
import types
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

try:
    import llama_cpp  # noqa: F401
except ImportError:
    stub = types.ModuleType("llama_cpp")
    stub.Llama = object
    stub.llama_backend_free = lambda: None
    sys.modules["llama_cpp"] = stub