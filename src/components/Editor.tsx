import { useCallback, useEffect, useRef, useState } from "react";
import {
  Minus,
  Plus,
  Hand as HandIcon,
} from "lucide-react";
import type {
  AppState,
  DrawElement,
  FreedrawElement,
  Point,
  ResizeHandle,
  ShapeElement,
  TextElement,
  Tool,
} from "../draw/types";
import { randomSeed } from "../draw/random";
import { drawElement, measureText } from "../draw/renderer";
import {
  getElementsBounds,
  getResizeHandles,
  hitTest,
  hitTestResizeHandle,
  normalizeDimensions,
  resizeElement,
} from "../draw/geometry";
import { Toolbar } from "./Toolbar";
import { PropertiesPanel } from "./PropertiesPanel";
import { TopBar } from "./TopBar";

const STORAGE_KEY = "excalidraw-clone-state-v1";

function uid(): string {
  return Math.random().toString(36).slice(2, 11);
}

function createElement(
  tool: Tool,
  x: number,
  y: number,
  state: AppState,
): DrawElement {
  const base = {
    id: uid(),
    x,
    y,
    width: 0,
    height: 0,
    angle: 0,
    strokeColor: state.strokeColor,
    fillColor: state.fillColor,
    fillStyle: state.fillStyle,
    strokeWidth: state.strokeWidth,
    strokeStyle: state.strokeStyle,
    roughness: state.roughness,
    opacity: state.opacity,
    seed: randomSeed(),
    isDeleted: false,
    boundText: null,
  };
  if (tool === "freedraw") {
    return { ...base, type: "freedraw", points: [{ x: 0, y: 0 }] } as FreedrawElement;
  }
  if (tool === "text") {
    const { width, height, baseline } = measureText("Text", state.fontSize, state.fontFamily);
    return {
      ...base,
      type: "text",
      text: "",
      fontSize: state.fontSize,
      fontFamily: state.fontFamily,
      textAlign: "left",
      baseline,
      width,
      height,
    } as TextElement;
  }
  return { ...base, type: tool as ShapeElement["type"] } as ShapeElement;
}

function loadInitial(): { elements: DrawElement[]; appState: Partial<AppState> } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { elements: parsed.elements ?? [], appState: parsed.appState ?? {} };
    }
  } catch {
    // ignore
  }
  return { elements: [], appState: {} };
}

const defaultAppState: AppState = {
  tool: "selection",
  strokeColor: "#1e1e1e",
  fillColor: "transparent",
  fillStyle: "hachure",
  strokeWidth: 2,
  strokeStyle: "solid",
  roughness: 1,
  opacity: 100,
  fontSize: 20,
  fontFamily: "hand",
  backgroundColor: "transparent",
  scrollX: 0,
  scrollY: 0,
  zoom: 1,
  selectedElementIds: {},
  editingTextId: null,
  showGrid: true,
  zenMode: false,
};

