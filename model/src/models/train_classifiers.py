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
  3. Leave-one-type-out: for each Loghub anomaly type with enough sessions, retrain without it
     and measure how many sessions of that unseen type are still caught.

Usage (from the repo root):
  python model/src/models/train_classifiers.py --features model/data/processed/hdfs_features.csv.gz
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
from sklearn.metrics import (ConfusionMatrixDisplay, average_precision_score, confusion_matrix, 
    f1_score, precision_score, recall_score, roc_auc_score)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler

SEED = 42

def signed_log1p(x):
    """log1p that keeps the sign."""
    return np.sign(x) * np.log1p(np.abs(x))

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
    df["y"] = (df.Label == "Anomaly").astype(int)
    train, test = df[df.Split == "train"], df[df.Split == "test"]
    novel = ~test.SequenceHash.isin(set(train.SequenceHash))
    print(f"Train {len(train):,} ({train.y.mean():.2%} anomalous) | Test {len(test):,} "
          f"({test.y.mean():.2%} anomalous) | {len(feats)} features")
    print(f"Test sessions with a sequence never seen in training: {novel.sum():,} "
          f"({test[novel].y.sum():,} anomalies)")

    # 1 + 2: time split and novel-sequence subset 
    models = {"logistic_regression": make_lr(), "random_forest": make_rf()}
    rows, probs = [], {}
    for name, model in models.items():
        t0 = time.time()
        model.fit(train[feats].values, train.y.values)
        probs[name] = model.predict_proba(test[feats].values)[:, 1]
        print(f"Trained {name} in {time.time() - t0:.1f}s")
        rows.append({"model": name, "subset": "time-split test", **score(test.y.values, probs[name])})
        rows.append({"model": name, "subset": "novel sequences only", **score(test.y.values[novel.values], probs[name][novel.values])})
        joblib.dump(model, args.models / f"{name}.joblib")

    metrics = pd.DataFrame(rows)
    metrics.to_csv(args.outputs / "metrics_time_split.csv", index=False)
    print("\n" + metrics[["model", "subset", "n", "anomalies", "precision", "recall", "f1", "pr_auc", "fp", "fn"]]
          .to_string(index=False, float_format=lambda v: f"{v:.4f}"))

    (args.models / "feature_columns.json").write_text(json.dumps(feats, indent=2))

    # Predictions on the test set, kept for error analysis
    pred = test[["BlockId", "Label", "EvalAnomalyType", "SequenceHash"]].copy()
    pred["novel_sequence"] = novel.values
    for name, p in probs.items():
        pred[f"p_{name}"] = p.round(5)
    pred.to_csv(args.outputs / "predictions_test.csv.gz", index=False)

    # Confusion matrices
    fig, axes = plt.subplots(1, 2, figsize=(10, 4))
    for ax, (name, p) in zip(axes, probs.items()):
        ConfusionMatrixDisplay.from_predictions(test.y, (p >= 0.5).astype(int), display_labels=["Normal", "Anomaly"],
            ax=ax, colorbar=False, values_format=",")
        ax.set_title(name.replace("_", " ").title())
    fig.suptitle("Time-split test set (latest 30% of sessions)")
    fig.tight_layout()
    fig.savefig(args.outputs / "confusion_matrices.png", dpi=200)
    plt.close(fig)

    #RF importances and LR coefficients
    rf, lr = models["random_forest"], models["logistic_regression"]
    imp = pd.DataFrame({"feature": feats, "importance": rf.feature_importances_}).sort_values("importance", ascending=False)
    imp.to_csv(args.outputs / "rf_feature_importance.csv", index=False)
    top = imp.head(15).iloc[::-1]
    fig, ax = plt.subplots(figsize=(7, 5))
    ax.barh(top.feature.str.replace("f_", "", regex=False), top.importance)
    ax.set_xlabel("Mean decrease in impurity")
    ax.set_title("Random Forest: top 15 features")
    fig.tight_layout()
    fig.savefig(args.outputs / "rf_feature_importance.png", dpi=200)
    plt.close(fig)

    coef = pd.DataFrame({"feature": feats, "coefficient": lr.named_steps["clf"].coef_[0]})
    coef["odds_ratio_per_sd"] = np.exp(coef.coefficient)
    coef.sort_values("coefficient", key=abs, ascending=False).to_csv(args.outputs / "lr_coefficients.csv", index=False)

    # 3: leave-one-type-out
    if args.skip_holdout:
        return
    anomalies = df[df.y == 1]
    type_sizes = anomalies.EvalAnomalyType.value_counts()
    held_types = [t for t, n in type_sizes.items() if n >= args.holdout_min]
    test_normal = test[test.y == 0]
    print(f"\nLeave-one-type-out over {len(held_types)} anomaly types (>= {args.holdout_min} sessions)...")

    rows = []
    for t in held_types:
        train_wo = train[(train.EvalAnomalyType.fillna("") != t).to_numpy(bool)]
        unseen = anomalies[(anomalies.EvalAnomalyType.fillna("") == t).to_numpy(bool)]  # every session of type t
        seen_test = test[(test.EvalAnomalyType.fillna("") == t).to_numpy(bool)]  # for comparison
        row = {"anomaly_type": t, "sessions": len(unseen), "distinct_sequences": unseen.SequenceHash.nunique()}
        for name, factory in (("logistic_regression", make_lr), ("random_forest", lambda: make_rf(100))):
            m = factory().fit(train_wo[feats].values, train_wo.y.values)
            row[f"{name}_recall_unseen"] = (m.predict_proba(unseen[feats].values)[:, 1] >= 0.5).mean()
            row[f"{name}_fpr_test_normals"] = (m.predict_proba(test_normal[feats].values)[:, 1] >= 0.5).mean()
            row[f"{name}_recall_when_seen"] = ((probs[name][(test.EvalAnomalyType.fillna("") == t).to_numpy(bool)] >= 0.5).mean()
                if len(seen_test) else np.nan)
        rows.append(row)
        print(f"  type {t:>3}: {len(unseen):>5} sessions | RF recall unseen {row['random_forest_recall_unseen']:.3f} "
              f"| LR recall unseen {row['logistic_regression_recall_unseen']:.3f}")

    pd.DataFrame(rows).to_csv(args.outputs / "holdout_types.csv", index=False)
    print(f"\nAll outputs written to {args.outputs}/ and {args.models}/")


if __name__ == "__main__":
    main()