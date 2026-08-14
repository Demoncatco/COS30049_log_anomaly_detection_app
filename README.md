# Anomalous
> Log anomaly detection app for COS30049
> Powered by a (model name here) variant
> Incorporates custom training techniques

## Quick Start Guide
If you want to contribute, follow these steps ❤️

1. Clone the repository (I recommend GitHub Desktop)
2. Open project in VS Code (ensure AI coding is disabled)
3. In your terminal, navigate to the frontend folder:
    ```bash
    cd frontend
    npm install
    ```
4. Launch the development server:
    ```bash
    npm run dev
    ```
5. Open the link provided in terminal (ctrl+click)

## Project Folder Explanation
```text
COS30049_log_anomaly_detection_app/  # Repository root folder
    docs/                            # Technical documentation (API and AI)
    README.md                        # Project overview and quick start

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
    
    backend/                         # Pending database for persistence
```
Both the App.tsx and index.tsx can be removed once we create global stylesheets 📝
