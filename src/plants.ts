import * as THREE from 'three';
import { PLANTS, rng, type Plant } from './data';
import { facet, toon } from './look';

// Stand-in plants built from primitives. Each returns a Group whose origin
// sits on the ground. Swap any of these for a Blender .glb later: only
// buildPlant() needs to change.

const SCALE = 1.5; // a touch larger than life, so they read on a big bed
const geoCache = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}

const STEM = '#4F7A32', STEM_DARK = '#3A5E26', LEAF = '#5E9440';

function mesh(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, flat = false) {
  return new THREE.Mesh(g, toon(color, { flat }));
}

function stemCurve(from: THREE.Vector3, ctrl: THREE.Vector3, to: THREE.Vector3, r: number, color = STEM) {
  const curve = new THREE.QuadraticBezierCurve3(from, ctrl, to);
  return mesh(new THREE.TubeGeometry(curve, 8, r, 5, false), color);
}

function leaf(len: number, wid: number, color: THREE.ColorRepresentation) {
  const m = mesh(geo('leaf', () => new THREE.SphereGeometry(1, 10, 6)), color);
  m.scale.set(wid, wid * 0.25, len);
  return m;
}

const lighten = (hex: string, t: number) => new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), t);
const darken = (hex: string, t: number) => new THREE.Color(hex).lerp(new THREE.Color('#1E2A22'), t);

