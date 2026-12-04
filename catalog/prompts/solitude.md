Build a quiet, scroll-driven mood site called Solitude: one night alone told in seven painted film stills, each with one small figure and one warm light, where every transition is one lamp becoming the next.

## Concept
Seven scenes follow a man through one night: a boat moored in a meadow, a door with no house, paper birds leaving a skylight, a dark room of still lifes, a house that exists only as its reflection, a valley under parting clouds, the walk home at dawn. Each still hands over to a six-second film of itself. "Sit a while" leaves only picture and sound for one minute.

## Look
- Palette: night `#04080c`, frame `#050a0f`, ink `#f7fbfc`, dim `#a9c0cb`, lamp `#ffd68a`, fallback teal `#0a4a68`, reflection `#9cc3d6`. Plain headline words at 74% opacity, bold words full ink.
- Type: Instrument Serif 400 and italic for headings (clamp 46–118px, line-height .98, tracking -0.028em, balanced); Inter Variable for body (clamp 15–18px/1.6) and 14px/500 UI.
- Composition: a fixed canvas inset 8–14px, 14–24px corners. Bar: wordmark left, scene nav centre, "Sound off" and a glass pill right. First screen: headline centred high over starry sky, boat and lantern small in the lower 40 percent. Later scenes put words in each picture's empty side.
- Pills: glass (`rgb(190 225 240 / .05)`, 6px blur, gradient hairline), warming to amber on hover.

## Motion and interaction
1. Arrival: the first picture lights outward from its lantern over 4.2s, then words arrive one by one (blur 9px to 0, rise .22em, 1.5s `cubic-bezier(.2,.6,.2,1)`, 95ms stagger).
2. Scroll: sections are 210vh. Story position advances one unit per scene over the last screen before each section, damped at 5.2/s. Words are fixed and show near their scene.
3. Transition shader: the next picture appears inside the current one's light. A noisy radial threshold (fbm, sweeping -0.86 to 1.32) grows from the lamp, the old picture keeps its highlights longer than its shadows, and a warm `vec3(1,.66,.26)` rim burns on the edge. Outgoing zooms to +20%, incoming settles from +16%.
4. Live over the footage: twinkling stars only where pixels read as sky, a shooting star every ~14s, 110 fireflies and 120 sparks rising from the light (one GL_POINTS draw), grass sway and water ripple below per-scene lines.
5. Cursor: the picture leans toward the pointer, ground more than sky (0.35–1.15% parallax).
6. Dark room: three still lifes feathered into black; each brightens only in a circle around the pointer, like a carried lamp.
7. "Still water remembers." has a mirrored, rippling reflection (SVG feTurbulence + feDisplacementMap).
8. Nav clicks glide 1.5–4.6s; any wheel, key or touch cancels.
9. Sit a while: UI fades, sound turns on, an amber thread fills over 60s, three lines appear in turn, cursor hides until moved. "Get up" or Escape returns.

## Content
- Nav: Leave, Wander, Notice, Remember, See, Return. Buttons: "Sound off", "Sit a while", "Begin the evening", "Get up".
- H1: "**Drift** until the world **goes quiet.**" Body: "A small place for the hours that belong to no one else. Bring nothing. Stay as long as you like."
- "Leave the noise *at the door.*" / "Let the mind *wander off.*" / "In the dark, small things *grow large.*" / "Still water *remembers.*" / "And then *you can see for miles.*" / "Carry the quiet *home.*"
- Dark room: "An hour with a lamp", "Nobody is waiting", "Hold it lightly *and it stays.*"
- Minute: "One minute. Nothing to do." / "Still here." / "That was a minute. Nobody missed it."

## Imagery and assets
Generate seven 16:9 stills with an image model in one style: a dreamlike film still between 35mm photograph and oil painting, strong halation, painterly dabs, deep teal-blue night sky (`#0a4a68` low, `#062f45` high), exactly one amber light. The figure is always the same young man with short tousled dark hair, oversized off-white shirt, dark brown trousers, seen from behind, small. Keep half of each frame empty for text. For the dark room, make three more: a night garden round a glowing pool, a windowsill with lamp, letter, teacup and moths, a man's cupped hands holding fireflies. Turn each scene still into a 6s loop with image-to-video: locked camera, gentle breeze, breathing flame, first frame identical to the still.

## Build
- Stack: Vite + TypeScript, raw WebGL2, Fontsource fonts. No 3D library.
- Structure: `scenes.ts` (light, crop focus, horizon, mote amounts, glow, wind/water lines, sound bed); `stage.ts` (textures, video, passes); `glsl.ts` (scene, motes, bright pass, blur at 1/4 and 1/16, finish: halation, flicker, film shoulder, vignette, grain); `sound.ts`; `main.ts`.
- Performance: DPR max 2, pixels max 2560×1600; load only neighbouring scenes. Phones: drop the wide blur and motes, no pointer lean, native scroll. Reduced motion: stills and plain dissolves. No WebGL: first still behind the words.
- Sound: off until asked. Four looping beds of recorded natural ambience (night meadow with crickets, a quiet room, still lake water, dawn birds) crossfaded by story position. No music.
