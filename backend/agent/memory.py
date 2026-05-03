"""File-backed bookmark store. Single-user, single-file, grep-friendly."""
import json
import os
import time
import uuid
from pathlib import Path
from typing import List, Optional

DATA_DIR = Path(os.getenv("PINLY_DATA_DIR", str(Path(__file__).resolve().parent.parent / "data")))
BOOKMARKS = DATA_DIR / "bookmarks.jsonl"


def _ensure() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not BOOKMARKS.exists():
        BOOKMARKS.touch()


def load_bookmarks() -> List[dict]:
    _ensure()
    out: List[dict] = []
    for line in BOOKMARKS.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            out.append(json.loads(line))
        except Exception:
            continue
    return out


def _write_all(items: List[dict]) -> None:
    _ensure()
    with BOOKMARKS.open("w", encoding="utf-8") as f:
        for it in items:
            f.write(json.dumps(it, ensure_ascii=False) + "\n")


def save_bookmark(b: dict) -> dict:
    items = load_bookmarks()
    bid = b.get("id") or f"local/{uuid.uuid4().hex[:8]}"
    b["id"] = bid
    b.setdefault("created_at", time.time())
    b.setdefault("visit_count", 0)
    b["tags"] = sorted({t.strip() for t in (b.get("tags") or []) if t and t.strip()})
    items = [it for it in items if it.get("id") != bid]
    items.append(b)
    _write_all(items)
    return b


def update_bookmark(bid: str, patch: dict) -> Optional[dict]:
    items = load_bookmarks()
    found: Optional[dict] = None
    for i, it in enumerate(items):
        if it.get("id") == bid:
            it.update(patch)
            if "tags" in patch and patch["tags"] is not None:
                it["tags"] = sorted({t for t in patch["tags"] if t})
            items[i] = it
            found = it
            break
    if found:
        _write_all(items)
    return found


def delete_bookmark(bid: str) -> bool:
    items = load_bookmarks()
    new_items = [it for it in items if it.get("id") != bid]
    if len(new_items) == len(items):
        return False
    _write_all(new_items)
    return True


def list_tags() -> List[str]:
    seen = set()
    for it in load_bookmarks():
        for t in it.get("tags", []) or []:
            seen.add(t)
    return sorted(seen)
