import * as THREE from 'three';
import Lenis from 'lenis';
import { World, clamp, damp } from './world';
import { Post } from './post';
import { ALL, NN, S_TOTAL, walkAt, pad } from './data';

const $ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as E;
const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (key: string, small = lite) => `${base}vault/${key}${small ? '-s' : ''}.webp`;

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]vault|public[\\/]vault)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/vault/');
  if (!mine) return new Promise<void>(() => {});
});

const body = document.body;
const canvas = $<HTMLCanvasElement>('#gl');
const track = $('.track');
const title = $('.title'), card = $('.card'), out = $('.out'), index = $('.index');
const sheet = $('.sheet'), sImg = $<HTMLImageElement>('.sheet-img'), sRefl = $<HTMLImageElement>('.sheet-refl'), strip = $('.strip');
const tag = $('.tag'), cursor = $('.cursor'), cursorText = $('span', cursor);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
renderer.autoClear = false;
renderer.setClearColor(0x000000, 1);

// ---------------------------------------------------------------- the two lists of everything
const marks = ALL.map((p, k) => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = pad(k + 1);
  b.setAttribute('aria-label', `${pad(k + 1)}, ${p.name}`);
  b.addEventListener('click', () => look(k));
  index.append(b);
  return b;
});
const thumbs = ALL.map((p, k) => {
  const b = document.createElement('button');
  b.type = 'button'; b.setAttribute('aria-label', p.name);
  const im = document.createElement('img'); im.alt = ''; im.src = src(p.key, true); im.loading = 'lazy';
  b.append(im);
  b.addEventListener('click', () => swap(k));
  strip.append(b);
  return b;
});

let world: World, post: Post, lenis: Lenis | null = null;
let vh = canvas.clientHeight, vw = innerWidth;
const state = { zone: '', shown: -1, pending: -1, hover: -1, title: false, out: false, mark: -2, born: 0, lockY: -1, open: -1, dim: 0, busy: false };

async function boot() {
  const images: Record<string, HTMLImageElement> = {};
  const one = (key: string) => new Promise<void>((ok) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { images[key] = im; ok(); };
    im.onerror = () => ok();
    im.src = src(key);
  });
  const fonts = Promise.all([document.fonts.load('700 100px "Josefin Sans"'), document.fonts.load('600 30px "Josefin Sans"'), document.fonts.load('italic 46px "Sorts Mill Goudy"'), document.fonts.load('20px "Sorts Mill Goudy"')]);
  fonts.then(() => body.classList.add('fonts'));
  await Promise.all([...ALL.map((p) => one(p.key)), fonts]);

  world = new World({ images, lite, maxAniso: renderer.capabilities.getMaxAnisotropy() });
  post = new Post(renderer, lite);
  size();
  // draw every part once so nothing compiles or uploads on the way
  world.arrive = 9;
  for (const s of [S_TOTAL, S_TOTAL * 0.5, 0]) { world.update(0.05, 0, s); world.render(renderer, post); post.render(0, world.info.rays, 1, 1); }
  world.arrive = 0;

  lenis = touch || still ? null : new Lenis({ lerp: 0.075, wheelMultiplier: 0.7, anchors: false });
  if (touch) $('.hint .ln:last-child > span').textContent = 'Tap a case to look closer.';
  const y0 = Number(query.get('y'));
  if (y0) { scrollTo(0, y0 * vh); ys = y0; world.arrive = 9; }
  addEventListener('resize', size);
  listen();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  void body.offsetWidth;
  body.classList.remove('loading');
  last = performance.now(); state.born = last;
  requestAnimationFrame(loop);
  (window as unknown as Record<string, unknown>).__vault = { world, post, renderer, go, look, back, open, close, swap, state };
}

function size() {
  // the picture is as tall as the screen with the phone's address bar hidden: draw it for its own height
  const w = innerWidth, h = canvas.clientHeight;
  if (!track.style.height || w !== vw || Math.abs(h - vh) > 120) { vh = h; vw = w; track.style.height = `${(S_TOTAL + 1) * vh}px`; }
  let pr = Math.min(devicePixelRatio || 1, lite ? 1.5 : 1.75);
  const budget = (lite ? 1.2e6 : 3.2e6) * quality;
  pr *= Math.sqrt(quality);
  if (w * h * pr * pr > budget) pr = Math.sqrt(budget / (w * h));
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  post?.resize(canvas.width, canvas.height);
  world?.resize(w, h);
}

