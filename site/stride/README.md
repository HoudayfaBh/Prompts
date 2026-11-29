# STRIDE

Trail shoes for the hours before light. Served at `/stride/` by `npm run dev` in the repo root.

The cursor is a headlamp. The ribs on the shoe and the contour lines on the ground are retroreflective, so they flare where you aim. Press and hold the shoe to load the foam, let go and the strike runs through the map. Scrolling is a climb from 412 m to 2,482 m, and it gets light at the top.

- `stage.ts` state, camera, where the shoe is for every scroll position (`pose`), the strike, the cards (drawn as windows in the same canvas).
- `shoe.ts` loads the mesh, the material, the two light studios.
- `glsl.ts` all shaders. `MATERIAL_*` turns one set of baked maps into every colourway and every layer.
- `ground.ts` the map. The wordmark is a distance field that pushes the terrain up, so the contour lines climb its sides.
- `data.ts` colourways, details, layers. Add a colourway here and to `CARDS`.
- `ui.ts` the text gait, the rack, the bag. The bag and the sign-up send nothing.
- `sound.ts` wind, footfall, gravel. Synthesised, off until asked for.
- `art/stride/` how the shoe was made, in numbered order.

`?debug` exposes `stage`, `jump(px)` and `lamp(x, y)`.

Brand, prices, weights and test figures are invented.
