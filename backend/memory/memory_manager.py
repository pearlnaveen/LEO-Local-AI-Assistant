import uuid
import datetime
from typing import List, Dict, Any, Optional
from backend.database.session import SessionLocal
from backend.database.models import MemoryModel, MessageModel

class MemoryManager:
    def add_memory(self, content: str, category: str = "preference", source: str = "user_input") -> Dict[str, Any]:
        db = SessionLocal()
        try:
            mem = MemoryModel(
                id=str(uuid.uuid4()),
                category=category,
                content=content,
                source=source,
                created_at=datetime.datetime.utcnow(),
                last_used=datetime.datetime.utcnow(),
                is_active=True
            )
            db.add(mem)
            db.commit()
            return {
                "id": mem.id,
                "category": mem.category,
                "content": mem.content,
                "created_at": mem.created_at.isoformat()
            }
        finally:
            db.close()

    def get_active_memories(self) -> List[Dict[str, Any]]:
        db = SessionLocal()
        try:
            memories = db.query(MemoryModel).filter(MemoryModel.is_active == True).all()
            return [
                {
                    "id": m.id,
                    "category": m.category,
                    "content": m.content,
                    "source": m.source,
                    "created_at": m.created_at.isoformat() if m.created_at else None
                }
                for m in memories
            ]
        finally:
            db.close()

    def delete_memory(self, memory_id: str) -> bool:
        db = SessionLocal()
        try:
            mem = db.query(MemoryModel).filter(MemoryModel.id == memory_id).first()
            if mem:
                db.delete(mem)
                db.commit()
                return True
            return False
        finally:
            db.close()

    def save_chat_message(self, session_id: str, role: str, content: str):
        db = SessionLocal()
        try:
            msg = MessageModel(
                id=str(uuid.uuid4()),
                session_id=session_id,
                role=role,
                content=content,
                created_at=datetime.datetime.utcnow()
            )
            db.add(msg)
            db.commit()
        finally:
            db.close()

    def get_session_history(self, session_id: str, limit: int = 6) -> List[Dict[str, str]]:
        db = SessionLocal()
        try:
            messages = db.query(MessageModel).filter(MessageModel.session_id == session_id).order_by(MessageModel.created_at.desc()).limit(limit).all()
            messages.reverse()
            return [{"role": m.role, "content": m.content} for m in messages]
        finally:
            db.close()

    def search_memories(self, query: str, limit: int = 4) -> List[Dict[str, Any]]:
        q_lower = query.lower()
        # Only search memory if relevant intent words exist or significant query terms match
        memory_intent_keywords = ["remember", "preference", "preferences", "who am i", "my name", "favorite", "favourite", "project status"]
        is_memory_intent = any(kw in q_lower for kw in memory_intent_keywords)

        db = SessionLocal()
        try:
            memories = db.query(MemoryModel).filter(MemoryModel.is_active == True).all()
            if not memories:
                return []

            results = []
            words = [w for w in q_lower.split() if len(w) > 3 and w not in ["what", "show", "tell", "this", "that", "with", "from"]]

            for m in memories:
                m_content_lower = m.content.lower()
                m_cat_lower = m.category.lower()

                if is_memory_intent:
                    results.append({"id": m.id, "key": m.category, "value": m.content})
                elif any(w in m_content_lower or w in m_cat_lower for w in words):
                    results.append({"id": m.id, "key": m.category, "value": m.content})

                if len(results) >= limit:
                    break

            return results
        finally:
            db.close()

memory_manager = MemoryManager()
