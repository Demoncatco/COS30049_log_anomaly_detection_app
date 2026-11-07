# Anomalous
> Log anomaly detection app for COS30049  
> Powered by machine learning algorithms  
> Implements custom training techniques  

---

## 1. Install Frontend and Backend Dependencies
**For the full power of Anomalous, install *all* optional dependencies:**
```powershell
# Navigate to the frontend folder:
cd frontend

# Install the frontend dependencies:
npm install

# Return to the root folder:
cd ..

# Navigate to the backend folder:
cd backend

# Create a virtual environment (if you don't have one):
py -3.14 -m venv .venv

# Activate the virtual environment (always do this):
. .venv\Scripts\Activate.ps1

# Install the required dependencies to the environment:
pip install -e .[llm,dev]
```

## 2. Download Router and Investigator Models

1. `MiniCPM5-1B-Agentic-Tooluse-v3.Q4_K_M.gguf` (small tool-capable routing model)
  - Fast routing agent that uses tools to assemble a prompt for specialist agents
  - **Download it here:** https://huggingface.co/ewin-reg/MiniCPM5-1B-Agentic-Tooluse-v3-GGUF

2. `qwen2.5-coder-3b-instruct-q4_k_m.gguf` (small instructional parsing model)
  - Analyses the output data from tool calls for investigative responses to users
  - **Download it here:** https://huggingface.co/Qwen/Qwen2.5-Coder-3B-Instruct-GGUF

3. `nomic-embed-text-v1.5.Q4_K_M.gguf` (embedding model for log search, ~81 MiB)
  - Turns log chunks and search queries into vectors for the local vector store
  - **Download it here:** https://huggingface.co/nomic-ai/nomic-embed-text-v1.5-GGUF

Download the GGUFs and drop them into the `backend/models` folder!  
Check the embedding model works on your machine with `anomalous embed spike`.  
*Once implemented, the parsing model will report on machine learning outputs.*  

## 3. Launch the Anomalous Infrastructure
**Simply run the commands below (from the `backend` folder):**
```powershell
# Verify server persistence
anomalous server verify

# Launch the backend and frontend
anomalous server start

# Wait a moment for the frontend link
# Open it, and confirm backend status
# Close server from console: Ctrl + C

# Confirm ports are closed (optional):
anomalous cleanup free
```

---

## Detailed Setup Guide
If you want to contribute, follow these steps ❤️  

1. Clone the repository (I recommend GitHub Desktop)
2. Open project in VS Code (ensure AI coding is disabled)
3. In your terminal, navigate to the backend folder:
    ```powershell
    cd backend
    ```
4. Create a virtual environment to install dependencies in:
    ```powershell
    py -3.14 -m venv .venv
    ```
5. Activate the virtual environment when complete:
    ```
    . .venv\Scripts\Activate.ps1
    ```
