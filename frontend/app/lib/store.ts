"use client";
import { create } from "zustand";

export type Poi = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  category?: string;
  address?: string;
  osm_tags?: Record<string, string>;
};

export type Bookmark = Poi & {
  tags: string[];
  notes?: string | null;
  created_at?: number;
  last_visited?: number | null;
  visit_count?: number;
};

export type FilterMode = "AND" | "OR";

export type Viewport = {
  center: [number, number];     // [lon, lat]
  zoom: number;
  bounds?: { south: number; west: number; north: number; east: number } | null;
};

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_BASE || "http://localhost:8000";

type Store = {
  searchResults: Poi[];
  bookmarks: Bookmark[];
  activeFilters: string[];
  filterMode: FilterMode;
  viewport: Viewport;
  flyTo: { lat: number; lon: number; zoom?: number } | null;
  routeStops: [number, number][] | null;       // [[lat, lon], ...]
  selectedPoi: Poi | null;

  setSearchResults: (p: Poi[]) => void;
  clearSearchResults: () => void;
  refreshBookmarks: () => Promise<void>;
  bookmark: (p: Poi, tags: string[], notes?: string) => Promise<void>;
  removeBookmark: (id: string) => Promise<void>;
  updateBookmarkTags: (id: string, tags: string[]) => Promise<void>;
  setFilter: (tags: string[], mode?: FilterMode) => void;
  toggleFilter: (tag: string) => void;
  setFilterMode: (mode: FilterMode) => void;
  setViewport: (v: Viewport) => void;
  setFlyTo: (target: { lat: number; lon: number; zoom?: number } | null) => void;
  setRoute: (stops: [number, number][] | null) => void;
  setSelectedPoi: (p: Poi | null) => void;
};

export const useStore = create<Store>((set, get) => ({
  searchResults: [],
  bookmarks: [],
  activeFilters: [],
  filterMode: "AND",
  viewport: {
    center: [
      Number(process.env.NEXT_PUBLIC_DEFAULT_LON ?? -122.4194),
      Number(process.env.NEXT_PUBLIC_DEFAULT_LAT ?? 37.7749),
    ],
    zoom: Number(process.env.NEXT_PUBLIC_DEFAULT_ZOOM ?? 12),
    bounds: null,
  },
  flyTo: null,
  routeStops: null,
  selectedPoi: null,

  setSearchResults: (p) => set({ searchResults: p }),
  clearSearchResults: () => set({ searchResults: [] }),

  refreshBookmarks: async () => {
    try {
      const r = await fetch(`${BACKEND}/bookmarks`);
      if (!r.ok) return;
      const j = await r.json();
      set({ bookmarks: j.items ?? [] });
    } catch (e) {
      console.warn("refreshBookmarks failed", e);
    }
  },

  bookmark: async (p, tags, notes) => {
    const body = { ...p, tags, notes: notes ?? null };
    const r = await fetch(`${BACKEND}/bookmarks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (r.ok) await get().refreshBookmarks();
  },

  removeBookmark: async (id) => {
    await fetch(`${BACKEND}/bookmarks/${encodeURIComponent(id)}`, { method: "DELETE" });
    await get().refreshBookmarks();
  },

  updateBookmarkTags: async (id, tags) => {
    await fetch(`${BACKEND}/bookmarks/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tags }),
    });
    await get().refreshBookmarks();
  },

  setFilter: (tags, mode) =>
    set({ activeFilters: tags, filterMode: mode ?? get().filterMode }),
  toggleFilter: (tag) =>
    set((s) => ({
      activeFilters: s.activeFilters.includes(tag)
        ? s.activeFilters.filter((t) => t !== tag)
        : [...s.activeFilters, tag],
    })),
  setFilterMode: (mode) => set({ filterMode: mode }),
  setViewport: (v) => set({ viewport: v }),
  setFlyTo: (target) => set({ flyTo: target }),
  setRoute: (stops) => set({ routeStops: stops }),
  setSelectedPoi: (p) => set({ selectedPoi: p }),
}));

export function filterBookmarks(
  bookmarks: Bookmark[],
  active: string[],
  mode: FilterMode,
): Bookmark[] {
  if (active.length === 0) return bookmarks;
  return bookmarks.filter((b) =>
    mode === "AND"
      ? active.every((t) => b.tags.includes(t))
      : active.some((t) => b.tags.includes(t)),
  );
}
