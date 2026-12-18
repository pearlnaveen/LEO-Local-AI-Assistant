import uuid
import datetime
from typing import Dict, Any
from backend.tools.base import BaseTool
from backend.database.session import SessionLocal
from backend.database.models import TaskModel

class TasksTool(BaseTool):
    name = "tasks"
    description = "Create, view, and update desktop assistant tasks."
    permission_level = "MEDIUM"

    async def validate(self, params: Dict[str, Any]) -> bool:
        action = params.get("action")
        return action in ["create", "list", "complete", "delete"]

    async def execute(self, params: Dict[str, Any]) -> Dict[str, Any]:
        action = params.get("action", "list")
        db = SessionLocal()
        try:
            if action == "create":
                title = params.get("title")
                description = params.get("description", "")
                if not title:
                    return {"success": False, "error": "Task title is required"}
                task_id = str(uuid.uuid4())
                task = TaskModel(
                    id=task_id,
                    title=title,
                    description=description,
                    status="pending",
                    created_at=datetime.datetime.utcnow()
                )
                db.add(task)
                db.commit()
                return {"success": True, "action": "create", "id": task_id, "title": title}

            elif action == "complete":
                task_id = params.get("id")
                task = db.query(TaskModel).filter(TaskModel.id == task_id).first()
                if task:
                    task.status = "completed"
                    task.completed_at = datetime.datetime.utcnow()
                    db.commit()
                    return {"success": True, "action": "complete", "id": task_id}
                return {"success": False, "error": "Task not found"}

            elif action == "delete":
                task_id = params.get("id")
                task = db.query(TaskModel).filter(TaskModel.id == task_id).first()
                if task:
                    db.delete(task)
                    db.commit()
                    return {"success": True, "action": "delete", "id": task_id}
                return {"success": False, "error": "Task not found"}

            else:  # list
                tasks = db.query(TaskModel).all()
                task_list = [
                    {
                        "id": t.id,
                        "title": t.title,
                        "description": t.description,
                        "status": t.status,
                        "created_at": t.created_at.isoformat() if t.created_at else None,
                        "completed_at": t.completed_at.isoformat() if t.completed_at else None
                    }
                    for t in tasks
                ]
                return {"success": True, "action": "list", "tasks": task_list}
        finally:
            db.close()
