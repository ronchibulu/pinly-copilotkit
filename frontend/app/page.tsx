"use client";
import { CopilotKit } from "@copilotkit/react-core";
import { CopilotChat } from "@copilotkit/react-ui";

import MapView from "./components/MapView";
import FilterChips from "./components/FilterChips";
import BookmarkDrawer from "./components/BookmarkDrawer";
import PoiCard from "./components/PoiCard";
import CopilotBridge from "./components/CopilotBridge";

export default function Home() {
  return (
    <CopilotKit runtimeUrl="/api/copilotkit" agent="pinly">
      <CopilotBridge />
      <main className="grid h-screen grid-rows-[auto_1fr] grid-cols-[1fr_420px]">
        <header className="col-span-2 flex items-center gap-4 px-4 py-2 border-b bg-white">
          <span className="font-semibold text-lg">📍 Pinly</span>
          <span className="text-xs text-slate-400">map-aware AI</span>
          <div className="flex-1" />
          <FilterChips />
        </header>

        <div className="relative">
          <MapView />
          <BookmarkDrawer />
          <PoiCard />
        </div>

        <aside className="border-l bg-white">
          <CopilotChat
            className="h-full"
            labels={{
              title: "Pinly",
              initial:
                "Try: 'find specialty coffee around here', 'show me parks within walking distance', 'bookmark the third one as quiet, wifi'.",
            }}
          />
        </aside>
      </main>
    </CopilotKit>
  );
}
