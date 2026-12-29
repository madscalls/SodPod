import './style.css';
import { buildBed, type Bed } from './bedMask';
import { PLANTS, PRESETS, SURFACES, SWATCHES, WORLD_H, WORLD_W, clamp, rng, shapeName, type Plant, type ShapeKind, type ShapeOp } from './data';
import { PlanEditor } from './editor';
import { Garden3D } from './scene';
import * as store from './store';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

let bed: Bed = buildBed(store.get().shapes);
const editor = new PlanEditor($<HTMLCanvasElement>('#editor'));
editor.setBed(bed);
const garden = new Garden3D($('#view'));
let gardenDirty = true; // the 3D block needs rebuilding next time it's shown
let firstShow = true;

// ---------------------------------------------------------------------------
// Planting

let seed = 1;
function newPlant(x: number, y: number, R: () => number): Plant {
  const s = store.get();
  return { id: store.newId(), type: s.plantType, color: s.plantColor, x, y, s: 0.85 + R() * 0.3 };
}
const tooClose = (plants: Plant[], x: number, y: number, d: number) => plants.some((p) => Math.hypot(p.x - x, p.y - y) < d);

function plantAround(x: number, y: number) {
  const s = store.get(), R = rng(seed++), n = s.count, rad = n === 1 ? 0 : Math.sqrt(n) * 0.7;
  const added: Plant[] = [];
  for (let tries = 0; added.length < n && tries < n * 60; tries++) {
    const a = R() * Math.PI * 2, d = rad * Math.sqrt(R());
    const px = n === 1 ? x : x + Math.cos(a) * d, py = n === 1 ? y : y + Math.sin(a) * d;
    if (!bed.inside(px, py) || (n > 1 && tooClose([...s.plants, ...added], px, py, 0.5))) continue;
    added.push(newPlant(px, py, R));
  }
  store.set({ plants: [...s.plants, ...added], undo: null });
}

function scatter() {
  const s = store.get(), R = rng(seed++), b = bed.bbox, added: Plant[] = [];
  for (let tries = 0; added.length < s.count && tries < s.count * 200; tries++) {
    const x = b.minX + R() * (b.maxX - b.minX), y = b.minY + R() * (b.maxY - b.minY);
    if (!bed.inside(x, y) || tooClose([...s.plants, ...added], x, y, 0.6)) continue;
    added.push(newPlant(x, y, R));
  }
  store.set({ plants: [...s.plants, ...added], undo: null });
}

function pull() {
  const plants = [...store.get().plants];
  for (let i = 0; i < store.get().count && plants.length; i++) plants.splice(Math.floor(Math.random() * plants.length), 1);
  store.set({ plants, undo: null });
}

garden.onPlantAt = (x, y) => plantAround(x, y);
garden.onRemove = (id) => {
  const s = store.get();
  if (s.plants.some((p) => p.id === id)) store.set({ plants: s.plants.filter((p) => p.id !== id), undo: null });
};
garden.onMove = (id, x, y) => {
  if (!bed.inside(x, y)) return;
  store.set((s) => ({ plants: s.plants.map((p) => (p.id === id ? { ...p, x, y } : p)) }));
};

// ---------------------------------------------------------------------------
// Panels

