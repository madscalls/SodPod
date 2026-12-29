import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import './style.css';

// --- Palette (day / night) -------------------------------------------------
const DAY = { sky: 0xeef0ea, sun: 0xfff2d6, ambient: 0xffffff };
const NIGHT = { sky: 0x232a30, sun: 0x9fb4d8, ambient: 0x6a7aa0 };
const COLORS = { grass: 0x8dba3f, cliffLit: 0xe8b898, cliffShade: 0x6e5486, stem: 0x4f7a22 };
const BLOOMS = [0xf7f3ea, 0xee8fb0, 0xe2574c, 0xf2c94c, 0x9b7bd4];

// --- Renderer, scene, camera -----------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(DAY.sky);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(14, 11, 16);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 0, 0);
controls.maxPolarAngle = Math.PI * 0.49;

const ambient = new THREE.AmbientLight(DAY.ambient, 0.55);
const sun = new THREE.DirectionalLight(DAY.sun, 1.6);
sun.position.set(-8, 14, 6);
scene.add(ambient, sun);

// --- Toon shading: a 3-step gradient gives the flat, color-blocked look ----
const steps = new Uint8Array([90, 170, 255]);
const gradientMap = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
gradientMap.needsUpdate = true;
const toon = (color: number) => new THREE.MeshToonMaterial({ color, gradientMap });

// --- The floating island ---------------------------------------------------
// The bed outline is a kidney shape; later this comes from the shape editor.
function bedShape(): THREE.Shape {
  const s = new THREE.Shape();
  const n = 64;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const dent = Math.max(0, Math.cos(a - Math.PI / 2)) ** 6 * 2.2; // the kidney's notch
    const rx = 9 - dent, rz = 5.5 - dent * 0.6;
    const x = Math.cos(a) * rx, z = Math.sin(a) * rz;
    i === 0 ? s.moveTo(x, z) : s.lineTo(x, z);
  }
  return s;
}

const island = new THREE.Group();
scene.add(island);

const shape = bedShape();
const cliffGeo = new THREE.ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: false, curveSegments: 4 });
cliffGeo.rotateX(Math.PI / 2); // extrude downward from y = 0
const cliff = new THREE.Mesh(cliffGeo, toon(COLORS.cliffLit));
island.add(cliff);

const topGeo = new THREE.ShapeGeometry(shape);
topGeo.rotateX(Math.PI / 2);
const top = new THREE.Mesh(topGeo, toon(COLORS.grass));
top.position.y = 0.01;
top.name = 'bed-top';
island.add(top);

// Rocky underside: a jittered low-poly cone, squashed to the bed's footprint.
const underGeo = new THREE.ConeGeometry(1, 1, 18, 4, true);
const pos = underGeo.attributes.position;
for (let i = 0; i < pos.count; i++) {
  const y = pos.getY(i);
  if (y < 0.5) { pos.setX(i, pos.getX(i) * (0.85 + Math.random() * 0.3)); pos.setZ(i, pos.getZ(i) * (0.85 + Math.random() * 0.3)); }
}
underGeo.computeVertexNormals();
const under = new THREE.Mesh(underGeo, toon(COLORS.cliffShade));
under.rotation.x = Math.PI;
under.scale.set(8, 5, 4.8);
under.position.y = -1.6 - 2.5;
island.add(under);

// Gentle float.
gsap.to(island.position, { y: 0.35, duration: 2.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });

// --- Planting ---------------------------------------------------------------
const plants = new THREE.Group();
island.add(plants);

// Placeholder daisy; swap for a Blender .glb from public/models/ later.
function makeDaisy(color: number): THREE.Group {
  const g = new THREE.Group();
  const h = 0.9 + Math.random() * 0.6;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, h, 6), toon(COLORS.stem));
  stem.position.y = h / 2;
  g.add(stem);
  const head = new THREE.Group();
  head.position.y = h;
  head.rotation.set((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8);
  const petalGeo = new THREE.SphereGeometry(0.16, 10, 8);
  for (let i = 0; i < 9; i++) {
    const petal = new THREE.Mesh(petalGeo, toon(color));
    const a = (i / 9) * Math.PI * 2;
    petal.position.set(Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22);
    petal.scale.set(1.4, 0.45, 0.7);
    petal.rotation.y = -a;
    head.add(petal);
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), toon(color === BLOOMS[0] ? 0xe8892e : 0xf4efe6));
  core.scale.y = 0.6;
  head.add(core);
  g.add(head);
  return g;
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downAt = { x: 0, y: 0 };
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) return; // it was a drag, not a click
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(top)[0];
  if (!hit) return;
  const daisy = makeDaisy(BLOOMS[Math.floor(Math.random() * BLOOMS.length)]);
  daisy.position.copy(island.worldToLocal(hit.point.clone()));
  daisy.scale.setScalar(0.001);
  plants.add(daisy);
  gsap.to(daisy.scale, { x: 1, y: 1, z: 1, duration: 0.6, ease: 'back.out(2.2)' });
});

// --- UI: day/night and trash -----------------------------------------------
let night = false;
const dayNightBtn = document.getElementById('daynight') as HTMLButtonElement;
dayNightBtn.addEventListener('click', () => {
  night = !night;
  const p = night ? NIGHT : DAY;
  gsap.to((scene.background as THREE.Color), { r: new THREE.Color(p.sky).r, g: new THREE.Color(p.sky).g, b: new THREE.Color(p.sky).b, duration: 0.8 });
  gsap.to(sun.color, { r: new THREE.Color(p.sun).r, g: new THREE.Color(p.sun).g, b: new THREE.Color(p.sun).b, duration: 0.8 });
  gsap.to(sun, { intensity: night ? 0.6 : 1.6, duration: 0.8 });
  dayNightBtn.textContent = night ? 'Day' : 'Night';
});

document.getElementById('trash')!.addEventListener('click', () => {
  const all = [...plants.children];
  gsap.to(all.map((p) => p.scale), {
    x: 0.001, y: 0.001, z: 0.001, duration: 0.3, stagger: 0.02, ease: 'back.in(2)',
    onComplete: () => all.forEach((p) => plants.remove(p)),
  });
});

// --- Loop -------------------------------------------------------------------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});
