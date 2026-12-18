from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from backend.context.context_manager import context_manager
from backend.api.privacy import verify_leo_active, privacy_state

router = APIRouter(prefix="/api/context", tags=["context"])

class ContextCaptureRequest(BaseModel):
    capture_type: str = "all"  # "window", "selection", "screenshot", "all"

@router.post("/capture")
async def capture_context(req: ContextCaptureRequest, _active: None = Depends(verify_leo_active)):
    if not privacy_state.screen_capture_allowed and req.capture_type in ["screenshot", "all"]:
        raise HTTPException(status_code=403, detail="Screen capture is currently disabled in Privacy Settings.")

    try:
        ctx = await context_manager.get_permitted_context(req.capture_type)
        return {"status": "success", "context": ctx}
    except PermissionError as pe:
        raise HTTPException(status_code=403, detail=str(pe))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Context capture failed: {e}")

@router.get("/status")
def get_context_status():
    return {
        "leo_active": privacy_state.leo_active,
        "screen_capture_allowed": privacy_state.screen_capture_allowed
    }
