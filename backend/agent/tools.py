"""Backend tools — all free APIs, all rate-considerate."""
from typing import List, Optional
from langchain_core.tools import tool
import httpx

from . import memory

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
NOMINATIM_URL = "https://nominatim.openstreetmap.org"
WIKIPEDIA_URL = "https://en.wikipedia.org/api/rest_v1"

USER_AGENT = "Pinly/1.0 (https://github.com/local)"
INTERESTING_TAGS = (
    "name", "amenity", "shop", "leisure", "tourism", "natural",
    "cuisine", "outdoor_seating", "internet_access", "wheelchair",
    "opening_hours", "phone", "website", "operator", "brand",
    "addr:housenumber", "addr:street", "addr:city",
)


# ---------- helpers ----------

def _build_overpass(filters: List[str], bbox: List[float], name_contains: Optional[str]) -> str:
    south, west, north, east = bbox
    parts: List[str] = []
    for raw in filters:
        f = (raw or "").strip()
        if not f:
            continue
        if "=" in f:
            k, v = f.split("=", 1)
            tag = f'["{k}"="{v}"]'
        else:
            tag = f'["{f}"]'
        if name_contains:
            safe = name_contains.replace('"', '')
            tag += f'["name"~"{safe}",i]'
        parts.append(f"nwr{tag}({south},{west},{north},{east});")
    body = "\n".join(parts) or f"node({south},{west},{north},{east});"
    return f"[out:json][timeout:25];({body});out center 60;"


def _category(tags: dict) -> str:
    for k in ("amenity", "shop", "leisure", "tourism", "natural", "office", "craft"):
        if k in tags:
            return f"{k}={tags[k]}"
    return "place"


def _address(tags: dict) -> str:
    line_parts = [tags.get("addr:housenumber"), tags.get("addr:street")]
    line = " ".join(p for p in line_parts if p)
    if tags.get("addr:city"):
        line = f"{line}, {tags['addr:city']}".strip(", ")
    return line


# ---------- tools ----------

@tool
async def search_pois(
    osm_filters: List[str],
    south: float,
    west: float,
    north: float,
    east: float,
    name_contains: Optional[str] = None,
) -> List[dict]:
    """Search OpenStreetMap for points of interest matching tag filters within a bounding box.

    `osm_filters` is a list of "key=value" strings (e.g. ["amenity=cafe"], ["leisure=park"],
    ["amenity=restaurant","cuisine=vegan"]). Pick filters from the OSM ontology — the user's
    natural-language ask should be translated by you (the LLM) into the right OSM tags.

    Common starting points (NOT exhaustive — pick what fits the user's request):
      amenity = cafe | coffee_shop | restaurant | fast_food | bar | pub | ice_cream | bakery |
                library | school | university | hospital | pharmacy | clinic | dentist |
                bank | atm | post_office | fuel | parking | bicycle_parking | toilets |
                cinema | theatre | nightclub | community_centre | place_of_worship
      shop    = supermarket | convenience | bakery | butcher | books | electronics | clothes |
                hardware | bicycle | jewelry | toys | coffee | wine | greengrocer
      leisure = park | playground | fitness_centre | sports_centre | swimming_pool | garden |
                dog_park | nature_reserve | golf_course | climbing
      tourism = hotel | guest_house | hostel | museum | gallery | attraction | viewpoint |
                information | artwork | zoo | theme_park
      natural = beach | peak | water | wood
      office  = coworking | company | government

    `south,west,north,east` is the WGS84 bounding box — usually the current map viewport.
    `name_contains` is an optional case-insensitive substring filter on `name`.
    Returns up to 60 places with id, name, lat, lon, category, address, osm_tags.
    """
    body = _build_overpass(osm_filters, [south, west, north, east], name_contains)
    async with httpx.AsyncClient(timeout=30.0, headers={"User-Agent": USER_AGENT}) as c:
        r = await c.post(OVERPASS_URL, data={"data": body})
        r.raise_for_status()
        data = r.json()
    out: List[dict] = []
    for el in data.get("elements", [])[:60]:
        center = el.get("center") or {"lat": el.get("lat"), "lon": el.get("lon")}
        if center.get("lat") is None or center.get("lon") is None:
            continue
        tags = el.get("tags", {}) or {}
        out.append({
            "id": f"{el['type']}/{el['id']}",
            "name": tags.get("name") or "(unnamed)",
            "lat": float(center["lat"]),
            "lon": float(center["lon"]),
            "category": _category(tags),
            "address": _address(tags),
            "osm_tags": {k: v for k, v in tags.items() if k in INTERESTING_TAGS},
        })
    return out


@tool
async def geocode(query: str, limit: int = 5) -> List[dict]:
    """Resolve a place name or address to coordinates via Nominatim.

    Returns a list of {display_name, lat, lon, boundingbox:[s,n,w,e], type}. Use the first
    result's boundingbox or center to call `flyTo` (frontend) or to set a search bbox.
    """
    async with httpx.AsyncClient(timeout=15.0, headers={"User-Agent": USER_AGENT}) as c:
        r = await c.get(f"{NOMINATIM_URL}/search", params={
            "q": query, "format": "json", "limit": limit, "addressdetails": 1,
        })
        r.raise_for_status()
    out: List[dict] = []
    for it in r.json():
        try:
            out.append({
                "display_name": it.get("display_name"),
                "lat": float(it.get("lat", 0)),
                "lon": float(it.get("lon", 0)),
                "boundingbox": [float(x) for x in it.get("boundingbox", [])],
                "type": it.get("type"),
            })
        except (TypeError, ValueError):
            continue
    return out


@tool
async def wikipedia_summary(title: str) -> str:
    """Get a short Wikipedia summary for a landmark, neighborhood, or area name."""
    async with httpx.AsyncClient(timeout=10.0, headers={"User-Agent": USER_AGENT}) as c:
        r = await c.get(f"{WIKIPEDIA_URL}/page/summary/{title}")
        if r.status_code != 200:
            return f"No Wikipedia article for {title!r}."
        d = r.json()
    return d.get("extract") or "No summary available."


@tool
def list_bookmarks() -> List[dict]:
    """Return all of the user's bookmarked places with their custom tags. No args."""
    return memory.load_bookmarks()


@tool
def list_known_tags() -> List[str]:
    """Return all tag strings the user has previously used. Useful for autocomplete suggestions."""
    return memory.list_tags()


@tool
def save_bookmark(
    place_id: str,
    name: str,
    lat: float,
    lon: float,
    tags: List[str],
    notes: Optional[str] = None,
    address: Optional[str] = None,
    category: Optional[str] = None,
) -> dict:
    """Persist a place to the user's bookmark store with custom tags.

    Use the place_id, name, lat, lon you got from a previous `search_pois` call, plus a small
    list of useful tags (free-form strings the user picks; suggest 2-3 if they don't specify).
    """
    return memory.save_bookmark({
        "id": place_id, "name": name, "lat": lat, "lon": lon,
        "tags": tags, "notes": notes, "address": address, "category": category,
    })


@tool
def remove_bookmark(place_id: str) -> dict:
    """Delete a bookmark by id. Returns {ok: bool}."""
    return {"ok": memory.delete_bookmark(place_id)}


BACKEND_TOOLS = [
    search_pois, geocode, wikipedia_summary,
    list_bookmarks, list_known_tags,
    save_bookmark, remove_bookmark,
]
BACKEND_TOOL_NAMES = {t.name for t in BACKEND_TOOLS}
