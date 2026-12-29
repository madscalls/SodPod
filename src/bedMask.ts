import { WORLD_H, WORLD_W, type BedShape } from './data';

/** Pixels per foot in the mask. */
export const PX = 8;

export interface Bed {
  mask: HTMLCanvasElement;
  data: Uint8ClampedArray;
  area: number; // square feet
  centroid: { x: number; y: number };
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  /** Closed outlines in plan feet. Outer loops and holes, each with its signed area. */
  loops: { pts: { x: number; y: number }[]; hole: boolean }[];
  inside: (x: number, y: number) => boolean;
}

export function shapePath(g: CanvasRenderingContext2D | Path2D, s: BedShape, k: number) {
  const x0 = (s.x - s.w / 2) * k, y0 = (s.y - s.h / 2) * k, w = s.w * k, h = s.h * k;
  if (s.t === 'ellipse') {
    g.moveTo(x0 + w, y0 + h / 2);
    g.ellipse(s.x * k, s.y * k, w / 2, h / 2, 0, 0, Math.PI * 2);
    g.closePath();
    return;
  }
  const r = Math.min(s.r || 0, s.w / 2, s.h / 2) * k;
  g.moveTo(x0 + r, y0);
  g.lineTo(x0 + w - r, y0); g.arcTo(x0 + w, y0, x0 + w, y0 + r, r);
  g.lineTo(x0 + w, y0 + h - r); g.arcTo(x0 + w, y0 + h, x0 + w - r, y0 + h, r);
  g.lineTo(x0 + r, y0 + h); g.arcTo(x0, y0 + h, x0, y0 + h - r, r);
  g.lineTo(x0, y0 + r); g.arcTo(x0, y0, x0 + r, y0, r);
  g.closePath();
}

/** Paint every shape in order (cuts erase), then measure and trace the result. */
export function buildBed(shapes: BedShape[]): Bed {
  const mask = document.createElement('canvas');
  const W = WORLD_W * PX, H = WORLD_H * PX;
  mask.width = W; mask.height = H;
  const g = mask.getContext('2d', { willReadFrequently: true })!;
  for (const s of shapes) {
    g.globalCompositeOperation = s.op === 'add' ? 'source-over' : 'destination-out';
    g.fillStyle = '#fff';
    g.beginPath(); shapePath(g, s, PX); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  const data = g.getImageData(0, 0, W, H).data;
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && data[(y * W + x) * 4 + 3] > 127;

  let n = 0, sx = 0, sy = 0, minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!on(x, y)) continue;
    n++; sx += x; sy += y;
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const area = n / (PX * PX);
  const centroid = n ? { x: (sx / n + 0.5) / PX, y: (sy / n + 0.5) / PX } : { x: WORLD_W / 2, y: WORLD_H / 2 };
  const bbox = n
    ? { minX: minX / PX, minY: minY / PX, maxX: (maxX + 1) / PX, maxY: (maxY + 1) / PX }
    : { minX: 0, minY: 0, maxX: 1, maxY: 1 };

  return {
    mask, data, area, centroid, bbox,
    loops: n ? traceLoops(on, W, H) : [],
    inside: (x, y) => on(Math.floor(x * PX), Math.floor(y * PX)),
  };
}

/** Walk the pixel edges between filled and empty cells into closed loops, then smooth them. */
function traceLoops(on: (x: number, y: number) => boolean, W: number, H: number) {
  // Directed edges, clockwise around each filled pixel (y down). Key: start vertex.
  const next = new Map<number, number[]>();
  const key = (x: number, y: number) => y * (W + 1) + x;
  const add = (ax: number, ay: number, bx: number, by: number) => {
    const k = key(ax, ay), list = next.get(k);
    const v = key(bx, by);
    if (list) list.push(v); else next.set(k, [v]);
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!on(x, y)) continue;
    if (!on(x, y - 1)) add(x, y, x + 1, y);
    if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!on(x - 1, y)) add(x, y + 1, x, y);
  }
  const loops: { pts: { x: number; y: number }[]; hole: boolean }[] = [];
  for (const start of [...next.keys()]) {
   while ((next.get(start) || []).length) {
    const raw: { x: number; y: number }[] = [];
    let cur = start;
    for (let guard = 0; guard < 200000; guard++) {
      const outs = next.get(cur);
      if (!outs || !outs.length) break;
      const nxt = outs.pop()!;
      raw.push({ x: (cur % (W + 1)) / PX, y: Math.floor(cur / (W + 1)) / PX });
      cur = nxt;
      if (cur === start) break;
    }
    if (raw.length < 8) continue; // a speck: skip it
    const pts = simplify(chaikin(chaikin(dedupe(raw))), 0.04);
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p.x * q.y - q.x * p.y; }
    // Clockwise on screen (positive here) is an outer edge; the opposite is a hole.
    loops.push({ pts, hole: a < 0 });
   }
  }
  return loops;
}

/** Keep only the corners of the staircase. */
function dedupe(pts: { x: number; y: number }[]) {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
    const straight = (a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y);
    if (!straight) out.push(b);
  }
  return out.length >= 3 ? out : pts;
}

function chaikin(pts: { x: number; y: number }[]) {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    out.push({ x: p.x * 0.75 + q.x * 0.25, y: p.y * 0.75 + q.y * 0.25 });
    out.push({ x: p.x * 0.25 + q.x * 0.75, y: p.y * 0.25 + q.y * 0.75 });
  }
  return out;
}

/** Drop points that sit almost on the line between their neighbours, keeping spacing under ~0.5 ft. */
function simplify(pts: { x: number; y: number }[], tol: number) {
  const out: { x: number; y: number }[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1], b = pts[i], c = pts[i + 1];
    const dx = c.x - a.x, dy = c.y - a.y, len = Math.hypot(dx, dy) || 1;
    const dist = Math.abs((b.x - a.x) * dy - (b.y - a.y) * dx) / len;
    if (dist > tol || Math.hypot(b.x - a.x, b.y - a.y) > 0.5) out.push(b);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
