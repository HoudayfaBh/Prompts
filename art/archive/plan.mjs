// Writes how many stills each work needs on the walls: node art/archive/plan.mjs > art/archive/gen/plan.json
import { WORKS } from '../../site/archive/data.ts';
import { SHELLS, CELLS } from '../../site/archive/forms.ts';
import { hang } from '../../site/archive/plan.ts';
const h = hang(SHELLS, WORKS);
for (let i = 0; i < CELLS.length; i++) if (!h.slot[i]) throw new Error('cell ' + i + ' has no work');
console.log(JSON.stringify({ works: WORKS.map((w, i) => ({ slug: w.slug, cells: h.cells[i] })), slots: h.slot.map((s) => [s.work, s.k]) }));
