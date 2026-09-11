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

### Log Cleaner Tool
Transforms unstructured log files into uniform `.csv` files using fuzzy regex searches.

**Direct Conversions**
Converts logs using the standard fallback column array (`timestamp`, `level`, `message`):
```powershell
anomalous cleaner parse-logs path/to/input.log path/to/output.csv
```

**Fuzzy Filters and Columns**
Extract custom column targets out of log lines while restricting ingestion to target keywords (case-insensitive):
```powershell
anomalous cleaner parse-logs auth.log output.csv -c time -c error -c message -f "failed" -f "unauthorized"
```

**Available Flags**
- `input_file` *(Required)*: Pathway to your target raw source logs.
- `output_file` *(Required)*: The destination path to write your formatted spreadsheet.
- `-c, --column` *(Optional)*: Inject customized string header targets. Declare multiple tags sequentially.
- `-f, --find` *(Optional)*: Filter ingestion logs to lines containing these target keyword matches.

---

## TODO
- Collect and clean more training data
- Complete development tools and onboarding
- Create uniform frontend stylesheets 📝
- Replace index.tsx and App.tsx
