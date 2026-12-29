import * as THREE from 'three';
import type { Plant } from './data';
import { darken, lighten } from './look';
import { LEAF, STEM, STEM_DARK, ballGeo, cluster, geo, lathe, leaf, mesh, petal, petalGeo, tube } from './parts';

// The second batch of flowers, from the reference board: calla, coneflower,
// lilac, freesia, daffodil, lily, lisianthus, carnation, marigold, hydrangea,
// hyacinth and lily of the valley. Same clay language as plants.ts.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const E = (x: number, y: number, z: number, o: THREE.EulerOrder = 'YXZ') => new THREE.Euler(x, y, z, o);

/** A stem rising from near the origin to `tip`, with a gentle bow. */
function stemTo(g: THREE.Group, tip: THREE.Vector3, r = 0.025, color = STEM) {
  g.add(tube([V(tip.x * 0.15, 0, tip.z * 0.15), V(tip.x * 0.35, tip.y * 0.55, tip.z * 0.35), tip], r, color));
}

/** Spread n stems around the base; returns their tips. */
function spread(R: () => number, n: number, h: number, out = 0.22, jitter = 0.35) {
  return Array.from({ length: n }, (_, i) => {
    const a = R() * Math.PI * 2, d = i === 0 ? 0.03 : out * (0.6 + R() * 0.6);
    return V(Math.cos(a) * d, h * (1 - jitter / 2 + R() * jitter), Math.sin(a) * d);
  });
}

/** A ruffled ball of thin petals: carnations and marigolds. */
function pompom(R: () => number, r: number, color: string, n: number, flatten = 0.75) {
  const items = [];
  for (let i = 0; i < n; i++) {
    const th = R() * Math.PI * 2, ph = Math.acos(1 - R() * 1.15); // upper cap only
    const dir = V(Math.sin(ph) * Math.cos(th), Math.cos(ph) * flatten, Math.sin(ph) * Math.sin(th));
    const tone = R() < 0.3 ? darken(color, 0.12) : R() < 0.5 ? lighten(color, 0.12) : new THREE.Color(color);
    items.push({ pos: dir.clone().multiplyScalar(r * 0.55), rot: E(-ph + (R() - 0.5) * 0.6, -th + Math.PI / 2, (R() - 0.5) * 0.8), scale: V(r * 0.3, r * 0.06, r * 0.28), color: tone });
  }
  return cluster(petalGeo(), items);
}

/** Small star florets packed on a cone or dome: lilac, hyacinth, hydrangea. */
function florets(R: () => number, shape: 'cone' | 'dome', size: number, height: number, color: string, n: number, petals: number) {
  const items = [];
  for (let i = 0; i < n; i++) {
    const t = R(), th = R() * Math.PI * 2;
    let centre: THREE.Vector3, normal: THREE.Vector3;
    if (shape === 'cone') {
      const rad = size * (1 - t) * (0.9 + R() * 0.2);
      centre = V(Math.cos(th) * rad, t * height, Math.sin(th) * rad);
      normal = V(Math.cos(th), 0.35, Math.sin(th)).normalize();
    } else {
      const ph = Math.acos(1 - t * 1.2);
      normal = V(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
      centre = normal.clone().multiply(V(size, height, size));
    }
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), normal);
    const tone = R() < 0.35 ? lighten(color, 0.18) : R() < 0.5 ? darken(color, 0.1) : new THREE.Color(color);
    const fs = size * (shape === 'cone' ? 0.16 : 0.2) * (0.85 + R() * 0.3);
    for (let k = 0; k < petals; k++) {
      const a = (k / petals) * Math.PI * 2;
      const local = new THREE.Quaternion().setFromEuler(E(-0.25, a, 0));
      const rot = new THREE.Euler().setFromQuaternion(q.clone().multiply(local));
      items.push({ pos: centre, rot, scale: V(fs * 0.45, fs * 0.15, fs * 0.55), color: tone });
    }
  }
  return cluster(petalGeo(), items);
}

