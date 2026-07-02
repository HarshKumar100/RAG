"""
json_db.py  —  Local JSON flat-file database (mirrors jsonDb.js)
"""
import json
import random
import re
import string
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).parent
DB_DIR = BASE_DIR / "local_db"

# ─────────────────────────────── helpers ──────────────────────────────────

def _file(table: str) -> Path:
    DB_DIR.mkdir(parents=True, exist_ok=True)
    return DB_DIR / f"{table}.json"


def _read(table: str) -> list[dict]:
    f = _file(table)
    if not f.exists():
        f.write_text("[]")
        return []
    try:
        return json.loads(f.read_text(encoding="utf-8"))
    except Exception:
        return []


def _write(table: str, data: list[dict]):
    _file(table).write_text(
        json.dumps(data, indent=2, default=str, ensure_ascii=False),
        encoding="utf-8",
    )


def _gen_id() -> str:
    chars = string.ascii_lowercase + string.digits
    rand = "".join(random.choices(chars, k=9))
    ts = hex(int(datetime.now(tz=timezone.utc).timestamp() * 1000))[2:]
    return rand + ts


def _now() -> str:
    return datetime.now(tz=timezone.utc).isoformat().replace("+00:00", "Z")


def _match(item: dict, filt: dict) -> bool:
    """Simple MongoDB-style filter matching."""
    for key, val in filt.items():
        item_val = item.get(key)
        if isinstance(val, dict):
            if "$regex" in val:
                flags = re.IGNORECASE if val.get("$options", "") == "i" else 0
                if not re.search(val["$regex"], str(item_val or ""), flags):
                    return False
            elif "$in" in val:
                in_set = {str(v) for v in val["$in"]}
                if isinstance(item_val, list):
                    if not any(str(v) in in_set for v in item_val):
                        return False
                else:
                    if str(item_val) not in in_set:
                        return False
            elif "$gte" in val or "$lte" in val:
                try:
                    item_dt = datetime.fromisoformat(str(item_val).replace("Z", "+00:00"))
                    if "$gte" in val:
                        if item_dt < datetime.fromisoformat(str(val["$gte"]).replace("Z", "+00:00")):
                            return False
                    if "$lte" in val:
                        if item_dt > datetime.fromisoformat(str(val["$lte"]).replace("Z", "+00:00")):
                            return False
                except Exception:
                    pass
        else:
            if str(item_val or "") != str(val or ""):
                return False
    return True


# ─────────────────────────────── public API ───────────────────────────────

def find(table: str, filt: dict | None = None) -> list[dict]:
    data = _read(table)
    if not filt:
        return data
    return [d for d in data if _match(d, filt)]


def find_one(table: str, filt: dict) -> dict | None:
    results = find(table, filt)
    return results[0] if results else None


def find_by_id(table: str, doc_id: str) -> dict | None:
    data = _read(table)
    return next((d for d in data if d.get("_id") == str(doc_id)), None)


def create(table: str, doc: dict) -> dict:
    data = _read(table)
    new_doc = {"_id": _gen_id(), "createdAt": _now(), **doc}
    data.append(new_doc)
    _write(table, data)
    return new_doc


def insert_many(table: str, docs: list[dict]) -> list[dict]:
    data = _read(table)
    created = [{"_id": _gen_id(), "createdAt": _now(), **d} for d in docs]
    data.extend(created)
    _write(table, data)
    return created


def delete_by_id(table: str, doc_id: str) -> dict | None:
    data = _read(table)
    doc = next((d for d in data if d.get("_id") == str(doc_id)), None)
    _write(table, [d for d in data if d.get("_id") != str(doc_id)])
    return doc


def delete_many(table: str, filt: dict) -> int:
    data = _read(table)
    remaining = [d for d in data if not _match(d, filt)]
    deleted = len(data) - len(remaining)
    _write(table, remaining)
    return deleted


def update_many(table: str, filt: dict, update: dict) -> int:
    data = _read(table)
    count = 0
    for item in data:
        if _match(item, filt):
            count += 1
            if "$set" in update:
                item.update(update["$set"])
    _write(table, data)
    return count


def count(table: str, filt: dict | None = None) -> int:
    return len(find(table, filt or {}))
