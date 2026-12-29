import { shapePath, type Bed } from './bedMask';
import { SURFACES, WORLD_H, WORLD_W, clamp, snapHalf, type BedShape } from './data';
import * as store from './store';

const INK = '#1F2A1F';

/** The 2D plan editor: a 1-ft grid where shapes are drawn, moved and resized. */
export class PlanEditor {
  private g: CanvasRenderingContext2D;
  private bed: Bed | null = null;
  private drag: { mode: 'move' | 'resize'; id: number; ox: number; oy: number } | null = null;
  private hit = document.createElement('canvas').getContext('2d')!;
  private tintCache = new Map<string, HTMLCanvasElement>();

  constructor(private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
    new ResizeObserver(() => this.draw()).observe(canvas);
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', () => (this.drag = null));
    canvas.addEventListener('pointercancel', () => (this.drag = null));
    // Delete / Backspace removes the selected shape while the plan has focus
    canvas.tabIndex = 0;
    canvas.addEventListener('keydown', (e) => {
      const st = store.get();
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.sel != null) {
        e.preventDefault();
        store.set({ preset: null, shapes: st.shapes.filter((x) => x.id !== st.sel), sel: null });
      }
    });
  }

  setBed(bed: Bed) { this.bed = bed; this.tintCache.clear(); this.draw(); }

  private tinted(color: string) {
    let c = this.tintCache.get(color);
    if (!c && this.bed) {
      c = document.createElement('canvas');
      c.width = this.bed.mask.width; c.height = this.bed.mask.height;
      const g = c.getContext('2d')!;
      g.drawImage(this.bed.mask, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
      this.tintCache.set(color, c);
    }
    return c!;
  }

  draw() {
    const el = this.canvas, bed = this.bed;
    const dpr = window.devicePixelRatio || 1, cw = el.clientWidth, ch = el.clientHeight;
    if (!cw || !ch || !bed) return;
    if (el.width !== Math.round(cw * dpr)) { el.width = Math.round(cw * dpr); el.height = Math.round(ch * dpr); }
    const g = this.g, st = store.get(), s = cw / WORLD_W;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#FBF9F2'; g.fillRect(0, 0, cw, ch);
    for (let i = 0; i <= WORLD_W; i++) line(g, i * s + 0.5, 0, i * s + 0.5, ch, i % 4 ? 0.07 : 0.2);
    for (let j = 0; j <= WORLD_H; j++) line(g, 0, j * s + 0.5, cw, j * s + 0.5, j % 4 ? 0.07 : 0.2);

    const k = cw / bed.mask.width;
    g.save(); g.scale(k, k);
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1.5, -1.5], [1.5, 1.5], [1.5, -1.5], [-1.5, 1.5]]) g.drawImage(this.tinted(INK), dx / k, dy / k);
    g.drawImage(this.tinted(SURFACES.find((x) => x.id === st.surface)!.color), 0, 0);
    g.restore();

    for (const sh of st.shapes) {
      const on = sh.id === st.sel;
      g.beginPath(); shapePath(g, sh, s);
      g.setLineDash(sh.op === 'add' ? [] : [7, 5]);
      g.lineWidth = on ? 3 : 1.5;
      g.strokeStyle = on ? '#EB7A3E' : sh.op === 'add' ? 'rgba(31,42,31,0.5)' : '#9A3A12';
      g.stroke();
    }
    g.setLineDash([]);
    const sel = st.shapes.find((x) => x.id === st.sel);
    if (sel) {
      const hx = (sel.x + sel.w / 2) * s, hy = (sel.y + sel.h / 2) * s;
      g.fillStyle = '#FBF9F2'; g.strokeStyle = INK; g.lineWidth = 2;
      g.fillRect(hx - 7, hy - 7, 14, 14); g.strokeRect(hx - 7, hy - 7, 14, 14);
      const label = `${sel.w} × ${sel.h} ft`;
      g.font = '600 12px Inter, system-ui, sans-serif';
      const tw = g.measureText(label).width + 14;
      const lx = clamp(sel.x * s - tw / 2, 4, cw - tw - 4), ly = clamp((sel.y - sel.h / 2) * s - 30, 4, ch - 26);
      g.fillStyle = INK; g.beginPath(); g.roundRect(lx, ly, tw, 22, 11); g.fill();
      g.fillStyle = '#FBF9F2'; g.fillText(label, lx + 7, ly + 15);
    }
    g.fillStyle = INK; g.fillRect(12, ch - 18, 4 * s, 4);
    g.font = '600 12px Inter, system-ui, sans-serif'; g.fillText('4 ft', 12, ch - 24);
  }

  private point(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * WORLD_W, y: ((e.clientY - r.top) / r.height) * WORLD_H };
  }

  private hits(s: BedShape, p: { x: number; y: number }) {
    this.hit.beginPath(); shapePath(this.hit, s, 1);
    return this.hit.isPointInPath(p.x, p.y);
  }

  private down(e: PointerEvent) {
    this.canvas.focus({ preventScroll: true });
    const p = this.point(e), st = store.get(), sel = st.shapes.find((s) => s.id === st.sel);
    if (sel && Math.abs(p.x - (sel.x + sel.w / 2)) < 0.8 && Math.abs(p.y - (sel.y + sel.h / 2)) < 0.8) {
      this.drag = { mode: 'resize', id: sel.id, ox: 0, oy: 0 };
    } else {
      const hit = [...st.shapes].reverse().find((s) => this.hits(s, p));
      if (!hit) { store.set({ sel: null }); return; }
      this.drag = { mode: 'move', id: hit.id, ox: p.x - hit.x, oy: p.y - hit.y };
      store.set({ sel: hit.id });
    }
    this.canvas.setPointerCapture(e.pointerId);
  }

  private move(e: PointerEvent) {
    const d = this.drag; if (!d) return;
    const p = this.point(e), s = store.get().shapes.find((x) => x.id === d.id); if (!s) return;
    if (d.mode === 'move') store.updateShape(d.id, { x: clamp(snapHalf(p.x - d.ox), 0, WORLD_W), y: clamp(snapHalf(p.y - d.oy), 0, WORLD_H) });
    else store.updateShape(d.id, { w: clamp(snapHalf(Math.abs(p.x - s.x) * 2), 1, WORLD_W), h: clamp(snapHalf(Math.abs(p.y - s.y) * 2), 1, WORLD_H) });
  }
}

function line(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, a: number) {
  g.strokeStyle = `rgba(31,42,31,${a})`; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
}
