"use client";
import { useEffect, useMemo, useRef } from "react";
import Map, { Marker, NavigationControl, Source, Layer } from "react-map-gl/maplibre";
import type { MapRef, ViewStateChangeEvent } from "react-map-gl/maplibre";
import { useStore, filterBookmarks } from "../lib/store";

const STYLE_URL =
  process.env.NEXT_PUBLIC_MAP_STYLE || "https://tiles.openfreemap.org/styles/positron";

export default function MapView() {
  const mapRef = useRef<MapRef | null>(null);
  const {
    searchResults, bookmarks, activeFilters, filterMode,
    viewport, setViewport, flyTo, setFlyTo,
    routeStops, setSelectedPoi,
  } = useStore();

  const visibleBookmarks = useMemo(
    () => filterBookmarks(bookmarks, activeFilters, filterMode),
    [bookmarks, activeFilters, filterMode],
  );

  // Apply flyTo, then clear it so it can re-trigger
  useEffect(() => {
    if (!flyTo || !mapRef.current) return;
    mapRef.current.flyTo({
      center: [flyTo.lon, flyTo.lat],
      zoom: flyTo.zoom ?? Math.max(viewport.zoom, 14),
      duration: 1200,
    });
    const t = setTimeout(() => setFlyTo(null), 1300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTo]);

  function onMoveEnd(e: ViewStateChangeEvent) {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const b = map.getBounds();
    setViewport({
      center: [e.viewState.longitude, e.viewState.latitude],
      zoom: e.viewState.zoom,
      bounds: { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() },
    });
  }

  const routeGeo = useMemo(() => {
    if (!routeStops || routeStops.length < 2) return null;
    return {
      type: "Feature" as const,
      geometry: {
        type: "LineString" as const,
        coordinates: routeStops.map(([lat, lon]) => [lon, lat]),
      },
      properties: {},
    };
  }, [routeStops]);

  return (
    <Map
      ref={(r) => { mapRef.current = r; }}
      mapStyle={STYLE_URL}
      initialViewState={{
        longitude: viewport.center[0],
        latitude: viewport.center[1],
        zoom: viewport.zoom,
      }}
      onMoveEnd={onMoveEnd}
      style={{ width: "100%", height: "100%" }}
    >
      <NavigationControl position="top-right" />

      {searchResults.map((p) => (
        <Marker
          key={`s-${p.id}`}
          longitude={p.lon}
          latitude={p.lat}
          anchor="center"
          onClick={(e) => { e.originalEvent.stopPropagation(); setSelectedPoi(p); }}
        >
          <div className="search-marker" title={p.name} />
        </Marker>
      ))}

      {visibleBookmarks.map((b) => (
        <Marker
          key={`b-${b.id}`}
          longitude={b.lon}
          latitude={b.lat}
          anchor="bottom"
          onClick={(e) => { e.originalEvent.stopPropagation(); setSelectedPoi(b); }}
        >
          <div className="bookmark-marker">
            <span className="star">★</span>
            <span>{b.name}</span>
          </div>
        </Marker>
      ))}

      {routeGeo && (
        <Source id="route" type="geojson" data={routeGeo}>
          <Layer
            id="route-line"
            type="line"
            paint={{ "line-color": "#3b82f6", "line-width": 4, "line-opacity": 0.85 }}
          />
        </Source>
      )}
    </Map>
  );
}
