# CLAUSE® — Eyewear Archive hero

An interactive WebGL hero: 24 frames of experimental eyewear hang on wires from a
steel rail inside a concrete rotunda. Built with Vite, TypeScript, Three.js,
custom GLSL and GSAP. No model files and no video: every frame is procedural.

```bash
npm install
npm run dev        # http://localhost:5176
npm run build      # typecheck + production bundle in dist/
```

URL flags: `?debug` opens a live tuning panel · `?quality=low|medium|high` forces a tier.

## The experience

1. **Intro**: a low, oblique shot down the rail with shallow focus. Headline type and lime tags float in the space.
2. **Explore**: the camera arcs round to face the rail while focus pulls in. The intro type dissolves into blur, and the ghost word *archive* fades up behind the rail.
3. **Index / Solar / Optic** (bottom switch): the camera dollies in. Switching collection reels every frame up into the rail, centre-out, then drops the new set back down with a spring.
4. **Hover**: the frame turns to face you, grows and follows the cursor slightly. Its neighbours slide apart along the rail and swing on their wires. A lime label tracks it.
5. **Click to inspect**: the camera pushes in and the background falls out of focus. Drag to turn the frame; after a pause it turns slowly by itself. Arrows step through the rail, and *Add to cart* updates the header.

Keyboard: ←/→ moves focus (or steps frames while inspecting), Enter inspects, Esc goes back a level.
Touch: drag to pan the rail; tap to focus a frame, tap again to inspect.

## Where things live

| Area | File |
| --- | --- |
| Tunables (scale, spacing, idle angle, camera widths, DOF, post) | `src/config.ts` |
| The 24 products and their shape parameters | `src/data/catalog.ts` |
| Procedural eyewear: lens outline → rim, bridge, holes, lenses, wrap bend, temples | `src/webgl/objects/EyewearFactory.ts` |
| Materials (chrome, translucent acetates, iridescent mirrors, gradient lenses) | `src/webgl/materials.ts` |
| Rail, wires, runners, spring + pendulum physics, swap animation | `src/webgl/objects/Archive.ts` |
| Rotunda, oculus, light shaft, dust, polished reflective floor | `src/webgl/objects/Room.ts` |
| Reflection environment (PMREM) | `src/webgl/environment.ts` |
| Ghost typography in 3D | `src/webgl/objects/GhostText.ts` |
| Camera shots, curved transitions, parallax, pan | `src/webgl/CameraRig.ts` |
| Depth of field, bloom, tonemapping, grain, vignette | `src/webgl/post/PostFX.ts` |
| State machine, input, hover picking, render loop, adaptive resolution | `src/webgl/Experience.ts` |
| DOM: loader, intro, labels, segmented switch, inspect panel | `src/ui/Interface.ts`, `src/style.css` |

## Adding or changing a frame

Every frame comes from a `FrameSpec` in `catalog.ts`:

- **Lens outline**: `a`, `b` set the size and `n` the shape (2 = oval, 4 = soft rectangle, below 2 = faceted).
- **Outline modifiers**: `sweep`, `cat`, `taper` and `innerDrop`.
- **Front**: `rim` and `brow` set the frame thickness, `wrap` the curvature, `bulge` the lens curve.
- **Temples**: set with `temple`.
- **Style**: `style: 'shield'` makes a single visor (`shieldFrame: 'brow' | 'rimless'`).

Change a number and the frame regenerates on reload.

## Fallbacks & performance

- No WebGL2 shows a static page, and three.js is never downloaded (it lives in a lazily loaded chunk).
- Quality tiers change pixel ratio, MSAA, DOF taps, reflection resolution and transmission. Resolution also drops automatically if frames run slow.
- `prefers-reduced-motion` gives shorter transitions, no idle drift, no auto-turn and no elastic drop.
