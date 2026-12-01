# FORMA

A shop for hand-painted maiolica, built round one plate that travels the whole page.

- `plate.ts` The plate: a turned solid with a hand-written glaze shader. One unit is one CSS pixel, so it can sit on any element. `wear()` changes its face at once, `pour()` runs the new glaze outwards from the middle.
- `main.ts` The score. `S` holds every cue, in screens scrolled since the stage was pinned; `pose()` says where the plate is at any of them.
- `garden.ts` The hero: five plates on painted stems that give way to the hand. Each stem is one picture drawn in leaning slices.
- `run.ts` The statement: a marble run. The plate rolls down sloping shelves and prints the letters it passes.
- `mural.ts` The collections: one full-screen wall of tiles that turns over from world to world, worked out per pixel from the scroll.
- `wall.ts` The tile wall of the hero and the footer. Each tile turns over in the fragment shader; the backs are single-figure tiles.
- `wheel.ts` Painting on the blank plate. Strokes are drawn in the plate's own space, so a still hand makes a ring.
- `shop.ts` Catalogue, filters, product sheet, bag (kept in `localStorage`), whole-table offer. Checkout is a stub and says so.
- `content.ts` Collections, pieces, prices and the words round the plate.

Long jumps (a plate in the garden, the menu, “Choose this plate”) go through `travel()` in `main.ts`: the plate flies to the middle, its colour floods the screen, the scroll position changes behind it, and the page opens again. Each one is a history entry, and every collection has its own address (`#lepre`).

`?at=8.8` opens the page that many screens into the stage. `?debug` exposes `window.forma`.

Pictures come from `art/forma`: `gen.sh` and `run2.sh` make them (GPT Image 2.6, one per prompt file), `pack.py` cuts and compresses them into `site/public/forma`. Phones get half-size textures, static stems, and native scrolling.
