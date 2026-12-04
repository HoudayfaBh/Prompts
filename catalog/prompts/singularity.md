Build SINGULARITY: one unbroken scroll-driven shot through a ray-traced black hole, the dark beyond its horizon and a wormhole, and back to a chair, printed like grainy 1960s science-journal plates. Quiet wonder.

## Concept
A man leaves his chair to look at the strangest thing in the sky. Over 25.5 screens he falls in, crosses a line that can only be crossed once, passes through a tube of torn paper, and finds another human being in the same chair. The ending gives the chair to the visitor. Keep every line to wonder and the limits of knowledge: never deny or sidestep God, never use chance or fate as an explanation, no eternal return, no cosmic hand or figure. Teal means toward you, red away.

## Look
- Palette: void `#060606`, bone `#e9e4d7`, ink `#0b0b0b`, page `#fbf9f1`, teal `#4cc3dd`, coral `#ff6a45`, giant red words `#ff7a58`, mono digits `#b52b0c`.
- Type:
  - Noto Serif Display Variable at 800 for the giant words: font-stretch 65–76%, tracking −0.03em, line-height 0.84.
  - STIX Two Text Variable for body text at clamp(20px, 1.85vw, 31px).
  - Courier Prime for hints.
- First screen: "SINGULARITY" spans the full width along the bottom, stretched tall, drawn into a texture behind the hole so the lensing bends it. The black hole sits upper-middle, its accretion disc made of handwritten chalk equations. A tiny man in a long dark coat sits on a chair on the T. The deck line is top-left; a difference-blend bar holds "Singularity", "Notes" and "Sound".

## Motion and interaction
1. A veil fades out over 1.6 s. The hole follows the cursor on a critically damped spring, and the disc turns slowly.
2. Scroll 0.2–4: the letters fall into the hole, the man grows to 72% of the screen height, "infinity" (29vw) rises behind him, and the hole zooms to fill the screen.
3. The fall (4.1–9.2): he falls backwards past a tumbling chair. Two clocks use the exact free-fall solution for 6.5 billion suns: "Their clock" stops near 12 h, "Your clock" runs to years, then "still counting". He reddens; five red copies fan out with cursor x; "for ever" rises in red.
4. Past the line (9.15–12.2): darkness, with the cursor as the only lamp on a wall of writing. A blown-out match glows. "It is tonight." stretches 26× tall into threads.
5. Through (12.2–17): ray-march a curved tube lined with torn paper, with debris and single words drifting inside. Scroll speed drives the drift, and the cursor steers.
6. The other (15.6–20.5): on a white page, a seated headless figure faces you, its head a small black hole rendered in negative. It turns toward the cursor, with huge words behind it. Brushing the coat reveals an engraved cosmos inside the outline, and the mask slowly heals.
7. The moth (20.35–22.65): an emperor moth flaps up to fill the page, and a Lorenz attractor (σ 10, ρ 28, β 8/3, RK4, 15,000 points) draws over it. Two lives run along it in black and red from 0.506127 and 0.506; a click restarts both at the nearest point.
8. The end (22.6–25.5): the page tears along the moth's body, and "Sit down" returns to the top.
- A right-edge dot stretches with scroll speed and turns teal going down, coral going up.

## Content
- Deck: "The more we see of the universe, the more there is to wonder at."
- Lines:
  - "There is a place where every equation we have gives the same answer."
  - "It is not a number. It only marks the place where our knowledge ends."
  - "So someone goes to look."
  - "Nothing happened."
  - "You went to the far end of the sky and found a human being."
  - "You do not have to be a scientist to wonder. You only have to look up."
  - "The chair is yours."
- Words behind the figure: "someone is already here", "look at the rest".

## Imagery and assets
Generate high-contrast black-and-white photographs with coarse grain: the man on a wooden chair from behind, the empty chair, the man falling (plus a red copy), a crumpled paper ball, a dead match, a chalk-equation blackboard, a torrent of torn paper, drifting objects, a headless seated figure with a registered twin filled with an engraved cosmos, and an emperor moth. Key cut-outs from green. The hole, tube, grain and tear are procedural GLSL.

## Build
- Stack: Vite + TypeScript, raw WebGL2, Lenis (lerp 0.085, wheelMultiplier 0.85). No 3D library.
- Structure: `main.ts` (the score, everything a function of screens scrolled), `stage.ts` (targets, canvas type), `glsl.ts` (hole integrating u″ = −u + 1.5u² per pixel, tunnel, figure, dark, print), `marks.ts` (moth, attractor).
- Performance: render to a target, add a 5-level bloom, print with grain; after 40 slow frames drop to 0.82 scale. Phones: 72 hole steps (not 118), 40 tunnel steps (not 64), scale 0.62, no bloom, DPR ≤ 1.5, native scroll. Reduced motion: no Lenis, frozen shader time. No WebGL: plain words and pictures.
- Sound, off until pressed: low air from filtered noise, wind in the tube that follows scroll speed, and a soft knock on clicks. No music.