6. Run *one* of these installation commands in your terminal
    ```powershell
    # RUN ONE OF THE FOLLOWING COMMANDS
    # Based on your local hardware...

    # Data pipeline and model training only (Assignment 2):
    pip install -e .

    # With the local LLM (llama-cpp-python, compiled from C++), based on your hardware:
    # For NVIDIA GPUs (CUDA Acceleration):
    CMAKE_ARGS="-DGGML_CUDA=ON" pip install -e .[llm]

    # For Apple Silicon MacBooks (Metal Acceleration):
    CMAKE_ARGS="-DGGML_METAL=ON" pip install -e .[llm]

    # For standard CPUs (enables vector instructions):
    pip install -e .[llm]

    # For development testing and code linting:
    pip install -e .[dev]
    ```
    You can now run any of the commands in the [reference examples](#-command-reference-examples) (with the .venv activated)
7. In your terminal, navigate to the frontend folder and install package.json dependencies:
    ```powershell
    cd frontend
    npm install
    ```
8. Launch the development server:
    ```powershell
    # This also spins-up the backend server:
    npm run dev
    ```
9. Open the link provided in terminal (ctrl+click)

---

## Project Structure
We created a CLI tool to generate this graph on the fly (see cli_tree.py):
```text
🏠 ./COS30049_log_anomaly_detection_app
├── 📁 backend/
│   ├── 📁 .pipeline_cache/
│   │   ├── 📄 cleaned_output_hdfs.csv
│   │   ├── 📄 raw_simulated_hdfs.log
│   │   └── ...
│   ├── 📁 api/
│   │   ├── 📄 analysis.py
│   │   ├── 📄 events.py
│   │   ├── 📄 logs.py
│   │   └── 📄 vault.py
│   ├── 📁 core/
│   │   ├── 📄 errors.py
│   │   ├── 📄 limits.py
│   │   ├── 📄 llm.py
│   │   └── 📄 model_integrity.py
│   ├── 📁 data/
│   │   ├── 📁 analysis/
│   │   │   ├── 📄 2ce4eed77a2e0da7ac571b2a01d4bf66cadf6302339af8b3a4ab8961e1d5a6f5-7bf8bc1625b81598.json
│   │   │   └── ...
│   │   └── 📁 index/
│   │       └── 📄 vectors.sqlite3
│   ├── 📁 models/
│   │   ├── 📄 .gitattributes
│   │   ├── 📄 anomaly_clusters.joblib
│   │   ├── 📄 feature_columns.json
│   │   ├── 📄 feature_labels.py
│   │   ├── 📄 HDFS_log_templates.csv
│   │   ├── 📄 MANIFEST.sha256
│   │   ├── 📄 MiniCPM5-1B-Agentic-Tooluse-v3.Q4_K_M.gguf
│   │   ├── 📄 ngram_next_event.joblib
│   │   ├── 📄 nomic-embed-text-v1.5.Q4_K_M.gguf
│   │   ├── 📄 normal_detectors.py
│   │   ├── 📄 qwen2.5-coder-3b-instruct-q4_k_m.gguf
│   │   ├── 📄 random_forest.joblib
│   │   ├── 📄 README.md
│   │   └── 📄 transforms.py
│   ├── 📁 services/
│   │   ├── 📄 actions.py
│   │   ├── 📄 detection.py
│   │   ├── 📄 explain.py
│   │   ├── 📄 hdfs_parsing.py
│   │   ├── 📄 indexer.py
│   │   ├── 📄 reasoning.py
│   │   └── 📄 vector_store.py
│   ├── 📁 tests/
│   │   ├── 📁 fixtures/
│   │   │   └── 📄 hdfs_eval.log
│   │   ├── 📁 results/
│   │   │   ├── 📄 retrieval_eval_keyword.csv
│   │   │   ├── 📄 retrieval_eval_keyword_summary.csv
│   │   │   ├── 📄 retrieval_eval_model.csv
│   │   │   ├── 📄 retrieval_eval_model_summary.csv
│   │   │   └── 📄 security_report.csv
│   │   ├── 📄 conftest.py
│   │   ├── 📄 hdfs_synth.py
│   │   ├── 📄 retrieval_eval.py
│   │   ├── 📄 router_eval.py
│   │   ├── 📄 test_detection.py
│   │   ├── 📄 test_indexer.py
│   │   ├── 📄 test_router_loop.py
│   │   ├── 📄 test_security.py
│   │   ├── 📄 test_vault.py
│   │   └── 📄 test_vector_store.py
│   ├── 📁 tools/
│   │   ├── 📄 cli_cleaner.py
│   │   ├── 📄 cli_cleanup.py
│   │   ├── 📄 cli_embed.py
│   │   ├── 📄 cli_features.py
│   │   ├── 📄 cli_models.py
│   │   ├── 📄 cli_pipeline.py
│   │   ├── 📄 cli_server.py
│   │   ├── 📄 cli_sessions.py
│   │   ├── 📄 cli_sim.py
│   │   ├── 📄 cli_tree.py
│   │   └── 📄 cli_verify.py
│   ├── 📁 vault/
│   │   ├── 📄 raw_simulated_hdfs.log
│   │   ├── 📄 raw_simulated_hdfs.yaml
│   │   └── ...
│   ├── 📄 cli.py
│   ├── 📄 main.py
│   └── 📄 pyproject.toml
├── 📁 docs/
│   ├── 📄 ComponentRegistry.md
│   └── 📄 EndpointRegistry.md
├── 📁 frontend/
│   ├── 📁 public/
│   │   ├── 📄 favicon.svg
│   │   └── 📄 icons.svg
│   ├── 📁 src/
│   │   ├── 📁 assets/
│   │   │   ├── 📄 hero.png
│   │   │   ├── 📄 react.svg
│   │   │   └── 📄 vite.svg
│   │   ├── 📁 components/
│   │   │   ├── 📁 layout/
│   │   │   │   ├── 📄 AppLayout.tsx
│   │   │   │   ├── 📄 index.ts
│   │   │   │   ├── 📄 PersistentTabs.tsx
│   │   │   │   ├── 📄 Sidebar.tsx
│   │   │   │   └── 📄 TabPanel.tsx
│   │   │   └── 📁 ui/
│   │   │       ├── 📄 AlertCard.tsx
│   │   │       ├── 📄 Badge.tsx
│   │   │       ├── 📄 BrandLogo.tsx
│   │   │       ├── 📄 Button.tsx
│   │   │       ├── 📄 ChatInputBar.tsx
│   │   │       ├── 📄 ClickableCard.tsx
│   │   │       ├── 📄 CodeBlock.tsx
│   │   │       ├── 📄 DetailTable.tsx
│   │   │       ├── 📄 DropdownMenu.tsx
│   │   │       ├── 📄 Dropzone.tsx
│   │   │       ├── 📄 index.ts
│   │   │       ├── 📄 MarkdownViewer.tsx
│   │   │       ├── 📄 MetricCard.tsx
│   │   │       ├── 📄 Modal.tsx
│   │   │       ├── 📄 PageHeader.tsx
│   │   │       ├── 📄 ProgressBar.tsx
│   │   │       ├── 📄 ResizableSplitter.tsx
│   │   │       ├── 📄 SearchBar.tsx
│   │   │       ├── 📄 SummaryCard.tsx
│   │   │       ├── 📄 TaskQueue.tsx
│   │   │       └── 📄 TaskRow.tsx
│   │   ├── 📁 hooks/
│   │   │   ├── 📄 useChatStream.ts
│   │   │   └── 📄 useTheme.tsx
│   │   ├── 📁 lib/
│   │   │   ├── 📄 types.ts
│   │   │   └── 📄 utils.ts
│   │   ├── 📁 pages/
│   │   │   ├── 📄 ChatPage.tsx
│   │   │   ├── 📄 MonitorPage.tsx
│   │   │   ├── 📄 ResultsPage.tsx
│   │   │   └── 📄 UploadPage.tsx
│   │   ├── 📁 services/
│   │   │   ├── 📄 api.ts
│   │   │   └── 📄 chat.ts
│   │   ├── 📁 styles/
│   │   │   └── 📄 index.css
│   │   ├── 📄 App.tsx
│   │   ├── 📄 Components.tsx
│   │   └── 📄 main.tsx
│   ├── 📄 .gitignore
│   ├── 📄 components.json
│   ├── 📄 eslint.config.js
│   ├── 📄 index.html
│   ├── 📄 package-lock.json
│   ├── 📄 package.json
│   ├── 📄 tsconfig.app.json
│   ├── 📄 tsconfig.json
│   ├── 📄 tsconfig.node.json
│   └── 📄 vite.config.ts
├── 📁 model/
│   └── ...
├── 📄 .gitignore
└── 📄 README.md
```

---

## Command Line Interface
Global help utility command:
```powershell
anomalous --help
```
You can dynamically load your own tools into this command scaffold.  
Just add a script starting with `cli_` to the `tools` folder!  

---

## 🛠️ Network Data Toolsuite

This project includes a modular, low-overhead CLI toolsuite designed to generate, process, and validate network data formats before they are passed into the local models.

### 💡 Why Streaming Matters
Traditionally, software loads an entire log file into your computer's RAM all at once. If a log file is 10 Gigabytes, a regular laptop will freeze or crash.  

Our tools are engineered using **streaming generators**. This means they read and write data **line-by-line** like water flowing through a pipe.  
Because the computer only looks at a single line at any given millisecond, you can process millions of log rows smoothly on low-spec hardware.  

---

## 🎛️ Command Reference Examples
You can test the entire pipeline ecosystem at once by running the following commands (inside the backend virtual environment):  

```powershell
cd backend
anomalous pipeline run-test --preset all
```

### 🧱 What is happening under the hood?
When you run the test command above, the orchestrator chains three separate python scripts together into an automated loop for all six supported data layouts:

1. **`cli_sim.py` (The Spawner):** Acts as a synthetic data simulator, mocking up raw text logs.
2. **`cli_cleaner.py` (The Filter):** Acts as an automatic brush, cleaning text, sorting messy lines, and formatting them into clean CSV tables.
3. **`cli_verify.py` (The Inspector):** Acts as a quality control inspector, checking numbers and structures to make sure the data won't crash our AI training.

---

### 1. Log Data Simulator (`sim`)
**Non-Technical Explanation:** Think of this tool as a "synthetic data factory". We don't have access to live cloud production systems, so this tool creates highly realistic, but fake system activity logs to generate training data.  

Supported logging template parameters: `vpc`, `w3c`, `clf`, `syslog`, `siem`, and `hdfs`.  

```powershell
# Generate 10,000 synthetic AWS-style VPC flow logs
anomalous sim generate --style vpc --count 10000 --output datasets/raw_vpc.log

# Generate 5,000 standard space-separated W3C web gateway proxy logs
anomalous sim generate --style w3c --count 5000 --output datasets/raw_proxy.log

# Generate 2,500 Common Log Format (CLF) Apache/Nginx web entries
anomalous sim generate --style clf --count 2500 --output datasets/raw_web.log

# Generate 4,000 dynamic multi-process Linux Syslog infrastructure events
anomalous sim generate --style syslog --count 4000 --output datasets/raw_syslog.log

# Generate 8,000 flattened Elastic Common Schema (ECS) style SIEM JSON entries
anomalous sim generate --style siem --count 8000 --output datasets/raw_siem.json

# Generate 3,500 space-separated Hadoop Distributed File System (HDFS) node logs
anomalous sim generate --style hdfs --count 3500 --output datasets/raw_hdfs.log
```

---

### 2. Log Processing Engine (`cleaner`)
**Non-Technical Explanation:** Raw server logs are incredibly messy, unorganized plain text strings. This tool acts as an "unstructured data translator". It reads the messy text line-by-line, ignores useless background noise or headers, and reorganizes the scattered values into a clean spreadsheet format (CSV).  

```powershell
# Extract structural features from a raw VPC cloud network dump file
anomalous cleaner clean --input datasets/raw_vpc.log --output datasets/clean_vpc.csv --preset vpc

# Normalize messy Syslog files while enforcing an instant filter string (like isolating only 'sshd' processes)
anomalous cleaner clean -i datasets/raw_syslog.log -o datasets/filtered_sshd.csv -p syslog -f "sshd"

# Convert messy raw HDFS clusters data into structured data tables
anomalous cleaner clean --input datasets/raw_hdfs.log --output datasets/clean_hdfs.csv --preset hdfs
```

---

### 3. Tokenizer Gatekeeper (`verify`)
**Non-Technical Explanation:** Before feeding data into an AI model, the format must be absolutely flawless. If a text field appears where a number should be, the training will break midway. This tool acts as a "Pre-flight Inspector". It scans cleaned CSV files to double-check that every column contains exactly the expected information.  

```powershell
# Verify that the extracted VPC data complies with cloud field layout dimensions
anomalous verify check --file datasets/clean_vpc.csv --style vpc

# Verify that processed SIEM logs are safe for AI context token loops
anomalous verify check --file datasets/clean_siem.csv --style siem

# Validate that HDFS columns match and thread identifiers are strictly numeric
anomalous verify check --file datasets/clean_hdfs.csv --style hdfs
```

---

### 4. End-to-End Orchestrator (`pipeline`)
**Non-Technical Explanation:** Instead of manually running `sim`, then running `cleaner`, and then running `verify` yourself, the pipeline acts as an centralized tester. It passes data through all three tool scripts automatically with a single command.  

```powershell
# Run a single target integration test tracking cloud metrics
anomalous pipeline run-test --preset vpc --count 1000

# Run an isolated end-to-end processing check on HDFS configurations
anomalous pipeline run-test --preset hdfs --count 750

# Execute a complete multi-format check with responsive layout head previews explicitly enabled (Default)
anomalous pipeline run-test --preset all --output

# Execute a complete multi-format validation check, explicitly suppressing visual terminal previews
anomalous pipeline run-test --preset all --count 500 --no-output
```

---

### 5. Session Builder (`sessions`)
**Non-Technical Explanation:** The cleaner turns each log line into a tidy row, but a single line doesn't tell you much. This tool gathers every line that mentions the same HDFS block into one "session" (the block's life story, from creation to deletion), and labels each line with an event type (E1 to E29) using the official Loghub templates. Sessions are what the model actually learns from.  