export function buildPlant(p: Plant): THREE.Group {
  const R = rng(p.id * 977 + 13);
  const def = PLANTS.find((d) => d.id === p.type)!;
  const h = def.h * p.s;
  const g = new THREE.Group();
  const col = p.color;

  switch (p.type) {
    case 'daisy': {
      const n = 3 + Math.floor(R() * 3);
      const pale = new THREE.Color(col).getHSL({ h: 0, s: 0, l: 0 }).l > 0.8;
      for (let i = 0; i < n; i++) {
        const lean = new THREE.Vector3((R() - 0.5) * 0.9, 0, (R() - 0.5) * 0.9);
        const hh = h * (0.7 + R() * 0.5);
        const tip = new THREE.Vector3(lean.x, hh, lean.z);
        g.add(stemCurve(new THREE.Vector3(lean.x * 0.1, 0, lean.z * 0.1), new THREE.Vector3(lean.x * 0.2, hh * 0.55, lean.z * 0.2), tip, 0.025));
        const head = new THREE.Group();
        head.position.copy(tip);
        head.rotation.set((R() - 0.5) * 1.1, R() * Math.PI * 2, (R() - 0.5) * 1.1);
        const r = 0.17 + R() * 0.06;
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2;
          const petal = mesh(geo('petal', () => new THREE.SphereGeometry(1, 10, 6)), col);
          petal.scale.set(r * 0.62, r * 0.14, r * 0.24);
          petal.position.set(Math.cos(a) * r * 0.65, 0, Math.sin(a) * r * 0.65);
          petal.rotation.y = -a;
          head.add(petal);
        }
        const core = mesh(geo('core', () => new THREE.SphereGeometry(1, 12, 8)), pale ? '#E8892E' : '#F4EFE6');
        core.scale.set(r * 0.3, r * 0.2, r * 0.3);
        core.position.y = r * 0.06;
        head.add(core);
        g.add(head);
      }
      g.add(leaf(0.35, 0.09, LEAF).translateY(0.05).rotateY(0.6));
      break;
    }
    case 'tulip': {
      g.add(stemCurve(new THREE.Vector3(), new THREE.Vector3(0.05, h * 0.5, 0), new THREE.Vector3(0, h, 0), 0.03));
      const cup = mesh(geo('tulip', () => new THREE.LatheGeometry(
        [[0, 0], [0.1, 0.02], [0.16, 0.12], [0.16, 0.24], [0.11, 0.34]].map(([x, y]) => new THREE.Vector2(x, y)), 10)), col);
      cup.position.y = h - 0.05;
      g.add(cup);
      const l1 = leaf(0.5, 0.12, LEAF); l1.position.set(0.08, 0.3, 0); l1.rotation.set(-1.1, 0.3, 0); g.add(l1);
      const l2 = leaf(0.45, 0.11, STEM_DARK); l2.position.set(-0.08, 0.28, 0); l2.rotation.set(-1.2, 2.6, 0); g.add(l2);
      break;
    }
    case 'lavender': {
      for (let s = 0; s < 4; s++) {
        const lx = (R() - 0.5) * 0.4, lz = (R() - 0.5) * 0.4, hh = h * (0.75 + R() * 0.35);
        g.add(stemCurve(new THREE.Vector3(lx * 0.3, 0, lz * 0.3), new THREE.Vector3(lx * 0.5, hh * 0.5, lz * 0.5), new THREE.Vector3(lx, hh, lz), 0.018, STEM_DARK));
        for (let k = 0; k < 7; k++) {
          const bud = mesh(geo('bud', () => new THREE.SphereGeometry(1, 8, 6)), k % 2 ? col : lighten(col, 0.2));
          const r = 0.06 * (1 - k * 0.07);
          bud.scale.set(r, r * 1.3, r);
          bud.position.set(lx, hh - k * 0.09, lz);
          g.add(bud);
        }
      }
      break;
    }
    case 'sunflower': {
      g.add(stemCurve(new THREE.Vector3(), new THREE.Vector3(0.1, h * 0.5, 0), new THREE.Vector3(0, h, 0.1), 0.05));
      const l1 = leaf(0.45, 0.18, LEAF); l1.position.set(0.2, h * 0.45, 0); l1.rotation.set(0, Math.PI / 2, -0.4); g.add(l1);
      const l2 = leaf(0.4, 0.16, STEM_DARK); l2.position.set(-0.2, h * 0.3, 0); l2.rotation.set(0, Math.PI / 2, 0.4); g.add(l2);
      const head = new THREE.Group();
      head.position.set(0, h, 0.1);
      head.rotation.x = 1.1;
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        const petal = mesh(geo('petal', () => new THREE.SphereGeometry(1, 10, 6)), col);
        petal.scale.set(0.2, 0.04, 0.07);
        petal.position.set(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3);
        petal.rotation.y = -a;
        head.add(petal);
      }
      const disc = mesh(geo('disc', () => new THREE.CylinderGeometry(0.17, 0.17, 0.08, 16)), '#5A361C');
      head.add(disc);
      g.add(head);
      break;
    }
    case 'shrub': {
      const blobs = 5;
      for (let i = 0; i < blobs; i++) {
        const r = h * (0.35 + R() * 0.2);
        const b = mesh(geo('blob', () => facet(new THREE.IcosahedronGeometry(1, 1))), i % 2 ? col : lighten(col, 0.15), true);
        b.scale.setScalar(r);
        b.position.set((R() - 0.5) * h * 0.8, r * 0.8 + R() * h * 0.3, (R() - 0.5) * h * 0.8);
        g.add(b);
      }
      break;
    }
    case 'tree':
    case 'willow': {
      const willow = p.type === 'willow';
      const trunk = mesh(geo('trunk', () => facet(new THREE.CylinderGeometry(0.12, 0.28, 1, 7))), '#6A4128', true);
      trunk.scale.set(1, h * 0.75, 1);
      trunk.position.y = h * 0.375;
      g.add(trunk);
      for (const dir of [-1, 1]) {
        g.add(stemCurve(new THREE.Vector3(0, h * 0.5, 0), new THREE.Vector3(dir * 0.3, h * 0.65, 0), new THREE.Vector3(dir * 0.8, h * 0.78, (R() - 0.5) * 0.6), 0.07, '#6A4128'));
      }
      const canopyY = h * 0.85, r0 = willow ? h * 0.42 : h * 0.38;
      const tones = [darken(col, 0.3), new THREE.Color(col), lighten(col, 0.25)];
      for (let i = 0; i < 10; i++) {
        const r = r0 * (0.45 + R() * 0.3);
        const b = mesh(geo('blob', () => facet(new THREE.IcosahedronGeometry(1, 1))), tones[i % 3], true);
        b.scale.set(r, r * (willow ? 0.6 : 0.85), r);
        b.position.set((R() - 0.5) * r0 * 1.6, canopyY + (R() - 0.3) * r0 * 0.6, (R() - 0.5) * r0 * 1.6);
        g.add(b);
      }
      if (willow) {
        // hanging strands of little leaves, all in one instanced mesh
        const strands = 26, per = 14;
        const leaves = new THREE.InstancedMesh(geo('leaf', () => new THREE.SphereGeometry(1, 10, 6)), toon('#ffffff'), strands * per);
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
        let n = 0;
        for (let s = 0; s < strands; s++) {
          const a = R() * Math.PI * 2, rr = r0 * (0.6 + R() * 0.55);
          const x0 = Math.cos(a) * rr, z0 = Math.sin(a) * rr, len = h * (0.45 + R() * 0.3);
          for (let k = 0; k < per; k++) {
            const t = k / (per - 1);
            q.setFromEuler(e.set(0.3 + R() * 0.4, a, (R() - 0.5) * 0.6));
            m.compose(new THREE.Vector3(x0 * (1 + t * 0.08), canopyY - t * len, z0 * (1 + t * 0.08)), q, new THREE.Vector3(0.05, 0.12, 0.02));
            leaves.setMatrixAt(n, m);
            leaves.setColorAt(n++, tones[(k + s) % 3]);
          }
        }
        g.add(leaves);
      }
      break;
    }
    case 'monstera': {
      const n = 4 + Math.floor(R() * 2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + R() * 0.5, out = 0.35 + R() * 0.25, hh = h * (0.55 + R() * 0.35);
        const tip = new THREE.Vector3(Math.cos(a) * out, hh, Math.sin(a) * out);
        g.add(stemCurve(new THREE.Vector3(), new THREE.Vector3(Math.cos(a) * out * 0.2, hh * 0.7, Math.sin(a) * out * 0.2), tip, 0.025, STEM_DARK));
        const lf = new THREE.Mesh(geo('monstera', monsteraLeaf), toon(i % 2 ? col : lighten(col, 0.12), { double: true }));
        lf.position.copy(tip);
        lf.rotation.set(-0.9 - R() * 0.4, -a + Math.PI / 2, 0, 'YXZ');
        lf.scale.setScalar(0.55 + R() * 0.2);
        g.add(lf);
      }
      break;
    }
    case 'tuft': {
      const inst = new THREE.InstancedMesh(geo('blade', bladeGeo), toon('#ffffff', { double: true }), 16);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      const tones = [darken(col, 0.3), new THREE.Color(col), lighten(col, 0.25)];
      for (let i = 0; i < 16; i++) {
        const dir = new THREE.Vector3((R() - 0.5) * 1.1, 1, (R() - 0.5) * 1.1).normalize();
        q.setFromUnitVectors(up, dir);
        const len = h * (0.5 + R() * 0.6);
        m.compose(new THREE.Vector3((R() - 0.5) * 0.15, 0, (R() - 0.5) * 0.15), q, new THREE.Vector3(len * 1.4, len, len));
        inst.setMatrixAt(i, m);
        inst.setColorAt(i, tones[i % 3]);
      }
      g.add(inst);
      break;
    }
    case 'rock': {
      const rock = mesh(rockGeo(p.id), col, true);
      const w = h * (0.8 + R() * 0.5);
      rock.scale.set(w, h * 0.7, w * (0.7 + R() * 0.3));
      rock.position.y = h * 0.3;
      g.add(rock);
      const moss = mesh(rockGeo(p.id), '#A9C94A', true);
      moss.scale.set(w * 0.86, h * 0.3, w * (0.62 + R() * 0.2));
      moss.position.y = h * 0.62;
      g.add(moss);
      for (let k = 0; k < 3; k++) {
        const pb = mesh(geo('pebble', () => facet(new THREE.DodecahedronGeometry(1, 0))), darken(col, 0.15), true);
        pb.scale.setScalar(0.06 + R() * 0.07);
        const a = R() * Math.PI * 2;
        pb.position.set(Math.cos(a) * w * 0.95, 0.04, Math.sin(a) * w * 0.95);
        g.add(pb);
      }
      break;
    }
  }
  g.scale.multiplyScalar(SCALE);
  g.rotation.y = R() * Math.PI * 2;
  g.userData.plantId = p.id;
  g.traverse((o) => { o.userData.plantId = p.id; });
  return g;
}

