# PASSAGE

The Golden Age of Travel: one night train from a city terminus to the sea, 28 screens long, told in Art Deco lithograph posters with paper things laid over them.

1. **The terminus.** A printer's proof on cream paper: crop marks, registration targets, a colour bar. One soft pass of the roller prints the poster, all three inks at once, the plates drifting into register; the title settles in and the ticket is laid on top. Move the hand and the inks slide out of register, as far as the hand is fast (the targets in the margin split by the same amounts); stop and they spring back. The title is printed into the poster, so the traveller stands in front of it, and in front of the edge of the print. Click the ticket and the conductor's punch cuts a real hole. Scrolling opens the margins and walks down the platform into the headlamp of the waiting engine.
2. **The engine.** The light opens on the engine's own lamp. Hold to raise steam: the gauge climbs, the steam swells, the engine shakes, and at full pressure the whistle goes and it leaves (the page carries you on). It leaves in steam.
3. **Night.** A sleeping car. Mountains, a village and telegraph wires go by through the window. Put out the lamp and the night comes to the glass. The train slows; the frontier appears in the window and the camera goes through it.
4. **The frontier.** Snow under the lamp. A passport to stamp. It shuts, and its crest is the first arch of
5. **the tunnel**: stepped Deco arches, tiled walls, lamps, and the day at the end of it, which becomes the sun behind a viaduct. The train crosses car by car along the curve of the deck.
6. **The South.** Four postcards land one by one, and each time the world opens out of the card. Turn them over: a line in ink on each, a postmark of today.
7. **The sea.** The compartment blind comes down and goes up on the shore, where the line runs out of land.
8. **The quay.** A whip pan, streaked like the shutter of a camera, along the front to the harbour. A liner towers over a waving crowd. Click to throw paper streamers: each unrolls through the air, catches on the rail and hangs, with a burst of confetti. Scrolling, the horn sounds and the ship pulls away toward the sun; the streamers stretch and snap, one half hanging from a hand, the other trailing from the ship over the water. BON VOYAGE rises over the sea as confetti comes down.

Each act has its own interaction and its own way out: light, steam, glass, crest, flash, card, blind, the whip pan.

- `main.ts` the score. Everything is a function of `S`, in screens scrolled. `draw()` is the canvas, act by act; `layout()` is everything in the page (ticket, gauge, passport, postcards, tags, badge, route). `plate()` places a poster: cover the screen, zoom about a point, never show its edge.
- `gl.ts` one WebGL2 canvas drawn into a scene target, then printed by `post` (zoom blur, paper tooth, grain, vignette, flash). Steam is drawn at half size (`soft`).
- `glsl.ts` every shader: `printFS` splits a picture into navy, gold and crimson (by optical density, so the inks add like ink) and offsets each plate; pictures (with water that wobbles and glitters), steam, light and rays, snow, telegraph poles, mist, the tunnel, the blind, the veil behind words.
- `ticket.ts` the ticket, printed in SVG, holes cut from a mask.
- `quay.ts` the streamers: verlet ropes in screen pixels, pinned to a hand and to the rail, that only pull (paper does not push), snap when stretched, float on the sea, and are drawn as twisting paper ribbons with the confetti. `stamps.ts` rubber stamps and postmarks in canvas, worn. `sound.ts` beds and one-shots.
- `index.html`, `style.css` the words and the paper.

Sound is off until asked: station hall, steam, wheels, snow, tunnel, morning air, sea, a whistle, a punch, a stamp, a page, a tear. No music.

Phones get smaller pictures, a lower resolution and no hover; holding and tapping still work. Without WebGL the first poster stands still behind the words.

`?s=12` starts that many screens in. A reload comes back to the same place (kept in `sessionStorage`); the browser's own scroll restoring is off because it fights the smooth scroll. `?debug` puts `passage` on `window` (`jump(s)`, `step(n)`, `set('lamp', false)`, `press()` runs the roller again, `plates` gives the ink offsets); `?manual` stops the clock.

Pictures and sounds come from `art/passage`.
