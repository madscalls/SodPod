import * as THREE from 'three';
import { PLANTS, rng, type Plant } from './data';
import { clay, darken, facet, lighten } from './look';
import { LEAF, STEM, STEM_DARK, ballGeo, curl, flowerHead, geo, leaf, mesh, petal, tube } from './parts';
import { buildMoreFlowers } from './flowers';

// Stand-in plants built from primitives in a soft "clay" style. Each returns a
// Group whose origin sits on the ground. Swap any of these for a Blender .glb
// later: only buildPlant() needs to change.

const SCALE = 1.5; // a touch larger than life, so they read on a big bed

export function buildPlant(p: Plant): THREE.Group {
  const R = rng(p.id * 977 + 13);
  const def = PLANTS.find((d) => d.id === p.type)!;
  const h = def.h * p.s;
  const g = new THREE.Group();
  const col = p.color;
  const up = (y: number) => new THREE.Vector3(0, y, 0);

  if (!buildMoreFlowers(p, g, R, h, col)) switch (p.type) {
    case 'daisy': {
      const n = 2 + Math.floor(R() * 3);
      const pale = new THREE.Color(col).getHSL({ h: 0, s: 0, l: 0 }).l > 0.8;
      for (let i = 0; i < n; i++) {
        const a = R() * Math.PI * 2, out = i === 0 ? 0 : 0.18 + R() * 0.2, hh = h * (0.75 + R() * 0.4);
        const tip = new THREE.Vector3(Math.cos(a) * out, hh, Math.sin(a) * out);
        g.add(tube([new THREE.Vector3(Math.cos(a) * out * 0.2, 0, Math.sin(a) * out * 0.2), new THREE.Vector3(Math.cos(a) * out * 0.3, hh * 0.6, Math.sin(a) * out * 0.3), tip], 0.025, STEM));
        const head = flowerHead(10, 0.22 + R() * 0.05, col, pale ? '#F2A93B' : '#FFF1C9');
        head.position.copy(tip);
        head.rotation.set(0.35 + R() * 0.35, a, 0, 'YXZ');
        g.add(head);
      }
      for (const a of [0.4, 0.4 + Math.PI]) { const l = leaf('oval', 0.5, LEAF); l.rotation.set(-0.6, a, 0, 'YXZ'); l.position.y = 0.05; g.add(l); }
      break;
    }
    case 'tulip': {
      const n = 1 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) {
        const a = R() * Math.PI * 2, out = i === 0 ? 0 : 0.2 + R() * 0.15, hh = h * (0.8 + R() * 0.35);
        const tip = new THREE.Vector3(Math.cos(a) * out, hh, Math.sin(a) * out);
        g.add(tube([new THREE.Vector3(), new THREE.Vector3(Math.cos(a) * out * 0.4, hh * 0.5, Math.sin(a) * out * 0.4), tip], 0.028, STEM));
        const bulb = new THREE.Group();
        bulb.position.copy(tip);
        for (let k = 0; k < 6; k++) {
          const inner = k >= 3, ang = (k % 3) * (Math.PI * 2 / 3) + (inner ? Math.PI / 3 : 0);
          const shell = mesh(ballGeo(), inner ? darken(col, 0.12) : col);
          shell.scale.set(0.1, 0.19, 0.065);
          shell.position.set(Math.cos(ang) * 0.06, 0.15, Math.sin(ang) * 0.06);
          shell.rotation.set(0, -ang + Math.PI / 2, 0);
          shell.rotateX(0.18);
          bulb.add(shell);
        }
        g.add(bulb);
      }
      for (const a of [0.3, 0.3 + Math.PI]) { const l = leaf('narrow', 0.85, LEAF); l.rotation.set(-1.05, a, 0, 'YXZ'); g.add(l); }
      break;
    }
    case 'lavender': {
      for (let s = 0; s < 5; s++) {
        const a = (s / 5) * Math.PI * 2 + R(), out = 0.12 + R() * 0.2, hh = h * (0.7 + R() * 0.4);
        const tip = new THREE.Vector3(Math.cos(a) * out, hh, Math.sin(a) * out);
        g.add(tube([new THREE.Vector3(), new THREE.Vector3(Math.cos(a) * out * 0.4, hh * 0.5, Math.sin(a) * out * 0.4), tip], 0.018, STEM_DARK));
        for (let lvl = 0; lvl < 6; lvl++) {
          for (let k = 0; k < 2; k++) {
            const bud = mesh(ballGeo(), lvl % 2 ? col : lighten(col, 0.15));
            const r = 0.05 * (1 - lvl * 0.08), ang = k * Math.PI + lvl * (Math.PI / 2);
            bud.scale.set(r * 0.75, r * 1.4, r * 0.75);
            bud.position.set(tip.x + Math.cos(ang) * r * 0.9, tip.y - lvl * 0.075, tip.z + Math.sin(ang) * r * 0.9);
            bud.rotation.set(Math.sin(ang) * 0.6, 0, -Math.cos(ang) * 0.6);
            g.add(bud);
          }
        }
        const top = mesh(ballGeo(), lighten(col, 0.2)); top.scale.set(0.03, 0.05, 0.03); top.position.copy(tip).add(up(0.05)); g.add(top);
      }
      for (let k = 0; k < 4; k++) { const l = leaf('narrow', 0.45, LEAF); l.rotation.set(-0.9, k * 1.6, 0, 'YXZ'); g.add(l); }
      break;
    }
    case 'sunflower': {
      const tip = new THREE.Vector3(0, h, 0.12);
      g.add(tube([new THREE.Vector3(), new THREE.Vector3(0.08, h * 0.5, 0), tip], 0.045, STEM));
      for (const [y, a] of [[0.45, 0.2], [0.3, Math.PI + 0.4]]) { const l = leaf('oval', 0.6, LEAF); l.position.y = h * y; l.rotation.set(-0.35, a, 0, 'YXZ'); g.add(l); }
      const head = flowerHead(16, 0.36, col, '#6B4021', 0.4);
      head.position.copy(tip);
      head.rotation.x = 1.0;
      g.add(head);
      break;
    }
    case 'succulent': {
      const rings = [{ n: 9, len: 0.32, tilt: 0.25 }, { n: 7, len: 0.26, tilt: 0.65 }, { n: 5, len: 0.19, tilt: 1.0 }, { n: 3, len: 0.12, tilt: 1.3 }];
      rings.forEach((rg, ri) => {
        for (let k = 0; k < rg.n; k++) {
          const a = (k / rg.n) * Math.PI * 2 + ri * 0.4;
          const l = petal(rg.len * 0.42, rg.len * 0.22, rg.len, lighten(col, ri * 0.08));
          l.position.y = 0.04 + ri * 0.035;
          l.rotation.set(-rg.tilt, -a + Math.PI / 2, 0, 'YXZ');
          g.add(l);
        }
      });
      g.scale.multiplyScalar(h * 1.6);
      break;
    }
    case 'mushroom': {
      const n = 1 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) {
        const sz = (i === 0 ? 1 : 0.55 + R() * 0.3) * h;
        const a = R() * Math.PI * 2, out = i === 0 ? 0 : 0.22 + R() * 0.12;
        const m = new THREE.Group();
        m.position.set(Math.cos(a) * out, 0, Math.sin(a) * out);
        m.rotation.set((R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3);
        const stem = mesh(geo('mstem', () => new THREE.LatheGeometry(
          [[0, 0], [0.16, 0], [0.19, 0.05], [0.13, 0.2], [0.1, 0.6], [0.1, 0.8], [0, 0.8]].map(([x, y]) => new THREE.Vector2(x, y)), 16)), '#F3EADB');
        stem.scale.setScalar(sz);
        m.add(stem);
        const capR = sz * 0.42;
        const cap = mesh(geo('mcap', () => new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)), col);
        cap.scale.set(capR, capR * 0.62, capR);
        cap.position.y = sz * 0.74;
        m.add(cap);
        const gills = mesh(geo('mgill', () => new THREE.CircleGeometry(1, 24).rotateX(Math.PI / 2)), '#F6E6CF', { double: true });
        gills.scale.setScalar(capR * 0.98);
        gills.position.y = sz * 0.74;
        m.add(gills);
        for (let k = 0; k < 9; k++) {
          const th = R() * Math.PI * 2, ph = 0.25 + R() * 1.0; // ph: angle down from the top
          const dot = mesh(ballGeo(), '#FFF8EC');
          const n3 = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.62, Math.sin(ph) * Math.sin(th));
          dot.position.set(n3.x * capR, sz * 0.74 + n3.y * capR, n3.z * capR);
          dot.scale.set(capR * 0.11, capR * 0.05, capR * 0.11);
          dot.lookAt(dot.position.clone().add(new THREE.Vector3(n3.x, n3.y * 2, n3.z)));
          dot.rotateX(Math.PI / 2);
          m.add(dot);
        }
        g.add(m);
      }
      break;
    }
    case 'shrub': {
      for (let i = 0; i < 7; i++) {
        const r = h * (0.28 + R() * 0.18);
        const b = mesh(ballGeo(), i < 3 ? darken(col, 0.12) : i < 5 ? col : lighten(col, 0.15));
        b.scale.setScalar(r);
        const a = R() * Math.PI * 2, d = R() * h * 0.4;
        b.position.set(Math.cos(a) * d, r * 0.75 + (i / 7) * h * 0.45, Math.sin(a) * d);
        g.add(b);
      }
      break;
    }
    case 'tree':
    case 'willow': {
      const willow = p.type === 'willow';
      const trunk = mesh(geo('trunk', () => new THREE.LatheGeometry(
        [[0, 0], [0.34, 0], [0.24, 0.06], [0.17, 0.2], [0.13, 0.6], [0.11, 1], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 12)), '#7A4E30');
      trunk.scale.set(1, h * 0.72, 1);
      g.add(trunk);
      for (const dir of [-1, 1]) g.add(tube([up(h * 0.45), new THREE.Vector3(dir * 0.25, h * 0.6, 0), new THREE.Vector3(dir * 0.55, h * 0.72, (R() - 0.5) * 0.4)], 0.07, '#7A4E30'));
      const cy = h * 0.8, r0 = h * (willow ? 0.42 : 0.36);
      const balls: [THREE.Vector3, number][] = [];
      for (let i = 0; i < 12; i++) {
        const a = R() * Math.PI * 2, el = R() * 1.2 - 0.2;
        const r = r0 * (0.42 + R() * 0.25);
        balls.push([new THREE.Vector3(Math.cos(a) * Math.cos(el) * r0 * 0.75, cy + Math.sin(el) * r0 * (willow ? 0.45 : 0.6), Math.sin(a) * Math.cos(el) * r0 * 0.75), r]);
      }
      balls.push([up(cy + r0 * 0.35), r0 * 0.6]);
      for (const [pos, r] of balls) {
        const tone = pos.y < cy ? darken(col, 0.15) : pos.y > cy + r0 * 0.3 ? lighten(col, 0.18) : new THREE.Color(col);
        const b = mesh(ballGeo(), tone);
        b.position.copy(pos);
        b.scale.set(r, r * (willow ? 0.75 : 0.92), r);
        g.add(b);
      }
      if (willow) {
        const strands = 30, per = 12;
        const leaves = new THREE.InstancedMesh(ballGeo(), clay('#ffffff'), strands * per);
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
        const tones = [darken(col, 0.15), new THREE.Color(col), lighten(col, 0.2)];
        let n = 0;
        for (let s = 0; s < strands; s++) {
          const a = R() * Math.PI * 2, rr = r0 * (0.75 + R() * 0.45), len = h * (0.4 + R() * 0.3);
          for (let k = 0; k < per; k++) {
            const t = k / (per - 1);
            q.setFromEuler(e.set(0.3 + R() * 0.3, a, (R() - 0.5) * 0.5));
            m.compose(new THREE.Vector3(Math.cos(a) * rr * (1 + t * 0.06), cy - r0 * 0.1 - t * len, Math.sin(a) * rr * (1 + t * 0.06)), q, new THREE.Vector3(0.05, 0.11, 0.025));
            leaves.setMatrixAt(n, m);
            leaves.setColorAt(n++, tones[(k + s) % 3]);
          }
        }
        g.add(leaves);
      }
      break;
    }
    case 'pine': {
      const trunk = mesh(geo('ptrunk', () => new THREE.CylinderGeometry(0.1, 0.16, 1, 10)), '#7A4E30');
      trunk.scale.y = h * 0.25; trunk.position.y = h * 0.125;
      g.add(trunk);
      const tiers = 4;
      for (let i = 0; i < tiers; i++) {
        const t = i / (tiers - 1), r = h * (0.36 - t * 0.2), th = h * (i === tiers - 1 ? 0.42 : 0.3);
        const tier = mesh(geo('ptier' + (i === tiers - 1 ? 'top' : ''), () => pineTier(i === tiers - 1)), lighten(darken(col, 0.25), t * 0.45));
        tier.scale.set(r, th, r);
        tier.position.y = h * (0.2 + t * 0.55);
        tier.rotation.y = R() * Math.PI;
        g.add(tier);
      }
      break;
    }
    case 'monstera':
    case 'heartleaf': {
      const split = p.type === 'monstera';
      const n = split ? 4 + Math.floor(R() * 2) : 5 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + R() * 0.5, out = (split ? 0.3 : 0.18) + R() * 0.2, hh = h * (0.5 + R() * 0.45);
        const tip = new THREE.Vector3(Math.cos(a) * out, hh, Math.sin(a) * out);
        g.add(tube([new THREE.Vector3(), new THREE.Vector3(Math.cos(a) * out * 0.15, hh * 0.85, Math.sin(a) * out * 0.15), tip], 0.022, STEM_DARK));
        const lf = new THREE.Mesh(geo(split ? 'monstera' : 'heart', () => aroidLeaf(split)), clay(i % 2 ? col : lighten(col, 0.1), { map: veinTexture() }));
        lf.position.copy(tip);
        lf.rotation.set(-0.55 - R() * 0.35, -a + Math.PI / 2, 0, 'YXZ');
        lf.scale.setScalar((split ? 0.75 : 0.5) * (0.8 + R() * 0.35));
        g.add(lf);
      }
      break;
    }
    case 'tuft': {
      const inst = new THREE.InstancedMesh(geo('blade', bladeGeo), clay('#ffffff', { double: true }), 18);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), upV = new THREE.Vector3(0, 1, 0);
      const tones = [darken(col, 0.25), new THREE.Color(col), lighten(col, 0.25)];
      for (let i = 0; i < 18; i++) {
        const dir = new THREE.Vector3((R() - 0.5) * 1.1, 1, (R() - 0.5) * 1.1).normalize();
        q.setFromUnitVectors(upV, dir);
        const len = h * (0.5 + R() * 0.6);
        m.compose(new THREE.Vector3((R() - 0.5) * 0.15, 0, (R() - 0.5) * 0.15), q, new THREE.Vector3(len * 1.6, len, len));
        inst.setMatrixAt(i, m);
        inst.setColorAt(i, tones[i % 3]);
      }
      g.add(inst);
      break;
    }
    case 'rock': {
      const rock = mesh(rockGeo(p.id), col, { flat: true });
      const w = h * (0.8 + R() * 0.5);
      rock.scale.set(w, h * 0.7, w * (0.7 + R() * 0.3));
      rock.position.y = h * 0.3;
      g.add(rock);
      const moss = mesh(ballGeo(), '#A9C94A');
      moss.scale.set(w * 0.7, h * 0.12, w * 0.55);
      moss.position.y = h * 0.72;
      g.add(moss);
      for (let k = 0; k < 3; k++) {
        const pb = mesh(geo('pebble', () => facet(new THREE.DodecahedronGeometry(1, 0))), darken(col, 0.15), { flat: true });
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
  g.traverse((o) => { o.userData.plantId = p.id; o.castShadow = true; });
  return g;
}

/** One tier of a stylised pine: a cone whose hem droops in soft scallops. Unit size, base at y=0. */
function pineTier(top: boolean) {
  const g = new THREE.ConeGeometry(1, 1, 36, 3, false);
  g.translate(0, 0.5, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < 0.02) {
      const a = Math.atan2(z, x), scallop = Math.abs(Math.sin(a * (top ? 3 : 4)));
      p.setXYZ(i, x * (1 + scallop * 0.08), y - (1 - scallop) * 0.18, z * (1 + scallop * 0.08));
    }
  }
  if (top) for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - p.getY(i) * 0.35)); // a slimmer, pointier top
  g.computeVertexNormals();
  return g;
}

