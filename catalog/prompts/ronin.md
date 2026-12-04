Build a full-screen hero for an independent studio called The Crimson Ronin: a carved samurai bust turns in front of a rising vermilion sun, printed live in four flat inks like a woodblock. The cursor scatters it into dust, and a drag cuts the picture like a blade.

## Concept
The studio is a ronin, a samurai with no master. One weathered bust with a crescent-horned kabuto and a snarling menpō fills the screen. It is built from dust, one grain per texel of its UV atlas, so the cursor blows grains off and they drift back to heal it. A drag is a sword stroke that shears the frame. Every pixel is one of four inks, never blended.

## Look
- Palette (the only inks): sumi `#0e0c0b`, ivory `#ede0c9`, shu vermilion `#d52712`, bronze `#b98541`. Secondary text is ash `#a89c89`.
- Type: Familjen Grotesk Variable (400 headlines, 500 labels) and Zen Antique 400 for Japanese. Use the unit `--u = clamp(0.8px, min(100vw/1440, 100vh/800), 1.5px)`. Headlines are 78u, line-height 0.98, tracking -0.05em.
- Composition (single locked screen):
  - Top bar: a vermilion square seal with 浪 on the left, the nav centred, and a four-bar sound toggle on the right.
  - "Serve / no master." top-left and "Answer / to the work." bottom-right. The lede bottom-left, and a vertical 朱の浪人 top-right.
  - The bust stands centre with its shoulders sinking into black, in front of a huge sun disc.
  - Three notes with bronze square bullets and hairline leaders to points on the sculpture.

## Motion and interaction
1. Loader: an 84u circle fills from the bottom with vermilion as the model loads. It then becomes the sun and grows to full size over 2.4 s (expo.inOut) while the bust assembles from dust.
2. The bust yaws in over 3.6 s, then keeps turning, lingering on the face: speed `0.40 - 0.23·front²` rad/s, with `front = 0.5 + 0.5·cos(yaw)`. It tilts toward the cursor.
3. Headline lines rise from 115% below their masks (1.5 s expo.out, 0.11 s stagger, from 1.0 s). The UI fades in at 1.5 s and the notes at 2.4 s.
4. At 4.2 s, if the visitor hasn't moved, a ghost brush sweeps once across the mask.
5. Brush (radius 0.185 clip units): grains heat up, are pushed along the cursor's velocity, swirl in a curl field and spring home as the heat decays. A velocity trail also smears the sun.
6. Drag 70 px or more to cut (on touch, flick). An ivory blade stroke with a vermilion fringe draws along the line in 0.42 s. The frame shears 2% along the line and opens a thin black gap, then closes over about 1.5 s (expo.inOut). Grains along the line fly apart.
7. Wheel and arrow keys add spin. Ash specks rise, and the leaders withdraw as their anchors turn away.

## Content
- Title: "The Crimson Ronin". Nav: Work, Practice, Journal, Enquire. Toggle: "Sound off" / "Sound on".
- Headlines: "Serve no master." and "Answer to the work."
- Lede: "We are an independent studio. No holding company, no house style, only the blade and the hand."
- Notes:
  - "前立 Maedate — The crest. Two blades, one root."
  - "面頬 Menpō — The mask. Worn to be remembered."
  - "錣 Shikoro — The guard. Laced, never nailed."
- Hint: "Move to scatter. Drag to cut." (on touch: "Touch to scatter. Flick to cut.")

## Imagery and assets
- Bust: generate front, back and side views with an image model, on a grey ground. Show a weathered wood-and-bronze samurai bust with crescent horns, a lamellar neck guard laced in red cord and a moustached mask.
- Convert the views to a textured mesh with an image-to-3D tool. Ship one meshopt glTF with colour, normal and ORM maps.
- The sun (bokashi wipe, fbm mist), the dither and the ash are procedural.

## Build
- Stack: Vite + TypeScript + Three.js r187 + GSAP, with fonts from Fontsource.
- Structure:
  - `Bust`: normalise the mesh to 2 units, bake UV-atlas position and normal textures with 72-direction ambient occlusion, and dilate across seams.
  - `Dust`: a GPU simulation of offset, heat and velocity. Points draw the displaced grains, and the mesh discards where grains have left.
  - `Stage`: shadow map, tone shader, and a composite that dithers to the four inks with Bayer 8x8 in cells of 2 px or more. A final pass draws the blade and shear.
- Performance:
  - Bake textures at 1024 (512 on touch). Step DPR 2 → 1.5 → 1 when frames run slow. Pause on hidden tabs.
  - Phone: hide nav and notes, use larger grains, flick to cut.
  - Reduced motion: no assembly or ash, the sun shown at once, a 35% shear.
- Sound (opt-in, loaded on first toggle): a looping low temple-room ambience, cross-faded so the loop has no seam. Each cut plays a steel blade sound, panned by x.
