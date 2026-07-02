"""
ai_service.py  —  HuggingFace AI via huggingface_hub InferenceClient
  - Embeddings : sentence-transformers/all-MiniLM-L6-v2
  - Chat       : meta-llama/Llama-3.3-70B-Instruct  (streaming)
"""
import os
import time
from typing import AsyncGenerator

from dotenv import load_dotenv
from huggingface_hub import InferenceClient

load_dotenv()

HF_TOKEN     = os.getenv("HF_TOKEN") or os.getenv("HUGGINGFACEHUB_API_TOKEN", "")
EMBED_MODEL  = "sentence-transformers/all-MiniLM-L6-v2"
CHAT_MODEL   = "meta-llama/Llama-3.3-70B-Instruct"


def _get_client() -> InferenceClient:
    if not HF_TOKEN:
        raise RuntimeError("HF_TOKEN is missing. Set it in backend_py/.env")
    return InferenceClient(token=HF_TOKEN)


# ─────────────────────── embeddings ───────────────────────────────────────

def get_embedding(text: str) -> list[float]:
    """Single text → 384-dim vector via HF Inference API."""
    client = _get_client()
    result = client.feature_extraction(text, model=EMBED_MODEL)
    # result may be a 2D numpy array (1, 384) for a single input
    import numpy as np
    arr = np.array(result)
    if arr.ndim == 2:
        arr = arr[0]
    return arr.tolist()


def get_batch_embeddings(texts: list[str]) -> list[list[float]]:
    """Batch texts → list of 384-dim vectors with retry/backoff."""
    client  = _get_client()
    results = []
    batch_size = 64
    import numpy as np

    print(f"  Generating embeddings for {len(texts)} chunks (batch={batch_size})…")

    for i in range(0, len(texts), batch_size):
        batch   = texts[i : i + batch_size]
        retries = 5
        delay   = 3.0

        while True:
            try:
                raw = client.feature_extraction(batch, model=EMBED_MODEL)
                arr = np.array(raw)
                # shape should be (n, 384)
                if arr.ndim == 1:
                    arr = arr.reshape(1, -1)
                results.extend(arr.tolist())
                print(f"    ✓ {min(i + batch_size, len(texts))} / {len(texts)}")
                break
            except Exception as exc:
                retries -= 1
                is_rate = any(k in str(exc) for k in ("429", "rate", "Rate", "overload", "Too Many"))
                if retries > 0:
                    print(f"    ⚠ Retrying in {delay:.0f}s ({retries} left): {exc}")
                    time.sleep(delay)
                    delay = min(delay * 2, 60)
                else:
                    raise RuntimeError(f"Batch embedding failed: {exc}") from exc

        # small pause between successful batches
        if i + batch_size < len(texts):
            time.sleep(1.0)

    return results


# ─────────────────────── streaming chat ───────────────────────────────────

async def generate_answer_stream(
    retrieved_chunks: str, user_question: str
) -> AsyncGenerator[str, None]:
    """Async generator → yields token strings from Llama 3.3 70B."""
    import asyncio

    client = _get_client()

    system_prompt = (
        "You are a legal document assistant.\n\n"
        "Answer ONLY using the provided document context.\n\n"
        "If the answer does not exist in the provided context, respond:\n\n"
        "'I could not find this information in the uploaded documents.'\n\n"
        "Never use your own knowledge.\n"
        "Never guess.\n"
        "Never fabricate information.\n"
        "Never create legal advice."
    )

    user_content = (
        f"Context:\n{retrieved_chunks}\n\n"
        f"Question:\n{user_question}\n\n"
        "Instructions:\n"
        "* Answer only from context.\n"
        "* If information is missing, say that it is not present.\n"
        "* Quote relevant text where useful.\n"
        "* Keep answers concise and professional."
    )

    loop = asyncio.get_event_loop()

    # Run the blocking HF streaming call in a thread executor
    # so we don't block the async event loop
    import concurrent.futures

    def _stream_sync():
        tokens = []
        for chunk in client.chat_completion(
            model=CHAT_MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user",   "content": user_content},
            ],
            max_tokens=1024,
            temperature=0.1,
            stream=True,
        ):
            token = chunk.choices[0].delta.content
            if token:
                tokens.append(token)
        return tokens

    executor = concurrent.futures.ThreadPoolExecutor(max_workers=1)
    future   = loop.run_in_executor(executor, _stream_sync)

    # We have to collect first then yield because huggingface_hub's streaming
    # is synchronous under the hood.  For true async streaming we yield in chunks.
    tokens = await future
    for token in tokens:
        yield token
