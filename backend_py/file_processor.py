"""
file_processor.py  —  PDF / DOCX / TXT text extraction + chunking
"""
import io
import re

CHUNK_SIZE    = 1000
CHUNK_OVERLAP = 200


# ──────────────────────────── text splitter ───────────────────────────────

def _split_text(text: str) -> list[str]:
    """Recursive character text splitter (no external dependency)."""
    if not text.strip():
        return []
    if len(text) <= CHUNK_SIZE:
        return [text.strip()]

    for sep in ["\n\n", "\n", ". ", " ", ""]:
        if sep and sep not in text:
            continue

        parts   = text.split(sep) if sep else list(text)
        chunks  = []
        current = ""

        for part in parts:
            candidate = (current + sep + part) if current else part
            if len(candidate) <= CHUNK_SIZE:
                current = candidate
            else:
                if current.strip():
                    chunks.append(current.strip())
                # start next chunk with overlap
                overlap = current[-CHUNK_OVERLAP:] if current else ""
                current = (overlap + sep + part) if overlap else part

        if current.strip():
            chunks.append(current.strip())

        if chunks:
            return chunks

    # fallback: hard split
    return [
        text[i : i + CHUNK_SIZE]
        for i in range(0, len(text), CHUNK_SIZE - CHUNK_OVERLAP)
        if text[i : i + CHUNK_SIZE].strip()
    ]


# ──────────────────────────── processors ─────────────────────────────────

def process_pdf(file_bytes: bytes) -> list[dict]:
    """Extract text page-by-page from PDF and chunk it."""
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(file_bytes))
    chunks = []

    for page_num, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        text = re.sub(r"\s+", " ", text).strip()
        if not text:
            continue
        for chunk in _split_text(text):
            chunks.append({"text": chunk, "pageNumber": str(page_num)})

    return chunks


def process_docx(file_bytes: bytes) -> list[dict]:
    """Extract text from DOCX and chunk it."""
    from docx import Document

    doc       = Document(io.BytesIO(file_bytes))
    full_text = "\n".join(p.text for p in doc.paragraphs if p.text.strip())
    return [{"text": c, "pageNumber": "N/A"} for c in _split_text(full_text)]


def process_txt(file_bytes: bytes) -> list[dict]:
    """Decode TXT and chunk it."""
    text = file_bytes.decode("utf-8", errors="replace")
    return [{"text": c, "pageNumber": "N/A"} for c in _split_text(text)]
