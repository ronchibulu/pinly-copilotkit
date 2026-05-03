"use client";
import { useEffect } from "react";
import { useCopilotAction, useCopilotReadable } from "@copilotkit/react-core";
import { useStore } from "../lib/store";

/** Bridges the agent to the map: registers ambient readables and frontend actions. */
export default function CopilotBridge() {
  const {
    viewport, bookmarks, activeFilters, filterMode,
    setSearchResults, clearSearchResults, setFlyTo, setFilter, setRoute,
    refreshBookmarks,
  } = useStore();

  // Refresh bookmarks on mount and every 4s (cheap, single-user, local network)
  useEffect(() => {
    refreshBookmarks();
    const t = setInterval(refreshBookmarks, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ----- ambient readables -----

  useCopilotReadable({
    description:
      "Current map viewport: center [lon, lat], zoom, and visible bounds {south, west, north, east}. " +
      "When the user says 'around here' or omits a location, use these bounds for search_pois.",
    value: viewport,
  });

  useCopilotReadable({
    description: "All of the user's bookmarked places with custom tags. Use to answer 'have I bookmarked X?' or 'list my running spots'.",
    value: bookmarks,
  });

  useCopilotReadable({
    description: "Currently active tag filter (and AND/OR mode). Visible bookmarks on the map are filtered by this.",
    value: { tags: activeFilters, mode: filterMode },
  });

  // ----- frontend actions (each call mutates the map) -----

  useCopilotAction({
    name: "addPois",
    description:
      "Render search-result markers on the map. Call this immediately after `search_pois` returns. " +
      "Pass each POI as {id, name, lat, lon, category, address, osm_tags}.",
    parameters: [
      {
        name: "pois",
        type: "object[]",
        required: true,
        description: "Array of POIs to render.",
        attributes: [
          { name: "id", type: "string", required: true },
          { name: "name", type: "string", required: true },
          { name: "lat", type: "number", required: true },
          { name: "lon", type: "number", required: true },
          { name: "category", type: "string", required: false },
          { name: "address", type: "string", required: false },
        ],
      },
    ],
    handler: ({ pois }: { pois: any[] }) => {
      setSearchResults(pois ?? []);
      return `Rendered ${pois?.length ?? 0} markers.`;
    },
  });

  useCopilotAction({
    name: "clearSearchResults",
    description: "Remove all search-result markers from the map. Bookmarks remain.",
    parameters: [],
    handler: () => {
      clearSearchResults();
      return "Cleared.";
    },
  });

  useCopilotAction({
    name: "flyTo",
    description: "Pan and zoom the map to a coordinate.",
    parameters: [
      { name: "lat", type: "number", required: true },
      { name: "lon", type: "number", required: true },
      { name: "zoom", type: "number", required: false, description: "Target zoom (default 14)." },
    ],
    handler: ({ lat, lon, zoom }: { lat: number; lon: number; zoom?: number }) => {
      setFlyTo({ lat, lon, zoom });
      return "Map centered.";
    },
  });

  useCopilotAction({
    name: "setFilter",
    description:
      "Set the active tag filter. Visible bookmarks are filtered by these tags. " +
      "Mode 'AND' requires every tag to match; 'OR' requires any. Pass empty array to clear.",
    parameters: [
      { name: "tags", type: "string[]", required: true },
      { name: "mode", type: "string", required: false, description: "'AND' or 'OR' (default 'AND')." },
    ],
    handler: ({ tags, mode }: { tags: string[]; mode?: string }) => {
      const m = (mode === "OR" ? "OR" : "AND") as "AND" | "OR";
      setFilter(tags ?? [], m);
      return tags?.length ? `Filtering by ${tags.join(", ")} (${m}).` : "Filter cleared.";
    },
  });

  useCopilotAction({
    name: "drawRoute",
    description: "Draw a polyline route through ordered stops. Each stop is {lat, lon}.",
    parameters: [
      {
        name: "stops",
        type: "object[]",
        required: true,
        attributes: [
          { name: "lat", type: "number", required: true },
          { name: "lon", type: "number", required: true },
        ],
      },
    ],
    handler: ({ stops }: { stops: { lat: number; lon: number }[] }) => {
      setRoute((stops ?? []).map((s) => [s.lat, s.lon]));
      return `Drew route with ${stops?.length ?? 0} stops.`;
    },
  });

  return null;
}
