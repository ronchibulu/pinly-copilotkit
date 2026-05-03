# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Pinly: single-user, desktop-first map agent. Chat in natural language, agent paints OSM markers on a MapLibre map, user bookmarks with custom tags, filters by tag combos. Open-domain — anything in OpenStreetMap.

## Run

Two processes, both required.

```powershell
# Backend (port 8000) — uv, needs GOOGLE_API_KEY in backend/.env
cd backend
uv sync
copy .env.example .env   # edit, paste GOOGLE_API_KEY
uv run uvicorn main:app --reload --port 8000

# Frontend (port 3000) — separate terminal, uses bun
cd frontend
bun install
copy .env.local.example .env.local
bun run dev
```

Backend uses **uv** with `pyproject.toml`. Source of truth: `pyproject.toml` + `uv.lock`. Do not call `pip`/`python` directly — use `uv add <pkg>` / `uv remove <pkg>` / `uv run ...`. `uv sync` rebuilds `.venv` from the lockfile. `requirements.txt` retained for reference only; do not edit by hand.

Frontend hits `LANGGRAPH_BACKEND_URL` (default `http://localhost:8000/copilotkit`) and `NEXT_PUBLIC_BACKEND_BASE` (default `http://localhost:8000`) for bookmark CRUD. Both must point at the running backend.

Frontend uses **bun** as package manager and script runner. Source of truth: `package.json` + `bun.lock`. Use `bun add <pkg>` / `bun remove <pkg>` / `bun run <script>` / `bunx <bin>`. Do not call `npm`/`npx`/`yarn`/`pnpm`. `bun install` rebuilds `node_modules` from the lockfile.

No test suite, no linter config, no build step beyond `bun run build` (`next build`). Backend has no test runner.

## Frontend UI: shadcn/ui

All UI components must use **shadcn/ui** primitives. Tailwind is already configured. When adding/changing UI:

- Install components via the shadcn CLI: `bunx shadcn@latest add <component>` (button, dialog, drawer, dropdown-menu, input, badge, etc.). Components land in `frontend/components/ui/` and are owned by this repo — edit them freely.
- First time only: `bunx shadcn@latest init` to scaffold `components.json`, `lib/utils.ts` (cn helper), and CSS vars in `globals.css`.
- Compose product UI (`MapView`, `FilterChips`, `BookmarkDrawer`, `PoiCard`) from shadcn primitives, not raw `<div>`/`<button>`. The `BookmarkDrawer` should use shadcn `Drawer` or `Sheet`; `FilterChips` should use shadcn `Badge` + `Toggle`; `PoiCard` should use shadcn `Card`.
- Do not introduce a second component library (MUI, Chakra, Radix-direct). Radix is fine **only** as it ships under shadcn.
- See the `vercel:shadcn` skill for installation/composition guidance when in doubt.

## Architecture

Three layers. Single LangGraph ReAct agent fuses backend tools with browser-side actions.

```
Browser (Next.js)                Server (FastAPI)              External
─────────────────                ─────────────────              ────────
CopilotKit React UI    ──HTTP──> /api/copilotkit (Next route)
                                 forwards to ──HTTP──>          backend
                                                                /copilotkit ──> LangGraph
                                                                                  │
Zustand store ◄── frontend actions (addPois, flyTo,             backend tools ────┤
MapLibre GL    ── setFilter, drawRoute, clearSearchResults)     (search_pois,     │
                  dispatched by CopilotKit runtime              geocode, wiki,    │
                                                                bookmark CRUD)    │
                                                                                  ▼
                                                                Overpass / Nominatim /
                                                                Wikipedia / Gemini
```

### Why one agent, two tool kinds

`backend/agent/graph.py` binds `BACKEND_TOOLS` **plus** `state.copilotkit.actions` (frontend actions injected at runtime by CopilotKit) to the LLM. The router (`route_after_chat`) only dispatches to `backend_tool_node` if the tool name is in `BACKEND_TOOL_NAMES`; frontend tool calls are left on the AI message, and CopilotKit's runtime ships them to the browser, runs the React handler, and posts a `ToolMessage` back. This is the core trick — the agent doesn't know or care which side runs which tool.

### Frontend single source of truth

`frontend/app/lib/store.ts` (Zustand) holds: `searchResults`, `bookmarks`, `activeFilters`/`filterMode`, `viewport` (with bounds), `flyTo`, `routeStops`, `selectedPoi`. Everything reads from this. `MapView` paints from it; `CopilotBridge` registers the store as `useCopilotReadable` (viewport, bookmarks, filters → ambient context for the LLM) and registers store mutators as `useCopilotAction` handlers.

Bookmarks are fetched via REST from the backend on mount and polled every 4s. They are **not** in the LangGraph state — the agent reads them via `list_bookmarks` (server tool) and writes via `save_bookmark` (server tool that hits `memory.py`); the frontend re-polls and re-renders.

### Bookmark store

`backend/agent/memory.py` — append-only-ish JSONL at `backend/data/bookmarks.jsonl`. Full rewrite on every mutation. Single-user assumption — no locking. `PINLY_DATA_DIR` env overrides location.

### "Around here" pattern

When the user omits a location, the agent uses the live viewport `bounds` (south/west/north/east) injected as a readable. `MapView.onMoveEnd` updates `viewport.bounds` on every pan/zoom, so the agent always sees current bounds.

## Conventions

- **Backend tools take primitive args, not viewport objects.** `search_pois(osm_filters, south, west, north, east, name_contains?)` — flat floats, not a `bbox` dict. Gemini handles this better.
- **Frontend actions are fire-and-return-string.** Each `useCopilotAction` handler mutates the Zustand store and returns a short status string; that string is the ToolMessage the LLM sees next turn.
- **OSM filters are `key=value` strings.** The LLM picks them from the ontology hinted in the `search_pois` docstring (amenity/shop/leisure/tourism/natural/office). Multiple filters in one call → AND across tags.
- **Tag-suggestion heuristic lives in the system prompt** (`graph.py` `SYSTEM`): `internet_access=wlan` → "wifi", `outdoor_seating=yes` → "outdoor", `wheelchair=yes` → "accessible". Not enforced in code.
- **CORS is wide-open** (`allow_origins=["*"]`) — fine for local single-user, do not deploy as-is.

## When changing things

- Adding a new frontend action: register in `CopilotBridge.tsx` with `useCopilotAction` AND make sure the system prompt in `graph.py` mentions it, otherwise the LLM won't call it.
- Adding a new backend tool: append to `BACKEND_TOOLS` in `tools.py` (the `BACKEND_TOOL_NAMES` set is derived from the list, so the router updates automatically).
- Adding ambient context: `useCopilotReadable` in `CopilotBridge.tsx`. Description matters — it's what the LLM sees.
- Bookmark schema changes: update `BookmarkIn`/`BookmarkPatch` in `main.py`, the `save_bookmark` tool in `tools.py`, and the `Bookmark` type in `store.ts` together.
- New backend dep: `uv add <pkg>` (writes to `pyproject.toml` + `uv.lock`).
- New frontend dep: `bun add <pkg>` (writes to `package.json` + `bun.lock`).
- New UI element: reach for shadcn first (`bunx shadcn@latest add <component>`); only hand-roll if shadcn has no equivalent.
