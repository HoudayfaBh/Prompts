import * as THREE from 'three';
import Lenis from 'lenis';
import { World, plan } from './world';
import { Post } from './post';
import { PHOTOS, N, S_TOTAL, S_TRAVEL, S_BURN, S_STEP, stationAt } from './data';

const $ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as E;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const pad = (n: number) => String(n).padStart(2, '0');

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (key: string, size: '' | '-s' | '-l' | '-t' = '') => `${base}negative/${key}${size}.webp`;

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]negative|public[\\/]negative)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/negative/');
  if (!mine) return new Promise<void>(() => {});
});

const body = document.body;
const canvas = $<HTMLCanvasElement>('#gl');
const track = $('.track');
const foot = $('.foot');
const plate = $('.plate'), plateNo = $('.plate-no b'), plateTitle = $('.plate-title .ln span'), plateBy = $('.plate-by .ln span');
const reel = $('.reel'), reelFilm = $('.reel-film'), reelMark = $('.reel-mark'), hint = $('.hint');
const card = $('.card'), close = $('.close'), turn = $<HTMLButtonElement>('.turn');
const cursor = $('.cursor'), loadNo = $('.load b');

THREE.ColorManagement.enabled = false;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.autoClear = false;

// ---------------------------------------------------------------- the reel: every print as a frame of one strip
const frames = PHOTOS.map((p, k) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('aria-label', `${pad(k + 1)}, ${p.title}, ${p.by}`);
  const img = new Image();
  img.alt = ''; img.decoding = 'async'; img.src = src(p.key, '-t');
  b.append(img);
  reelFilm.append(b);
  return b;
});
const hintRest = hint.innerHTML;
let hintKey = -1;
const nameIn = (k: number) => {
  if (k === hintKey) return;
  hintKey = k;
  hint.innerHTML = k < 0 ? hintRest : `<span><b>${pad(k + 1)}</b> ${PHOTOS[k].title}</span><span>${PHOTOS[k].by}, ${PHOTOS[k].year}</span>`;
};

// ---------------------------------------------------------------- load
let world: World, post: Post, lenis: Lenis | null = null;
let vh = canvas.clientHeight, vw = innerWidth;
const state = { open: -1, hover: -1, current: -1, part: '', ground: '', down: null as null | { x: number; y: number; t: number }, moved: false, flying: 0, knows: false };

async function boot() {
  let done = 0;
  const images: Record<string, HTMLImageElement> = {};
  const one = (key: string) => new Promise<void>((ok, fail) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { images[key] = im; done++; loadNo.textContent = pad(done * 3); ok(); };
    im.onerror = () => fail(new Error(`missing ${key}`));
    im.src = src(key, lite ? '-s' : '');
  });
  await Promise.all([
    ...PHOTOS.map((p) => one(p.key)),
    document.fonts.load('900 64px "Neg Display"'),
    document.fonts.load('italic 500 64px "Newsreader Variable"'),
    document.fonts.load('700 16px "Courier Prime"'),
  ]);
  world = new World({ renderer, images, lite, still, src });
  post = new Post(renderer, lite);
  size();
  // draw both halves once so nothing compiles or uploads on the way
  for (const y of [S_TRAVEL + S_BURN + 2.2 * S_STEP, 0]) {
    world.arrive = 1;
    world.frame(0.016, 0, plan(y), canvas.height);
    post.render(world, 0, 0, 1);
  }
  lenis = touch || still ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, anchors: false });
  const y0 = Number(query.get('y'));
  if (y0) { scrollTo(0, y0 * vh); ys = y0; }
  addEventListener('resize', size);
  listen();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  void body.offsetWidth;
  body.classList.remove('loading');
  world.settle();
  if (y0) world.arrive = 1;
  last = performance.now();
  requestAnimationFrame(loop);
  const o = query.get('open');
  if (o) setTimeout(() => open(Number(o)), 600);
  (window as unknown as Record<string, unknown>).__neg = { world, post, renderer, plan, open, shut, go, state };
}

function size() {
  // the picture is as tall as the screen with the phone's address bar hidden: draw it for its own height
  const w = innerWidth, h = canvas.clientHeight;
  // phones change height when the bar hides: follow the width, not every pixel of height
  if (!world || w !== vw || Math.abs(h - vh) > 120 || !track.style.height) { vh = h; vw = w; track.style.height = `${(S_TOTAL + 1) * vh}px`; }
  let pr = Math.min(devicePixelRatio || 1, lite ? 1.5 : 1.75);
  const budget = (lite ? 1.5e6 : 3.3e6) * quality;
  pr *= Math.sqrt(quality);
  if (w * h * pr * pr > budget) pr = Math.sqrt(budget / (w * h));
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  post?.resize(canvas.width, canvas.height);
  world?.resize(w, h, canvas.height);
}