It also includes a checker that compares our sessions against the official Loghub release, block by block, so we can prove our parsing is correct.

```powershell
# Group cleaned HDFS lines into labelled sessions (--intervals adds seconds between events)
anomalous sessions build -i ../model/data/interim/hdfs_lines.csv -t ../model/data/reference/loghub_hdfs_v1/HDFS_log_templates.csv -l ../model/data/reference/loghub_hdfs_v1/anomaly_label.csv.gz -o ../model/data/processed/hdfs_sessions.csv.gz --intervals --unmatched ../model/data/interim/unmatched.txt

# Compare existing sessions against the official Loghub traces (exits with code 1 on any mismatch)
anomalous sessions validate -s ../model/data/processed/hdfs_sessions.csv.gz -r ../model/data/reference/loghub_hdfs_v1/Event_traces.csv.gz

# Session files also have their own verify style (gzipped files work everywhere)
anomalous verify check -f ../model/data/processed/hdfs_sessions.csv.gz -s hdfs-sessions
```

---

### 6. Real HDFS Data (Assignment 2)
The full raw `HDFS.log` (1.5 GB, ~11M lines) is too large for GitHub, so place it at `model/data/raw/HDFS.log` (gitignored; checksums are in `model/data/MANIFEST.txt`). Then, from the `backend` folder:

