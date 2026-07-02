"""
main.py  —  FastAPI backend for AI-Powered Legal RAG Platform.
Uses MongoDB for authentication, document records, vector storage, and semantic caching.
"""
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

import mongo_db as db
import ai_service
import file_processor as fp

# ─────────────────────────────── config ────────────────────────────────────

load_dotenv()

PORT       = int(os.getenv("PORT", 5000))
JWT_SECRET = os.getenv("JWT_SECRET", "super_secret_legal_rag_token_key_123!")
JWT_EXPIRE = 7  # days

BASE_DIR   = Path(__file__).parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# ─────────────────────────────── app setup ─────────────────────────────────

app = FastAPI(title="Legal RAG API", version="2.5.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:3001", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─────────────────────────────── auth helpers ──────────────────────────────

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())


def create_token(user_id: str) -> str:
    payload = {
        "id": user_id,
        "exp": datetime.now(tz=timezone.utc) + timedelta(days=JWT_EXPIRE),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


def get_current_user(request: Request) -> dict:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="No token provided")
    token   = auth.split(" ", 1)[1]
    payload = decode_token(token)
    user    = db.find_user_by_id(payload["id"])
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ─────────────────────────────── health ────────────────────────────────────

@app.get("/api/health")
def health():
    return {"success": True, "message": "Legal RAG API is running fine."}


# ─────────────────────────────── auth routes ───────────────────────────────

class RegisterBody(BaseModel):
    name: str
    email: str
    password: str


class LoginBody(BaseModel):
    email: str
    password: str


@app.post("/api/auth/register")
def register(body: RegisterBody):
    if db.find_user_by_email(body.email):
        raise HTTPException(status_code=400, detail="Email already registered")
    user = db.create_user(
        name=body.name,
        email=body.email,
        password_hash=hash_password(body.password)
    )
    token = create_token(user["_id"])
    return {"success": True, "data": {"token": token, "user": {
        "_id": user["_id"], "name": user["name"], "email": user["email"]
    }}}


@app.post("/api/auth/login")
def login(body: LoginBody):
    # Local Counselor Mode bypass
    if body.email == "counsel@local.firm" and body.password == "localmode":
        user = db.find_user_by_email("counsel@local.firm")
        if not user:
            user = db.create_user(
                name="Local Counsel",
                email="counsel@local.firm",
                password_hash=hash_password("localmode")
            )
        token = create_token(user["_id"])
        return {"success": True, "data": {"token": token, "user": {
            "_id": user["_id"], "name": user["name"], "email": user["email"]
        }}}

    user = db.find_user_by_email(body.email)
    if not user or not verify_password(body.password, user.get("password", "")):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_token(user["_id"])
    return {"success": True, "data": {"token": token, "user": {
        "_id": user["_id"], "name": user["name"], "email": user["email"]
    }}}


@app.get("/api/auth/me")
def me(current_user: dict = Depends(get_current_user)):
    u = current_user
    return {"success": True, "data": {"_id": u["_id"], "name": u["name"], "email": u["email"]}}


# ─────────────────────────────── document routes ───────────────────────────

@app.get("/api/documents")
def list_documents(current_user: dict = Depends(get_current_user)):
    uid   = current_user["_id"]
    docs  = db.get_user_documents(uid)
    total = len(docs)
    size  = sum(d.get("fileSize", 0) for d in docs)
    convs = len(db.get_user_conversations(uid))
    return {
        "success": True,
        "data":    docs,
        "stats": {
            "totalDocuments":    total,
            "totalChats":        convs,
            "storageUsedBytes":  size,
            "storageUsedFormatted": f"{size / 1_048_576:.2f} MB",
        },
    }


