import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import type { Bed } from './bedMask';
import type { Plant, SurfaceId } from './data';
import { PALETTE } from './look';
import { buildPlant } from './plants';
import { buildSodBlock, type SodBlock } from './sodBlock';

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Pick { kind: 'ground'; x: number; y: number }
export interface PickPlant { kind: 'plant'; id: number }

/** The 3D view: the sod block, the plants on it, the camera and the light. */
export class Garden3D {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, 0.1, 500);
  private controls: OrbitControls;
  private sun = new THREE.DirectionalLight(PALETTE.day.sun, PALETTE.day.sunI);
  private hemi = new THREE.HemisphereLight(PALETTE.day.hemiSky, PALETTE.day.hemiGround, PALETTE.day.hemiI);
  private block: SodBlock | null = null;
  private plantRoot = new THREE.Group();
  private plantObjs = new Map<number, THREE.Group>();
  private fireflies: THREE.Points;
  private night = false;
  private active = false;
  private ray = new THREE.Raycaster();
  onPick: (p: Pick | PickPlant) => void = () => {};

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.prepend(this.renderer.domElement);
    this.scene.background = new THREE.Color(PALETTE.day.sky);
    this.scene.fog = new THREE.Fog(PALETTE.day.sky, 60, 140);
    this.sun.position.set(-14, 22, 12);
    this.scene.add(this.sun, this.hemi, this.plantRoot);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 90;
    this.controls.autoRotateSpeed = 0.8;

    this.fireflies = makeFireflies();
    this.scene.add(this.fireflies);

    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();

    // A click is a press and release without much movement; anything else is a camera drag.
    let down = { x: 0, y: 0 };
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
    el.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      const r = el.getBoundingClientRect();
      this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
      const plantHit = this.ray.intersectObject(this.plantRoot, true)[0];
      if (plantHit && plantHit.object.userData.plantId != null) { this.onPick({ kind: 'plant', id: plantHit.object.userData.plantId }); return; }
      const groundHit = this.block && this.ray.intersectObject(this.block.top)[0];
      if (groundHit && this.block) this.onPick({ kind: 'ground', ...this.block.toPlan(groundHit.point) });
    });

    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  setActive(on: boolean) { this.active = on; if (on) this.resize(); }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Rebuild the block from a new bed outline. Plants are re-placed from their plan positions. */
  setBed(bed: Bed, surface: SurfaceId, plants: Plant[], refit: boolean) {
    if (this.block) { this.scene.remove(this.block.group); this.block.dispose(); }
    this.block = buildSodBlock(bed, surface, this.night ? PALETTE.night.floor : PALETTE.day.floor);
    this.scene.add(this.block.group);
    this.plantObjs.forEach((o) => this.plantRoot.remove(o));
    this.plantObjs.clear();
    this.syncPlants(plants, false);
    if (refit) this.fitCamera(bed, false);
  }

  fitCamera(bed: Bed, animate = true) {
    const diag = Math.max(6, Math.hypot(bed.bbox.maxX - bed.bbox.minX, bed.bbox.maxY - bed.bbox.minY));
    const D = this.block?.depth ?? 3;
    const target = new THREE.Vector3(0, -D * 0.35, 0);
    const pos = new THREE.Vector3(0.62, 0.62, 1).normalize().multiplyScalar(diag * 1.45 + D * 2).add(target);
    if (animate && !reduceMotion()) {
      gsap.to(this.camera.position, { x: pos.x, y: pos.y, z: pos.z, duration: 1, ease: 'power2.inOut' });
      gsap.to(this.controls.target, { x: target.x, y: target.y, z: target.z, duration: 1, ease: 'power2.inOut' });
    } else {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
    }
  }

  /** Add what's new (with a pop), shrink away what's gone. */
  syncPlants(plants: Plant[], animate = true) {
    if (!this.block) return;
    const anim = animate && !reduceMotion();
    const keep = new Set(plants.map((p) => p.id));
    for (const [id, obj] of this.plantObjs) {
      if (keep.has(id)) continue;
      this.plantObjs.delete(id);
      if (anim) gsap.to(obj.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.25, ease: 'back.in(2)', onComplete: () => this.plantRoot.remove(obj) });
      else this.plantRoot.remove(obj);
    }
    plants.forEach((p, i) => {
      if (this.plantObjs.has(p.id)) return;
      const obj = buildPlant(p);
      obj.position.copy(this.block!.toWorld(p.x, p.y));
      this.plantRoot.add(obj);
      this.plantObjs.set(p.id, obj);
      if (anim) {
        const to = obj.scale.x;
        obj.scale.setScalar(0.001);
        gsap.to(obj.scale, { x: to, y: to, z: to, duration: 0.6, delay: Math.min(i, 40) * 0.012, ease: 'back.out(2.4)' });
      }
    });
  }

  setNight(night: boolean) {
    this.night = night;
    const p = night ? PALETTE.night : PALETTE.day, d = reduceMotion() ? 0 : 0.9;
    const tweenColor = (c: THREE.Color, to: string) => { const t = new THREE.Color(to); gsap.to(c, { r: t.r, g: t.g, b: t.b, duration: d }); };
    tweenColor(this.scene.background as THREE.Color, p.sky);
    tweenColor((this.scene.fog as THREE.Fog).color, p.sky);
    tweenColor(this.sun.color, p.sun);
    tweenColor(this.hemi.color, p.hemiSky);
    tweenColor(this.hemi.groundColor, p.hemiGround);
    const floor = this.block?.group.getObjectByName('floor') as THREE.Mesh | undefined;
    if (floor) tweenColor((floor.material as THREE.MeshBasicMaterial).color, p.floor);
    gsap.to(this.sun, { intensity: p.sunI, duration: d });
    gsap.to(this.hemi, { intensity: p.hemiI, duration: d });
    gsap.to(this.fireflies.material as THREE.PointsMaterial, { opacity: night ? 1 : 0, duration: d });
  }

  setAutoSpin(on: boolean) { this.controls.autoRotate = on; }

  private frame(t: number) {
    if (!this.active) return;
    this.controls.update();
    if (this.night && !reduceMotion()) {
      const pos = this.fireflies.geometry.attributes.position as THREE.BufferAttribute;
      const seeds = this.fireflies.userData.seeds as number[];
      for (let i = 0; i < pos.count; i++) {
        const s = seeds[i], a = t * 0.0002 * (0.5 + (s % 1)) + s;
        pos.setXYZ(i, Math.sin(a) * (8 + (s % 7)), 1.5 + Math.sin(a * 1.7 + s) * 2 + (s % 3), Math.cos(a * 0.8) * (6 + (s % 5)));
      }
      pos.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }
}

function makeFireflies() {
  const n = 24, pos = new Float32Array(n * 3), seeds: number[] = [];
  for (let i = 0; i < n; i++) seeds.push(Math.random() * 40);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,246,200,1)'); grad.addColorStop(0.2, 'rgba(247,231,160,0.8)'); grad.addColorStop(1, 'rgba(247,231,160,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const mat = new THREE.PointsMaterial({ size: 0.7, map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat);
  pts.userData.seeds = seeds;
  pts.raycast = () => {};
  return pts;
}
