"""
Cluster the anomaly class without using labels, then describe each cluster.

Method
  - Only Anomaly sessions are clustered, so every cluster is 100% anomalous
   and has to be described by what its members have in common.
  - Same 41 features as the classifiers, with signed log1p + standard scaling so that counts in the
    hundreds don't swamp yes/no flags.
  - KMeans for K = 2..10, scored with inertia (elbow) and silhouette. Plain KMeans rather than
    MiniBatchKMeans: the anomaly class is only 16,838 sessions, so the exact algorithm runs in
    about a second per K and there is nothing to gain from the mini-batch approximation.
  - Loghub's anomaly Type codes are never used for clustering. They are cross-tabulated afterwards
    as an external check that the clusters found real structure.

Describing a cluster
  For each cluster, each feature's mean is compared with its mean over all anomalies, in standard
  deviations of the scaled feature. The largest differences in either direction describe the
  cluster, and features that are absent in the cluster but common overall are flagged, since a
  missing step is often the clearest signal. Real example sessions closest to each centroid are
  saved with their event sequences.
"""
import argparse
from pathlib import Path

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler

from feature_labels import EVENT_DESCRIPTIONS, readable
from transforms import signed_log1p

SEED = 42
SILHOUETTE_SAMPLE = 10_000  # silhouette is O(n^2); a fixed random sample keeps it to seconds


def make_pipeline(k):
    return Pipeline([
        ("log", FunctionTransformer(signed_log1p)),
        ("scale", StandardScaler()),
        ("kmeans", KMeans(n_clusters=k, n_init=10, random_state=SEED)),
    ])


def plot_k_selection(table, chosen, path):
    fig, (left, right) = plt.subplots(1, 2, figsize=(11, 4))
    left.plot(table.k, table.inertia, "o-", color="#3b6ea5")
    left.set_title("Elbow: within-cluster spread", fontweight="bold")
    left.set_ylabel("Inertia (lower = tighter clusters)")
    right.plot(table.k, table.silhouette, "o-", color="#3b6ea5")
    right.set_title("Silhouette score", fontweight="bold")
    right.set_ylabel("Silhouette (higher = better separated)")
    for ax in (left, right):
        ax.axvline(chosen, color="#c0504d", ls="--", lw=1)
        ax.set_xlabel("Number of clusters (K)")
        ax.set_xticks(table.k)
        for side in ("top", "right"):
            ax.spines[side].set_visible(False)
    fig.suptitle(f"Choosing K for the anomaly sessions (chosen K = {chosen}, dashed)", fontsize=11)
    fig.tight_layout()
    fig.savefig(path, dpi=200)
    plt.close(fig)


