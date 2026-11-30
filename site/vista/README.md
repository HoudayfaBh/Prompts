# VISTA

A ski goggle for flat light. Served at `/vista/` by `npm run dev` in the repo root.

The page opens on one photograph of a glacier basin, drained the way cloud drains it, with the goggle standing on the snow. Its lens is glass: move over it and it opens from where you touch it onto the same mountain in first light, and a line of light follows your hand round the rim. Click the lens (or scroll) and the goggle comes to your eye until the lens is the whole screen, the view whites out, and the same goggle is turning in a white room. Rest a hand on it there and frost grows from that spot across lens and frame, then melts when you let go. The page ends on the three lenses side by side: choose one and reserve it.

- `stage.ts` state and drawing: where the goggles are for every scroll position (`poseA` on the mountain, `poseB` in the room, `slot` in the line-up), the whiteout, the lens swap, the hand on the goggle.
- `goggle.ts` the goggle. No model file: lens, frame, foam, strap and magnets are built from two outlines and a strap path, and the strap, vents and etched mark are drawn on canvas.
- `glsl.ts` all shaders. `WORLD` is shared by the background and the lens, so the lens shows the same picture the flat light is hiding. `FROST` is shared by the lens and the frame. `TRAIL` is the map of where the hand has been: the open part of the lens on the mountain, frost in the room.
- `film.ts` the flight, decoded with WebCodecs into a pool of textures. The page rests on a still and only dissolves into the flight once the zoom is under way. Without WebCodecs, or with reduced motion, the still does the whole journey.
- `post.ts` glow and the way to the screen.
- `data.ts` the three lenses (coating, what they do to the view, the frame they ship on) and the parts named in the exploded view.
- `art/vista/` how the landscape and the flight were made, and the script that packs them.

`?debug` exposes `stage`, `go(screens)`, `hand(x, y)` and `pick(lens)`.

Brand, prices and figures are invented. The form sends nothing.
