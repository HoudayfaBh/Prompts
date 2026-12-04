// One design in a grid. The picture is the cover; a recorded preview plays
// over it on hover (or, on touch screens, while the card is centred).
import {
  ambient, ambientNow, coverSrcset, coverUrl, designUrl, industryLabel, isNew, previewSources, typeLabel, type Design,
} from './catalog';
import { isPro, isSaved, session, toggleSaved } from './session';
import { authModal } from './shell';
import { el, esc, finePointer, icon, toast } from './ui';

export interface CardOptions { sizes?: string; eager?: boolean; onOpen?: (d: Design) => void }

// The lock shows what Premium opens; members see the tag without it.
const lock = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 9V6.8a3 3 0 0 1 6 0V9" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><rect x="4" y="8.6" width="12" height="9" rx="2.2" fill="currentColor"/></svg>';
export function badges(d: Design) {
  return [
    d.access === 'free' ? '<span class="badge badge-free">Free</span>' : `<span class="badge badge-pro${isPro() ? ' open' : ''}">${lock}Premium</span>`,
  ].join('');
}
addEventListener('pi:session', () => document.querySelectorAll('.badge-pro').forEach((b) => b.classList.toggle('open', isPro())));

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
      <button class="save like${isSaved(d.slug) ? ' on' : ''}" type="button" aria-pressed="${isSaved(d.slug)}" aria-label="Like ${esc(d.name)}">${likeInner(d.slug)}</button>
    </div>
    <div class="meta">
      <div class="t">
        <div class="n"><a class="name" href="${designUrl(d)}" data-open>${esc(d.name)}</a>${isNew(d) ? '<span class="badge badge-new">New</span>' : ''}</div>
        <span class="sub">${esc(typeLabel(d))} · ${esc(industryLabel(d))}</span>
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

// Placeholder like counts until the API keeps real ones: steady per design,
// a little higher for the designs ranked first, plus one for your own like.
function baseLikes(slug: string) {
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 18 + (h % 64);
}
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