def plot_profiles(z, sizes, names, path, top_n=3):
    """Heatmap of the features that most distinguish at least one cluster."""
    keep = []
    for c in z.index:
        for f in z.loc[c].abs().sort_values(ascending=False).index[:top_n]:
            if f not in keep:
                keep.append(f)
    data = z[keep].clip(-3, 3)
    fig, ax = plt.subplots(figsize=(1.0 + 0.62 * len(keep), 1.4 + 0.55 * len(z)))
    im = ax.imshow(data.values, cmap="RdBu_r", vmin=-3, vmax=3, aspect="auto")
    ax.set_xticks(range(len(keep)), [readable(f) for f in keep], rotation=50, ha="right", fontsize=8)
    ax.set_yticks(range(len(z)), [f"C{c}" + (f": {names[c]}" if c in names else "") + f" ({sizes[c]:,})"
                                  for c in z.index], fontsize=8.5)
    for i in range(len(z)):
        for j, f in enumerate(keep):
            v = z.loc[z.index[i], f]
            ax.text(j, i, f"{v:+.1f}", ha="center", va="center", fontsize=7,
                    color="white" if abs(v) > 2 else "black")
    cbar = fig.colorbar(im, ax=ax, fraction=0.025)
    cbar.set_label("Std devs from all anomalies\n(colour capped at ±3)", fontsize=8)
    ax.set_title("What makes each anomaly cluster different", fontweight="bold")
    fig.tight_layout()
    fig.savefig(path, dpi=200, bbox_inches="tight")
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--features", required=True, type=Path, help="Output of 'anomalous features build'.")
    ap.add_argument("--sessions", required=True, type=Path, help="Output of 'anomalous sessions build' (for example sequences).")
    ap.add_argument("--outputs", default=Path("model/outputs"), type=Path)
    ap.add_argument("--models", default=Path("model/models"), type=Path)
    ap.add_argument("--k", default=6, type=int, help="Number of clusters to profile (chosen from the K-selection table).")
    ap.add_argument("--k-max", default=10, type=int)
    ap.add_argument("--examples", default=3, type=int, help="Example sessions saved per cluster.")
    args = ap.parse_args()
    args.outputs.mkdir(parents=True, exist_ok=True)
    args.models.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(args.features, dtype={"EvalAnomalyType": "string"})
    feats = [c for c in df.columns if c.startswith("f_")]
    anom = df[df.Label == "Anomaly"].reset_index(drop=True)
    X = anom[feats].values.astype(float)
    print(f"Clustering {len(anom):,} anomaly sessions ({anom[feats].drop_duplicates().shape[0]:,} distinct "
          f"feature vectors) on {len(feats)} features")

    # 1. Choose K
    rows = []
    for k in range(2, args.k_max + 1):
        pipe = make_pipeline(k).fit(X)
        Z = pipe[:-1].transform(X)
        labels = pipe[-1].labels_
        sizes = np.bincount(labels)
        rows.append({"k": k, "inertia": pipe[-1].inertia_,
                     "silhouette": silhouette_score(Z, labels, sample_size=min(SILHOUETTE_SAMPLE, len(Z)),
                                                    random_state=SEED),
                     "smallest_cluster": sizes.min(), "largest_cluster": sizes.max()})
    ksel = pd.DataFrame(rows)
    ksel["silhouette_gain"] = ksel.silhouette.diff()
    ksel.to_csv(args.outputs / "clustering_k_selection.csv", index=False)
    print("\n" + ksel.to_string(index=False, float_format=lambda v: f"{v:.3f}"))
    plot_k_selection(ksel, args.k, args.outputs / "clustering_k_selection.png")

    # 2. Final clustering
    pipe = make_pipeline(args.k).fit(X)
    joblib.dump(pipe, args.models / "anomaly_clusters.joblib")
    Z = pipe[:-1].transform(X)
    anom["Cluster"] = pipe[-1].labels_
    sizes = anom.Cluster.value_counts().sort_index()

    # Label check the brief asks for, then Loghub types as the external check
    comp = pd.crosstab(anom.Cluster, anom.Label).rename(columns=lambda c: f"label_{c}")
    types = pd.crosstab(anom.Cluster, anom.EvalAnomalyType.fillna("none"))
    types = types[types.sum().sort_values(ascending=False).index]
    composition = pd.concat([sizes.rename("sessions"), comp, types.add_prefix("type_")], axis=1)
    composition.to_csv(args.outputs / "clustering_composition.csv")
    print(f"\nCluster composition (rows: cluster, columns: Loghub anomaly type)\n{types.to_string()}")

    # 3. Profiles: cluster mean vs overall mean
    zmeans = pd.DataFrame(Z, columns=feats).groupby(anom.Cluster).mean()
    raw_means = anom.groupby("Cluster")[feats].mean()
    overall = anom[feats].mean()
    share_present = (anom[feats] != 0).groupby(anom.Cluster).mean()
    overall_present = (anom[feats] != 0).mean()
    profile_rows = []
    for c in zmeans.index:
        for f in feats:
            profile_rows.append({
                "cluster": c, "feature": f, "description": readable(f),
                "cluster_mean": raw_means.loc[c, f], "overall_mean": overall[f],
                "difference_sd": zmeans.loc[c, f],
                "share_nonzero_in_cluster": share_present.loc[c, f], "share_nonzero_overall": overall_present[f],
                "absent_in_cluster": bool(share_present.loc[c, f] < 0.05 and overall_present[f] >= 0.25),
            })
    profiles = pd.DataFrame(profile_rows)
    profiles["rank_in_cluster"] = profiles.groupby("cluster").difference_sd.transform(
        lambda s: s.abs().rank(ascending=False, method="first")).astype(int)
    profiles.sort_values(["cluster", "rank_in_cluster"]).to_csv(args.outputs / "clustering_profiles.csv", index=False)

    print("\nTop distinguishing features per cluster (difference from all anomalies, in std devs)")
    for c in zmeans.index:
        top = profiles[(profiles.cluster == c) & (profiles.rank_in_cluster <= 3)].sort_values("rank_in_cluster")
        absent = profiles[(profiles.cluster == c) & profiles.absent_in_cluster].description.tolist()
        dominant = types.loc[c].idxmax()
        print(f"\nC{c}  {sizes[c]:,} sessions | most common Loghub type: {dominant} "
              f"({types.loc[c, dominant] / sizes[c]:.0%})")
        for r in top.itertuples():
            print(f"    {r.difference_sd:+6.2f}  {r.description}: {r.cluster_mean:.2f} vs {r.overall_mean:.2f} overall")
        if absent:
            print(f"    never/rarely present (common in other anomalies): {', '.join(absent)}")

    # 4. The sessions closest to each centroid, one per distinct sequence
    seqs = pd.read_csv(args.sessions, usecols=["BlockId", "EventSequence", "FirstTimestamp", "LastTimestamp"])
    anom = anom.merge(seqs, on="BlockId", how="left", validate="one_to_one")
    dist = np.linalg.norm(Z - pipe[-1].cluster_centers_[anom.Cluster], axis=1)
    anom["distance_to_centre"] = dist
    examples = (anom.sort_values("distance_to_centre")
                .drop_duplicates(["Cluster", "EventSequence"])
                .groupby("Cluster").head(args.examples))
    examples["readable_sequence"] = examples.EventSequence.str.split().apply(
        lambda s: " -> ".join(f"{e} ({EVENT_DESCRIPTIONS.get(e, '?')})" for e in s[:25])
        + (f" ... (+{len(s) - 25} more)" if len(s) > 25 else ""))
    examples[["Cluster", "BlockId", "EvalAnomalyType", "distance_to_centre", "f_num_events",
              "f_duration_sec", "EventSequence", "readable_sequence"]].sort_values(
        ["Cluster", "distance_to_centre"]).to_csv(args.outputs / "clustering_examples.csv", index=False)

    plot_profiles(zmeans, sizes, {}, args.outputs / "clustering_profiles.png")
    anom[["BlockId", "Cluster", "EvalAnomalyType", "Split"]].to_csv(
        args.outputs / "clustering_assignments.csv.gz", index=False)
    print(f"\nAll outputs written to {args.outputs}/ and {args.models}/")


if __name__ == "__main__":
    main()