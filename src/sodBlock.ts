import * as THREE from 'three';
import { PX, type Bed } from './bedMask';
import { SURFACES, WORLD_H, WORLD_W, clamp, rng, type SurfaceId } from './data';
import { PALETTE, clay, facet } from './look';

export interface SodBlock {
  group: THREE.Group;
  top: THREE.Mesh;
  depth: number;
  /** Plan feet -> world position on top of the bed. */
  toWorld: (x: number, y: number) => THREE.Vector3;
  /** World point -> plan feet. */
  toPlan: (p: THREE.Vector3) => { x: number; y: number };
  dispose: () => void;
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Builds the bed as a chunk of sod: a textured top, lumpy soil walls,
 * grass hanging over the edge, a few tufts on the walls and crumbs on the floor.
 */
export function buildSodBlock(bed: Bed, surface: SurfaceId, floorColor: string): SodBlock {
  const group = new THREE.Group();
  const c = bed.centroid;
  const diag = Math.hypot(bed.bbox.maxX - bed.bbox.minX, bed.bbox.maxY - bed.bbox.minY);
  const D = clamp(diag * 0.17, 2, 4.5);
  const toWorld = (x: number, y: number) => new THREE.Vector3(x - c.x, 0, y - c.y);
  const toPlan = (p: THREE.Vector3) => ({ x: p.x + c.x, y: p.z + c.y });
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

  // ---- top surface ----------------------------------------------------------
  const outers = bed.loops.filter((l) => !l.hole), holes = bed.loops.filter((l) => l.hole);
  const tex = track(surfaceTexture(surface));
  const topMat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  const shapes = outers.map((l) => {
    const s = new THREE.Shape(l.pts.map((p) => new THREE.Vector2(p.x - c.x, -(p.y - c.y))));
    for (const h of holes) if (pointInPoly(h.pts[0], l.pts)) s.holes.push(new THREE.Path(h.pts.map((p) => new THREE.Vector2(p.x - c.x, -(p.y - c.y)))));
    return s;
  });
  const topGeo = track(new THREE.ShapeGeometry(shapes, 4));
  topGeo.rotateX(-Math.PI / 2);
  const top = new THREE.Mesh(topGeo, topMat);
  top.name = 'bed-top';
  top.receiveShadow = true;
  group.add(top);

  // ---- lumpy soil walls -----------------------------------------------------
  const wallGeos: THREE.BufferGeometry[] = [];
  const edgeSamples: { p: THREE.Vector3; n: THREE.Vector3; l: number }[] = [];
  const soil = PALETTE.soil.map((h) => new THREE.Color(h));
  const ROWS = 9;
  for (const loop of bed.loops) {
    const pts = resample(loop.pts, 0.18);
    const N = pts.length;
    if (N < 3) continue;
    const normals = pts.map((p, i) => {
      const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N];
      let nx = b.y - a.y, ny = -(b.x - a.x);
      const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
      if (bed.inside(p.x + nx * 0.3, p.y + ny * 0.3)) { nx = -nx; ny = -ny; }
      return { x: nx, y: ny };
    });
    let s = 0;
    const lumps = pts.map((p, i) => {
      if (i) s += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
      const l = Math.sin(s * 1.7) * 0.6 + Math.sin(s * 3.9 + 1.3) * 0.4;
      return Math.sign(l) * Math.pow(Math.abs(l), 0.6);
    });
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    for (let i = 0; i < N; i++) {
      const p = pts[i], n = normals[i], l = lumps[i];
      for (let r = 0; r <= ROWS; r++) {
        const h = r / ROWS;
        const bulge = (0.1 + 0.13 * l) * Math.sin(Math.PI * (0.1 + 0.85 * h)) + (r === 0 ? 0 : 0.04);
        const bottom = r === ROWS ? 0.06 * (1 - l) : 0;
        pos.push(p.x - c.x + n.x * (bulge - bottom), -h * D * (1 + 0.03 * l), p.y - c.y + n.y * (bulge - bottom));
        const tone = soil[1].clone().lerp(soil[2], clamp(0.35 + l * 0.45, 0, 1)).lerp(soil[0], Math.pow(h, 1.6) * 0.65);
        if (h < 0.1) tone.lerp(soil[0], 0.55);
        col.push(tone.r, tone.g, tone.b);
      }
      if (i % 2 === 0) edgeSamples.push({ p: toWorld(p.x, p.y), n: new THREE.Vector3(n.x, 0, n.y), l });
    }
    // winding so faces point outward
    const t0 = { x: pts[1].x - pts[0].x, y: pts[1].y - pts[0].y };
    const flip = t0.y * normals[0].x - t0.x * normals[0].y < 0;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      for (let r = 0; r < ROWS; r++) {
        const a = i * (ROWS + 1) + r, b = j * (ROWS + 1) + r, a2 = a + 1, b2 = b + 1;
        if (flip) idx.push(a, a2, b, b, a2, b2); else idx.push(a, b, a2, b, b2, a2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    wallGeos.push(geo);
  }
  const wallMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  for (const g of wallGeos) { track(g); const w = new THREE.Mesh(g, wallMat); w.receiveShadow = true; w.castShadow = true; group.add(w); }

  // ---- blades: hanging over the edge, fuzz on top, tufts on the walls ------
  const R = rng(7);
  const greens = PALETTE.greens.map((h) => new THREE.Color(h));
  const blades: { pos: THREE.Vector3; dir: THREE.Vector3; len: number; spin: number; color: THREE.Color }[] = [];
  const grass = surface === 'grass';
  if (grass) {
    for (const e of edgeSamples) {
      for (let k = 0; k < 4; k++) {
        const a = THREE.MathUtils.degToRad(35 + R() * 115); // from upright to hanging down
        const side = new THREE.Vector3(-e.n.z, 0, e.n.x).multiplyScalar((R() - 0.5) * 0.6);
        const dir = e.n.clone().multiplyScalar(Math.sin(a)).addScaledVector(UP, Math.cos(a)).add(side).normalize();
        blades.push({ pos: e.p.clone().addScaledVector(e.n, 0.05).setY(0.02), dir, len: 0.35 + R() * 0.55, spin: R() * Math.PI, color: greens[Math.floor(R() * 4)] });
      }
    }
    const fuzz = Math.min(9000, Math.round(bed.area * 22));
    for (let i = 0, tries = 0; i < fuzz && tries < fuzz * 4; tries++) {
      const x = bed.bbox.minX + R() * (bed.bbox.maxX - bed.bbox.minX), y = bed.bbox.minY + R() * (bed.bbox.maxY - bed.bbox.minY);
      if (!bed.inside(x, y)) continue;
      i++;
      const dir = new THREE.Vector3((R() - 0.5) * 0.7, 1, (R() - 0.5) * 0.7).normalize();
      blades.push({ pos: toWorld(x, y), dir, len: 0.18 + R() * 0.3, spin: R() * Math.PI, color: greens[1 + Math.floor(R() * 3)] });
    }
  }
  for (let t = 0; t < Math.max(4, Math.round(edgeSamples.length / 25)) && edgeSamples.length; t++) {
    const e = edgeSamples[Math.floor(R() * edgeSamples.length)], y = -D * (0.3 + R() * 0.45);
    for (let k = 0; k < 9; k++) {
      const dir = e.n.clone().multiplyScalar(0.4 + R() * 0.6).addScaledVector(UP, 0.6 + R() * 0.6)
        .add(new THREE.Vector3(-e.n.z, 0, e.n.x).multiplyScalar((R() - 0.5) * 1.2)).normalize();
      blades.push({ pos: e.p.clone().addScaledVector(e.n, 0.22).setY(y), dir, len: 0.4 + R() * 0.5, spin: R() * Math.PI, color: greens[Math.floor(R() * 4)] });
    }
  }
  if (blades.length) {
    const bladeGeo = track(makeBladeGeometry());
    const bladeMat = track(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, side: THREE.DoubleSide }));
    const inst = new THREE.InstancedMesh(bladeGeo, bladeMat, blades.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), sc = new THREE.Vector3();
    blades.forEach((b, i) => {
      q.setFromUnitVectors(UP, b.dir);
      q2.setFromAxisAngle(UP, b.spin);
      q.multiply(q2);
      sc.set(b.len, b.len, b.len);
      m.compose(b.pos, q, sc);
      inst.setMatrixAt(i, m);
      inst.setColorAt(i, b.color);
    });
    inst.raycast = () => {}; // blades never block planting clicks
    inst.receiveShadow = true;
    group.add(inst);
  }

