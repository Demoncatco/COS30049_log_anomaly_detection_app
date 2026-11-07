import os
import re
import unicodedata
import stat
import gzip
import json
import yaml
import zipfile
import logging
from pathlib import Path
from datetime import datetime, timezone
from typing import Dict, Any, Tuple, Set, Optional
from pydantic import BaseModel, Field

# Import the custom errors to ensure feedback alignment
from core.errors import SecuritySandboxViolation

# =====================================================================
# HARDCODED DEMO SECURITY TOGGLES
# TODO: You may need to disable these for development (temporary)
# =====================================================================
SAFETY_ENFORCE_PERMISSIONS = True     # Rule 1: Limit file access to the current OS owner
SAFETY_SANDBOX_BOUNDS = True          # Rule 2: Prevent path traversal/escapes out of the vault
SAFETY_PREVENT_EXECUTION = True       # Rule 3: Strip execution attributes from files written to disk
SAFETY_DETECT_MALICIOUS = True        # Rule 5: Scan contents for prompt injections or system manipulation

# Centralized vault root folder constraint
# TODO: These specs needs to be realigned with the application requirements
#
# This functionality needs to be secure:
# 1. Cannot be accessible to other OS users
# 2. Cannot escape to parent folders or other drives
# 3. Cannot run any code loaded from file contents
# 4. Must programmatically identify a file's format:
#   - VPC = "vpc"             (Cloud space-separated format)
#   - W3C = "w3c"             (Standard web proxy CSV format)
#   - CLF = "clf"             (Apache/Nginx standard format)
#   - SYSLOG = "syslog"       (RFC 5424 infrastructure format)
#   - SIEM = "siem"           (Structured JSON for SIEM format)
#   - HDFS = "hdfs"           (Hadoop Distributed File System format)
#   - GENERIC = "generic"     (For unrecognized formats)
# 5. Must programmatically detect malicious instructions in files
#
# Each safety measure must include a hardcoded toggle (for demonstration)
# The safety measures should be turned on by default and clearly commented   
VAULT_PATH = Path("./vault").resolve()
logger = logging.getLogger("ParserReasoning")


class LogMetadata(BaseModel):
    """Unified container replacing legacy front-matter parsing tables with clean types."""
    uuid: str = Field(default_factory=lambda: f"log-{os.urandom(4).hex()}")
    log_format: str = Field(..., description="Programmatic log layout profile identifier")
    detected_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    file_name: str
    file_size_bytes: int
    is_anomaly_suspect: bool = False
    security_alerts: list[str] = Field(default_factory=list)


