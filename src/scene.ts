import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import type { Bed } from './bedMask';
import type { Plant, SurfaceId } from './data';
import { PALETTE } from './look';
import { buildPlant } from './plants';
import { buildSodBlock, type SodBlock } from './sodBlock';

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export type Tool = 'view' | 'plant' | 'move' | 'remove';

const RING_COLORS: Record<Tool, string> = { view: '#ffffff', plant: '#FFF6DE', move: '#2F6FB0', remove: '#C8442A' };
const PAINT_SPACING = 0.9; // feet between plants while dragging the plant brush

/**
 * The 3D view: the sod block, the plants on it, the camera and the light.
 *
 * Camera and tools never fight over the mouse: the left button only orbits in
 * the View tool. In Plant, Move and Remove it acts on the garden, and the
 * camera moves with the right button (or two fingers) and the scroll wheel.
 */
export class Garden3D {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, 0.1, 500);
  private controls: OrbitControls;
  private sun = new THREE.DirectionalLight(PALETTE.day.sun, PALETTE.day.sunI);
  private hemi = new THREE.HemisphereLight(PALETTE.day.hemiSky, PALETTE.day.hemiGround, PALETTE.day.hemiI);
  private block: SodBlock | null = null;
  private bed: Bed | null = null;
  private plantRoot = new THREE.Group();
  private plantObjs = new Map<number, THREE.Group>();
  private fireflies: THREE.Points;
  private ring: THREE.Mesh;
  private night = false;
  private active = false;
  private tool: Tool = 'plant';
  private brushRadius = 0.4;
  private ray = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private gesture: { kind: 'paint' | 'erase' | 'drag'; id?: number; last?: { x: number; y: number } } | null = null;

  onPlantAt: (x: number, y: number) => void = () => {};
  onRemove: (id: number) => void = () => {};
  onMove: (id: number, x: number, y: number) => void = () => {};

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.prepend(this.renderer.domElement);
    this.scene.background = new THREE.Color(PALETTE.day.sky);
    this.scene.fog = new THREE.Fog(PALETTE.day.sky, 60, 140);
    this.sun.position.set(-14, 22, 12);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 6;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.plantRoot);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 90;
    this.controls.autoRotateSpeed = 0.8;
    this.controls.enablePan = false;

    this.fireflies = makeFireflies();
    this.scene.add(this.fireflies);

    // the hover ring: shows where a plant will land, or which plant you're about to move or pull
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: RING_COLORS.plant, transparent: true, opacity: 0.9, depthTest: false }),
    );
    this.ring.renderOrder = 10;
    this.ring.visible = false;
    this.scene.add(this.ring);

    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.wirePointer();
    this.setTool('plant');
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  setActive(on: boolean) { this.active = on; if (on) this.resize(); }

  setTool(tool: Tool) {
    this.tool = tool;
    const NONE = -1 as unknown as THREE.MOUSE; // OrbitControls ignores buttons mapped to an unknown action
    this.controls.mouseButtons = { LEFT: tool === 'view' ? THREE.MOUSE.ROTATE : NONE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.touches = { ONE: tool === 'view' ? THREE.TOUCH.ROTATE : (-1 as unknown as THREE.TOUCH), TWO: THREE.TOUCH.DOLLY_ROTATE };
    (this.ring.material as THREE.MeshBasicMaterial).color.set(RING_COLORS[tool]);
    this.ring.visible = false;
    this.renderer.domElement.style.cursor = tool === 'view' ? 'grab' : tool === 'plant' ? 'crosshair' : 'default';
  }

  /** How big the plant brush is, so the ring previews a batch. */
  setBrush(count: number) { this.brushRadius = count === 1 ? 0.4 : Math.sqrt(count) * 0.7; }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---- pointer ---------------------------------------------------------------

  private aim(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
  }
  private plantUnder(): number | null {
    const hit = this.ray.intersectObject(this.plantRoot, true)[0];
    return hit ? (hit.object.userData.plantId ?? null) : null;
  }
  /** Where the pointer meets the bed's top, in plan feet, or null if it's off the bed. */
  private bedPoint(): { x: number; y: number; world: THREE.Vector3 } | null {
    if (!this.block || !this.bed) return null;
    const p = this.ray.ray.intersectPlane(this.ground, new THREE.Vector3());
    if (!p) return null;
    const plan = this.block.toPlan(p);
    return this.bed.inside(plan.x, plan.y) ? { ...plan, world: p } : null;
  }

  private showRingAt(world: THREE.Vector3, radius: number) {
    this.ring.position.set(world.x, 0.06, world.z);
    this.ring.scale.setScalar(radius);
    this.ring.visible = true;
  }
  private ringOnPlant(id: number | null) {
    const obj = id != null ? this.plantObjs.get(id) : null;
    if (!obj) { this.ring.visible = false; return false; }
    if (obj.userData.radius == null) {
      const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
      obj.userData.radius = Math.max(0.35, Math.max(size.x, size.z) * 0.55);
    }
    this.showRingAt(obj.position, obj.userData.radius);
    return true;
  }

  private wirePointer() {
    const el = this.renderer.domElement;
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener('pointerdown', (e) => {
      if (this.tool === 'view' || e.button !== 0 || !e.isPrimary) return;
      this.aim(e);
      if (this.tool === 'plant') {
        const at = this.bedPoint();
        if (!at) return;
        this.onPlantAt(at.x, at.y);
        this.gesture = { kind: 'paint', last: at };
      } else if (this.tool === 'remove') {
        const id = this.plantUnder();
        if (id != null) this.onRemove(id);
        this.gesture = { kind: 'erase' };
      } else if (this.tool === 'move') {
        const id = this.plantUnder();
        if (id == null) return;
        this.gesture = { kind: 'drag', id };
        el.style.cursor = 'grabbing';
      }
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      if (this.tool === 'view' || !e.isPrimary) return;
      if (e.buttons & 2) { this.ring.visible = false; return; } // orbiting with the right button
      this.aim(e);
      const g = this.gesture;
      if (this.tool === 'plant') {
        const at = this.bedPoint();
        if (at) this.showRingAt(at.world, this.brushRadius); else this.ring.visible = false;
        if (g?.kind === 'paint' && at && g.last && Math.hypot(at.x - g.last.x, at.y - g.last.y) > Math.max(PAINT_SPACING, this.brushRadius * 1.6)) {
          this.onPlantAt(at.x, at.y);
          g.last = at;
        }
      } else if (this.tool === 'remove') {
        const id = this.plantUnder();
        el.style.cursor = this.ringOnPlant(id) ? 'pointer' : 'default';
        if (g?.kind === 'erase' && id != null) this.onRemove(id);
      } else if (this.tool === 'move') {
        if (g?.kind === 'drag' && g.id != null) {
          const at = this.bedPoint(), obj = this.plantObjs.get(g.id);
          if (at && obj) { obj.position.set(at.world.x, 0, at.world.z); g.last = at; this.ringOnPlant(g.id); }
        } else {
          el.style.cursor = this.ringOnPlant(this.plantUnder()) ? 'grab' : 'default';
        }
      }
    });

    const end = () => {
      const g = this.gesture;
      this.gesture = null;
      if (g?.kind === 'drag' && g.id != null) {
        if (g.last) this.onMove(g.id, g.last.x, g.last.y);
        this.renderer.domElement.style.cursor = 'grab';
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', () => { if (!this.gesture) this.ring.visible = false; });
  }

  // ---- scene -----------------------------------------------------------------

  /** Rebuild the block from a new bed outline. Plants are re-placed from their plan positions. */
  setBed(bed: Bed, surface: SurfaceId, plants: Plant[], refit: boolean) {
    if (this.block) { this.scene.remove(this.block.group); this.block.dispose(); }
    this.bed = bed;
    this.block = buildSodBlock(bed, surface, this.night ? PALETTE.night.floor : PALETTE.day.floor);
    this.scene.add(this.block.group);
    this.plantObjs.forEach((o) => this.plantRoot.remove(o));
    this.plantObjs.clear();
    this.syncPlants(plants, false);
    // fit the sun's shadow box around this bed
    const diag = Math.max(6, Math.hypot(bed.bbox.maxX - bed.bbox.minX, bed.bbox.maxY - bed.bbox.minY));
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -diag * 0.75; cam.right = cam.top = diag * 0.75;
    cam.near = 1; cam.far = 80;
    cam.updateProjectionMatrix();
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

  /** Add what's new (with a pop), shrink away what's gone, slide what moved. */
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
      const at = this.block!.toWorld(p.x, p.y);
      const existing = this.plantObjs.get(p.id);
      if (existing) { existing.position.copy(at); return; }
      const obj = buildPlant(p);
      obj.position.copy(at);
      this.plantRoot.add(obj);
      this.plantObjs.set(p.id, obj);
      if (anim) {
        const to = obj.scale.x;
        obj.scale.setScalar(0.001);
        gsap.to(obj.scale, { x: to, y: to, z: to, duration: 0.6, delay: Math.min(i, 40) * 0.012, ease: 'back.out(2.4)' });
      }
    });
    if (this.tool === 'remove' || this.tool === 'move') this.ring.visible = false;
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
