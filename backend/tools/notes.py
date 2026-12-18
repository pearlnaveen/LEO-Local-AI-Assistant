import uuid
import datetime
from typing import Dict, Any
from backend.tools.base import BaseTool
from backend.database.session import SessionLocal
from backend.database.models import MemoryModel

class NotesTool(BaseTool):
    name = "notes"
    description = "Create, read, or update user notes and key preferences."
    permission_level = "MEDIUM"

    async def validate(self, params: Dict[str, Any]) -> bool:
        action = params.get("action")
        return action in ["create", "list", "delete"]

    async def execute(self, params: Dict[str, Any]) -> Dict[str, Any]:
        action = params.get("action", "list")
        db = SessionLocal()
        try:
            if action == "create":
                content = params.get("content", "")
                if not content:
                    return {"success": False, "error": "Content required to create note"}
                note_id = str(uuid.uuid4())
                note = MemoryModel(
                    id=note_id,
                    category="note",
                    content=content,
                    source="notes_tool",
                    created_at=datetime.datetime.utcnow()
                )
                db.add(note)
                db.commit()
                return {"success": True, "action": "create", "id": note_id, "content": content}

            elif action == "delete":
                note_id = params.get("id")
                if not note_id:
                    return {"success": False, "error": "Note ID required for deletion"}
                note = db.query(MemoryModel).filter(MemoryModel.id == note_id).first()
                if note:
                    db.delete(note)
                    db.commit()
                    return {"success": True, "action": "delete", "id": note_id}
                return {"success": False, "error": "Note not found"}

            else:  # list
                notes = db.query(MemoryModel).filter(MemoryModel.category == "note").all()
                result_list = [{"id": n.id, "content": n.content, "created_at": n.created_at.isoformat()} for n in notes]
                return {"success": True, "action": "list", "notes": result_list}
        finally:
            db.close()
