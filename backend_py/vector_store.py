"""
vector_store.py  —  Local cosine-similarity vector storage (mirrors vectorStoreService.js)
"""
import json
import numpy as np
from pathlib import Path

BASE_DIR         = Path(__file__).parent
VECTOR_STORE_DIR = BASE_DIR / "vector_store"


def _user_dir(user_id: str) -> Path:
    d = VECTOR_STORE_DIR / str(user_id)
    d.mkdir(parents=True, exist_ok=True)
    return d


def _cosine(a: list, b: list) -> float:
    va, vb = np.array(a, dtype=np.float32), np.array(b, dtype=np.float32)
    na, nb = np.linalg.norm(va), np.linalg.norm(vb)
    if na == 0 or nb == 0:
        return 0.0
    return float(np.dot(va, vb) / (na * nb))


# ──────────────────────────── public API ──────────────────────────────────

def save_embeddings(user_id: str, doc_id: str, chunks: list[dict]):
    """
    chunks: list of { chunkId, text, pageNumber, embedding }
    """
    fpath = _user_dir(user_id) / f"{doc_id}.json"
    fpath.write_text(json.dumps(chunks, indent=2, default=str), encoding="utf-8")


def delete_embeddings(user_id: str, doc_id: str):
    fpath = _user_dir(user_id) / f"{doc_id}.json"
    if fpath.exists():
        fpath.unlink()


def search_similarity(
    user_id: str,
    query_embedding: list[float],
    allowed_doc_ids: list[str] | None = None,
    top_k: int = 5,
) -> list[dict]:
    """Return top-k chunks most similar to query_embedding."""
    user_dir = VECTOR_STORE_DIR / str(user_id)
    if not user_dir.exists():
        return []

    results: list[dict] = []

    for fpath in user_dir.glob("*.json"):
        doc_id = fpath.stem
        if allowed_doc_ids and doc_id not in allowed_doc_ids:
            continue
        try:
            chunks = json.loads(fpath.read_text(encoding="utf-8"))
            for chunk in chunks:
                score = _cosine(query_embedding, chunk["embedding"])
                results.append(
                    {
                        "chunkId":    chunk.get("chunkId", chunk.get("chunk_id")),
                        "text":       chunk["text"],
                        "score":      score,
                        "docId":      doc_id,
                        "pageNumber": chunk.get("pageNumber", "N/A"),
                    }
                )
        except Exception as exc:
            print(f"[vector_store] Error reading {fpath}: {exc}")

    results.sort(key=lambda x: x["score"], reverse=True)
    return results[:top_k]
