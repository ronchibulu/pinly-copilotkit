# 13 — Pinly: Map-Native AI Agent

A single-user, desktop-first map agent. Ask in chat ("find ramen around here", "show me parks I haven't tried"); it paints OpenStreetMap markers, lets you bookmark with custom tags, and filters the map by any combination of those tags.

The agent works for **any domain that exists in OSM** — cafes, parks, gyms, libraries, museums, climbing gyms, dog parks, hospitals, bakeries — by picking the right OSM filter for the user's query.

## Stack

- **Backend:** Python + LangGraph + FastAPI + CopilotKit Python SDK
- **Frontend:** Next.js + MapLibre GL (via `react-map-gl/maplibre`) + Zustand + CopilotKit React UI
- **Tiles:** [OpenFreeMap](https://openfreemap.org) vector tiles — free, no key
- **POI data:** [Overpass API](https://overpass-api.de) (OpenStreetMap) — free, no key
- **Geocoding:** [Nominatim](https://nominatim.openstreetmap.org) — free, rate-limited
- **Enrichment:** Wikipedia REST API — free
- **LLM:** Google Gemini 2.0 Flash — free tier

## What the agent can do

| Capability | How |
|---|---|
| "Find ramen around here" | Backend tool `search_pois` against Overpass with the right OSM filter (`amenity=restaurant` + `cuisine=ramen`), then frontend action `addPois` paints translucent markers |
| "Center on Brooklyn" | `geocode` (Nominatim) then frontend action `flyTo` |
| "Bookmark the third one as 'wifi spot'" | Backend tool `save_bookmark` persists to `data/bookmarks.jsonl` with the user's tags |
| "Show only my running spots and bakeries" | Frontend action `setFilter(["running","bakery"], "OR")` |
| "Plan a Saturday hitting these three" | Frontend action `drawRoute` |
| "Tell me about this neighborhood" | Backend `wikipedia_summary` |

## Architecture

```
┌─────────────────────────────────────────┐
│ Next.js + CopilotKit + MapLibre GL      │
│ - Map markers (search vs bookmarked)    │
│ - Filter chips, bookmark drawer         │
│ - Zustand store (single source of truth)│
│ - useCopilotReadable: viewport, bookmarks, active filters │
│ - useCopilotAction: addPois, flyTo,     │
│   setFilter, drawRoute, openCard        │
└────────────────┬────────────────────────┘
                 │
┌────────────────▼────────────────────────┐
│ FastAPI + CopilotKit Python SDK         │
│ /copilotkit  → LangGraph agent          │
│ /bookmarks   → CRUD on data/*.jsonl     │
│ /tags        → list known tags          │
└────────────────┬────────────────────────┘
                 │
┌────────────────▼────────────────────────┐
│ LangGraph (single ReAct-style agent)    │
│ Backend tools:                          │
│   search_pois (Overpass)                │
│   geocode (Nominatim)                   │
│   wikipedia_summary                     │
│   save_bookmark / list_bookmarks /      │
│   list_known_tags / remove_bookmark     │
│ Frontend actions surfaced as tools:     │
│   addPois, flyTo, setFilter,            │
│   drawRoute, clearSearchResults         │
└─────────────────────────────────────────┘
```

## Run

```bash
# Backend
cd backend
python -m venv .venv && .venv\Scripts\activate    # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                            # paste GOOGLE_API_KEY
uvicorn main:app --reload --port 8000

# Frontend (new terminal) — uses bun
cd ../frontend
bun install
copy .env.local.example .env.local
bun run dev    # http://localhost:3000
```

Bookmarks persist to `backend/data/bookmarks.jsonl` — grep-friendly, version-controllable, and survives restarts. No database required.

## Try

- *"Find specialty coffee around here"*
- *"Bookmark the third one with tags coffee, wifi, quiet"*
- *"Show me parks within walking distance"*
- *"Show only my coffee + wifi bookmarks"*
- *"Center on the Mission District"*
- *"Plan a route through my three closest bookmarks"*