@app.post("/api/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    tags: Optional[str] = Form(None),
    current_user: dict = Depends(get_current_user),
):
    uid = current_user["_id"]

    # Validate extension
    ext = Path(file.filename).suffix.lower().lstrip(".")
    if ext not in ("pdf", "docx", "txt"):
        raise HTTPException(status_code=400, detail="Only PDF, DOCX, TXT supported")

    file_bytes = await file.read()
    file_size  = len(file_bytes)

    if file_size > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds 10 MB limit")

    # Save file locally
    user_upload_dir = UPLOAD_DIR / uid
    user_upload_dir.mkdir(parents=True, exist_ok=True)
    ts        = int(datetime.now(tz=timezone.utc).timestamp() * 1000)
    safe_name = f"{ts}_{file.filename}"
    file_path = user_upload_dir / safe_name
    file_path.write_bytes(file_bytes)

    # Parse tags
    tag_list = [t.strip() for t in tags.split(",")] if tags else []

    # Save document record first
    doc = db.create_document({
        "user":         uid,
        "originalName": file.filename,
        "filename":     safe_name,
        "path":         str(file_path),
        "fileType":     ext,
        "fileSize":     file_size,
        "tags":         tag_list,
    })
    doc_id = doc["_id"]

    try:
        # Extract text chunks
        print(f"[upload] Processing {file.filename} ({ext.upper()})…")
        if ext == "pdf":
            chunks = fp.process_pdf(file_bytes)
        elif ext == "docx":
            chunks = fp.process_docx(file_bytes)
        else:
            chunks = fp.process_txt(file_bytes)

        if not chunks:
            raise ValueError("No text could be extracted from the document")

        print(f"[upload] Extracted {len(chunks)} chunks. Generating embeddings…")

        # Generate embeddings (batch)
        texts      = [c["text"] for c in chunks]
        embeddings = ai_service.get_batch_embeddings(texts)

        # Build chunk records with embeddings
        chunk_records = [
            {
                "chunkId":    i + 1,
                "text":       chunks[i]["text"],
                "pageNumber": chunks[i]["pageNumber"],
                "embedding":  embeddings[i],
            }
            for i in range(len(chunks))
        ]

        # Save to MongoDB vector store
        db.save_document_embeddings(uid, doc_id, chunk_records)
        print(f"[upload] ✓ Document {doc_id} processed successfully ({len(chunks)} chunks)")

    except Exception as exc:
        # Rollback: remove file and document record
        if file_path.exists():
            file_path.unlink()
        db.delete_document(doc_id, uid)
        raise HTTPException(status_code=500, detail=f"Failed to process document: {exc}")

    return {"success": True, "message": "Document uploaded and processed successfully.", "data": doc}


@app.delete("/api/documents/{doc_id}")
def delete_document(doc_id: str, current_user: dict = Depends(get_current_user)):
    uid = current_user["_id"]
    doc = db.find_document_by_id(doc_id, uid)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    # Delete file from disk
    fpath = Path(doc.get("path", ""))
    if fpath.exists():
        fpath.unlink()

    # Delete embeddings and doc record
    db.delete_document(doc_id, uid)

    return {"success": True, "message": "Document deleted"}


# ─────────────────────────────── chat routes ───────────────────────────────

class QueryBody(BaseModel):
    question: str
    conversationId: Optional[str] = None


