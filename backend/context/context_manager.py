import asyncio
import datetime
import uuid
from typing import Dict, Any
from backend.context.active_window import get_active_window_info
from backend.context.selection_context import get_selected_text_info
from backend.context.screenshot_context import capture_desktop_screenshot
from backend.database.session import SessionLocal
from backend.database.models import AuditLogModel

class ContextManager:
    def __init__(self):
        self.is_leo_active = True

    def set_active_state(self, active: bool):
        self.is_leo_active = active

    async def get_permitted_context(self, capture_type: str = "all") -> Dict[str, Any]:
        if not self.is_leo_active:
            raise PermissionError("Leo is currently OFF. Context operations are forbidden.")

        result = {}
        log_details = []

        # Parallelize independent OS and desktop captures using worker threads
        tasks = []
        task_types = []

        if capture_type in ["window", "all"]:
            tasks.append(asyncio.to_thread(get_active_window_info))
            task_types.append("window")

        if capture_type in ["selection", "all"]:
            tasks.append(asyncio.to_thread(get_selected_text_info))
            task_types.append("selection")

        if capture_type in ["screenshot", "all"]:
            tasks.append(asyncio.to_thread(capture_desktop_screenshot))
            task_types.append("screenshot")

        if tasks:
            completed = await asyncio.gather(*tasks, return_exceptions=True)
            for t_type, res in zip(task_types, completed):
                if isinstance(res, Exception):
                    continue
                if t_type == "window":
                    result["active_window"] = res
                    log_details.append(f"Window: {res.get('active_window_title')}")
                elif t_type == "selection":
                    result["selected_text"] = res
                    if res.get("has_selection"):
                        log_details.append("Selected text captured")
                elif t_type == "screenshot":
                    result["screenshot"] = res
                    if res.get("success"):
                        log_details.append("Desktop Screenshot captured")

        # Async audit log creation
        def _write_audit():
            db = SessionLocal()
            try:
                audit = AuditLogModel(
                    id=str(uuid.uuid4()),
                    action=f"context_capture_{capture_type}",
                    details=" | ".join(log_details) if log_details else "Context requested",
                    timestamp=datetime.datetime.utcnow()
                )
                db.add(audit)
                db.commit()
            except Exception:
                pass
            finally:
                db.close()

        asyncio.create_task(asyncio.to_thread(_write_audit))

        return result

context_manager = ContextManager()
