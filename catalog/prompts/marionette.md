Build a full-screen WebGL hero for a puppetry house called Lachesis: two jointed porcelain hands hang above a black studio and hold a pale mask by ten red threads. The cursor pulls the threads and moves the face. A click cuts them until the mask hangs free and opens glowing eyes.

## Concept
"Nothing moves by itself." A still life that happens to be alive: two ivory mannequin hands on ball joints, lowered on strings, hold a smooth ivory mask of a man's face by threads from each fingertip. Near a thread, its finger lifts and the skin stretches toward it. Cut every thread and the hands go limp and the eyes open red.

## Look
- Palette: background `#060403`, ivory text `#ece2d0` (74% when dim), signal red `#b8141d` for the loader, underlines and sound mark. Warm ivory porcelain, deep red cord, warm white key light, red bounce from below.
- Type:
  - Bodoni Moda Variable with optical sizing for the wordmark (23px) and the headline (400, clamp(40px, 4.5vw, 92px), tracking -0.022em).
  - The second headline is in Bodoni italic.
  - Hanken Grotesk Variable 400 at 14px for the UI.
- Composition:
  - Header: "Lachesis" on the left; Figures / House / Commission and the sound button on the right.
  - The hands sit high left and right, wrists out of frame, fingers pointing in and down.
  - The mask hangs centre, slightly low, with the threads converging on it.
  - Headline split: "Nothing / moves" bottom-left, "by / itself." bottom-right, with a centred hint between them.

## Motion and interaction
1. Loader: a 1px red line drops from the top centre to 42vh, filling as the scene loads.
2. Intro (about 4.4 s): the light rises, the hands lower in over 2.6 s, and the threads grow from 2.3 s, staggered.
3. Held: the header fades in. The headline words unmask from the top (clip-path plus a small slide, 1.7 s, staggered). "Move to pull. Click to cut." appears.
4. Idle: each finger lifts on its own slow cycle, the mask sways, and the hands breathe on springs.
5. Pull:
   - Each thread's pull is a Gaussian of the cursor's screen distance to it (reach 0.21). Its finger lifts on a spring while the others relax.
   - Tension stretches the skin at the anchor by up to 0.125 units, with a faint flush.
   - The summed forces move and tilt the mask on a soft spring.
6. Crossing a thread fast plucks it.
7. Cutting:
   - A click on a thread cuts it at that point. The ends recoil and the camera flinches. After 3.6 s it reties itself.
   - A click elsewhere, or on the hint, cuts all ten in order of distance, 0.055 s apart.
8. Free phase:
   - The mask drops and tips back, and the hands go limp and swing apart.
   - After about a second the eyelids open and the eyes glow red. They blink every few seconds and follow the cursor.
   - The headline becomes "Until / it does.", and later the hint reads "Tie it back".
9. Tie back: the threads regrow finger by finger.

## Content
- Title: "Lachesis". Nav: Figures, House, Commission.
- Sound: "Sound off" / "Sound on" beside a red line icon that ripples with the activity.
- Headline: "Nothing moves by itself." then "Until it does."
- Hints: "Move to pull. Click to cut." (touch: "Drag to pull. Tap to cut."), "Tie it back".

## Imagery and assets
- References: use an image model to generate grey-ground views of a porcelain mannequin hand (ivory, visible ball joints) and a smooth ivory mask of a man's face with closed eyes.
- Mesh both:
  - Cut the hand into 16 rigid parts with joint pivots and fingertip points.
  - Mark ten anchors on the mask: jaw, mouth, cheek, outer brow and inner brow on each side.
  - Ship two meshopt glTF files and a rig JSON.
- Threads are simulated ropes with a twisted-fibre cord shader.
- Light: analytic rectangular softboxes in GLSL (a warm top light, side strips, a red card below) plus one shadow map.

## Build
- Stack: Vite + TypeScript + Three.js r187 (WebGL2), no animation library. Fontsource Bodoni Moda and Hanken Grotesk.
- Structure:
  - `stage`: finger targets, tension, cutting and retying, camera.
  - `hand`: the jointed rig.
  - `face`: skin springs, rigid body, eyelids, gaze.
  - `threads`: simulation, pluck, sever, regrow.
  - `glsl`: studio light and skin stretch.
  - `post`: depth of field, red halation, grain.
- Performance:
  - Clamp DPR to 1.3–1.75, then lower it in 15% steps when frames run slow. Resolution drops, never animation.
  - Narrow screens pull the camera back.
  - Phone: no nav, drag to pull, tap to cut.
  - Reduced motion: less idle motion, softer springs.
- Sound (synthesised, off until asked for): a faint low room tone with reverb. A dry pluck of taut cord when a thread is struck, a sharp snap of breaking fibre on each cut, and a softer pluck on each retie. No music.
