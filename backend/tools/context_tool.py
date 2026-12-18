from typing import Dict, Any
from backend.tools.base import BaseTool
from backend.context.context_manager import context_manager

class ContextTool(BaseTool):
    name = "context"
    description = "Capture explicitly permitted desktop context (screenshot analysis, active window title, or selected text)."
    permission_level = "LOW"

    async def validate(self, params: Dict[str, Any]) -> bool:
        capture_type = params.get("type")
        return capture_type in ["screenshot", "selection", "window", "all"]

    async def execute(self, params: Dict[str, Any]) -> Dict[str, Any]:
        capture_type = params.get("type", "all")
        result = await context_manager.get_permitted_context(capture_type=capture_type)
        return {"success": True, "type": capture_type, "data": result}
