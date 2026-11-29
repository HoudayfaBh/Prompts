# OBSIDIAN — immersive WebGL hero

Real-time hero for an experimental design studio: a flight through a procedural
valley of obsidian crystals, volcanic rock and embers. Built with Vite,
TypeScript, Three.js, custom GLSL and GSAP.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production bundle in dist/
```

URL flags: `?debug` opens a live tuning panel · `?quality=low|medium|high` forces a tier.

## Where things live

| Area | File |
| --- | --- |
| **All tunables** (density, glow, colours, camera, interaction, post, audio) | `src/config.ts` |
| Shared GLSL: path, terrain, wrapping, cursor field, dissolve key, atmosphere | `src/webgl/shaders/chunks.ts` |
| Procedural crystal clusters, shards, rocks, surface sampler | `src/webgl/geometry/crystalGeometry.ts` |
| Instanced formations + obsidian shader | `src/webgl/objects/Formations.ts` |
| Terrain (GPU heightfield, lava-crust fissures) and sky | `src/webgl/objects/Terrain.ts` |
| Ambient embers/ash and the crystal → ember swarm | `src/webgl/objects/Particles.ts` |
| Camera flight, wheel/touch boost, tilt, banking | `src/webgl/CameraRig.ts` |
| DOF + haze pass, selective bloom, grain/CA/vignette | `src/webgl/post/PostFX.ts` |
| Render loop, transition spring, adaptive resolution | `src/webgl/Experience.ts` |
| Interface reveal, explore button, sound toggle | `src/ui/Interface.ts`, `src/style.css` |

## How the key effects work

- **Endless world** – every instance stores a base `z`; the vertex shader wraps it
  into a window that travels with the camera and plants it on `terrainH()`. The
  camera follows the same path functions on the CPU (`src/webgl/world.ts`).
- **Cursor** – each shard's centre is projected to screen space and pushed along
  the camera's right/up axes with a soft falloff; glow uses a per-pixel
  screen-space falloff plus a real point light at the cursor.
- **Crystal → ember transformation** – one `uProgress` uniform (driven by a
  critically damped spring) feeds both the crystal dissolve and ~64k GPU
  particles. Each particle is pinned to a crystal surface point and leaves when
  `dissolveKey()` burns that exact patch away. Positions are a pure function of
  progress and time, so the effect is reversible and interruptible at any frame.

## Audio

Drop a looping `ambient.mp3` (or `.ogg/.m4a/.wav`) into `src/assets/audio/`.
It is discovered at build time, so when absent nothing is requested and no 404
occurs; a quiet synthesised ambience is used instead. Sound starts muted.
