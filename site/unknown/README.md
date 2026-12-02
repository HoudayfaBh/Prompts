# THE UNKNOWN — An exhibition on curiosity

One screen. A Roman-style marble astronaut bust, drawn as a silver line engraving, rises out of stardust above an engraved planet, under a full-width wordmark that is made of the same stardust. Its black basalt visor is a sphere mirror of deep space. Everything except the visor's reflection is drawn in code: no background photograph.

- **Arrival.** About 262,000 grains (65,000 on phones) whirl in and settle into the bust, helmet first. The engraved stone appears as they arrive.
- **Turning.** It turns slowly on its own, lingering while it faces you and passing its back quickly. Move the hand and it turns to meet it (spring, ±0.72 rad). The wheel or a vertical swipe spins it with inertia, then the gaze takes over again.
- **Stardust.** The hand heats the grains it passes over. Hot grains leave the surface, are thrown along the hand's motion, ride a curl-noise current, and drift back as they cool (about 4 s). Wherever grains are hot, the engraved surface is eroded, so it really comes apart. The base of the bust is always loose dust.
- **Lens.** Over the visor (when it faces you) the dust stops, and the hand becomes a small gravitational lens with a black core and a photon ring, bending the reflected nebula.
- **Depth.** The camera orbits slightly with the hand, so the orbits, the star layers, the nebula and 5,000 drifting motes separate in depth.
- **Wordmark.** "UNKNOWN" in Michroma, thickened with a round stroke and widened 1.2× so it reads heavy and extended. Its 65,000 grains (`title.ts`) crumble under the hand like the bust's and gather left to right on arrival.
- **Sky.** Hand-made in the post shader: a nebula as an ordered-dither dot screen along a diagonal band, fine stars and engraved cross stars on two parallax layers, a planet engraved in the bust's hairlines (lit only along its rim, with a thin halo), and three hairline orbits in 3D around the figure (one dashed), each with a small open-circle body.
- **Tags** are pinned to points on the mesh. They follow the turn and fade when their side faces away.

## Files

- `dust.ts`: the grains. Area-weighted sampling on the mesh, a GPU sim (offset + heat, velocity in two ping-pong targets), the point draw, the erosion splat (hot grains drawn at their homes with MAX blending into a half-res mask) and the motes.
- `title.ts`: the wordmark's grains in screen space, its erosion mask and the eroded letters.
- `render.ts`: the surface pass (screen-spaced engraving bent by depth, erosion discard, sphere-fitted mirror visor, lens), the orbits, and the post pass (the hand-made sky, the wordmark behind the bust).
- `main.ts`: layout, yaw/gaze/wheel, the camera orbit, the brush, tags.

## Assets (`art/unknown/`, not in git)

- `bust-front.png` and `bust-back.png` (GPT Image 2.6) went to Hunyuan3D v3 multi-view (300k faces, textured) for the mesh. Compressed with `gltf-transform optimize --compress meshopt --texture-compress webp`: 24 MB to 2.1 MB.
- `cosmos.png` is the visor's reflection. (`space.png`, a photographic background plate, was tried and replaced by the hand-made sky at the user's request.)
- Fonts: Michroma (wordmark, headline, mark), Azeret Mono (text). No sound.

## Checks

- About 4.9 ms per frame at 1440×813@2x (90 steps + `readPixels`, M-series Air). No long tasks during live pointer movement; one long task during load, behind the veil.
- `?debug&manual` exposes `unk.step(dt)`, `unk.point(x, y)`, `unk.leave()`, `unk.wheel(delta)` and `unk.state()`. `?lite` forces the phone mode.
