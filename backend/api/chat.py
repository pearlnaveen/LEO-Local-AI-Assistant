import json
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional, Dict, Any
from backend.agent.orchestrator import agent_orchestrator
from backend.api.privacy import verify_leo_active

router = APIRouter(prefix="/api/chat", tags=["chat"])

class ChatRequest(BaseModel):
    session_id: str = "default_session"
    message: str
    context: Optional[Dict[str, Any]] = None

@router.post("")
async def process_chat(req: ChatRequest, _active: None = Depends(verify_leo_active)):
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    state = await agent_orchestrator.process_request(
        session_id=req.session_id,
        user_request=req.message,
        context=req.context
    )

    return {
        "session_id": state.session_id,
        "intent": state.intent,
        "selected_tools": state.selected_tools,
        "tool_outputs": state.tool_outputs,
        "response": state.final_response,
        "error": state.error,
        "is_completed": state.is_completed
    }

@router.post("/stream")
async def process_chat_stream(req: ChatRequest, _active: None = Depends(verify_leo_active)):
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    async def event_generator():
        async for chunk in agent_orchestrator.stream_request(
            session_id=req.session_id,
            user_request=req.message,
            context=req.context
        ):
            yield f"data: {json.dumps(chunk)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )
