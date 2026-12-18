from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Optional
from backend.rag.chroma_rag import rag_engine
from backend.database.session import SessionLocal
from backend.database.models import DocumentModel, DocumentChunkModel
from backend.api.privacy import verify_leo_active

router = APIRouter(prefix="/api/rag", tags=["rag"])

class RAGSearchRequest(BaseModel):
    query: str
    top_k: int = 3

@router.post("/search")
async def search_rag(req: RAGSearchRequest, _active: None = Depends(verify_leo_active)):
    if not req.query.strip():
        raise HTTPException(status_code=400, detail="Query cannot be empty.")

    results = await rag_engine.search(query=req.query, top_k=req.top_k)
    return {"query": req.query, "results": results, "count": len(results)}

@router.get("/stats")
def get_rag_stats():
    db = SessionLocal()
    try:
        doc_count = db.query(DocumentModel).count()
        chunk_count = db.query(DocumentChunkModel).count()
        return {
            "total_documents": doc_count,
            "total_chunks": chunk_count,
            "storage_mode": "SQLite + TF-IDF Vectorizer"
        }
    finally:
        db.close()
