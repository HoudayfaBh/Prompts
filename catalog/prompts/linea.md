Build LINEA: a booking flow for a high-speed train from Zürich to Milano where you pick a seat by walking through the train. A cut-open 3D train crosses a mirror-calm Alpine lake at dawn. You fly into a carriage, sit in a seat, and watch the view go by. Make it premium, calm and tactile.

## Concept
An original take on 3D stadium ticketing: the train curves across the screen like stadium stands. Lift a carriage out, drop into it, sit in a seat and see exactly what its window shows before holding it. Every interior surface is single-sided and faces inward, so from outside the near wall and roof vanish, and from a seat they close around you.

## Look
- Palette:
  - Interface: night `#0d1324`, foreground `#f3f1ec`, paper `#f7f5f0`, ink `#15171a`, accent `#3b4bff` (hover `#7c88ff`), taken seats `#d2ccc1`.
  - Car classes: pine `#2f5447` (Standard), cognac `#9a5431` (First), aubergine `#5d3a4f` (Atelier), `#6e4b32` (Bistro).
  - Sky: `#0d1636` to `#2c3550`.
- Type:
  - Geist Variable for UI and display, weight 520, tracking −0.035em, tabular figures.
  - Martian Mono 11px uppercase for times.
  - Glass panels on `rgba(16,21,36,.52)` with 1px hairlines.
- First screen: a dawn lake with pink-lit Alps. A pearl-white train curves across it on a low bridge, open side towards you, each car lit inside with a blue light line along its side. Lamps run off to the horizon, which sits 28% down so "Zürich —— Milano" fits in the sky. A strip of carriage cards runs along the bottom, and four step pills sit top right.

## Motion and interaction
1. Opening: a navy veil fades. The camera rises from the water beside the nose over 4.2 s (cubic in-out) until the whole train fits. Nothing is selected. Floating car numbers hide when they overlap.
2. Hover a car or its card: it lifts out on a spring with a blue halo. A tooltip shows class, note, "N of M free" and "from CHF X".
3. Click a car: the camera flies there in 1.9 s (quint in-out, rising 18 m on the way).
   - Seats are tinted by class; taken seats are pale. Hovering a seat raises it.
   - Filter chips dim the seats that don't match.
   - Arrow keys move a seat cursor; Enter sits.
4. Sit: the camera drops through the roof to eye height in 2.1 s. Drag to look around. The windows pass at 45 m/s, every part at the speed its distance gives it:
   - The panorama drifts: the far shore is 2 km away, the slopes 800 m.
   - Trees stand 70 m out.
   - Below the horizon, each ray meets a real ground plane, or on the lake side real water that mirrors the panorama.
   - Motion blur is equal in metres (anisotropic textureGrad), so near things streak and far things stay sharp.
5. A route slider previews the journey. In the Gotthard tunnel, rays meet a concrete tube: lamps every 24 m streak past and light the wall, and a green cross-passage passes every 325 m. Arrow buttons hop to the next free seat in 0.75 s.
6. Hold: the camera pulls out to three quarters of the carriage with a marker over the seat. A ticket card counts down from 10:00.

## Content
- Title: "Zürich / Milano", "Thu 17 Dec · 08:32 — 11:49", "Through the Gotthard, 3 h 17. Every seat open to see before you choose it."
- Steps: Carriage, Seat, View, Hold.
- Cars:
  - First, "Quiet zone, 2 + 1 leather", CHF 112
  - Atelier, "Five private cabins on the lake side", CHF 168
  - Bistro, "Espresso, risotto, wine from Ticino"
  - Standard, CHF 64
- Filters: Window, Aisle, Facing forward, Table, Lake side, Mountain side, Solo.
- Buttons: "Hold this seat", "Continue to payment".
- Note: "A concept. No payment is taken and no seat is held."

## Imagery and assets
- Dawn backdrop: generate a 21:9 photograph of an Alpine lake at blue hour and use it as the sky at infinity.
- Window views: generate four ultra-wide documentary panoramas that loop, with no people: north lake, north mountain, south lake, south valley. Add transparent mid and near layers, plus tileable grass and gravel.
- Seats: make the three seats by generating an image of each, then running image-to-3D. Decimate to about 6–7k triangles with 1024 px textures, and keep an upholstery mask in the alpha channel for tinting.
- Everything else is built in code: bodies, interiors, bridge and lamps.

## Build
- Stack: Vite + TypeScript + Three.js r187 (RoundedBoxGeometry, mergeGeometries, RoomEnvironment) and a custom post shader. There is no page scroll; it is a staged app.
- Structure: `data.ts` (cars, seats, journey), `layout.ts` (the curve), `train.ts` (instanced seats, springs), `world.ts` (sky, 40%-size train mirror, bridge), `view.ts` (window shaders; holes cut by a distance field), `rig.ts` (flights), `post.ts` (depth of field, depth-based motion blur, grain).
- Performance:
  - Draw only while something moves.
  - Decode the panoramas off the main thread and upload one per frame after the opening.
  - Phones: a nose-on view, no mirror, lower resolution, no blur or depth of field, a code-made seat. Tap once to show, again to enter.
  - Reduced motion: no blur, and an instant opening.
- Sound: none.
