"""
Train and evaluate the Anomalous session classifiers.

Models
  - Logistic Regression: interpretable baseline (signed log1p + standard scaling).
  - Random Forest: main model (non-linear, gives feature importances).
  Both use class_weight="balanced": anomalies are ~3% of sessions, so without it the models
  can score ~97% accuracy by predicting "Normal" for everything.

Evaluations (all on data the model never trained on)
  1. Time split: train on the earliest 70% of sessions, test on the latest 30%.
  2. Novel sequences: the subset of test sessions whose exact event sequence never occurs in
     training. HDFS repeats sequences heavily (18,373 unique across 575,061 sessions), so this
     separates generalisation from recognising sequences already seen.
  3. Novel count vectors: the stricter subset whose event-count vector never occurs in
     training. Most "novel sequences" are reorderings of count patterns the model has already
     seen, and the count features are what the models mainly use, so this is the hardest
     slice of the test set.
  4. Leave-one-type-out: for each Loghub anomaly type with enough sessions, retrain without it
     and measure how many sessions of that unseen type are still caught.
"""
import argparse
import json
import time
from pathlib import Path

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (average_precision_score, confusion_matrix,
    f1_score, precision_score, recall_score, roc_auc_score)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler

from feature_labels import readable
from transforms import signed_log1p  # imported so the saved LR model can be loaded elsewhere

SEED = 42
MODEL_TITLES = {"logistic_regression": "Logistic Regression (baseline)", "random_forest": "Random Forest (main model)"}
HOLDOUT_RF_TREES = 100  # smaller forest for the 9 leave-one-type-out retrains to keep runtime down


def make_lr():
    return Pipeline([
        ("log", FunctionTransformer(signed_log1p)),
        ("scale", StandardScaler()),
        ("clf", LogisticRegression(class_weight="balanced", max_iter=3000, random_state=SEED)),
    ])

def make_rf(n_estimators=300):
    return RandomForestClassifier(n_estimators=n_estimators, class_weight="balanced",
        n_jobs=-1, random_state=SEED)

def score(y_true, prob, threshold=0.5):
    pred = (prob >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, pred, labels=[0, 1]).ravel()
    return {
        "n": len(y_true), "anomalies": int(y_true.sum()),
        "precision": precision_score(y_true, pred, zero_division=0),
        "recall": recall_score(y_true, pred, zero_division=0),
        "f1": f1_score(y_true, pred, zero_division=0),
        "pr_auc": average_precision_score(y_true, prob) if y_true.any() else np.nan,
        "roc_auc": roc_auc_score(y_true, prob) if 0 < y_true.sum() < len(y_true) else np.nan,
        "tp": tp, "fp": fp, "fn": fn, "tn": tn,
    }

def count_vector_keys(frame, count_cols):
    """One hash per session of its event-count vector (E1..E29 counts only)."""
    return pd.util.hash_pandas_object(frame[count_cols], index=False).to_numpy()


def percent(part, whole):
    """Percentage with enough decimals that small non-zero shares never print as 0% or 100%."""
    if whole == 0:
        return "n/a"
    share = 100 * part / whole
    if part in (0, whole):
        return f"{share:.0f}%"
    decimals = 2
    while decimals < 6 and (round(share, decimals) in (0, 100)):
        decimals += 1
    return f"{share:.{decimals}f}%"


def plot_confusion_matrices(y_true, probs, n_train, path):
    """
    One panel per model.
    """
    meanings = [["Correctly passed\nas normal", "False alarm\n(normal flagged)"],
                ["Missed anomaly", "Anomaly caught"]]
    correct = np.array([[True, False], [False, True]])
    row_names = ["Actually normal", "Actually an anomaly"]
    row_groups = ["normal sessions", "anomalous sessions"]

    fig, axes = plt.subplots(1, len(probs), figsize=(6.2 * len(probs), 5.2))
    for ax, (name, p) in zip(np.atleast_1d(axes), probs.items()):
        cm = confusion_matrix(y_true, (p >= 0.5).astype(int), labels=[0, 1])
        colours = np.where(correct, "#d8efd9", "#f7d4d2")
        for i in range(2):
            for j in range(2):
                ax.add_patch(plt.Rectangle((j - 0.5, i - 0.5), 1, 1, facecolor=colours[i, j], edgecolor="white", lw=3))
                ax.text(j, i - 0.12, f"{cm[i, j]:,}", ha="center", va="center", fontsize=17, fontweight="bold")
                ax.text(j, i + 0.2, f"{meanings[i][j]}\n{percent(cm[i, j], cm[i].sum())} of {row_groups[i]}",
                        ha="center", va="center", fontsize=9.5)
        ax.set_xlim(-0.5, 1.5); ax.set_ylim(1.5, -0.5)
        ax.set_xticks([0, 1], ["Predicted normal", "Predicted anomaly"])
        ax.set_yticks([0, 1], [f"{row_names[0]}\n({cm[0].sum():,})", f"{row_names[1]}\n({cm[1].sum():,})"])
        ax.set_xlabel("What the model said")
        ax.set_ylabel("What really happened (Loghub label)")
        ax.set_title(MODEL_TITLES.get(name, name), fontweight="bold")
        for side in ax.spines.values():
            side.set_visible(False)
        ax.tick_params(length=0)
    fig.suptitle(f"Results on the test set: the newest 30% of sessions ({len(y_true):,} sessions)\n"
                 f"Models were trained only on the older {n_train:,} sessions. Green = correct, red = mistake.",
                 fontsize=11)
    fig.tight_layout()
    fig.savefig(path, dpi=200)
    plt.close(fig)


