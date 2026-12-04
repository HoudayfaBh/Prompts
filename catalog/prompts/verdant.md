Build VERDANT: a single-shot scrolling site for a landscape architecture studio, where ink sketches on tracing paper grow into the photographed gardens they became. The mood is calm and precise, in morning light.

## Concept
"We draw gardens that outgrow us." The site is one continuous shot of 24 screens. In order, the visitor sees:
- a courtyard surveyed, drawn and grown
- the same courtyard from planting day to year 25
- the soil and water beneath it
- native plants as herbarium sheets
- four projects, each with a drawing registered to its photograph
- trees the visitor plants by hand

## Look
- Palette: night `#111913`, paper `#f3f0e8`, vellum `#ebe7dc`, ink `#17231c`, sage `#c3cfae` (italics on dark), moss `#4f6b45` (italics on paper), survey red `#d9502b`.
- Type:
  - Headlines: Fraunces Variable, weight 300, opsz 144, SOFT 100, clamp(44px, 6.3vw, 116px), tracking −0.028em. Set the second line italic in sage with WONK 1. Lines rise from behind a mask.
  - Body: Geist Variable.
  - Labels: DM Mono, uppercase, 11.5px.
- First screen: a full-bleed photograph of a sunken courtyard with a reflecting pool and birches in mist. Place:
  - the headline bottom-left and the intro bottom-right
  - a top bar with "VERDANT", Work, Practice, Contact, Sound and a pill "Start a project"
  - a numbered mono index on the left
  - a drawing title block bottom-right: a north arrow, "Sheet 01 / 06 · Ground", "Scale 1:200", "51.92° N 4.48° E" and a scale bar

## Motion and interaction
1. Loading: contour lines plot themselves while a level counter climbs from "+00.00 m" over "Surveying the ground".
2. Intro: scroll is held for 3.4 s.
   - The sketch inks itself: lines first, then washes (0.15–1.6 s).
   - The photograph grows out of the sketch from the ground up (1.75–3.7 s), driven by a per-pixel order map plus noise.
   - The headline lands at 3.0–4.2 s.
3. Lens: on hover, a 150 px circle shows the first drawing, tagged "Sketch · Oct 2000". A click flips the whole garden back to the drawing. Leaves stir and the pool shivers on their own.
4. Time (scroll 1.3–4.75): the garden runs back to planting day, then forward to year 25, under a giant year counter and a 2001–2026 ruler. Each pixel changes in its own order, taken from a map of where planting day and year 25 differ.
5. Below (5–9): the garden lifts and a section drawing opens under it, with notes on red leader lines. Press and hold to rain:
   - the photograph darkens and streaks
   - water soaks down the section, fastest along the roots
   - the cistern fills, and "Rain kept N litres" climbs to 40 000
6. Palette (8.75–13.75): a frosted tracing-paper sheet slides in (78% cream, 18 px backdrop blur). Six herbarium sheets drop onto it one after another, at different depths. Hovering a sheet lifts it on a spring and slides out its label.
7. Work (12.9–19.8): four projects pass horizontally. Each photograph carries a tracing sheet of the same view, which slides off as the project arrives. Drag it back and the lines meet the photograph.
8. Practice, then Visit: the drawing returns. A click plants a tree, up to 14: an ink plan symbol with the grown garden opening inside its canopy. A huge "VERDANT" rises at the foot.

## Content
- Kicker: "Landscape architecture / Rotterdam, since 2009".
- Headlines:
  - "We draw gardens / that outgrow us."
  - "A garden starts there."
  - "Half of every garden / is underground."
  - "Every planting plan starts / with what already grows here."
  - "Fourteen people, / six gardens a year."
  - "Show us / your ground."
- Line: "A building is finished the day it opens."
- Projects: Waalkade Steps, Library Meadow, Hollow Quarry, Winter Hof.
- Stats: 212 places, 31 400 trees, 94% native plants.
- CTA: "Start a project", linked to a placeholder email.

## Imagery and assets
Generate every image with an image model, with no people in any of them:
- The courtyard photograph.
- Three registered variants made with the courtyard as reference: planting day, year 6, and a fine-liner perspective sketch on tracing paper.
- A section drawing of the soil, roots and cistern.
- Six herbarium sheets.
- Four project photographs (riverbank steps, a roof meadow, a quarry pool, a frosted winter garden), each with a registered ink drawing.

Compute the age map from the difference between planting day and year 25.

## Build
- Stack: Vite + TypeScript, raw WebGL2 (one full-screen triangle per program), Lenis (lerp 0.09, wheelMultiplier 0.8), Fontsource.
- Structure:
  - `main.ts`: the score as a function of screens scrolled, plus layout and pointer handling.
  - `stage.ts`: textures in priority order.
  - `glsl.ts`, four programs:
    - BG: the survey.
    - GARDEN: ages, sketch, lens, rain, trees, and a quiet zone behind the words.
    - SECTION: water and tank.
    - WORK: photograph plus frosted sheet.
- Performance:
  - Phones: native scroll, smaller pictures, no lens or dragging, the section without notes, and specimen labels on tap.
  - Reduced motion: no Lenis and no pulses.
- Sound, off until pressed: a looped early-morning garden field recording, quieter under paper; rain made from band-passed noise and drop taps; a paper rustle on hover; and an earthy thud when a tree is planted. No music.
