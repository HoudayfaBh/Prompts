# LINEA

Booking a high-speed train, Zürich to Milano through the Gotthard, by walking through it. An original take on the 3D stadium ticketing idea: at dawn, the train crosses a mirror-calm lake on a low bridge in a long curve, cut open and lit from inside, with a light line along its side, lamps running off to the horizon and the Alps glowing behind.

0. **The opening.** The camera starts on the water beside the nose and rises until the whole train is in the picture. The view was found by search (inside the curve, past the nose): the train wraps across the screen like the stands of a stadium, open side towards you, nearest cars seen from 20 degrees up, horizon 28% down so the title sits in the sky. Each car carries a small floating number; labels that would overlap a nearer one, or the title, hide.
1. **The train.** Hover a carriage (or its card in the strip) and it lifts out of the train with a blue halo and a label: class, free seats, price. Nothing is chosen on arrival.
2. **The carriage.** Click to fly down to it. Seats are coloured by class (pine Standard, cognac First, aubergine Atelier cabins); taken seats are pale. Filters for window, aisle, facing forward, table, lake side, mountain side, solo. Hover a seat and it rises; arrow keys move a seat cursor, Enter sits.
3. **The seat.** The camera drops through the roof into the seat. Drag to look round. The windows show that side of the train going by (lake on the right, mountains on the left) with every part moving at the speed its distance gives it (45 m/s): the panorama drifts (far shore 2 km, slopes 800 m), trees stand 70 m off on the mountain side, and below the horizon each ray meets a real ground plane (tileable grass, gravel shoulder) and on the lake side a narrow bank and then real water that mirrors the panorama, so the speed grows smoothly towards the track instead of in bands. The flowered verge is a photograph on an upright plane 5.6 m out. Motion blur is the same length in metres everywhere (anisotropic `textureGrad`), so near things streak and far things stay sharp. The slider previews the view along the journey, through the tunnel and into Ticino. In the Gotthard Base Tunnel each ray meets a concrete tube round the track: lamps every 24 m streak past and light the wall, cable runs are the steady lines, a cross-passage with a green light goes by every 325 m (as in the real tunnel), the glass mirrors the cabin's two ceiling strips, and the daylight on the seats fades so the cabin is lit by its own lights. Arrows try the next free seat in front, behind, left or right.
4. **Hold.** The camera pulls out to three quarters of the carriage with a marker over the seat, and the ticket is held for ten minutes. A concept: nothing is paid or held.

How the cars open: every surface inside a car is single-sided and faces inwards, so from outside the near wall and the roof vanish (a section model) and from a seat they close round you. Window holes are cut by a distance field in the wall shader and show a cylindrical panorama by view direction.

- `main.ts` stages, picking, interface, the frame loop (it only draws while something moves).
- `data.ts` the consist, every seat (position, facing, table, side, taken), the journey.
- `layout.ts` where each car sits on the curve; car-local axes are +x travel, +z lake.
- `train.ts` bodies, noses, interiors, instanced seats and tables, the springs for lifts and colours.
- `world.ts` the dawn: the photograph as a sky at infinity, the water (sky reflection plus a mirror pass of the train's outside at 40% size, slow swell), the bridge, piers, lamps. The light on the scene moves from dawn to cabin light as you go inside a car.
- `seatmodel.ts` the three seats (First cognac leather, Standard pine fabric, Atelier aubergine velvet armchair), each made with Higgsfield (GPT Image 2.6 picture, Hunyuan3D v3 model, 19 credits), cut from 40 000 to 6 000-7 000 triangles and from three 4096 px textures to 1024 px (30-45 MB to about 0.4 MB) by `art/linea/simplify-seat.mjs` and `pack-seat-tex.py`. One instanced mesh per carriage; the colour texture carries an upholstery mask in alpha so taken / hover / yours tint only the upholstery. Your own seat is hidden while you sit in it. Phones and `?simple` keep the code-made seat.
- `view.ts` the window and glass-roof shaders, the four panoramas.
- `rig.ts` camera poses (train, car, seat, hold) and the curved flights between them.
- `post.ts` one pass: depth of field, camera motion blur from depth and last frame's matrices, tone mapping, grain.
- `art/linea/` the window panorama prompts and `pack.py` (makes them loop), `mid-*.txt` / `near-*.txt` / `pack-layers.py` for the transparent parallax layers (premultiplied, looped), and `dawn.txt` / `pack-dawn.py` for the backdrop (Higgsfield, GPT Image 2.6, 21:9 4k).

The window panoramas are decoded off the main thread and uploaded one per frame after the opening shot lands, so nothing in the opening stutters.

Phones (`?lite` forces it, `?full` stops it): a nose-on view with the train climbing the screen to the Alps, no mirror pass, lower resolution, no blur or depth of field, first tap shows, second goes in. `window.__linea` exposes the parts for checks.

In development a full reload triggered by another project's file is declined (`vite:beforeFullReload`), so other work on the shared server does not throw this page back to its opening.
