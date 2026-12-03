# MUSASHI — The Way of the Sword

Miyamoto Musashi stands inside an ink painting and the camera walks once round him as
you scroll, through the five books of *Go Rin no Sho*: earth, water, fire, wind, sky.
Your hand lets ink fall into water: a soft sumi cloud blooms on the paper behind him,
drifts with the hand and settles away. It never touches him. One sword cut splits the day picture and slides it away onto dusk.

`http://localhost:4100/musashi/` · `?s=4.3` opens at a scroll position (in screens) ·
`?lite` forces the phone mode · `/musashi/lab/` shows the bare model (dev only) · `?freeze` stops grain and motes (for the pop detector).

## How it is made

| Part | How |
| --- | --- |
| The figure | Musashi as a statue in lacquered armour, no skin shown: four registered GPT Image 2.6 views (`art/musashi/armour/`, front/left/back/right, version B: charcoal lacquer, olive lacing, ivory cords) |
| The model | Tripo multiview made in the Tripo Studio from the **front and back views only** (`art/musashi/tripo/ee918f90-….glb`, 4.9M triangles, 4k textures). An earlier run with all four views failed: both side views were mirrored, so Tripo kept both answers (two fronts, doubled arms and swords). `node art/musashi/prep_model.mjs <glb> model` meshopt-simplifies to 360k triangles (desktop, 3.4 MB) and 120k (phones, 1.3 MB) and writes the textures; re-encode them to WebP |
| The orbit | A real camera walks round him on scroll: the same timeline keys as before (orbit, zoom as a dolly, focus height, anchor on screen via `setViewOffset`) plus camera height keys (`ELEV`) |
| Studio | Fixed studio lights (warm key with a shadow map drawn once, cool fill, two kickers, a room environment for the lacquer), so highlights travel over the plates as the camera moves. He is drawn into a screen-size MSAA target |
| World | One full-screen shader: washi fibres, two ink ranges that move with the orbit (far ones faster, as in a real orbit), calligraphy that bleeds in from its densest cores, the ensō written along its stroke, the dusk sun at the far ridge's distance (`glsl.ts`) |
| Him | His studio render is composited in a second shader (filmic print, dissolve into mist below the waist): printed on paper by day, back-lit by the sun at dusk, and re-drawn in ink (washes from luminance, contour from the matte, dry-brush lines) as the sky chapter's stroke passes down him |
| Ink in water | A quarter-size field that carries and spreads ink along the hand's velocity (`washFrag`), drawn into the world shader only, so he always stays clean in front |
| Motes | Points on a cylinder round him, drawn behind and in front of him |
| Sound | Off until asked: Mirelo wind-in-pines and dusk crickets, crossfaded by the cut; one blade at the cut (`sound.ts`) |

The timeline (screens of scroll, orbit keys, camera keys, the cut) is at the top of `main.ts`.
Headlines are Noto Serif JP Black; the wordmark and small text stay Shippori Mincho B1.
Phones get the same story in one column with no ink under the hand, fewer motes and a 1.5x canvas.
