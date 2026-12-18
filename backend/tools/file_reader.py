import os
from typing import Dict, Any
from backend.tools.base import BaseTool

class FileReaderTool(BaseTool):
    name = "file_reader"
    description = "Read explicitly selected text files (TXT, MD, JSON, PY, JS, TS, HTML, CSS)."
    permission_level = "LOW"

    async def validate(self, params: Dict[str, Any]) -> bool:
        filepath = params.get("filepath")
        if not filepath or not isinstance(filepath, str):
            return False
        # Path validation guard
        normalized = os.path.abspath(filepath)
        return os.path.exists(normalized) and os.path.isfile(normalized)

    async def execute(self, params: Dict[str, Any]) -> Dict[str, Any]:
        filepath = params.get("filepath", "")
        if not await self.validate(params):
            return {"success": False, "error": f"File does not exist or is invalid: {filepath}"}

        try:
            with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
                content = f.read(20000)  # Safe limit 20KB
            return {
                "success": True,
                "filepath": filepath,
                "content": content,
                "length": len(content)
            }
        except Exception as e:
            return {"success": False, "error": str(e)}
