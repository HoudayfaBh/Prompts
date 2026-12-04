Build a one-person studio portfolio, "Websites that feel alive", where a live 3D betta fish swims through the whole page, follows the visitor's hand in the hero, and pulls each project page in behind its tail.

## Concept
The white page has rounded "windows" cut into it, and every window shows the same warm lit room behind the page. The fish drifts beside the text, perches by the project drum, swims huge through the closing statement and turns every project open into a swim.

## Look
- Palette: page `#fafafb`, ink `#1a0912`, quiet `#75696f`, hairline `#e3dfe2`, mist `#efedf0`, plum `#16050f`, fire `#ff4d14`, peach `#ffb684`, cobalt `#2a36e8`. The room gradient runs dark core `#12040d`, glow `#e8380f`, highlight `#ff8a4c`, light `#fff0e2`, far corner `#5a3cff`.
- Type: Red Hat Display Variable. Headings 300, tracking -0.038em (hero clamp 46–124px, -0.045em); body 450 at 15–17px; buttons 550.
- Composition: a floating bar of frosted pills (logo + "[Your name]", nav, white "Start a project" right). Hero is a full-height window: headline top left, three figures bottom left, intro with "See the work" bottom right, the fish large in the glowing room.

## Motion and interaction
1. Letters come into focus (blur 14px to 0, 26ms per character); cards rise from blur. Lenis smooth scroll (lerp 0.105).
2. Hero: the fish follows the pointer with fins folded until its nose reaches the hand; when the hand rests it turns to you and flares its fins; rush it faster than ~1500px/s and it flees; after 7s idle it returns home. The room glows round the fish; a click sends a ring of light through the water. Hint: "Move, and it follows".
3. Scroll path: keyframed poses (x, y, size, yaw, pitch, flare, facing) by scroll position. Over white sections the fish keeps to the right edge and casts a soft blurred shadow (`#2a0a3a`) on the paper.
4. Two marquee belts of project names run in opposite directions, faster with scroll speed.
5. Approach: 340svh pinned, four steps; a picture strip slides one column per step with a clip-path wipe (1.1s `cubic-bezier(.6,0,.1,1)`).
6. Selected work: seven covers on a curved 3D drum in a window, one per 92svh of scroll, with a "01 / 07" counter; the fish perches beside it.
7. Index: hovering a row shows a cover preview that trails the cursor and tilts with its speed.
8. Opening a project (`#/work/<slug>`): the fish swims across the full screen at 1.5x size and the case page is revealed behind its tail along a wavy clip-path edge; closing reverses it.
9. "Show the mesh" toggles the fish to wireframe; a draggable bezier editor animates a ball; a live FPS card graphs the real frame rate.

## Content
- Nav: About, Approach, Work, Services; "All work" inside cases.
- Hero figures: "[14] sites, all live", "[15k] lines of code in them", "1 pair of hands". Intro: "I'm [Your name]. I design and build websites that behave like places, objects and characters." / "Concept, art direction, 3D, motion and code, made by one person and running live in your browser."
- About: "I make the kind of site [image chip] people stay on just to see what it does next"; card "1:1 — You talk to the person who draws it, codes it and answers for it."
- Approach: "Careful craft behind every detail"; steps "Look closely", "Give it a shape", "Build it for real", "Tune it till it breathes".
- "Selected work", "Everything so far", "Made to be explored, / not just scrolled past", "What I can do for you".
- Contact: "Tell me what you're making. One sentence is enough to start." Chips: Website, Product launch, 3D piece, Something stranger. Footer: "Have something in mind?" "Say hello", email hello@yourdomain.com.
- Keep copy, email, links and projects (slug, name, kind, line, idea, how, tags, five tints) in `content.ts`.

## Imagery and assets
- Generate one razor-sharp flat side-profile studio photo of a halfmoon betta on pure black: cobalt body, fins shifting violet to magenta with a persimmon edge, fins spread flat and not overlapping. Cut it into body, caudal, dorsal, anal and ventral textures; loft the body from its outline and build each fin as a mesh of rays, all in the photo's coordinates.
- Studio still lifes in cobalt, persimmon, plum-black and porcelain: a glass sphere of water, the betta's eye, folding cobalt silk, fanned glass sheets.
- Screenshots of each project as covers.

## Build
- Stack: Vite + TypeScript, Three.js r187, Lenis, custom GLSL, Fontsource.
- Structure: `anatomy.ts` (geometry), `fish.ts` (springs to a pose; fins close when fast), `path.ts` (swim keys), `lead.ts` (follow/flee), `water.ts` (fish, shadow, drum), `ground.ts` (room shader), `main.ts`.
- Performance: lite mode for touch or under 861px: fish only in hero, vow, services and footer; no shadow or blur; native scroll; smaller textures; room shader at half rate; a plain 420ms slide between pages. Drop pixel ratio below 42fps. Reduced motion: plain changes.
- No sound.
