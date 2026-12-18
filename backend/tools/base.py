from abc import ABC, abstractmethod
from typing import Dict, Any

class BaseTool(ABC):
    name: str
    description: str
    permission_level: str  # LOW, MEDIUM, HIGH

    @abstractmethod
    async def validate(self, params: Dict[str, Any]) -> bool:
        pass

    @abstractmethod
    async def execute(self, params: Dict[str, Any]) -> Dict[str, Any]:
        pass
