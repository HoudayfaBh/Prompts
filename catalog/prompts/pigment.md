Build PIGMENT, a single-shot scroll story tracing a Dutch Golden Age painting back to where its colours came from: rich, dark, museum-grade, tactile.

## Concept
"Every colour was once something else." Over about 25 screens you fall from an oil painting of a colourman's apprentice into the blue of his jacket, down to its grains. Then you visit each origin in turn:
- lapis ground from a mountain
- ochre dug from earth
- red harvested from insects, and purple from the sea
- blue made in fire

A palette wheel follows. At the end the scroll flies sorted heaps of powder back into the picture. Each new plate sweeps up over the last like a sheet of paint, at exactly the scroll speed, behind a stencil-masked brush edge. The old plate drifts up slower (parallax 0.35) and darkens.

## Look
- Palette:
  - Base: background `#0d0a08`, ink `#efe6d6`, paper-plate ink `#1f1813`, accent `#8e9dff`.
  - Pigments: ultramarine `#2a44b8`, vermilion `#d63a28`, ochre `#c8923a`, verdigris `#3e9886`, lead white `#ede6d6`, bone black `#3a332d`, Egyptian blue `#2d79a9`.
- Type:
  - Libre Caslon Condensed Variable at 420 for headlines and numerals, with italics for emphasis. Hero size clamp(54px, 7.6vw, 150px), line-height 0.9. Lines rise out of a mask.
  - Schibsted Grotesk Variable at 420, 14px, for body.
  - Kickers: 11.5px uppercase in the accent colour.
- First screen:
  - The painting sits centred in a dark frame at 64% of the height.
  - The headline runs along the bottom.
  - Right side: a museum label ("No. 01 · Oil on oak panel / The Colourman's Table") listing six pigment buttons, each with a swatch and its origin.
  - Header: a chapter index on the left, a quartered four-colour mark with "PIGMENT" in the centre, and the pills "The palette" and "The painting" on the right.

## Motion and interaction
1. Loading: corner marks, a percentage, and the line "Grinding the colours".
2. Table: hovering a pigment button, or resting on the painting, turns the painting into a map of that pigment. Use an HSV map in the shader: matching areas keep their colour and the rest falls away. The headline changes to "This blue was once *a stone*."
3. Closer (scroll 0.45–3): the frame tilts and falls into the blue sleeve, from paint surface to grains. A "×" magnification counter climbs, and notes pin to points on the painting.
4. I Ground (3–6.4): a lapis stone with pinned notes. The cursor becomes a glass muller, and moving over the stone (or scrolling) grinds it. The dust heaps up and the word fills with blue.
5. II Dug (6.4–9.6): a dark cave wall. The cursor is a flickering torch, and scrolling sprays three ochre hand stencils onto the wall.
6. III Harvested (9.6–14.4): scrolling crushes cochineal and crimson spreads. Then 12,000 murex shells settle under a 1.4 g vial, with a running counter.
7. IV Fired (14.4–19.4): scrolling heats a crucible to 850 °C. It cools to Egyptian blue, then vermilion, Prussian blue and mauve paint themselves on.
8. The palette (19.4–21.5): a wheel of 24 swatches that rests while you scroll. Hover a swatch to read it; click to turn the wheel to it. Nothing is chosen on arrival. Use Kubelka–Munk mixing to trace any colour to its closest recipe of up to three pigments.
9. Back to the table (21.5–25.3): seven heaps, sorted by hue, fly back into the painting. Moving over it parts the grains down to the chalk ground.

## Content
- Lede: "Before colour came in tubes, it was *dug, ground, harvested* and *fired*. This is where it came from."
- Hero: "Every colour was once *something else.*"
- Section headlines:
  - "Colour is made of *grains.*"
  - "From *beyond* the sea."
  - "The oldest colour is *earth.*"
  - "Red came from an *insect.*"
  - "Purple came from the *sea.*"
  - "The first colour ever *made.*"
  - "Twenty-four colours, *four ways* to make them."
  - "Every painting *is a map.*"
- Prompts: "Move over the stone to grind it", "Your cursor is the torch".
- Footer: "Badakhshan, Oaxaca, Tyre, Almadén, Montpellier: one table in Holland held colour from half the world."

## Imagery and assets
Generate everything with an image model:
- The hero: a mid-17th-century Dutch oil painting of a young male apprentice in an intense ultramarine jacket, grinding blue with a glass muller at a table of pigment heaps, lapis, shells and jars.
- A macro of blue paint with craquelure.
- A micrograph of ultramarine grains.
- A romantic Kokcha valley with men leading mules.
- A firelit laboratory.
- A torchlit cave wall.
- Transparent cut-outs: lapis, cochineal on cactus, murex, a vial, two crucibles, jars, a powder heap, a palette and a muller.
- Rag paper.

Make the stencils, brush edges and grains procedurally.

## Build
- Stack: Vite + TypeScript, raw WebGL2, Lenis (lerp 0.075, wheelMultiplier 0.7), Fontsource.
- Structure: `scene.ts` draws plates from scroll (starts at 3.0, 6.4, 9.6, 14.4, 19.4, 21.5); `main.ts` moves one text container per plate and pins notes; `glsl.ts` has paint, HSV map, brush edge and heaps; `data.ts` the 24 pigments and tracer.
- Performance:
  - Phones (touch, or under 760px): smaller textures, DPR capped at 1.5, native scroll, and scroll-driven grinding without the cursor muller or torch.
  - Reduced motion: native scroll.
- Sound: none.
