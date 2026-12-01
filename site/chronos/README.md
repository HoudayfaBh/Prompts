# CHRONOS

A watchmaker's site that follows one second through a working movement, and a shop for the four watches that come out of it. One set of 131 parts is put down in different places, all the way down the page.

- `train.ts` How it goes. The tooth counts are a real 18 000 train (84 → 12·80 → 10·75 → 10·70 → 7·15). `turns()` takes beats and gives every angle, with the wheels in mesh and the lever escapement in its phases.
- `forge.ts` Makes everything: plates cut to an outline with polished bevels, turned sections, ogive teeth, coils, and bridges drawn as smooth unions of fingers (`outline()` walks the zero line of a distance field). Every vertex carries a zone, so that one shader can finish a part.
- `calibre.ts` The movement. `watch.ts` Case, hands, crystal, strap, and the work under the dial.
- `metal.ts` Finishes by their workshop names: stripes, pearls, snailing, frosting, circular graining, polish. Brushed metal is several looks into the studio along the grain. `light.ts` The studio itself, worked out once into a cube map, and the key light's shadow.
- `dial.ts` Four engine-turned patterns, and the tempering colours of steel. `uHeat` is the only thing that colours the dial.
- `hero.ts` The first screen. The line rests until it is asked: a part under the hand eases forward and gives its name, a click (or the arrow keys) opens it. Every movement is a spring (`Spring` in `util.ts`).
- `engraving.ts` The paper of the first screen, engine-turned like a dial. The light on it goes round once a minute and leans with the hand; scrolling turns it and shrinks it to the size of a dial.
- `poses.ts` Where each part is: in a line, whole, from behind, knolled, as a column, in wings. `between()` takes a part from one to the next.
- `main.ts` The score. `S` holds every cue in screens scrolled, `keys` the camera, `segs` the poses, `bends()` the sixty ticks.
- `track.ts` The sixty ticks: ruler, ring, rays, protractor, clock. One line, bent.
- `clock.ts` One clock. It shows the visitor's time, can be held still, and makes up what it lost.
- `bird.ts` A second of a heron. `tests.ts` The timing machine. `sound.ts` The escapement (synthesised: unlocking, impulse, drop), off until asked for.
- `stage.ts`, `lens.ts` Everything is compiled and uploaded before the page opens (`warm()`). The canvas is never resized while it is being watched; if frames come late, what is drawn into it gets coarser. Renderer, camera, shadow, shade in the corners, focus, glow. The canvas is transparent: the words are on the paper under the parts.
- `shop.ts`, `content.ts` The four watches, the temperature, the straps, the makers, the bag (kept in `localStorage`). Checkout is a stub and says so.
- `boot.ts` Loads `main.ts` if there is WebGL 2, `plain.ts` if there is not (`?plain` to see it).

One unit is one millimetre. `?at=7.2` opens the page that many screens in. `?debug` exposes `window.chronos`; `?debug&manual` also stops the clock, and `step(dt)` moves it.

Pictures come from `art/chronos`: `gen.sh` makes one from its prompt file (GPT Image 2.6), with renders of the watch as reference, and `pack.py` cuts and compresses them into `site/public/chronos`. Phones get their own compositions, no focus blur, no shade in the corners, fewer reflections, and native scroll.