// ---------------------------------------------------------------- moving about
const jump = (top: number) => { if (lenis) lenis.scrollTo(top, { immediate: true, force: true }); else scrollTo(0, top); ys = top / vh; };
/** Walk along the way. */
function go(screens: number, seconds?: number) {
  if (state.open >= 0) close(true);
  back();
  const top = Math.round(clamp(screens, 0, S_TOTAL) * vh);
  const secs = seconds ?? clamp((Math.abs(scrollY - top) / vh) * 0.6 + 1.6, 2.4, 5);
  if (lenis) lenis.scrollTo(top, { duration: secs, force: true, easing: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2) });
  else scrollTo({ top, behavior: still ? 'auto' : 'smooth' });
}
/** Step up to a case. The scroll waits underneath, at the place on the walk where that case is just ahead. */
function look(k: number) {
  if (world.mode === 'focus' && world.focusK === k) return;
  world.focus(k, still ? 0.02 : 2.7);
  const top = Math.round(walkAt(k) * vh);
  jump(top);
  state.lockY = top;
  lenis?.stop();
}
/** Step back onto the walk. */
function back() {
  if (world.mode !== 'focus' || state.open >= 0) return;
  world.walk(still ? 0.02 : 2.3);
  state.lockY = -1;
  lenis?.start();
}
const step = (dir: number) => { const j = clamp(world.focusK + dir, 0, NN - 1); if (j !== world.focusK) look(j); };

function fillCard(k: number) {
  const p = ALL[k];
  $('.card-no .ln span').textContent = `N° ${pad(k + 1)} of ${NN}`;
  $('.card-title .ln span').textContent = p.name;
  $('.card-what .ln span').textContent = p.what;
  $<HTMLButtonElement>('.prev').disabled = k <= 0;
  $<HTMLButtonElement>('.next').disabled = k >= NN - 1;
}
let cardTimer = 0;
function showCard(k: number) {
  if (k === state.pending) return;
  state.pending = k;
  clearTimeout(cardTimer);
  const set = () => {
    state.shown = k;
    if (k < 0) { card.setAttribute('inert', ''); card.setAttribute('aria-hidden', 'true'); return; }
    fillCard(k); void card.offsetWidth;
    card.classList.add('on'); card.removeAttribute('inert'); card.setAttribute('aria-hidden', 'false');
  };
  if (card.classList.contains('on')) { card.classList.remove('on'); cardTimer = window.setTimeout(set, 420); } else set();
}

