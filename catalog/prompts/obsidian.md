Build a full-screen WebGL hero for a design studio called OBSIDIAN: an endless slow flight down a dark volcanic valley of black glass crystals and cracked lava crust. The cursor warms and parts the crystals, and holding a round button burns them into embers.

## Concept
The studio's name becomes a place. The camera drifts down a winding valley between walls of faceted obsidian. Amber light leaks from fissures, and a cool key light turns the glass into black mirrors. The cursor is a warm hand that parts and lights the shards. Holding the button burns every crystal into embers, which reform on release.

## Look
- Palette: obsidian `#040405`, rock `#0a0909`, ground `#060506`, sky `#010102` to a `#100d0b` horizon, fog `#090808`. Amber `#ff7424`, volcanic glow `#ff5a14`, embers `#ffc58a` to `#d9440f`, ash `#8d8781`, key light `#a9bad6`. UI cream `#f2ede4`, ink `#12100e`.
- Type:
  - Unit: `--u = min(100vw/1600, 100vh/900)`.
  - Headline: Antonio 400 at 156u, line-height 0.92, one line.
  - Manrope for the rest: wordmark 700 at 19u, tracking 0.32em, with an amber full stop; nav 13.5u uppercase; lede 20u.
- Composition:
  - Header: "OBSIDIAN." on the left; Work / Studio / Journal and a cream pill "Let’s talk" on the right.
  - Centre, slightly low: the headline, a two-line lede and a 62u ring button with an arrow.
  - Bottom-right: "Scroll to explore", a hairline, and a speaker icon (waves when on, a cross when muted).

## Motion and interaction
1. A pulsing dot on black fades out when the scene is ready. The scene fades up over 2.6 s, then the embers appear.
2. Headline words rise from 110% with a 2° tilt (1.6 s expo.out, 0.1 s stagger). The header, lede lines, button (elastic.out from 0.6) and corner follow between 1.1 s and 2.1 s.
3. Idle flight: 2.4 units/s at eye height 3.15, along summed sines, looking ahead and slightly down. The camera banks into curves, and the cursor tilts the view a little.
4. Wheel and swipe add speed of up to ±26, decaying, forwards or back. The page never scrolls.
5. Cursor:
   - Shards whose projected centre lies within 0.34 of the viewport height are pushed rigidly along the camera's right and up axes with a soft falloff.
   - Their facets reflect a warm glow, up to 1.9x.
   - A point light follows the cursor.
6. Explore button:
   - It pulls magnetically within 110px.
   - Hover, touch hold or held Enter/Space drives a critically damped spring at 2.1 rad/s.
   - The flight stops. About 64,000 ember particles, each pinned to a crystal surface point, leave exactly as their patch burns away.
   - Bloom rises and the SVG ring fills.
   - Release reverses from any frame.

## Content
- Title: "OBSIDIAN — Experimental design studio".
- Nav: Work, Studio, Journal, pill "Let’s talk".
- Headline: "Beyond the surface."
- Lede: "Shaped by curiosity." / "Defined by contrast."
- Corner: "Scroll to explore" and the sound icon.

## Imagery and assets
No images, video or models: everything is procedural.
- Crystal geometry, built in code: clusters, monoliths, shards, debris and rocks.
  - Triangles are un-indexed with flat facet normals.
  - A barycentric attribute drives edge glow, with quad diagonals flagged off.
  - A shard-centre attribute lets the cursor push shards rigidly.
- Instancing: about 3,000 clusters, 110 monoliths, 1,800 debris pieces and 1,300 rocks. Each wraps within a 150-unit window that travels with the camera, planted on the terrain height.
- Obsidian shader: near-black reflection, faint conchoidal ripples, sharp cool specular, and amber edges that fade with distance.
- Terrain: a GPU heightfield with a flat floor and steep walls. Fissures follow Voronoi borders, like cracking lava crust, with warm sub-surface light.
- About 3,800 ambient embers and ash motes.

## Build
- Stack: Vite + TypeScript + Three.js r187 (WebGL2) + GSAP. Fontsource Antonio and Manrope.
- Structure:
  - `config`: all tunables.
  - `world`: path functions shared by the CPU and GLSL.
  - `crystalGeometry`: builds the shards and rocks.
  - `Formations`: instancing and the obsidian shader.
  - `Terrain`: heightfield and fissures.
  - `Particles`: embers and the dissolve swarm.
  - `CameraRig`: flight, boost, tilt, bank.
  - `PostFX`: depth of field and haze, bloom, chromatic aberration, grain, vignette.
  - `Interface`: the DOM layer.
- Performance:
  - Choose a tier from device signals:

    | Tier | Density | DPR | DOF taps |
    |---|---|---|---|
    | High | 100% | 2 | 28 |
    | Medium | 60% | 1.5 | |
    | Low (phones) | 34% | 1.25 | 10 |

  - Low also drops chromatic aberration.
  - Adapt pixel ratio from frame times.
  - Phone: the headline wraps.
  - Lazy-load three.js. Without WebGL2, show amber CSS glows.
  - Reduced motion: slower flight, fade-only reveal.
- Sound (muted until toggled): a quiet synthesised ambience with a low rumble, a soft wind bed and occasional ember crackle. While transforming, sweep a low-pass from 18 kHz down to 480 Hz.
