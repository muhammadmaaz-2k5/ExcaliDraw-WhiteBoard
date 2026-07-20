import { createRng } from "./random";
import type { DrawElement, Point, ShapeElement, FreedrawElement, TextElement } from "./types";

function jitter(rng: () => number, amount: number): number {
  return (rng() - 0.5) * 2 * amount;
}

// Rough line with multiple passes for sketchy feel
function roughLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rng: () => number,
  roughness: number,
  passes: number,
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const jitterAmount = roughness * 0.9 + 0.4;
  for (let i = 0; i < passes; i++) {
    const ox1 = jitter(rng, jitterAmount);
    const oy1 = jitter(rng, jitterAmount);
    const ox2 = jitter(rng, jitterAmount);
    const oy2 = jitter(rng, jitterAmount);
    ctx.moveTo(x1 + ox1, y1 + oy1);
    if (len > 40 && roughness > 0) {
      // bow the line slightly for hand-drawn feel
      const mx = (x1 + x2) / 2 + jitter(rng, jitterAmount * 1.5);
      const my = (y1 + y2) / 2 + jitter(rng, jitterAmount * 1.5);
      ctx.quadraticCurveTo(mx, my, x2 + ox2, y2 + oy2);
    } else {
      ctx.lineTo(x2 + ox2, y2 + oy2);
    }
  }
}

function hachureFill(
  ctx: CanvasRenderingContext2D,
  bounds: { x: number; y: number; w: number; h: number },
  angle: number,
  gap: number,
  rng: () => number,
  roughness: number,
  cross: boolean,
) {
  const { x, y, w, h } = bounds;
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const diag = Math.hypot(w, h);
  const lines = Math.max(2, Math.floor(diag / gap));
  ctx.save();
  for (let i = 0; i < lines; i++) {
    const t = (i / (lines - 1)) * diag - diag / 2;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const ax = cx + cos * t - sin * (-diag / 2);
    const ay = cy + sin * t + cos * (-diag / 2);
    const bx = cx + cos * t - sin * diag / 2;
    const by = cy + sin * t + cos * diag / 2;
    roughLine(ctx, ax, ay, bx, by, rng, roughness, 1);
  }
  if (cross) {
    hachureFill(ctx, bounds, angle + 90, gap, rng, roughness, false);
  }
  ctx.restore();
}

