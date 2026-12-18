from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional
from backend.memory.memory_manager import memory_manager
from backend.api.privacy import verify_leo_active

router = APIRouter(prefix="/api/memory", tags=["memory"])

class AddMemoryRequest(BaseModel):
    content: str
    category: str = "preference"
    source: str = "user_input"

@router.get("")
def list_memories():
    return memory_manager.get_active_memories()

@router.post("")
def create_memory(req: AddMemoryRequest, _active: None = Depends(verify_leo_active)):
    if not req.content.strip():
        raise HTTPException(status_code=400, detail="Content cannot be empty.")
    mem = memory_manager.add_memory(content=req.content, category=req.category, source=req.source)
    return {"status": "created", "memory": mem}

@router.delete("/{memory_id}")
def delete_memory(memory_id: str):
    success = memory_manager.delete_memory(memory_id)
    if not success:
        raise HTTPException(status_code=404, detail="Memory not found.")
    return {"status": "deleted", "memory_id": memory_id}
