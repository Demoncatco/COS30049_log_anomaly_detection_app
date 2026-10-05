"""
Error analysis for the report. Reads the outputs of the three training scripts (run them first)
and prints the numbers quoted in the Data Processing and Implementation Evaluation sections.

  1. Lifecycle invariants: how often they hold in normal training sessions and break in anomalies.
  2. Every Random Forest and Logistic Regression mistake on the test set, with its event sequence.
  3. Why the forest misses held-out types 1 and 7: the one event that sets them apart.
  4. N-gram false alarms: which event first surprised the model, and how sessions end.
  5. Where anomaly types 1 and 7 fall among the clusters.
"""
import argparse
import sys
from collections import Counter
from pathlib import Path

import joblib
import pandas as pd

MODELS_SRC = Path(__file__).resolve().parent
sys.path.insert(0, str(MODELS_SRC))  # lets joblib find NGramNextEvent

REPLICATION = {"E25", "E18", "E16"}  # NameNode copy request, transfer started, block sent


def header(title):
    print(f"\n{'=' * 80}\n{title}\n{'=' * 80}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--features", required=True, type=Path)
    ap.add_argument("--sessions", required=True, type=Path)
    ap.add_argument("--outputs", default=Path("model/outputs"), type=Path)
    ap.add_argument("--models", default=Path("model/models"), type=Path)
    args = ap.parse_args()

    df = pd.read_csv(args.features, dtype={"EvalAnomalyType": "string"})
    seqs = pd.read_csv(args.sessions, usecols=["BlockId", "EventSequence"])
    df = df.merge(seqs, on="BlockId", how="left", validate="one_to_one")
    df["events"] = df.EventSequence.str.split()
    normal, anomaly = df[df.Label == "Normal"], df[df.Label == "Anomaly"]
    train_normal = normal[normal.Split == "train"]

    header("1. Lifecycle invariants")
    for col in ["f_inv_unfinished_receives", "f_inv_unrecorded_receives", "f_inv_undeleted_invalidations"]:
        print(f"{col:32s} holds in {(train_normal[col] == 0).mean():.2%} of normal training sessions; "
              f"non-zero in {(anomaly[col] != 0).mean():.1%} of anomalies")
    print(f"E4 ('exception while serving') appears in {(train_normal.f_cnt_E4 > 0).mean():.1%} of normal training sessions")

    header("2. Classifier mistakes on the time-split test set")
    pred = pd.read_csv(args.outputs / "predictions_test.csv.gz", dtype={"EvalAnomalyType": "string"})
    pred = pred.merge(df[["BlockId", "events"]], on="BlockId", validate="one_to_one")
    y = pred.Label == "Anomaly"
    rows = []
    for model in ["random_forest", "logistic_regression"]:
        p = pred[f"p_{model}"]
        for kind, mask in [("false alarm", ~y & (p >= 0.5)), ("missed anomaly", y & (p < 0.5))]:
            for r in pred[mask].itertuples():
                rows.append({"model": model, "error": kind, "BlockId": r.BlockId, "type": r.EvalAnomalyType,
                             "probability": getattr(r, f"p_{model}"), "novel_sequence": r.novel_sequence,
                             "novel_count_vector": r.novel_count_vector, "num_events": len(r.events),
                             "reads_E3": r.events.count("E3"), "re_replication": bool(REPLICATION & set(r.events)),
                             "ends_with": r.events[-1], "sequence": " ".join(r.events)})
    mistakes = pd.DataFrame(rows)
    mistakes.to_csv(args.outputs / "error_analysis_classifier_mistakes.csv", index=False)
    print(mistakes.drop(columns="sequence").to_string(index=False, float_format=lambda v: f"{v:.3f}"))
    for model, g in mistakes.groupby("model"):
        print(f"{model}: {len(g)} mistakes, {g.re_replication.mean():.0%} involve re-replication, "
              f"{g.novel_sequence.mean():.0%} are novel sequences")

    header("3. The one event that sets anomaly types 1 and 7 apart")
    for t, event in [("1", "E27"), ("7", "E13")]:
        col = f"f_cnt_{event}"
        of_type = anomaly[anomaly.EvalAnomalyType == t]
        others = anomaly[(anomaly.EvalAnomalyType != t) & (anomaly[col] > 0)]
        print(f"Type {t}: {event} present in {(of_type[col] > 0).mean():.1%} of its {len(of_type):,} sessions; "
              f"in {(normal[col] > 0).sum():,} of {len(normal):,} normal sessions; "
              f"in {len(others):,} anomalies of other types")
        print(f"   most common sequence: {of_type.EventSequence.value_counts().index[0]}")

    header("4. N-gram false alarms")
    ngram = joblib.load(args.models / "ngram_next_event.joblib")
    nd = pd.read_csv(args.outputs / "predictions_normal_only_test.csv.gz")
    nd = nd.merge(df[["BlockId", "events", "f_cnt_E21"]], on="BlockId", validate="one_to_one")
    fa = nd[(nd.Label == "Normal") & (nd.ngram == 1)]
    surprise = Counter(ngram.first_surprise(e)[2] for e in fa.events)
    print(f"False alarms: {len(fa):,}; novel sequences among them: {fa.novel_sequence.mean():.0%}; "
          f"distinct sequences: {fa.events.map(tuple).nunique():,}")
    print("First surprising event (</s> = the session ended):")
    for event, n in surprise.most_common(8):
        print(f"   {event:5s} {n:4d}")
    print(f"False alarms with no deletion (E21) at all: {(fa.f_cnt_E21 == 0).mean():.0%}")
    for split in ["train", "test"]:
        part = normal[normal.Split == split]
        print(f"Normal {split} sessions ending with a deletion (E21): {(part.events.str[-1] == 'E21').mean():.1%}; "
              f"with no deletion at all: {(part.f_cnt_E21 == 0).mean():.1%}")

    header("5. Where anomaly types 1 and 7 fall among the clusters")
    clusters = pd.read_csv(args.outputs / "clustering_assignments.csv.gz", dtype={"EvalAnomalyType": "string"})
    for t in ["1", "7"]:
        share = clusters[clusters.EvalAnomalyType == t].Cluster.value_counts(normalize=True)
        print(f"Type {t}: " + ", ".join(f"C{c} {s:.1%}" for c, s in share.items()))

    print(f"\nMistakes table written to {args.outputs / 'error_analysis_classifier_mistakes.csv'}")


if __name__ == "__main__":
    main()