function applyStroke(
  ctx: CanvasRenderingContext2D,
  el: DrawElement,
  scale = 1,
) {
  ctx.strokeStyle = el.strokeColor;
  ctx.lineWidth = (el.strokeWidth * scale) / (window.devicePixelRatio || 1);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (el.strokeStyle === "dashed") {
    ctx.setLineDash([12 * scale, 8 * scale]);
  } else if (el.strokeStyle === "dotted") {
    ctx.setLineDash([2 * scale, 6 * scale]);
  } else {
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = el.opacity / 100;
}

function drawFill(
  ctx: CanvasRenderingContext2D,
  el: DrawElement,
  bounds: { x: number; y: number; w: number; h: number },
  rng: () => number,
) {
  if (el.fillStyle === "none" || el.fillColor === "transparent") return;
  if (el.fillStyle === "solid") {
    ctx.save();
    ctx.fillStyle = el.fillColor;
    ctx.globalAlpha = el.opacity / 100;
    ctx.beginPath();
    ctx.rect(bounds.x, bounds.y, bounds.w, bounds.h);
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.strokeStyle = el.fillColor;
  ctx.lineWidth = 1;
  ctx.globalAlpha = (el.opacity / 100) * 0.5;
  ctx.beginPath();
  const gap = 8;
  hachureFill(ctx, bounds, -45, gap, rng, el.roughness, el.fillStyle === "cross-hatch");
  ctx.stroke();
  ctx.restore();
}

function withRotation(
  ctx: CanvasRenderingContext2D,
  el: DrawElement,
  fn: () => void,
) {
  if (!el.angle) {
    fn();
    return;
  }
  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((el.angle * Math.PI) / 180);
  ctx.translate(-cx, -cy);
  fn();
  ctx.restore();
}

export function drawElement(ctx: CanvasRenderingContext2D, el: DrawElement) {
  if (el.isDeleted) return;
  const rng = createRng(el.seed);
  const passes = el.roughness === 0 ? 1 : el.roughness === 1 ? 2 : 3;

  if (el.type === "freedraw") {
    drawFreedraw(ctx, el as FreedrawElement, rng);
    return;
  }
  if (el.type === "text") {
    drawText(ctx, el as TextElement);
    return;
  }

  const shape = el as ShapeElement;
  withRotation(ctx, el, () => {
    applyStroke(ctx, el);
    ctx.beginPath();
    drawShapePath(ctx, shape, rng, passes);
    ctx.stroke();
    drawFill(ctx, el, shapeBounds(shape), rng);
  });
}

function shapeBounds(el: ShapeElement) {
  return { x: el.x, y: el.y, w: el.width, h: el.height };
}

function drawShapePath(
  ctx: CanvasRenderingContext2D,
  el: ShapeElement,
  rng: () => number,
  passes: number,
) {
  const { x, y, width: w, height: h } = el;
  if (el.type === "rectangle") {
    for (let i = 0; i < passes; i++) {
      const o = el.roughness * 0.5;
      ctx.moveTo(x + jitter(rng, o), y + jitter(rng, o));
      ctx.lineTo(x + w + jitter(rng, o), y + jitter(rng, o));
      ctx.lineTo(x + w + jitter(rng, o), y + h + jitter(rng, o));
      ctx.lineTo(x + jitter(rng, o), y + h + jitter(rng, o));
      ctx.lineTo(x + jitter(rng, o), y + jitter(rng, o));
    }
  } else if (el.type === "ellipse") {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;
    for (let i = 0; i < passes; i++) {
      const o = el.roughness * 1.2;
      const steps = 40;
      for (let s = 0; s <= steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const px = cx + rx * Math.cos(a) + jitter(rng, o);
        const py = cy + ry * Math.sin(a) + jitter(rng, o);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    }
  } else if (el.type === "diamond") {
    const cx = x + w / 2;
    const cy = y + h / 2;
    for (let i = 0; i < passes; i++) {
      const o = el.roughness * 0.6;
      ctx.moveTo(cx + jitter(rng, o), y + jitter(rng, o));
      ctx.lineTo(x + w + jitter(rng, o), cy + jitter(rng, o));
      ctx.lineTo(cx + jitter(rng, o), y + h + jitter(rng, o));
      ctx.lineTo(x + jitter(rng, o), cy + jitter(rng, o));
      ctx.lineTo(cx + jitter(rng, o), y + jitter(rng, o));
    }
  } else if (el.type === "line" || el.type === "arrow") {
    roughLine(ctx, x, y, x + w, y + h, rng, el.roughness, passes);
    if (el.type === "arrow") {
      drawArrowhead(ctx, x, y, x + w, y + h, rng, el.roughness);
    }
  }
}

function drawArrowhead(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rng: () => number,
  roughness: number,
) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const size = 15;
  const a1 = angle + Math.PI - 0.4;
  const a2 = angle + Math.PI + 0.4;
  const o = roughness * 0.5;
  ctx.moveTo(x2 + jitter(rng, o), y2 + jitter(rng, o));
  ctx.lineTo(x2 + size * Math.cos(a1) + jitter(rng, o), y2 + size * Math.sin(a1) + jitter(rng, o));
  ctx.moveTo(x2 + jitter(rng, o), y2 + jitter(rng, o));
  ctx.lineTo(x2 + size * Math.cos(a2) + jitter(rng, o), y2 + size * Math.sin(a2) + jitter(rng, o));
}

function drawFreedraw(
  ctx: CanvasRenderingContext2D,
  el: FreedrawElement,
  rng: () => number,
) {
  applyStroke(ctx, el);
  ctx.beginPath();
  const pts = el.points;
  if (pts.length === 0) return;
  if (pts.length === 1) {
    ctx.arc(el.x + pts[0].x, el.y + pts[0].y, el.strokeWidth / 2, 0, Math.PI * 2);
    ctx.fillStyle = el.strokeColor;
    ctx.fill();
    return;
  }
  ctx.moveTo(el.x + pts[0].x, el.y + pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (el.x + pts[i].x + el.x + pts[i + 1].x) / 2;
    const midY = (el.y + pts[i].y + el.y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(el.x + pts[i].x, el.y + pts[i].y, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(el.x + last.x, el.y + last.y);
  ctx.stroke();
}

export function measureText(
  text: string,
  fontSize: number,
  fontFamily: string,
): { width: number; height: number; baseline: number } {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = `${fontSize}px ${fontFamily}`;
  ctx.font = font;
  const lines = text.split("\n");
  let width = 0;
  for (const line of lines) {
    const m = ctx.measureText(line);
    width = Math.max(width, m.width);
  }
  const lineHeight = fontSize * 1.25;
  const height = lines.length * lineHeight;
  return { width: width + 4, height, baseline: lineHeight * 0.8 };
}

function drawText(ctx: CanvasRenderingContext2D, el: TextElement) {
  ctx.save();
  ctx.globalAlpha = el.opacity / 100;
  ctx.fillStyle = el.strokeColor;
  ctx.textBaseline = "alphabetic";
  const fontStack =
    el.fontFamily === "mono"
      ? '"Cascadia Code", "SF Mono", Menlo, Consolas, monospace'
      : el.fontFamily === "sans"
        ? 'system-ui, -apple-system, sans-serif'
        : '"Virgil", "Comic Sans MS", "Segoe UI", cursive';
  ctx.font = `${el.fontSize}px ${fontStack}`;
  const lines = el.text.split("\n");
  const lineHeight = el.fontSize * 1.25;
  lines.forEach((line, i) => {
    let x = el.x;
    if (el.textAlign === "center") x = el.x + el.width / 2;
    else if (el.textAlign === "right") x = el.x + el.width;
    ctx.textAlign = el.textAlign;
    ctx.fillText(line, x, el.y + el.baseline + i * lineHeight);
  });
  ctx.restore();
}

export function getPointsInShape(el: ShapeElement): Point[] {
  const { x, y, width: w, height: h } = el;
  if (el.type === "rectangle") {
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
  }
  if (el.type === "diamond") {
    return [
      { x: x + w / 2, y },
      { x: x + w, y: y + h / 2 },
      { x: x + w / 2, y: y + h },
      { x, y: y + h / 2 },
    ];
  }
  if (el.type === "ellipse") {
    const pts: Point[] = [];
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      pts.push({
        x: x + w / 2 + (w / 2) * Math.cos(a),
        y: y + h / 2 + (h / 2) * Math.sin(a),
      });
    }
    return pts;
  }
  return [
    { x, y },
    { x: x + w, y: y + h },
  ];
}
