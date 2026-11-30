# The Architect

A hero section for Ashlar, an invented design studio. Served at `/architect/` by `npm run dev` in the repo root.

A hand of white marble and a hand of liquid chrome wait either side of a sphere in twenty pieces. Bring the cursor towards the pieces and the hands come in, turn their wrists and set them, from the bottom up: marble, a seam of travertine, chrome. The chrome hand carries the last piece, the cap, in its fingertips and sets it itself; then the joints light, close without a trace, and the hand lets go. Move away and it comes apart again. Click the finished sphere and it opens its own drawing. The headline is set the same way: every letter slightly out of true until the work is whole.

## The drawing

The hero's construction ring opens from where the sphere was touched. Whatever it passes over turns from matter into drawing, in the bronze of an unwashed print and then Prussian blue; the hands become engravings, let go and withdraw, and the camera backs away until nothing has any perspective left. The sheet is a live cyanotype of the same sphere in three states (scroll, the arrow keys, or the words at the foot): whole, apart, and unrolled, where its skin is laid flat in stereographic projection, so every cut is a true circle and stays one while it is dragged. The cursor is a glass that shows the real stone under the line. Choose a part to take it out and measure it; rest on one of the nineteen small globes to undo that cut. Going back plays it all in reverse.

- `study.ts` where everything is and what the visitor is doing to it: the timeline (`step`), the three states, the glass, picking. Timing is the block under `the exposure`.
- `drawing.ts` the line geometry. Nothing is traced from the mesh: edges, arcs and horizons are solved from the planes that cut each part (`features`, `horizon`).
- `ink.ts` the shaders. `burin` is the engraved line, which keeps its spacing on the screen at any scale. `SHEET_FRAG` puts the real and the drawn world on one sheet.
- `plate.ts` the writing. Every figure is measured off the sphere (one unit is one metre; marble, travertine and steel at their usual densities).
- `sheet.ts` the pass that does it, and `sheet.webp` the paper, generated with Higgsfield (`art/architect`).

The hero renders exactly as it did before while the drawing is closed.

## The hero

- `stage.ts` state and drawing. `cfg` is where each hand waits and where it holds the work (aim, pitch, the turn of the wrist). Two numbers drive everything: `p`, how close the visitor is, which leads the gesture; and `g`, the work itself, which the hands arrive with.
- `sculpture.ts` the sphere. No model file: a ball is cut by planes into convex pieces at load (`build`), each piece keeps the planes that made it, and from those it finds its own way out (`u`), its neighbours (`across`) and how open each joint is. `Piece.move` is the path home: lined up first, then the last stretch straight in.
- `hand.ts` the 17-joint rig and its postures (`POSES`). The two hands are different sculpts with their own skeletons: `rig.json` for the marble, `chrome.json` for the chrome.
- `glsl.ts` all shaders. `room()` is the studio as the stone is lit by it; the mirrors see a photograph of the same studio (`ROOM_FRAG`, `studio.webp`). `PIECE_FRAG` rounds every edge from the cutting planes alone, darkens a closing joint, and makes joints between like and like vanish when the sphere is whole. Light is stored squeezed (`pack`) so bright chrome edges antialias.
- `post.ts` focus, glow, grade, grain.
- `sound.ts` every piece has a note; stone knocks, chrome rings, the finished sphere sings the chord. Synthesised, off until asked for.
- `art/architect/` where the assets came from. The marble hand is the sculpt made for `surface`, baked again without its cracks. The chrome hand and the studio panorama were generated with Higgsfield for this hero; the prompts and the scripts that rig and pack them are there.

The chrome sees the room through two cube maps drawn on alternate frames: one at the sphere (it sees the hands), one at the chrome palm (it sees the sphere and the marble hand).

`?debug` exposes `stage` (and `stage.study`) (`stage.dbg.p = 0..1` forces how close the visitor is; `stage.cfg` and `stage.poses` are live). `?manual` also stops the clock, for scripted captures: call `stage.frame(dt)` yourself.

The studio, its name and its words are invented.
