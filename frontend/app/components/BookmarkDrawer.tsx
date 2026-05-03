"use client";
import { useState, useMemo } from "react";
import { useStore, filterBookmarks } from "../lib/store";

export default function BookmarkDrawer() {
  const [open, setOpen] = useState(false);
  const { bookmarks, activeFilters, filterMode, setFlyTo, removeBookmark } = useStore();

  const visible = useMemo(
    () => filterBookmarks(bookmarks, activeFilters, filterMode),
    [bookmarks, activeFilters, filterMode],
  );

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        className="absolute top-3 left-3 z-10 bg-white shadow rounded px-3 py-1.5 text-sm border border-slate-200 hover:bg-slate-50"
      >
        ★ Bookmarks ({visible.length}{visible.length !== bookmarks.length ? `/${bookmarks.length}` : ""})
      </button>
      {open && (
        <div className="absolute top-14 left-3 z-10 bg-white shadow-lg rounded w-80 max-h-[70vh] overflow-y-auto border border-slate-200">
          <div className="p-2 border-b text-sm font-medium flex items-center justify-between">
            <span>Bookmarks</span>
            <button onClick={() => setOpen(false)} className="text-slate-400">×</button>
          </div>
          {visible.length === 0 ? (
            <div className="p-4 text-sm text-slate-500">
              {bookmarks.length === 0
                ? "No bookmarks yet. Search for places and ask the agent to bookmark one."
                : "No bookmarks match the active filter."}
            </div>
          ) : (
            <ul className="divide-y">
              {visible.map((b) => (
                <li key={b.id} className="p-2 text-sm hover:bg-slate-50 group">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      onClick={() => setFlyTo({ lat: b.lat, lon: b.lon, zoom: 16 })}
                      className="text-left flex-1"
                    >
                      <div className="font-medium">★ {b.name}</div>
                      {b.address && <div className="text-xs text-slate-500">{b.address}</div>}
                      {b.category && <div className="text-xs text-slate-400">{b.category}</div>}
                    </button>
                    <button
                      onClick={() => removeBookmark(b.id)}
                      className="opacity-0 group-hover:opacity-100 text-xs text-rose-600"
                      title="remove"
                    >×</button>
                  </div>
                  {b.tags.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {b.tags.map((t) => (
                        <span key={t} className="text-[10px] bg-amber-50 text-amber-800 border border-amber-200 px-1.5 rounded">
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
