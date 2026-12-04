Build a product site for HIVE, an imagined AI colony, where every section is one thing real ants do, every picture is redrawn as raster lines, and tiny ants carry each heading in pixel by pixel.

## Concept
Each section pairs an ant behaviour with a feature: trails (a shared board), castes (agent roles), army-ant bridges (integrations), a cast nest (memory), a quorum (trust). An ant carries an orange cube through the page; on the last screen it arrives as the full stop.

## Look
- Palette: bone `#e9e7df`, ink `#0b0b0a`, amber `#ff9d0a`, cobalt `#1d2bd6`, flame `#ff5a00`, white `#fffefa`. Each section uses two: trails and start ink/amber, castes and plans amber/ink, job desk cobalt, bridge bone/cobalt, nest black/bone.
- Type: a custom uppercase pixel typeface on an 8×10 grid for headings, each font pixel a whole unit `u` (`round(width/480)` clamped 2–5; 2px on phones). Body IBM Plex Mono 400/500.
- Composition: a 36px bone bar with a 3px ink rule (pixel-ant logo, nav, "Start a colony", live clock). Hero: giant "HIVE / AI COLONY" top left, lede, ink button with a hard offset shadow on hover, "Six castes ■ One brief ■ No manager" at the foot; the ant stands right, feet on the bottom edge.

## Motion and interaction
1. Raster shader: every picture is drawn as horizontal lines 2u apart, absent in the light, thicker in the dark, broken where they begin, closing to one-bit pixels in the darkest areas. Saturated orange is detected and kept as the accent, with faces told apart by line density.
2. The hero prints in over 1.5s. Headings are built by ants: one per font pixel walks in, drops it and leaves (1.5–2s). A speech bubble types "Found it. Three sources, one trail.", "Carrying the last piece now." and more.
3. Raster rows bend away within ~46u of the cursor; fast scroll tears rows sideways.
4. Section change: the next section swells up out of the lines of the one before along a noisy band.
5. Sections are sticky 100vh pins; trails runs 4.6 screens, castes 7, bridge 2.6, nest 5.
6. Trails: a real pheromone simulation (home and food scent grids). Most ants run unseen so roads form within a scroll; a few dozen visible ants stroll. Four steps wipe in; at the fourth a wall drops on the busiest road and traffic reroutes. Counter: "0 crumbs carried home".
7. Castes: six photos swap with scroll; antennae, jaws and abdomens sway by local UV warps in stop-start rhythm.
8. A job: a cobalt desk of bordered windows (Brief, Job graph, Trail log, Carried home, tape). Three recorded jobs; drag the tape to scrub. Tasks fill amber, returned ones flash flame; a "Quorum" stamp lands.
9. Bridge: ants grow from both banks to meet as you scroll, between "Your inbox" and "Your ledger".
10. Nest: the tall nest scrolls up past six amber chamber notes that wipe open beside it.
11. Quorum: ten squares round a ring of ants fill flame one by one to the chosen threshold (Draft 4/10, Standard 7/10, Critical 10/10).
12. Start: the form replies with an estimate of pieces and agents, and says nothing was sent.

## Content
- Nav: Trails, Castes, A job, Tools, Memory, Trust, Plans. CTAs: "Start a colony", "Watch one work ›".
- Hero: "Give it one job. Many small agents split it up, work every part at once, check each other and carry the finished thing back to you."
- Headings: "No ant knows the plan", "Six castes", "Watch one work", "They become the bridge", "It remembers like a nest", "Nothing leaves until they agree", "Pay by the job", "Consider it done."
- Castes: Scout, Cutter, Carrier, Builder, Soldier, Nurse. Tools: API, MCP, Browser, Files. Chambers: Trails, Sources, House rules, Mistakes, Seeds, The drain.
- Plans: Minor $0, Media $49 a month, Major "Ask". Input: "What needs doing?" placeholder "Find forty cafés that should sell our coffee", button "Release". Footer: "HIVE is a concept. No ants were managed."

## Imagery and assets
Generate with an image model, as black-and-white studio macro photographs on pale ground: an ant carrying a small orange cube (16:9, the only colour); six caste portraits in side view (4:3); ants linked into a bridge between two stone ledges (wide); a tall cast-aluminium nest on black (vertical); ten ants in a ring round a sugar cube, from above; three ant sizes in a row. One short seamless video loop of the hero ant.

## Build
- Stack: Vite + TypeScript, raw WebGL2 for the raster stage, Canvas 2D for the ants.
- Structure: `scenes.ts` (colours, rects, sway points), `stage.ts`/`glsl.ts` (raster shader, two scenes at once), `crew.ts` (24-direction ant sprite sheet, heading builders), `trails.ts` (simulation), `run.ts` (recordings), `main.ts` (scroll layout).
- Performance: one fullscreen pass, DPR max 2. Phones: u = 2, no pointer effects, native scroll. Reduced motion: settled states, simulation pre-run. No WebGL: words on flat colours.
- No sound.
