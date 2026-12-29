# SodPod

A cozy little garden designer: shape a garden bed, see it as a chunk of sod in 3D, and plant it up.

Built to show off **Three.js**, **GSAP** and a **Blender** asset pipeline.

## What it does

1. **Shape the bed** on a 1-ft plan grid. Start from a preset (rectangle, rounded, circle, kidney, L-shape, ring), add or cut out rectangles and circles, type exact dimensions, round the corners, and drag or resize shapes. The area and a mulch estimate update as you go.
2. **Plant it** in 3D. The outline becomes a block of sod with lumpy soil walls and grass spilling over the edge. Pick a tool:
   - **View**: drag to spin, scroll to zoom.
   - **Plant**: click, or drag like a brush, to plant one at a time or in batches. A ring previews where they'll land.
   - **Move**: drag a plant to a new spot.
   - **Remove**: click a plant, or drag across several, to pull them.

   Outside View, the left button never moves the camera; right-drag (or two fingers) spins it. Switch day and night, scatter or pull plants at random, and scrap everything with one click (with undo).

26 plants in a soft clay style. Flowers: daisy, tulip, daffodil, lavender, sunflower, calla lily, lily, coneflower, lisianthus, carnation, marigold, freesia, hyacinth, lily of the valley, hydrangea, lilac. Foliage: monstera, heart leaf, succulent, shrub, tall grass. Trees: cloud tree, pine, willow. Accents: mushroom, mossy rock.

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
| `src/parts.ts` | Shared clay building blocks: petals, leaves, stems, instanced clusters |
| `src/plants.ts`, `src/flowers.ts` | Stand-in plants built from those parts; one function to swap for Blender models |
| `src/scene.ts` | Renderer, camera, lights, shadows, day/night and the View/Plant/Move/Remove tools |

## Technical decisions

- **Any shape becomes 3D.** Shapes combine as a 2D mask first, then a pixel-edge tracer, smoothing and simplifying turn the mask into outlines. That makes adding, cutting and overlapping shapes trivial, with no boolean geometry library.
- **Clay look.** Matte `MeshStandardMaterial`, neutral tone mapping and soft PCF shadows from one warm key light; plants are puffy primitives (squashed spheres, bevelled leaf shapes, lathes) rather than flat cards.
- **Tools, not gestures.** Separate View, Plant, Move and Remove tools mean a click on a plant is never confused with a camera drag.
- **Cheap grass.** Thousands of blades are one `InstancedMesh` with per-blade colour, so a big lawn is still a single draw call.
- **Data first.** The scene is rebuilt from data, which keeps save/load and undo simple.

## Roadmap

- [x] Bed shape editor (add, cut, round corners, dimensions)
- [x] Sod-block 3D view driven by the bed outline
- [x] Planting: 26 clay plants, brush planting, move, remove, scatter, pull, scrap all with undo
- [ ] Cozy painterly pass: paper and brush-grain texture, softer palette, sparkles
- [ ] Blender plant and rock set
- [ ] Save and load gardens as JSON
- [ ] Price estimates per plant and per square foot of mulch
