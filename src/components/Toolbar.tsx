import {
  MousePointer2,
  Square,
  Circle,
  Diamond,
  ArrowRight,
  Minus,
  Pencil,
  Type,
  Eraser,
  Hand,
} from "lucide-react";
import type { AppState, Tool } from "../draw/types";

const TOOLS: { tool: Tool; icon: React.ComponentType<{ className?: string }>; label: string; shortcut: string }[] = [
  { tool: "selection", icon: MousePointer2, label: "Selection", shortcut: "V" },
  { tool: "rectangle", icon: Square, label: "Rectangle", shortcut: "R" },
  { tool: "diamond", icon: Diamond, label: "Diamond", shortcut: "D" },
  { tool: "ellipse", icon: Circle, label: "Ellipse", shortcut: "O" },
  { tool: "arrow", icon: ArrowRight, label: "Arrow", shortcut: "A" },
  { tool: "line", icon: Minus, label: "Line", shortcut: "L" },
  { tool: "freedraw", icon: Pencil, label: "Draw", shortcut: "P" },
  { tool: "text", icon: Type, label: "Text", shortcut: "T" },
  { tool: "eraser", icon: Eraser, label: "Eraser", shortcut: "E" },
  { tool: "pan", icon: Hand, label: "Pan", shortcut: "H" },
];

export function Toolbar({
  appState,
  setAppState,
}: {
  appState: AppState;
  setAppState: React.Dispatch<React.SetStateAction<AppState>>;
}) {
  return (
    <div className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-1 rounded-2xl border border-gray-200 bg-white/95 p-1 shadow-lg backdrop-blur">
      {TOOLS.map(({ tool, icon: Icon, label, shortcut }) => {
        const active = appState.tool === tool;
        return (
          <button
            key={tool}
            className={`group relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
              active
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-gray-700 hover:bg-gray-100"
            }`}
            onClick={() => setAppState((s) => ({ ...s, tool }))}
            aria-label={label}
            title={`${label} — ${shortcut}`}
          >
            <Icon className="h-5 w-5" />
            <span className="pointer-events-none absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-gray-900 px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">
              {label} {shortcut}
            </span>
          </button>
        );
      })}
    </div>
  );
}
