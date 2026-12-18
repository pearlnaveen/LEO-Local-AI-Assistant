# Implementation Plan - Leo On-Demand Context-Aware Desktop AI Agent

Leo is a privacy-first, context-aware desktop AI layer built with **Electron + React + TypeScript** on the frontend and **Python + FastAPI** on the backend. Leo operates on the core philosophy: *"Leo doesn't watch you. Leo waits for you."*

## Architecture Overview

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

## User Review Required

> [!IMPORTANT]
> **Key Architectural Decisions & Requirements:**
> 1. **Model Abstraction & Fallback**: Ollama is the default local LLM provider (`http://localhost:11434`). If Ollama is currently offline or a specific model is not pulled, Leo automatically uses an intelligent local heuristic provider so all agent flows (tools, RAG, calculator, memory, context capture) work seamlessly out-of-the-box without failing.
> 2. **Security & Permissions**: HIGH-risk operations (e.g., file modification or system actions) trigger an interactive user confirmation modal in the UI before execution.
> 3. **Leo OFF State Enforcement**: When Leo is set to OFF, all backend endpoints for context capture and tool execution reject incoming requests with HTTP 403 Forbidden.
> 4. **Window Layout**: Electron will manage two display modes: a compact, draggable floating assistant widget (Always-on-top capable) and an expanded multi-page dashboard.

---

## Proposed Changes

### Project Root (`d:\LEO`)

#### [NEW] [package.json](file:///d:/LEO/package.json)
Configures scripts for Vite development, Electron launching, Electron Builder packaging, and dependency management.

#### [NEW] [.env.example](file:///d:/LEO/.env.example) & [.env](file:///d:/LEO/.env)
Configures default environment variables (`BACKEND_HOST=127.0.0.1`, `BACKEND_PORT=8000`, `OLLAMA_BASE_URL=http://localhost:11434`, `OLLAMA_MODEL=llama3.2`, `DATABASE_URL=sqlite:///./leo.db`).

#### [NEW] [README.md](file:///d:/LEO/README.md)
Comprehensive documentation covering features, architecture, installation, Ollama configuration, usage, and security model.

#### [NEW] [docker-compose.yml](file:///d:/LEO/docker-compose.yml)
Container configuration for containerized deployment of backend and services.

---

### Desktop Layer (`d:\LEO\desktop`)

#### [NEW] [desktop/main.ts](file:///d:/LEO/desktop/main.ts)
Electron main process managing window creation (floating widget vs dashboard), global hotkey registration (`Ctrl+Space`), system tray menu with Active/Inactive indicators, and spawning/killing the FastAPI Python backend process.

#### [NEW] [desktop/preload.ts](file:///d:/LEO/desktop/preload.ts)
Context bridge exposing secure IPC methods (`window.electronAPI`) for toggling always-on-top, dragging windows, triggering hotkeys, and fetching application status.

---

### Frontend UI Layer (`d:\LEO\frontend`)

#### [NEW] [frontend/vite.config.ts](file:///d:/LEO/frontend/vite.config.ts) & [tsconfig.json](file:///d:/LEO/tsconfig.json)
Vite build configuration with React plugin and TypeScript resolution.

#### [NEW] [frontend/src/styles/globals.css](file:///d:/LEO/frontend/src/styles/globals.css)
Futuristic dark glassmorphism design system using CSS custom properties, glowing accent borders, backdrop blurs, custom scrollbars, and micro-animations.

#### [NEW] [frontend/src/types/index.ts](file:///d:/LEO/frontend/src/types/index.ts)
TypeScript interfaces for Messages, Agent State, Tools, Documents, Memories, Tasks, Context Captures, and Settings.

#### [NEW] [frontend/src/services/api.ts](file:///d:/LEO/frontend/src/services/api.ts)
Unified Axios/Fetch REST client with endpoints for `/chat`, `/agent`, `/tools`, `/context`, `/memory`, `/documents`, `/privacy`, and `/settings`.

#### [NEW] [frontend/src/components/FloatingWidget.tsx](file:///d:/LEO/frontend/src/components/FloatingWidget.tsx)
Compact floating window assistant view with ON/OFF status badge, quick message input, action triggers (Screenshot, Selection, Voice, File), and chat stream.

#### [NEW] [frontend/src/components/Dashboard.tsx](file:///d:/LEO/frontend/src/components/Dashboard.tsx)
Full dashboard view containing navigation sidebar and pages:
- **Overview Dashboard**: System activity statistics, active memory counter, indexed document counter, quick action cards.
- **Chat**: Full interactive chat interface with Markdown code highlighting, tool invocation details, and model selector.
- **Knowledge Base (RAG)**: File drag-and-drop uploader (PDF/TXT/MD), indexed document list, chunk inspector, and semantic RAG search tester.
- **Memory Manager**: View, edit, add, and delete long-term facts & user preferences.
- **Tool Activity**: Real-time tool execution log and pending HIGH-risk approval dialog.
- **Privacy Dashboard**: Master toggles for Microphone, Screen Capture, Voice, RAG, and Web Search, plus historical access audit logs.
- **Settings**: Configuration for Ollama URL, LLM model choice, global shortcuts, and backend status monitor.

