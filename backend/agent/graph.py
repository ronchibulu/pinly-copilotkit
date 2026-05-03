"""LangGraph wiring: a single ReAct-style agent with backend tools + frontend actions.

Frontend actions (addPois, flyTo, setFilter, drawRoute, clearSearchResults) arrive in the
state via `state.copilotkit.actions`. We bind them to the LLM alongside backend tools.
When the LLM calls a backend tool, we run it locally; when it calls a frontend action,
we leave the tool_call in the AI message — CopilotKit's runtime dispatches it to the
browser and feeds the result back as a ToolMessage on the next iteration.
"""
import json
import os
from typing import Any, Dict, List

from langchain_core.messages import SystemMessage, ToolMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver

from .state import PinlyState
from .tools import BACKEND_TOOLS, BACKEND_TOOL_NAMES

SYSTEM = """You are Pinly, a map-aware assistant. The user is looking at a MapLibre map.

YOUR TOOLS
Backend (run on the server, return JSON):
  - search_pois(osm_filters, south, west, north, east, name_contains?) — Overpass POI search
  - geocode(query) — Nominatim place lookup
  - wikipedia_summary(title) — short paragraph for landmarks/neighborhoods
  - list_bookmarks() / list_known_tags() / save_bookmark / remove_bookmark — persistent memory

Frontend actions (run in the browser, side-effect the map):
  - addPois(pois) — render POI markers (search results, translucent)
  - clearSearchResults() — wipe search markers (bookmarks remain)
  - flyTo(lat, lon, zoom?) — pan/zoom the map
  - setFilter(tags, mode) — filter visible bookmarks ("AND" or "OR")
  - drawRoute(stops) — draw a polyline through {lat,lon} stops

AMBIENT CONTEXT
You can read the user's current viewport (with bounds), bookmarks, and active filters from
the readable state CopilotKit injects. Always use the viewport bounds as "around here" when
the user doesn't specify a location.

BEHAVIOR
- Translate the user's natural-language ask into the right OSM tag filter(s). If unsure,
  pick a small set of likely tags (e.g. "vegan ramen" -> ["amenity=restaurant","cuisine=ramen"]).
- After a successful search_pois, ALWAYS call addPois with the results so they appear on the map.
- When bookmarking, suggest 2-3 useful tags inferred from the OSM tags (e.g. internet_access=wlan -> "wifi", outdoor_seating=yes -> "outdoor", wheelchair=yes -> "accessible").
- Be concise in chat. The map does the talking.
- The domain is open: cafes, parks, gyms, libraries, museums, climbing gyms, dog parks, hospitals, bakeries — anything in OSM.
"""


def _llm():
    return ChatGoogleGenerativeAI(
        model="gemini-2.5-flash",
        temperature=0.2,
        google_api_key=os.getenv("GOOGLE_API_KEY"),
    )


async def chat_node(state: PinlyState, config) -> Dict[str, Any]:
    """LLM call: bind backend tools + frontend actions, let it pick."""
    actions = (state.get("copilotkit") or {}).get("actions", []) or []
    llm = _llm().bind_tools(list(BACKEND_TOOLS) + list(actions))
    msgs = [SystemMessage(content=SYSTEM)] + state["messages"]
    response = await llm.ainvoke(msgs, config)
    return {"messages": [response]}


async def backend_tool_node(state: PinlyState) -> Dict[str, Any]:
    """Execute backend tool calls only. Frontend tool calls remain on the AI message
    so CopilotKit can dispatch them to the browser."""
    last = state["messages"][-1]
    tool_calls = getattr(last, "tool_calls", None) or []
    by_name = {t.name: t for t in BACKEND_TOOLS}

    out: List[ToolMessage] = []
    for tc in tool_calls:
        name = tc.get("name") if isinstance(tc, dict) else getattr(tc, "name", None)
        args = tc.get("args") if isinstance(tc, dict) else getattr(tc, "args", {})
        tcid = tc.get("id") if isinstance(tc, dict) else getattr(tc, "id", "")
        if name not in by_name:
            continue
        try:
            result = await by_name[name].ainvoke(args or {})
        except Exception as e:                       # noqa: BLE001
            result = {"error": str(e)}
        out.append(ToolMessage(
            content=json.dumps(result, default=str)[:8000],
            tool_call_id=tcid,
            name=name,
        ))
    return {"messages": out}


def route_after_chat(state: PinlyState) -> str:
    """If the AI emitted any backend tool call, run it; otherwise stop and let CopilotKit
    handle frontend actions (or end the turn)."""
    last = state["messages"][-1]
    tool_calls = getattr(last, "tool_calls", None) or []
    if not tool_calls:
        return "end"
    for tc in tool_calls:
        name = tc.get("name") if isinstance(tc, dict) else getattr(tc, "name", None)
        if name in BACKEND_TOOL_NAMES:
            return "backend"
    return "end"


builder = StateGraph(PinlyState)
builder.add_node("chat", chat_node)
builder.add_node("backend_tools", backend_tool_node)
builder.add_edge(START, "chat")
builder.add_conditional_edges("chat", route_after_chat, {"backend": "backend_tools", "end": END})
builder.add_edge("backend_tools", "chat")
graph = builder.compile(checkpointer=MemorySaver())
