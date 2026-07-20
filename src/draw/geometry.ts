import type { DrawElement, Point, ResizeHandle } from "./types";

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function pointInBounds(el: DrawElement, p: Point, pad = 0): boolean {
  const x = Math.min(el.x, el.x + el.width) - pad;
  const y = Math.min(el.y, el.y + el.height) - pad;
  const w = Math.abs(el.width) + pad * 2;
  const h = Math.abs(el.height) + pad * 2;
  return p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return distance(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return distance(p, { x: a.x + t * dx, y: a.y + t * dy });
}

function rotatePoint(p: Point, cx: number, cy: number, angleDeg: number): Point {
  if (!angleDeg) return p;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = p.x - cx;
  const dy = p.y - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

function unrotate(p: Point, el: DrawElement): Point {
  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;
  return rotatePoint(p, cx, cy, -el.angle);
}

export function hitTest(el: DrawElement, p: Point, threshold = 6): boolean {
  if (el.isDeleted) return false;
  const up = unrotate(p, el);
  const x = Math.min(el.x, el.x + el.width);
  const y = Math.min(el.y, el.y + el.height);
  const w = Math.abs(el.width);
  const h = Math.abs(el.height);

  if (el.type === "freedraw") {
    const pts = el.points;
    if (pts.length === 1) {
      return distance(up, { x: el.x + pts[0].x, y: el.y + pts[0].y }) <= threshold;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      if (
        distanceToSegment(
          up,
          { x: el.x + pts[i].x, y: el.y + pts[i].y },
          { x: el.x + pts[i + 1].x, y: el.y + pts[i + 1].y },
        ) <= threshold
      )
        return true;
    }
    return false;
  }

  if (el.type === "text") {
    return up.x >= x && up.x <= x + w && up.y >= y && up.y <= y + h;
  }

  if (el.type === "line" || el.type === "arrow") {
    return distanceToSegment(up, { x: el.x, y: el.y }, { x: el.x + el.width, y: el.y + el.height }) <= threshold;
  }

  if (el.type === "ellipse") {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;
    if (rx === 0 || ry === 0) return false;
    const nx = (up.x - cx) / rx;
    const ny = (up.y - cy) / ry;
    const edge = Math.hypot(nx, ny);
    if (el.fillStyle === "none" || el.fillColor === "transparent") {
      return Math.abs(edge - 1) <= threshold / Math.min(rx, ry);
    }
    return edge <= 1;
  }

  if (el.type === "diamond") {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const dx = Math.abs(up.x - cx) / (w / 2);
    const dy = Math.abs(up.y - cy) / (h / 2);
    if (el.fillStyle === "none" || el.fillColor === "transparent") {
      return Math.abs(dx + dy - 1) <= threshold / Math.min(w, h);
    }
    return dx + dy <= 1;
  }

  // rectangle
  if (el.fillStyle === "none" || el.fillColor === "transparent") {
    return (
      (up.x >= x - threshold && up.x <= x + w + threshold && Math.abs(up.y - y) <= threshold) ||
      (up.x >= x - threshold && up.x <= x + w + threshold && Math.abs(up.y - (y + h)) <= threshold) ||
      (up.y >= y - threshold && up.y <= y + h + threshold && Math.abs(up.x - x) <= threshold) ||
      (up.y >= y - threshold && up.y <= y + h + threshold && Math.abs(up.x - (x + w)) <= threshold)
    );
  }
  return up.x >= x && up.x <= x + w && up.y >= y && up.y <= y + h;
}

export function getElementsBounds(elements: DrawElement[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} | null {
  if (elements.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of elements) {
    if (el.isDeleted) continue;
    const x1 = Math.min(el.x, el.x + el.width);
    const y1 = Math.min(el.y, el.y + el.height);
    minX = Math.min(minX, x1);
    minY = Math.min(minY, y1);
    maxX = Math.max(maxX, x1 + Math.abs(el.width));
    maxY = Math.max(maxY, y1 + Math.abs(el.height));
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function getResizeHandles(
  el: DrawElement,
): { handle: ResizeHandle; x: number; y: number }[] {
  const x = Math.min(el.x, el.x + el.width);
  const y = Math.min(el.y, el.y + el.height);
  const w = Math.abs(el.width);
  const h = Math.abs(el.height);
  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;

  const raw: { handle: ResizeHandle; x: number; y: number }[] = [
    { handle: "nw" as ResizeHandle, x, y },
    { handle: "n" as ResizeHandle, x: x + w / 2, y },
    { handle: "ne" as ResizeHandle, x: x + w, y },
    { handle: "e" as ResizeHandle, x: x + w, y: y + h / 2 },
    { handle: "se" as ResizeHandle, x: x + w, y: y + h },
    { handle: "s" as ResizeHandle, x: x + w / 2, y: y + h },
    { handle: "sw" as ResizeHandle, x, y: y + h },
    { handle: "w" as ResizeHandle, x, y: y + h / 2 },
  ];
  if (el.type === "line" || el.type === "arrow") {
    return [
      { handle: "start", x: el.x, y: el.y },
      { handle: "end", x: el.x + el.width, y: el.y + el.height },
    ];
  }
  return raw.map((p) => ({
    handle: p.handle,
    ...rotatePoint({ x: p.x, y: p.y }, cx, cy, el.angle),
  }));
}

export function hitTestResizeHandle(
  el: DrawElement,
  p: Point,
  hitSize: number,
): ResizeHandle | null {
  const handles = getResizeHandles(el);
  for (const h of handles) {
    if (distance(p, h) <= hitSize) return h.handle;
  }
  return null;
}

export function normalizeDimensions(el: DrawElement): void {
  if (el.type === "freedraw" || el.type === "line" || el.type === "arrow") return;
  if (el.width < 0) {
    el.x += el.width;
    el.width = -el.width;
  }
  if (el.height < 0) {
    el.y += el.height;
    el.height = -el.height;
  }
}

export function resizeElement(
  el: DrawElement,
  handle: ResizeHandle,
  pointerX: number,
  pointerY: number,
  original: DrawElement,
): void {
  if (el.type === "line" || el.type === "arrow") {
    if (handle === "start") {
      el.x = pointerX;
      el.y = pointerY;
      el.width = original.x + original.width - pointerX;
      el.height = original.y + original.height - pointerY;
    } else {
      el.width = pointerX - original.x;
      el.height = pointerY - original.y;
    }
    return;
  }
  const ox = Math.min(original.x, original.x + original.width);
  const oy = Math.min(original.y, original.y + original.height);
  const ow = Math.abs(original.width);
  const oh = Math.abs(original.height);
  let nx = ox;
  let ny = oy;
  let nw = ow;
  let nh = oh;
  if (handle.includes("w")) {
    nx = pointerX;
    nw = ox + ow - pointerX;
  }
  if (handle.includes("e")) {
    nw = pointerX - ox;
  }
  if (handle.includes("n")) {
    ny = pointerY;
    nh = oy + oh - pointerY;
  }
  if (handle.includes("s")) {
    nh = pointerY - oy;
  }
  el.x = nx;
  el.y = ny;
  el.width = nw;
  el.height = nh;
}
