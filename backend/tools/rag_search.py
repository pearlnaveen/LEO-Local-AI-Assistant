from typing import Dict, Any
from backend.tools.base import BaseTool

class RAGSearchTool(BaseTool):
    name = "rag_search"
    description = "Search indexed personal documents and knowledge base using semantic vector search."
    permission_level = "LOW"

    async def validate(self, params: Dict[str, Any]) -> bool:
        query = params.get("query")
        return bool(query and isinstance(query, str))

    async def execute(self, params: Dict[str, Any]) -> Dict[str, Any]:
        from backend.rag.chroma_rag import rag_engine
        query = params.get("query", "")
        top_k = params.get("top_k", 3)

        if not await self.validate(params):
            return {"success": False, "error": "Query parameter is required for RAG search"}

        results = await rag_engine.search(query=query, top_k=top_k)
        return {
            "success": True,
            "query": query,
            "results": results
        }
