Build a product page for a ski goggle made for flat light, where the lens is a window: the page shows a grey, drained mountain, and only through the goggle do you see it in first light.

## Concept
A glacier basin drained by cloud, the goggle standing on the snow. Move over the lens and it clears from where you touch onto the same mountain in rose-gold alpenglow, a line of light following your hand round the rim. Click (or scroll) and the goggle comes to your eye until the lens fills the screen; the view whites out into a white studio where resting a hand on the goggle grows frost that melts when you let go. It ends on three lenses side by side.

## Look
- Palette: snow `#f3f5f8`, ink `#0d1116`, fog `#dfe5ec`, accent `#ff6a3d` (follows the chosen lens). Mirror coatings: Ember `#ff8f5a` / `#c2378f` / `#ffd27a` on an `#ece8e1` frame; Glacier `#7fe3ff` / `#3b5bff` / `#b8a2ff` on `#1d2126` (accent `#3f7cff`); Polar `#ffe9a8` / `#b8ffd9` / `#ffd0a0` on `#cfd4cf` (accent `#c79a1e`).
- Type: Mona Sans Variable (width axis): headings 420, stretch 106%, letter-spacing -.035em, line-height .98, h1 clamp(38px, 5.1vw, 92px). Geist Mono 400/500 at 11.5px uppercase, tracking .06em, for labels and prices. Logo "VISTΛ": Mona Sans 600, stretch 125%, tracking .26em, the last letter a V rotated 180 degrees.
- Composition: full-bleed photo, goggle centred on the snow (about 44% of width). Bar: logo, frosted-glass pill nav, mono readout "COL DU MIDI 3 532 M −14°", snow pill "Reserve €289". Headline bottom-left with tag and hint; paragraph and a "Contrast Flat / +64%" readout bottom-right. UI is snow-white on the mountain, ink in the white room.

## Motion and interaction
1. Loader: logo and a 120px hairline on fog; the veil fades 0.9 s while haze clears over 3.2 s.
2. Hover the lens: raycast onto it and paint a ping-pong "trail" target that spreads like breath on glass and dries from the edges. Painted areas show the full-colour mountain, slightly refracted; the rest stays drained. The rim lights near the hand, the tag dot turns accent, "Flat" flips to "+64%". Untouched, a breath crosses the lens every 7 s.
3. Click the lens: auto-scroll 3.8 s (power2.inOut). The goggle scales in log space to cover the screen, the still dissolves into aerial footage flying toward the saddle, the lens whites out; "Put them on." fades in mid-flight.
4. White room (pinned 230vh): the goggle sways between keyed poses. Hold on it: six-armed branched frost crystals grow from the touch over lens and frame, shrinking back on release.
5. Build (250vh): the lens lifts off its magnets; four callouts get SVG leader lines to accent dots projected from 3D points.
6. Lenses (210vh): a radio list with gradient chips; choosing lifts the lens, flashes, swaps the coating and drops it back (0.9 s); the room tints.
7. Finale: three goggles in a line-up, names tracked under each; hover highlights, click chooses.
8. Lines rise from 108% over 1.1 s (90 ms stagger); paragraphs fade up from 14px and 6px blur.

## Content
- Nav: Goggle, Build, Lenses, Reserve. Tag "Flat light, 08:12".
- Hero: "See what flat light is hiding." Hint: "Move over the lens. Click to put it on." (touch: "Touch the lens. Tap again to put it on.") Side: "Vista One is a toric goggle ground for the days nobody photographs. Outside the lens, flat light. Inside it, the mountain."
- 01 Vista One: "Every contour, / before you drop in." "Cloud turns snow into one white sheet. The Ember lens takes out the blue that does it, so rollers, wind lips and ice show up three turns sooner." CTA "Reserve yours €289".
- 02 Build: "Four parts. No tools." Toric lens, Eight magnets, Triple foam, Outrigger strap. Facts: 118 g, 6×4 base curve, 100% UV 400.
- 03 Lenses: "One frame, three kinds of light." Ember (Storm and flat light, VLT 38%), Glacier (Bluebird and high sun, VLT 12%), Polar (Dusk, trees and night, VLT 68%).
- End: "Clear all the way up." Email pill with "Reserve Ember €289". Footer link "Back to the mountain".

## Imagery and assets
- Generate a 16:9 photograph: a high-alpine glacier basin at first light from a drone 20 m above wind-sculpted snow, granite peaks framing a central snow saddle, rose-gold alpenglow, blue shadows, clear sky to peach, no people or tracks.
- Generate a 10 s image-to-video clip from it: one steady forward glide toward the saddle, constant light. Add depth, pack frames with motion vectors for WebCodecs, colour-match to the still.
- The goggle is procedural: lens, frame, foam and strap lofted from two outlines and a strap path; vents, weave and etched mark drawn on canvas.

## Build
- Stack: Vite + TypeScript, Three.js r187, GSAP, Fontsource.
- Structure: `stage` (poses per scroll, whiteout, lens swap, touch trail), `goggle` (procedural geometry and materials), `glsl` (shared WORLD grade, FROST, TRAIL, lens), `film` (WebCodecs reel), `post` (bloom, output), `data`.
- Performance: DPR cap 1.75 (2 under 800px), scaled to 0.78 then 0.6 on slow frames; 720p footage on small screens. Phones: tap the lens, no nav, callouts in a grid without wires. Without WebCodecs or with prefers-reduced-motion, the still carries the flight and text appears instantly.
