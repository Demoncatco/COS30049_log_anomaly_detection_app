# Loghub HDFS_v1 reference files

Official preprocessed release of the HDFS_v1 dataset from Loghub (Zenodo record 8196385),
the base dataset named in the COS30049 Assignment 2 brief. Our raw input is `HDFS.log`
(obtained via the Kaggle mirror "loghub-cross-domain-logs-hdfs-bgl-openstack"); these files
are the ground truth we validate our own parsing against.

## What each file is used for

| File | Used for | Committed as |
|---|---|---|
| `HDFS_log_templates.csv` | Event templates E1-E29; `anomalous sessions build` matches lines against these | as-is (1.6 KB) |
| `anomaly_label.csv` | Normal/Anomaly label per block, joined onto sessions | gzipped |
| `Event_traces.csv` | Reference event sequences: `anomalous sessions validate`. Its `Type` column (anomaly subtype codes) is used only as an external check on clustering and for the held-out-category evaluation, never as a model feature | gzipped (125 MB raw, over GitHub's limit) |
| `Event_occurrence_matrix.csv` | Reproduction check for our own count features. **Not used as model input**: the brief requires us to build features ourselves | gzipped |
| `HDFS.npz` | Not used (numpy copy of Event_traces) | not committed |

Gzipped with `gzip -9 -n` (no timestamp, so re-compressing gives identical checksums).
pandas and all `anomalous` tools read `.csv.gz` directly.

## Checksums (SHA256)

Original uncompressed files, as downloaded:

| File | Bytes | SHA256 |
|---|---|---|
| HDFS_log_templates.csv | 1,607 | 92e5200c9ddd9c38730d1a983c957e2a36b34cf8bd9434a6eba46932b1c3b1d4 |
| anomaly_label.csv | 18,637,554 | 1c711ed6c8848fc3243fb4d092f172f31d128c8a6ec7f26ebba72ab931885ed8 |
| Event_traces.csv | 125,412,805 | 68cd80eac007b28f5ca10d8acceb104d61067e74e1c4eef2c6c6015b2d769d3c |
| Event_occurrence_matrix.csv | 53,099,247 | 59ab8b8a6d12f18f41b35e9eb0113655825b9bf9d9787c1a6f72fface7cc01a7 |
| HDFS.npz | 52,907,681 | 0ccfacd40ff339f7f1755906f8121c1589a20acb8a2a625839a5caa9f66d91a7 |

Committed gzipped files:

| File | SHA256 |
|---|---|
| anomaly_label.csv.gz | c2f43697c0faacf75c6c7c793cd3716c59dca60eedb7397aeca90706bb21061b |
| Event_traces.csv.gz | 4fb9ee056d215d24afc1a2c3245b55b2170ea32fb5292c3399949140c2de6667 |
| Event_occurrence_matrix.csv.gz | d509ac83b3ed5d622da3d8cb3338bfda727c664e026cb3280966f49fabf08f10 |

## Contents at a glance

575,061 block sessions: 558,223 Normal, 16,838 Anomaly. Every anomaly carries a numeric
`Type` code (largest groups: 5, 31, 3, 0); normal sessions have none. The codes are not
documented in the release, so we treat them as opaque group IDs.