```powershell
# 1. Structure raw lines into columns, keeping only block-related lines
anomalous cleaner clean -i ../model/data/raw/HDFS.log -o ../model/data/interim/hdfs_lines.csv -p hdfs -f blk_

# 2. Integrity gate on the line-level CSV
anomalous verify check -f ../model/data/interim/hdfs_lines.csv -s hdfs

# 3. Build sessions and validate them against the official release in one go
anomalous sessions build -i ../model/data/interim/hdfs_lines.csv -t ../model/data/reference/loghub_hdfs_v1/HDFS_log_templates.csv -l ../model/data/reference/loghub_hdfs_v1/anomaly_label.csv.gz -o ../model/data/processed/hdfs_sessions.csv.gz --intervals --unmatched ../model/data/interim/unmatched.txt --validate-against ../model/data/reference/loghub_hdfs_v1/Event_traces.csv.gz

# 4. Integrity gate on the session-level output
anomalous verify check -f ../model/data/processed/hdfs_sessions.csv.gz -s hdfs-sessions
```

---

### 7. Feature Builder (`features`)
**Non-Technical Explanation:** Machine learning models can't read a list of events like "E5 E22 E9". This tool turns every session into a fixed row of 41 numbers the model can learn from, how often each event happened, how long the session lasted, whether any normal step of a block's life went missing, and how many error-type events appeared.

