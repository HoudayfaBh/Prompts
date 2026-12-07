// Export every product's outline as polygons (metres) for template drawing.
import { writeFileSync } from 'node:fs';
import { products } from '../../site/offpiste/data.ts';
import { polygons, span } from '../../site/offpiste/shapes.ts';
const out = products.map((p) => ({ slug: p.slug, kind: p.shape.kind, L: p.shape.L, W: span(p.shape), polys: polygons(p.shape) }));
writeFileSync(new URL('outlines.json', import.meta.url), JSON.stringify(out));
console.log(out.map((o) => `${o.slug} ${o.kind} ${o.L}x${o.W.toFixed(3)}`).join('\n'));
