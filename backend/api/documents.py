from fastapi import APIRouter, HTTPException, UploadFile, File, Depends
from typing import List
from backend.rag.chroma_rag import rag_engine
from backend.database.session import SessionLocal
from backend.database.models import DocumentModel, DocumentChunkModel
from backend.api.privacy import verify_leo_active

router = APIRouter(prefix="/api/documents", tags=["documents"])

@router.get("")
def list_documents():
    db = SessionLocal()
    try:
        docs = db.query(DocumentModel).all()
        return [
            {
                "id": d.id,
                "filename": d.filename,
                "file_type": d.file_type,
                "file_size": d.file_size,
                "chunks_count": d.chunks_count,
                "is_indexed": d.is_indexed,
                "created_at": d.created_at.isoformat() if d.created_at else None
            }
            for d in docs
        ]
    finally:
        db.close()

@router.post("/upload")
async def upload_document(file: UploadFile = File(...), _active: None = Depends(verify_leo_active)):
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="File is empty.")

    ext = file.filename.split(".")[-1].lower() if "." in file.filename else "txt"
    try:
        res = await rag_engine.add_document(
            filename=file.filename,
            content_bytes=content,
            file_type=ext
        )
        return {"status": "success", "document": res}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to process document: {e}")

@router.delete("/{doc_id}")
def delete_document(doc_id: str):
    db = SessionLocal()
    try:
        doc = db.query(DocumentModel).filter(DocumentModel.id == doc_id).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found.")

        db.query(DocumentChunkModel).filter(DocumentChunkModel.document_id == doc_id).delete()
        db.delete(doc)
        db.commit()
        rag_engine.invalidate_cache()
        return {"status": "deleted", "document_id": doc_id}
    finally:
        db.close()
