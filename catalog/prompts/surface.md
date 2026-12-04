Build a full-screen WebGL hero called "Beyond the Surface" for a studio named Velum. The page is a sheet of heavy ivory paper with its type printed on it. Two pale stone hands wait at its edge, and when the visitor presses and pulls sideways they tear the page open onto a night sea.

## Concept
The page is an object you break through. Its headline is printed in the paper and rips with it. Where you press decides where the tear runs, and that ragged line then hangs over a black sea as a rift of ivory daylight. Two cracked alabaster hands of a man do the pulling. Behind the page a giant hand stands in the water and turns toward you.

## Look
- Front: paper `#e4dac8` with a fibre texture, ink `#2b2622`. A warm key light from the upper left, with soft shadows.
- Other side: near-black blue night, a violet-blue rift glow, ivory daylight inside the rift, blue light in the stone cracks, and stars. Text `#e9e8f6`, note `#a9abd6`.
- Type:
  - Sorts Mill Goudy 400 and italic throughout.
  - Headline: `min(17.2vw, 33svh)`, line-height 0.86, tracking -0.035em, with "the" in italic.
- Composition:
  - Front:
    - "Velum" top-left.
    - "Beyond" large on the left above centre; "the Surface" large on the right below it.
    - Instructions bottom-right and "Sound off" bottom-centre.
    - The hands rest at the left edge, one low and one high.
  - Other side: "You were reading / the cover." bottom-left, the note top-right, and the buttons bottom-right.

## Motion and interaction
1. On load, draw the DOM text into a canvas texture on the sheet, and fade it in over 1.4 s as the hands slide in.
2. At rest the hands breathe and lean toward a nearby cursor.
3. After 5.5 s idle, once only, the hands press and tug the paper a little, then let go. This shows that you can.
4. Press:
   - The sheet re-seeds a ragged seam through the press point.
   - The hands arc there on springs, moving from relaxed to pressing to hooked, each finger slightly behind the last.
5. Pull sideways:
   - At first the paper only strains and the hands tremble.
   - Past a 0.15 threshold the gap follows the drag almost 1:1.
   - The tear runs up and down from the press point at 0.2 + 2.9 x (gap − 0.055), in stick-slip jumps.
   - Luminous fibres stretch across the gap and snap, and grit flies.
   - The camera pushes in and blue rift light spills through.
6. Release:
   - Past about 0.4 units, the page springs fully open.
   - Less than that, it springs closed and leaves a faint scar.
7. Open:
   - The camera dives toward the sea.
   - The colossal stone hand turns its wrist toward the cursor and slowly closes while you hold.
   - A press on the water sends out a ripple.
   - Flakes drift, shafts fan from the rift, and the text fades up.
8. A wide drag, "Close the page" or Escape closes it. Enter or Space opens it with an automatic pull.

## Content
- Title: "Beyond the Surface — Velum".
- Front:
  - "Velum", "Beyond the Surface".
  - "This page is a sheet of paper. Take hold of it and pull it apart."
  - Hidden focusable button "Tear the page open"; "Sound off" / "Sound on".
- Other side: "You were reading the cover.", "Hold still, or reach out. It can see you too.", "Close the page".

## Imagery and assets
- Hand:
  - Use an image model to generate grey-ground references of a man's hand and forearm carved in pale alabaster, in several postures.
  - Make a mesh, rig 17 joints, and bake normal and crack maps.
  - Ship it with named poses: reach, press, hook, strain, rise, grasp.
  - The same hand, scaled huge, is the colossus.
- Paper: a tileable heavy-paper fibre texture and a torn-edge texture for the feathered lip.
- The sheet is a cloth simulation of two 42 x 104 grids joined at the seam, stepped at 120 Hz.
- Sea, sky, rift, stars and shafts are procedural GLSL. The rift's shape is read from the page's own seam.

## Build
- Stack: Vite + TypeScript + Three.js r187, no animation library. Fontsource Sorts Mill Goudy.
- Structure:
  - `stage`: the five states, hand choreography, the pull-to-tear mapping, light, camera.
  - `sheet`: the cloth.
  - `hand`: rig and poses.
  - `threads`: fibres and grit.
  - `print`: DOM text into the texture.
  - `world`: sea, colossus and rift, drawn only inside the tear's screen span.
  - `post`: bloom, tone, grain.
- Performance:
  - Cap DPR at 2 and about 3.5 megapixels, render the far world at 74%, and lower quality when frames run slow.
  - Phone: stacked headline; touch works the same.
  - Without WebGL, show the plain printed page.
  - Reduced motion: no shake, instant text.
- Sound (off until asked for): a recorded paper tear, scrubbed in short grains at the speed the paper is giving way. Low stone creaks while the hands strain. A dark sea ambience whose low-pass opens as the tear widens. No music.
