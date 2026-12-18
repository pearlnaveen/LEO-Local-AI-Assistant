from typing import Dict, List, Optional
from backend.tools.base import BaseTool
from backend.tools.calculator import CalculatorTool
from backend.tools.web_search import WebSearchTool
from backend.tools.file_reader import FileReaderTool
from backend.tools.pdf_reader import PDFReaderTool
from backend.tools.rag_search import RAGSearchTool
from backend.tools.notes import NotesTool
from backend.tools.tasks_tool import TasksTool
from backend.tools.context_tool import ContextTool
from backend.tools.system_automation import SystemAutomationTool
from backend.tools.email_tool import EmailTool

class ToolRegistry:
    def __init__(self):
        self._tools: Dict[str, BaseTool] = {}
        self._register_default_tools()

    def _register_default_tools(self):
        tools = [
            CalculatorTool(),
            WebSearchTool(),
            FileReaderTool(),
            PDFReaderTool(),
            RAGSearchTool(),
            NotesTool(),
            TasksTool(),
            ContextTool(),
            SystemAutomationTool(),
            EmailTool()
        ]
        for t in tools:
            self._tools[t.name] = t

    def register(self, tool: BaseTool):
        self._tools[tool.name] = tool

    def get_tool(self, name: str) -> Optional[BaseTool]:
        return self._tools.get(name)

    def list_tools(self) -> List[Dict[str, Any]]:
        return [
            {
                "name": t.name,
                "description": t.description,
                "permission_level": t.permission_level
            }
            for t in self._tools.values()
        ]

tool_registry = ToolRegistry()