```powershell
# Build features, split sessions by time (earliest 70% train / latest 30% test), attach anomaly
# types for evaluation, and check our event counts against Loghub's official matrix
anomalous features build -s ../model/data/processed/hdfs_sessions.csv.gz -t ../model/data/reference/loghub_hdfs_v1/HDFS_log_templates.csv -o ../model/data/processed/hdfs_features.csv.gz --split-quantile 0.7 -r ../model/data/reference/loghub_hdfs_v1/Event_traces.csv.gz --check-matrix ../model/data/reference/loghub_hdfs_v1/Event_occurrence_matrix.csv.gz

# Re-run just the count check on an existing features file
anomalous features check -f ../model/data/processed/hdfs_features.csv.gz -m ../model/data/reference/loghub_hdfs_v1/Event_occurrence_matrix.csv.gz
```

---

### 8. Model Training (`model/src/models`)
Trains the Logistic Regression baseline and the Random Forest, then evaluates both four ways:

1. On the time-split test set (trained on the earliest 70% of sessions, tested on the latest 30%).
2. On test sessions whose exact event sequence never appeared in training.
3. On the stricter subset whose event-count vector never appeared in training (the hardest slice).
4. By leaving each anomaly type out of training in turn and checking how much of it is still caught.

Run from the **repo root**:

