# SodPod

A cozy little garden designer: shape a garden bed, float it in the void as an illustrated island, and plant it up.

Built to show off **Three.js**, **GSAP** and a **Blender** asset pipeline.

## What it does

1. **Shape the bed**: start from a preset (rectangle, rounded, circle, kidney, L-shape, ring) or combine shapes, round the corners, and cut space out.
2. **Plant it**: the bed becomes a floating island you can spin. Toggle day and night, plant flowers one at a time or in batches, and scrap all the foliage with one click.

## Run it

```bash
npm install
npm run dev
```

## Stack

- [Vite](https://vitejs.dev) + TypeScript
- [Three.js](https://threejs.org): toon-shaded scene, raycast planting, orbit camera
- [GSAP](https://gsap.com): plant pop-ins, island float, day/night transitions
- Blender: low-poly plants and rocks exported as `.glb` into `public/models/`

## Technical decisions

- **Color-blocked look**: `MeshToonMaterial` with a 3-step gradient map, flat palette, no realistic lighting.
- **Data first**: the garden (bed shapes, plants, colors) lives in plain data; the scene rebuilds from it, which keeps save/load and undo simple.
- **One palette texture**: every Blender asset is UV-mapped onto one small swatch image, so all models share a material.

## Roadmap

- [ ] Bed shape editor (add, cut, round corners, dimensions)
- [ ] Blender plant and rock set
- [ ] Save and load gardens as JSON
- [ ] Price estimates per plant and per square foot of mulch
