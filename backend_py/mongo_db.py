"""
mongo_db.py  —  MongoDB connector and database layer.
Handles all operations for users, documents, conversations, messages, embeddings, and semantic cache.
"""
import os
from datetime import datetime, timezone
import numpy as np
from bson import ObjectId
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv()

MONGO_URI = os.getenv("MONGO_URI") or os.getenv("MONGODB_URI") or "mongodb://localhost:27017/legal-rag"

# Global client and db
client = MongoClient(MONGO_URI)
db = client.get_database()

# Ensure indexes
db.users.create_index("email", unique=True)
db.documents.create_index([("user", 1)])
db.conversations.create_index([("user", 1)])
db.messages.create_index([("conversation", 1)])
db.embeddings.create_index([("userId", 1), ("docId", 1)])
db.semantic_cache.create_index([("query", 1)])

# Helper to serialize Mongo docs to JSON-friendly dicts
def _clean(doc):
    if not doc:
        return None
    doc = dict(doc)
    doc["_id"] = str(doc["_id"])
    for key, val in list(doc.items()):
        if isinstance(val, ObjectId):
            doc[key] = str(val)
        elif isinstance(val, datetime):
            doc[key] = val.isoformat() + "Z"
    return doc

def _now():
    return datetime.now(tz=timezone.utc)

def _cosine(a: list, b: list) -> float:
    va, vb = np.array(a, dtype=np.float32), np.array(b, dtype=np.float32)
    na, nb = np.linalg.norm(va), np.linalg.norm(vb)
    if na == 0 or nb == 0:
        return 0.0
    return float(np.dot(va, vb) / (na * nb))

# ────────────────────────────── Auth / User CRUD ──────────────────────────────

def find_user_by_email(email: str):
    user = db.users.find_one({"email": email})
    return _clean(user)

def find_user_by_id(user_id: str):
    try:
        user = db.users.find_one({"_id": ObjectId(user_id)})
        return _clean(user)
    except Exception:
        return None

def create_user(name: str, email: str, password_hash: str):
    user_doc = {
        "name": name,
        "email": email,
        "password": password_hash,
        "createdAt": _now()
    }
    result = db.users.insert_one(user_doc)
    user_doc["_id"] = result.inserted_id
    return _clean(user_doc)

# ────────────────────────────── Documents CRUD ──────────────────────────────

def get_user_documents(user_id: str):
    docs = db.documents.find({"user": user_id})
    return [_clean(d) for d in docs]

def find_document_by_id(doc_id: str, user_id: str):
    try:
        doc = db.documents.find_one({"_id": ObjectId(doc_id), "user": user_id})
        return _clean(doc)
    except Exception:
        return None

def create_document(doc_data: dict):
    doc_data["createdAt"] = _now()
    result = db.documents.insert_one(doc_data)
    doc_data["_id"] = result.inserted_id
    return _clean(doc_data)

def delete_document(doc_id: str, user_id: str):
    try:
        # Delete doc record
        db.documents.delete_one({"_id": ObjectId(doc_id), "user": user_id})
        # Delete document embeddings
        db.embeddings.delete_many({"docId": doc_id, "userId": user_id})
        return True
    except Exception:
        return False

# ──────────────────────────── Vector Search (Embeddings) ───────────────────────────

def save_document_embeddings(user_id: str, doc_id: str, chunks: list[dict]):
    """
    chunks: list of { chunkId, text, pageNumber, embedding }
    """
    # Delete any existing first to avoid duplicate upload chunks
    db.embeddings.delete_many({"userId": user_id, "docId": doc_id})
    
    records = []
    for chunk in chunks:
        records.append({
            "userId": user_id,
            "docId": doc_id,
            "chunkId": chunk["chunkId"],
            "text": chunk["text"],
            "pageNumber": chunk["pageNumber"],
            "embedding": chunk["embedding"],
            "createdAt": _now()
        })
    if records:
        db.embeddings.insert_many(records)

def search_similarity(user_id: str, query_embedding: list[float], top_k: int = 5) -> list[dict]:
    # Retrieve all embeddings for this user
    cursor = db.embeddings.find({"userId": user_id})
    results = []
    for doc in cursor:
        score = _cosine(query_embedding, doc["embedding"])
        results.append({
            "chunkId": doc["chunkId"],
            "text": doc["text"],
            "score": score,
            "docId": str(doc["docId"]),
            "pageNumber": doc["pageNumber"]
        })
    results.sort(key=lambda x: x["score"], reverse=True)
    return results[:top_k]

# ────────────────────────────── Chat Conversations ──────────────────────────────

def get_user_conversations(user_id: str):
    convs = db.conversations.find({"user": user_id}).sort("updatedAt", -1)
    return [_clean(c) for c in convs]

def find_conversation(conv_id: str, user_id: str):
    try:
        conv = db.conversations.find_one({"_id": ObjectId(conv_id), "user": user_id})
        return _clean(conv)
    except Exception:
        return None

def create_conversation(user_id: str, title: str):
    conv_doc = {
        "user": user_id,
        "title": title,
        "createdAt": _now(),
        "updatedAt": _now()
    }
    result = db.conversations.insert_one(conv_doc)
    conv_doc["_id"] = result.inserted_id
    return _clean(conv_doc)

def update_conversation_timestamp(conv_id: str):
    try:
        db.conversations.update_one(
            {"_id": ObjectId(conv_id)},
            {"$set": {"updatedAt": _now()}}
        )
    except Exception:
        pass

def delete_conversation(conv_id: str, user_id: str):
    try:
        db.conversations.delete_one({"_id": ObjectId(conv_id), "user": user_id})
        db.messages.delete_many({"conversation": conv_id})
        return True
    except Exception:
        return False

# ────────────────────────────── Messages CRUD ──────────────────────────────

def get_conversation_messages(conv_id: str):
    msgs = db.messages.find({"conversation": conv_id}).sort("createdAt", 1)
    return [_clean(m) for m in msgs]

def create_message(msg_data: dict):
    msg_data["createdAt"] = _now()
    result = db.messages.insert_one(msg_data)
    msg_data["_id"] = result.inserted_id
    return _clean(msg_data)

# ────────────────────────────── Semantic Caching ──────────────────────────────

def check_semantic_cache(query_embedding: list[float], threshold: float = 0.92) -> dict | None:
    """
    Check if a similar query was answered before.
    Returns the cached answer if match score >= threshold, otherwise None.
    """
    cursor = db.semantic_cache.find()
    best_score = -1.0
    best_match = None
    
    for doc in cursor:
        score = _cosine(query_embedding, doc["query_embedding"])
        if score > best_score:
            best_score = score
            best_match = doc
            
    if best_match and best_score >= threshold:
        print(f"[cache] Semantic cache Hit! Score: {best_score:.4f} for query: '{best_match['query']}'")
        return {
            "answer": best_match["answer"],
            "citations": best_match.get("citations", []),
            "score": best_score
        }
        
    return None

def add_to_semantic_cache(query: str, query_embedding: list[float], answer: str, citations: list[dict]):
    """Cache the query, its embedding, and the generated answer."""
    cache_doc = {
        "query": query,
        "query_embedding": query_embedding,
        "answer": answer,
        "citations": citations,
        "createdAt": _now()
    }
    db.semantic_cache.insert_one(cache_doc)
    print(f"[cache] Query successfully cached: '{query}'")