```powershell
python model/src/models/train_classifiers.py --features model/data/processed/hdfs_features.csv.gz
```

Outputs: trained models in `model/models/`; metrics, figures and test-set predictions in `model/outputs/`. Add `--skip-holdout` for a faster run without the leave-one-type-out experiment.

Random Forest scores can differ by a session or two on library versions other than the ones pinned in `model/env.yml`.

---

### 9. Using a Trained Model for Prediction
The saved models take the 41 feature columns listed in `model/models/feature_columns.json`, in that order, and return the probability that each session is an anomaly. A session is flagged when that probability is 0.5 or higher (the threshold used for all reported results).

Run this from the **repo root** (inside the conda or venv environment):

```python
import json
import sys

import joblib
import pandas as pd

sys.path.insert(0, "model/src/models")  # lets the saved Logistic Regression find its transforms

model = joblib.load("model/models/random_forest.joblib")  # or logistic_regression.joblib
feature_cols = json.loads(open("model/models/feature_columns.json").read())

sessions = pd.read_csv("model/data/processed/hdfs_features.csv.gz")
sessions["anomaly_probability"] = model.predict_proba(sessions[feature_cols].values)[:, 1]
sessions["predicted"] = (sessions.anomaly_probability >= 0.5).map({True: "Anomaly", False: "Normal"})

print(sessions[["BlockId", "anomaly_probability", "predicted"]].head())
```

The normal-only detectors work on event sequences rather than the feature columns. With the same `sys.path` line, `joblib.load("model/models/ngram_next_event.joblib")` gives a model whose `predict()` takes a list of sessions, each a list of event IDs (e.g. `[["E5", "E22"]]`), and whose `first_surprise()` says which event in a session looked wrong. `joblib.load("model/models/pca_residual.joblib")` gives the PCA detector, whose `predict()` takes the 29 event-count columns (`f_cnt_E1` to `f_cnt_E29`, in order). Both return 1 for anomaly and 0 for normal.

To score a new HDFS log, run it through steps 1 to 3 of [Real HDFS Data](#6-real-hdfs-data-assignment-2), then `anomalous features build` without `--split-quantile`, and point the snippet at that features file. Sessions must be built with `--intervals`; without it the gap features are skipped and the file has 39 columns instead of the 41 the models expect.

---

### 10. Clustering the Anomalies (`cluster_anomalies.py`)
Groups the 16,838 anomaly sessions into clusters without using any labels, then describes each cluster by how its average features differ from all anomalies. It also saves real example sessions closest to each cluster's centre, and checks the clusters against Loghub's anomaly types. Run from the **repo root**:

```powershell
python model/src/models/cluster_anomalies.py --features model/data/processed/hdfs_features.csv.gz --sessions model/data/processed/hdfs_sessions.csv.gz
```

Outputs in `model/outputs/`: `clustering_k_selection.csv/.png` (elbow and silhouette for K = 2 to 10), `clustering_composition.csv`, `clustering_profiles.csv/.png`, `clustering_examples.csv` and `clustering_assignments.csv.gz`. The fitted model is saved as `model/models/anomaly_clusters.joblib`. Use `--k` to profile a different number of clusters (default 6).

---

### 11. Normal-Only Detectors (`train_normal_detector.py`)
Trains detectors on normal training sessions only, so every anomaly type is new to them: the N-gram next-event model from DeepLog (Du et al., 2017) with DeepLog's top-g rule, and the PCA residual detector of Xu et al. (2009), fitted on both TF-IDF weighted and raw event counts as in that paper. Compares them with the classifiers on the same test set, including how well each catches anomaly types it never learned. Run from the **repo root**, after `train_classifiers.py` (it reads that script's predictions and leave-one-type-out results):

