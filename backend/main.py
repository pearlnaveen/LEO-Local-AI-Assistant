import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.database.session import engine, Base
from backend.api.health import router as health_router
from backend.api.chat import router as chat_router
from backend.api.agent import router as agent_router
from backend.api.tools import router as tools_router
from backend.api.context import router as context_router
from backend.api.memory import router as memory_router
from backend.api.documents import router as documents_router
from backend.api.rag import router as rag_router
from backend.api.tasks import router as tasks_router
from backend.api.privacy import router as privacy_router
from backend.api.settings import router as settings_router
from backend.api.voice import router as voice_router

# Initialize Database Schema
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Leo Desktop AI Agent API",
    description="Privacy-first, context-aware AI desktop layer backend API",
    version="1.0.0"
)

# CORS Setup for Electron / React Frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(health_router)
app.include_router(chat_router)
app.include_router(agent_router)
app.include_router(tools_router)
app.include_router(context_router)
app.include_router(memory_router)
app.include_router(documents_router)
app.include_router(rag_router)
app.include_router(tasks_router)
app.include_router(privacy_router)
app.include_router(settings_router)
app.include_router(voice_router)

@app.get("/")
def root():
    return {
        "message": "Welcome to Leo Desktop AI Agent API",
        "philosophy": "Leo doesn't watch you. Leo waits for you.",
        "docs": "/docs",
        "health": "/api/health"
    }

if __name__ == "__main__":
    uvicorn.run("backend.main:app", host="127.0.0.1", port=8000, reload=True)
