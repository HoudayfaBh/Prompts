// Backgrounds: every picture and film plate from the designs, in one wall.
// Anyone can look; downloading follows the design's own access (free with an
// account, or Premium).
import { bySlug, catalog, root, type Background, type Design } from '../catalog';
import { canUse, session } from '../session';
import { authModal, initShell, upgradeModal } from '../shell';
import { $, $$, el, esc, finePointer, icon, segmented, toast } from '../ui';
import '../backgrounds.css';

initShell();

type Kind = 'all' | 'image' | 'video';
const all = catalog.backgrounds;
const KINDS: Record<Kind, string> = { all: 'All', image: 'Images', video: 'Videos' };
let kind: Kind = (['image', 'video'] as const).find((k) => k === new URLSearchParams(location.search).get('show')) ?? 'all';
let shown: Background[] = [];

const gridEl = $('[data-bg-grid]');
const kindsEl = $('[data-kind]');
const design = (b: Background) => bySlug.get(b.design) as Design;
const lockIc = '<svg class="lk" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 9V6.8a3 3 0 0 1 6 0V9" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><rect x="4" y="8.6" width="12" height="9" rx="2.2" fill="currentColor"/></svg>';

/* ---------- Downloading ---------- */

async function download(b: Background) {
  const d = design(b);
  if (!session()) {
    if (d.access === 'pro') { upgradeModal(); return; }
    const ok = await authModal({ design: d, title: 'Sign up to download', sub: `Backgrounds from ${d.name} are free with an account.` });
    if (!ok) return;
  }
  if (!canUse(d)) { upgradeModal(); return; }
  const a = el<HTMLAnchorElement>(`<a href="${root}${b.src}" download="${b.design}-${b.src.split('/').pop()}" hidden></a>`);
  document.body.append(a);
  a.click();
  a.remove();
  toast(`Downloading ${b.name}`, icon.download);
}

/* ---------- The wall ---------- */

const tile = (b: Background, i: number) => {
  const d = design(b);
  const li = el<HTMLLIElement>(`<li class="bg-tile${b.kind === 'video' ? ' is-video' : ''}" style="--r:${b.w / b.h}">
    <button class="shot" type="button" data-open="${i}" aria-label="Open ${esc(b.name)}, from ${esc(d.name)}">
      <img src="${root}${b.thumb}" alt="" loading="${i < 8 ? 'eager' : 'lazy'}" decoding="async">
      ${b.kind === 'video' ? `<span class="vtag">${icon.play}Video</span>` : ''}
    </button>
    <div class="cap">
      <span class="t"><b>${esc(b.name)}</b><a href="${root}?d=${d.slug}">${esc(d.name)}</a></span>
      <button class="icon-btn" type="button" data-dl="${i}" aria-label="Download ${esc(b.name)}">${canUse(d) ? icon.download : d.access === 'pro' ? lockIc : icon.download}</button>
    </div>
  </li>`);
  const img = li.querySelector('img')!;
  const loaded = () => img.classList.add('loaded');
  if (img.complete && img.naturalWidth) loaded(); else img.addEventListener('load', loaded, { once: true });
  if (b.kind === 'video' && finePointer()) {
    let v: HTMLVideoElement | null = null;
    li.addEventListener('pointerenter', () => {
      if (!v) {
        v = el<HTMLVideoElement>(`<video muted loop playsinline preload="auto" aria-hidden="true" src="${root}${b.src}"></video>`);
        v.addEventListener('playing', () => v!.classList.add('ready'));
        img.after(v);
      }
      v.play().catch(() => {});
    });
    li.addEventListener('pointerleave', () => { v?.pause(); });
  }
  return li;
};

function draw() {
  shown = all.filter((b) => kind === 'all' || b.kind === kind);
  gridEl.replaceChildren(...shown.map(tile));
  $$<HTMLElement>('[data-k]', kindsEl).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.k === kind)));
  place();
  const url = new URL(location.href);
  if (kind === 'all') url.searchParams.delete('show'); else url.searchParams.set('show', kind);
  history.replaceState(null, '', url);
}

