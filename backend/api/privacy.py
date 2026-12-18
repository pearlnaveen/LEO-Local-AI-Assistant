import datetime
from typing import Dict, Any, List
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

router = APIRouter(prefix="/api/privacy", tags=["privacy"])

# Global in-memory state for privacy & master toggle
class PrivacyState:
    def __init__(self):
        self.leo_active: bool = True
        self.screen_capture_allowed: bool = True
        self.microphone_allowed: bool = False
        self.rag_indexing_allowed: bool = True
        self.web_search_allowed: bool = True
        self.audit_logs: List[Dict[str, Any]] = []
        self._log("System initialized", "Leo backend started")

    def _log(self, action: str, details: str):
        self.audit_logs.insert(0, {
            "id": len(self.audit_logs) + 1,
            "timestamp": datetime.datetime.utcnow().isoformat(),
            "action": action,
            "details": details
        })

privacy_state = PrivacyState()

def verify_leo_active():
    """Dependency that enforces 403 Forbidden when Leo is turned OFF."""
    if not privacy_state.leo_active:
        raise HTTPException(
            status_code=403,
            detail="Leo is currently OFF. Context capture and actions are disabled."
        )

class ToggleRequest(BaseModel):
    setting: str
    enabled: bool

@router.get("/status")
def get_privacy_status():
    return {
        "leo_active": privacy_state.leo_active,
        "screen_capture_allowed": privacy_state.screen_capture_allowed,
        "microphone_allowed": privacy_state.microphone_allowed,
        "rag_indexing_allowed": privacy_state.rag_indexing_allowed,
        "web_search_allowed": privacy_state.web_search_allowed
    }

@router.post("/toggle")
def toggle_privacy_setting(req: ToggleRequest):
    if req.setting == "leo_active":
        privacy_state.leo_active = req.enabled
        privacy_state._log("Master Toggle", f"Leo master state set to {'ON' if req.enabled else 'OFF'}")
    elif req.setting == "screen_capture":
        privacy_state.screen_capture_allowed = req.enabled
        privacy_state._log("Privacy Setting", f"Screen capture set to {req.enabled}")
    elif req.setting == "microphone":
        privacy_state.microphone_allowed = req.enabled
        privacy_state._log("Privacy Setting", f"Microphone access set to {req.enabled}")
    elif req.setting == "rag":
        privacy_state.rag_indexing_allowed = req.enabled
        privacy_state._log("Privacy Setting", f"RAG indexing set to {req.enabled}")
    elif req.setting == "web_search":
        privacy_state.web_search_allowed = req.enabled
        privacy_state._log("Privacy Setting", f"Web search set to {req.enabled}")
    else:
        raise HTTPException(status_code=400, detail=f"Unknown setting: {req.setting}")

    return {"status": "ok", "setting": req.setting, "enabled": req.enabled}

@router.get("/audit")
def get_audit_logs():
    return privacy_state.audit_logs