// ---------------------------------------------------------------- taking an object out of its case
function fillSheet(k: number) {
  const p = ALL[k];
  $('.sheet-no .ln span').textContent = `N° ${pad(k + 1)} of ${NN}`;
  $('.sheet-title .ln span').textContent = p.name;
  $('.sheet-what .ln span').textContent = p.what;
  $('.sheet-note').textContent = p.note;
  $('.sheet-case').textContent = pad(k + 1);
  sImg.src = src(p.key, false); sRefl.src = sImg.src; sImg.alt = p.name;
  thumbs.forEach((b, j) => b.setAttribute('aria-current', String(j === k)));
}
const ready = (im: HTMLImageElement) => (im.complete && im.naturalWidth ? Promise.resolve() : new Promise<void>((r) => { im.onload = () => r(); im.onerror = () => r(); }));
function placeRefl() {
  const a = sImg.getBoundingClientRect(), st = sImg.parentElement!.getBoundingClientRect();
  Object.assign(sRefl.style, { left: `${a.left - st.left}px`, top: `${a.bottom - st.top + 2}px`, width: `${a.width}px`, height: `${a.height}px` });
}
/** The case's object rises out of it into the page; the room dims behind. */
async function open(k = world.focusK) {
  if (state.open >= 0 || state.busy || k < 0 || !world.cases[k].thing) return;
  state.busy = true; state.open = k;
  fillSheet(k);
  await ready(sImg);
  const r = world.screen(k, vw, vh);
  sImg.style.transition = 'none'; sImg.style.transform = 'none';
  sheet.classList.add('flying');
  const f = sImg.getBoundingClientRect();
  placeRefl();
  sImg.style.transform = `translate3d(${r.x - f.left}px, ${r.y - f.top}px, 0) scale(${r.w / f.width}, ${r.h / f.height})`;
  world.cases[k].thing!.visible = false;
  void sImg.offsetWidth;
  sImg.style.transition = `transform ${still ? 0.01 : 1.5}s var(--out)`;
  sImg.style.transform = 'none';
  sheet.classList.add('on'); sheet.removeAttribute('inert'); sheet.setAttribute('aria-hidden', 'false');
  body.dataset.zone = state.zone = 'open';
  setTimeout(() => { state.busy = false; }, 900);
}
/** It goes back into its case. */
function close(now = false) {
  const k = state.open;
  if (k < 0 || state.busy) return;
  state.busy = true;
  sheet.classList.remove('on'); sheet.setAttribute('inert', ''); sheet.setAttribute('aria-hidden', 'true');
  const done = () => {
    sheet.classList.remove('flying');
    world.cases.forEach((c) => { if (c.thing) c.thing.visible = true; });
    state.open = -1; state.busy = false;
  };
  if (now || still) { done(); return; }
  const r = world.screen(k, vw, vh);
  const f = sImg.getBoundingClientRect();
  sImg.style.transition = 'transform 1.1s var(--inout)';
  sImg.style.transform = `translate3d(${r.x - f.left}px, ${r.y - f.top}px, 0) scale(${r.w / f.width}, ${r.h / f.height})`;
  setTimeout(done, 1100);
}
/** Another object, without putting this one back first; the eye moves on to its case behind. */
function swap(j: number) {
  const k = state.open;
  if (k < 0 || j === k || state.busy) return;
  state.busy = true;
  sheet.classList.add('swap');
  setTimeout(async () => {
    world.cases[k].thing!.visible = true;
    world.focus(j, 0.9);
    const top = Math.round(walkAt(j) * vh); jump(top); state.lockY = top;
    state.open = j;
    fillSheet(j);
    await ready(sImg);
    world.cases[j].thing!.visible = false;
    sImg.style.transition = 'none'; sImg.style.transform = 'none';
    placeRefl();
    sheet.classList.remove('swap');
    state.busy = false;
  }, 360);
}

function listen() {
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    world.pointer.set((e.clientX / vw) * 2 - 1, -((e.clientY / vh) * 2 - 1));
    world.moved = true;
    cursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
  }, { passive: true });
  let down: { x: number; y: number; t: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    const d = down; down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || performance.now() - d.t > 700 || world.info.end > 0.3 || state.open >= 0) return;
    world.pointer.set((e.clientX / vw) * 2 - 1, -((e.clientY / vh) * 2 - 1));
    const k = world.pick();
    if (world.mode === 'focus') {
      if (!world.info.settled) return;
      if (k === world.focusK) open(k); else if (k >= 0) look(k); else back();
      return;
    }
    if (k >= 0) look(k);
  });
  // scrolling while standing at a case steps back onto the walk
  const leave = () => { if (world.mode === 'focus' && world.info.settled && state.open < 0) back(); };
  addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > 4) leave(); }, { passive: true });
  addEventListener('touchmove', (e) => { if (state.open < 0 && !(e.target as Element).closest?.('.sheet')) leave(); }, { passive: true });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (state.open >= 0) close(); else back(); }
    if (state.open >= 0) {
      if (e.key === 'ArrowRight') swap(Math.min(NN - 1, state.open + 1));
      if (e.key === 'ArrowLeft') swap(Math.max(0, state.open - 1));
      return;
    }
    if (world.mode !== 'focus') return;
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    if (e.key === 'Enter') open();
  });
  $('.prev').addEventListener('click', () => step(-1));
  $('.next').addEventListener('click', () => step(1));
  $('.open-b').addEventListener('click', () => open());
  $('.back-b').addEventListener('click', back);
  $('.sheet-close').addEventListener('click', () => close());
  // a click on the empty dark round the object puts it back
  sheet.addEventListener('click', (e) => { if (e.target === sheet || (e.target as Element).classList.contains('sheet-stage')) close(); });
  document.querySelectorAll<HTMLAnchorElement>('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    if (a.dataset.go === 'first') { if (state.open >= 0) close(true); look(0); }
    else go(a.dataset.go === 'top' ? 0 : S_TOTAL);
  }));
  addEventListener('resize', () => { if (state.open >= 0) placeRefl(); });
}

