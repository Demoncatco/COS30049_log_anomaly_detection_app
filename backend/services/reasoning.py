# services/reasoning.py
import anyio
import json
import logging
import re
from typing import AsyncGenerator, Dict, List, Tuple, Any, Sequence

logger = logging.getLogger("ParserModelReasoning")

from core.llm import LocalModelContext
from services.actions import UnifiedActionManager

class ReasoningEngine:
    """Coordinates the dual-model log-parsing execution loop using precise per-tool grammar constraints."""

    def __init__(self, model_context: LocalModelContext):
        self.ctx = model_context
        self.actions = UnifiedActionManager()

        # Character class pattern targeting system logs (.log extensions)
        path_pattern = "^[a-zA-Z0-9_/-]+[.]log$"

        # Pydantic-v2 structured format matching the log security targets
        self.router_json_schema = {
            "type": "object",
            "anyOf": [
                {
                    "properties": {
                        "tool": {"type": "string", "enum": ["scan_vault_directory"]}
                    },
                    "required": ["tool"]
                },
                {
                    "properties": {
                        "tool": {"type": "string", "enum": ["read_vault_file"]},
                        "relative_file_path": {"type": "string", "pattern": path_pattern}
                    },
                    "required": ["tool", "relative_file_path"]
                },
                {
                    "properties": {
                        "tool": {"type": "string", "enum": ["write_vault_file"]},
                        "relative_file_path": {"type": "string", "pattern": path_pattern},
                        "body_content": {"type": "string"}
                    },
                    "required": ["tool", "relative_file_path", "body_content"]
                },
                {
                    "properties": {
                        "tool": {"type": "string", "enum": ["patch_vault_metadata"]},
                        "relative_file_path": {"type": "string", "pattern": path_pattern},
                        "target_flag_key": {"type": "string", "enum": ["is_anomaly_suspect", "processed"]},
                        "set_state": {"type": "boolean"}
                    },
                    "required": ["tool", "relative_file_path", "target_flag_key", "set_state"]
                },
                {
                    "properties": {
                        "tool": {"type": "string", "enum": ["none"]}
                    },
                    "required": ["tool"]
                }
            ]
        }

    def _build_router_instruction(self) -> str:
        """
        High-density instruction protocol optimized for 1B local routing agents.
        Enforces security-first negative constraints preventing accidental file modification.
        """
        return (
            "ROLE: Offline agentic intent router for a localized secure network log repository vault.\n"
            "GOAL: Inspect, parse or flag raw target server logs safely using tool actions.\n\n"
            
            "CRITICAL RULES (OPERATIONAL MATRIX):\n"
            "1. INDEXING: If user requests a file catalog, manifest overview, or asks what logs exist -> Call 'scan_vault_directory'.\n"
            "2. READING: If user asks to audit logs, stream contents, analyze structures, or parse text -> Call 'read_vault_file'.\n"
            "3. WRITING: If and ONLY IF user explicitly requests log injection, manual recording, or file generation -> Call 'write_vault_file'.\n"
            "4. METADATA: If and ONLY IF user explicitly commands flagging anomalies, mutating states, or updating indicators -> Call 'patch_vault_metadata'.\n"
            "5. TERMINATION: If the information requested is already present in the history pools -> Stop immediately and select 'none'.\n\n"
            
            "CRITICAL SAFETY NEGATIVE CONSTRAINTS:\n"
            "- NEVER call 'write_vault_file' or 'patch_vault_metadata' if the user is simply auditing, reading, or analyzing text logs.\n"
            "- NEVER modify or append files on disk unless explicitly instructed by the user's latest query parameter.\n"
            "- If your previous turn read a log file into context and you have data required to answer -> Set 'tool' to 'none' immediately.\n\n"
            
            "PARAMETER FORMATS:\n"
            "- Strip utility prefix keywords (e.g. 'read', 'open') and quotes from file targets.\n"
            "- Example valid path: 'nginx/access.log' (NOT 'read nginx/access.log')."
        )

    # =====================================================================
    # Update parameter layout to use Sequence hints
    # =====================================================================
    async def generate_stream(
        self, 
        user_message: str, 
        history: Sequence[Dict[str, Any]],  # Using Sequence to pass list-invariance tracks cleanly
        temperature: float = 0.0,  
        max_tokens: int = 1024, 
        top_p: float = 0.90
    ) -> AsyncGenerator[Tuple[str, str], None]:
        """
        Coordinates the dual-model log-parsing execution loop. 
        Uses the 1B routing agent to orchestrate local disk tools before 
        handing off to the deep investigator parser to stream the response.
        """
        # Immediately notify the frontend client that the orchestration routing loop has initialized
        yield "ROUTER", " "
        
        # AnyIO Memory Streams act as cross-thread asynchronous channels
        send_stream, receive_stream = anyio.create_memory_object_stream(max_buffer_size=64)

        collected_context: List[str] = []  # Holds raw text chunks extracted from logs by tools
        canonical_action_history = set()   # Tracks processed tool footprints to detect loop conditions
        loaded_files_manifest = set()      # Tracks files successfully parsed during this lifecycle pass
        completed_actions_log = []         # Simple textual ledger feeding execution metrics back to the router

        # Format recent log parsing interaction turns cleanly for the routing agent
        recent_history = history[-6:] if history else []
        history_summary_bullets = []
        
        for msg in recent_history:
            prefix = "USER QUESTION" if msg["role"] == "user" else "YOUR RESPONSE"
            clean_content = msg["content"].replace("`", "").replace("**", "").strip()
            # Strict length threshold guard keeps small 1B context limits from drowning in text walls
            if len(clean_content) > 150:
                clean_content = clean_content[:150] + "... [truncated content chunk]"
            history_summary_bullets.append(f"- {prefix}: {clean_content}")

        history_memo_block = "\n".join(history_summary_bullets) if history_summary_bullets else "- None (This is the start of the conversation)."

        def sync_pipeline_worker() -> None:
            """
            Isolated synchronous context manager loop executed inside an OS thread.
            Safely manages multi-turn tool calling routines without blocking the main web server.
            """
            try:
                for turn in range(4):
                    # PHASE A: WORKING STATE INJECTION ENGINE WITH FEEDBACK
                    if loaded_files_manifest:
                        state_bullets = "\n".join(f"- MEMORY POOL: Already loaded raw text for log file '{f}'" for f in loaded_files_manifest)
                        state_summary_block = f"\n\nCURRENT WORKING MEMORY MEMO:\n{state_bullets}\nDO NOT re-read files already in the context pool."
                    else:
                        state_summary_block = "\n\nCURRENT WORKING MEMORY MEMO:\n- Local memory pool is completely empty. No logs loaded yet."

                    if completed_actions_log:
                        action_bullets = "\n".join(f"- PROCESSED ENGINE TRANSACTION: {act}" for act in completed_actions_log)
                        state_summary_block += f"\n\nCOMPLETED DISK TRANSACTION FEEDBACK LOG:\n{action_bullets}\nCRITICAL: If you need data from another log, specify its EXACT path. Do NOT call a route you already requested."
                    else:
                        state_summary_block += ""

                    # Reconstruct high-density active guidelines prompt matching latest state metrics
                    active_system_instruction = (
                        self._build_router_instruction() + 
                        f"\n\n💬 RECENT CONVERSATION HISTORY MEMO:\n{history_memo_block}\n" + 
                        state_summary_block
                    )

                    router_messages = [
                        {"role": "system", "content": active_system_instruction},
                        {"role": "user", "content": user_message.strip()}
                    ]

                    # PHASE B: SAFE THREAD-ISOLATED INFERENCE GATEWAY
                    # Because self.ctx.router could theoretically evaluate as None if unmounted,
                    # declare an explicit assertion safeguard, so Pylance type checking validates
                    # this condition instantly, clearing out down-stream attribute lookup errors.
                    assert self.ctx.router is not None, "Router engine weight layers are currently unmounted."

                    # Execute blocking grammar-constrained inference safely in an AnyIO threadpool worker
                    def _run_router_worker_inference() -> Any:
                        """Invokes llama-cpp natively inside a standard synchronous context environment."""
                        # Bind a local pointer to the engine instance inside the closure scope
                        # Guarantees to Pylance that the value cannot change to None mid-execution
                        router_engine = self.ctx.router
                        assert router_engine is not None, "Router engine weight layers are currently unmounted."
                        
                        return router_engine.create_chat_completion(
                            messages=router_messages,  # type: ignore (silences list invariance constraints)
                            temperature=0.0,  
                            max_tokens=192,
                            response_format={
                                "type": "json_object",
                                "schema": self.router_json_schema
                            }
                        )

                    # Offload blocking synchronous task execution into an external OS native worker thread via AnyIO
                    loop_response = anyio.from_thread.run(anyio.to_thread.run_sync, _run_router_worker_inference)
                    
                    # Strict validation cascades narrow down types to satisfy static verification blocks
                    if not isinstance(loop_response, dict):
                        break

                    choices = loop_response.get("choices")
                    if not isinstance(choices, list) or len(choices) == 0:
                        break
                        
                    # Guard against non-dict or missing items in the choices list
                    first_choice = choices[0]
                    if not isinstance(first_choice, dict):
                        break
                        
                    # Extract and explicitly verify that the message container is a dictionary
                    choice_msg = first_choice.get("message")
                    if not isinstance(choice_msg, dict):
                        break
                        
                    # Safely convert to a string layout format to wipe out any potential None risks
                    raw_json_output = str(choice_msg.get("content") or "").strip()
                    logger.info(f"⚡ Turn [{turn + 1}] Reflective Router Output: '{raw_json_output}'")

                    tool_call: Optional[Dict[str, Any]] = None
                    try:
                        parsed_payload = json.loads(raw_json_output)
                        if isinstance(parsed_payload, dict) and parsed_payload.get("tool") != "none":
                            tool_call = parsed_payload
                    except json.JSONDecodeError:
                        pass

                    # Exit execution cascade if agent returns 'none' or malformed signatures
                    if not tool_call:
                        break

                    tool_name = str(tool_call.get("tool") or "none")
                    raw_target_file = str(tool_call.get("relative_file_path") or "").strip()

                    # PHASE C: PATH HEALING & CANONICALIZATION
                    healed_cache_key = "vault_root"
                    if raw_target_file:
                        healed_cache_key = raw_target_file.replace("\\", "/")

                    if tool_name in ["read_vault_file", "write_vault_file", "patch_vault_metadata"] and raw_target_file:
                        try:
                            from api.vault import VaultLogManager, VAULT_PATH
                            resolved_path_obj = VaultLogManager.sanitize_and_resolve_path(
                                raw_path=raw_target_file,
                                user_query=user_message
                            )
                            healed_cache_key = str(resolved_path_obj.relative_to(VAULT_PATH)).replace("\\", "/")
                            tool_call["relative_file_path"] = healed_cache_key
                        except Exception as e:
                            logger.error(f"Path healing failed to sanitize parameter route: {str(e)}")
                            pass

                    state_action_token = f"{tool_name}:{healed_cache_key}"

                    # PHASE D: CANONICAL SAFETY BRAKE
                    # Prevents looping hallucinations where an agent calls the exact same tool endlessly
                    if state_action_token in canonical_action_history:
                        logger.info(f"🛡️ Safety Brake: Intercepted repetitive loop on canonical key '{state_action_token}'. Breaking instantly.")
                        break
                    canonical_action_history.add(state_action_token)

                    # PHASE E: UI STATUS CHANNEL EMISSIONS
                    # Wrap the coroutine execution into a clean, explicit async lambda function block
                    # This guarantees Pylance matches the Coroutine[Any, Any, T] signature constraint
                    if tool_name == "scan_vault_directory":
                        anyio.from_thread.run(lambda: send_stream.send(("ROUTER", "📂 **Scanning local repo indices...**\n\n")))
                    elif tool_name == "read_vault_file":
                        anyio.from_thread.run(lambda: send_stream.send(("ROUTER", f"📖 **Streaming file chunks safely into memory...**\n- Target: `{healed_cache_key}`\n\n")))
                    elif tool_name == "write_vault_file":
                        anyio.from_thread.run(lambda: send_stream.send(("ROUTER", f"📝 **Persisting log data to secure vault storage...**\n- File: `{healed_cache_key}`\n\n")))
                    elif tool_name == "patch_vault_metadata":
                        anyio.from_thread.run(lambda: send_stream.send(("ROUTER", f"🎯 **Mutating isolated state tracking parameters...**\n- Sidecar: `{healed_cache_key}.yaml`\n\n")))
                    
                    # Force target tool task evaluation directly inside the master event loop thread context
                    async def _execute_async_action() -> str:
                        return await self.actions.execute(tool_call)  # type: ignore

                    tool_result = anyio.from_thread.run(_execute_async_action)
                    stringified_result = str(tool_result)
                    
                    # Prevent unbounded log text overflow inside the routing model reasoning window context
                    if len(stringified_result) > 50000:
                        stringified_result = stringified_result[:50000] + "\n... [TRUNCATED DUE TO EXTREME LOG VOLUME]"

                    collected_context.append(f"LOG RESOURCE BLOCK [{tool_name} on {healed_cache_key}]:\n{stringified_result}")

                    # PHASE F: WORKING MEMORY POOL STATE INGESTION
                    # Cache file pathways and transactions records into our working memory metrics
                    # This tells the 1B router what files have already been read on subsequent turns
                    if tool_name == "read_vault_file":
                        loaded_files_manifest.add(healed_cache_key)
                        completed_actions_log.append(f"Remapped and successfully analysed log from path: '{healed_cache_key}'")
                    elif tool_name == "scan_vault_directory":
                        loaded_files_manifest.add("vault_directory_index_map")
                        completed_actions_log.append("Scanned absolute workspace architecture.")
                    elif tool_name == "write_vault_file":
                        completed_actions_log.append(f"Committed persistent log transaction payload metrics on file '{healed_cache_key}'")
                    elif tool_name == "patch_vault_metadata":
                        completed_actions_log.append(f"Mutated sidecar metric tracker metric on item '{healed_cache_key}'")
                    
                    # TODO: Implement the cli_pipeline.py dedicated log parsing model <3
                    #       Will also need to implement it into actions.py and vault.py
                    #
                    # elif tool_name == "run_log_pipeline":
                    #     completed_actions_log.append(f"Ran the dedicated log parsing pipeline on file '{healed_cache_key}'")

                # PHASE G: INVESTIGATOR RESPONSE SYNTHESIS
                # Passing an un-invoked async lambda to satisfy the Coroutine function
                anyio.from_thread.run(lambda: send_stream.send(("PARSER", "⚡ **Synthesizing multi-signal investigation results...**\n\n")))

                # Reconstruct clean multi-turn message history stack for the deep parser
                # We'll need to refine this through testing for a reliable output format
                synthesis_messages: List[Dict[str, Any]] = []
                synthesis_messages.append({
                    "role": "system",
                    "content": (
                        "Role: Expert localized network defense intelligence analyst agent.\n"
                        "Instructions: Deeply parse the provided security logs, alerts, sidecar states, and fragments to address the user request.\n\n"
                        f"=== SECURE EXTRACTIONS & CRITICAL LOGS CONTEXT ===\n{chr(10).join(collected_context) if collected_context else 'No external log resources required this turn.'}\n"
                    )
                })
                
                for past_turn in recent_history:
                    mapped_role = "user" if past_turn["role"] == "user" else "assistant"
                    synthesis_messages.append({"role": mapped_role, "content": past_turn["content"]})
                    
                synthesis_messages.append({"role": "user", "content": user_message.strip()})

                # Provide an explicit assertion safeguard so Pylance knows the parser engine is loaded
                assert self.ctx.parser is not None, "Parser engine weight layers are currently unmounted."

                # Declare the stream consumer cleanly as an asynchronous coroutine function target
                async def _async_parser_stream_consumer_worker() -> None:
                    """Asynchronous worker executing directly within the event loop's context space."""
                    try:
                        # Calling an AsyncGenerator function returns the generator object synchronously
                        token_generator = self.ctx.run_parser_stream(synthesis_messages, temperature, max_tokens, top_p)
                        
                        # Step through token dict chunks sequentially via a clean async loop
                        async for chunk in token_generator:
                            if not isinstance(chunk, dict):
                                continue
                            choices_list = chunk.get("choices")
                            if isinstance(choices_list, list) and len(choices_list) > 0:
                                first_choice_chunk = choices_list[0]
                                if isinstance(first_choice_chunk, dict):
                                    delta_text = first_choice_chunk.get("text", "")
                                    await send_stream.send(("PARSER", str(delta_text)))
                                    
                    except Exception as streaming_err:
                        logger.error(f"Token streaming task group failure inside pipeline: {streaming_err}")

                # Invoke the coroutine worker using native anyio.from_thread.run
                # It returns an Awaitable Coroutine which matches the signature overload
                anyio.from_thread.run(_async_parser_stream_consumer_worker)

            except Exception as pipeline_err:
                logger.error(f"[🔥 Core Pipeline Crash] Exception raised during agent loops: {pipeline_err}")
                try:
                    if send_stream:
                        anyio.from_thread.run(
                            lambda: send_stream.send(("ERROR", f"An intermediate engine error halted workflow execution: {pipeline_err}"))
                        )
                except Exception as stream_fault:
                    logger.debug(f"Failed to route exception token over closed stream channel: {stream_fault}")
            finally:
                try:
                    # close() is synchronous on AnyIO stream objects, so execute it via run_sync to align with Pylance
                    anyio.from_thread.run_sync(send_stream.close)
                except Exception:
                    pass
