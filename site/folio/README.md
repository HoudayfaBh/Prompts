# Houdayfa

The portfolio. A betta fish swims through it from the first line to the last, and pulls each project page in behind its tail.

**To change the words, the email, the links or the projects, edit `content.ts`.** The email there is a placeholder. The form opens the visitor's mail app until `endpoint` is set to a form service.

- `anatomy.ts` the fish as geometry: a body lofted from its outline, and fins as lists of rays. Same coordinates as the source picture.
- `fish.ts` how it moves: a spring towards a pose, heading from speed, fins that close when it hurries and open when it rests.
- `glsl.ts` every shader. `fin()` is the cloth, `spine()` bends the whole animal, `GROUND_FS` is the lit room behind the page.
- `path.ts` the swim: where the fish is for every scroll position.
- `lead.ts` the hero's interaction: the fish follows the hand, opens its fins when it arrives, and flees if rushed.
- `water.ts` the 3D canvas: the fish, its shadow on the paper, the drum of projects.
- `ground.ts` the gradient. Sections with class `window` are holes in the white page that it shows through.
- `type.ts` letters that come into focus. `case.ts` a project page. `main.ts` everything else, including the fish transition (`run`, `cut`).
- `art/folio/` prompts for the stills (Higgsfield, GPT Image 2.6), `cut.py` which cuts the fish from one flat picture, `shoot.mjs` which photographs the other sites, `pack.py`.

Phones and narrow windows get `lite` (`util.ts`): the fish only in the hero, the vow, the tank and the footer, no shadow pass, no blur, native scroll, smaller textures, the gradient at half rate, and a plain slide between pages.

`#/work/<slug>` opens a project. `?debug` puts the parts on `window`, `&manual` stops the clock and `step(dt, n)` moves it. Reduced motion shows plain changes. No sound.
