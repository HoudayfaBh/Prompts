Build a product page for a trail shoe made for the dark: the cursor is a headlamp sweeping a black contour map and a photoreal 3D shoe whose ribs flare back at you.

## Concept
The hour before light on a mountain. The cursor is a headlamp: retroreflective ribs and ground contour lines blaze where you aim. Hold the shoe to load its foam, release and a shockwave runs through the map. Scrolling is a climb from 412 m to 2,482 m: details, four colourways, the shoe lifting apart into six layers, then first light.

## Look
- Palette: night `#07090b`, ink `#eceae4`, dim `#98a1a5`, lamp `#ffe1ae` (accents, altimeter), hairlines `rgb(236 234 228 / .15)`. Hero shoe Nadir: body `#101a33`, ribs `#0c0d12`, foam `#cfd2f4`, accent `#ff5a2a`, nacreous metallic upper. Rack: Ember `#e8421a`, Lichen `#c3cf2e`, Heather `#b54fae`, Rime `#a9c7d6`.
- Type: Anybody Variable (width axis) for display: headings italic 800, clamp(34px, 5vw, 92px), line-height .98; nav 500 13px. Instrument Sans Variable body 400, clamp(14px, 1.02vw, 17px). CTA is an ink parallelogram (12px clip-path slant).
- Composition: the shoe floats centre (about 58% of width, toe left) over near-black terrain with fine contour lines. The wordmark STRIDE is a landform in the map, contours climbing its sides. Fixed bar: logo, centred nav, "Sound off", "Bag" with a lamp-coloured count. Thin altimeter down the right edge. Bottom row: specs, buy button, hold ring.

## Motion and interaction
1. Loader: the logo strokes itself as the mesh loads; veil fades 0.5 s. The shoe rises and turns in over 2.6 s (power2.out); UI arrives from y 14; at 1.75 s the shoe strikes the ground once by itself.
2. Headlamp: a soft cone follows the pointer on a spring (k 70, damping 15); until the pointer moves it wanders on a slow Lissajous. Contours (every 5th bolder) light warm with a spectral shimmer; the shoe casts a blurred shadow away from the lamp and tilts toward the pointer.
3. Hold the shoe (or Space): a ring fills, the foam squashes. Release: the shoe hops and a ripple expands through the map (up to 4, 3.2 s each); the label reads e.g. "84% of it came back". Drag while holding to spin; it springs home.
4. Scroll is smoothed (exponential, 11/s); the altimeter counts 412 to 2,482 m.
5. Build: hover or click a detail and the shoe springs to its angle and zoom; an SVG wire with a glowing dot links the point on the shoe to the text.
6. Rack: four cards, each a scissored viewport into the same canvas with its own shoe in daylight. Hover grows flex 1 to 1.75, tints the terrain, turns the shoe to the pointer and reveals sizes 38 to 45; a size adds to the bag.
7. Layers (560vh, pinned): the shoe separates into six layers; each step isolates one, shows its note, lights a weight-bar segment and counts grams.
8. Headings land letter by letter (rise from 108%, 0.018 s stagger) while width jumps 60 to 148 then settles at 112. Hovering links sends a width wave through their letters.
9. After the layers the sky warms to rust and a low sun lights the terrain.

## Content
- Hero: "Built for the hours before light." / "Glass beads in every rib. Aim your lamp at them." Specs: "218 g", "6 mm drop", "5 mm lugs". CTA "Nadir, €240". "Press and hold the shoe to load the foam".
- Nav: Build, Shoes, Layers, Questions.
- "Nothing on it is decoration." Details: Contour upper, Knit collar, One-pull lace, Split foam, Reversed lugs. "Take it apart".
- "One last, four grounds." Ember (Dry rock, €210), Lichen (Wet loam, €195), Heather (Moor and bog, €195), Rime (Snow and ice, €225).
- "Six layers, 218 grams.": Upper, Sockliner, Upper foam, Carbon plate, Lower foam, Outsole (62/14/48/19/33/42 g).
- "Before you go up." FAQ accordion. Footer: giant STRIDE landform, "We write four times a year, when a shoe is ready." "Sign up".

## Imagery and assets
- Generate a lateral product render of an original trail shoe: grey ripstop upper, raised near-black ribs flowing like contour lines, sculpted knit collar, faceted white rocker midsole, 5 mm chevron lugs, no logos. Add front, back, top and medial views, make a mesh with an image-to-3D tool, split six layers and bake normal and material-ID maps so one shader paints every colourway.
- Terrain: procedural tileable noise baked once to 1024px; wordmark: a canvas distance field of "STRIDE" in Anybody 800 ultra-expanded, slanted.

## Build
- Stack: Vite + TypeScript, Three.js r187 (MeshPhysicalMaterial patched via onBeforeCompile, Meshopt-compressed geometry), GSAP, Fontsource.
- Structure: `stage` (pose per scroll, strike, layers, rack viewports), `shoe` (mesh, material, night and day environments), `ground` (terrain, wordmark SDF, ripples), `post` (6-level bloom, filmic curve, scroll-speed chromatic edge, grain), `ui` (letters, rack, bag), `sound`.
- Performance: DPR cap 1.75 (2 under 800px); half-size maps on small GPUs; if frames run long, scale DPR to 0.78 then 0.6. Under 900px: no nav or wire, stacked cards with sizes always shown, native scroll. prefers-reduced-motion: no letter animation, instant intro and jumps.
- Sound (off until toggled, synthesised): wind that brightens with altitude and scroll speed, a thump and gravel on release, small gravel ticks on each change.
