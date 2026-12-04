// The wall at the top of the library: every design on one tilted plane,
// drifting slowly. At rest it is a ghost in the corner light; the cursor
// carries a lamp that brings the designs under it to full colour. Hovering a
// tile names it; clicking it opens the design.
//
// Cheap by construction: rows drift with CSS animations (compositor only),
// and the lamp is a mask gradient whose centre moves; nothing is drawn per
// frame in script.
import { coverUrl, designUrl, industryLabel, typeLabel, type Design } from './catalog';
import { esc, finePointer, icon, reducedMotion } from './ui';

const ROWS = 6;
const PER_ROW = 13;

export function createWall(top: HTMLElement, designs: Design[], onOpen: (d: Design) => void) {
  const host = top.querySelector<HTMLElement>('[data-wall]')!;
  const tag = top.querySelector<HTMLElement>('[data-wall-tag]')!;
  const list = designs.filter((d) => d.cover);
  if (!list.length) return;

  // Each row starts somewhere else in the library, so neighbours differ.
  const rows = Array.from({ length: ROWS }, (_, r) => {
    const start = (r * 7) % list.length;
    const picks = Array.from({ length: PER_ROW }, (_, i) => list[(start + i * (r % 2 ? 3 : 1)) % list.length]);
    const tiles = [...picks, ...picks].map((d, i) => `<a class="tile" href="${designUrl(d)}" data-slug="${d.slug}" tabindex="-1"${i >= PER_ROW ? ' data-copy' : ''}>
      <img src="${coverUrl(d, 800)}" alt="" width="800" height="500" decoding="async" loading="${r < 4 ? 'eager' : 'lazy'}" fetchpriority="low"></a>`).join('');
    return `<div class="row" style="--dur:${150 + r * 23}s;--dir:${r % 2 ? 'reverse' : 'normal'}"><div class="track">${tiles}</div></div>`;
  });
  host.innerHTML = `<div class="plane">${rows.join('')}</div>`;

  const bySlug = new Map(list.map((d) => [d.slug, d]));

  /* The lamp: eased toward the pointer, written as two CSS variables. */
  const fine = finePointer();
  let tx = 0, ty = 0, x = 0, y = 0, raf = 0, on = false;
  const step = () => {
    x += (tx - x) * 0.22;
    y += (ty - y) * 0.22;
    top.style.setProperty('--x', `${x.toFixed(1)}px`);
    top.style.setProperty('--y', `${y.toFixed(1)}px`);
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.4 ? requestAnimationFrame(step) : 0;
  };
  const aim = (e: PointerEvent) => {
    const r = top.getBoundingClientRect();
    tx = e.clientX - r.left;
    ty = e.clientY - r.top;
    if (!on) { x = tx; y = ty; on = true; top.classList.add('lit'); }
    if (!raf) raf = requestAnimationFrame(step);
  };
  if (fine) {
    top.addEventListener('pointerenter', aim);
    top.addEventListener('pointermove', aim);
    top.addEventListener('pointerleave', () => { on = false; top.classList.remove('lit'); hide(); });
  }

  /* The name of the design under the cursor. */
  let shown: string | null = null;
  const show = (d: Design) => {
    if (shown === d.slug) return;
    shown = d.slug;
    tag.innerHTML = `<b>${esc(d.name)}</b><span>${esc(typeLabel(d))} · ${esc(industryLabel(d))}</span>${icon.arrowUpRight}`;
    tag.classList.add('on');
  };
  const hide = () => { shown = null; tag.classList.remove('on'); };
  host.addEventListener('pointerover', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('.tile');
    const d = t && bySlug.get(t.dataset.slug!);
    if (d && fine) show(d);
  });
  host.addEventListener('pointerleave', hide);

  host.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('.tile');
    const d = t && bySlug.get(t.dataset.slug!);
    if (!d || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    onOpen(d);
  });

  /* Drift only while the band is on screen, and never for reduced motion. */
  if (reducedMotion()) top.classList.add('still');
  new IntersectionObserver(([e]) => top.classList.toggle('paused', !e.isIntersecting)).observe(top);
  document.addEventListener('visibilitychange', () => top.classList.toggle('hidden-tab', document.hidden));
}