def plot_feature_importance(imp, path, top_n=15):
    top = imp.head(top_n).iloc[::-1]
    fig, ax = plt.subplots(figsize=(10, 6.5))
    ax.barh(top.description, top.importance * 100, color="#3b6ea5")
    for y, v in enumerate(top.importance * 100):
        ax.text(v + 0.2, y, f"{v:.1f}%", va="center", fontsize=8.5)
    ax.set_xlabel("Share of the forest's total importance (%)\n"
                  f"How much each feature helped tell normal and anomalous sessions apart (all {len(imp)} features sum to 100%)",
                  fontsize=9)
    fig.suptitle(f"What the Random Forest relies on most: top {top_n} of {len(imp)} features", fontweight="bold", x=0.5)
    ax.set_xlim(0, top.importance.max() * 100 * 1.12)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    fig.tight_layout()
    fig.savefig(path, dpi=200, bbox_inches="tight")
    plt.close(fig)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--features", required=True, type=Path, help="Output of 'anomalous features build' (with --split-quantile and --reference).")
    ap.add_argument("--outputs", default=Path("model/outputs"), type=Path, help="Where metrics, figures and predictions go.")
    ap.add_argument("--models", default=Path("model/models"), type=Path, help="Where trained models go.")
    ap.add_argument("--holdout-min", default=100, type=int, help="Leave-one-type-out for anomaly types with at least this many sessions.")
    ap.add_argument("--skip-holdout", action="store_true", help="Skip the leave-one-type-out experiment (faster).")
    args = ap.parse_args()
    args.outputs.mkdir(parents=True, exist_ok=True)
    args.models.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(args.features, dtype={"EvalAnomalyType": "string"})
    if not set(df.Split.dropna()) >= {"train", "test"}:
        raise SystemExit("Features file has no train/test split. Rebuild with --split-quantile 0.7.")
    feats = [c for c in df.columns if c.startswith("f_")]
    count_cols = [c for c in feats if c.startswith("f_cnt_")]
    df["y"] = (df.Label == "Anomaly").astype(int)
    train, test = df[df.Split == "train"], df[df.Split == "test"]
    novel = ~test.SequenceHash.isin(set(train.SequenceHash))
    novel_counts = pd.Series(~np.isin(count_vector_keys(test, count_cols), count_vector_keys(train, count_cols)),
                             index=test.index)
    print(f"Train {len(train):,} ({train.y.mean():.2%} anomalous) | Test {len(test):,} "
          f"({test.y.mean():.2%} anomalous) | {len(feats)} features")
    print(f"Test sessions with a sequence never seen in training: {novel.sum():,} "
          f"({test[novel].y.sum():,} anomalies)")
    print(f"Test sessions with an event-count vector never seen in training: {novel_counts.sum():,} "
          f"({test[novel_counts].y.sum():,} anomalies)")

    # 1-3: time split, novel-sequence and novel-count-vector subsets
    models = {"logistic_regression": make_lr(), "random_forest": make_rf()}
    subsets = {"time-split test": None, "novel sequences only": novel.values,
               "novel count vectors only": novel_counts.values}
    rows, probs = [], {}
    for name, model in models.items():
        t0 = time.time()
        model.fit(train[feats].values, train.y.values)
        probs[name] = model.predict_proba(test[feats].values)[:, 1]
        print(f"Trained {name} in {time.time() - t0:.1f}s")
        for subset, mask in subsets.items():
            y_sub = test.y.values if mask is None else test.y.values[mask]
            p_sub = probs[name] if mask is None else probs[name][mask]
            rows.append({"model": name, "subset": subset, **score(y_sub, p_sub)})
        joblib.dump(model, args.models / f"{name}.joblib")

    metrics = pd.DataFrame(rows)
    metrics.to_csv(args.outputs / "metrics_time_split.csv", index=False)
    print("\n" + metrics[["model", "subset", "n", "anomalies", "precision", "recall", "f1", "pr_auc", "fp", "fn"]]
          .to_string(index=False, float_format=lambda v: f"{v:.4f}"))

    (args.models / "feature_columns.json").write_text(json.dumps(feats, indent=2))

    # Predictions on the test set, kept for error analysis
    pred = test[["BlockId", "Label", "EvalAnomalyType", "SequenceHash"]].copy()
    pred["novel_sequence"] = novel.values
    pred["novel_count_vector"] = novel_counts.values
    for name, p in probs.items():
        pred[f"p_{name}"] = p.round(5)
    pred.to_csv(args.outputs / "predictions_test.csv.gz", index=False)

    plot_confusion_matrices(test.y.values, probs, len(train), args.outputs / "confusion_matrices.png")

    # RF importances and LR coefficients 
    rf, lr = models["random_forest"], models["logistic_regression"]
    imp = pd.DataFrame({"feature": feats, "description": [readable(f) for f in feats],
                        "importance": rf.feature_importances_}).sort_values("importance", ascending=False)
    imp.to_csv(args.outputs / "rf_feature_importance.csv", index=False)
    plot_feature_importance(imp, args.outputs / "rf_feature_importance.png")

    coef = pd.DataFrame({"feature": feats, "description": [readable(f) for f in feats],
                         "coefficient": lr.named_steps["clf"].coef_[0]})
    coef["odds_ratio_per_sd"] = np.exp(coef.coefficient)
    coef.sort_values("coefficient", key=abs, ascending=False).to_csv(args.outputs / "lr_coefficients.csv", index=False)

    # 4: leave-one-type-out
    if args.skip_holdout:
        return
    anomalies = df[df.y == 1]
    type_sizes = anomalies.EvalAnomalyType.value_counts()
    held_types = [t for t, n in type_sizes.items() if n >= args.holdout_min]
    test_normal = test[test.y == 0]
    test_types = test.EvalAnomalyType.fillna("").to_numpy()
    factories = {"logistic_regression": make_lr, "random_forest": lambda: make_rf(HOLDOUT_RF_TREES)}

    # "Recall when seen" baselines use the same model settings as the retrains below, so the
    # seen/unseen comparison differs only in whether the type was in training.
    seen_probs = {"logistic_regression": probs["logistic_regression"]}
    seen_probs["random_forest"] = (factories["random_forest"]().fit(train[feats].values, train.y.values)
                                   .predict_proba(test[feats].values)[:, 1])
    print(f"\nLeave-one-type-out over {len(held_types)} anomaly types (>= {args.holdout_min} sessions, "
          f"RF with {HOLDOUT_RF_TREES} trees)...")

    rows = []
    for t in held_types:
        train_wo = train[(train.EvalAnomalyType.fillna("") != t).to_numpy(bool)]
        unseen = anomalies[(anomalies.EvalAnomalyType.fillna("") == t).to_numpy(bool)]  
        seen_mask = test_types == t  
        row = {"anomaly_type": t, "sessions": len(unseen), "distinct_sequences": unseen.SequenceHash.nunique()}
        for name, factory in factories.items():
            m = factory().fit(train_wo[feats].values, train_wo.y.values)
            row[f"{name}_recall_unseen"] = (m.predict_proba(unseen[feats].values)[:, 1] >= 0.5).mean()
            row[f"{name}_fpr_test_normals"] = (m.predict_proba(test_normal[feats].values)[:, 1] >= 0.5).mean()
            row[f"{name}_recall_when_seen"] = (seen_probs[name][seen_mask] >= 0.5).mean() if seen_mask.any() else np.nan
        rows.append(row)
        print(f"  type {t:>3}: {len(unseen):>5} sessions | RF recall unseen {row['random_forest_recall_unseen']:.3f} "
              f"| LR recall unseen {row['logistic_regression_recall_unseen']:.3f}")

    pd.DataFrame(rows).to_csv(args.outputs / "holdout_types.csv", index=False)
    print(f"\nAll outputs written to {args.outputs}/ and {args.models}/")


if __name__ == "__main__":
    main()