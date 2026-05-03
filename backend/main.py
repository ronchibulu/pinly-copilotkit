"""FastAPI server: CopilotKit endpoint + bookmark CRUD."""
import os
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from copilotkit import CopilotKitRemoteEndpoint, LangGraphAgent
from copilotkit.integrations.fastapi import add_fastapi_endpoint

from agent.graph import graph
from agent import memory

load_dotenv()
app = FastAPI(title="Pinly")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], allow_methods=["*"], allow_headers=["*"],
)

sdk = CopilotKitRemoteEndpoint(agents=[
    LangGraphAgent(
        name="pinly",
        description="Map-aware single-user assistant for any OSM domain.",
        graph=graph,
    )
])
add_fastapi_endpoint(app, sdk, "/copilotkit")


# ---------- bookmarks REST ----------

class BookmarkIn(BaseModel):
    id: str
    name: str
    lat: float
    lon: float
    tags: List[str] = []
    notes: Optional[str] = None
    address: Optional[str] = None
    category: Optional[str] = None
    osm_tags: Optional[dict] = None


class BookmarkPatch(BaseModel):
    tags: Optional[List[str]] = None
    notes: Optional[str] = None
    last_visited: Optional[float] = None
    visit_count: Optional[int] = None


@app.get("/bookmarks")
def get_bookmarks():
    return {"items": memory.load_bookmarks()}


@app.post("/bookmarks")
def post_bookmark(b: BookmarkIn):
    return memory.save_bookmark(b.model_dump())


@app.patch("/bookmarks/{bid:path}")
def patch_bookmark(bid: str, p: BookmarkPatch):
    out = memory.update_bookmark(bid, {k: v for k, v in p.model_dump().items() if v is not None})
    if not out:
        raise HTTPException(404, "not found")
    return out


@app.delete("/bookmarks/{bid:path}")
def delete_bookmark(bid: str):
    if not memory.delete_bookmark(bid):
        raise HTTPException(404, "not found")
    return {"ok": True}


@app.get("/tags")
def get_tags():
    return {"tags": memory.list_tags()}


@app.get("/")
def health():
    return {"status": "ok", "bookmarks": len(memory.load_bookmarks())}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