const ICON = (d: string) => `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const TOOLS: { id: store.State['tool']; label: string; tip: string; icon: string }[] = [
  { id: 'view', label: 'View', tip: 'Drag to spin the garden, scroll to zoom.', icon: ICON('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>') },
  { id: 'plant', label: 'Plant', tip: 'Click or drag across the bed to plant. Right-drag to spin.', icon: ICON('<path d="M12 21v-8"/><path d="M12 13c-4 0-6-3-6-6 4 0 6 2 6 6z"/><path d="M12 11c0-4 2-6 6-6 0 4-2 6-6 6z"/>') },
  { id: 'move', label: 'Move', tip: 'Drag a plant to a new spot. Right-drag to spin.', icon: ICON('<path d="M12 3v18M3 12h18"/><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>') },
  { id: 'remove', label: 'Remove', tip: 'Click a plant, or drag over several, to pull them. Right-drag to spin.', icon: ICON('<path d="M5 6h14"/><path d="M8 6V4h8v2"/><path d="M6.5 6l1 14h9l1-14"/>') },
];
const GROUPS = ['Flowers', 'Foliage', 'Trees', 'Accents'] as const;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const pressed = (b: boolean) => `aria-pressed="${b}"`;

function renderShapePanel() {
  const s = store.get(), sel = s.shapes.find((x) => x.id === s.sel);
  const panel = $('#shape-panel');
  if (panel.contains(document.activeElement) && (document.activeElement as HTMLElement).tagName === 'INPUT') {
    // keep the field being typed in; just refresh the list labels
    panel.querySelectorAll<HTMLElement>('[data-shape-label]').forEach((el) => {
      const sh = s.shapes.find((x) => x.id === Number(el.dataset.shapeLabel));
      if (sh) el.textContent = `${s.shapes.indexOf(sh) + 1}. ${shapeName(sh)} · ${sh.w} × ${sh.h} ft`;
    });
    return;
  }
  const rMax = sel ? Math.min(sel.w, sel.h) / 2 : 0, r = sel ? Math.min(sel.r, rMax) : 0;
  panel.innerHTML = `
    <section class="card">
      <h2>Start from a shape</h2>
      <div class="grid3">${PRESETS.map((p) => `
        <button type="button" class="chip tall" data-action="preset" data-id="${p.id}" ${pressed(s.preset === p.id)}>
          <svg width="28" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="${p.icon}" fill="#8CC66A" fill-rule="evenodd" stroke="#1F2A1F" stroke-width="1.8" stroke-linejoin="round"/></svg>
          <span>${p.label}</span></button>`).join('')}
      </div>
    </section>
    <section class="card">
      <div class="row"><h2>Build it up</h2><span class="muted">Later shapes win</span></div>
      <div class="grid2">
        <button type="button" class="btn" data-action="add" data-t="rect" data-op="add">+ Rectangle</button>
        <button type="button" class="btn" data-action="add" data-t="ellipse" data-op="add">+ Circle</button>
        <button type="button" class="btn cut" data-action="add" data-t="rect" data-op="subtract">− Cut rectangle</button>
        <button type="button" class="btn cut" data-action="add" data-t="ellipse" data-op="subtract">− Cut circle</button>
      </div>
      <ul class="shape-list">${s.shapes.map((sh, i) => `
        <li><button type="button" data-action="select" data-id="${sh.id}" ${pressed(sh.id === s.sel)}>
          <span data-shape-label="${sh.id}">${i + 1}. ${shapeName(sh)} · ${sh.w} × ${sh.h} ft</span>
          <span class="tag ${sh.op === 'add' ? 'add' : 'cut'}">${sh.op === 'add' ? 'adds' : 'cuts'}</span></button>
          <button type="button" class="x" data-action="del" data-id="${sh.id}" aria-label="Remove shape ${i + 1}" title="Remove shape">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></li>`).join('')}
      </ul>
      <p class="muted" style="margin:0">${sel ? 'Press Delete to remove the selected shape.' : 'Click a shape in the list or on the grid to edit it.'}</p>
    </section>
    ${sel ? `
    <section class="card">
      <h2>${shapeName(sel)}</h2>
      <div class="grid2">
        <label class="field">Width (ft)<input type="number" min="1" max="${WORLD_W}" step="0.5" value="${sel.w}" data-field="w"></label>
        <label class="field">Depth (ft)<input type="number" min="1" max="${WORLD_H}" step="0.5" value="${sel.h}" data-field="h"></label>
      </div>
      ${sel.t === 'rect' ? `<label class="field">Round the corners · ${Math.round(r * 100) / 100} ft
        <input type="range" min="0" max="${rMax}" step="0.25" value="${r}" data-field="r"></label>` : ''}
      <div class="grid2">
        <button type="button" class="btn" data-action="op" data-op="add" ${pressed(sel.op === 'add')} style="${sel.op === 'add' ? 'background:var(--add);box-shadow:none' : ''}">Adds space</button>
        <button type="button" class="btn" data-action="op" data-op="subtract" ${pressed(sel.op !== 'add')} style="${sel.op !== 'add' ? 'background:var(--cut);box-shadow:none' : ''}">Cuts space</button>
        <button type="button" class="btn" data-action="dup">Duplicate</button>
        <button type="button" class="btn danger" data-action="del">Remove shape</button>
      </div>
    </section>` : ''}
    <section class="card">
      <h2>Surface</h2>
      <div class="grid2">${SURFACES.map((sf) => `
        <button type="button" class="chip" data-action="surface" data-id="${sf.id}" ${pressed(s.surface === sf.id)}>
          <span class="dot" style="background:${sf.color}"></span>${sf.label}</button>`).join('')}
      </div>
    </section>`;
}

function renderPlantPanel() {
  const s = store.get(), counts = new Map<string, number>();
  s.plants.forEach((p) => counts.set(p.type, (counts.get(p.type) || 0) + 1));
  const panel = $('#plant-panel');
  if (panel.contains(document.activeElement) && (document.activeElement as HTMLInputElement).type === 'range') {
    // don't rebuild under a slider mid-drag
    const lbl = panel.querySelector('[data-count-label]');
    if (lbl) lbl.textContent = s.count === 1 ? 'Plant one at a time' : `Plant ${s.count} per click`;
    panel.querySelectorAll('[data-count]').forEach((el) => (el.textContent = String(s.count)));
    return;
  }
  panel.innerHTML = `
    <section class="card">
      <div class="tools" role="group" aria-label="Tool">${TOOLS.map((t) => `
        <button type="button" data-action="tool" data-id="${t.id}" ${pressed(s.tool === t.id)} title="${t.tip}">${t.icon}<span>${t.label}</span></button>`).join('')}
      </div>
      <p class="muted" style="margin:0">${TOOLS.find((t) => t.id === s.tool)!.tip}</p>
      <h2>What to plant</h2>
      ${GROUPS.map((grp) => `
      <div class="group-label">${grp}</div>
      <div class="grid3">${PLANTS.filter((p) => p.group === grp).map((p) => `
        <button type="button" class="chip" data-action="type" data-id="${p.id}" ${pressed(s.plantType === p.id)}>${p.label}</button>`).join('')}
      </div>`).join('')}
      <div class="swatches" role="group" aria-label="Colour">${SWATCHES.map((c) => `
        <button type="button" class="swatch" data-action="color" data-id="${c.color}" aria-label="${c.name}" ${pressed(s.plantColor === c.color)} style="background:${c.color}"></button>`).join('')}
      </div>
      <label class="field" style="color:var(--ink);font-size:13px"><span data-count-label>${s.count === 1 ? 'Plant one at a time' : `Plant ${s.count} per click`}</span>
        <input type="range" min="1" max="30" step="1" value="${s.count}" data-field="count"></label>
      <div class="grid2">
        <button type="button" class="btn primary" data-action="scatter">Scatter <span data-count>${s.count}</span></button>
        <button type="button" class="btn" data-action="pull">Pull <span data-count>${s.count}</span></button>
      </div>
    </section>
    <section class="card">
      <h2>View</h2>
      <div class="grid2">
        <button type="button" class="btn" data-action="spin" ${pressed(s.autoSpin)}>Auto-spin</button>
        <button type="button" class="btn" data-action="reset-view">Reset view</button>
      </div>
      <p class="muted" style="margin:0">Drag to orbit, scroll or pinch to zoom.</p>
    </section>
    <section class="card">
      <div class="row"><h2>In the bed</h2><strong>${s.plants.length === 1 ? '1 plant' : `${s.plants.length} plants`}</strong></div>
      ${s.plants.length ? `<ul class="counts">${PLANTS.filter((p) => counts.get(p.id)).map((p) => `<li><span>${p.label}</span><strong>${counts.get(p.id)}</strong></li>`).join('')}</ul>`
        : '<p class="muted" style="margin:0">Nothing planted yet. Click the bed or scatter a handful.</p>'}
      <button type="button" class="btn" data-action="go-shape">← Reshape the bed</button>
    </section>`;
}

function renderChrome() {
  const s = store.get();
  $('#tab-shape').setAttribute('aria-pressed', String(s.screen === 'shape'));
  $('#tab-plant').setAttribute('aria-pressed', String(s.screen === 'plant'));
  $('#shape-screen').hidden = s.screen !== 'shape';
  $('#plant-screen').hidden = s.screen !== 'plant';
  $('#area').textContent = `${Math.round(bed.area)} sq ft`;
  $('#mulch').textContent = `≈ ${Math.round((bed.area * 0.25 / 27) * 10) / 10} cu yd of mulch at 3 in deep · drag a shape to move it, its corner square to resize`;
  $('#night-btn').innerHTML = s.night
    ? '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#1F2A1F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg><span>Night</span>'
    : '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#1F2A1F" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg><span>Day</span>';
  $('#night-btn').setAttribute('aria-label', s.night ? 'Switch to day' : 'Switch to night');
  $('#undo-btn').hidden = !s.undo;
  $('#hint').textContent = {
    view: 'Drag to spin · scroll to zoom',
    plant: 'Click or drag to plant · right-drag to spin',
    move: 'Drag a plant to move it · right-drag to spin',
    remove: 'Click or drag over plants to pull them · right-drag to spin',
  }[s.tool];
}

// ---------------------------------------------------------------------------
// Wiring

document.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!btn) return;
  const s = store.get(), id = btn.dataset.id!, sel = s.shapes.find((x) => x.id === s.sel);
  switch (btn.dataset.action) {
    case 'go-shape': store.set({ screen: 'shape' }); break;
    case 'go-plant': store.set({ screen: 'plant', sel: null }); break;
    case 'preset': store.set({ preset: id, shapes: store.withIds(PRESETS.find((p) => p.id === id)!.shapes), sel: null }); break;
    case 'add': {
      const t = btn.dataset.t as ShapeKind, op = btn.dataset.op as ShapeOp;
      const [sh] = store.withIds([{ t, op, x: 16, y: 12, w: t === 'rect' ? 6 : 5, h: t === 'rect' ? 4 : 5, r: 0 }]);
      store.set({ preset: null, shapes: [...s.shapes, sh], sel: sh.id });
      break;
    }
    case 'select': store.set({ sel: Number(id) }); break;
    case 'op': if (sel) store.updateShape(sel.id, { op: btn.dataset.op as ShapeOp }); break;
    case 'dup': if (sel) {
      const [c] = store.withIds([{ ...sel, x: clamp(sel.x + 2, 0, WORLD_W), y: clamp(sel.y + 2, 0, WORLD_H) }]);
      store.set({ preset: null, shapes: [...s.shapes, c], sel: c.id });
    } break;
    case 'del': {
      const target = id ? Number(id) : sel?.id;
      if (target != null) store.set({ preset: null, shapes: s.shapes.filter((x) => x.id !== target), sel: s.sel === target ? null : s.sel });
      break;
    }
    case 'surface': store.set({ surface: id as typeof s.surface }); break;
    case 'tool': store.set({ tool: id as store.State['tool'] }); break;
    case 'type': store.set({ plantType: id as Plant['type'], plantColor: PLANTS.find((p) => p.id === id)!.color, tool: 'plant' }); break;
    case 'color': store.set({ plantColor: id }); break;
    case 'scatter': scatter(); break;
    case 'pull': pull(); break;
    case 'toggle-night': store.set({ night: !s.night }); break;
    case 'trash': if (s.plants.length) store.set({ undo: s.plants, plants: [] }); break;
    case 'undo': if (s.undo) store.set({ plants: s.undo.filter((p) => bed.inside(p.x, p.y)), undo: null }); break;
    case 'spin': store.set({ autoSpin: !s.autoSpin }); break;
    case 'reset-view': garden.fitCamera(bed); store.set({ autoSpin: false }); break;
  }
});

document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement, field = el.dataset.field;
  if (!field) return;
  const s = store.get(), v = parseFloat(el.value);
  if (field === 'count') { store.set({ count: clamp(Math.round(v) || 1, 1, 30) }); return; }
  if (s.sel == null || !isFinite(v)) return;
  if (field === 'r') store.updateShape(s.sel, { r: Math.max(0, v) });
  else if (v >= 1) store.updateShape(s.sel, { [field]: clamp(v, 1, field === 'w' ? WORLD_W : WORLD_H) });
});
document.addEventListener('change', () => renderShapePanel());

store.subscribe((s, prev) => {
  if (s.shapes !== prev.shapes) {
    bed = buildBed(s.shapes);
    editor.setBed(bed);
    gardenDirty = true;
    const kept = s.plants.filter((p) => bed.inside(p.x, p.y));
    if (kept.length !== s.plants.length) { store.set({ plants: kept }); return; }
  }
  if (s.surface !== prev.surface) gardenDirty = true;
  if (s.sel !== prev.sel || s.surface !== prev.surface) editor.draw();
  if (s.screen === 'plant') {
    garden.setActive(true);
    if (gardenDirty) { garden.setBed(bed, s.surface, s.plants, firstShow || s.shapes !== prev.shapes || prev.screen !== 'plant'); gardenDirty = false; firstShow = false; }
    else if (s.plants !== prev.plants) garden.syncPlants(s.plants);
  } else garden.setActive(false);
  if (s.night !== prev.night) garden.setNight(s.night);
  if (s.autoSpin !== prev.autoSpin) garden.setAutoSpin(s.autoSpin);
  if (s.tool !== prev.tool) garden.setTool(s.tool);
  if (s.count !== prev.count) garden.setBrush(s.count);
  renderChrome();
  renderShapePanel();
  renderPlantPanel();
});

renderChrome();
renderShapePanel();
renderPlantPanel();
