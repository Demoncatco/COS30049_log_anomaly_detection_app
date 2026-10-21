"""
Fit detectors on normal training sessions only and compare them with the classifiers on the same
time-split test set. RF misses held-out anomaly types 1 and 7; these detectors never see any anomaly.

  - N-gram: DeepLog's N-gram baseline with its top-g rule (Du et al., 2017). h=10, g=9 are
    DeepLog's LSTM defaults, used as given; --sweep reports other h values.
  - PCA: Xu et al. (2009), on TF-IDF weighted and on raw event counts.

Reports metrics on the test subsets (plus "RF or n-gram") and recall per anomaly type next to the
classifiers' leave-one-type-out recall.
"""
import argparse
import time
from pathlib import Path

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.metrics import confusion_matrix, f1_score, precision_score, recall_score

from normal_detectors import NGramNextEvent, PCAResidual


def score(y_true, pred):
    tn, fp, fn, tp = confusion_matrix(y_true, pred, labels=[0, 1]).ravel()
    return {"n": len(y_true), "anomalies": int(y_true.sum()),
            "precision": precision_score(y_true, pred, zero_division=0),
            "recall": recall_score(y_true, pred, zero_division=0),
            "f1": f1_score(y_true, pred, zero_division=0),
            "false_alarm_rate": fp / max(fp + tn, 1),
            "tp": tp, "fp": fp, "fn": fn, "tn": tn}


