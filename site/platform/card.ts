// One design in a grid. The picture is the cover; a recorded preview plays
// over it on hover (or, on touch screens, while the card is centred).
import {
  LIVE_LINKS, ambient, ambientNow, baseLikes, coverSrcset, coverUrl, designUrl, isNew, liveUrl, previewSources, typeLabel, type Design,
} from './catalog';
import { isSaved, session, toggleSaved } from './session';
import { authModal } from './shell';
import { el, esc, finePointer, icon, toast } from './ui';

export interface CardOptions { sizes?: string; eager?: boolean; onOpen?: (d: Design) => void }

// Premium's mark: a two-tone diamond. On its own it is a bright light blue,
// icy at the top, with a cold glow (base.css .pro-gem); inside a button it
// takes the button's colour.
export const gem = (cls = '') => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 20 20" aria-hidden="true"><path d="M6 3.5h8l3.5 4.5h-15z" fill="currentColor"/><path d="M2.5 8h15L10 17.3z" fill="currentColor" opacity=".68"/></svg>`;
let frosts = 0;
export const frostGem = (cls = '') => {
  const id = `frost${frosts++}`;
  return `<svg class="pro-gem${cls ? ` ${cls}` : ''}" viewBox="0 0 20 20" aria-hidden="true"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="3.5" x2="0" y2="17.3"><stop offset="0" stop-color="#c6eef6"/><stop offset=".5" stop-color="#7fd2ea"/><stop offset="1" stop-color="#45b4e0"/></linearGradient></defs><path d="M6 3.5h8l3.5 4.5h-15z" fill="url(#${id})"/><path d="M2.5 8h15L10 17.3z" fill="url(#${id})" opacity=".68"/></svg>`;
};
export function badges(d: Design) {
  return [
    d.access === 'free' ? '<span class="badge badge-free">Free</span>' : `<span class="pro-mark" role="img" aria-label="Premium" title="Premium">${frostGem()}</span>`,
  ].join('');
}

export function card(d: Design, opts: CardOptions = {}) {
  const sizes = opts.sizes ?? '(min-width: 1560px) 500px, (min-width: 900px) 31vw, (min-width: 640px) 47vw, 92vw';
  const li = el<HTMLLIElement>(`<li class="card" data-slug="${d.slug}" style="--amb:${ambientNow(d)}">
    <span class="glow" aria-hidden="true"></span>
    <a class="media" href="${designUrl(d)}" data-open tabindex="-1" aria-hidden="true">
      ${d.cover ? `<img src="${coverUrl(d)}" srcset="${coverSrcset(d)}" sizes="${sizes}" width="1600" height="1000" alt="" decoding="async" ${opts.eager ? 'fetchpriority="high"' : 'loading="lazy"'}>` : ''}
      <span class="sheen"></span>
      ${d.preview.length ? '<span class="tag-preview"><i></i>Preview</span>' : ''}
    </a>
    <div class="over">
      ${LIVE_LINKS ? `<a class="live" href="${liveUrl(d)}" target="_blank" rel="noopener" aria-label="Open ${esc(d.name)} live in a new tab">${icon.arrowUpRight}<span>Live</span></a>` : ''}
      <button class="save like${isSaved(d.slug) ? ' on' : ''}" type="button" aria-pressed="${isSaved(d.slug)}" aria-label="Like ${esc(d.name)}">${likeInner(d.slug)}</button>
    </div>
    <div class="meta">
      <div class="t">
        <div class="n"><a class="name" href="${designUrl(d)}" data-open>${esc(d.name)}</a>${isNew(d) ? '<span class="badge badge-new">New</span>' : ''}</div>
        <span class="sub">${esc(typeLabel(d))}</span>
      </div>
      <div class="b">${badges(d)}</div>
    </div>
  </li>`);

  const img = li.querySelector('img');
  if (img) {
    const done = () => {
      img.classList.add('loaded');
      ambient(d, img).then((c) => li.style.setProperty('--amb', c));
    };
    if (img.complete && img.naturalWidth) done(); else img.addEventListener('load', done, { once: true });
  }

  li.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('.save')) { e.preventDefault(); save(d, li); return; }
    const open = t.closest('[data-open]');
    if (open && opts.onOpen && !(e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) {
      e.preventDefault();
      opts.onOpen(d);
    }
  });

  if (d.preview.length) {
    if (finePointer()) {
      li.addEventListener('pointerenter', () => play(li, d));
      li.addEventListener('pointerleave', () => stop(li));
    } else touchPreviews.observe(li);
  }
  return li;
}

