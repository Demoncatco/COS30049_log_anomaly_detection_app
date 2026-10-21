"""
Apply the normal-only detectors (N-gram, PCA, and ParameterGaussian on "Took <x> seconds" values)
to OpenStack VM sessions. Fit on openstack_normal1.log, test on the other two files. With only 4
anomalies, the false-alarm rate is the more reliable number.
"""
import argparse
from pathlib import Path

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from normal_detectors import NGramNextEvent, ParameterGaussian, PCAResidual


def score(y, pred):
    tp = int((pred & y).sum()); fp = int((pred & ~y).sum()); fn = int((~pred & y).sum())
    return {"anomalies_caught": tp, "anomalies": int(y.sum()), "false_alarms": fp,
            "normal_sessions": int((~y).sum()), "false_alarm_rate": fp / max((~y).sum(), 1),
            "precision": tp / max(tp + fp, 1), "recall": tp / max(tp + fn, 1),
            "f1": 2 * tp / max(2 * tp + fp + fn, 1)}


def plot_build_times(train, test, model, path):
    col = "Took_build_sec"
    mean, std = model.mean[model.columns.index(col)], model.std[model.columns.index(col)]
    fig, ax = plt.subplots(figsize=(9, 3.8))
    normal = test.loc[test.Label == "Normal", col].dropna()
    ax.hist(train[col].dropna(), bins=60, alpha=0.5, color="#9bb7d4", label=f"Normal, training ({len(train):,})")
    ax.hist(normal, bins=60, alpha=0.6, color="#3b6ea5", label=f"Normal, test ({len(normal):,})")
    for i, v in enumerate(test.loc[test.Label == "Anomaly", col]):
        ax.axvline(v, color="#c0504d", lw=2, label="Labelled anomaly (test)" if i == 0 else None)
    ax.axvline(mean + model.z_threshold * std, color="black", ls="--", lw=1,
               label=f"Threshold (training mean + {model.z_threshold} sd)")
    ax.set_xlabel("Seconds to build the VM instance")
    ax.set_ylabel("VM instances")
    ax.set_title("OpenStack: the anomalies are slow builds, not unusual events", fontweight="bold")
    ax.legend(fontsize=8, frameon=False)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    fig.tight_layout()
    fig.savefig(path, dpi=200)
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--sessions", required=True, type=Path, help="Output of build_openstack_sessions.py.")
    ap.add_argument("--outputs", default=Path("model/outputs"), type=Path)
    ap.add_argument("--models", default=Path("model/models"), type=Path)
    args = ap.parse_args()

    s = pd.read_csv(args.sessions)
    s["events"] = s.EventSequence.str.split()
    event_ids = sorted({e for seq in s.events for e in seq}, key=lambda e: int(e[1:]))
    counts = pd.DataFrame([pd.Series(seq).value_counts() for seq in s.events]).reindex(
        columns=event_ids).fillna(0).to_numpy()
    took_cols = [c for c in s.columns if c.startswith("Took_")]
    train_mask = ((s.Split == "train") & (s.Label == "Normal")).to_numpy()
    train, test = s[train_mask], s[(s.Split == "test").to_numpy()].copy()
    y = (test.Label == "Anomaly").to_numpy()
    print(f"Fitting on {len(train):,} normal training VMs; testing on {len(test):,} "
          f"({int(y.sum())} anomalous); {len(event_ids)} event types; values: {', '.join(took_cols)}")

    ngram = NGramNextEvent(history=10, top_g=9).fit(train.events)
    pca = PCAResidual(weighting="tfidf").fit(counts[train_mask])
    pca_raw = PCAResidual(weighting="raw").fit(counts[train_mask])
    params = ParameterGaussian().fit(train[took_cols])
    test_counts = counts[(s.Split == "test").to_numpy()]
    test["ngram"] = ngram.predict(test.events)
    test["pca"] = pca.predict(test_counts)
    test["pca_raw"] = pca_raw.predict(test_counts)
    test["parameters"] = params.predict(test)
    test["ngram_or_parameters"] = test.ngram | test.parameters
    joblib.dump(ngram, args.models / "openstack_ngram.joblib")
    joblib.dump(params, args.models / "openstack_parameters.joblib")

    detectors = ["ngram", "pca", "pca_raw", "parameters", "ngram_or_parameters"]
    metrics = pd.DataFrame([{"detector": d, **score(y, test[d].to_numpy().astype(bool))} for d in detectors])
    metrics.to_csv(args.outputs / "metrics_openstack.csv", index=False)
    print("\n" + metrics.to_string(index=False, float_format=lambda v: f"{v:.3f}"))

    # Which value raised each parameter alarm (error analysis)
    worst = params.explain(test)
    test["parameters_worst_value"] = [c for c, _ in worst]
    test["parameters_worst_z"] = [z for _, z in worst]
    by_value = (test[test.parameters == 1].groupby(["Label", "parameters_worst_value"]).size()
                .rename("sessions").reset_index())
    print("\nParameter alarms by the value that triggered them\n" + by_value.to_string(index=False))
    shift = pd.DataFrame({"train_mean": train[took_cols].mean(), "train_sd": train[took_cols].std(ddof=0),
                          "test_normal_mean": test.loc[~y, took_cols].mean(),
                          "anomaly_mean": test.loc[y, took_cols].mean()})
    shift["test_normal_shift_sd"] = (shift.test_normal_mean - shift.train_mean) / shift.train_sd
    shift.to_csv(args.outputs / "openstack_parameter_summary.csv")
    print("\nTiming values: training vs test\n" + shift.to_string(float_format=lambda v: f"{v:.3f}"))

    cols = ["SessionId", "Label", "SourceFile", "NumEvents", *took_cols, *detectors,
            "parameters_worst_value", "parameters_worst_z"]
    test[cols].to_csv(args.outputs / "predictions_openstack_test.csv", index=False)
    print("\nThe labelled anomalies\n" + test.loc[y, ["SessionId", *took_cols, *detectors]].to_string(index=False))
    plot_build_times(train, test, params, args.outputs / "openstack_build_times.png")
    print(f"\nAll outputs written to {args.outputs}/ and {args.models}/")


if __name__ == "__main__":
    main()