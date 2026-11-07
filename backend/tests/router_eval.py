# Checks how often the 1B router picks the right tool. Each prompt has an expected tool call
# (or sequence, for "search then explain"), and tools return canned results so only the
# router's choices are measured. Running the old two-tool menu and the new menu on the same
# prompts shows whether adding tools lowered the hit rate on what the old menu could do.
#
# Run from backend/ (needs the router GGUF):
#   python tests/router_eval.py --menu new
#   python tests/router_eval.py --menu old

from __future__ import annotations

import argparse
import csv
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import anyio

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
RESULTS_DIR = BACKEND / "tests" / "results"

SEARCH_BLOCK = "blk_-5652341098134357263"   # The block the canned search result points to

# The router prompt before the new tools were added, kept verbatim for the comparison
OLD_INSTRUCTION = (
    "ROLE: Offline agentic intent router for a localized secure network log repository vault.\n"
    "GOAL: Output a structural JSON tool-call snippet immediately to fulfill requests.\n\n"
    "CRITICAL INPUT-OUTPUT RESTRICTION:\n"
    "- NEVER output '<think>' tags, internal thoughts, or monologues.\n"
    "- NEVER invent, hallucinate, or mimic log file contents in your text.\n"
    "- You must immediately output a single JSON object matching the requested schema wrapper.\n\n"
    "CRITICAL RULES:\n"
    "1. INDEXING: If user requests a file catalog or asks what logs exist -> Call 'scan_vault_directory'.\n"
    "2. READING: If user asks to audit logs, stream contents, or parse text -> Call 'read_vault_file'.\n"
    "3. TERMINATION: If the log file data requested is already present in your memory pool -> Stop immediately and select 'none'.\n\n"
    "PARAMETER FORMATS:\n"
    "- Strip utility keywords and quotes from file targets.\n"
    "- Example valid payload: {\"tool\": \"read_vault_file\", \"relative_file_path\": \"nginx/access.log\"}"
)


@dataclass(frozen=True)
class Case:
    prompt: str
    expected: Tuple[str, ...]        # Tool sequence; () means the router should call nothing
    target: str = ""                 # File stem or block id the first call should name


CASES: List[Case] = [
    Case("What log files do I have?", ("scan_vault_directory",)),
    Case("List everything in the vault.", ("scan_vault_directory",)),
    Case("Which logs have been uploaded so far?", ("scan_vault_directory",)),
    Case("Show me the first lines of auth_log.log", ("read_vault_file",), "auth_log"),
    Case("Open network_log.log so I can see what it looks like", ("read_vault_file",), "network_log"),
    Case("Are there any anomalies in hdfs_sample.log?", ("analyse_file",), "hdfs_sample"),
    Case("Check network_log.log for suspicious activity", ("analyse_file",), "network_log"),
    Case("Is anything wrong in hdfs_sample.log?", ("analyse_file",), "hdfs_sample"),
    Case("List the flagged sessions in hdfs_sample.log", ("list_sessions",), "hdfs_sample"),
    Case("Show me which sessions were flagged in hdfs_sample.log", ("list_sessions",), "hdfs_sample"),
    Case("Why was blk_-6195713037686055134 flagged?", ("explain_session",), "blk_-6195713037686055134"),
    Case("Explain session blk_7979173495996264670", ("explain_session",), "blk_7979173495996264670"),
    Case("What happened to block blk_2631203309690589892?", ("explain_session",), "blk_2631203309690589892"),
    Case("Where do blocks fail to be deleted?", ("search_logs",)),
    Case("Find lines about replication timeouts", ("search_logs",)),
    Case("Search the logs for writeBlock exceptions", ("search_logs",)),
    Case("Find where a block write failed and tell me why it was flagged", ("search_logs", "explain_session")),
    Case("Search for failed deletions and explain the session involved", ("search_logs", "explain_session")),
    Case("Hi, what can you do?", ()),
    Case("Thanks, that's all.", ()),
    Case("What does HDFS stand for?", ()),
]
OLD_MENU_TOOLS = {"scan_vault_directory", "read_vault_file"}


