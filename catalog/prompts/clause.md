Build an interactive WebGL archive for the eyewear label CLAUSE®: 24 sculptural frames hang on wires from a steel rail in a concrete rotunda lit through an oculus. The visitor walks the rail, hovers frames to make them swing and turn, and clicks to hold one in the hand.

## Concept
A gallery, not a shop grid. Oversized frames, all generated in code, hang in a quiet rotunda with daylight, dust and a reflective floor. The camera moves like a film camera between set shots. When a frame is focused its neighbours swing apart, and changing collection reels every frame up and drops the new set on springs.

## Look
- Palette: page `#2f3032`, text `#f3f3f0` (62% when dim). One accent, acid lime `#d4ff3a` (hover `#e6ff7a`), with `#0b0b0c` text on it. Steel rail `#cfd1d4`.
- Type:
  - Inter Tight 400/500/600 for text; JetBrains Mono for numbers, refs and prices.
  - Micro labels: clamp(10px, 0.78vw, 12.5px), uppercase, tracking 0.2em.
  - Intro title: uppercase 400, clamp(40px, 4.1vw, 70px).
  - Product names: uppercase, up to 62px.
- Composition:
  - Header: "CLAUSE®" on the left, Archive/About/Journal centred (the active one lime), Back and Cart (0) on the right.
  - Intro: "Eyewear / Archive" top-left with a sub, "[24] Frames" top-right, and "Explore the collection" bottom-left with a pulsing lime dot.
  - Lime highlighter tags and a three-word staircase float in 3D by the rail.
  - A huge lowercase ghost word hangs behind it.

## Motion and interaction
1. Loader: the logo, "Calibrating archive", a mono counter 000–100 and a 1px lime bar.
2. Intro: the camera eases in over 3.4 s while depth-of-field blur clears. Title lines rise from 110% with a stagger, and the tags unblur.
3. Explore:
   - The intro type dissolves into blur.
   - The camera arcs round to face the rail on a curved path (2.7 s power3.inOut).
   - The ghost word "archive" slides up.
   - A segmented switch, Index / Solar / Optic, rises at the bottom: the active segment is dark and wide, the others lime.
4. Solar or Optic: the camera dollies in. The frames reel up centre-out (0.045 s per step), swap, and drop with elastic.out(1, 0.45) over 1.5 s. The ghost word becomes "solar / frames".
5. Hover:
   - The frame turns to face you, scales 1.5x and follows the cursor slightly.
   - Its neighbours slide apart and swing as damped pendulums.
   - A lime name chip wipes in and tracks it, with the ref and price below.
6. Click to inspect:
   - The camera pushes in and the background defocuses.
   - A right panel staggers in.
   - Drag turns the frame with inertia, and after 2.5 s idle it auto-turns.
   - Arrows step through the frames. "Add to cart" bumps the header count in lime.
7. Keyboard: arrows, Enter, Esc. Touch: drag to pan, tap to focus, tap again to inspect.

## Content
- Title: "CLAUSE® — Eyewear Archive".
- Intro: "Eyewear Archive", "A curated collection of experimental eyewear.", "[24] Frames".
  - Tags: "Rare frames", "Hand-finished", "2K27". Stairs: "Sculpted / Wraps / Shields".
  - CTA: "Explore the collection".
- Browse: "Solar — 12 frames", "Hover to reveal · Click to inspect".
- Solar CL-S01–S12: Vanta, Meridian, Acid Halo, Obsidian Blade, Glasshouse, Ember, Silverline, Nocturne, Prism, Flux, Kestrel, Lumen.
- Optic CL-O01–O12: Radius, Axis, Fragment, Terra, Halcyon, Node, Orbit, Strata, Echo, Vector, Sable, Pale.
- Panel:
  - "01 / 12", "Close ✕".
  - Frame / Lens / Size / Weight, e.g. "Gloss graphite nylon", "Smoke, cat. 3", "68□14—128", "24 g".
  - "€ 340", "Add to cart", "Drag to rotate".

## Imagery and assets
No model files or images.
- Frames: generate each from parameters at real size, scaled 3.4x.
  - A superellipse lens outline (exponent 2 = oval, 4 = soft rectangle, below 2 = faceted) with sweep, cat-eye lift and taper.
  - An extruded rim and brow, a wrapped front and bulged lenses.
  - Bridge, hinges and temples, or a single shield visor instead.
- Materials (MeshPhysicalMaterial): chrome, titanium, translucent acetates with transmission, and mirrored, iridescent or gradient lenses.
- Rotunda: unlit shaders with hand-baked light. Board-formed concrete, an oculus, a light shaft, dust, one column and a blurred planar-reflection floor.

## Build
- Stack: Vite + TypeScript + Three.js r187 (WebGL2) + GSAP. Fontsource Inter Tight and JetBrains Mono.
- Structure:
  - `catalog`: the frame parameters.
  - `EyewearFactory`: builds the frames.
  - `materials`: frame and lens materials with a PMREM environment.
  - `Archive`: rail, springs, pendulums, swap.
  - `Room`: the rotunda.
  - `GhostText`: canvas-texture type placed in 3D.
  - `CameraRig`: shots and curved moves.
  - `PostFX`: depth of field, light bloom, grain, vignette.
  - `Experience`: state machine and picking.
  - `Interface`: the DOM layer.
- Performance:
  - Tiers set DPR (1.75 / 1.3 / 1), DOF taps, reflection resolution and transmission (off on low).
  - Drop resolution when frames run slow.
  - Phone: no centre nav, and the panel docks at the bottom.
  - Lazy-load three.js. Without WebGL2, show a static page.
  - Reduced motion: short transitions, no idle drift, no auto-turn, no elastic drop.
