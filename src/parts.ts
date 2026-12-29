import * as THREE from 'three';
import { clay, lighten } from './look';

// Shared building blocks for the clay plants.

export const STEM = '#5E8F45', STEM_DARK = '#4A7A38', LEAF = '#6FA35A', LEAF_DARK = '#4F8445';

const geoCache = new Map<string, THREE.BufferGeometry>();
export function geo(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}

export const mesh = (g: THREE.BufferGeometry, color: THREE.ColorRepresentation, o: Parameters<typeof clay>[1] = {}) => new THREE.Mesh(g, clay(color, o));

/** A puffy petal: a squashed sphere whose base sits at the origin and grows along +Z. */
export const petalGeo = () => geo('petal', () => new THREE.SphereGeometry(1, 16, 12).translate(0, 0, 1));
export const ballGeo = () => geo('ball', () => new THREE.SphereGeometry(1, 20, 14));

export function petal(w: number, t: number, l: number, color: THREE.ColorRepresentation) {
  const m = mesh(petalGeo(), color);
  m.scale.set(w, t, l / 2);
  return m;
}

export function tube(points: THREE.Vector3[], r: number, color: THREE.ColorRepresentation) {
  const curve = points.length === 3 ? new THREE.QuadraticBezierCurve3(points[0], points[1], points[2]) : new THREE.CatmullRomCurve3(points);
  return mesh(new THREE.TubeGeometry(curve, 10, r, 8, false), color);
}

/** A chunky clay leaf: a pointed oval with rounded (bevelled) edges, lying along +Z, gently curled. */
export function leafGeo(kind: 'oval' | 'narrow') {
  return geo('leaf-' + kind, () => {
    const s = new THREE.Shape();
    const w = kind === 'oval' ? 0.42 : 0.16;
    s.moveTo(0, 0);
    s.bezierCurveTo(w, 0.15, w, 0.7, 0, 1);
    s.bezierCurveTo(-w, 0.7, -w, 0.15, 0, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 3, curveSegments: 12 });
    curl(g, 0.25);
    g.rotateX(Math.PI / 2); // shape y -> +Z, flat side up
    g.computeVertexNormals();
    return g;
  });
}
export function leaf(kind: 'oval' | 'narrow', len: number, color: THREE.ColorRepresentation) {
  const m = mesh(leafGeo(kind), color);
  m.scale.setScalar(len);
  return m;
}

/** Bend a flat shape geometry so its tip curls up (z grows with y squared). */
export function curl(g: THREE.BufferGeometry, k: number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - k * p.getY(i) * p.getY(i));
}

/** Flower head: a ring of puffy petals around a domed centre, facing +Y. */
export function flowerHead(n: number, r: number, color: THREE.ColorRepresentation, centre: THREE.ColorRepresentation, petalW = 0.55) {
  const head = new THREE.Group();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const p = petal(r * petalW * 0.5, r * 0.2, r, k % 2 ? color : lighten(color, 0.08));
    p.position.set(Math.cos(a) * r * 0.2, 0, Math.sin(a) * r * 0.2);
    p.rotation.set(0, -a + Math.PI / 2, 0);
    p.rotateX(-0.18); // petals cup up slightly
    head.add(p);
  }
  const c = mesh(ballGeo(), centre);
  c.scale.set(r * 0.42, r * 0.28, r * 0.42);
  c.position.y = r * 0.08;
  head.add(c);
  return head;
}


/** Many small identical parts (florets, petals, buds) as one instanced mesh. */
export function cluster(g: THREE.BufferGeometry, items: { pos: THREE.Vector3; rot: THREE.Euler; scale: THREE.Vector3; color: THREE.ColorRepresentation }[]) {
  const inst = new THREE.InstancedMesh(g, clay('#ffffff'), items.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  items.forEach((it, i) => {
    m.compose(it.pos, q.setFromEuler(it.rot), it.scale);
    inst.setMatrixAt(i, m);
    inst.setColorAt(i, c.set(it.color as THREE.ColorRepresentation));
  });
  return inst;
}

/** A lathe from a list of [radius, height] pairs. */
export const lathe = (key: string, pts: [number, number][], seg = 16, phiStart = 0, phiLen = Math.PI * 2) =>
  geo(key, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg, phiStart, phiLen));
