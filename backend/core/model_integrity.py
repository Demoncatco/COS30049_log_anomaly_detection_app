# Verifies the model files against models/MANIFEST.sha256 before anything is unpickled.
# joblib files are pickles and can run code when loaded, so a swapped or tampered file must
# never reach joblib.load. Each file is read once, hashed, and loaded from those same bytes,
# so it can't be changed between the check and the load.

from __future__ import annotations

import hashlib
import importlib.util
import io
import re
import sys
from pathlib import Path
from types import ModuleType
from typing import Dict, Iterable

MANIFEST_NAME = "MANIFEST.sha256"
_LINE_RE = re.compile(r"^([0-9a-f]{64}) [ *]([A-Za-z0-9_.\-]+)$")  # sha256sum format, plain names only


class ModelIntegrityError(RuntimeError):
    """Raised when a model file is missing, unlisted or does not match its recorded hash."""


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def read_manifest(models_dir: Path) -> Dict[str, str]:
    path = models_dir / MANIFEST_NAME
    if not path.is_file():
        raise ModelIntegrityError(f"{MANIFEST_NAME} not found in {models_dir}. Run 'anomalous models sync'.")
    entries: Dict[str, str] = {}
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        match = _LINE_RE.match(line)
        if not match:
            raise ModelIntegrityError(f"{MANIFEST_NAME} line {n} is not '<sha256>  <file name>'.")
        entries[match.group(2)] = match.group(1)
    return entries


def write_manifest(models_dir: Path, names: Iterable[str]) -> Dict[str, str]:
    """Writes the manifest for the given files (used by 'anomalous models sync')."""
    entries = {name: sha256_bytes((models_dir / name).read_bytes()) for name in sorted(names)}
    lines = ["# SHA-256 of every model file the server loads. Regenerate with 'anomalous models sync'."]
    lines += [f"{digest}  {name}" for name, digest in entries.items()]
    (models_dir / MANIFEST_NAME).write_text("\n".join(lines) + "\n", encoding="utf-8")
    return entries


class VerifiedFiles:
    """Reads files listed in the manifest, refusing any whose bytes don't match."""

    def __init__(self, models_dir: Path, required: Iterable[str]):
        self.models_dir = Path(models_dir)
        self.manifest = read_manifest(self.models_dir)
        missing = [name for name in required if name not in self.manifest]
        if missing:
            raise ModelIntegrityError(f"Not listed in {MANIFEST_NAME}: {', '.join(missing)}")
        # One digest for the whole model set, used to invalidate cached analysis results
        self.version = sha256_bytes("\n".join(f"{k}:{v}" for k, v in sorted(self.manifest.items())).encode())[:16]

    def read(self, name: str) -> bytes:
        expected = self.manifest.get(name)
        if expected is None:
            raise ModelIntegrityError(f"{name} is not listed in {MANIFEST_NAME}; refusing to load it.")
        path = self.models_dir / name
        if not path.is_file():
            raise ModelIntegrityError(f"{name} is listed in {MANIFEST_NAME} but missing from {self.models_dir}.")
        data = path.read_bytes()
        actual = sha256_bytes(data)
        if actual != expected:
            raise ModelIntegrityError(
                f"{name} does not match {MANIFEST_NAME} (expected {expected[:12]}..., got {actual[:12]}...). "
                "Refusing to load a model file that may have been tampered with."
            )
        return data

    def load_joblib(self, name: str):
        import joblib  # Imported here so the CLI can verify files without scikit-learn installed
        return joblib.load(io.BytesIO(self.read(name)))

    def load_module(self, name: str) -> ModuleType:
        """
        Imports a verified .py file under its bare module name. The pickles refer to classes
        as 'normal_detectors.NGramNextEvent' and 'transforms.signed_log1p', so those names
        must resolve before joblib.load runs.
        """
        module_name = name.removesuffix(".py")
        source = self.read(name)
        spec = importlib.util.spec_from_loader(module_name, loader=None, origin=str(self.models_dir / name))
        module = importlib.util.module_from_spec(spec)
        module.__file__ = str(self.models_dir / name)
        sys.modules[module_name] = module
        exec(compile(source, module.__file__, "exec"), module.__dict__)
        return module