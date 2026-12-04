Build SINGULARITY PREVIEW: a short scroll-driven landing page in three scenes, a crumpled page of equations lit only by the cursor, a wormhole that opens in it, and a figure waiting on the other side. Printed like grainy 1960s science-journal plates. Quiet wonder.

## Concept
About 7.5 screens of scroll, one continuous shot. The page of everything we have worked out is pulled flat into threads; a hole opens in the threads; you travel down a curved tube of torn paper and come out on a white page where someone is already sitting in a chair. Keep every line to wonder and the limits of knowledge: never deny or sidestep God, never use chance or fate as an explanation, no cosmic hand or figure.

## Look
- Palette: void `#060606`, bone `#e9e4d7`, ink `#0b0b0b`, page `#e9e4d6`, teal `#4cc3dd`, coral `#ff6a45`.
- Type:
  - Noto Serif Display Variable at 800, font-stretch 65%, tracking −0.03em, for the title; 700 at 76% for the deck.
  - STIX Two Text Variable for body lines at clamp(20px, 1.85vw, 31px).
  - Courier Prime for the one hint.
- First screen: black. A crumpled ball of graph paper covered in handwritten equations sits centred in the upper two-thirds, inside a slow spiral of chalk writing. "SINGULARITY" spans the full width along the bottom in bone. The deck is top-left; a difference-blend bar holds "Singularity" and "Sound"; a thin progress rule on the right edge.

## Motion and interaction
1. A veil fades out over 1.6 s, and the paper fades up. The cursor is a lamp: a soft double-Gaussian pool of light that brightens both the spiral writing and the paper under it. With no cursor movement the lamp drifts slowly on its own.
2. Scroll 0.35–1.35: the title stretches 22× tall and fades; the paper, the writing and the dark are squeezed toward the centre line until they are only vertical threads.
3. Scroll 1.5–4.6: a ragged hole opens in the threads, which part round it like water round a stone. Behind it, ray-march a curved tube lined with torn paper and engravings, with debris and single words ("before", "still", "here") drifting inside. Scroll speed drives the drift and tints near/far coral and teal; the cursor steers. The far end shows the white page, so the figure grows into view before you arrive.
4. Scroll 4.6–7.55: on a white page, a seated headless figure in a long coat faces you, its head a small black hole rendered in negative that turns toward the cursor. Huge black words sit behind it, bent around the head: "someone is already here", then "look at the rest". Hovering the coat brushes it open to an engraved cosmos inside the outline (the mask slowly heals); at "look at the rest" the whole coat opens and the page holds there.
- The right-edge dot stretches with scroll speed and turns teal going down, coral going up.

## Content
- Deck: "The more we see of the universe, the more there is to wonder at."
- At the hole: "An equation can have two ends." / "No one has ever found the other. Imagine it."
- On the page: "You went to the far end of the sky and found a human being. Even the iron in your blood came down from the stars."
- Hint: "Open the coat" (touch: "Draw on the coat").

## Imagery and assets
High-contrast black-and-white photographs with coarse grain: a crumpled paper ball of graph paper with handwritten equations on black, a chalk-equation texture for the spiral writing, a torrent of torn paper and engravings for the tube wall, a 3×3 sheet of drifting objects on transparency, a headless seated man in a long coat on a chair (transparent), and a registered twin of the same figure whose coat is filled with an engraved cosmos. The writing spiral, threads, tube, black-hole head, grain and bloom are procedural GLSL.

## Build
- Stack: Vite + TypeScript, raw WebGL2, Lenis (lerp 0.085, wheelMultiplier 0.85). No 3D library.
- Structure: `main.ts` (the score, everything a function of screens scrolled, mapped onto the scene timings), `hero.ts` (the opening shader), `stage.ts` (targets, glow, print, the white page), `glsl.ts` (black-hole head integrating u″ = −u + 1.5u² per pixel, tunnel, figure, print).
- Performance: render to a target, add a 5-level bloom, print with grain and vignette; after 40 slow frames drop to 0.82 scale. Phones: 72 hole steps, 40 tunnel steps, scale 0.62, no bloom, DPR ≤ 1.5, native scroll, smaller textures. Reduced motion: no Lenis, frozen shader time. No WebGL: plain words.
- Sound, off until pressed: low air from filtered noise and wind in the tube that follows scroll speed. No music.