export function Editor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [elements, setElements] = useState<DrawElement[]>(() => loadInitial().elements);
  const [appState, setAppState] = useState<AppState>(() => ({
    ...defaultAppState,
    ...loadInitial().appState,
  }));
  const [history, setHistory] = useState<{ elements: DrawElement[]; appState: AppState }[]>([]);
  const [redoStack, setRedoStack] = useState<{ elements: DrawElement[]; appState: AppState }[]>([]);
  const [editingText, setEditingText] = useState<{
    id: string;
    x: number;
    y: number;
    text: string;
    fontSize: number;
    fontFamily: string;
    width: number;
  } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [cursor, setCursor] = useState<string>("default");

  const stateRef = useRef({ elements, appState });
  stateRef.current = { elements, appState };
  const pointerState = useRef<any>(null);
  const editingTextRef = useRef<HTMLTextAreaElement>(null);
  const clipboardRef = useRef<string | null>(null);

  // persist
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ elements, appState: { ...appState, selectedElementIds: {} } }),
        );
      } catch {
        // ignore
      }
    }, 400);
    return () => clearTimeout(t);
  }, [elements, appState]);

  // resize canvas
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // render
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    const { w, h } = size;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // background
    if (appState.backgroundColor && appState.backgroundColor !== "transparent") {
      ctx.fillStyle = appState.backgroundColor;
      ctx.fillRect(0, 0, w, h);
    }

    // grid
    if (appState.showGrid) {
      ctx.save();
      ctx.strokeStyle = "#e9ecef";
      ctx.lineWidth = 1;
      const gridSize = 20 * appState.zoom;
      const ox = appState.scrollX % gridSize;
      const oy = appState.scrollY % gridSize;
      ctx.beginPath();
      for (let x = ox; x < w; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = oy; y < h; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(appState.scrollX, appState.scrollY);
    ctx.scale(appState.zoom, appState.zoom);

    for (const el of elements) {
      drawElement(ctx, el);
    }

    // selection UI
    const selected = elements.filter((e) => appState.selectedElementIds[e.id] && !e.isDeleted);
    if (selected.length > 0 && appState.tool === "selection") {
      drawSelection(ctx, selected);
    }

    ctx.restore();
  }, [elements, appState, size]);

  useEffect(() => {
    render();
  }, [render]);

  // focus text editing
  useEffect(() => {
    if (editingText && editingTextRef.current) {
      const ta = editingTextRef.current;
      ta.focus();
      ta.select();
    }
  }, [editingText]);

  function screenToWorld(sx: number, sy: number): Point {
    return {
      x: (sx - appState.scrollX) / appState.zoom,
      y: (sy - appState.scrollY) / appState.zoom,
    };
  }

  function pushHistory() {
    setHistory((h) => [...h.slice(-49), { elements: stateRef.current.elements, appState: stateRef.current.appState }]);
    setRedoStack([]);
  }

  function commit(newElements: DrawElement[], newAppState?: Partial<AppState>) {
    setElements(newElements);
    if (newAppState) setAppState((s) => ({ ...s, ...newAppState }));
  }

  function getCanvasPos(e: React.PointerEvent): Point {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function onPointerDown(e: React.PointerEvent) {
    if (editingText) return;
    const pos = getCanvasPos(e);
    const world = screenToWorld(pos.x, pos.y);
    const { elements: els, appState: st } = stateRef.current;

    // pan with space/middle/hand tool
    if (st.tool === "pan" || e.button === 1 || (e.button === 0 && e.altKey)) {
      pointerState.current = {
        isPanning: true,
        startX: pos.x,
        startY: pos.y,
        scrollX: st.scrollX,
        scrollY: st.scrollY,
      };
      setCursor("grabbing");
      return;
    }

    // eraser: hit test and delete
    if (st.tool === "eraser") {
      const hit = [...els].reverse().find((el) => hitTest(el, world, 8));
      if (hit) {
        pushHistory();
        commit(els.map((el) => (el.id === hit.id ? { ...el, isDeleted: true } : el)));
      }
      pointerState.current = { isErasing: true };
      return;
    }

    // selection tool
    if (st.tool === "selection") {
      // check resize handles on selected
      const selected = els.filter((el) => st.selectedElementIds[el.id] && !el.isDeleted);
      if (selected.length === 1) {
        const handle = hitTestResizeHandle(selected[0], world, 12 / st.zoom);
        if (handle) {
          pushHistory();
          pointerState.current = {
            isResizing: true,
            handle,
            original: { ...selected[0] },
            id: selected[0].id,
          };
          return;
        }
      }
      const hit = [...els].reverse().find((el) => hitTest(el, world, 6 / st.zoom));
      if (hit) {
        const newSel = e.shiftKey
          ? { ...st.selectedElementIds, [hit.id]: !st.selectedElementIds[hit.id] }
          : { [hit.id]: true };
        pushHistory();
        pointerState.current = {
          isDragging: true,
          startX: world.x,
          startY: world.y,
          originalElements: new Map(els.map((el) => [el.id, { ...el }])),
          selectedId: hit.id,
        };
        commit(els, { selectedElementIds: newSel });
        return;
      }
      // start marquee
      if (!e.shiftKey) {
        commit(els, { selectedElementIds: {} });
      }
      pointerState.current = {
        isMarquee: true,
        startX: world.x,
        startY: world.y,
        marqueeStartScreen: pos,
      };
      return;
    }

    // drawing tools
    if (st.tool === "text") {
      const el = createElement("text", world.x, world.y - 20, st) as TextElement;
      el.text = "";
      pushHistory();
      commit([...els, el], { selectedElementIds: { [el.id]: true } });
      setEditingText({
        id: el.id,
        x: world.x,
        y: world.y - 20,
        text: "",
        fontSize: st.fontSize,
        fontFamily: st.fontFamily,
        width: el.width,
      });
      return;
    }

    const el = createElement(st.tool, world.x, world.y, st);
    pushHistory();
    pointerState.current = {
      isCreating: true,
      id: el.id,
      startX: world.x,
      startY: world.y,
    };
    commit([...els, el], { selectedElementIds: { [el.id]: true } });
  }

  function onPointerMove(e: React.PointerEvent) {
    const pos = getCanvasPos(e);
    const world = screenToWorld(pos.x, pos.y);
    const ps = pointerState.current;
    if (!ps) {
      // cursor feedback
      updateCursor(world);
      return;
    }

    if (ps.isPanning) {
      setAppState((s) => ({
        ...s,
        scrollX: ps.scrollX + (pos.x - ps.startX),
        scrollY: ps.scrollY + (pos.y - ps.startY),
      }));
      return;
    }

    if (ps.isErasing) {
      const { elements: els } = stateRef.current;
      const hit = [...els].reverse().find((el) => hitTest(el, world, 8));
      if (hit && !hit.isDeleted) {
        commit(els.map((el) => (el.id === hit.id ? { ...el, isDeleted: true } : el)));
      }
      return;
    }

    if (ps.isResizing) {
      const { elements: els } = stateRef.current;
      const idx = els.findIndex((el) => el.id === ps.id);
      if (idx === -1) return;
      const updated = { ...els[idx] } as DrawElement;
      resizeElement(updated, ps.handle, world.x, world.y, ps.original);
      commit([...els.slice(0, idx), updated, ...els.slice(idx + 1)]);
      return;
    }

    if (ps.isDragging) {
      const dx = world.x - ps.startX;
      const dy = world.y - ps.startY;
      const newEls = stateRef.current.elements.map((el) => {
        if (!ps.originalElements.has(el.id)) return el;
        const orig = ps.originalElements.get(el.id)!;
        return { ...el, x: orig.x + dx, y: orig.y + dy };
      });
      setElements(newEls);
      return;
    }

    if (ps.isMarquee) {
      // live marquee handled in render via temp; we store in ref
      ps.currentX = world.x;
      ps.currentY = world.y;
      const x1 = Math.min(ps.startX, world.x);
      const y1 = Math.min(ps.startY, world.y);
      const x2 = Math.max(ps.startX, world.x);
      const y2 = Math.max(ps.startY, world.y);
      const selected: Record<string, boolean> = {};
      for (const el of stateRef.current.elements) {
        if (el.isDeleted) continue;
        const ex = Math.min(el.x, el.x + el.width);
        const ey = Math.min(el.y, el.y + el.height);
        const ex2 = ex + Math.abs(el.width);
        const ey2 = ey + Math.abs(el.height);
        if (ex >= x1 && ex2 <= x2 && ey >= y1 && ey2 <= y2) {
          selected[el.id] = true;
        }
      }
      setAppState((s) => ({ ...s, selectedElementIds: selected }));
      return;
    }

    if (ps.isCreating) {
      const { elements: els, appState: st } = stateRef.current;
      const idx = els.findIndex((el) => el.id === ps.id);
      if (idx === -1) return;
      const el = { ...els[idx] } as DrawElement;
      if (el.type === "freedraw") {
        const fd = el as FreedrawElement;
        const last = fd.points[fd.points.length - 1];
        if (!last || Math.hypot(world.x - fd.x - last.x, world.y - fd.y - last.y) > 1) {
          fd.points = [...fd.points, { x: world.x - fd.x, y: world.y - fd.y }];
        }
        commit([...els.slice(0, idx), fd, ...els.slice(idx + 1)]);
        return;
      }
      let w = world.x - ps.startX;
      let h = world.y - ps.startY;
      if (e.shiftKey && el.type !== "text") {
        const m = Math.max(Math.abs(w), Math.abs(h));
        w = Math.sign(w || 1) * m;
        h = Math.sign(h || 1) * m;
      }
      el.width = w;
      el.height = h;
      commit([...els.slice(0, idx), el, ...els.slice(idx + 1)]);
      return;
    }
  }

  function updateCursor(world: Point) {
    const { appState: st, elements: els } = stateRef.current;
    if (st.tool === "pan") {
      setCursor("grab");
      return;
    }
    if (st.tool === "selection") {
      const selected = els.filter((el) => st.selectedElementIds[el.id] && !el.isDeleted);
      if (selected.length === 1) {
        const handle = hitTestResizeHandle(selected[0], world, 12 / st.zoom);
        if (handle) {
          const cursors: Record<string, string> = {
            nw: "nwse-resize",
            se: "nwse-resize",
            ne: "nesw-resize",
            sw: "nesw-resize",
            n: "ns-resize",
            s: "ns-resize",
            e: "ew-resize",
            w: "ew-resize",
            start: "move",
            end: "move",
          };
          setCursor(cursors[handle] || "default");
          return;
        }
      }
      const hit = [...els].reverse().find((el) => hitTest(el, world, 6 / st.zoom));
      setCursor(hit ? "move" : "default");
      return;
    }
    if (st.tool === "eraser") {
      setCursor("crosshair");
      return;
    }
    if (st.tool === "text") {
      setCursor("text");
      return;
    }
    setCursor("crosshair");
  }

  function onPointerUp() {
    const ps = pointerState.current;
    if (!ps) return;
    if (ps.isCreating) {
      const { elements: els } = stateRef.current;
      const idx = els.findIndex((el) => el.id === ps.id);
      if (idx !== -1) {
        const el = { ...els[idx] } as DrawElement;
        if (el.type !== "freedraw" && el.type !== "text") {
          normalizeDimensions(el);
        }
        if (el.type === "freedraw") {
          const fd = el as FreedrawElement;
          if (fd.points.length > 1) {
            const xs = fd.points.map((p) => p.x);
            const ys = fd.points.map((p) => p.y);
            const minX = Math.min(...xs);
            const minY = Math.min(...ys);
            fd.points = fd.points.map((p) => ({ x: p.x - minX, y: p.y - minY }));
            el.x += minX;
            el.y += minY;
            const maxX = Math.max(...xs) - minX;
            const maxY = Math.max(...ys) - minY;
            el.width = maxX;
            el.height = maxY;
          }
        }
        // remove tiny accidental shapes
        if (
          el.type !== "freedraw" &&
          el.type !== "text" &&
          Math.abs(el.width) < 2 &&
          Math.abs(el.height) < 2
        ) {
          commit(els.filter((e) => e.id !== el.id), { selectedElementIds: {} });
        } else {
          commit([...els.slice(0, idx), el, ...els.slice(idx + 1)]);
        }
      }
      // auto switch back to selection
      setAppState((s) => ({ ...s, tool: "selection" }));
    }
    if (ps.isPanning) setCursor("default");
    pointerState.current = null;
  }

  function onWheel(e: React.WheelEvent) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const pos = getCanvasPos(e as any);
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const newZoom = Math.min(10, Math.max(0.1, appState.zoom * factor));
      const world = screenToWorld(pos.x, pos.y);
      const newScrollX = pos.x - world.x * newZoom;
      const newScrollY = pos.y - world.y * newZoom;
      setAppState((s) => ({ ...s, zoom: newZoom, scrollX: newScrollX, scrollY: newScrollY }));
    } else {
      setAppState((s) => ({
        ...s,
        scrollX: s.scrollX - e.deltaX,
        scrollY: s.scrollY - e.deltaY,
      }));
    }
  }

  // keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (editingText) return;
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
      const { appState: st } = stateRef.current;
      const mod = e.metaKey || e.ctrlKey;
      const toolMap: Record<string, Tool> = {
        v: "selection",
        "1": "rectangle",
        r: "rectangle",
        "2": "diamond",
        d: "diamond",
        "3": "ellipse",
        o: "ellipse",
        "4": "arrow",
        a: "arrow",
        "5": "line",
        l: "line",
        "6": "freedraw",
        p: "freedraw",
        "7": "text",
        t: "text",
        e: "eraser",
        h: "pan",
      };
      const key = e.key.toLowerCase();
      if (toolMap[key] && !mod) {
        setAppState((s) => ({ ...s, tool: toolMap[key] }));
        return;
      }
      if (mod && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if (mod && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && e.key === "a") {
        e.preventDefault();
        selectAll();
        return;
      }
      if (mod && e.key === "d") {
        e.preventDefault();
        duplicateSelected();
        return;
      }
      if (mod && e.key === "c") {
        copySelected();
        return;
      }
      if (mod && e.key === "v") {
        e.preventDefault();
        paste();
        return;
      }
      if (mod && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        zoomIn();
        return;
      }
      if (mod && e.key === "-") {
        e.preventDefault();
        zoomOut();
        return;
      }
      if (mod && e.key === "0") {
        e.preventDefault();
        resetZoom();
        return;
      }
      if (mod && e.key === "]") {
        e.preventDefault();
        bringToFront();
        return;
      }
      if (mod && e.key === "[") {
        e.preventDefault();
        sendToBack();
        return;
      }
      if (mod && e.key === "f") {
        e.preventDefault();
        flipSelected("h");
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        flipSelected("v");
        return;
      }
      if (mod && e.key.toLowerCase() === "g") {
        e.preventDefault();
        groupSelected();
        return;
      }
      // arrow nudge
      if (["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        if (Object.keys(st.selectedElementIds).length) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          const dx = key === "arrowleft" ? -step : key === "arrowright" ? step : 0;
          const dy = key === "arrowup" ? -step : key === "arrowdown" ? step : 0;
          nudgeSelected(dx, dy);
        }
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && Object.keys(st.selectedElementIds).length) {
        e.preventDefault();
        deleteSelected();
        return;
      }
      if (e.key === "Escape") {
        setAppState((s) => ({ ...s, tool: "selection", selectedElementIds: {} }));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingText]);

  function undo() {
    setHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setRedoStack((r) => [...r, { elements: stateRef.current.elements, appState: stateRef.current.appState }]);
      setElements(prev.elements);
      setAppState((s) => ({ ...s, ...prev.appState }));
      return h.slice(0, -1);
    });
  }

  function redo() {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setHistory((h) => [...h, { elements: stateRef.current.elements, appState: stateRef.current.appState }]);
      setElements(next.elements);
      setAppState((s) => ({ ...s, ...next.appState }));
      return r.slice(0, -1);
    });
  }

  function deleteSelected() {
    pushHistory();
    setElements((els) =>
      els.map((el) => (appState.selectedElementIds[el.id] ? { ...el, isDeleted: true } : el)),
    );
    setAppState((s) => ({ ...s, selectedElementIds: {} }));
  }

  function selectAll() {
    const ids: Record<string, boolean> = {};
    for (const el of stateRef.current.elements) {
      if (!el.isDeleted) ids[el.id] = true;
    }
    setAppState((s) => ({ ...s, tool: "selection", selectedElementIds: ids }));
  }

  function duplicateSelected() {
    const { elements: els, appState: st } = stateRef.current;
    const selected = els.filter((e) => st.selectedElementIds[e.id] && !e.isDeleted);
    if (!selected.length) return;
    pushHistory();
    const copies = selected.map((el) => {
      const copy = { ...el, id: uid(), x: el.x + 20, y: el.y + 20, seed: randomSeed() };
      if (copy.type === "freedraw") {
        (copy as FreedrawElement).points = [...(el as FreedrawElement).points];
      }
      return copy;
    });
    const newIds: Record<string, boolean> = {};
    copies.forEach((c) => (newIds[c.id] = true));
    setElements([...els, ...copies]);
    setAppState((s) => ({ ...s, tool: "selection", selectedElementIds: newIds }));
  }

  function copySelected() {
    const { elements: els, appState: st } = stateRef.current;
    const selected = els.filter((e) => st.selectedElementIds[e.id] && !e.isDeleted);
    if (!selected.length) return;
    clipboardRef.current = JSON.stringify(selected);
  }

  function paste() {
    if (!clipboardRef.current) return;
    const { elements: els } = stateRef.current;
    let parsed: DrawElement[];
    try {
      parsed = JSON.parse(clipboardRef.current);
    } catch {
      return;
    }
    pushHistory();
    const copies = parsed.map((el) => {
      const copy = { ...el, id: uid(), x: el.x + 20, y: el.y + 20, seed: randomSeed() };
      if (copy.type === "freedraw") {
        (copy as FreedrawElement).points = [...(el as FreedrawElement).points];
      }
      return copy;
    });
    const newIds: Record<string, boolean> = {};
    copies.forEach((c) => (newIds[c.id] = true));
    setElements([...els, ...copies]);
    setAppState((s) => ({ ...s, tool: "selection", selectedElementIds: newIds }));
  }

  function nudgeSelected(dx: number, dy: number) {
    setElements((els) =>
      els.map((el) =>
        appState.selectedElementIds[el.id] ? { ...el, x: el.x + dx, y: el.y + dy } : el,
      ),
    );
  }

  function bringToFront() {
    const { elements: els, appState: st } = stateRef.current;
    const selected = els.filter((e) => st.selectedElementIds[e.id] && !e.isDeleted);
    if (!selected.length) return;
    pushHistory();
    const rest = els.filter((e) => !st.selectedElementIds[e.id]);
    setElements([...rest, ...selected]);
  }

  function sendToBack() {
    const { elements: els, appState: st } = stateRef.current;
    const selected = els.filter((e) => st.selectedElementIds[e.id] && !e.isDeleted);
    if (!selected.length) return;
    pushHistory();
    const rest = els.filter((e) => !st.selectedElementIds[e.id]);
    setElements([...selected, ...rest]);
  }

  function flipSelected(axis: "h" | "v") {
    const { elements: els, appState: st } = stateRef.current;
    const selected = els.filter((e) => st.selectedElementIds[e.id] && !e.isDeleted);
    if (!selected.length) return;
    pushHistory();
    setElements((els) =>
      els.map((el) => {
        if (!st.selectedElementIds[el.id]) return el;
        if (axis === "h") {
          return { ...el, width: -el.width };
        }
        return { ...el, height: -el.height };
      }),
    );
  }

  function groupSelected() {
    // simple: just keep selection (true grouping would need group ids)
    const { appState: st } = stateRef.current;
    if (Object.keys(st.selectedElementIds).length < 2) return;
    setAppState((s) => ({ ...s, tool: "selection" }));
  }

  function zoomIn() {
    setAppState((s) => ({ ...s, zoom: Math.min(10, s.zoom * 1.2) }));
  }
  function zoomOut() {
    setAppState((s) => ({ ...s, zoom: Math.max(0.1, s.zoom * 0.8) }));
  }
  function resetZoom() {
    setAppState((s) => ({ ...s, zoom: 1, scrollX: 0, scrollY: 0 }));
  }

  function updateSelected(patch: Partial<DrawElement>) {
    setElements((els) =>
      els.map((el) => (appState.selectedElementIds[el.id] ? ({ ...el, ...patch } as DrawElement) : el)),
    );
  }

  function commitText() {
    if (!editingText) return;
    const text = editingText.text;
    setElements((els) => {
      const idx = els.findIndex((el) => el.id === editingText.id);
      if (idx === -1) return els;
      const el = { ...els[idx] } as TextElement;
      if (!text.trim()) {
        return els.filter((e) => e.id !== el.id);
      }
      el.text = text;
      const m = measureText(text, el.fontSize, el.fontFamily);
      el.width = m.width;
      el.height = m.height;
      el.baseline = m.baseline;
      return [...els.slice(0, idx), el, ...els.slice(idx + 1)];
    });
    setEditingText(null);
  }

  function onDoubleClick(e: React.MouseEvent) {
    const pos = { x: e.clientX - canvasRef.current!.getBoundingClientRect().left, y: e.clientY - canvasRef.current!.getBoundingClientRect().top };
    const world = screenToWorld(pos.x, pos.y);
    const { elements: els, appState: st } = stateRef.current;
    const hit = [...els].reverse().find((el) => hitTest(el, world, 6 / st.zoom));
    if (hit && hit.type === "text") {
      const te = hit as TextElement;
      setEditingText({
        id: te.id,
        x: te.x,
        y: te.y,
        text: te.text,
        fontSize: te.fontSize,
        fontFamily: te.fontFamily,
        width: te.width,
      });
    } else if (!hit) {
      // create new text element on empty canvas
      const el = createElement("text", world.x, world.y - 20, st) as TextElement;
      el.text = "";
      pushHistory();
      commit([...els, el], { selectedElementIds: { [el.id]: true } });
      setEditingText({
        id: el.id,
        x: world.x,
        y: world.y - 20,
        text: "",
        fontSize: st.fontSize,
        fontFamily: st.fontFamily,
        width: el.width,
      });
    }
  }

  const selectedElements = elements.filter((e) => appState.selectedElementIds[e.id] && !e.isDeleted);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-white" ref={containerRef}>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 touch-none"
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
        onDoubleClick={onDoubleClick}
      />

      {/* marquee overlay */}
      {pointerState.current?.isMarquee && (
        <MarqueeOverlay appState={appState} pointerState={pointerState.current} />
      )}

      <TopBar
        appState={appState}
        setAppState={setAppState}
        elements={elements}
        setElements={setElements}
        onUndo={undo}
        onRedo={redo}
        canUndo={history.length > 0}
        canRedo={redoStack.length > 0}
        onDelete={deleteSelected}
      />

      <Toolbar appState={appState} setAppState={setAppState} />

      {selectedElements.length > 0 && (
        <PropertiesPanel
          appState={appState}
          setAppState={setAppState}
          elements={selectedElements}
          onUpdate={updateSelected}
        />
      )}

      {editingText && (
        <textarea
          ref={editingTextRef}
          className="absolute z-50 resize-none overflow-hidden border-0 bg-transparent p-0 outline-none"
          style={{
            left: appState.scrollX + editingText.x * appState.zoom,
            top: appState.scrollY + editingText.y * appState.zoom,
            transform: `scale(${appState.zoom})`,
            transformOrigin: "top left",
            fontSize: editingText.fontSize,
            fontFamily:
              editingText.fontFamily === "mono"
                ? '"Cascadia Code", "SF Mono", Menlo, Consolas, monospace'
                : editingText.fontFamily === "sans"
                  ? "system-ui, -apple-system, sans-serif"
                  : '"Virgil", "Comic Sans MS", cursive',
            color: appState.strokeColor,
            lineHeight: 1.25,
            minWidth: 20,
            minHeight: editingText.fontSize * 1.25,
          }}
          value={editingText.text}
          onChange={(e) => setEditingText({ ...editingText, text: e.target.value })}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              commitText();
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              commitText();
            }
          }}
        />
      )}

      <ZoomControls appState={appState} setAppState={setAppState} />
    </div>
  );
}