// ---------------------------------------------------------------- every frame
let last = 0, time = 0, ys = 0;
// Every half second one frame is timed to the end of its GPU work. A machine that cannot keep up
// gets fewer pixels, in steps; it never gets them back, so the picture does not pump.
let quality = 1, ticks = 0, heavy = 0;
const probePx = new Uint8Array(4);
function loop(now: number) {
  const probe = ++ticks % 30 === 0, t0 = probe ? performance.now() : 0;
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now; time += dt;
  lenis?.raf(now);
  if (state.lockY >= 0 && !lenis && Math.abs(scrollY - state.lockY) > 1) scrollTo(0, state.lockY);
  const y = clamp(scrollY / vh, 0, S_TOTAL);
  ys = damp(ys, y, lenis ? 14 : 9, dt);
  if (Math.abs(ys - y) < 2e-4) ys = y;

  state.dim = damp(state.dim, state.open >= 0 ? 1 : 0, 3.5, dt);
  world.dim = state.dim;
  world.update(dt, time, ys);
  const I = world.info;
  const focusing = world.mode === 'focus';

  // what the hand is on
  if (!touch) {
    const k = world.moved && I.settled && I.end < 0.2 && state.open < 0 ? world.pick() : -1;
    const hov = focusing ? -1 : k;
    if (hov !== state.hover) {
      state.hover = hov; world.hover = hov;
      tag.classList.toggle('on', hov >= 0);
      if (hov >= 0) { body.classList.add('knows'); $('b', tag).textContent = `N° ${pad(hov + 1)}`; $('span', tag).textContent = ALL[hov].name; }
    }
    if (hov >= 0) { const r = world.screen(hov, vw, vh); tag.style.transform = `translate3d(${r.lidX.toFixed(1)}px, ${(r.lidY - 52).toFixed(1)}px, 0) translate3d(-50%, 0, 0)`; }
    const label = k < 0 ? '' : focusing && k === world.focusK ? 'Open' : 'Look closer';
    cursor.classList.toggle('on', !!label);
    if (label && cursorText.textContent !== label) cursorText.textContent = label;
    canvas.style.cursor = label ? 'pointer' : '';
  }

  world.render(renderer, post);
  const fade = clamp((now - state.born) / 700);
  post.render(time, I.rays, fade * fade * (1 - 0.96 * state.dim), 1.3);
  if (probe) {
    const gl = renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probePx);
    heavy = performance.now() - t0 > 21 ? heavy + 1 : 0;
    if (heavy >= 4 && quality > 0.5) { quality = Math.max(0.5, quality * 0.8); heavy = 0; size(); }
  }

  // the page around the picture
  const zone = state.open >= 0 ? 'open' : focusing ? 'focus' : I.end > 0.5 ? 'end' : 'walk';
  if (zone !== state.zone) { state.zone = zone; body.dataset.zone = zone; }
  const t = !focusing && I.end < 0.35 && state.open < 0;
  if (t !== state.title) { state.title = t; title.classList.toggle('on', t); }
  showCard(focusing && I.settled && state.open < 0 ? world.focusK : -1);
  const o = !focusing && I.end > 0.75;
  if (o !== state.out) { state.out = o; out.classList.toggle('on', o); if (o) out.removeAttribute('inert'); else out.setAttribute('inert', ''); }
  const m = focusing ? world.focusK : -1;
  if (m !== state.mark) { state.mark = m; marks.forEach((b, j) => b.setAttribute('aria-current', String(j === m))); }
  requestAnimationFrame(loop);
}

boot().catch((err) => { console.error(err); body.classList.remove('loading'); });
