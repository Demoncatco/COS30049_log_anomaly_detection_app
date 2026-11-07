"""Plain-language names for the 41 session features, used on every figure and output table."""

EVENT_DESCRIPTIONS = {
    "E1": "block added that already exists",
    "E2": "block verification succeeded",
    "E3": "block served to a client",
    "E4": "exception while serving block",
    "E5": "started receiving block",
    "E6": "finished receiving block (DataNode)",
    "E7": "exception in writeBlock",
    "E8": "PacketResponder interrupted",
    "E9": "finished receiving block (with sender)",
    "E10": "PacketResponder exception",
    "E11": "PacketResponder terminating",
    "E12": "exception writing block to mirror",
    "E13": "received empty packet",
    "E14": "exception while receiving block",
    "E15": "block file offset changed",
    "E16": "block sent to another node",
    "E17": "failed to transfer block",
    "E18": "started transferring block",
    "E19": "block reopened",
    "E20": "failed to delete block (not found)",
    "E21": "block file deleted",
    "E22": "NameNode allocated new block",
    "E23": "block marked for deletion",
    "E24": "block dropped from replication queue",
    "E25": "NameNode asked node to copy block",
    "E26": "NameNode recorded a stored copy",
    "E27": "duplicate 'stored copy' report",
    "E28": "'stored copy' report for deleted file",
    "E29": "replication timed out",
}

OTHER_FEATURES = {
    "f_num_events": "Total events in session",
    "f_num_unique_events": "Number of different event types",
    "f_duration_sec": "Session length (seconds)",
    "f_max_gap_sec": "Longest pause between events (s)",
    "f_mean_gap_sec": "Average pause between events (s)",
    "f_inv_unfinished_receives": "Receives started but never finished (E5 - E6 - E9)",
    "f_inv_unrecorded_receives": "Receives never recorded by NameNode (E5 - E26)",
    "f_inv_undeleted_invalidations": "Marked for deletion but never deleted (E23 - E21)",
    "f_missing_completion": "No 'finished receiving' event at all (yes/no)",
    "f_missing_namenode_record": "No NameNode 'stored copy' record at all (yes/no)",
    "f_num_error_events": "Number of error/exception events",
    "f_ends_in_error": "Session ends on an error event (yes/no)",
}

def readable(feature: str) -> str:
    """'f_cnt_E20' -> 'Times seen: failed to delete block (not found) (E20)'."""
    if feature.startswith("f_cnt_"):
        event = feature[len("f_cnt_"):]
        return f"Times seen: {EVENT_DESCRIPTIONS.get(event, 'unknown event')} ({event})"
    return OTHER_FEATURES.get(feature, feature)