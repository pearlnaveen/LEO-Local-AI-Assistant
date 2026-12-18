from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Dict, Any, Optional
from backend.tools.registry import tool_registry
from backend.security.permission_manager import permission_manager
from backend.api.privacy import verify_leo_active

router = APIRouter(prefix="/api/tools", tags=["tools"])

class ToolExecuteRequest(BaseModel):
    tool_name: str
    args: Dict[str, Any] = {}

class ToolConfirmRequest(BaseModel):
    token: str
    action: str # "approve" or "reject"

@router.get("")
def list_tools():
    return tool_registry.list_tools()

@router.post("/execute")
async def execute_tool(req: ToolExecuteRequest, _active: None = Depends(verify_leo_active)):
    tool = tool_registry.get_tool(req.tool_name)
    if not tool:
        raise HTTPException(status_code=404, detail=f"Tool '{req.tool_name}' not found.")

    perm = permission_manager.check_tool_permission(tool.name, tool.permission_level)
    if not perm["allowed"]:
        return {
            "status": "requires_approval",
            "approval_token": perm.get("approval_token"),
            "message": perm["message"]
        }

    try:
        res = await tool.execute(**req.args)
        return {"status": "success", "tool": tool.name, "result": res}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Execution failed: {e}")

@router.post("/confirm")
def confirm_tool(req: ToolConfirmRequest):
    if req.action == "approve":
        success = permission_manager.approve_pending_action(req.token)
        if not success:
            raise HTTPException(status_code=404, detail="Token invalid or expired.")
        return {"status": "approved", "token": req.token}
    elif req.action == "reject":
        success = permission_manager.reject_pending_action(req.token)
        if not success:
            raise HTTPException(status_code=404, detail="Token invalid or expired.")
        return {"status": "rejected", "token": req.token}
    else:
        raise HTTPException(status_code=400, detail="Action must be 'approve' or 'reject'.")

@router.get("/pending")
def list_pending_approvals():
    return list(permission_manager.pending_approvals.values())
