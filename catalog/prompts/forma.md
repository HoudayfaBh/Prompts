Build FORMA, a shop for hand-painted maiolica built round one 3D plate that travels the whole page, changing its glaze as it goes: it grows on a painted stem, rolls down the headline, lands on an acrobat's feet, turns over, and becomes a blank plate you paint yourself.

## Concept
A Faenza workshop sells five collections, each one pigment and one creature. The page is one continuous performance by one plate, and every long jump is the plate carrying you there behind a flood of its own colour.

## Look
- Palette: white `#f8f9f8`, ink `#14121c`, cobalt `#1b2a86`, iron red `#c8200c`, footer navy `#172474`. Collections (colour / ground / ink): Saltimbanco `#1b2a86` `#dde4f4` `#14205e`; Limonaia `#f2b90c` `#fbeaa4` `#1a2466`; Aragosta `#c8200c` `#f7d3c7` `#6d0d05`; Lepre `#1f6b3a` `#d2e6cd` `#0f3a1f`; Falena `#34122f` `#dfd0e8` `#34122f`.
- Type: Playfair (variable) everywhere. Display: weight 300, width 87.5%, `opsz` 1200, uppercase, tracking -0.045em, line-height .94; hero h1 400 at `min(7.4vw, 12.4svh)`. Body 16px, lining numerals.
- Composition: the hero is a white tile wall with a cobalt azulejo garden across the bottom and five plates on tall painted stems. "Painted slowly, / emptied often" is centred at the top over a one-line lede. Bar: logo "F◎RMA" (the O a tiny plate with a red centre), nav, ink "Bag 0" button.

## Motion and interaction
1. Opening: the headline rises out of blur line by line (1.5s `cubic-bezier(.2,.7,.1,1)`), then the stems grow.
2. Hero: stems bend from the pointer and swing back; tiles under it turn over to reveal small single-figure drawings. Clicking a plate starts a trip to its collection.
3. The stage is a sticky section 14.6 screens long, with every cue counted in screens scrolled:
   - 0–2.15: "A plate is the only painting in the house you may eat from." sits on three shelves tilted 2.3°. The plate rolls down them like a marble run and prints each letter it passes.
   - 2.15–2.75: it drops off the last shelf and lands on the soles of a juggling acrobat.
   - 2.0–8.1: the screen becomes a wall of tiles that turns over, per pixel, from one collection's painted world to the next. The plate hops between worlds and pours each new glaze outward from its centre.
   - 8.1–9.6: the plate centres inside a ring of ~100 radiating phrases of what plates have held ("cold pears", "an apology", "midnight cheese"). Pick a collection, a size (21, 27, 32 cm), "Add to bag".
   - 9.65–11.4: it flips over to show the underside with four notes connected by drawn lines.
   - 12.3+: it flips to a blank plate turning on a wheel. Press and hold to paint; a still hand makes a ring. Five pigments, three brushes, Undo, Wipe clean, "Order this plate €96".
4. Pointer tilts the plate; dragging it with a mouse spins it with momentum.
5. Trips: the plate flies to the middle, its colour floods the screen, the scroll jumps behind it, the page reopens. Each trip is a history entry (`#lepre`).
6. Shop: 20 pieces with collection and kind filters, a colour circle grows behind a card on hover, side-sheet product dialog, bag drawer in `localStorage`. Footer: a dark tile wall; the plate settles into the O of a huge "FORMA".

## Content
- Nav: Collections, The plate, Paint your own, Care, Shop. Lede: "Maiolica from Faenza, in the five pigments the old workshops had. Shop all twenty pieces".
- Collections: Saltimbanco (The acrobat, Cobalt), Limonaia (The lemon house, Antimony), Aragosta (The lobster, Iron), Lepre (The hares, Copper), Falena (The moth, Manganese). Plates €48 / €64 / €92.
- "Turn it over": "Every piece is signed", "Fired twice", "The foot is left bare", "If it breaks". "Now you".
- "The brush holds still. *The plate does the moving.*" / "Twenty pieces" / "Lay the whole table" / "Four kilns a year".

## Imagery and assets
Generate with an image model: five plate faces seen exactly from above on black, flat scanner light, hand-painted maiolica (cobalt harlequin lozenges spiralling to an iron-red centre; Naples yellow with white lemons; a curled lobster; three hares sharing three ears in copper green; a moth under sixteen moons on aubergine), then use the first as style reference for the rest. Also: four poster-like collection paintings; a cobalt acrobat lying on his back with soles up (transparent); three bare cobalt stems; a wide azulejo garden; a 6×4 sheet of tile motifs; 15 product cut-outs; a decorator's hand banding a plate; an overhead lunch table.

## Build
- Stack: Vite + TypeScript, Three.js r187 for the plate (lathed from a real profile, custom glaze shader, one unit = one CSS pixel), raw WebGL2 for tile walls and mural, Canvas 2D for stems and paint, Lenis (lerp 0.09).
- Structure: `plate.ts`, `main.ts` (the score `S` and `pose()`), `garden.ts`, `run.ts`, `mural.ts`, `wall.ts`, `wheel.ts`, `shop.ts`, `content.ts`.
- Performance: phones get half-size textures, static stems, smaller tiles, no tilt, native scroll; a finger on the plate paints, elsewhere scrolls. Reduced motion: instant jumps instead of trips.
- No sound.
