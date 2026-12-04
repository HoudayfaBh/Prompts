Build a single-screen studio hero where a marble hand and a liquid-chrome hand assemble a sphere of twenty cut pieces as the cursor approaches; the finished sphere then opens into a live cyanotype drawing of itself.

## Concept
Two sculpted hands wait in the dark either side of a sphere in pieces: white marble from the lower left, mirror chrome from the upper right. Bring the cursor near and they set the pieces from the bottom up: marble, a seam of travertine, chrome, and the chrome hand places the cap with its fingertips. The joints glow, close without a trace, and the hands let go; move away and it comes apart. The headline letters sit slightly out of true until the work is whole. Click the finished sphere and it becomes an engraved drawing on Prussian-blue cyanotype paper.

## Look
- Palette: background `#0e0e0f`, ivory `#ece7df`, dim ivory `rgb(236 231 223 / .56)`, stone `#c2a585` (progress, cursor arc), drawing highlight `#efc59a`; the sheet is Prussian blue with ivory lines.
- Type: Cormorant Variable for logo (26px), headline (300, clamp(44px, 5.5vw, 108px), line-height .92, second line italic) and lede. Geist Mono 400, 11px, uppercase, tracking .09em, for the rest.
- Composition: hands own lower-left and upper-right; words take the other corners. Header and lede top-left, headline bottom-right, a centred status line at the bottom under an 88px progress hairline. Custom cursor: a 44px ring whose stone arc fills as the work closes.

## Motion and interaction
1. Loader: an 88px hairline fills in stone; UI fades in over 1.8 s.
2. Proximity, not clicks: pointer distance to the sphere sets a target `p` (0 to 1). A fast spring drives the gesture (wrists, fingers) and a slower one drives the work, so the hands lead and the pieces follow.
3. Each piece flies home lined up along its exit direction, then straight in. Closing joints darken; when all twenty are seated they flash and vanish.
4. Each headline letter has a seeded random offset, rotation and fade, all scaled by a CSS variable `--k` (1 minus smoothstep of progress), so the line straightens as the sphere closes.
5. Idle: untouched, the hands assemble it themselves 2.4 s after load, hold it about 6 s, and repeat every 17 s.
6. Click the whole sphere: over 4.3 s a ring expands from the touch point; matter turns to warm bronze then cyanotype blue, the hands become engravings and withdraw, and the camera backs off until the view is flat.
7. The drawing has three states (wheel, arrows or the words Whole, Apart, Unrolled). Unrolled lays the skin flat in stereographic projection so every cut stays a true circle while dragged. The cursor is a lens showing real stone under the lines. Click a part to take it out and measure it; rest on one of nineteen small globes to undo that cut. "Back to the hands" reverses everything.

## Content
- Logo "Ashlar". Nav: Work, Studio, Method, Contact. "Sound off".
- Headline: "Every part / in its place." Lede: "A design studio for objects, identities and rooms. We cut each part until it fits the next, and stop when nothing is left over."
- Status: "Bring your hand to the work" (touch: "Touch and hold the work"), "00 / 20 parts set", "Whole. Click it to see how it was made."
- Drawing headings: "One sphere." / "Twenty parts." / "Nineteen cuts." Caption: "Ten of marble, four of travertine, six of chrome. No pins and no glue: every part is held by its neighbours. Choose one to take it out." Buttons "Put it back", "Back to the hands".

## Imagery and assets
- Marble hand: a sculpted hand and forearm rigged with 17 joints, with normal and occlusion maps; marble veining in the shader.
- Chrome hand: generate back and palm orthographic views of a slender, idealised mannequin hand (no nails, no lines), make a mesh with image-to-3D and rig it the same way.
- Studio: generate a 360 equirectangular HDRI of a dark photo studio with softboxes and strip lights for the chrome to reflect.
- Paper: generate a flat scan of a blank hand-brushed cyanotype sheet, deep Prussian blue with a ragged ivory border.
- The sphere is procedural: cut a ball by random planes into convex pieces at load; round edges in the shader from the cutting planes.

## Build
- Stack: Vite + TypeScript, Three.js r187, Fontsource (Cormorant Variable, Geist Mono). No GSAP.
- Structure: `stage` (hands, sphere, springs), `sculpture` (plane cutting, paths, joints), `hand` (rig, poses), `study` + `drawing` (cyanotype room, analytic lines), `ink` (engraved-line shaders), `post` (focus, bloom, grade, grain), `sound`. Chrome reflects two cube cameras rendered on alternate frames.
- Performance: DPR capped at 2 and a 3.6M-pixel budget; slow frames step quality down to 0.6. Phones: touch and hold to assemble, release to open the drawing, smaller paper, no custom cursor. prefers-reduced-motion: no idle demo, calmer sway, 3x faster exposure. A keyboard button "Assemble the sphere" toggles the work.
- Sound (off until toggled, synthesised effects only): a dry knock as stone seats, a bright metallic ring for chrome, a soft shimmer when whole, quiet room tone that opens as the work closes, a rising rush of air for the exposure.
