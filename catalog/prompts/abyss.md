Build a full-screen WebGL hero for an experimental creative studio called ABYSS: an endless slow flight through a dark procedural ocean of glowing jellyfish and plankton. Hovering one round button stops the camera and dissolves every organism into drifting light.

## Concept
The page is a dive. The camera glides along a winding path, with dense shoals of bioluminescent animals on the sides and floor and a clear dark tunnel in the centre for the headline. The cursor disturbs the water: animals near it are pushed aside, their tentacles lag, and they glow brighter. Hold the explore button and the flight eases to a stop while each organism breaks into particles. They reassemble the moment you leave.

## Look
- Palette: background `#02080F`, cyan `#65DDEB`, blue `#5478C9`, violet `#9690D8`, text `#EDF4F5` (dim at 72%).
- Type:
  - Headline: Antonio 400, clamp(76px, 12.4vw, 216px), line-height 0.9, one line.
  - Wordmark: Manrope 600, 17px, tracking 0.32em, with a cyan full stop.
  - Nav and corner labels: Manrope 500 at 10.5–11.5px, uppercase, tracking 0.24–0.26em.
- Composition:
  - Header: "ABYSS." on the left, nav on the right ending in a solid ivory pill.
  - Centre: the headline, a dim lede, and a 66px ring button with an arrow.
  - Bottom-right: "Scroll to explore", a hairline, and a five-bar sound toggle.
  - Organisms dim behind the type.

## Motion and interaction
1. Loader: a pulsing 7px ivory dot. The scene then fades in over 2.8 s, and organisms swell and brighten as they emerge from the far fog.
2. The headline is split into letters that rise from 105% and unblur from 10px (2.0 s expo.out, 0.055 s stagger). The header, lede, button (elastic.out) and corner follow between 1.3 s and 2.35 s.
3. Idle flight: 3.1 units/s along summed sines, with look-ahead, a soft bob and banking into curves. The cursor tilts the camera slightly, damped.
4. Wheel or swipe adds a decaying boost of up to ±26, so scrolling up flies backwards. The page never scrolls.
5. Cursor field: a ping-pong texture holds a displacement shaped like (d/R)·e^(−d²/R²), with R = 0.24 of the screen height, settling in about 0.75 s. Organisms sample it at their centre and tentacles per vertex, so the tips lag. Glow rises up to 1.8x.
6. Explore button:
   - It pulls magnetically within 120px.
   - Hover, touch hold or held Enter/Space drives a critically damped spring at 1.45 rad/s.
   - The camera stops, and organisms dissolve patch by patch outward from the button.
   - Bloom rises, the SVG ring fills with the progress, the headline tracking opens and the lede dims.
   - Release reverses from any point.
7. Jellyfish pulse 0.28–0.62 times a second with rippling margins. Comb jellies show iridescent rows.

## Content
- Title: "ABYSS — Experimental creative studio".
- Nav: Work, Studio, Journal, pill "Let’s talk".
- Headline: "Go beneath." Lede: "Exploring what lies beyond the visible."
- Corner: "Scroll to explore", "Sound off" / "Sound on".

## Imagery and assets
No images, video or models: everything is procedural GLSL.
- Organisms: one instanced draw of about 2,600. Each vertex stores only (kind, a, b), and the vertex shader builds the pulsing bell, tentacle ribbons and oral arms with travelling waves.
- Species: moon jelly, long-tentacled bell, comb jelly.
- Fragment shading: fresnel rims, radial canals, gonads, nematocyst beads.
- Layout: organisms fill a tube around the path (clear radius 4.6, outer 27), mostly in shoals near the floor. They wrap within a 170-unit window that travels with the camera.
- Particles: about 46,000 plankton points and 260 out-of-focus motes. Each organism has 72 dissolve particles tied to its patches, so the dissolve is a pure function of progress and time.

## Build
- Stack: Vite + TypeScript + Three.js r187 (WebGL2) + GSAP. Fontsource Antonio and Manrope.
- Structure:
  - `config`: all tunables.
  - `CameraRig`: flight and boost.
  - `CursorField`: the water texture.
  - `Jellyfish` and `Plankton`: organisms and particles.
  - `PostFX`: a faint light-shaft atmosphere, lens blur at the edges, bloom, chromatic aberration, grain and vignette.
  - `Interface`: the DOM layer.
- Performance:
  - Choose a tier from device signals:

    | Tier | Density | DPR |
    |---|---|---|
    | High | 100% | 2 |
    | Medium | 58% | 1.5 |
    | Low (phones) | 30% | 1.25 |

  - Low also drops chromatic aberration.
  - Adapt pixel ratio from frame times.
  - Lazy-load three.js. Without WebGL2, show drifting radial glows in CSS.
  - Reduced motion: slower flight, minimal tilt, fade-only reveal.
- Sound (muted until toggled): a synthesised deep-water ambience with a low rumble, a brown-noise swell, bubbles and a long reverb. While dissolving, sweep a low-pass from 5200 Hz down to 420 Hz.