  // ---- crumbs and pebbles on the floor --------------------------------------
  if (edgeSamples.length) {
    const crumbGeo = track(facet(new THREE.IcosahedronGeometry(1, 0)));
    const crumbs = new THREE.InstancedMesh(crumbGeo, clay(PALETTE.soil[1], { flat: true }), 70);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler();
    for (let i = 0; i < 70; i++) {
      const e = edgeSamples[Math.floor(R() * edgeSamples.length)], big = i % 7 === 0;
      const r = big ? 0.12 + R() * 0.12 : 0.03 + R() * 0.05;
      const p = e.p.clone().addScaledVector(e.n, 0.15 + Math.pow(R(), 2) * 1.6);
      p.y = -D + r * 0.4;
      q.setFromEuler(e3.set(R() * 3, R() * 3, R() * 3));
      m.compose(p, q, new THREE.Vector3(r, r * 0.7, r));
      crumbs.setMatrixAt(i, m);
    }
    crumbs.raycast = () => {};
    group.add(crumbs);
  }

  // ---- floor and a soft contact shadow --------------------------------------
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(400, 400)), track(new THREE.MeshBasicMaterial({ color: floorColor })));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -D - 0.01;
  floor.name = 'floor';
  floor.raycast = () => {};
  group.add(floor);
  // catches the sun's shadows from plants on the floor, invisible otherwise
  const catcher = new THREE.Mesh(track(new THREE.PlaneGeometry(200, 200)), track(new THREE.ShadowMaterial({ opacity: 0.18 })));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = -D + 0.005;
  catcher.receiveShadow = true;
  catcher.raycast = () => {};
  group.add(catcher);
  const shadowTex = track(shadowTexture(bed));
  const shadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(WORLD_W * 1.5, WORLD_H * 1.5)),
    track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, color: '#20262A', opacity: 0.55 })),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(WORLD_W / 2 - c.x + 0.6, -D, WORLD_H / 2 - c.y + 0.9);
  shadow.raycast = () => {};
  group.add(shadow);

  return {
    group, top, depth: D, toWorld, toPlan,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

function makeBladeGeometry() {
  // A slim, slightly curved blade, 1 unit tall, base at the origin.
  const w = 0.07;
  const v = [-w, 0, 0, w, 0, 0, -w * 0.7, 0.45, 0.04, w * 0.7, 0.45, 0.04, 0, 1, 0.14];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  g.computeVertexNormals();
  return g;
}

function surfaceTexture(id: SurfaceId) {
  const sf = SURFACES.find((s) => s.id === id)!;
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d')!;
  g.fillStyle = sf.color; g.fillRect(0, 0, S, S);
  const R = rng(11);
  // soft painterly blotches first
  for (let i = 0; i < 40; i++) {
    g.globalAlpha = 0.12;
    g.fillStyle = sf.speck[i % 2];
    g.beginPath(); g.ellipse(R() * S, R() * S, 30 + R() * 60, 20 + R() * 40, R() * 3, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  const n = id === 'grass' ? 5200 : id === 'gravel' ? 1800 : 2200;
  for (let i = 0; i < n; i++) {
    const x = R() * S, y = R() * S;
    g.fillStyle = sf.speck[i % 2];
    g.beginPath();
    if (id === 'grass') g.ellipse(x, y, 1.6 + R() * 1.2, 7 + R() * 9, (R() - 0.5) * 0.8, 0, Math.PI * 2);
    else if (id === 'gravel') g.ellipse(x, y, 3 + R() * 5, 2.5 + R() * 4, R() * 3, 0, Math.PI * 2);
    else if (id === 'mulch') g.ellipse(x, y, 6 + R() * 6, 1.8 + R() * 1.6, R() * 3, 0, Math.PI * 2);
    else g.ellipse(x, y, 4 + R() * 6, 2.5 + R() * 3.5, R() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // wrap the edges so the tile repeats without seams
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / 7, 1 / 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function shadowTexture(bed: Bed) {
  const cv = document.createElement('canvas');
  const s = 0.5; // shadow canvas is half the mask's resolution
  cv.width = WORLD_W * PX * 1.5 * s; cv.height = WORLD_H * PX * 1.5 * s;
  const g = cv.getContext('2d')!;
  g.filter = `blur(${PX * 0.9 * s}px)`;
  g.drawImage(bed.mask, WORLD_W * PX * 0.25 * s, WORLD_H * PX * 0.25 * s, WORLD_W * PX * s, WORLD_H * PX * s);
  const tex = new THREE.CanvasTexture(cv);
  return tex;
}

function resample(pts: { x: number; y: number }[], step: number) {
  const out: { x: number; y: number }[] = [];
  let carry = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let d = carry;
    while (d < len) { const t = d / len; out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); d += step; }
    carry = d - len;
  }
  return out;
}

function pointInPoly(p: { x: number; y: number }, poly: { x: number; y: number }[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
