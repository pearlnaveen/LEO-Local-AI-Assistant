import uuid
import datetime
from typing import Dict, Any, Optional
from backend.database.session import SessionLocal
from backend.database.models import ToolCallModel

class PermissionManager:
    def __init__(self):
        self.pending_approvals: Dict[str, Dict[str, Any]] = {}

    def check_tool_permission(self, tool_name: str, permission_level: str) -> Dict[str, Any]:
        """
        Determines if a tool execution can proceed automatically (LOW, MEDIUM) or requires user confirmation (HIGH).
        """
        if permission_level == "HIGH":
            approval_token = str(uuid.uuid4())
            request_info = {
                "token": approval_token,
                "tool_name": tool_name,
                "created_at": datetime.datetime.utcnow().isoformat(),
                "status": "pending_approval"
            }
            self.pending_approvals[approval_token] = request_info
            return {
                "allowed": False,
                "requires_approval": True,
                "approval_token": approval_token,
                "message": f"Tool '{tool_name}' requires explicit user confirmation (HIGH risk level)."
            }

        return {
            "allowed": True,
            "requires_approval": False,
            "message": "Approved for automatic execution."
        }

    def approve_pending_action(self, token: str) -> bool:
        if token in self.pending_approvals:
            self.pending_approvals[token]["status"] = "approved"
            del self.pending_approvals[token]
            return True
        return False

    def reject_pending_action(self, token: str) -> bool:
        if token in self.pending_approvals:
            self.pending_approvals[token]["status"] = "rejected"
            del self.pending_approvals[token]
            return True
        return False

permission_manager = PermissionManager()
