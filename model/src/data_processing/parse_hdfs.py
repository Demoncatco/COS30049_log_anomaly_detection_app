import argparse
import csv
import re
import sys
from collections import defaultdict

LINE_RE = re.compile(
    r'^(?P<date>\d{6})\s+(?P<time>\d{6})\s+(?P<pid>\d+)\s+'
    r'(?P<level>\w+)\s+(?P<component>[^:]+):\s*(?P<message>.*)$'
)

BLOCK_ID_RE = re.compile(r'blk_-?\d+')

EVENT_RULES = [
    ("E13", ["Receiving empty packet for block"]),
    ("E5", ["Receiving block", "src:", "dest:"]),
    ("E6", ["Received block", "src:", "dest:", "of size"]),
    ("E9", ["Received block", "of size", "from"]),
    ("E4", ["Got exception while serving", "to"]),
    ("E3", ["Served block", "to"]),
    ("E7", ["writeBlock", "received exception"]),
    ("E8", ["PacketResponder", "for block", "Interrupted"]),
    ("E11", ["PacketResponder", "for block", "terminating"]),
    ("E10", ["PacketResponder", "Exception"]),
    ("E12", ["Exception writing block", "to mirror"]),
    ("E14", ["Exception in receiveBlock for block"]),
    ("E15", ["Changing block file offset of block"]),
    ("E17", ["Failed to transfer", "to", "got"]),
    ("E16", ["Transmitted block", "to"]),
    ("E18", ["Starting thread to transfer block", "to"]),
    ("E19", ["Reopen Block"]),
    ("E20", ["Unexpected error trying to delete block"]),
    ("E21", ["Deleting block", "file"]),
    ("E23", ["BLOCK* NameSystem", "delete:", "is added to invalidSet of"]),
    ("E22", ["BLOCK* NameSystem", "allocateBlock:"]),
    ("E24", ["BLOCK* Removing block", "from neededReplications"]),
    ("E25", ["BLOCK* ask", "to replicate", "to"]),
    ("E28", [
        "addStoredBlock: addStoredBlock request received for",
        "But it does not belong to any file"
    ]),
    ("E27", ["addStoredBlock: Redundant addStoredBlock request received for"]),
    ("E26", ["addStoredBlock: blockMap updated:"]),
    ("E1", ["Adding an already existing block"]),
    ("E2", ["Verification succeeded for"]),
    ("E29", ["PendingReplicationMonitor timed out block"]),
]

def classify_event(message):
    for event_id, needles in EVENT_RULES:
        if all(needle in message for needle in needles):
            return event_id

    return "E_UNK"

def parse_line(line):
    match = LINE_RE.match(line)

    if not match:
        return None

    message = match.group("message")
    block_match = BLOCK_ID_RE.search(message)

    if not block_match:
        return None

    block_id = block_match.group(0)
    event_id = classify_event(message)

    return block_id, event_id, match.group("date"), match.group("time")

def parse_log(raw_log_path, limit=None):
    sessions = defaultdict(list)

    total_lines = 0
    unparsed = 0
    unknown_events = 0

    with open(raw_log_path, "r", errors="replace") as f:
        for i, line in enumerate(f):

            if limit is not None and i >= limit:
                break

            total_lines += 1

            parsed = parse_line(line)

            if parsed is None:
                unparsed += 1
                continue

            block_id, event_id, date, time = parsed
            sessions[block_id].append((event_id, date, time))

            if event_id == "E_UNK":
                unknown_events += 1

    stats = {
        "total_lines": total_lines,
        "unparsed_lines": unparsed,
        "unknown_event_lines": unknown_events,
        "num_sessions": len(sessions),
    }

    return sessions, stats

def write_sessions_csv(sessions, out_path, labels=None):
    with open(out_path, "w", newline="") as f:
        writer = csv.writer(f)

        writer.writerow([
            "BlockId",
            "Label",
            "NumEvents",
            "NumUniqueEvents",
            "EventSequence",
            "FirstTimestamp",
            "LastTimestamp",
        ])

        for block_id, events in sessions.items():
            event_ids = [event[0] for event in events]
            timestamps = [
                event[1] + event[2]
                for event in events
            ]

            if labels:
                label = labels.get(block_id, "Unknown")
            else:
                label = "Unknown"

            writer.writerow([
                block_id,
                label,
                len(event_ids),
                len(set(event_ids)),
                " ".join(event_ids),
                timestamps[0] if timestamps else "",
                timestamps[-1] if timestamps else "",
            ])

def load_labels(label_csv_path):
    labels = {}

    with open(label_csv_path, newline="") as f:
        reader = csv.DictReader(f)

        for row in reader:
            labels[row["BlockId"]] = row["Label"]

    return labels

def main():
    parser = argparse.ArgumentParser()

    parser.add_argument("--raw-log", required=True)
    parser.add_argument("--labels", help="path to anomaly_label.csv")
    parser.add_argument("--out", required=True)
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="only parse first N lines (testing)"
    )

    args = parser.parse_args()
    sessions, stats = parse_log(args.raw_log, args.limit)

    print("Parse stats:", stats, file=sys.stderr)

    labels = None
    if args.labels:
        labels = load_labels(args.labels)
    write_sessions_csv(args.out, sessions, labels)

    print(
        f"Wrote {len(sessions)} sessions to {args.out}",
        file=sys.stderr
    )

if __name__ == "__main__":
    main()