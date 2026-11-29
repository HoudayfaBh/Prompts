# Beyond the Surface

A hero section. Served at `/surface/` by `npm run dev` in the repo root.

Press anywhere and pull sideways. The hands come to where you pressed, take hold of the page, strain, and tear it. Where you press decides where it rips, and that same rip is the opening you see in the sky on the other side. Drag again to pull the page closed.

- `stage.ts` state, choreography of the two hands, how the pull maps to the tear, light, camera.
- `sheet.ts` the paper: a cloth simulation in two halves joined along a ragged seam, the rolled edge, the feathered lip.
- `hand.ts` the 17-joint rig and its postures (`POSES`).
- `threads.ts` the fibres that stretch across the gap and snap; lint and grit.
- `print.ts` sets the DOM's text into the sheet, so it tears with it.
- `world.ts` the sea, the colossi, the rift.
- `glsl.ts` stone, paper and light. `slit()` is the light that comes through the tear.
- `sound.ts` a recorded tear, scrubbed in grains by how fast the paper is giving way. Off until asked for.
- `art/surface/` sources (Higgsfield) and the scripts that rig the hand, grow its cracks and bake it, run in numbered order. Not shipped.

Feel, all in `Stage.frame()`: resistance before the paper gives is `d0`; how much further the tear runs per unit of pull is `2.9`; its stick-slip is `nextJump`. `?manual` stops the clock and exposes `stage` for scripted captures.
