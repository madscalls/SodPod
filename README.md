# SodPod

A cozy little garden designer: shape a garden bed, see it as a chunk of sod in 3D, and plant it up.

Built to show off **Three.js**, **GSAP** and a **Blender** asset pipeline.

## What it does

1. **Shape the bed** on a 1-ft plan grid. Start from a preset (rectangle, rounded, circle, kidney, L-shape, ring), add or cut out rectangles and circles, type exact dimensions, round the corners, and drag or resize shapes. The area and a mulch estimate update as you go.
2. **Plant it** in 3D. The outline becomes a block of sod with lumpy soil walls and grass spilling over the edge. Orbit around it, switch day and night, plant one at a time or in batches, scatter or pull plants at random, and scrap everything with one click (with undo).

Ten plant types so far: daisy, tulip, lavender, sunflower, shrub, tree, willow, monstera, tall grass and mossy rock.

## Run it

```bash
npm install
npm run dev
```

## Stack

- [Vite](https://vitejs.dev) + TypeScript, no framework
- [Three.js](https://threejs.org): toon-shaded scene, instanced grass, raycast planting, orbit camera
- [GSAP](https://gsap.com): plants popping in and shrinking away, day/night transitions, camera moves
- Blender (next): low-poly plants and rocks exported as `.glb` into `public/models/`

## How it works

| File | Job |
| --- | --- |
| `src/store.ts` | The whole garden as plain data, with a tiny subscribe/set store |
| `src/bedMask.ts` | Paints the bed shapes into a mask (cuts erase), measures it, and traces its outline into smooth loops |
| `src/editor.ts` | The 2D plan editor |
| `src/sodBlock.ts` | Turns the outline into 3D: textured top, lumpy soil walls, instanced grass blades, crumbs, a soft contact shadow |
| `src/plants.ts` | Stand-in plants built from primitives; one function to swap for Blender models |
| `src/scene.ts` | Renderer, camera, lights, day/night and planting clicks |

## Technical decisions

- **Any shape becomes 3D.** Shapes combine as a 2D mask first, then a pixel-edge tracer, smoothing and simplifying turn the mask into outlines. That makes adding, cutting and overlapping shapes trivial, with no boolean geometry library.
- **Colour-blocked look.** `MeshToonMaterial` with a 3-step gradient map, and flat-faceted rocks, crumbs and canopies.
- **Cheap grass.** Thousands of blades are one `InstancedMesh` with per-blade colour, so a big lawn is still a single draw call.
- **Data first.** The scene is rebuilt from data, which keeps save/load and undo simple.

## Roadmap

- [x] Bed shape editor (add, cut, round corners, dimensions)
- [x] Sod-block 3D view driven by the bed outline
- [x] Planting: ten plant types, batches, scatter, pull, scrap all with undo
- [ ] Cozy painterly pass: paper and brush-grain texture, softer palette, sparkles
- [ ] Blender plant and rock set
- [ ] Save and load gardens as JSON
- [ ] Price estimates per plant and per square foot of mulch