function bladeGeo() {
  const w = 0.05;
  const v = [-w, 0, 0, w, 0, 0, -w * 0.6, 0.5, 0.05, w * 0.6, 0.5, 0.05, 0, 1, 0.18];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  g.computeVertexNormals();
  return g;
}

/** A heart-ish leaf with notches cut in from both edges. Lies flat, tip along -Z. */
function monsteraLeaf() {
  const s = new THREE.Shape();
  const pts: [number, number][] = [];
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI * 2;
    let x = Math.sin(t) * 0.5, y = -Math.cos(t) * 0.55 - 0.45;
    if (Math.abs(x) > 0.15) {
      const band = Math.floor(((y + 1) / 1) * 4);
      if (band >= 1 && band <= 3 && i % 3 === 0) { x *= 0.55; y += 0.02; }
    }
    pts.push([x, y]);
  }
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  const g = new THREE.ShapeGeometry(s, 2);
  g.rotateX(-Math.PI / 2);
  return g;
}

const rockGeos = new Map<number, THREE.BufferGeometry>();
function rockGeo(seed: number) {
  let g = rockGeos.get(seed);
  if (g) return g;
  const R = rng(seed * 31 + 5);
  g = new THREE.DodecahedronGeometry(1, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const jitter = new Map<string, number>(); // same corner, same push, so faces stay joined
  for (let i = 0; i < pos.count; i++) {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!jitter.has(key)) jitter.set(key, 0.8 + R() * 0.35);
    const k = jitter.get(key)!;
    pos.setXYZ(i, pos.getX(i) * k, Math.max(-0.6, pos.getY(i)) * k, pos.getZ(i) * k);
  }
  g = facet(g);
  rockGeos.set(seed, g);
  return g;
}
