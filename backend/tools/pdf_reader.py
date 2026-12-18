import os
import pypdf
from typing import Dict, Any
from backend.tools.base import BaseTool

class PDFReaderTool(BaseTool):
    name = "pdf_reader"
    description = "Extract and read text content from PDF documents."
    permission_level = "LOW"

    async def validate(self, params: Dict[str, Any]) -> bool:
        filepath = params.get("filepath")
        if not filepath or not isinstance(filepath, str):
            return False
        normalized = os.path.abspath(filepath)
        return os.path.exists(normalized) and filepath.lower().endswith(".pdf")

    async def execute(self, params: Dict[str, Any]) -> Dict[str, Any]:
        filepath = params.get("filepath", "")
        if not await self.validate(params):
            return {"success": False, "error": f"Invalid PDF file path: {filepath}"}

        try:
            reader = pypdf.PdfReader(filepath)
            text_chunks = []
            for idx, page in enumerate(reader.pages):
                extracted = page.extract_text() or ""
                if extracted.strip():
                    text_chunks.append(f"--- Page {idx+1} ---\n{extracted.strip()}")
            full_text = "\n\n".join(text_chunks)
            return {
                "success": True,
                "filepath": filepath,
                "pages": len(reader.pages),
                "text": full_text[:30000]
            }
        except Exception as e:
            return {"success": False, "error": str(e)}