/** A heart-shaped aroid leaf; with `split`, a monstera with notches cut in from the edge and a few holes. Lies along +Z. */
function aroidLeaf(split: boolean) {
  const outline: THREE.Vector2[] = [];
  const N = 120;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI * 2;
    // heart: lobes at the base (y ~ 0), point at the tip (y ~ 1.1)
    let x = 0.55 * Math.sin(t) * (1 - 0.15 * Math.cos(t));
    let y = 0.55 - 0.55 * Math.cos(t) + 0.12 * Math.cos(2 * t) - 0.12;
    if (split && Math.abs(x) > 0.12) {
      const ang = Math.atan2(y - 0.5, x), cut = Math.cos(ang * 7);
      if (cut > 0.75) { x *= 0.35; y = 0.5 + (y - 0.5) * 0.6; }
    }
    outline.push(new THREE.Vector2(x, y));
  }
  const s = new THREE.Shape(outline);
  if (split) {
    for (const [hx, hy] of [[0.18, 0.45], [-0.2, 0.6], [0.16, 0.78]]) {
      const hole = new THREE.Path();
      hole.absellipse(hx, hy, 0.035, 0.06, 0, Math.PI * 2, false, 0.4);
      s.holes.push(hole);
    }
  }
  // notch at the stem
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2, curveSegments: 8 });
  curl(g, 0.35);
  // texture coordinates: map the leaf's own x/y into 0..1 for the vein texture
  const uv = g.attributes.uv as THREE.BufferAttribute, pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) + 0.5, pos.getY(i) / 1.15);
  g.rotateX(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

let veins: THREE.CanvasTexture | null = null;
/** Pale veins over a slightly darker leaf; the material colour tints it. */
function veinTexture() {
  if (veins) return veins;
  const S = 256, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#c9c9c9'; c.fillRect(0, 0, S, S);
  c.strokeStyle = '#ffffff'; c.lineCap = 'round';
  c.lineWidth = 5; c.beginPath(); c.moveTo(S / 2, S); c.lineTo(S / 2, 8); c.stroke();
  c.lineWidth = 2.5;
  for (let i = 1; i < 8; i++) {
    const y = S - i * (S / 8.5);
    for (const d of [-1, 1]) { c.beginPath(); c.moveTo(S / 2, y); c.quadraticCurveTo(S / 2 + d * S * 0.22, y - 14, S / 2 + d * S * 0.46, y - 38); c.stroke(); }
  }
  veins = new THREE.CanvasTexture(cv);
  veins.colorSpace = THREE.SRGBColorSpace;
  return veins;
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

const rockGeos = new Map<number, THREE.BufferGeometry>();
function rockGeo(seed: number) {
  let g = rockGeos.get(seed);
  if (g) return g;
  const R = rng(seed * 31 + 5);
  const base = new THREE.DodecahedronGeometry(1, 0);
  const pos = base.attributes.position as THREE.BufferAttribute;
  const jitter = new Map<string, number>(); // same corner, same push, so faces stay joined
  for (let i = 0; i < pos.count; i++) {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!jitter.has(key)) jitter.set(key, 0.8 + R() * 0.35);
    const k = jitter.get(key)!;
    pos.setXYZ(i, pos.getX(i) * k, Math.max(-0.6, pos.getY(i)) * k, pos.getZ(i) * k);
  }
  g = facet(base);
  rockGeos.set(seed, g);
  return g;
}
