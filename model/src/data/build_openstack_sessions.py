"""
Turn the Loghub OpenStack logs (plain or .gz) into VM sessions in the HDFS sessions layout, with
SessionId in place of BlockId.

  - Event type: message with IDs, IPs, paths and numbers masked, plus level and component.
  - Session: one VM instance, events ordered by timestamp. Traceback lines and lines naming no
    instance are skipped.
  - Timings: each "Took <x> seconds to <action>" becomes a Took_<action>_sec column.
  - Labels from anomaly_labels.txt. openstack_normal1.log is train, the other two files are test.
"""

import argparse
import gzip
import re
from collections import Counter, defaultdict
from pathlib import Path

import pandas as pd

UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
LINE = re.compile(r"^(?P<file>\S+) (?P<date>\S+) (?P<time>\S+) (?P<pid>\d+) (?P<level>[A-Z]+) "
                  r"(?P<component>\S+) \[(?P<req>[^\]]*)\] (?P<msg>.*)$")
TOOK = re.compile(r"Took (\d+(?:\.\d+)?) seconds to (\w+)")
INSTANCE_TAG = re.compile(r"\[instance: (" + UUID + r")\]")
ANY_UUID = re.compile(UUID)
MASKS = [  # specific patterns before the generic number rule
    (re.compile(r"\[instance: " + UUID + r"\] ?"), ""),
    (re.compile(UUID), "<*>"),
    (re.compile(r"/v2/[0-9a-f]{32}/"), "/v2/<*>/"),
    (re.compile(r"\b[0-9a-f]{32,40}\b"), "<*>"),
    (re.compile(r"\d+\.\d+\.\d+\.\d+(:\d+)?"), "<*>"),
    (re.compile(r"(/[\w.-]+)+/?"), "<*>"),
    (re.compile(r"-?\d+(\.\d+)?"), "<*>"),
]
FILES = {"openstack_normal1.log": "train", "openstack_normal2.log": "test", "openstack_abnormal.log": "test"}


def open_text(path: Path):
    gz = path.with_name(path.name + ".gz")
    if path.exists():
        return open(path, encoding="utf-8", errors="replace")
    if gz.exists():
        return gzip.open(gz, "rt", encoding="utf-8", errors="replace")
    raise SystemExit(f"Missing {path} (or {gz.name})")


def mask(msg: str) -> str:
    for pattern, repl in MASKS:
        msg = pattern.sub(repl, msg)
    return msg


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--input-dir", required=True, type=Path, help="Folder with the OpenStack logs and anomaly_labels.txt.")
    ap.add_argument("--output", required=True, type=Path, help="Sessions file to write (.csv or .csv.gz).")
    ap.add_argument("--templates", required=True, type=Path, help="Template table to write (.csv).")
    args = ap.parse_args()

    with open_text(args.input_dir / "anomaly_labels.txt") as f:
        anomalous = set(ANY_UUID.findall(f.read()))

    # Pass 1: parse lines and collect every instance ID that appears in an [instance: ...] tag
    parsed, skipped, instances = [], Counter(), set()
    for name in FILES:
        with open_text(args.input_dir / name) as f:
            for raw in f:
                m = LINE.match(raw.rstrip("\r\n"))
                if not m:
                    skipped[name] += 1
                    continue
                parsed.append((name, f"{m['date']} {m['time']}", m["level"], m["component"], m["msg"]))
                instances.update(INSTANCE_TAG.findall(m["msg"]))

    # Pass 2: event types and session membership
    template_ids, template_rows, occurrences = {}, [], Counter()
    events = defaultdict(list)  # instance -> [(timestamp, event_id, file)]
    took = defaultdict(dict)    # instance -> {"Took_build_sec": 20.5, ...}
    for name, ts, level, component, msg in parsed:
        key = (level, component, mask(msg))
        occurrences[key] += 1
        tag = INSTANCE_TAG.search(msg)
        owner = tag.group(1) if tag else next((u for u in ANY_UUID.findall(msg) if u in instances), None)
        if owner is not None:
            events[owner].append((ts, key, name))
            t = TOOK.search(msg)
            if t:
                took[owner][f"Took_{t.group(2)}_sec"] = float(t.group(1))

    # Stable event IDs most frequent template first, ties broken alphabetically
    for i, key in enumerate(sorted(occurrences, key=lambda k: (-occurrences[k], k)), start=1):
        template_ids[key] = f"O{i}"
        template_rows.append({"EventId": f"O{i}", "Level": key[0], "Component": key[1],
                              "Template": key[2], "Occurrences": occurrences[key]})

    rows = []
    for inst, evs in events.items():
        evs.sort(key=lambda e: e[0])  # same-timestamp lines keep file order
        seq = [template_ids[k] for _, k, _ in evs]
        source = Counter(fn for _, _, fn in evs).most_common(1)[0][0]
        rows.append({"SessionId": inst, "Label": "Anomaly" if inst in anomalous else "Normal",
                     "Split": FILES[source], "SourceFile": source, "NumEvents": len(seq),
                     "NumUniqueEvents": len(set(seq)), "EventSequence": " ".join(seq),
                     "FirstTimestamp": evs[0][0], "LastTimestamp": evs[-1][0],
                     "DurationSec": (pd.Timestamp(evs[-1][0]) - pd.Timestamp(evs[0][0])).total_seconds(),
                     **took[inst]})
    sessions = pd.DataFrame(rows).sort_values(["FirstTimestamp", "SessionId"])

    missing = anomalous - set(sessions.SessionId)
    if missing:
        raise SystemExit(f"Labelled anomalous instances not found in the logs: {sorted(missing)}")

    args.output.parent.mkdir(parents=True, exist_ok=True)
    sessions.to_csv(args.output, index=False)
    pd.DataFrame(template_rows).to_csv(args.templates, index=False)

    print(f"Lines parsed: {len(parsed):,}; skipped (traceback continuations): {sum(skipped.values()):,}")
    print(f"Event types: {len(template_rows)}; instances: {len(sessions):,}; "
          f"lines assigned to an instance: {sum(len(v) for v in events.values()):,}")
    print(sessions.groupby(["Split", "Label"]).size().rename("sessions").to_string())
    print(f"Wrote {args.output} and {args.templates}")


if __name__ == "__main__":
    main()