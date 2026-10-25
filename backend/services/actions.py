# services/actions.py
import os
import json
import logging
from typing import Dict, Any

logger = logging.getLogger("CodingAssistantActions")

# Import the centralized log persistence engine
from api.vault import VaultLogManager, VAULT_PATH

class UnifiedActionManager:
    """Handles parsing and executing flattened, generalized secure log repository actions."""

    async def execute(self, tool_call: Dict[str, Any]) -> str:
        """
        Dispatches incoming structured model tool calls down to underlying secure file methods.
        Returns a stringified JSON payload suitable for model context consumption.
        """
        # Force strict dict validation step to narrow down potential type anomalies
        target_call: Dict[str, Any] = dict(tool_call) if isinstance(tool_call, dict) else {}
        tool_name = target_call.get("tool")
        
        try:
            if tool_name == "scan_vault_directory":
                # COMPACT REPRESENTATION ONLY (delivers a short list of path-only mappings)
                # This protects a 1B router context window from drowning log metadata lines
                vault_path_str = str(VAULT_PATH)
                all_files = []
                
                for root, _, files in os.walk(vault_path_str):
                    for file in files:
                        # Include standard log repositories and compressed stream packages
                        if file.endswith((".log", ".gz", ".zip")):
                            full_p = os.path.join(root, file)
                            rel_p = os.path.relpath(full_p, vault_path_str)
                            all_files.append(rel_p.replace("\\", "/"))
                
                logger.info("📁 Streaming lean repository file catalog map back to routing engine.")
                return json.dumps({"success": True, "files": all_files})

            elif tool_name == "read_vault_file":
                raw_path = tool_call.get("relative_file_path", "")
                
                # Validate via the central file manager utility
                result = VaultLogManager.read_file(raw_path)
                return json.dumps(result, ensure_ascii=False)

            elif tool_name == "write_vault_file":
                raw_path = tool_call.get("relative_file_path", "")
                body_content = tool_call.get("body_content", "")
                
                # Persist direct raw incoming logs and synthetic events
                result = VaultLogManager.write_file(
                    raw_path=raw_path,
                    file_type="log",
                    attributes={},
                    body_content=body_content
                )
                return json.dumps(result, ensure_ascii=False)

            elif tool_name == "patch_vault_metadata":
                # Intercepts routing agent's meta-mutation tool call and unpacks arguments into the sidecar
                raw_path = tool_call.get("relative_file_path", "")
                target_key = tool_call.get("target_flag_key", "is_anomaly_suspect")
                set_state = bool(tool_call.get("set_state", True))
                
                # Triggers an isolated sidecar state change without touch-corrupting raw log data
                result = VaultLogManager.write_file(
                    raw_path=raw_path,
                    file_type="metadata_patch",
                    attributes={
                        "patch_action": "toggle_security_flag",
                        "target_flag_key": target_key,
                        "set_state": set_state
                    },
                    body_content=""  # Blank string tells the file manager to keep master log files untouched
                )
                return json.dumps(result, ensure_ascii=False)

            return json.dumps({"success": False, "error": f"Unknown tool footprint: '{tool_name}'"})
        except Exception as e:
            logger.error(f"Failed to execute workspace transaction tool '{tool_name}': {e}")
            return json.dumps({"success": False, "error": str(e)})