@app.post("/api/chat/query")
async def query_rag(body: QueryBody, current_user: dict = Depends(get_current_user)):
    uid      = current_user["_id"]
    question = body.question.strip()

    if not question:
        raise HTTPException(status_code=400, detail="Please provide a question")

    # Get or create conversation
    conversation      = None
    is_new_conv       = False

    if body.conversationId:
        conversation = db.find_conversation(body.conversationId, uid)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")
    else:
        title        = question[:45] + "…" if len(question) > 45 else question
        conversation = db.create_conversation(uid, title)
        is_new_conv = True

    conv_id = conversation["_id"]

    async def sse_stream():
        try:
            # 1. Embed the question
            query_emb = ai_service.get_embedding(question)

            # 2. Check semantic cache
            cache_hit = db.check_semantic_cache(query_emb, threshold=0.92)

            # Save user message
            db.create_message({"conversation": conv_id, "sender": "user", "text": question})

            # Handle Cache Hit Case
            if cache_hit:
                cached_ans = cache_hit["answer"]
                citations  = cache_hit["citations"]
                
                # Send SSE metadata from cache
                yield f"data: {json.dumps({'type':'metadata','conversationId':conv_id,'title':conversation['title'],'isNewConversation':is_new_conv,'citations':citations})}\n\n"
                
                # Stream cached answer
                # We yield in word tokens to simulate active stream
                for token in cached_ans.split(" "):
                    yield f"data: {json.dumps({'type':'token','text':token + ' '})}\n\n"
                
                # Save assistant message
                db.create_message({"conversation": conv_id, "sender": "assistant", "text": cached_ans, "citations": citations})
                db.update_conversation_timestamp(conv_id)
                yield f"data: {json.dumps({'type':'done'})}\n\n"
                return

            # 3. Cache Miss: Find top 5 relevant chunks
            top_chunks = db.search_similarity(uid, query_emb, top_k=5)

            # 4. No documents case
            if not top_chunks:
                fallback = "I could not find this information in the uploaded documents because no documents have been uploaded yet."
                yield f"data: {json.dumps({'type':'metadata','conversationId':conv_id,'title':conversation['title'],'isNewConversation':is_new_conv,'citations':[]})}\n\n"
                yield f"data: {json.dumps({'type':'token','text':fallback})}\n\n"
                db.create_message({"conversation": conv_id, "sender": "assistant", "text": fallback, "citations": []})
                db.update_conversation_timestamp(conv_id)
                yield f"data: {json.dumps({'type':'done'})}\n\n"
                return

            # 5. Build context + citations
            doc_ids   = list({c["docId"] for c in top_chunks})
            docs      = []
            for did in doc_ids:
                d = db.find_document_by_id(did, uid)
                if d:
                    docs.append(d)
            doc_map   = {d["_id"]: d["originalName"] for d in docs}

            context   = ""
            citations = []
            for i, chunk in enumerate(top_chunks):
                doc_name = doc_map.get(chunk["docId"], "Unknown Document")
                context += f"--- Chunk {i+1} (Source: {doc_name}, Page: {chunk['pageNumber']}) ---\n{chunk['text']}\n\n"
                citations.append({
                    "docId":   chunk["docId"],
                    "docName": doc_name,
                    "page":    chunk["pageNumber"],
                    "snippet": chunk["text"][:200] + ("…" if len(chunk["text"]) > 200 else ""),
                })

            # 6. Send SSE metadata
            yield f"data: {json.dumps({'type':'metadata','conversationId':conv_id,'title':conversation['title'],'isNewConversation':is_new_conv,'citations':citations})}\n\n"

            # 7. Stream LLM answer
            full_text = ""
            async for token in ai_service.generate_answer_stream(context, question):
                full_text += token
                yield f"data: {json.dumps({'type':'token','text':token})}\n\n"

            # 8. Save assistant message
            db.create_message({"conversation": conv_id, "sender": "assistant", "text": full_text, "citations": citations})
            db.update_conversation_timestamp(conv_id)

            # 9. Cache the query & answer pair for future semantic hits
            db.add_to_semantic_cache(question, query_emb, full_text, citations)

            yield f"data: {json.dumps({'type':'done'})}\n\n"

        except Exception as exc:
            print(f"[chat] Error: {exc}")
            yield f"data: {json.dumps({'type':'error','error':str(exc)})}\n\n"

    return StreamingResponse(
        sse_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.get("/api/chat/history")
def chat_history(current_user: dict = Depends(get_current_user)):
    uid   = current_user["_id"]
    convs = db.get_user_conversations(uid)
    return {"success": True, "data": convs}


@app.get("/api/chat/history/{conv_id}")
def get_messages(conv_id: str, current_user: dict = Depends(get_current_user)):
    uid  = current_user["_id"]
    conv = db.find_conversation(conv_id, uid)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    msgs = db.get_conversation_messages(conv_id)
    return {"success": True, "data": msgs}


@app.delete("/api/chat/history/{conv_id}")
def delete_conversation(conv_id: str, current_user: dict = Depends(get_current_user)):
    uid  = current_user["_id"]
    success = db.delete_conversation(conv_id, uid)
    if not success:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {"success": True, "message": "Conversation deleted"}


# ─────────────────────────────── entry point ───────────────────────────────

if __name__ == "__main__":
    import uvicorn
    print("=" * 55)
    print("  Legal RAG — Python FastAPI Backend (MongoDB)")
    print(f"  Running on http://localhost:{PORT}")
    print("=" * 55)
    uvicorn.run("main:app", host="0.0.0.0", port=PORT, reload=True)
