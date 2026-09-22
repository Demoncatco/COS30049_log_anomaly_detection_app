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

## 🎛️ Command Reference Examples
You can test all of these tools by running the following commands (inside the backend virtual environment):  

```powershell
cd backend
anomalous pipeline run-test --preset all
```

This will sequentially execute all five available network logging formats (`vpc`, `w3c`, `clf`, `syslog`, `siem`) in a single pipeline test.  

1. cli_sim.py (simulated generation of network traffic logs)
2. cli_cleaner.py (automated parsing and scrubbing of raw logs)
3. cli_verify.py (assess integrity of cleaned CSV training data)

### 1. Network Traffic Simulator (`sim`)
Generates structurally compliant log data using memory-efficient streams to completely avoid RAM bottlenecks.  
Supported logging template parameters: `vpc`, `w3c`, `clf`, `syslog`, and `siem`.  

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
```

### 2. Log Processing Engine (`cleaner`)
Streams unparsed logs line-by-line, dynamically discarding trailing header data rows by checking structural fields, before transforming properties into tabular CSV templates.

```powershell
# Extract structural features from a raw VPC cloud network dump file
anomalous cleaner clean --input datasets/raw_vpc.log --output datasets/clean_vpc.csv --preset vpc

# Normalize messy Syslog files while enforcing an instant filter string (like isolating only 'sshd' processes)
anomalous cleaner clean -i datasets/raw_syslog.log -o datasets/filtered_sshd.csv -p syslog -f "sshd"
```

### 3. Tokenizer Gatekeeper (`verify`)
Acts as a pre-flight dataset analyzer. It screens the formatted CSV files, counting boundaries and evaluating variable types (like numeric server transaction codes) to guarantee the LoRA model tokenizer loops won't crash during training.

```powershell
# Verify that the extracted VPC data complies with cloud field layout dimensions
anomalous verify check --file datasets/clean_vpc.csv --style vpc

# Verify that processed SIEM logs are safe for AI context token loops
anomalous verify check --file datasets/clean_siem.csv --style siem
```

### 4. End-to-End Orchestrator (`pipeline`)
Runs a localized integration validation sweep across tool scripts. It pipes simulated lines into local cache structures, parses tokens, and calls the verification checking matrix under an isolated system thread.

```powershell
# Run a single target integration test tracking cloud metrics 
anomalous pipeline run-test --preset vpc --count 1000

# Execute a complete multi-format check with responsive layout head previews explicitly enabled (Default)
anomalous pipeline run-test --preset all --output

# Execute a complete multi-format validation check, explicitly suppressing visual terminal previews
anomalous pipeline run-test --preset all --count 500 --no-output
```

---

## TODO
- ~~Collect and clean more training data~~
- ~~Complete development tools and onboarding~~
- Create uniform frontend stylesheets 📝
- Replace index.tsx and App.tsx
