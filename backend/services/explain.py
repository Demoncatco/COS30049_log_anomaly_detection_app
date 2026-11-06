# Plain-language wording for detection results, used by the results API and the agent's
# explain_session tool. Cluster descriptions come from the Assignment 2 cluster profiles,
# and event and feature names from model/src/models/feature_labels.py (loaded verified).

from __future__ import annotations

from typing import TYPE_CHECKING, Any, Dict, List, Optional

if TYPE_CHECKING:
    from services.detection import FileAnalysis, SessionDetail

MAX_EXPLANATION_CHARS = 1500

# (short name, what it means), from the KMeans profiles of the 16,838 anomalous sessions
CLUSTER_DESCRIPTIONS: Dict[int, tuple[str, str]] = {
    0: ("Deletion fails at the end",
        "The block was written and recorded normally, but an error appeared when it was removed."),
    1: ("Write fails immediately",
        "The session stops on an error while the block is being written, and nothing is logged afterwards."),
    2: ("Repeated errors, then recovery",
        "Several receiving errors happen, the block is copied to another node, and the session then finishes."),
    3: ("Started, then silent",
        "The block is created and one transfer begins, then nothing else is logged, not even an error."),
    4: ("Extra copying",
        "The block is copied to other nodes more often than usual, with no missing step and no error."),
    5: ("Failing reads",
        "Clients read the block often and many of those reads fail. This group is the closest to normal behaviour."),
}

CAVEATS: Dict[str, str] = {
    "re_replication": (
        "This block was copied to another node. Routine maintenance and a lost copy look the same "
        "in the log, so treat this result with lower confidence."
    ),
    "end_of_log": (
        "The log ends soon after this block's last event, so later steps such as deletion may "
        "simply not have been logged yet. Treat this result with lower confidence."
    ),
}

INVARIANT_FEATURES = {
    "unfinished_receives": "f_inv_unfinished_receives",
    "unrecorded_receives": "f_inv_unrecorded_receives",
    "undeleted_invalidations": "f_inv_undeleted_invalidations",
}


def cluster_name(cluster: Optional[int]) -> Optional[str]:
    if cluster is None:
        return None
    return CLUSTER_DESCRIPTIONS.get(cluster, (f"Group C{cluster}", ""))[0]


def describe_event(event: str, labels: Any) -> str:
    """'E7' -> 'exception in writeBlock (E7)'; the N-gram start and end markers get plain words."""
    if event == "</s>":
        return "the session ending"
    if event == "<s>":
        return "the start of the session"
    return f"{labels.EVENT_DESCRIPTIONS.get(event, 'unknown event')} ({event})"


def _summarise_sequence(events: List[str], labels: Any, limit: int = 8) -> str:
    """Compresses runs of the same event: 'started receiving block (E5) x3 -> ...'."""
    runs: List[List[Any]] = []
    for e in events:
        if runs and runs[-1][0] == e:
            runs[-1][1] += 1
        else:
            runs.append([e, 1])
    parts = [describe_event(e, labels) + (f" x{n}" if n > 1 else "") for e, n in runs[:limit]]
    if len(runs) > limit:
        parts.append(f"... {len(runs) - limit} more steps")
    return " -> ".join(parts)


def explain_session(session: "SessionDetail", labels: Any) -> str:
    """A short plain-language account of one session, kept under MAX_EXPLANATION_CHARS."""
    lines: List[str] = []
    if session.flagged:
        lines.append(f"Block {session.block_id} looks unusual (anomaly score {session.score:.2f} of 1).")
        if session.cluster is not None:
            name, meaning = CLUSTER_DESCRIPTIONS.get(session.cluster, (f"Group C{session.cluster}", ""))
            lines.append(f"It is most like the '{name}' pattern: {meaning}")
    else:
        lines.append(f"Block {session.block_id} looks normal (anomaly score {session.score:.2f} of 1).")

    lines.append(f"What happened ({session.num_events} events over {session.duration_sec} s): "
                 f"{_summarise_sequence(session.events, labels)}.")

    missing = [f"{labels.readable(INVARIANT_FEATURES[k])}: {v}"
               for k, v in session.invariants.items() if v > 0]
    if missing:
        lines.append("Missing lifecycle steps: " + "; ".join(missing) + ".")
    if session.error_events:
        lines.append(f"The log itself reports {session.error_events} error event(s) in this session.")

    surprise = session.first_surprise
    if surprise is not None:
        expected = ", ".join(describe_event(e, labels) for e in surprise.expected[:3]) or "nothing seen in training"
        lines.append(f"The first unexpected step was {describe_event(surprise.event, labels)} at step "
                     f"{surprise.position + 1}; normal sessions usually continue with {expected}.")

    for code in session.caveats:
        if code in CAVEATS:
            lines.append("Caution: " + CAVEATS[code])

    text = " ".join(lines)
    if len(text) > MAX_EXPLANATION_CHARS:
        text = text[:MAX_EXPLANATION_CHARS - 3].rstrip() + "..."
    return text


def summarise_file(analysis: "FileAnalysis") -> str:
    """One or two sentences for the dashboard and the agent."""
    if not analysis.supported:
        return analysis.message
    total, flagged = analysis.sessions_total, analysis.anomalies
    if flagged == 0:
        text = f"All {total:,} sessions look normal."
    else:
        text = f"{flagged:,} of {total:,} sessions look unusual ({flagged / max(total, 1):.1%})."
        if analysis.clusters:
            top_name, top_count = max(analysis.clusters.items(), key=lambda kv: kv[1])
            text += f" The most common pattern is '{top_name}' ({top_count:,} sessions)."
    if analysis.low_confidence:
        text += f" {analysis.low_confidence:,} flagged sessions carry a low-confidence caution."
    if analysis.truncated:
        text += " The file was larger than the analysis limit, so only its first part was checked."
    return text