kindsEl.innerHTML = (Object.keys(KINDS) as Kind[]).map((k) =>
  `<button type="button" role="tab" data-k="${k}" aria-selected="false">${KINDS[k]}<span class="count">${all.filter((b) => k === 'all' || b.kind === k).length}</span></button>`).join('');
const place = segmented(kindsEl);
kindsEl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]');
  if (!b || b.dataset.k === kind) return;
  kind = b.dataset.k as Kind;
  draw();
});

gridEl.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const dl = t.closest<HTMLElement>('[data-dl]');
  if (dl) { download(shown[+dl.dataset.dl!]); return; }
  const open = t.closest<HTMLElement>('[data-open]');
  if (open) show(+open.dataset.open!);
});

/* ---------- Lightbox ---------- */

const box = el(`<div class="bg-box" role="dialog" aria-modal="true" aria-label="Background">
  <div class="stage" data-stage></div>
  <div class="bar">
    <div class="t" data-cap></div>
    <div class="acts">
      <button class="icon-btn glass" type="button" data-prev aria-label="Previous">${icon.chevronLeft}</button>
      <button class="icon-btn glass" type="button" data-next aria-label="Next">${icon.chevronRight}</button>
      <button class="btn btn-light" type="button" data-get>${icon.download}<span>Download</span></button>
      <button class="icon-btn glass" type="button" data-x aria-label="Close">${icon.close}</button>
    </div>
  </div>
</div>`);
document.body.append(box);
let at = -1;

function show(i: number) {
  at = (i + shown.length) % shown.length;
  const b = shown[at];
  const d = design(b);
  const stage = $('[data-stage]', box);
  if (!box.classList.contains('open')) {
    box.classList.add('open');
    document.body.classList.add('locked');
  }
  stage.innerHTML = b.kind === 'video'
    ? `<video src="${root}${b.src}" poster="${root}${b.thumb}" muted loop playsinline autoplay></video>`
    : `<img src="${root}${b.thumb}" alt="${esc(b.name)}">`;
  fit();
  if (b.kind === 'image') {
    // The preview first, the full picture over it once it arrives.
    const full = new Image();
    full.decoding = 'async';
    full.src = `${root}${b.src}`;
    full.decode().then(() => { if (shown[at] === b) stage.querySelector('img')!.src = full.src; }, () => {});
  }
  $('[data-cap]', box).innerHTML = `<b>${esc(b.name)}</b><span>From <a href="${root}?d=${d.slug}">${esc(d.name)}</a> · ${b.w} × ${b.h}${b.kind === 'video' ? ' · video' : ''}</span>`;
  const get = $('[data-get]', box);
  get.innerHTML = canUse(d) ? `${icon.download}<span>Download</span>` : d.access === 'pro' ? `${lockIc}<span>Download with Premium</span>` : `${icon.download}<span>Download free</span>`;

}
/** The picture as large as the screen allows, at its own proportions. */
function fit() {
  const b = shown[at];
  const stage = $('[data-stage]', box);
  const m = stage.firstElementChild as HTMLElement | null;
  if (!b || !m) return;
  const cs = getComputedStyle(stage);
  const W = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const H = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const k = Math.min(W / b.w, H / b.h, 1.5);
  m.style.width = `${Math.round(b.w * k)}px`;
  m.style.height = `${Math.round(b.h * k)}px`;
}
addEventListener('resize', () => { if (box.classList.contains('open')) fit(); });

const hide = () => {
  box.classList.remove('open');
  document.body.classList.remove('locked');
  box.querySelector('video')?.pause();
};
box.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-x]') || t === box || t.matches('[data-stage]')) hide();
  else if (t.closest('[data-prev]')) show(at - 1);
  else if (t.closest('[data-next]')) show(at + 1);
  else if (t.closest('[data-get]')) download(shown[at]);
});
document.addEventListener('keydown', (e) => {
  if (!box.classList.contains('open') || document.querySelector('.modal-root')) return;
  if (e.key === 'Escape') hide();
  if (e.key === 'ArrowLeft') show(at - 1);
  if (e.key === 'ArrowRight') show(at + 1);
});
addEventListener('pi:session', () => { draw(); if (box.classList.contains('open')) show(at); });

draw();