def plot_unseen_recall(table, path):
    t = table.sort_values("sessions", ascending=False)
    series = [("random_forest_recall_unseen", "Random Forest (type held out of training)", "#c0504d"),
              ("logistic_regression_recall_unseen", "Logistic Regression (type held out of training)", "#f0a35e"),
              ("ngram_recall", "N-gram, normal-only (never sees any anomaly)", "#3b6ea5")]
    x = np.arange(len(t))
    w = 0.27
    fig, ax = plt.subplots(figsize=(11, 5))
    for i, (col, label, colour) in enumerate(series):
        ax.bar(x + (i - 1) * w, t[col] * 100, w, label=label, color=colour)
    ax.set_xticks(x, [f"Type {a}\n({n:,})" for a, n in zip(t.anomaly_type, t.sessions)])
    ax.set_ylabel("Share of that anomaly type caught (%)")
    ax.set_ylim(0, 105)
    ax.set_title("Catching anomaly types the model never learned", fontweight="bold", pad=34)
    ax.legend(loc="lower center", bbox_to_anchor=(0.5, 1.0), ncol=3, fontsize=8.5, frameon=False)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    fig.tight_layout()
    fig.savefig(path, dpi=200)
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--features", required=True, type=Path, help="Output of 'anomalous features build'.")
    ap.add_argument("--sessions", required=True, type=Path, help="Output of 'anomalous sessions build' (for event order).")
    ap.add_argument("--outputs", default=Path("model/outputs"), type=Path)
    ap.add_argument("--models", default=Path("model/models"), type=Path)
    ap.add_argument("--history", default=10, type=int, help="N-gram context length h (DeepLog default 10).")
    ap.add_argument("--top-g", default=9, type=int, help="Top-g rule (DeepLog default 9).")
    ap.add_argument("--sweep", action="store_true",
                    help="Also refit the n-gram with h = 1, 2, 3, 5, 10 (sensitivity analysis, about 30s).")
    args = ap.parse_args()

    supervised_preds = args.outputs / "predictions_test.csv.gz"
    supervised_holdout = args.outputs / "holdout_types.csv"
    for p in (supervised_preds, supervised_holdout):
        if not p.exists():
            raise SystemExit(f"Missing {p}: run train_classifiers.py first (without --skip-holdout).")

    df = pd.read_csv(args.features, dtype={"EvalAnomalyType": "string"})
    seqs = pd.read_csv(args.sessions, usecols=["BlockId", "EventSequence"])
    df = df.merge(seqs, on="BlockId", how="left", validate="one_to_one")
    df["y"] = (df.Label == "Anomaly").astype(int)
    df["events"] = df.EventSequence.str.split()
    count_cols = [c for c in df.columns if c.startswith("f_cnt_")]
    train_normal = df[(df.Split == "train") & (df.y == 0)]
    print(f"Fitting on {len(train_normal):,} normal training sessions only")

    t0 = time.time()
    ngram = NGramNextEvent(history=args.history, top_g=args.top_g).fit(train_normal.events)
    df["ngram"] = ngram.predict(df.events)
    print(f"N-gram (h={args.history}, g={args.top_g}): {len(ngram.counts):,} contexts, {time.time() - t0:.1f}s")

    counts_train = train_normal[count_cols].values.astype(float)
    counts_all = df[count_cols].values.astype(float)
    pca = PCAResidual(weighting="tfidf").fit(counts_train)
    df["pca"] = pca.predict(counts_all)
    pca_raw = PCAResidual(weighting="raw").fit(counts_train)
    df["pca_raw"] = pca_raw.predict(counts_all)
    for name, m in (("TF-IDF", pca), ("raw", pca_raw)):
        print(f"PCA residual ({name}): {m.pca.n_components_} components, Q threshold {m.threshold:.4g}")

    joblib.dump(ngram, args.models / "ngram_next_event.joblib")
    joblib.dump(pca, args.models / "pca_residual.joblib")

    # 1. Same test set and subsets as the supervised models
    test = df[df.Split == "test"].merge(pd.read_csv(supervised_preds, usecols=[
        "BlockId", "novel_sequence", "novel_count_vector", "p_logistic_regression", "p_random_forest"]),
        on="BlockId", validate="one_to_one")
    test["logistic_regression"] = (test.p_logistic_regression >= 0.5).astype(int)
    test["random_forest"] = (test.p_random_forest >= 0.5).astype(int)
    test["rf_or_ngram"] = test.random_forest | test.ngram
    subsets = {"time-split test": np.ones(len(test), bool), "novel sequences only": test.novel_sequence.values,
               "novel count vectors only": test.novel_count_vector.values}
    rows = []
    for name in ("logistic_regression", "random_forest", "ngram", "pca", "pca_raw", "rf_or_ngram"):
        for subset, mask in subsets.items():
            rows.append({"model": name, "subset": subset, **score(test.y.values[mask], test[name].values[mask])})
    metrics = pd.DataFrame(rows)
    metrics.to_csv(args.outputs / "metrics_normal_only.csv", index=False)
    print("\n" + metrics[["model", "subset", "n", "precision", "recall", "f1", "false_alarm_rate", "fp", "fn"]]
          .to_string(index=False, float_format=lambda v: f"{v:.4f}"))

    # 2. Recall per anomaly type, next to the supervised leave-one-type-out results
    holdout = pd.read_csv(supervised_holdout, dtype={"anomaly_type": "string"})
    anomalies = df[df.y == 1]
    per_type = anomalies.groupby("EvalAnomalyType")[["ngram", "pca", "pca_raw"]].mean().add_suffix("_recall")
    table = holdout.merge(per_type, left_on="anomaly_type", right_index=True, how="left")
    table = table[["anomaly_type", "sessions", "logistic_regression_recall_unseen",
                   "random_forest_recall_unseen", "ngram_recall", "pca_recall", "pca_raw_recall"]]
    table.to_csv(args.outputs / "unseen_type_recall.csv", index=False)
    print("\nRecall on anomaly types the model never learned\n"
          + table.to_string(index=False, float_format=lambda v: f"{v:.3f}"))
    plot_unseen_recall(table, args.outputs / "unseen_type_recall.png")

    # 3. Optional: sensitivity to the context length h (reported, not used to pick h)
    if args.sweep:
        rows = []
        is_type = anomalies.EvalAnomalyType.to_numpy()
        for h in (1, 2, 3, 5, 10):
            m = NGramNextEvent(history=h, top_g=args.top_g).fit(train_normal.events)
            pred_test = np.array(m.predict(test.events))
            pred_anom = np.array(m.predict(anomalies.events))
            row = {"history": h, **score(test.y.values, pred_test),
                   "false_alarm_rate_novel_normals": pred_test[(test.y == 0).values & test.novel_sequence.values].mean()}
            for t in ("1", "7", "5", "21"):
                row[f"recall_type_{t}"] = pred_anom[is_type == t].mean()
            rows.append(row)
        sweep = pd.DataFrame(rows)
        sweep.to_csv(args.outputs / "ngram_history_sensitivity.csv", index=False)
        print("\nN-gram sensitivity to context length h\n" + sweep[[
            "history", "precision", "recall", "f1", "fp", "false_alarm_rate_novel_normals",
            "recall_type_1", "recall_type_7", "recall_type_5"]].to_string(index=False, float_format=lambda v: f"{v:.3f}"))

    out = test[["BlockId", "Label", "EvalAnomalyType", "novel_sequence", "ngram", "pca", "pca_raw"]]
    out.to_csv(args.outputs / "predictions_normal_only_test.csv.gz", index=False)
    print(f"\nAll outputs written to {args.outputs}/ and {args.models}/")


if __name__ == "__main__":
    main()