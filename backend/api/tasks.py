import uuid
import datetime
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional, List
from backend.database.session import SessionLocal
from backend.database.models import TaskModel
from backend.api.privacy import verify_leo_active

router = APIRouter(prefix="/api/tasks", tags=["tasks"])

class CreateTaskRequest(BaseModel):
    title: str
    description: Optional[str] = None

class UpdateTaskRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None # "pending", "in_progress", "completed"

@router.get("")
def list_tasks():
    db = SessionLocal()
    try:
        tasks = db.query(TaskModel).order_by(TaskModel.created_at.desc()).all()
        return [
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
    finally:
        db.close()

@router.post("")
def create_task(req: CreateTaskRequest, _active: None = Depends(verify_leo_active)):
    if not req.title.strip():
        raise HTTPException(status_code=400, detail="Title cannot be empty.")

    db = SessionLocal()
    try:
        task = TaskModel(
            id=str(uuid.uuid4()),
            title=req.title,
            description=req.description,
            status="pending",
            created_at=datetime.datetime.utcnow()
        )
        db.add(task)
        db.commit()
        return {
            "id": task.id,
            "title": task.title,
            "description": task.description,
            "status": task.status,
            "created_at": task.created_at.isoformat()
        }
    finally:
        db.close()

@router.patch("/{task_id}")
def update_task(task_id: str, req: UpdateTaskRequest):
    db = SessionLocal()
    try:
        task = db.query(TaskModel).filter(TaskModel.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found.")

        if req.title is not None:
            task.title = req.title
        if req.description is not None:
            task.description = req.description
        if req.status is not None:
            task.status = req.status
            if req.status == "completed":
                task.completed_at = datetime.datetime.utcnow()

        db.commit()
        return {
            "id": task.id,
            "title": task.title,
            "description": task.description,
            "status": task.status,
            "completed_at": task.completed_at.isoformat() if task.completed_at else None
        }
    finally:
        db.close()

@router.delete("/{task_id}")
def delete_task(task_id: str):
    db = SessionLocal()
    try:
        task = db.query(TaskModel).filter(TaskModel.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found.")
        db.delete(task)
        db.commit()
        return {"status": "deleted", "task_id": task_id}
    finally:
        db.close()