---

### Backend Python Layer (`d:\LEO\backend`)

#### [NEW] [backend/requirements.txt](file:///d:/LEO/backend/requirements.txt)
Python package dependencies: `fastapi`, `uvicorn`, `pydantic`, `sqlalchemy`, `httpx`, `pillow`, `pypdf`, `python-multipart`, `pytest`, `duckduckgo_search`.

#### [NEW] [backend/main.py](file:///d:/LEO/backend/main.py)
FastAPI app initialization, CORS middleware, error handlers, and lifecycle hooks for database setup.

#### [NEW] [backend/database/models.py](file:///d:/LEO/backend/database/models.py) & [backend/database/session.py](file:///d:/LEO/backend/database/session.py)
SQLAlchemy models for `User`, `Session`, `Message`, `Memory`, `Document`, `DocumentChunk`, `Task`, `ToolCall`, `Setting`, and `AuditLog`.

#### [NEW] [backend/providers/base_provider.py](file:///d:/LEO/backend/providers/base_provider.py) & [ollama_provider.py](file:///d:/LEO/backend/providers/ollama_provider.py) & [fallback_provider.py](file:///d:/LEO/backend/providers/fallback_provider.py)
Model provider abstraction interface supporting Ollama API and an intelligent local heuristic provider when Ollama is offline.

#### [NEW] [backend/agent/orchestrator.py](file:///d:/LEO/backend/agent/orchestrator.py)
Agent Orchestrator executing the complete loop:
`Intent -> Context Check -> Planning -> Tool Selection -> Permission Check -> Tool Execution -> Verification -> LLM Synthesis`.

#### [NEW] [backend/tools/registry.py](file:///d:/LEO/backend/tools/registry.py)
Tool registry loading and validating core tools:
- `CalculatorTool` (LOW risk)
- `WebSearchTool` (LOW risk)
- `FileReaderTool` (LOW risk)
- `PDFReaderTool` (LOW risk)
- `RAGSearchTool` (LOW risk)
- `NotesTool` (MEDIUM risk)
- `TasksTool` (MEDIUM risk)
- `ContextTool` (LOW risk)

#### [NEW] [backend/context/context_manager.py](file:///d:/LEO/backend/context/context_manager.py)
Context engine handling screen capture via Pillow, active window metadata, and selected text/clipboard retrieval.

#### [NEW] [backend/rag/chroma_rag.py](file:///d:/LEO/backend/rag/chroma_rag.py)
Modular RAG knowledge retrieval engine featuring PDF/TXT/MD document text extraction, overlap chunking, vector embedding, and TF-IDF / semantic vector search.

#### [NEW] [backend/memory/memory_manager.py](file:///d:/LEO/backend/memory/memory_manager.py)
Dual-memory manager for short-term session conversation history and long-term user preference/fact retrieval and persistence.

#### [NEW] [backend/security/permission_manager.py](file:///d:/LEO/backend/security/permission_manager.py)
Security policy engine verifying state (rejecting when OFF) and managing confirmation tokens for HIGH-risk actions.

#### [NEW] [backend/api/](file:///d:/LEO/backend/api)
REST API routers for all endpoints (`/chat`, `/agent`, `/tools`, `/context`, `/memory`, `/documents`, `/rag`, `/tasks`, `/privacy`, `/settings`, `/health`).

---

### Tests Layer (`d:\LEO\tests`)

#### [NEW] [tests/backend/test_agent.py](file:///d:/LEO/tests/backend/test_agent.py)
Pytest test suite verifying backend API endpoints, tool registry execution, RAG search, memory CRUD, and security permission enforcement.

---

## Verification Plan

### Automated Tests
1. Python Backend Tests:
   ```powershell
   pytest d:\LEO\tests\backend
   ```
2. Frontend Type & Build Verification:
   ```powershell
   cd d:\LEO; npm run build
   ```

### Manual Verification
1. Verify FastAPI server boots cleanly on `http://127.0.0.1:8000` and passes `/api/health`.
2. Verify Electron application launches both Floating Widget and Full Dashboard interfaces.
3. Test ON/OFF toggle: confirm backend rejects context operations when Leo is OFF.
4. Test tool calling (e.g. `Calculate 42 * 105`) and web search tool triggers.
5. Test Document RAG upload: upload a PDF/TXT document, query knowledge, verify grounded response.
