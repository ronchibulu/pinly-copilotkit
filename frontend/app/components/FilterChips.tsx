"use client";
import { useStore } from "../lib/store";
import { useMemo } from "react";

export default function FilterChips() {
  const { bookmarks, activeFilters, filterMode, toggleFilter, setFilter, setFilterMode } = useStore();

  const allTags = useMemo(() => {
    const s = new Set<string>();
    bookmarks.forEach((b) => b.tags.forEach((t) => s.add(t)));
    return Array.from(s).sort();
  }, [bookmarks]);

  if (allTags.length === 0) {
    return <div className="text-xs text-slate-400">No tags yet — bookmark a place and tag it.</div>;
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <div className="flex items-center gap-1 text-xs text-slate-500">
        <span>mode:</span>
        <button
          className={`px-2 py-0.5 rounded ${filterMode === "AND" ? "bg-slate-800 text-white" : "bg-slate-200"}`}
          onClick={() => setFilterMode("AND")}
        >AND</button>
        <button
          className={`px-2 py-0.5 rounded ${filterMode === "OR" ? "bg-slate-800 text-white" : "bg-slate-200"}`}
          onClick={() => setFilterMode("OR")}
        >OR</button>
      </div>
      {allTags.map((t) => {
        const active = activeFilters.includes(t);
        return (
          <button
            key={t}
            onClick={() => toggleFilter(t)}
            className={`px-2 py-0.5 rounded-full text-xs border ${
              active
                ? "bg-amber-500 text-white border-amber-500"
                : "bg-white text-slate-700 border-slate-300 hover:border-amber-400"
            }`}
          >
            #{t}
          </button>
        );
      })}
      {activeFilters.length > 0 && (
        <button
          onClick={() => setFilter([])}
          className="text-xs text-slate-500 underline ml-1"
        >clear</button>
      )}
    </div>
  );
}