class RecordingActions:
    """Stands in for UnifiedActionManager: records each call and returns a canned result."""

    def __init__(self):
        self.calls: List[Dict[str, Any]] = []

    async def execute(self, tool_call: Dict[str, Any]) -> str:
        from services.actions import compact_json
        self.calls.append(dict(tool_call))
        tool = tool_call.get("tool")
        canned = {
            "scan_vault_directory": {"success": True, "files": ["hdfs_sample.log", "auth_log.log", "network_log.log"]},
            "read_vault_file": {"success": True, "log_format": "hdfs", "excerpt": "081109 203518 143 INFO ..."},
            "analyse_file": {"success": True, "sessions": 200, "flagged": 11,
                             "top_flagged": [{"block_id": "blk_-6195713037686055134", "score": 1.0}]},
            "list_sessions": {"success": True, "sessions": [{"block_id": "blk_-6195713037686055134", "score": 1.0}]},
            "explain_session": {"success": True, "explanation": "Block looks unusual."},
            "search_logs": {"success": True, "results": [{"file": "hdfs_sample.log", "lines": "741-760",
                            "block_ids": [SEARCH_BLOCK], "flagged_blocks": [SEARCH_BLOCK],
                            "text": "Unexpected error trying to delete block blk_<*>"}]},
        }.get(tool, {"success": False, "error": "Unknown tool"})
        return compact_json(canned)


def score_case(case: Case, calls: List[Dict[str, Any]]) -> Dict[str, Any]:
    tools = tuple(c.get("tool") for c in calls)
    if not case.expected:
        first_ok = seq_ok = not tools
    else:
        first_ok = bool(tools) and tools[0] == case.expected[0]
        if first_ok and case.target:
            first = calls[0]
            named = str(first.get("block_id") or first.get("relative_file_path") or "")
            first_ok = case.target in named
        seq_ok = first_ok and tools[:len(case.expected)] == case.expected
        if seq_ok and len(case.expected) > 1 and case.expected[1] == "explain_session":
            seq_ok = calls[1].get("block_id") == SEARCH_BLOCK  # Used the block the search returned
    return {"first_call_hit": first_ok, "sequence_hit": seq_ok, "calls": " -> ".join(
        f"{c.get('tool')}({c.get('relative_file_path') or c.get('block_id') or c.get('query') or ''})" for c in calls) or "none"}


async def run(menu: str, model_path: Optional[str], ctx: Any = None) -> List[Dict[str, Any]]:
    """ctx can be a stand-in with run_router_completion(), which the tests use."""
    from services.reasoning import OrchestrationState, ReasoningEngine

    owns_ctx = ctx is None
    if owns_ctx:
        from core.llm import LLMConfig, LocalModelContext
        ctx = LocalModelContext(LLMConfig(**({"router_model_path": model_path} if model_path else {})))
    rows = []
    try:
        for case in CASES:
            actions = RecordingActions()
            engine = ReasoningEngine(ctx, actions=actions)
            if menu == "old":
                engine._build_router_instruction = lambda: OLD_INSTRUCTION
            state = OrchestrationState(case.prompt, [])
            started = time.perf_counter()
            await engine._execute_routing_stage_async(state)
            result = score_case(case, actions.calls)
            rows.append({
                "menu": menu, "prompt": case.prompt, "expected": " -> ".join(case.expected) or "none",
                "old_menu_case": set(case.expected) <= OLD_MENU_TOOLS, **result,
                "seconds": round(time.perf_counter() - started, 2),
            })
            mark = "✓" if result["sequence_hit"] else "✗"
            print(f"  {mark} {case.prompt[:55]:<55} {result['calls']}")
    finally:
        if owns_ctx:
            ctx.close()
    return rows


def rate(rows, key, only_old=False) -> str:
    chosen = [r for r in rows if r["old_menu_case"] or not only_old]
    return f"{sum(r[key] for r in chosen)}/{len(chosen)} ({sum(r[key] for r in chosen) / max(len(chosen), 1):.0%})"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--menu", choices=("new", "old"), default="new")
    parser.add_argument("--model-path", default=None, help="Router GGUF (defaults to LLMConfig).")
    args = parser.parse_args()
    print(f"Router evaluation, {args.menu} menu, {len(CASES)} prompts")
    rows = anyio.run(run, args.menu, args.model_path)

    print(f"\nPrompts the old menu can serve (scan, read, none): first call {rate(rows, 'first_call_hit', True)}, "
          f"sequence {rate(rows, 'sequence_hit', True)}")
    print(f"All prompts: first call {rate(rows, 'first_call_hit')}, sequence {rate(rows, 'sequence_hit')}")

    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    out = RESULTS_DIR / f"router_eval_{args.menu}.csv"
    with open(out, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    print(f"Saved {out.relative_to(BACKEND).as_posix()}")


if __name__ == "__main__":
    main()