from fastapi import APIRouter
from backend.providers.ollama_provider import OllamaProvider

router = APIRouter(prefix="/api/health", tags=["health"])
ollama = OllamaProvider()

@router.get("")
async def health_check():
    ollama_status = await ollama.is_available()
    return {
        "status": "ok",
        "service": "Leo Backend API",
        "ollama_available": ollama_status,
        "active_provider": "ollama" if ollama_status else "fallback"
    }