export function buildMoreFlowers(p: Plant, g: THREE.Group, R: () => number, h: number, col: string): boolean {
  switch (p.type) {
    case 'calla': {
      for (const tip of spread(R, 1 + Math.floor(R() * 3), h, 0.2)) {
        stemTo(g, tip, 0.03);
        const f = new THREE.Group();
        f.position.copy(tip);
        f.rotation.set(0.35 + R() * 0.3, R() * Math.PI * 2, 0, 'YXZ');
        // the spathe: a funnel left open down one side, flaring at the lip
        const spathe = mesh(lathe('spathe', [[0.01, 0], [0.05, 0.08], [0.09, 0.2], [0.14, 0.32], [0.2, 0.4]], 24, 0.25, Math.PI * 1.75), col, { double: true });
        f.add(spathe);
        const throat = mesh(lathe('throat', [[0.01, -0.06], [0.04, 0.02], [0.05, 0.1]], 12), '#B8D78A');
        f.add(throat);
        const spadix = mesh(geo('spadix', () => new THREE.CapsuleGeometry(0.022, 0.16, 4, 8)), '#F2C14E');
        spadix.position.set(0, 0.16, 0.02);
        f.add(spadix);
        g.add(f);
      }
      for (const a of [0.5, 0.5 + Math.PI]) { const l = leaf('oval', 0.6, LEAF); l.rotation.set(-0.8, a, 0, 'YXZ'); g.add(l); }
      return true;
    }
    case 'coneflower': {
      for (const tip of spread(R, 2 + Math.floor(R() * 2), h, 0.25)) {
        stemTo(g, tip, 0.022);
        const f = new THREE.Group();
        f.position.copy(tip);
        f.rotation.set(0.25 + R() * 0.3, R() * Math.PI * 2, 0, 'YXZ');
        for (let k = 0; k < 13; k++) {
          const a = (k / 13) * Math.PI * 2;
          const pt = petal(0.05, 0.015, 0.26, k % 2 ? col : lighten(col, 0.1));
          pt.position.set(Math.cos(a) * 0.08, -0.02, Math.sin(a) * 0.08);
          pt.rotation.set(0.85, -a + Math.PI / 2, 0, 'YXZ'); // petals droop
          f.add(pt);
        }
        const cone = mesh(geo('ccone', () => new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), '#C4561E');
        cone.scale.set(0.1, 0.13, 0.1);
        f.add(cone);
        const tipC = mesh(ballGeo(), '#8E3A12'); tipC.scale.set(0.06, 0.05, 0.06); tipC.position.y = 0.09; f.add(tipC);
        g.add(f);
      }
      for (let k = 0; k < 3; k++) { const l = leaf('narrow', 0.55, LEAF); l.rotation.set(-0.7, k * 2.1, 0, 'YXZ'); g.add(l); }
      return true;
    }
    case 'lilac': {
      for (const tip of spread(R, 3, h, 0.35, 0.3)) {
        stemTo(g, tip, 0.03, '#6B5A3A');
        const panicle = florets(R, 'cone', 0.22, 0.55, col, 70, 4);
        panicle.position.copy(tip).add(V(0, -0.1, 0));
        panicle.rotation.set((R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4);
        g.add(panicle);
      }
      for (let k = 0; k < 5; k++) { const l = leaf('oval', 0.5, k % 2 ? LEAF : '#5A9148'); l.position.y = h * (0.3 + R() * 0.3); l.rotation.set(-0.3, k * 1.3, 0, 'YXZ'); g.add(l); }
      return true;
    }
    case 'freesia': {
      for (const base of spread(R, 2, h, 0.15, 0.25)) {
        const a = R() * Math.PI * 2, dir = V(Math.cos(a), 0, Math.sin(a));
        const bend = base.clone().add(dir.clone().multiplyScalar(0.35)).setY(h * 1.05);
        const end = base.clone().add(dir.clone().multiplyScalar(0.75)).setY(h * 0.95);
        const curve = new THREE.CatmullRomCurve3([V(base.x * 0.2, 0, base.z * 0.2), V(base.x * 0.6, h * 0.7, base.z * 0.6), bend, end]);
        g.add(mesh(new THREE.TubeGeometry(curve, 16, 0.02, 6, false), STEM));
        // trumpets along the arch, then buds getting smaller to the tip
        for (let k = 0; k < 7; k++) {
          const t = 0.62 + k * 0.055, at = curve.getPointAt(Math.min(1, t));
          if (k < 3) {
            const tr = mesh(lathe('trumpet', [[0.01, 0], [0.04, 0.06], [0.07, 0.14], [0.13, 0.2], [0.15, 0.22]], 16), k ? col : lighten(col, 0.1), { double: true });
            tr.position.copy(at);
            tr.rotation.set(-1.2, Math.atan2(dir.x, dir.z) + (k - 1) * 0.6, 0, 'YXZ');
            tr.scale.setScalar(1 - k * 0.12);
            g.add(tr);
          } else {
            const bud = mesh(ballGeo(), k < 5 ? lighten(col, 0.25) : '#9CC66A');
            bud.position.copy(at);
            bud.scale.set(0.025, 0.06 - k * 0.005, 0.025);
            bud.rotation.set(1.0, Math.atan2(dir.x, dir.z), 0, 'YXZ');
            g.add(bud);
          }
        }
      }
      for (let k = 0; k < 3; k++) { const l = leaf('narrow', 0.7, LEAF); l.rotation.set(-1.1, k * 2.1, 0, 'YXZ'); g.add(l); }
      return true;
    }
    case 'daffodil': {
      for (const tip of spread(R, 1 + Math.floor(R() * 3), h, 0.2)) {
        stemTo(g, tip, 0.025);
        const f = new THREE.Group();
        f.position.copy(tip);
        f.rotation.set(1.2, R() * Math.PI * 2, 0, 'YXZ'); // daffodils nod sideways
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const pt = petal(0.075, 0.018, 0.2, k % 2 ? col : lighten(col, 0.1));
          pt.position.set(Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03);
          pt.rotation.set(-0.05, -a + Math.PI / 2, 0, 'YXZ');
          f.add(pt);
        }
        const cup = mesh(lathe('dcup', [[0.02, 0], [0.05, 0.02], [0.06, 0.08], [0.085, 0.13], [0.08, 0.14]], 18), '#F08A24', { double: true });
        f.add(cup);
        g.add(f);
      }
      for (let k = 0; k < 4; k++) { const l = leaf('narrow', 0.8, '#5E9A52'); l.rotation.set(-1.2, k * 1.6, 0, 'YXZ'); g.add(l); }
      return true;
    }
    case 'lily': {
      const tip = V(0, h, 0);
      stemTo(g, tip, 0.03);
      const f = new THREE.Group();
      f.position.copy(tip);
      f.rotation.set(0.45, R() * Math.PI * 2, 0, 'YXZ');
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + (k % 2 ? 0.2 : 0);
        const pt = leaf('narrow', 0.42, k % 2 ? col : lighten(col, 0.12));
        pt.rotation.set(-0.55, -a + Math.PI / 2, 0, 'YXZ'); // the leaf shape's curl gives the recurved tip
        f.add(pt);
      }
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const end = V(Math.cos(a) * 0.07, 0.2, Math.sin(a) * 0.07);
        f.add(tube([V(0, 0, 0), V(end.x * 0.4, 0.12, end.z * 0.4), end], 0.006, '#D8E6B0'));
        const anther = mesh(ballGeo(), '#7A2A1C'); anther.scale.set(0.014, 0.03, 0.014); anther.position.copy(end); f.add(anther);
      }
      g.add(f);
      const bud = mesh(ballGeo(), lighten(col, 0.3)); bud.scale.set(0.05, 0.13, 0.05); bud.position.set(0.12, h * 0.9, 0.05); bud.rotation.z = -0.5; g.add(bud);
      for (let k = 0; k < 6; k++) { const l = leaf('narrow', 0.4, LEAF); l.position.y = h * (0.15 + k * 0.1); l.rotation.set(-0.5, k * 1.9, 0, 'YXZ'); g.add(l); }
      return true;
    }
    case 'lisianthus': {
      for (const tip of spread(R, 3, h, 0.25)) {
        stemTo(g, tip, 0.02, STEM_DARK);
        const f = new THREE.Group();
        f.position.copy(tip);
        f.rotation.set(0.3 + R() * 0.3, R() * Math.PI * 2, 0, 'YXZ');
        // three rings of loose, overlapping shells: a ruffled cup
        [[5, 0.12, 0.55], [5, 0.09, 0.3], [4, 0.06, 0.12]].forEach(([n, r, tilt], ring) => {
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2 + ring * 0.5;
            const sh = mesh(ballGeo(), ring === 2 ? darken(col, 0.15) : ring ? col : lighten(col, 0.15));
            sh.scale.set(r * 0.75, r, r * 0.3);
            sh.position.set(Math.cos(a) * r * 0.55, r * 0.6 + ring * 0.015, Math.sin(a) * r * 0.55);
            sh.rotation.set(tilt, -a + Math.PI / 2, (R() - 0.5) * 0.4, 'YXZ');
            f.add(sh);
          }
        });
        g.add(f);
      }
      const bud = mesh(ballGeo(), '#CFE0A0'); bud.scale.set(0.035, 0.09, 0.035); bud.position.set(0.05, h * 1.05, 0); g.add(bud);
      return true;
    }
    case 'carnation':
    case 'marigold': {
      const marigold = p.type === 'marigold';
      const tips = spread(R, marigold ? 4 : 3, h, marigold ? 0.3 : 0.25, 0.3);
      for (const tip of tips) {
        stemTo(g, tip, 0.02, marigold ? STEM : STEM_DARK);
        const calyx = mesh(lathe('calyx', [[0.01, -0.08], [0.04, -0.04], [0.05, 0.02], [0.055, 0.04]], 10), marigold ? '#5E8F45' : '#7FA878');
        calyx.position.copy(tip);
        g.add(calyx);
        const ball = pompom(R, marigold ? 0.26 : 0.24, col, marigold ? 90 : 60, marigold ? 0.9 : 0.6);
        ball.position.copy(tip).add(V(0, 0.05, 0));
        ball.rotation.set((R() - 0.5) * 0.5, 0, (R() - 0.5) * 0.5);
        g.add(ball);
      }
      for (let k = 0; k < (marigold ? 8 : 4); k++) {
        const l = leaf('narrow', marigold ? 0.35 : 0.4, marigold ? '#4E8040' : '#7FA878');
        l.position.y = h * (marigold ? 0.25 : 0.3) * R();
        l.rotation.set(-0.6, k * 0.8 + R(), 0, 'YXZ');
        g.add(l);
      }
      return true;
    }
    case 'hydrangea': {
      for (const tip of spread(R, 3, h, 0.45, 0.25)) {
        stemTo(g, tip, 0.035, STEM_DARK);
        const head = florets(R, 'dome', 0.38, 0.32, col, 60, 4);
        head.position.copy(tip);
        g.add(head);
      }
      for (let k = 0; k < 7; k++) { const l = leaf('oval', 0.6, k % 2 ? '#4F8445' : '#5E9450'); l.position.y = h * (0.2 + R() * 0.45); l.rotation.set(-0.25, k * 0.9, 0, 'YXZ'); g.add(l); }
      return true;
    }
    case 'hyacinth': {
      const tip = V(0, h * 0.45, 0);
      stemTo(g, tip, 0.05);
      const spike = florets(R, 'cone', 0.17, h * 0.6, col, 55, 6);
      spike.position.copy(tip);
      g.add(spike);
      for (let k = 0; k < 6; k++) { const l = leaf('narrow', 0.65, '#4E8A4A'); l.rotation.set(-1.15, k * 1.05, 0, 'YXZ'); g.add(l); }
      return true;
    }
    case 'lilyvalley': {
      // two broad leaves standing up and curling apart
      for (const a of [0.2, 0.2 + Math.PI]) { const l = leaf('oval', 0.85, LEAF); l.rotation.set(-1.25, a, 0, 'YXZ'); g.add(l); }
      for (let s = 0; s < 2; s++) {
        const a = R() * Math.PI * 2, dir = V(Math.cos(a), 0, Math.sin(a));
        const curve = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, h * 0.7, 0), dir.clone().multiplyScalar(0.2).setY(h), dir.clone().multiplyScalar(0.42).setY(h * 0.88)]);
        g.add(mesh(new THREE.TubeGeometry(curve, 16, 0.015, 6, false), '#7FAE5A'));
        for (let k = 0; k < 7; k++) {
          const at = curve.getPointAt(0.45 + k * 0.08);
          const side = V(-dir.z, 0, dir.x).multiplyScalar((k % 2 ? 1 : -1) * 0.04);
          const hang = at.clone().add(side).add(V(0, -0.07, 0));
          g.add(tube([at, at.clone().add(side.clone().multiplyScalar(1.2)), hang], 0.006, '#9CC66A'));
          const bell = mesh(geo('bell', () => {
            const b = new THREE.LatheGeometry([[0.0, 0.1], [0.05, 0.095], [0.07, 0.06], [0.072, 0.02], [0.085, 0.0], [0.08, -0.01]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
            const ps = b.attributes.position as THREE.BufferAttribute;
            for (let i = 0; i < ps.count; i++) { // scalloped rim
              if (ps.getY(i) < 0.005) { const ang = Math.atan2(ps.getZ(i), ps.getX(i)); ps.setY(i, ps.getY(i) + Math.abs(Math.sin(ang * 3)) * 0.015); }
            }
            b.computeVertexNormals();
            return b;
          }), col, { double: true });
          bell.position.copy(hang).add(V(0, -0.09, 0));
          bell.scale.setScalar(0.9 - k * 0.07);
          g.add(bell);
        }
      }
      return true;
    }
  }
  return false;
}
