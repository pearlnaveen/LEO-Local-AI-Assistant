from fastapi import APIRouter
from backend.agent.orchestrator import agent_orchestrator
from backend.tools.registry import tool_registry

router = APIRouter(prefix="/api/agent", tags=["agent"])

@router.get("/status")
async def get_agent_status():
    provider = await agent_orchestrator.get_active_provider()
    return {
        "status": "ready",
        "provider": provider.__class__.__name__,
        "tools_count": len(tool_registry.list_tools())
    }