// ---------------------------------------------------------------- moving about
function go(screens: number, seconds = 1.6) {
  const top = Math.round(clamp(screens, 0, S_TOTAL) * vh);
  state.flying = performance.now() + seconds * 1000;
  if (lenis) lenis.scrollTo(top, { duration: seconds, force: true, easing: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) });
  else scrollTo({ top, behavior: still ? 'auto' : 'smooth' });
}

function fill(k: number) {
  const p = PHOTOS[k];
  $('.card-no .ln span').textContent = `Print ${pad(k + 1)} of ${N}`;
  $('.card-title .ln span').textContent = p.title;
  $('.card-by .ln span').textContent = `${p.by}. ${p.where}, ${p.year}`;
  $('.card-note').textContent = p.note;
  $('.card-tech').textContent = p.tech;
  turn.setAttribute('aria-pressed', 'false');
  $('span', turn).textContent = 'Turn it over';
}

let cardTimer = 0;
function open(k: number) {
  if (!world || k < 0 || k >= N || state.open === k) return;
  const was = state.open;
  state.open = k;
  world.open(k);
  body.classList.add('is-open');
  card.removeAttribute('inert'); card.setAttribute('aria-hidden', 'false'); close.removeAttribute('inert');
  cursor.classList.remove('on');
  clearTimeout(cardTimer);
  if (was >= 0) {
    // one print for another: the words leave first
    card.classList.remove('on');
    cardTimer = window.setTimeout(() => { fill(k); void card.offsetWidth; card.classList.add('on'); }, 330);
  } else {
    fill(k); void card.offsetWidth; card.classList.add('on');
  }
  lenis?.stop();
  const at = stationAt(k);
  if (Math.abs(scrollY / vh - at) > 0.02) go(at, was >= 0 ? 1.9 : 1.6);
  mark(k);
}
function shut() {
  if (state.open < 0) return;
  state.open = -1;
  world.shut();
  body.classList.remove('is-open');
  card.classList.remove('on');
  card.setAttribute('inert', ''); card.setAttribute('aria-hidden', 'true'); close.setAttribute('inert', '');
  lenis?.start();
}
function step(dir: number) { open((state.open + dir + N) % N); }

function mark(k: number) {
  frames.forEach((f, i) => f.setAttribute('aria-current', i === k ? 'true' : 'false'));
  if (k < 0) { reel.classList.remove('marked'); return; }
  const f = frames[k];
  reelMark.style.setProperty('--x', `${f.offsetLeft + f.offsetWidth / 2 - reelMark.clientWidth / 2}px`);
  reel.classList.add('marked');
}

let plateTimer = 0;
function showPlate(k: number) {
  if (k === state.current) return;
  const had = state.current >= 0;
  state.current = k;
  clearTimeout(plateTimer);
  if (state.open < 0) mark(k);
  if (k < 0) { plate.classList.remove('on'); return; }
  const set = () => {
    const p = PHOTOS[k];
    plateNo.textContent = pad(k + 1);
    plateTitle.textContent = p.title;
    plateBy.textContent = `${p.by}. ${p.where}, ${p.year}`;
    plate.classList.remove('swap');
    void plate.offsetWidth;
    plate.classList.add('on');
  };
  if (had && plate.classList.contains('on')) { plate.classList.add('swap'); plateTimer = window.setTimeout(set, 300); } else set();
}

