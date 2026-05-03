"use client";
import { useState } from "react";
import { useStore, type Poi } from "../lib/store";

export default function PoiCard() {
  const { selectedPoi, setSelectedPoi, bookmarks, bookmark, removeBookmark } = useStore();
  const [tagInput, setTagInput] = useState("");

  if (!selectedPoi) return null;
  const existing = bookmarks.find((b) => b.id === selectedPoi.id);

  function addTag() {
    if (!selectedPoi) return;
    const tag = tagInput.trim();
    if (!tag) return;
    const next = existing ? Array.from(new Set([...existing.tags, tag])) : [tag];
    bookmark(selectedPoi, next);
    setTagInput("");
  }

  return (
    <div className="absolute bottom-3 left-3 z-10 bg-white rounded shadow-lg border border-slate-200 w-80 p-3 text-sm">
      <div className="flex justify-between items-start gap-2">
        <div>
          <div className="font-semibold">{selectedPoi.name}</div>
          {selectedPoi.address && <div className="text-xs text-slate-500">{selectedPoi.address}</div>}
          {selectedPoi.category && (
            <div className="text-xs text-slate-400 mt-0.5">{selectedPoi.category}</div>
          )}
        </div>
        <button onClick={() => setSelectedPoi(null)} className="text-slate-400">×</button>
      </div>

      {selectedPoi.osm_tags && Object.keys(selectedPoi.osm_tags).length > 0 && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-slate-500">OSM tags</summary>
          <ul className="mt-1 space-y-0.5">
            {Object.entries(selectedPoi.osm_tags).map(([k, v]) => (
              <li key={k}><span className="text-slate-400">{k}=</span>{v}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="mt-3 border-t pt-2">
        {existing ? (
          <>
            <div className="flex flex-wrap gap-1 mb-2">
              {existing.tags.map((t) => (
                <span key={t} className="text-[10px] bg-amber-50 text-amber-800 border border-amber-200 px-1.5 rounded">
                  #{t}
                </span>
              ))}
              {existing.tags.length === 0 && <span className="text-xs text-slate-400">no tags yet</span>}
            </div>
            <div className="flex gap-1">
              <input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addTag()}
                placeholder="add tag…"
                className="border rounded px-2 py-1 text-xs flex-1"
              />
              <button onClick={addTag} className="text-xs bg-amber-500 text-white px-2 rounded">add</button>
            </div>
            <button
              onClick={() => removeBookmark(existing.id)}
              className="mt-2 text-xs text-rose-600 underline"
            >
              remove bookmark
            </button>
          </>
        ) : (
          <BookmarkButton poi={selectedPoi} />
        )}
      </div>
    </div>
  );
}

function BookmarkButton({ poi }: { poi: Poi }) {
  const { bookmark } = useStore();
  const [tagInput, setTagInput] = useState("");
  return (
    <div className="flex gap-1">
      <input
        value={tagInput}
        onChange={(e) => setTagInput(e.target.value)}
        placeholder="tags (comma-separated)"
        className="border rounded px-2 py-1 text-xs flex-1"
      />
      <button
        onClick={() => {
          const tags = tagInput.split(",").map((t) => t.trim()).filter(Boolean);
          bookmark(poi, tags);
          setTagInput("");
        }}
        className="text-xs bg-amber-500 text-white px-2 rounded"
      >★ Save</button>
    </div>
  );
}
