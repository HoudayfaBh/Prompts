Build CHRONOS, a site for an independent watchmaker that follows one second through a working mechanical movement of 131 code-made parts, then turns into a shop for four watches whose steel dials you colour by choosing a temperature.

## Concept
One set of parts is laid out, assembled, turned over, knolled, stacked and worn down one long pinned stage. The story is the second: the hour cut into sixty and sixty again, a heron's wingbeat, the wheels that pass force from mainspring to balance, and a steel dial heated until its oxide turns blue.

## Look
- Palette: bench sage `#c0cbbb`, ink `#0d1712`, night `#0b110e`, ruby `#b3123f`, paper `#eceee7`. Dial tempering scale: 180°C `#babdbe`, 222 straw `#e2c987`, 251 bronze `#b3702d`, 272 purple `#6f2744`, 291 violet `#2b2f9c`, 301 blue `#1a4dba`, 314 cornflower `#2a7bcb`, 344 grey blue `#93adb9`.
- Type: Imbue (variable) for display: weight 300, `opsz` 100, tracking -0.028em, line-height .86. Host Grotesk for text, 16px/1.42.
- Composition: "One second, / made by hand" spans the width at the top (`min(15.6vw, 29svh)`). Across the middle the watch's twelve layers stand in an angled row, crystal to case back, on sage paper with an engine-turned engraving. Lede bottom left, "Click any part to look closer" bottom right. Bar: logo, nav, live HH:MM:SS, "Listen", "Bag (0)".

## Motion and interaction
1. Hero rests until asked: a part under a resting cursor (0.11s) eases forward and is named; click or arrow keys open it, the rest go slightly out of focus. The paper's light circles once a minute and leans toward the hand.
2. Scroll (Lenis, lerp 0.085) drives a score counted in screens over a 25-screen sticky stage: the row assembles into the watch (0.45–1.5); sixty ticks bend between ruler, ring, rays, protractor and clock; the rays cut the page (2.0–2.55).
3. The page goes dark and a heron chronophotograph builds across it, a sixth exposure following the hand (3.9–5.5).
4. The movement shows its back; the pointer becomes a lamp raking the bridges (6.75–7.7).
5. All 131 parts knoll into a grid, named on hover (8.7–9.5), then stack into a column.
6. Six stations (11.3–18.0): barrel, centre, third, fourth, escape wheel, balance, each with a giant degrees-per-second numeral (0.014°, 0.1°, 0.8°, 6°, 60°, 2,800°). Hold to wind the barrel (reserve to 72h); hold to stop the balance.
7. Dial: cut on a rose engine (19.1–20.0), then heated from 180 to 304°C with a live degree readout (20.3–21.5).
8. Choose: parts close into the worn watch. Pick hands, strap, and drag a 212–336°C slider that recolours and names the dial colour. "Reserve this watch".
9. Every gear runs from one clock at five beats a second showing the visitor's time.

## Content
- Nav: The second, The parts, The force, The dial, The watches.
- "A Chronos is 131 parts and seven weeks of one person's work." / "The hour was cut into sixty small parts." / "Then each was cut a second time." / "One second is long enough for this." / "Nobody will see most of this." / "131 parts" / "A watch is an argument between two springs." / "First it is cut." / "Then it is heated."
- Watches (one to four hands): Hora "The hour, read to five minutes." CHF 14,800; Prima "The hour, cut into sixty." 16,400; Secunda "And cut again." 18,900; Tertia "And once more." 34,500.
- Then: "One person makes it." (choose a watchmaker), "Tried in six positions" (a timing strip, one dot per beat), "For the bench and the wrist" (straps, tools), footer "You have been here for 0 seconds. It has beaten 0 times."

## Imagery and assets
- The watch is procedural: plates cut to outlines with polished bevels, ogive teeth on a real 18,000 vph train (84→12, 80→10, 75→10, 70→7, 15-tooth escape wheel), coiled springs, bridges traced from a distance field. One metal shader finishes every zone: Geneva stripes, perlage, snailing, frosting, graining, polish.
- Render the watch and use it as reference for image-model photographs: straps and tools from above on sage paper; a man's hands at the bench setting the balance with brass tweezers (no face); a wrist in a bottle-green coat wearing it (16:9); five heron exposures on black, Marey style.

## Build
- Stack: Vite + TypeScript, Three.js r187, Lenis, custom GLSL.
- Structure: `train.ts` (angles from beats), `forge.ts` (geometry), `calibre.ts`/`watch.ts`, `metal.ts`/`light.ts` (finishes, studio cube map, shadow), `dial.ts`, `poses.ts`, `track.ts`, `main.ts` (score, camera), `shop.ts`.
- Performance: compile everything before showing; never resize the canvas while visible; when frames arrive late, lower render scale by 0.84 steps to 0.55. Phones: own compositions, no focus blur or corner shade, fewer reflection taps, 1024 shadow map, DPR 1.5, native scroll. Without WebGL2, a plain page. Reduced motion: native scroll, the row appears at once and holds still.
- Sound: off until "Listen". Synthesised escapement ticks only (unlocking, impulse and drop, from filtered noise) on each beat, muffled through the closed case and brighter when opened.
