# ABYSS — immersive WebGL hero

Real-time hero for an experimental creative studio: a flight through a dark
procedural ocean of bioluminescent jellyfish, ctenophores and plankton. Built with
Vite, TypeScript, Three.js, custom GLSL and GSAP. No video, no external scene engine.

```bash
npm install
npm run dev        # http://localhost:5174
npm run build      # typecheck + production bundle in dist/
```

URL flags: `?debug` opens a live tuning panel · `?quality=low|medium|high` forces a tier.

## Where things live

| Area | File |
| --- | --- |
| **All tunables** (density, glow, palette, camera, interaction, transformation, post, audio) | `src/config.ts` |
| Shared GLSL: path, wrapping, cursor field lookup, sprite DOF, jellyfish anatomy, dissolve key | `src/webgl/shaders/chunks.ts` |
| Population (shoals on the sides and floor), organism geometry, bell/tentacle shader, particle cloud | `src/webgl/objects/Jellyfish.ts` |
| Plankton, marine snow and out-of-focus foreground motes | `src/webgl/objects/Plankton.ts` |
| Screen-space "disturbed water" field driven by the cursor | `src/webgl/CursorField.ts` |
| Camera flight, wheel/touch boost and reverse, hover stop, tilt, banking | `src/webgl/CameraRig.ts` |
| Light shafts + depth scatter, lens blur, selective bloom, CA/grain/vignette | `src/webgl/post/PostFX.ts` |
| Render loop, transformation spring, adaptive resolution, debug panel | `src/webgl/Experience.ts` |
| Interface reveal, explore button, sound toggle | `src/ui/Interface.ts`, `src/style.css` |

## How the key effects work

- **Endless ocean.** Each organism stores a base depth; the vertex shader wraps it
  into a window travelling with the camera and places it around the winding path.
  Organisms grow and brighten as they come out of the far fog. The camera follows
  the same path on the CPU (`src/webgl/world.ts` generates the GLSL version).
- **Jellyfish.** One instanced draw call. Every vertex stores only (kind, a, b);
  the shader builds the bell (pulsing contraction, rippling margin), camera-facing
  tentacle and oral-arm ribbons (travelling waves, contraction lag, current drift).
  The fragment shader adds fresnel rims, radial canals, gonads, nematocyst beads
  and iridescent comb rows. Three species: moon jelly, long-tentacled bell, comb jelly.
- **Cursor.** A small ping-pong texture stores a displacement field shaped like
  `(d/R)·e^(−d²/R²)`. It yields quickly and settles over ~0.75 s. Organisms
  sample it at their projected centre, and tentacles also sample it per vertex,
  so tips lag and bend. The same field raises their glow.
- **Organism → plankton.** One progress value (a critically damped spring)
  drives both the mesh and ~190k GPU particles. Each particle is tied to a patch
  of a specific organism and leaves exactly when `dissolveKey()` dissolves that
  patch. Positions are a pure function of progress and time, so the effect can
  be interrupted and reversed at any frame. The wave starts at the button and
  spreads outwards.
- **Depth of field.** Point sprites grow into soft bokeh discs away from the focus
  distance, out-of-focus organisms lose detail, and a lens pass blurs the frame
  edges and the bottom foreground.

## Audio

Drop a looping `ambient.mp3` (or `.ogg/.m4a/.wav/.webm`) into `src/assets/audio/`.
It is discovered at build time, so when absent nothing is requested and no 404 occurs;
a synthesised deep-water ambience (drone, swell, distant tones, bubbles, long reverb)
is used instead. Sound starts muted; the hover transformation sweeps a low-pass filter.

## Accessibility & fallbacks

- `prefers-reduced-motion`: slower flight, minimal tilt, no chromatic aberration, simpler reveal.
- No WebGL2 (or a lost context): a static CSS backdrop. three.js is never downloaded.
- Touch: swipe to fly or reverse; press and hold the arrow to transform. Keyboard: hold Enter/Space on the button.
