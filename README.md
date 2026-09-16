# Anomalous
> Log anomaly detection app for COS30049  
> Powered by a (model name here) variant  
> Incorporates custom training techniques  

---

## Quick Start Guide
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
4. Run *one* of these installation commands in your terminal
    ```powershell
    # RUN ONE OF THE FOLLOWING COMMANDS
    # Based on your local hardware...

    # For NVIDIA GPUs (CUDA Acceleration):
    CMAKE_ARGS="-DGGML_CUDA=ON" pip install -e .

    # For Apple Silicon MacBooks (Metal Acceleration):
    CMAKE_ARGS="-DGGML_METAL=ON" pip install -e .

    # For standard CPUs (enables vector instructions):
    pip install -e .
    ```
    If you're a developer, I recommend adding the `[dev]` tag for the optional dependencies:
    ```powershell
    # Don't forget to add your hardware tags in front (if needed)
    pip install -e .[dev]
    ```
    You can now run any of the commands in the [reference examples](#-command-reference-examples) (with the .venv activated)
3. In your terminal, navigate to the frontend folder and install package.json dependencies:
    ```powershell
    cd frontend
    npm install
    ```
4. Launch the development server:
    ```powershell
    # This also spins-up the backend server
    npm run dev
    ```
5. Open the link provided in terminal (ctrl+click)

---

## Project Structure
```text
COS30049_log_anomaly_detection_app/  # Repository root folder
    README.md                        # Project overview and quick start

    backend/                         # Python application (powered by FastAPI)
        cli.py                       # Main terminal entrypoint (command scaffold)
        tools/
            cli_sim.py               # Traffic simulator training data generator
            cli_cleaner.py           # High-throughput streaming data sanitizer
            cli_verify.py            # Tokenizer pre-flight validation checker
            cli_pipeline.py          # End-to-end integration test runner

    frontend/                        # React application (powered by Vite)
        public/                      # Static assets (icons, images, etc)
        src/                         # Main application source code
            assets/                  # Global stylesheets and static images
            components/              # Reusable widgets (tables, charts, etc)
            hooks/                   # Custom react hooks (events for log parsing)
            services/                # FastAPI configurations for backend access
            App.tsx                  # Main dashboard layout manager
            main.tsx                 # The frontend entry point for DOM mount
        index.html                   # Application root and HTML startup
        package.json                 # Scripts, dependencies, and metadata
        vite.config.js               # Plugin and building configuration
    
    model/                           # Data parsing tools and embeddings
```

---

## Command Line Interface
Global help utility command:
```powershell
anomalous --help
```
You can dynamically load your own tools into this command scaffold.  
Just add a script starting with `cli_` to the `tools` folder!  

## 🛠️ Network Data Toolsuite

This project includes a modular, low-overhead CLI toolsuite designed to generate, process, and validate network data formats before they are passed into the LoRA model tokenizer.  
Every tool is engineered using streaming generators to ensure they run efficiently on low-spec hardware (such as laptops or a Raspberry Pi) with near-zero memory footprint.  

---

### 🎛️ Command Reference Examples
You can test all of these tools by running the following commands (inside the backend virtual environment):  

```powershell
cd backend
python anomalous pipeline run-test
```

This will run the following tools:

1. cli_sim.py (simulated generation of network traffic logs)
2. cli_cleaner.py (automated parsing and scrubbing of raw logs)
3. cli_verify.py (assess integrity of cleaned CSV training data)

#### 1. Network Traffic Simulator (`sim`)
Generates millions of clean synthetic records directly into structured files without packing them into memory.  
Supported styles: `vpc` (space-delimited cloud format) and `w3c` (web proxy comma-separated format).  
Navigate to the backend folder before running commands: `cd backend`  

```powershell
# Generate 10,000 synthetic AWS-style VPC flow logs
python anomalous sim generate --style vpc --count 10000 --output datasets/raw_vpc.log

# Generate 5,000 synthetic W3C web gateway proxy logs
python anomalous sim generate --style w3c --count 5000 --output datasets/raw_proxy.csv
```

#### 2. Log Processing Engine (`cleaner`)
Streams messy, unstructured logs or third-party datasets line-by-line, splitting fields by regular expressions and mapping them cleanly to strict CSV templates.  

```powershell
# Clean a messy network dump using the VPC layout parser
python anomalous cleaner clean --input datasets/raw_vpc.log --output datasets/clean_vpc.csv --preset vpc

# Clean logs while applying an instant fuzzy search filter (isolate only "REJECT" states, for example)
python anomalous cleaner clean -i datasets/raw_vpc.log -o datasets/filtered_rejects.csv -p vpc -f "REJECT"
```

#### 3. Tokenizer Gatekeeper (`verify`)
Acts as a pre-flight integrity checker. It audits the training data, layout column widths, and variable configurations of the processed files to prevent a model's tokenizer loops from crashing during training.  

```powershell
# Verify that your cleaned file perfectly adheres to cloud structural rules
python anomalous verify check --file datasets/clean_vpc.csv --style vpc

# Verify web proxy CSV files for token safety
python anomalous verify check --file datasets/clean_proxy.csv --style w3c
```

#### 4. End-to-End Orchestrator (`pipeline`)
Runs a localized simulation test of all training tools. It pipes synthetic logs through the cleaner, dumps them into temporary caches, and validates them under a single execution context.  

```powershell
# Run a full integration run using the cloud VPC matrix profile
python anomalous pipeline run-test --preset vpc --count 2000

# Run a full integration run using the web W3C profile layout
python anomalous pipeline run-test --preset w3c --count 1500
```

---

## TODO
- Collect and clean more training data
- Complete development tools and onboarding
- Create uniform frontend stylesheets 📝
- Replace index.tsx and App.tsx