```powershell
python model/src/models/train_normal_detector.py --features model/data/processed/hdfs_features.csv.gz --sessions model/data/processed/hdfs_sessions.csv.gz --sweep
```

Outputs in `model/outputs/`: `metrics_normal_only.csv`, `unseen_type_recall.csv/.png`, `ngram_history_sensitivity.csv` (from `--sweep`, about 30 seconds extra) and `predictions_normal_only_test.csv.gz`. In these files `pca` is the TF-IDF version and `pca_raw` the raw-count version. Models are saved as `model/models/ngram_next_event.joblib` and `pca_residual.joblib` (TF-IDF version; the raw-count version is evaluated but not saved).

---

### 12. Second System: OpenStack
Checks whether the normal-only detectors work on a different distributed system. The Loghub OpenStack logs (2,069 virtual machine sessions, 4 labelled anomalies) are committed in gzipped form, so this runs without any download. Run from the **repo root**:

```powershell
python model/src/data/build_openstack_sessions.py --input-dir model/data/reference/loghub_openstack --output model/data/processed/openstack_sessions.csv.gz --templates model/data/processed/openstack_templates.csv
python model/src/models/evaluate_openstack.py --sessions model/data/processed/openstack_sessions.csv.gz
```

The first script groups lines by VM instance, turns each message into an event type by masking its variable parts, and extracts the "Took *x* seconds to ..." timings. Its output has the same columns as the HDFS sessions file (with `SessionId` in place of `BlockId`). The second script fits the n-gram, PCA and a timing-value detector on `openstack_normal1.log` and tests on the other two files. Outputs in `model/outputs/`: `metrics_openstack.csv`, `openstack_parameter_summary.csv`, `predictions_openstack_test.csv` and `openstack_build_times.png`. Models are saved as `model/models/openstack_ngram.joblib` and `openstack_parameters.joblib`.

---

### 13. Regenerating All Results
The processed sessions and features are committed, so all results can be rebuilt from the **repo root** in about 5 minutes. Run in this order, since the last script reads the classifiers' outputs:

```powershell
python model/src/models/train_classifiers.py --features model/data/processed/hdfs_features.csv.gz
python model/src/models/cluster_anomalies.py --features model/data/processed/hdfs_features.csv.gz --sessions model/data/processed/hdfs_sessions.csv.gz
python model/src/models/train_normal_detector.py --features model/data/processed/hdfs_features.csv.gz --sessions model/data/processed/hdfs_sessions.csv.gz --sweep
python model/src/data/build_openstack_sessions.py --input-dir model/data/reference/loghub_openstack --output model/data/processed/openstack_sessions.csv.gz --templates model/data/processed/openstack_templates.csv
python model/src/models/evaluate_openstack.py --sessions model/data/processed/openstack_sessions.csv.gz
```

To rebuild the sessions and features themselves from the raw log first, follow [Real HDFS Data](#6-real-hdfs-data-assignment-2) and then [Feature Builder](#7-feature-builder-features). These commands overwrite committed files; to discard local results afterwards, run `git restore model/data model/models model/outputs`.

---

### Conda Environment (for markers)
```powershell
conda env create -f model/env.yml
conda activate anomalous
pip install -e backend --no-deps
```
The last line registers the `anomalous` command without installing the server and local-LLM packages, which the data pipeline and training don't need.

---

## TODO
- ~~Collect and clean more training data~~
- ~~Complete development tools and onboarding~~
- Confirm complete alignment of backend/frontend
- Create uniform frontend stylesheets 📝
- Replace index.tsx and App.tsx