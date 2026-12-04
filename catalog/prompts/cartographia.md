Build a scroll-told voyage drawn as a hand-coloured copperplate sea chart, where each symbol becomes the thing it stands for and the visitor ends by drawing the missing coast.

## Concept
A sixteenth-century sea atlas comes alive. The title is an archipelago of letters that the sea drowns. A compass rose gives the course; the chart tips back, the rose rises as the sun and the ship stands up off the paper. Then the sounding to "no bottom", the monster in the margin, the north wind leaving his corner, a night sky read with an astrolabe, landfall, and the blank marked TERRA INCOGNITA, where the visitor draws a coast that grows into land. The finished chart downloads as a PNG.

## Look
- Palette: ink `#11181d`, paper `#f3ead8`, sheet `#e9dcc0`, verdigris `#14796f` (page background), shoal `#2f9585`, deep `#0b4a4d`, abyss `#08262c`, vermilion `#e5452b` (sails, progress), gamboge `#f0b23c` (sun, rhumbs), night `#101a38`, dusk `#1c2c57`.
- Type: IM Fell Double Pica (regular, italic, small caps), 19px/1.32, for text. Young Serif for logo and big numerals: heading names clamp(34px, 5.4vw, 96px), latitude clamp(54px, 9.5vw, 168px), fathoms clamp(90px, 21vw, 340px) in `#2f9585`, blend lighten.
- Slips: paper boxes, 1.5px ink border, hard 4px 4px ink shadow.
- Frame: a neatline of alternating 48px chart ticks inset clamp(12px, 1.4vw, 22px), a vermilion progress bar down its right side. Top: "Cartographia" and a running italic position ("12° 34′ N, 8° 10′ W"). Right: a ten-tick plate index.

## Motion and interaction
1. Load: a vermilion bar on verdigris. The title engraves itself over 3.4 s: each plate's ink alpha stores when each line is cut, so a rising threshold draws it stroke by stroke. "Scroll to sail" nods below.
2. Scroll runs about 25 screens (smoothed at rate 7.5); one timetable in screens keys every scene. Water is a screen-sized wave-equation ripple that bends the engraved lines; pointer and ship drop ripples into it.
3. Course: point anywhere; the heading snaps to the nearest of 32 points, its name ("North-northeast") rises large at the bottom, and the rhumb line lights gamboge.
4. The tilt is the only perspective: the chart tips back, the rose rises as a rayed sun, the ship stands up; three instrument panels follow.
5. Sounding: a lead line sinks through ruled water whose lines swell until no paper remains; depths 20, 60, 110, 240, "no bottom" pass huge.
6. The monster's eye follows the pointer; the storm opens as an iris through its pupil.
7. Storm: lightning, rain and a ring cursor "Hold the helm" that fills as you hold, then reads "Steady".
8. Night: the rain stops mid-air and becomes stars. Turn the astrolabe's rule to the burning star for a latitude, shown large, gamboge when sighted.
9. Landfall: gamboge dawn, a coast drawing in, birds, a navigator (a man seen from behind), and a 2.5x spyglass following the pointer.
10. The blank: an engraved hand with a quill follows the pointer. Draw a closed line (too small: "That is a rock"); it grows shoals, hills, woods and towns over 4.6 s, and "IN" fades from TERRA INCOGNITA. Without a drawing, the pen draws a default coast as you scroll.
11. The chart: pull back to the whole sheet with route, ship, monster, wind and a cartouche with today's date and latitude. "Keep this chart" renders a 2880x1860 PNG; "Sail again" restarts.

## Content
Key slips: "Begin by losing everything. Put the old names under the water, and wait until there is nothing left to steer by." "Point anywhere. That is your course." "Time was kept in sand, speed was counted in knots, and north was borrowed from a stone." "Where the soundings ended, mapmakers drew a monster." "This is the blank. Press, and draw the coast you saw." Ending: "Every coastline was once somebody's hand, moving." Plates: The old names, The course, The sea, The sounding, The margin, The north wind, The other chart, Landfall, The blank, The chart. Buttons: "Let the pen draw it", "Draw it again".

## Imagery and assets
Generate every plate with an image model in one style: hand-cut copperplate engraving after a sixteenth-century Flemish sea atlas, crisp black line and cross-hatching, flat white, one flat spot colour at most, no grey, no lettering. Make the galleon first (vermilion sails, broadside) and use it as style reference for the rest: Boreas as a bearded old man's head blowing from storm clouds, a whale-like leviathan and its eye, sun, clouds, wave and swell strips, headland, coast, birds, lead line, astrolabe, instruments, the navigator, a man's hand with a quill, a cartouche. Split each into a flat colour plate plus an ink layer whose alpha encodes cut order. Rose and lettering are drawn in code.

## Build
- Stack: Vite + TypeScript, raw WebGL2 (no Three.js, no GSAP), Fontsource.
- Structure: `voyage` (scenes, actions), `stage` (sprites, strokes, iris/wipe transitions), `glsl` (engraving reveal; chart shader with land as a distance field, sharp at any zoom), `land` (fields from title letters and the drawn line), `ripple`, `story`.
- Performance: if frames average over 26 ms, lower the DPR cap in 0.25 steps. Under 700px: no plate index, shorter ticks, slips re-placed for tall screens, native scroll. prefers-reduced-motion: clock at 0.15x, no bobbing, 0.4 s intro, instant scroll following.
- No sound.
