import { PRESETS, type BedShape, type Plant, type PlantType, type SurfaceId } from './data';

export interface State {
  screen: 'shape' | 'plant';
  preset: string | null;
  shapes: BedShape[];
  sel: number | null;
  surface: SurfaceId;
  night: boolean;
  tool: 'view' | 'plant' | 'move' | 'remove';
  plantType: PlantType;
  plantColor: string;
  count: number;
  autoSpin: boolean;
  plants: Plant[];
  undo: Plant[] | null;
}

let nextId = 1;
export const newId = () => nextId++;
export const withIds = (shapes: Omit<BedShape, 'id'>[]): BedShape[] => shapes.map((s) => ({ ...s, id: newId() }));

const listeners = new Set<(s: State, prev: State) => void>();

let state: State = {
  screen: 'shape',
  preset: 'kidney',
  shapes: withIds(PRESETS.find((p) => p.id === 'kidney')!.shapes),
  sel: null,
  surface: 'grass',
  night: false,
  tool: 'plant',
  plantType: 'daisy',
  plantColor: '#F7F3EA',
  count: 1,
  autoSpin: false,
  plants: [],
  undo: null,
};

export const get = () => state;

/** Shallow-merge a patch and tell every listener what changed. */
export function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  const prev = state;
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  listeners.forEach((fn) => fn(state, prev));
}

export function subscribe(fn: (s: State, prev: State) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function updateShape(id: number, patch: Partial<BedShape>) {
  set((s) => ({ preset: null, shapes: s.shapes.map((sh) => (sh.id === id ? { ...sh, ...patch } : sh)) }));
}
