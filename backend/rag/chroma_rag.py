import os
import uuid
import json
import datetime
import math
import re
from typing import List, Dict, Any, Optional
from backend.database.session import SessionLocal
from backend.database.models import DocumentModel, DocumentChunkModel

class RAGEngine:
    def __init__(self, upload_dir: str = "./uploads"):
        self.upload_dir = upload_dir
        os.makedirs(self.upload_dir, exist_ok=True)
        # In-memory vector cache: list of dicts with {id, document_id, filename, chunk_index, content, vec}
        self._cache: Optional[List[Dict[str, Any]]] = None

    def invalidate_cache(self):
        self._cache = None

    def _chunk_text(self, text: str, chunk_size: int = 500, overlap: int = 100) -> List[str]:
        words = text.split()
        if not words:
            return []
        chunks = []
        i = 0
        step = max(1, chunk_size - overlap)
        while i < len(words):
            chunk = " ".join(words[i:i + chunk_size])
            chunks.append(chunk)
            i += step
        return chunks

    def _simple_vectorize(self, text: str) -> Dict[str, float]:
        """Simple TF-IDF word frequency vector representation"""
        words = re.findall(r'\w+', text.lower())
        total = len(words) or 1
        tf = {}
        for w in words:
            if len(w) > 2:
                tf[w] = tf.get(w, 0) + 1 / total
        return tf

    def _cosine_similarity(self, vec1: Dict[str, float], vec2: Dict[str, float]) -> float:
        intersection = set(vec1.keys()) & set(vec2.keys())
        if not intersection:
            return 0.0
        numerator = sum([vec1[x] * vec2[x] for x in intersection])
        sum1 = sum([v**2 for v in vec1.values()])
        sum2 = sum([v**2 for v in vec2.values()])
        denominator = math.sqrt(sum1) * math.sqrt(sum2)
        if not denominator:
            return 0.0
        return float(numerator / denominator)

    def _ensure_cache_loaded(self):
        if self._cache is not None:
            return

        db = SessionLocal()
        try:
            docs = {d.id: d.filename for d in db.query(DocumentModel.id, DocumentModel.filename).all()}
            all_chunks = db.query(DocumentChunkModel).all()
            cache = []
            for c in all_chunks:
                try:
                    vec = json.loads(c.embedding_json) if c.embedding_json else {}
                except Exception:
                    vec = {}
                cache.append({
                    "id": c.id,
                    "document_id": c.document_id,
                    "filename": docs.get(c.document_id, "Unknown"),
                    "chunk_index": c.chunk_index,
                    "content": c.content,
                    "vec": vec
                })
            self._cache = cache
        finally:
            db.close()

    async def add_document(self, filename: str, content_bytes: bytes, file_type: str) -> Dict[str, Any]:
        doc_id = str(uuid.uuid4())
        filepath = os.path.join(self.upload_dir, f"{doc_id}_{filename}")
        with open(filepath, "wb") as f:
            f.write(content_bytes)

        # Extract text based on file type
        text_content = ""
        if file_type.lower() == "pdf":
            import pypdf
            reader = pypdf.PdfReader(filepath)
            for page in reader.pages:
                text_content += (page.extract_text() or "") + "\n"
        else:
            text_content = content_bytes.decode("utf-8", errors="ignore")

        chunks = self._chunk_text(text_content)

        db = SessionLocal()
        try:
            doc = DocumentModel(
                id=doc_id,
                filename=filename,
                filepath=filepath,
                file_type=file_type,
                file_size=len(content_bytes),
                created_at=datetime.datetime.utcnow(),
                is_indexed=True,
                chunks_count=len(chunks)
            )
            db.add(doc)

            chunk_records = []
            for idx, c in enumerate(chunks):
                vec = self._simple_vectorize(c)
                chunk_model = DocumentChunkModel(
                    id=str(uuid.uuid4()),
                    document_id=doc_id,
                    chunk_index=idx,
                    content=c,
                    embedding_json=json.dumps(vec)
                )
                db.add(chunk_model)
                chunk_records.append({
                    "id": chunk_model.id,
                    "document_id": doc_id,
                    "filename": filename,
                    "chunk_index": idx,
                    "content": c,
                    "vec": vec
                })

            db.commit()

            # Update in-memory cache directly
            if self._cache is not None:
                self._cache.extend(chunk_records)
            else:
                self._cache = chunk_records

            return {
                "id": doc_id,
                "filename": filename,
                "file_type": file_type,
                "chunks_count": len(chunks),
                "is_indexed": True
            }
        finally:
            db.close()

    async def search(self, query: str, top_k: int = 3) -> List[Dict[str, Any]]:
        self._ensure_cache_loaded()
        query_vec = self._simple_vectorize(query)
        query_words = set(query.lower().split())

        scored_chunks = []
        for item in (self._cache or []):
            try:
                score = self._cosine_similarity(query_vec, item["vec"])
                # Keyword match boost
                content_lower = item["content"].lower()
                if any(w in content_lower for w in query_words if len(w) > 2):
                    score += 0.25

                if score > 0.05:
                    scored_chunks.append({
                        "score": round(score, 4),
                        "content": item["content"],
                        "document_id": item["document_id"],
                        "filename": item["filename"],
                        "chunk_index": item["chunk_index"]
                    })
            except Exception:
                continue

        scored_chunks.sort(key=lambda x: x["score"], reverse=True)
        return scored_chunks[:top_k]

rag_engine = RAGEngine()
