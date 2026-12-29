import * as THREE from 'three';

// A 3-step ramp: the light falls off in flat bands, which gives the
// colour-blocked, illustrated look instead of smooth realistic shading.
const steps = new Uint8Array([110, 180, 255]);
export const gradientMap = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
gradientMap.needsUpdate = true;

const cache = new Map<string, THREE.MeshToonMaterial>();

/** One shared toon material per colour (and options), so a garden of 200 plants stays cheap. */
export function toon(color: THREE.ColorRepresentation, opts: { flat?: boolean; double?: boolean } = {}) {
  const c = new THREE.Color(color);
  const key = c.getHexString() + (opts.flat ? 'f' : '') + (opts.double ? 'd' : '');
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color: c, gradientMap, side: opts.double ? THREE.DoubleSide : THREE.FrontSide });
    // Toon materials have no flatShading switch; faceted meshes get flat normals from their geometry (see facet()).
    cache.set(key, m);
  }
  return m;
}

export function shade(hex: string, toward: string, t: number) {
  return new THREE.Color(hex).lerp(new THREE.Color(toward), t);
}

export const PALETTE = {
  day: { sky: '#DCDFE0', floor: '#CDD1D3', sun: '#FFF3DC', sunI: 2.1, hemiSky: '#F4F1E8', hemiGround: '#8A8F84', hemiI: 1.1 },
  night: { sky: '#232A33', floor: '#1E242C', sun: '#9FB6E0', sunI: 0.7, hemiSky: '#3A4866', hemiGround: '#1A1F26', hemiI: 0.6 },
  soil: ['#4A2A18', '#8E5A35', '#B57A4A'],
  greens: ['#2F6E2E', '#4C9440', '#79BE55', '#A6D86E'],
};

/** Give a polyhedron one normal per face, for the chunky faceted look. */
export function facet(g: THREE.BufferGeometry) {
  const out = g.index ? g.toNonIndexed() : g;
  out.computeVertexNormals();
  return out;
}
