# 🦁 Leo — On-Demand Context-Aware Desktop AI Agent

> *"Leo doesn't watch you. Leo waits for you."*

Leo is a privacy-first, context-aware desktop AI layer built with **Electron + React + TypeScript** on the frontend and **Python + FastAPI** on the backend.

---

## 🌟 Key Features

1. **On-Demand Context Capture**: Captures desktop active window metadata, selected text, or desktop screenshots only when explicitly triggered by the user.
2. **Local AI Engine with Fallback**: Native integration with local [Ollama](https://ollama.com) (`llama3.2`). If Ollama is offline, Leo automatically runs using an intelligent local heuristic provider so all agent features work out-of-the-box.
3. **Dual Window Modes**:
   - **Floating Assistant Widget**: Sleek, compact draggable window (`Ctrl+Space` shortcut) with glassmorphism UI, quick action buttons, and live chat stream.
   - **Full Dashboard**: Multi-tab interface featuring System Overview, Expanded Chat, RAG Knowledge Base, Memory Manager, Tool Activity, Privacy Hub, and Settings.
4. **Local Document RAG**: Drag-and-drop PDF, TXT, and MD files for overlap chunking and TF-IDF vector similarity search.
5. **Interactive Security Approval Modal**: High-risk tool calls (e.g. system file modifications) generate secure single-use confirmation tokens requiring interactive user approval.
6. **Leo OFF State Enforcement**: Toggling Leo to OFF strictly blocks all context endpoints and tool execution with HTTP 403 Forbidden.

---

## 🏗️ Architecture Overview

```text
                    🦁 LEO DESKTOP AGENT
                               │
              ┌────────────────┴────────────────┐
              ▼                                 ▼
    Electron Main Process               React Renderer UI
    • Tray & System Shortcuts          • Floating Assistant Widget
    • Subprocess (FastAPI backend)      • Full Dashboard Interface
    • Window state controller           • Modern Glassmorphism Theme
              │                                 │
              └────────────────┬────────────────┘
                               ▼
                      IPC / REST HTTP API
                               ▼
                       FastAPI Backend
                               │
                      Agent Orchestrator
              ┌────────────────┼────────────────┐
              ▼                ▼                ▼
        Model Layer      Context Layer      Tool Layer
      • Ollama Local LLM • Screenshot      • Calculator
      • Local Fallback   • Selected Text   • Web Search
      • OpenAI/Gemini    • Active Window   • File/PDF Reader
                                           • RAG Knowledge
                                           • Notes & Tasks
                               │
              ┌────────────────┴────────────────┐
              ▼                                 ▼
       Knowledge / RAG                    Memory Store
      • ChromaDB / SQLite               • Short-term Sessions
      • Document Chunker                • Long-term Fact Database
```

---

## 🚀 Quick Start

### 1. Prerequisites
- **Node.js**: v18 or higher
- **Python**: v3.10 or higher
- **Ollama** (Optional, recommended): Download from [ollama.com](https://ollama.com) and pull a model:
  ```bash
  ollama pull llama3.2
  ```

### 2. Python Backend Setup
```bash
# Navigate to backend directory and install dependencies
cd d:\LEO
pip install -r backend/requirements.txt

# Start backend standalone (Optional - Electron auto-spawns this)
python backend/main.py
```

### 3. Frontend & Electron Launch
```bash
# Install Node dependencies
npm install

# Launch Development Mode (Vite + Electron)
npm run dev
```

### 4. Running Backend Tests
```bash
pytest tests/backend
```

---

## 🛡️ Privacy & Security Model

- **No Continuous Background Monitoring**: Leo operates on pull-based user invocation.
- **Master Active State Toggle**: When set to `OFF`, all backend REST API context and agent endpoints immediately reject incoming requests with HTTP `403 Forbidden`.
- **System Audit Logging**: All context capture triggers and privacy toggle events are recorded in an immutable local audit log viewer.

---

- **Shortcut**	                          **Action**	                  
- **Ctrl + Space (or Cmd+Space)**	        **Toggle Leo Floating Widget**	
- **Ctrl + Shift + M**	                  **Toggle Voice Dictation**	
- **Ctrl + Shift + S**	                  **Stop Voice Output**	

## 📄 License

MIT License. Built for privacy, speed, and context-aware intelligence.
