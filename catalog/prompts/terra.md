Build a one-page site for a desert retreat cut into a sandstone canyon, where scrolling is the time of day: one unbroken camera move from first light to the stars, warm, slow and quiet.

## Concept
Scroll moves a clock from 06:10 to 21:45 while the camera glides along a reflecting pool, through the building's slot passage, to a supper table under an overhang and out to the stars. Copy floats in layers over the one picture. Memorable: a huge custom wordmark TERRA behind foreground rocks that drops away letter by letter, words painted on the passage walls sliding past, and AETHER rising behind the ridge at nightfall.

## Look
- Palette: umber `#1a0f0a` (page), bone `#f7ecdc` (text, buttons), sand `#e2b488`, clay `#a8552c` (selection, chosen dates), dial arc `#ffc489`, dial sun `#ffd9ab`, button hover sweep `#f0a35e` to `#ffcf98`. Booking panel `#f3e8d8` with ink `#2a1a11`.
- Type: Ysabeau Variable (Fontsource) only. Body 420 at clamp(1rem, 1.12vw, 1.22rem), lining numerals. Headlines 340, letter-spacing -0.022em, line-height about 1, balanced. Buttons 520.
- Wordmark: draw T, E, R, A, H as SVG paths: wide, low, stems waisted at mid-height and flared at head and foot like wind-worn rock.
- Composition: full-bleed canvas. Fixed bar: logo (after scrolling), nav, a half-circle sun dial with the time, "Sound off", bone "Reserve" button. Headline top-left, aside top-right, four facts along the bottom, TERRA spanning 98% of the width low in frame, feet hidden behind two rock cut-outs.

## Motion and interaction
1. Intro (about 4 s): canvas fades in 1.1 s; a dawn front sweeps left to right over 4.2 s, turning a blue-grey grade warm; rocks rise; the dial counts 05:30 to 06:12; headline lines rise from 115% (power4.out). Early scrolling speeds it 2.4x.
2. Scroll drives a paused GSAP timeline measured in screens (track 1310vh, about 12.1 screens), smoothed with an exponential follow (5.2/s).
3. First 1.6 screens: TERRA's letters fall behind the rocks one by one; the rocks grow, blur and part as the camera pushes in.
4. Footage is scrubbed, never played: between frames, warp both along a stored motion field and blend. A depth map gives mouse parallax and a slow forward breath while scroll rests.
5. Rooms: lines unmask, three cards slide up from 78vh (0.17 s stagger); hover scales the image 1.06 with a passing shine.
6. Passage: two lines of text mapped onto the corridor walls stream past in perspective.
7. Shader extras: pool ripple, hearth shimmer and flicker, then a slowly turning star field with a faint Milky Way masked to the sky; AETHER's letters rise from the horizon.
8. Nav links fly the scroll (sine.inOut, 1.1 to 5.5 s); any wheel or touch cancels.
9. "Reserve" slides in a side panel (0.75 s): room picker, calendar (June to September closed), guests, email, total, "Request these nights". It sends nothing.

## Content
- Nav: Rooms, The passage, The table, The night.
- Hero: "A retreat cut into the canyon wall." Aside: "Thirty-one rooms, one long pool, and fourteen hours of light moving across stone. Scroll to spend a day." Facts: "31 rooms in the east wall", "40 m of sandstone overhead", "2 h from the nearest paved road", "−11° cooler inside at noon".
- "The canyon did most of the work." CTA "Rooms and rates". Cards: Slot Room from €640, Cistern Suite from €980, Rim House from €1,480.
- Walls: "Twelve metres of shade, / sixty steps of quiet."
- "Supper starts when the sun meets the butte."
- "Then we put the lamps out." "Terra is open October to May. Five nights is about right." "Reserve a room", "Back to first light".

## Imagery and assets
- Generate a 16:9 keyframe: a low two-storey sandstone building at the end of a narrow canyon, central slot doorway, two small trees, a long reflecting pool, warm side light, haze. Add keyframes in the passage, at a table for eight under an overhang with a hearth, and at dusk; make four image-to-video clips between them.
- Run a depth model and optical flow on every frame; pack depth and flow in a strip under each frame and encode for WebCodecs.
- Two transparent rock cut-outs, a sky mask, four 4:5 room photographs.

## Build
- Stack: Vite + TypeScript, raw WebGL2 (no Three.js), GSAP, Fontsource.
- Structure: `stage` (footage, letter atlas sprites, rocks, 260 dust points), `film` (WebCodecs into a texture pool), `glsl` (relief, flow blend, dawn, water, wall text, fire, stars), `story` (timeline, stops, hours), `reserve`, `sound`.
- Performance: DPR cap 2 (1.25 on huge screens); 1080 or 1440 footage by screen. Portrait phones: TER/RA and AET/HER on two rows, no nav, stacked copy, swipeable cards, native scroll, no parallax. Without WebCodecs or with prefers-reduced-motion, dissolve five stills and skip tweens.
- Sound (off until toggled, Web Audio noise): canyon wind swelling with scroll speed, a hush in the passage, hearth crackle, crickets at night.
