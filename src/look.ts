import * as THREE from 'three';

// The look is soft "clay": matte, rounded, lit by a warm key light with soft
// shadows and a sky/ground fill, like the claymation flower references.

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** One shared matte material per colour (and options), so a garden of 200 plants stays cheap. */
export function clay(color: THREE.ColorRepresentation, opts: { flat?: boolean; double?: boolean; map?: THREE.Texture } = {}) {
  const c = new THREE.Color(color);
  const key = c.getHexString() + (opts.flat ? 'f' : '') + (opts.double ? 'd' : '') + (opts.map ? opts.map.uuid : '');
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: c, roughness: 0.78, metalness: 0, flatShading: !!opts.flat, map: opts.map ?? null,
      side: opts.double ? THREE.DoubleSide : THREE.FrontSide,
    });
    cache.set(key, m);
  }
  return m;
}

/** Give a polyhedron one normal per face, for the chunky faceted look (rocks, crumbs). */
export function facet(g: THREE.BufferGeometry) {
  const out = g.index ? g.toNonIndexed() : g;
  out.computeVertexNormals();
  return out;
}

export const lighten = (hex: THREE.ColorRepresentation, t: number) => new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), t);
export const darken = (hex: THREE.ColorRepresentation, t: number) => new THREE.Color(hex).lerp(new THREE.Color('#1E2A22'), t);

export const PALETTE = {
  day: { sky: '#DCDFE0', floor: '#CDD1D3', sun: '#FFF1DA', sunI: 2.4, hemiSky: '#F6F2EA', hemiGround: '#8E9A84', hemiI: 1.25 },
  night: { sky: '#232A33', floor: '#1E242C', sun: '#9FB6E0', sunI: 0.8, hemiSky: '#3A4866', hemiGround: '#1A1F26', hemiI: 0.7 },
  soil: ['#4A2A18', '#8E5A35', '#B57A4A'],
  greens: ['#3E7A38', '#5C9A48', '#82BE5C', '#A8D57A'],
};
