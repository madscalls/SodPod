// Plain data for the garden. Everything on screen is rebuilt from these.

export type ShapeKind = 'rect' | 'ellipse';
export type ShapeOp = 'add' | 'subtract';

export interface BedShape {
  id: number;
  t: ShapeKind;
  x: number; // centre, feet
  y: number;
  w: number; // width, feet
  h: number; // depth, feet
  r: number; // corner radius (rect only), feet
  op: ShapeOp;
}

export interface Plant {
  id: number;
  type: PlantType;
  color: string;
  x: number; // feet, plan coordinates
  y: number;
  s: number; // size jitter
}

export type PlantType =
  | 'daisy' | 'tulip' | 'lavender' | 'sunflower' | 'shrub'
  | 'tree' | 'willow' | 'monstera' | 'tuft' | 'rock';

export type SurfaceId = 'grass' | 'mulch' | 'soil' | 'gravel';

/** The plan area the editor shows, in feet. */
export const WORLD_W = 32;
export const WORLD_H = 24;

type PresetShape = Omit<BedShape, 'id'>;

export const PRESETS: { id: string; label: string; icon: string; shapes: PresetShape[] }[] = [
  { id: 'rect', label: 'Rectangle', icon: 'M3 7h18v10H3z', shapes: [{ t: 'rect', x: 16, y: 12, w: 14, h: 10, r: 0, op: 'add' }] },
  { id: 'rounded', label: 'Rounded', icon: 'M7 6h10a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-4a4 4 0 0 1 4-4z', shapes: [{ t: 'rect', x: 16, y: 12, w: 16, h: 9, r: 3, op: 'add' }] },
  { id: 'circle', label: 'Circle', icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', shapes: [{ t: 'ellipse', x: 16, y: 12, w: 13, h: 13, r: 0, op: 'add' }] },
  { id: 'kidney', label: 'Kidney', icon: 'M4 13c0-4 3-7 5-6s2 2 3 2s1-2 3-2s5 2 5 6s-4 6-8 6s-8-2-8-6z', shapes: [{ t: 'ellipse', x: 16, y: 13, w: 20, h: 11, r: 0, op: 'add' }, { t: 'ellipse', x: 16, y: 7, w: 10, h: 5.5, r: 0, op: 'subtract' }] },
  { id: 'lshape', label: 'L-shape', icon: 'M4 4h16v6H10v10H4z', shapes: [{ t: 'rect', x: 15, y: 8, w: 18, h: 6, r: 1, op: 'add' }, { t: 'rect', x: 9, y: 13, w: 6, h: 16, r: 1, op: 'add' }] },
  { id: 'ring', label: 'Ring', icon: 'M12 4a9 8 0 1 0 0 16a9 8 0 1 0 0-16zM12 9.5a3.5 2.5 0 1 1 0 5a3.5 2.5 0 1 1 0-5z', shapes: [{ t: 'ellipse', x: 16, y: 12, w: 19, h: 15, r: 0, op: 'add' }, { t: 'ellipse', x: 16, y: 12, w: 7, h: 5, r: 0, op: 'subtract' }] },
];

export const SURFACES: { id: SurfaceId; label: string; color: string; speck: [string, string] }[] = [
  { id: 'grass', label: 'Grass', color: '#5E9E48', speck: ['#3F7E34', '#8CC66A'] },
  { id: 'mulch', label: 'Mulch', color: '#8A5A3B', speck: ['#6B4128', '#B07A52'] },
  { id: 'soil', label: 'Soil', color: '#5E4634', speck: ['#47331F', '#7A5D45'] },
  { id: 'gravel', label: 'Gravel', color: '#C3BCAB', speck: ['#9F9784', '#E6E0D2'] },
];

/** h is the plant's rough height in feet. */
export const PLANTS: { id: PlantType; label: string; h: number; color: string }[] = [
  { id: 'daisy', label: 'Daisy', h: 1.6, color: '#F7F3EA' },
  { id: 'tulip', label: 'Tulip', h: 1.4, color: '#E2574C' },
  { id: 'lavender', label: 'Lavender', h: 1.8, color: '#9B7BD4' },
  { id: 'sunflower', label: 'Sunflower', h: 3.4, color: '#F2C94C' },
  { id: 'shrub', label: 'Shrub', h: 1.4, color: '#6E9A4A' },
  { id: 'tree', label: 'Tree', h: 4, color: '#8DBA5A' },
  { id: 'willow', label: 'Willow', h: 3.8, color: '#7CC25A' },
  { id: 'monstera', label: 'Monstera', h: 1.9, color: '#3F8A5A' },
  { id: 'tuft', label: 'Tall grass', h: 1.7, color: '#8DBA5A' },
  { id: 'rock', label: 'Mossy rock', h: 1.2, color: '#8C8473' },
];

export const SWATCHES: { color: string; name: string }[] = [
  { color: '#E2574C', name: 'Poppy red' }, { color: '#F2C94C', name: 'Butter yellow' },
  { color: '#9B7BD4', name: 'Lilac' }, { color: '#F7F3EA', name: 'Cream white' },
  { color: '#EE8FB0', name: 'Pink' }, { color: '#6FA8DC', name: 'Sky blue' },
  { color: '#6E9A4A', name: 'Leaf green' }, { color: '#8DBA5A', name: 'Moss green' },
  { color: '#8C8473', name: 'Stone grey' }, { color: '#EB7A3E', name: 'Persimmon' },
];

export function shapeName(s: BedShape): string {
  if (s.t === 'ellipse') return Math.abs(s.w - s.h) < 0.01 ? 'Circle' : 'Oval';
  return s.r > 0 ? 'Rounded rectangle' : 'Rectangle';
}

/** Small seeded random, so generated things look the same every time. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const snapHalf = (v: number) => Math.round(v * 2) / 2;
