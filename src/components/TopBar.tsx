import { useRef } from "react";
import { Undo2, Redo2, Trash2, Menu, Save, Image as ImageIcon } from "lucide-react";
import type { AppState, DrawElement } from "../draw/types";
import { drawElement } from "../draw/renderer";

export function TopBar({
  appState,
  setAppState,
  elements,
  setElements,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onDelete,
}: {
  appState: AppState;
  setAppState: React.Dispatch<React.SetStateAction<AppState>>;
  elements: DrawElement[];
  setElements: React.Dispatch<React.SetStateAction<DrawElement[]>>;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onDelete: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const hasSelection = Object.keys(appState.selectedElementIds).length > 0;

  function exportPng() {
    const visible = elements.filter((e) => !e.isDeleted);
    if (visible.length === 0) return;
    // compute bounds
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const el of visible) {
      const x1 = Math.min(el.x, el.x + el.width);
      const y1 = Math.min(el.y, el.y + el.height);
      minX = Math.min(minX, x1);
      minY = Math.min(minY, y1);
      maxX = Math.max(maxX, x1 + Math.abs(el.width));
      maxY = Math.max(maxY, y1 + Math.abs(el.height));
    }
    const pad = 20;
    const w = maxX - minX + pad * 2;
    const h = maxY - minY + pad * 2;
    const off = document.createElement("canvas");
    const dpr = 2;
    off.width = w * dpr;
    off.height = h * dpr;
    const ctx = off.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (appState.backgroundColor && appState.backgroundColor !== "transparent") {
      ctx.fillStyle = appState.backgroundColor;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.translate(-minX + pad, -minY + pad);
    for (const el of visible) drawElement(ctx, el);
    off.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "drawing.png";
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  function exportSvg() {
    const visible = elements.filter((e) => !e.isDeleted);
    if (visible.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const el of visible) {
      const x1 = Math.min(el.x, el.x + el.width);
      const y1 = Math.min(el.y, el.y + el.height);
      minX = Math.min(minX, x1);
      minY = Math.min(minY, y1);
      maxX = Math.max(maxX, x1 + Math.abs(el.width));
      maxY = Math.max(maxY, y1 + Math.abs(el.height));
    }
    const pad = 20;
    const w = maxX - minX + pad * 2;
    const h = maxY - minY + pad * 2;
    // render to canvas then serialize
    const off = document.createElement("canvas");
    const dpr = 2;
    off.width = w * dpr;
    off.height = h * dpr;
    const ctx = off.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (appState.backgroundColor && appState.backgroundColor !== "transparent") {
      ctx.fillStyle = appState.backgroundColor;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.translate(-minX + pad, -minY + pad);
    for (const el of visible) drawElement(ctx, el);
    const dataUrl = off.toDataURL("image/png");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><image href="${dataUrl}" width="${w}" height="${h}"/></svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "drawing.svg";
    a.click();
    URL.revokeObjectURL(url);
  }

  function saveJson() {
    const data = JSON.stringify({ elements, appState }, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "drawing.excalidraw.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function loadJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result as string);
        if (parsed.elements) {
          setElements(parsed.elements);
          if (parsed.appState) setAppState((s) => ({ ...s, ...parsed.appState }));
        }
      } catch {
        // ignore
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  return (
    <div className="absolute left-3 top-3 z-30 flex items-center gap-1 rounded-2xl border border-gray-200 bg-white/95 p-1 shadow-lg backdrop-blur">
      <button
        className="rounded-lg p-2 text-gray-700 hover:bg-gray-100"
        title="Menu"
        onClick={() => fileRef.current?.click()}
      >
        <Menu className="h-5 w-5" />
      </button>
      <div className="h-6 w-px bg-gray-200" />
      <button
        className="rounded-lg p-2 text-gray-700 hover:bg-gray-100 disabled:opacity-40"
        onClick={onUndo}
        disabled={!canUndo}
        title="Undo (Ctrl+Z)"
      >
        <Undo2 className="h-5 w-5" />
      </button>
      <button
        className="rounded-lg p-2 text-gray-700 hover:bg-gray-100 disabled:opacity-40"
        onClick={onRedo}
        disabled={!canRedo}
        title="Redo (Ctrl+Y)"
      >
        <Redo2 className="h-5 w-5" />
      </button>
      <div className="h-6 w-px bg-gray-200" />
      <button
        className="rounded-lg p-2 text-gray-700 hover:bg-gray-100 disabled:opacity-40"
        onClick={onDelete}
        disabled={!hasSelection}
        title="Delete (Del)"
      >
        <Trash2 className="h-5 w-5" />
      </button>
      <div className="h-6 w-px bg-gray-200" />
      <button
        className="rounded-lg p-2 text-gray-700 hover:bg-gray-100"
        onClick={exportPng}
        title="Export PNG"
      >
        <ImageIcon className="h-5 w-5" />
      </button>
      <button
        className="rounded-lg p-2 text-gray-700 hover:bg-gray-100"
        onClick={exportSvg}
        title="Export SVG"
      >
        <FileIcon className="h-5 w-5" />
      </button>
      <button
        className="rounded-lg p-2 text-gray-700 hover:bg-gray-100"
        onClick={saveJson}
        title="Save .excalidraw"
      >
        <Save className="h-5 w-5" />
      </button>
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={loadJson}
      />
    </div>
  );
}

function FileIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}
