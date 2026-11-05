# Download Router and Investigator

1. `MiniCPM5-1B-Agentic-Tooluse-v3.Q4_K_M.gguf` (small tool-capable routing model)
  - Fast routing agent that uses tools to assemble a prompt for specialist agents
  - **Download it here:** https://huggingface.co/ewin-reg/MiniCPM5-1B-Agentic-Tooluse-v3-GGUF

2. `qwen2.5-coder-3b-instruct-q4_k_m.gguf` (small instructional parsing model)
  - Analyses the output data from tool calls for investigative responses to users
  - **Download it here:** https://huggingface.co/Qwen/Qwen2.5-Coder-3B-Instruct-GGUF

3. `nomic-embed-text-v1.5.Q4_K_M.gguf` (embedding model for log search, ~81 MiB)
  - Turns log chunks and search queries into 768-dimension vectors for the vector store
  - **Download it here:** https://huggingface.co/nomic-ai/nomic-embed-text-v1.5-GGUF
  - Without it the app still runs, but `/api/logs/search` and indexing report unavailable

Download the GGUFs and drop them into this `backend/models` folder!