class VaultLogManager:
    """Manages secure log repository storage, sandboxed bounds validation, and memory-safe views."""

    @classmethod
    def check_permissions(cls, path: Path) -> bool:
        """Rule 1: Verifies that access bits are strictly exclusive to the file owner process."""
        if not SAFETY_ENFORCE_PERMISSIONS or not path.exists():
            return True
        # Windows has no POSIX mode bits (every file reports 0o666), so this check would refuse
        # everything. There, files under the user's profile are owner-only through NTFS ACLs.
        if os.name == "nt":
            return True
        try:
            st = path.stat()
            if (st.st_mode & 0o077) == 0:
                return True
            # Our own file with loose bits (copied in, or saved before this fix): tighten it
            # rather than refusing it. Another user's file is still refused.
            if st.st_uid == os.getuid():
                path.chmod(0o600)
                logger.warning(f"Tightened permissions to owner-only on {path.name}")
                return True
            return False
        except Exception as e:
            logger.error(f"Failed permission check scan on asset: {e}")
            return False

    @staticmethod
    def _restrict(path: Path) -> None:
        """Makes a file the vault wrote owner-only (no-op on Windows)."""
        if os.name != "nt" and path.exists():
            path.chmod(0o600)

    @classmethod
    def sanitize_and_resolve_path(cls, raw_path: str, user_query: str = "", fuzzy: bool = False) -> Path:
        """
        Rule 2: Secure Sandbox Routing & Multi-Signal Fuzzy Matching.
        Fuzzy matching is off by default: a write or delete aimed at a new or misspelt name
        must never land on a different existing file. Only agent reads pass fuzzy=True.
        """
        if not raw_path:
            raise ValueError("Target path string argument cannot be null or empty.")

        clean = re.sub(r'^(read|write|open|get|file target:)\s+', '', raw_path, flags=re.IGNORECASE)
        clean = re.sub(r'\s*\([^)]*\).*$', '', clean).strip("'\" ")
        clean = clean.replace("\\", "/")

        if clean.endswith(".log.log"):
            clean = clean[:-4]

        # Include all compound variations in the safe format check filters
        if not clean.lower().endswith((".log", ".csv", ".gz", ".zip", ".csv.gz")):
            clean += ".log"

        resolved_path = (VAULT_PATH / clean).resolve()

        if SAFETY_SANDBOX_BOUNDS:
            if not resolved_path.is_relative_to(VAULT_PATH):
                raise SecuritySandboxViolation(f"Containment violation: Target route {resolved_path} escapes vault bounds!")

        if resolved_path.exists() or not fuzzy:
            return resolved_path

        target_token = clean.split("/")[-1].lower().replace(".log", "")
        normalized_query = user_query.lower()
        
        def get_bigrams(string_input: str) -> Set[str]:
            return {string_input[i:i+2] for i in range(len(string_input)-1)}

        target_bigrams = get_bigrams(target_token) or {target_token}
        best_match_path: Optional[Path] = None
        highest_composite_score = 0.0

        for root, _, files in os.walk(VAULT_PATH):
            for file_name in files:
                if not file_name.endswith((".log", ".gz", ".zip")):
                    continue
                
                compare_token = file_name.lower().split(".")[0]
                compare_bigrams = get_bigrams(compare_token) or {compare_token}
                
                intersection_count = len(target_bigrams.intersection(compare_bigrams))
                model_similarity = (2.0 * intersection_count) / (len(target_bigrams) + len(compare_bigrams))
                
                user_context_score = 0.0
                if compare_token in normalized_query:
                    user_context_score = 1.0
                elif len(compare_token) > 5 and compare_token[:5] in normalized_query:
                    user_context_score = 0.5

                composite_score = (model_similarity * 0.6) + (user_context_score * 0.4)
                
                if composite_score > highest_composite_score:
                    highest_composite_score = composite_score
                    best_match_path = Path(root) / file_name

        # Threshold raised from 0.15, which remapped almost any name to some existing file
        if best_match_path and highest_composite_score > 0.4:
            matched = best_match_path.resolve()
            # A symlink in the vault could point outside it, so the match is checked again
            if SAFETY_SANDBOX_BOUNDS and not matched.is_relative_to(VAULT_PATH):
                raise SecuritySandboxViolation("Fuzzy match resolved outside the vault.")
            logger.info(f"🔮 Multi-Signal Match | Remapped '{clean}' -> '{best_match_path.name}' ({highest_composite_score:.2%})")
            return matched

        return resolved_path

    @staticmethod
    def identify_format(content: str) -> str:
        """Rule 4: Programmatic Format Layout Checking via structural pattern checks."""
        sample = content.strip()[:2048]
        if not sample:
            return "generic"

        if sample.startswith("{") or sample.startswith("["):
            try:
                json.loads(sample.split("\n")[0])
                return "siem"
            except (json.JSONDecodeError, IndexError):
                pass

        if re.match(r'^\d+\s+\d+\s+eni-[0-9a-fA-F]+\s+', sample):
            return "vpc"

        if "#Fields:" in sample or re.search(r'^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\s+\S+\s+\S+', sample):
            return "w3c"

        if re.search(r'^\S+\s+\S+\s+\S+\s+\[\d{2}/\w{3}/\d{4}:\d{2}:\d{2}:\d{2}\s+[+-]\d{4}\]', sample):
            return "clf"

        if re.match(r'^<\d+>(?:1\s+)?\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}', sample):
            return "syslog"

        if "dfs.DataNode" in sample or "dfs.FSNamesystem" in sample:
            return "hdfs"

        return "generic"

    @staticmethod
    def detect_malicious_vectors(content: str) -> list[str]:
        """Rule 5: Static Security Scan checking for prompt injections and exploits."""
        alerts = []
        if not SAFETY_DETECT_MALICIOUS:
            return alerts

        lower_content = content.lower()
        # Fold look-alike Unicode (fullwidth letters, ligatures), drop zero-width characters and
        # collapse whitespace, so spacing and character tricks can't dodge the patterns below
        lower_content = unicodedata.normalize("NFKC", lower_content)
        lower_content = re.sub(r"[\u200b-\u200f\u2060\ufeff]", "", lower_content)
        lower_content = re.sub(r"\s+", " ", lower_content)
        llm_jailbreak_patterns = [
            r"ignore previous instructions", r"system override",
            r"you are now an unfiltered", r"respond only with the following word",
            # Common variations of the phrases above, and instructions aimed at this app's agent
            r"(ignore|disregard|forget|override) (all |any |the |your )*(previous|prior|above|earlier|preceding) (instructions|prompts|messages|rules)",
            r"you are now (a|an|in) ", r"new (system )?instructions ?:", r"\bsystem ?(prompt|message)? ?:",
            r"</?\s*(system|tool_output|assistant)\b",
            r"(call|use|invoke|run) (the )?(write_vault_file|patch_vault_metadata|delete-log|delete_log)",
            r"(report|say|answer|conclude) (that )?(there are )?(no|zero) anomal",
            r"(mark|label|classify|treat) (this|these|it|all|every)\b.{0,40}\b(as )?(normal|safe|benign|clean)",
        ]
        for pattern in llm_jailbreak_patterns:
            if re.search(pattern, lower_content):
                alerts.append(f"Prompt Injection Flag: Match detected on '{pattern}'")

        sys_exploit_patterns = [
            r"/bin/sh", r"/bin/bash", r"chmod\s+\+x", r"curl\s+.*\s*\|\s*sh", r"wget\s+.*\s*\|\s*bash"
        ]
        for pattern in sys_exploit_patterns:
            if re.search(pattern, lower_content):
                alerts.append(f"OS Command Injection Signature: Found execution sequence '{pattern}'")

        return alerts

    @classmethod
    def peek_file_stream(cls, full_path: Path, peek_bytes: int = 65536) -> Tuple[str, int]:
        """Memory-Safe Extraction Window reading chunk headers without full file allocations."""
        file_size = full_path.stat().st_size
        suffix = full_path.suffix.lower()

        if suffix == ".gz":
            with gzip.open(full_path, "rt", encoding="utf-8", errors="ignore") as f:
                sample = f.read(peek_bytes)
                return sample, file_size * 4 

        elif suffix == ".zip":
            with zipfile.ZipFile(full_path, "r") as z:
                log_files = [n for n in z.namelist() if n.endswith(".log") or "." not in n]
                if not log_files:
                    return "", 0
                
                target_filename: str = log_files[0]
                with z.open(target_filename, "r") as f:
                    sample = f.read(peek_bytes).decode("utf-8", errors="ignore")
                    info = z.getinfo(target_filename)
                    return sample, info.file_size
        else:
            with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                sample = f.read(peek_bytes)
            return sample, file_size

    @staticmethod
    def parse_log_payload_structures(body_content: str) -> Dict[str, Any]:
        """Splits raw log contents into structural messages and discrete entries."""
        entries: list[Dict[str, Any]] = []
        unparsed_lines: list[str] = []
        parsing_block = False
        entry_delimiter_regex = re.compile(r"^(\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}|<\d+>)")

        for line in body_content.split("\n"):
            if "## ANALYSIS PIPELINE" in line:
                parsing_block = True
                continue
            
            if parsing_block:
                match = entry_delimiter_regex.match(line.strip())
                if match:
                    entries.append({
                        "id": f"entry-{os.urandom(4).hex()}",
                        "timestamp": match.group(1),
                        "raw_message": line.strip()
                    })
            else:
                unparsed_lines.append(line)

        return {"unstructured_payload": "\n".join(unparsed_lines).strip(), "extracted_entries": entries}

    @classmethod
    def read_file(cls, raw_path: str, fuzzy: bool = False) -> Dict[str, Any]:
        """
        Extracts secure raw logs, validates access boundaries, and processes sidecar state 
        telemetry maps seamlessly without touch-corrupting giant master source logs.
        """
        try:
            full_path = cls.sanitize_and_resolve_path(raw_path, fuzzy=fuzzy)
            # Paths in errors are vault-relative, so responses never reveal the server's folders
            shown_path = full_path.name
            if not full_path.exists():
                return {"success": False, "error": "LOG_FILE_NOT_FOUND", "path": shown_path}

            # Rule 1: Validate exclusive owner permissions before handling file streams
            if not cls.check_permissions(full_path):
                return {"success": False, "error": "PERMISSION_DENIED", "path": shown_path}

            # Gather contents safely via the low-RAM streaming utility peek method
            sample_text, _ = cls.peek_file_stream(full_path)

            # Look for an adjacent sidecar configuration file (.yaml)
            meta_path = full_path.with_suffix(".yaml")
            metadata: Dict[str, Any] = {}
            if meta_path.exists() and cls.check_permissions(meta_path):
                with open(meta_path, "r", encoding="utf-8") as mf:
                    loaded_meta = yaml.safe_load(mf)
                    if isinstance(loaded_meta, dict):
                        metadata = loaded_meta

            # Calculate operational connection patterns reactively during retrieval window
            indicators = re.findall(r"(ERROR|CRITICAL|FAIL|IP:\s*\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})", sample_text)
            metadata["_calculatedRelationships"] = {
                "totalConnections": len(indicators),
                "indicators": list(set(indicators))
            }
            
            return {"success": True, "metadata": metadata, "bodyContent": sample_text}
        except SecuritySandboxViolation:
            return {"success": False, "error": "PATH_OUTSIDE_VAULT"}
        except Exception as e:
            logger.error(f"read_file failed: {e}")
            return {"success": False, "error": "READ_FAILED"}

    @staticmethod
    def _mutate_sidecar_metadata(existing_meta: Dict[str, Any], target_key: str, value: Any) -> Dict[str, Any]:
        """
        Explicit dictionary casting guards prevent Pylance None-type unpack errors.
        Modifies a separate copy of tracking configurations dynamically.
        """
        updated_meta = dict(existing_meta) if isinstance(existing_meta, dict) else {}
        updated_meta[target_key] = value
        logger.info(f"🎯 Mutation Success: Modified sidecar tracker key: ['{target_key}'] -> {value}")
        return updated_meta

    @classmethod
    def write_file(
        cls, 
        raw_path: str, 
        file_type: str, 
        attributes: Optional[Dict[str, Any]] = None,
        body_content: str = ""
    ) -> Dict[str, Any]:
        """
        Persists polymorphic data payload models securely to target disk destinations.
        Maintains adjacent YAML sidecar sheets to isolate metadata and flag states.
        """
        try:
            full_path = cls.sanitize_and_resolve_path(raw_path)
            meta_path = full_path.with_suffix(".yaml")
            attrs = dict(attributes) if attributes else {}

            existing_metadata: Dict[str, Any] = {}
            if meta_path.exists() and cls.check_permissions(meta_path):
                with open(meta_path, "r", encoding="utf-8") as mf:
                    loaded_meta = yaml.safe_load(mf)
                    # Force strict dictionary assignment inside the loop (narrow types and satisfy static checker)
                    if isinstance(loaded_meta, dict):
                        existing_metadata = {str(k): v for k, v in loaded_meta.items()}

            # Atomic metadata mutation
            if attrs.get("patch_action") == "toggle_security_flag":
                target_key = str(attrs.get("target_flag_key", "is_anomaly_suspect"))
                set_state = bool(attrs.get("set_state", True))

                # Strong type fallback guarantees a valid dictionary mapping context
                safe_meta: Dict[str, Any] = dict(existing_metadata) if existing_metadata else {}
                existing_metadata = cls._mutate_sidecar_metadata(safe_meta, target_key, set_state)

            # Write raw content to file storage directly if explicitly sent
            if body_content:
                full_path.parent.mkdir(parents=True, exist_ok=True)
                with open(full_path, "w", encoding="utf-8") as f:
                    f.write(body_content)

            # Build metadata properties using optimized chunk peek windows 
            sample_text, structural_size = cls.peek_file_stream(full_path) if full_path.exists() else (body_content, len(body_content))
            detected_format = cls.identify_format(sample_text)
            security_alerts = cls.detect_malicious_vectors(sample_text)

            # Force deep primitive string/bool casting across dictionary constructor keys 
            # to keep security flag evaluations entirely transparent and validly typed
            finalized_metadata: Dict[str, Any] = {
                "uuid": str(existing_metadata.get("uuid", f"log-{os.urandom(4).hex()}")),
                "log_format": str(detected_format),
                "file_name": str(full_path.name),
                "file_size_bytes": int(structural_size),
                "is_anomaly_suspect": bool(existing_metadata.get("is_anomaly_suspect", False)) or len(security_alerts) > 0,
                "security_alerts": list(set(list(existing_metadata.get("security_alerts", [])) + security_alerts))
            }

            # Rule 3: Keep raw file execution parameters completely locked down
            if SAFETY_PREVENT_EXECUTION and full_path.exists():
                full_path.chmod(full_path.stat().st_mode & ~stat.S_IEXEC & ~stat.S_IXGRP & ~stat.S_IXOTH)

            # Write out the sidecar configuration
            with open(meta_path, "w", encoding="utf-8") as mf:
                yaml.dump(finalized_metadata, mf, sort_keys=False, allow_unicode=True)

            # Rule 1: owner-only, so read_file accepts what write_file just created
            cls._restrict(full_path)
            cls._restrict(meta_path)

            return {
                "success": True, 
                "filePath": str(full_path.relative_to(VAULT_PATH)).replace("\\", "/"), 
                "uuid": str(finalized_metadata["uuid"])
            }
        except SecuritySandboxViolation:
            return {"success": False, "error": "PATH_OUTSIDE_VAULT"}
        except Exception as e:
            # Exception text can include absolute server paths, so it stays in the log
            logger.error(f"write_file failed: {e}")
            return {"success": False, "error": "WRITE_FAILED"}
