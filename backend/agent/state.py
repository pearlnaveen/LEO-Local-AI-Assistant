from pydantic import BaseModel
from typing import List, Dict, Any, Optional

class AgentState(BaseModel):
    session_id: str
    user_request: str
    intent: Optional[str] = None
    plan_steps: List[str] = []
    current_step_index: int = 0
    selected_tools: List[str] = []
    tool_outputs: List[Dict[str, Any]] = []
    context_used: Dict[str, Any] = {}
    is_completed: bool = False
    final_response: Optional[str] = None
    error: Optional[str] = None