/* ---------- Saving (shown as likes) ---------- */

export const likes = (slug: string) => baseLikes(slug) + (isSaved(slug) ? 1 : 0);
const likeInner = (slug: string) => `${isSaved(slug) ? icon.heartFill : icon.heart}<span>${likes(slug)}</span>`;

export async function save(d: Design, scope?: HTMLElement) {
  if (!session()) {
    const ok = await authModal({ design: d, title: 'Keep the designs you love', sub: 'A free account keeps a collection of saved designs, on every device.' });
    if (!ok) return;
  }
  const on = toggleSaved(d.slug);
  toast(on ? `Saved ${d.name}` : `Removed ${d.name}`, on ? icon.heartFill : icon.heart);
  void scope;
}

addEventListener('pi:saved', (e) => {
  const { slug, saved } = (e as CustomEvent).detail as { slug: string; saved: boolean };
  document.querySelectorAll<HTMLElement>(`[data-slug="${slug}"] .save, .save[data-slug="${slug}"]`).forEach((b) => {
    b.classList.toggle('on', saved);
    b.setAttribute('aria-pressed', String(saved));
    b.innerHTML = b.classList.contains('like') ? likeInner(slug) : saved ? icon.heartFill : icon.heart;
  });
});

/* ---------- Preview playback ---------- */

function video(li: HTMLElement, d: Design) {
  let v = li.querySelector('video');
  if (!v) {
    v = el<HTMLVideoElement>('<video muted loop playsinline preload="none" aria-hidden="true"></video>');
    for (const s of previewSources(d).reverse()) v.append(el(`<source src="${s.src}" type="${s.type}">`));
    v.addEventListener('playing', () => { v!.classList.add('ready'); li.classList.add('playing'); });
    li.querySelector('.media img')?.after(v);
  }
  return v;
}

function play(li: HTMLElement, d: Design) {
  const v = video(li, d);
  v.play().catch(() => { /* not ready or not allowed */ });
}

function stop(li: HTMLElement) {
  const v = li.querySelector('video');
  if (!v) return;
  v.pause();
  v.classList.remove('ready');
  li.classList.remove('playing');
  setTimeout(() => { if (v.paused) v.currentTime = 0; }, 400);
}

// On touch screens, play the one card nearest the middle of the screen.
const visible = new Map<HTMLElement, number>();
let current: HTMLElement | null = null;
const touchPreviews = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const li = e.target as HTMLElement;
    if (e.intersectionRatio > 0.6) visible.set(li, e.intersectionRatio); else visible.delete(li);
  }
  const mid = innerHeight / 2;
  let best: HTMLElement | null = null, bestDist = Infinity;
  for (const li of visible.keys()) {
    const r = li.getBoundingClientRect();
    const dist = Math.abs(r.top + r.height / 2 - mid);
    if (dist < bestDist) { best = li; bestDist = dist; }
  }
  if (best === current) return;
  if (current) stop(current);
  current = best;
  if (best) {
    const slug = best.dataset.slug!;
    import('./catalog').then(({ bySlug }) => { const d = bySlug.get(slug); if (d && current === best) play(best!, d); });
  }
}, { threshold: [0, 0.6, 0.8, 1] });