function listen() {
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    world.move((e.clientX / vw) * 2 - 1, -((e.clientY / vh) * 2 - 1));
    cursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    state.moved = true;
  }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => { state.down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    const d = state.down; state.down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || performance.now() - d.t > 700) return;
    world.pointer.set((e.clientX / vw) * 2 - 1, -((e.clientY / vh) * 2 - 1));
    const k = world.pick();
    if (state.open >= 0) { if (k !== state.open) shut(); } else if (k >= 0) open(k);
  });
  addEventListener('wheel', (e) => { if (state.open >= 0 && Math.abs(e.deltaY) > 6 && performance.now() > state.flying) shut(); }, { passive: true });
  let ty = 0;
  addEventListener('touchstart', (e) => { ty = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchmove', (e) => { if (state.open >= 0 && Math.abs(e.touches[0].clientY - ty) > 70 && !(e.target as Element).closest('.card')) shut(); }, { passive: true });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') shut();
    if (state.open >= 0 && (e.key === 'ArrowRight' || e.key === 'ArrowDown')) { e.preventDefault(); step(1); }
    if (state.open >= 0 && (e.key === 'ArrowLeft' || e.key === 'ArrowUp')) { e.preventDefault(); step(-1); }
    if (state.open >= 0 && (e.key === 'n' || e.key === 'N' || e.key === ' ')) { e.preventDefault(); turn.click(); }
  });
  close.addEventListener('click', shut);
  $('.prev').addEventListener('click', () => step(-1));
  $('.next').addEventListener('click', () => step(1));
  turn.addEventListener('click', () => {
    const neg = world.turn();
    turn.setAttribute('aria-pressed', String(neg));
    $('span', turn).textContent = neg ? 'Back to the print' : 'Turn it over';
  });
  frames.forEach((f, k) => {
    f.addEventListener('click', () => { if (state.open >= 0) open(k); else go(stationAt(k), clamp(Math.abs(scrollY / vh - stationAt(k)) * 0.5 + 1.7, 2.4, 4.6)); });
    f.addEventListener('pointerenter', () => nameIn(k));
    f.addEventListener('pointerleave', () => nameIn(-1));
    f.addEventListener('focus', () => nameIn(k));
    f.addEventListener('blur', () => nameIn(-1));
  });
  document.querySelectorAll<HTMLAnchorElement>('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    shut();
    const to = a.dataset.go === 'top' ? 0 : a.dataset.go === 'prints' ? S_TRAVEL + S_BURN + 1.05 * S_STEP : S_TOTAL;
    go(to, clamp(Math.abs(scrollY / vh - to) * 0.45 + 1.4, 2.4, 5.6));
  }));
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
  const y = clamp(scrollY / vh, 0, S_TOTAL);
  ys = damp(ys, y, lenis ? 14 : 9, dt);
  if (Math.abs(ys - y) < 2e-4) ys = y;
  const pl = plan(ys);
  world.frame(dt, time, pl, canvas.height);

  // what the hand is on
  if (!touch) {
    const k = state.moved && pl.dark && pl.reveal > 0.9 ? world.pick() : -1;
    world.loupeOn = state.open >= 0 && k === state.open;
    const h = state.open >= 0 ? -1 : k;
    if (h !== state.hover) {
      state.hover = h; world.hovered = h;
      cursor.classList.toggle('on', h >= 0);
      canvas.style.cursor = h >= 0 ? 'pointer' : '';
    }
    if (state.open >= 0) canvas.style.cursor = k === state.open ? 'zoom-in' : 'default';
  }
  post.render(world, time, pl.white, pl.reveal);
  if (probe) {
    const gl = renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probePx);
    heavy = performance.now() - t0 > 21 ? heavy + 1 : 0;
    if (heavy >= 4 && quality > 0.5) { quality = Math.max(0.5, quality * 0.8); heavy = 0; size(); }
  }

  // the page around the picture
  const part = !pl.dark ? (pl.white > 0.55 ? 'burn' : 'film') : pl.reveal < 0.6 ? 'burn' : pl.u > N - 1 + 0.8 ? 'end' : 'prints';
  if (part !== state.part) { state.part = part; body.dataset.part = part; }
  const ground = (!pl.dark && pl.white > 0.6) || (pl.dark && pl.reveal < 0.2) ? 'light' : 'dark';
  if (ground !== state.ground) { state.ground = ground; body.dataset.ground = ground; }
  if (ys < 1.2) {
    foot.style.transform = `translate3d(0, ${(-ys * vh * 0.85).toFixed(1)}px, 0)`;
    foot.style.opacity = String(clamp(1 - ys * 2.6));
    foot.style.visibility = 'visible';
  } else if (foot.style.visibility !== 'hidden') foot.style.visibility = 'hidden';
  if (!state.knows && (state.open >= 0 || pl.u > 2.5)) { state.knows = true; body.classList.add('knows'); }
  if (state.open < 0) showPlate(pl.dark && pl.u > -0.45 && pl.u < N - 1 + 0.8 ? clamp(Math.round(pl.u), 0, N - 1) : -1);
  requestAnimationFrame(loop);
}

boot().catch((err) => { console.error(err); body.classList.remove('loading'); });