function MarqueeOverlay({ appState, pointerState: ps }: { appState: AppState; pointerState: any }) {
  if (!ps.startX || ps.currentX === undefined) return null;
  const x1 = Math.min(ps.startX, ps.currentX) * appState.zoom + appState.scrollX;
  const y1 = Math.min(ps.startY, ps.currentY) * appState.zoom + appState.scrollY;
  const w = Math.abs(ps.currentX - ps.startX) * appState.zoom;
  const h = Math.abs(ps.currentY - ps.startY) * appState.zoom;
  return (
    <div
      className="pointer-events-none absolute z-30 border border-blue-500 bg-blue-500/10"
      style={{ left: x1, top: y1, width: w, height: h }}
    />
  );
}

function drawSelection(ctx: CanvasRenderingContext2D, selected: DrawElement[]) {
  ctx.save();
  ctx.strokeStyle = "#6965db";
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  for (const el of selected) {
    const x = Math.min(el.x, el.x + el.width);
    const y = Math.min(el.y, el.y + el.height);
    const w = Math.abs(el.width);
    const h = Math.abs(el.height);
    const pad = 4 / ctx.getTransform().a;
    ctx.strokeRect(x - pad, y - pad, w + pad * 2, h + pad * 2);
  }
  // handles for single selection
  if (selected.length === 1) {
    const el = selected[0];
    const handles = getResizeHandles(el);
    const hs = 8 / ctx.getTransform().a;
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#6965db";
    ctx.lineWidth = 1 / ctx.getTransform().a;
    for (const h of handles) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, hs / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (selected.length > 1) {
    const bounds = getElementsBounds(selected);
    if (bounds) {
      const pad = 8 / ctx.getTransform().a;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(bounds.x - pad, bounds.y - pad, bounds.width + pad * 2, bounds.height + pad * 2);
    }
  }
  ctx.restore();
}

function ZoomControls({
  appState,
  setAppState,
}: {
  appState: AppState;
  setAppState: React.Dispatch<React.SetStateAction<AppState>>;
}) {
  return (
    <div className="absolute bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-gray-200 bg-white px-2 py-1 shadow-lg">
      <button
        className="rounded-md p-1.5 text-gray-700 hover:bg-gray-100"
        onClick={() => setAppState((s) => ({ ...s, zoom: Math.max(0.1, s.zoom - 0.1) }))}
        aria-label="Zoom out"
      >
        <Minus className="h-4 w-4" />
      </button>
      <button
        className="min-w-14 rounded-md px-2 py-1 text-sm text-gray-700 hover:bg-gray-100"
        onClick={() => {
          setAppState((s) => ({ ...s, zoom: 1, scrollX: 0, scrollY: 0 }));
        }}
      >
        {Math.round(appState.zoom * 100)}%
      </button>
      <button
        className="rounded-md p-1.5 text-gray-700 hover:bg-gray-100"
        onClick={() => setAppState((s) => ({ ...s, zoom: Math.min(10, s.zoom + 0.1) }))}
        aria-label="Zoom in"
      >
        <Plus className="h-4 w-4" />
      </button>
      <div className="mx-1 h-5 w-px bg-gray-200" />
      <button
        className="rounded-md p-1.5 text-gray-700 hover:bg-gray-100"
        onClick={() => setAppState((s) => ({ ...s, showGrid: !s.showGrid }))}
        aria-label="Toggle grid"
        title="Toggle grid"
      >
        <GridIcon className="h-4 w-4" />
      </button>
      <button
        className="rounded-md p-1.5 text-gray-700 hover:bg-gray-100"
        onClick={() => setAppState((s) => ({ ...s, zenMode: !s.zenMode }))}
        aria-label="Toggle zen mode"
        title="Zen mode"
      >
        <HandIcon className="h-4 w-4" />
      </button>
    </div>
  );
}

function GridIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <line x1="3" y1="15" x2="21" y2="15" />
      <line x1="9" y1="3" x2="9" y2="21" />
      <line x1="15" y1="3" x2="15" y2="21" />
    </svg>
  );
}
