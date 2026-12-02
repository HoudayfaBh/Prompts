import '@fontsource-variable/syne/wght.css';
import '@fontsource/sulphur-point/400.css';
import '@fontsource/sulphur-point/700.css';
import '@fontsource-variable/instrument-sans/wdth.css';
import '@fontsource-variable/azeret-mono/wght.css';
import './style.css';
import Lenis from 'lenis';
import * as THREE from 'three';
import { Stage, type TypeItem, type ImageItem, type GlassItem } from './gl';
import { buildAtlas } from './sdf';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const root = document.documentElement;
const url = (key: string) => `${base}aer/${key}.webp`;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]aer|public[\\/]aer)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/aer/');
  if (!mine) { console.info('[aer] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

const stage = new Stage($<HTMLCanvasElement>('#gl'), lite);
const M = stage.medusa;
const S = M.shared;

// Colours the creature carries: its own, one set per project, and a lit set for the night.
type Ink = { a: string; b: string; c: string; deep: string; silkA: string; silkB: string };
const INK_HOME: Ink = { a: '#ffb59a', b: '#b9a8ff', c: '#ff7fb0', deep: '#2c2f7a', silkA: '#f6c6d2', silkB: '#c9c1ff' };
const INK_NIGHT: Ink = { a: '#7fd8ff', b: '#b9a8ff', c: '#ff8fd0', deep: '#cfd2ff', silkA: '#a9c8ff', silkB: '#e0b8ff' };
const INKS: Ink[] = [
  { a: '#ff9a7a', b: '#ffcdb9', c: '#ff6f61', deep: '#7a2f3a', silkA: '#ffc2a8', silkB: '#ffd9cc' },
  { a: '#8f7bff', b: '#c9bbff', c: '#5a3df0', deep: '#2b1f7a', silkA: '#c8b8ff', silkB: '#a99cff' },
  { a: '#5fd8c9', b: '#c2f2ec', c: '#e8cf8a', deep: '#1f5a63', silkA: '#a9ece4', silkB: '#e9e0b8' },
  { a: '#e0378f', b: '#d9f05a', c: '#c7a8ff', deep: '#5a1f4a', silkA: '#f3a6cf', silkB: '#e1f59a' },
];
const col = (s: string) => new THREE.Color(s);
const inkNow = { a: col(INK_HOME.a), b: col(INK_HOME.b), c: col(INK_HOME.c), deep: col(INK_HOME.deep), silkA: col(INK_HOME.silkA), silkB: col(INK_HOME.silkB) };
const inkTarget = { a: col(INK_HOME.a), b: col(INK_HOME.b), c: col(INK_HOME.c), deep: col(INK_HOME.deep), silkA: col(INK_HOME.silkA), silkB: col(INK_HOME.silkB) };
const setInk = (k: Ink) => { inkTarget.a.set(k.a); inkTarget.b.set(k.b); inkTarget.c.set(k.c); inkTarget.deep.set(k.deep); inkTarget.silkA.set(k.silkA); inkTarget.silkB.set(k.silkB); };

// The descent: altitude at the top of each section.
const SKY_HIGH = col('#ebeff3'), SKY_LOW = col('#f2eee8'), NIGHT = col('#020624');
const ALTS = [9000, 7500, 6000, 4500, 3000, 2000, 900, 0];

// ---------------------------------------------------------------- scroll
const lenis = touch || still ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, anchors: false });
const scrollTo = (y: number) => { if (lenis) lenis.scrollTo(y, { duration: 2, force: true }); else window.scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' }); };
$$<HTMLAnchorElement>('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  if (a.closest('.project')) { e.preventDefault(); return; } // case studies are not built yet
  const id = a.getAttribute('href')!.slice(1);
  const el = id ? document.getElementById(id) : null;
  if (!el) return;
  e.preventDefault();
  scrollTo(id === 'top' ? 0 : id === 'contact' ? maxScroll : el.getBoundingClientRect().top + scrollY);
}));

// ---------------------------------------------------------------- elements
type Box = { x: number; y: number; w: number; h: number };
const doc = (el: Element): Box => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height }; };
const view = (el: Element): Box => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
let W = innerWidth, H = innerHeight, narrow = W < 760;
const secs = {
  hero: $('.hero'), manifesto: $('.manifesto'), work: $('.work'), practice: $('.practice'),
  lab: $('.lab'), studio: $('.studio'), index: $('.index'), contact: $('.contact'),
};
type SecKey = keyof typeof secs;
let box = {} as Record<SecKey, Box>;
const glyphEls = $$('[data-glyph]');
const workEls = $$('.projects .media');
const projectEls = $$('.project');
const labEls = $$('.media--lab');
const chipEls = $$('.chip');
const rowEls = $$('.row[data-img]');
const pillEl = $('.glassbtn');
const slabEl = $('.slab');
const labPin = $('.lab-pin');
const labTrack = $('.lab-track');
const marquee = $('.marquee-track');

let glyphBox: Box[] = [];
let workBox: Box[] = [];
let chipBox: Box[] = [];
let labOff: Box[] = [];
let labRun = 1;
let pillBox: Box = { x: 0, y: 0, w: 0, h: 0 };
let slabBox: Box = { x: 0, y: 0, w: 0, h: 0 };
let maxScroll = 1;
type Key = { s: number; x: number; y: number; R: number };
let keys: Key[] = [];
let Rh = 140;
let altKeys: number[] = [];

// GL items
let types: TypeItem[] = [];
let workImgs: ImageItem[] = [];
let labImgs: ImageItem[] = [];
let chipImgs: ImageItem[] = [];
let rowImgs: ImageItem[] = [];
let chipGlass: GlassItem[] = [];
let pillGlass: GlassItem | null = null;
let slabGlass: GlassItem | null = null;
let lensGlass: GlassItem | null = null;

function layout() {
  W = innerWidth; H = innerHeight; narrow = W < 760;
  stage.resize(W, H);
  // the lab runs sideways: its section is as tall as the strip is long
  labTrack.style.transform = 'none';
  const run = Math.max(0, labTrack.scrollWidth - W + (narrow ? 16 : 140));
  labRun = run;
  secs.lab.style.height = `${H + run * 1.15 + H * 0.35}px`;

  types.forEach((t, i) => { glyphEls[i].style.aspectRatio = String(t.aspect); });
  const nums = types.map((t, i) => ({ t, el: glyphEls[i] })).filter((g) => g.el.classList.contains('glyph--num'));
  if (nums.length) {
    const li = nums[0].el.parentElement!;
    const cs = getComputedStyle(li);
    const inner = li.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const widest = Math.max(...nums.map((g) => g.t.aspect));
    const h = Math.min(narrow ? 76 : 116, inner / widest);
    nums.forEach((g) => { g.el.style.height = `${h}px`; });
  }

  box = Object.fromEntries(Object.entries(secs).map(([k, el]) => [k, doc(el)])) as typeof box;
  glyphBox = glyphEls.map(doc);
  workBox = workEls.map(doc);
  chipBox = chipEls.map(doc);
  const pr = labPin.getBoundingClientRect();
  labOff = labEls.map((el) => { const r = el.getBoundingClientRect(); return { x: r.left - pr.left, y: r.top - pr.top, w: r.width, h: r.height }; });
  pillBox = view(pillEl);
  slabBox = doc(slabEl);
  maxScroll = Math.max(1, document.documentElement.scrollHeight - H);
  Rh = clamp(Math.min(W * 0.1, H * 0.19), 70, 165);
  altKeys = [0, box.manifesto.y - H * 0.3, box.work.y - H * 0.2, box.practice.y, box.lab.y, box.studio.y, box.index.y - H * 0.2, maxScroll];

  // the creature's path, in world px from the centre of the screen
  const word = glyphBox[0];
  const k: Key[] = [];
  const wordTop = H / 2 - word.y;
  k.push({ s: 0, x: 0, y: narrow ? wordTop + Rh * 0.5 : Math.min(H * 0.16, wordTop + Rh * 0.25), R: Rh });
  k.push({ s: box.manifesto.y - H * 0.25, x: narrow ? W * 0.22 : W * 0.3, y: -H * 0.08, R: Rh * 0.72 });
  const Rw = Rh * (narrow ? 0.62 : 0.68);
  k.push({ s: box.work.y - H * 0.15, x: narrow ? W * 0.18 : W * 0.3, y: -H * 0.04, R: Rw });
  workBox.forEach((m, i) => {
    const side = m.x + m.w / 2 < W / 2 ? 1 : -1;
    const s = m.y + m.h / 2 - H / 2;
    if (narrow) k.push({ s, x: (i % 2 ? -1 : 1) * W * 0.22, y: H * 0.3, R: Rw });
    else k.push({ s, x: side * W * 0.33, y: H * 0.1 + (i % 2 ? -1 : 1) * H * 0.03, R: Rw });
  });
  const Ra = Rh * (narrow ? 0.95 : 1.25);
  const pin0 = box.practice.y, pin1 = box.practice.y + box.practice.h - H;
  if (narrow) k.push({ s: box.practice.y - H * 0.15, x: 0, y: H * 0.22, R: Ra });
  else {
    const ay = Math.min(H * 0.12, H / 2 - 150 - 0.85 * Ra);
    k.push({ s: pin0 - H * 0.05, x: -W * 0.24, y: ay, R: Ra });
    k.push({ s: pin1, x: -W * 0.24, y: ay, R: Ra });
  }
  // through the night it swims against the strip
  k.push({ s: box.lab.y, x: narrow ? W * 0.15 : W * 0.24, y: H * 0.14, R: Rh * 0.9 });
  k.push({ s: box.lab.y + box.lab.h - H, x: narrow ? -W * 0.15 : -W * 0.22, y: H * 0.14, R: Rh * 0.9 });
  // under the quote, clear of the numbers
  k.push({ s: box.studio.y + H * 0.2, x: narrow ? W * 0.18 : -W * 0.27, y: narrow ? H * 0.2 : -H * 0.08, R: Rh * 0.8 });
  k.push({ s: box.studio.y + box.studio.h - H * 0.9, x: narrow ? -W * 0.15 : -W * 0.25, y: narrow ? -H * 0.28 : -H * 0.02, R: Rh * 0.78 });
  k.push({ s: box.index.y + H * 0.1, x: narrow ? W * 0.25 : -W * 0.34, y: H * 0.02, R: Rh * 0.68 });
  const slabTop = H / 2 - (slabBox.y - maxScroll);
  k.push({ s: maxScroll, x: 0, y: Math.min(H * 0.34, slabTop + Rh * 0.5), R: Rh * (narrow ? 0.85 : 0.95) });
  k.sort((a, b) => a.s - b.s);
  keys = k;
}

function creatureTarget(sy: number) {
  if (sy <= keys[0].s) return { ...keys[0] };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (sy <= b.s) {
      const t = smoother(clamp((sy - a.s) / Math.max(1, b.s - a.s)));
      return { s: sy, x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), R: lerp(a.R, b.R, t) };
    }
  }
  return { ...keys[keys.length - 1] };
}
function altitudeAt(sy: number) {
  if (sy >= maxScroll - 2) return { alt: 0, i: ALTS.length - 1 };
  for (let i = 0; i < altKeys.length - 1; i++) {
    if (sy <= altKeys[i + 1]) return { alt: lerp(ALTS[i], ALTS[i + 1], clamp((sy - altKeys[i]) / Math.max(1, altKeys[i + 1] - altKeys[i]))), i };
  }
  return { alt: 0, i: ALTS.length - 1 };
}

// ---------------------------------------------------------------- pointer
const cursor = { x: 0, y: 0, vx: 0, vy: 0, on: 0, px: -1, last: -10 };
let pointerX = -1, pointerY = -1;
if (!touch) {
  addEventListener('pointermove', (e) => { pointerX = e.clientX; pointerY = e.clientY; cursor.last = performance.now(); }, { passive: true });
  document.addEventListener('pointerleave', () => { cursor.last = -10; });
}
let hoverProject = -1, hoverPart = -1, hoverRow = -1;
const mouseUV = [0, 0, 0, 0].map(() => new THREE.Vector2(0.5, 0.5));
const hoverAmt = [0, 0, 0, 0];
if (!touch) {
  projectEls.forEach((el, i) => {
    el.addEventListener('pointerenter', () => { hoverProject = i; });
    el.addEventListener('pointerleave', () => { if (hoverProject === i) hoverProject = -1; });
  });
  $$('.part').forEach((el, i) => {
    el.addEventListener('pointerenter', () => { hoverPart = i; });
    el.addEventListener('pointerleave', () => { if (hoverPart === i) hoverPart = -1; });
  });
  rowEls.forEach((el, i) => {
    el.addEventListener('pointerenter', () => { hoverRow = i; });
    el.addEventListener('pointerleave', () => { if (hoverRow === i) hoverRow = -1; });
  });
} else {
  $$('.part').forEach((el, i) => el.addEventListener('click', () => {
    hoverPart = hoverPart === i ? -1 : i;
    $$('.part').forEach((p, j) => p.classList.toggle('open', j === hoverPart));
  }));
}

// ---------------------------------------------------------------- menu
const menuLinks = $$<HTMLAnchorElement>('.menu a');
let activeSec = -2;

// ---------------------------------------------------------------- words lifted in by the scroll
function splitWords(p: HTMLElement) {
  const out: HTMLElement[] = [];
  [...p.childNodes].forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) {
      const frag = document.createDocumentFragment();
      n.textContent!.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(part); return; }
        const s = document.createElement('span'); s.className = 'w'; s.textContent = part; frag.append(s); out.push(s);
      });
      n.replaceWith(frag);
    } else if (n instanceof HTMLElement) out.push(n);
  });
  return out;
}
const bigEl = $('.big');
const bigWords = splitWords(bigEl);
const quoteP = $('.quote p');
const quoteWords = splitWords(quoteP);
const lift = (els: HTMLElement[], q: number) => els.map((w, i) => {
  const k = smooth(i / els.length * 0.8, i / els.length * 0.8 + 0.22, q);
  if (!w.classList.contains('chip')) {
    w.style.setProperty('--o', String(0.14 + 0.86 * k));
    w.style.setProperty('--y', `${((1 - k) * 0.35).toFixed(3)}em`);
  }
  return k;
});

// ---------------------------------------------------------------- leaders
const leaderEls = $$<SVGGElement>('.leader');
const leaderPath = leaderEls.map((g) => g.querySelector('path')!);
const leaderDot = leaderEls.map((g) => g.querySelector('circle')!);
const ticks = $$('.part .tick');
const partEls = $$('.part');

// ---------------------------------------------------------------- copy email
const copyBtn = $<HTMLButtonElement>('.copy');
copyBtn.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(copyBtn.dataset.email!); } catch { /* clipboard may be blocked */ }
  copyBtn.querySelector('.copy-done')!.textContent = 'Copied';
  copyBtn.classList.add('done');
  setTimeout(() => copyBtn.classList.remove('done'), 1800);
});

// ---------------------------------------------------------------- boot
async function boot() {
  await Promise.all([
    document.fonts.load('800 200px "Syne Variable"'),
    document.fonts.load('700 200px "Sulphur Point"'),
    document.fonts.load('400 20px "Sulphur Point"'),
    document.fonts.load('500 20px "Instrument Sans Variable"'),
    document.fonts.load('450 12px "Azeret Mono Variable"'),
  ]);
  // the wordmark and the numbers stay in Syne; Sulphur Point is for the headlines
  const atlas = buildAtlas({ aer: 'AER', n0: '11', n1: '140', n2: '26', n3: '9' }, '"Syne Variable", Syne, sans-serif', lite ? 280 : 400, lite ? 22 : 30, -6);
  stage.setAtlas(atlas);
  types = glyphEls.map((g, i) => {
    const t = stage.addType(g.dataset.glyph!, i * 3.7 + 1.3);
    if (i > 0) t.mesh.material.uniforms.uInk.value.set('#eef0f4');
    return t;
  });
  const loads: Promise<unknown>[] = [];
  const img = (key: string, seed: number, opts?: { radius?: number; seg?: number }) => { const r = stage.addImage(url(key), seed, opts); loads.push(r.load); return r.item; };
  workImgs = workEls.map((el, i) => img(el.dataset.img!, i * 1.9));
  labImgs = labEls.map((el, i) => img(el.dataset.img!, 7 + i * 1.3, { seg: lite ? 16 : 32 }));
  chipImgs = chipEls.map((el, i) => img(el.dataset.img!, 20 + i, { seg: 2 }));
  rowImgs = rowEls.map((el, i) => img(el.dataset.img!, 30 + i, { seg: 2, radius: 10 }));
  rowImgs.forEach((r) => { r.mesh.renderOrder = 35; });
  // glass: on the header button, over the chips, around the index preview, and the slab at ground level
  pillGlass = stage.addGlass({ radius: 23, bevel: 17, thick: 12, shadow: 0, milk: 0.03 });
  chipGlass = chipEls.map(() => stage.addGlass({ radius: 20, bevel: 14, thick: 9, shadow: 8, milk: 0.0 }));
  lensGlass = stage.addGlass({ radius: 16, bevel: 16, thick: 12, shadow: 18, milk: 0.0 });
  slabGlass = stage.addGlass({ radius: 34, bevel: 34, thick: 34, shadow: 46, milk: 0.03 });
  layout();
  await Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 5000))]);
  stage.warm();
  root.classList.add('gl');
  start = performance.now();
  requestAnimationFrame((t) => { requestAnimationFrame(() => root.classList.add('ready')); frame(t); });
}

let start = 0;
let last = performance.now();
let vScroll = 0, prevSy = 0, prevTrack = 0, vTrack = 0;
const pt = new THREE.Vector3();
const sc = { x: 0, y: 0 };
const eph = new THREE.Object3D();
const glow = { x: 0, y: 0 };
let nightAmt = 0, barDark = 0;
const tilt = new THREE.Vector2();
const lens = { x: 0, y: 0, k: 0, on: false };
const rowReveal = rowEls.map(() => 0);

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 30, Math.max(1 / 240, (now - last) / 1000));
  last = now;
  lenis?.raf(now);
  const t = (now - start) / 1000;
  const sy = window.scrollY;
  vScroll = damp(vScroll, clamp((sy - prevSy) / dt, -6000, 6000), 6, dt); prevSy = sy;

  // pointer in world px
  if (pointerX >= 0) {
    const wx = pointerX - W / 2, wy = H / 2 - pointerY;
    if (cursor.px < 0) { cursor.x = wx; cursor.y = wy; cursor.px = 1; }
    cursor.vx = damp(cursor.vx, clamp((wx - cursor.x) / dt, -4000, 4000), 10, dt);
    cursor.vy = damp(cursor.vy, clamp((wy - cursor.y) / dt, -4000, 4000), 10, dt);
    cursor.x = damp(cursor.x, wx, 22, dt); cursor.y = damp(cursor.y, wy, 22, dt);
    tilt.x = damp(tilt.x, (pointerX / W - 0.5) * 0.3, 4, dt);
    tilt.y = damp(tilt.y, (0.5 - pointerY / H) * 0.3, 4, dt);
  }
  const moving = (now - cursor.last) < 1600 ? 1 : 0;
  cursor.on = damp(cursor.on, moving, moving ? 4 : 1.2, dt);

  // ------------------------------------------------ altitude, sky and night
  // the paper warms from sky to ground as you go down
  const { alt } = altitudeAt(sy);
  const a01 = 1 - alt / 9000;
  const pu = stage.paper.material.uniforms;
  pu.uBg.value.copy(SKY_HIGH).lerp(SKY_LOW, smooth(0, 1, a01));
  const bandTop = box.lab.y - sy, bandBot = box.studio.y + box.studio.h - sy;
  pu.uBand.value.set(H / 2 - bandTop, H / 2 - bandBot, 1, 0);
  pu.uNightCol.value.copy(NIGHT);
  pu.uTime.value = t;
  pu.uScroll.value = sy;
  const inBand = (y: number, m = 0) => smooth(bandTop - m, bandTop + m + 1, y) * (1 - smooth(bandBot - m - 1, bandBot + m, y));
  const bd = inBand(44) > 0.5;
  root.classList.toggle('bar-dark', bd);
  barDark = damp(barDark, bd ? 1 : 0, 6, dt);
  // the header fades into whatever colour is behind it
  const skyCss = bd ? NIGHT : pu.uBg.value;
  root.style.setProperty('--sky', `${Math.round(skyCss.r * 255)},${Math.round(skyCss.g * 255)},${Math.round(skyCss.b * 255)}`);

  // ------------------------------------------------ the creature's path
  const target = creatureTarget(sy);
  const intro = still ? 1 : smooth(0.0, 2.6, t);
  if (t < 0.05 && !still) { M.pos.set(target.x, -H / 2 - Rh * 3.2, 0); M.vel.set(0, 0, 0); }
  const heroK = 1 - smooth(0.1, 0.6, sy / H);
  if (!touch && cursor.on > 0.01 && heroK > 0) {
    const dx = cursor.x - target.x, dy = cursor.y - (target.y + target.R * 0.3);
    const lim = target.R * 0.75;
    const len = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, lim / len) * 0.22 * cursor.on * heroK * intro;
    target.x += dx * k; target.y += dy * k;
  }
  let inkPick: Ink = INK_HOME;
  if (hoverProject >= 0 && !narrow) {
    const m = workBox[hoverProject];
    const top = m.y - sy;
    const side = m.x + m.w / 2 < W / 2 ? 1 : -1;
    const ex = side > 0 ? m.x + m.w + target.R * 1.35 : m.x - target.R * 1.35;
    target.x = clamp(ex, target.R * 1.2, W - target.R * 1.2) - W / 2;
    target.y = clamp(H / 2 - (top + m.h * 0.36), -H / 2 + target.R * 2.6, H / 2 - target.R * 1.4);
    inkPick = INKS[hoverProject];
  }
  const workIn = sy > box.work.y - H * 0.5 && sy < box.practice.y - H * 0.4;
  if (hoverProject < 0 && workIn) {
    let best = -1, bdist = Infinity;
    workBox.forEach((m, i) => { const d = Math.abs(m.y + m.h / 2 - (sy + H / 2)); if (d < bdist) { bdist = d; best = i; } });
    if (best >= 0 && bdist < H * 0.45) inkPick = INKS[best];
  }
  nightAmt = damp(nightAmt, inBand(H / 2 - M.pos.y, 90), 3, dt);
  if (nightAmt > 0.5 && hoverProject < 0) inkPick = INK_NIGHT;
  setInk(inkPick);
  const kc = 1 - Math.exp(-2.4 * dt);
  inkNow.a.lerp(inkTarget.a, kc); inkNow.b.lerp(inkTarget.b, kc); inkNow.c.lerp(inkTarget.c, kc);
  inkNow.deep.lerp(inkTarget.deep, kc); inkNow.silkA.lerp(inkTarget.silkA, kc); inkNow.silkB.lerp(inkTarget.silkB, kc);
  S.uInkA.value.copy(inkNow.a); S.uInkB.value.copy(inkNow.b); S.uInkC.value.copy(inkNow.c); S.uDeep.value.copy(inkNow.deep);
  M.arms.material.uniforms.uSilkA.value.copy(inkNow.silkA); M.arms.material.uniforms.uSilkB.value.copy(inkNow.silkB);
  S.uNight.value = nightAmt;
  M.tentacles.material.uniforms.uAlpha.value = 1 + 0.7 * nightAmt;

  const practiceIn = sy > box.practice.y - H * 0.5 && sy < box.practice.y + box.practice.h - H * 0.4;
  const hp = practiceIn ? hoverPart : -1;
  S.uHiBell.value = damp(S.uHiBell.value, hp === 0 ? 1 : 0, 4, dt);
  S.uHiInk.value = damp(S.uHiInk.value, hp === 1 ? 1 : 0, 4, dt);
  M.hiPulse = damp(M.hiPulse, hp === 2 ? 1 : 0, 4, dt);
  S.uHiReach.value = damp(S.uHiReach.value, hp === 3 ? 1 : 0, 3, dt);
  M.inner.material.uniforms.uSwirl.value = S.uHiInk.value;

  const bx = M.pos.x - cursor.x, by = M.pos.y + M.R * 0.35 - cursor.y;
  const near = cursor.on * (1 - smooth(M.R * 0.8, M.R * 2.2, Math.hypot(bx, by)));
  M.update(dt, t, target, cursor, vScroll, near);

  // ------------------------------------------------ the bloom: one becomes many, then one again
  const bloom = smooth(box.studio.y - H * 0.75, box.studio.y + box.studio.h * 0.5, sy);
  const merge = smooth(box.index.y - H * 0.7, box.index.y + H * 0.1, sy);
  let shown = 0;
  if (bloom > 0.001 && merge < 0.999) {
    for (let i = 0; i < M.ephyraCount; i++) {
      const a1 = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1), a2 = Math.abs((Math.sin(i * 78.233) * 12543.123) % 1), a3 = Math.abs((Math.sin(i * 39.425) * 24634.6345) % 1);
      const e = 1 - Math.pow(1 - clamp(bloom * 1.5 - a1 * 0.5), 3);
      const fx = (a2 - 0.5) * W * (narrow ? 0.9 : 1.05) + Math.sin(t * 0.21 + i) * 26;
      const fy = (a3 - 0.42) * H * 0.95 + (bloom - 0.5) * H * (0.25 + a1 * 0.45) + Math.sin(t * 0.33 + i * 2.1) * 18;
      let x = lerp(M.pos.x, fx, e), y = lerp(M.pos.y, fy, e);
      x = lerp(x, M.pos.x, smoother(merge)); y = lerp(y, M.pos.y + M.R * 0.2, smoother(merge));
      const r = Rh * (0.07 + 0.16 * a2) * e * (1 - smooth(0.55, 1, merge));
      eph.scale.setScalar(Math.max(r, 0.0001));
      eph.position.set(x, y, -40 + a1 * 80);
      eph.rotation.set(0.3 + a3 * 0.3, a1 * 6, Math.sin(t * 0.3 + i) * 0.25 + (a2 - 0.5) * 0.6, 'ZXY');
      eph.updateMatrix();
      M.ephyrae.setMatrixAt(i, eph.matrix);
      shown++;
    }
    M.ephyrae.instanceMatrix.needsUpdate = true;
  }
  M.ephyrae.count = shown;

  // ------------------------------------------------ the page behind
  glow.x = damp(glow.x, M.pos.x + M.R * 0.25, 5, dt);
  glow.y = damp(glow.y, M.pos.y - M.R * 0.1, 5, dt);
  pu.uGlow.value.set(glow.x, glow.y, M.R * 1.5, intro);

  M.localPoint(0, 0.3, 0, pt);
  stage.obs[0].set(pt.x, pt.y, M.R * 1.05, 0.82);
  stage.obs[1].set(cursor.x, cursor.y, narrow ? 0 : 80, touch ? 0 : 0.88 * cursor.on);
  stage.obs[2].set(0, 0, 1, 0);

  types.forEach((ty, i) => {
    const b = glyphBox[i];
    const top = b.y - sy;
    stage.place(ty.mesh, b.x, top, b.w, b.h);
    const u = ty.mesh.material.uniforms;
    u.uPeriod.value = b.h * 0.72 / (i === 0 ? 13 : 9);
    u.uDuty.value = 0.56 + 0.06 * Math.sin(M.phase * Math.PI * 2 - 1.2) * (i === 0 ? 1 : 0.5);
    if (i === 0) {
      u.uIntro.value = still ? 1 : clamp((t - 0.35) / 1.9);
      u.uExit.value = smooth(0.02, 0.6, sy / H);
    } else {
      u.uIntro.value = clamp((H - top) / (H * 0.3));
    }
    ty.mesh.visible = top < H + 50 && top + b.h > -50;
  });

  const placeImg = (im: ImageItem, x: number, y: number, w: number, h: number, pad = 0.5) => {
    const vis = im.ready && y < H + h * pad && y + h > -h * pad && x < W + w && x + w > -w;
    im.mesh.visible = vis;
    if (vis) stage.place(im.mesh, x, y, w, h);
    return vis;
  };
  // work: silk pictures
  workImgs.forEach((im, i) => {
    const b = workBox[i];
    const top = b.y - sy;
    if (!placeImg(im, b.x, top, b.w, b.h)) return;
    const u = im.mesh.material.uniforms;
    u.uUnfurl.value = still ? 1 : smooth(H * 1.05, H * 0.38, top);
    u.uTime.value = t;
    u.uVel.value = clamp(vScroll / 2500, -1, 1);
    hoverAmt[i] = damp(hoverAmt[i], hoverProject === i ? 1 : 0, 5, dt);
    u.uHover.value = hoverAmt[i];
    if (pointerX >= 0) {
      mouseUV[i].x = damp(mouseUV[i].x, (pointerX - b.x) / b.w, 8, dt); mouseUV[i].y = damp(mouseUV[i].y, 1 - (pointerY - top) / b.h, 8, dt);
      u.uMouse.value.copy(mouseUV[i]);
    }
  });
  // lab: a strip that runs sideways while the section is pinned
  {
    const t0 = box.lab.y - sy, end = box.lab.y + box.lab.h - H - sy;
    const pinTop = t0 > 0 ? t0 : Math.min(0, end);
    const p = clamp((sy - box.lab.y - H * 0.12) / Math.max(1, box.lab.h - H * 1.3));
    const tx = -labRun * (narrow ? p : smoother(p) * 0.15 + p * 0.85);
    labTrack.style.transform = `translate3d(${tx.toFixed(1)}px,0,0)`;
    vTrack = damp(vTrack, (tx - prevTrack) / dt, 6, dt); prevTrack = tx;
    labImgs.forEach((im, i) => {
      const o = labOff[i];
      const x = o.x + tx, y = pinTop + o.y;
      if (!placeImg(im, x, y, o.w, o.h)) return;
      const u = im.mesh.material.uniforms;
      u.uUnfurl.value = still ? 1 : smooth(W * 1.02, W * 0.58, x);
      u.uTime.value = t;
      u.uVel.value = clamp(-vTrack / 2500, -1, 1);
    });
  }
  // manifesto: words and chips lifted in by the scroll; chips open from a dot
  {
    const q = clamp((H * 0.9 - (box.manifesto.y + H * 0.24 - sy)) / (H * 0.6));
    const ks = lift(bigWords, q);
    bigWords.forEach((w, i) => {
      if (!w.classList.contains('chip')) return;
      const k = smoother(ks[i]);
      const ci = chipEls.indexOf(w);
      const b = chipBox[ci];
      const top = b.y - sy + (1 - k) * b.h * 0.4;
      const w2 = b.h + (b.w - b.h) * k;
      const im = chipImgs[ci], g = chipGlass[ci];
      const vis = placeImg(im, b.x, top, w2, b.h) && k > 0.01;
      im.mesh.visible = vis;
      g.mesh.visible = vis;
      if (vis) {
        im.mesh.material.uniforms.uRadius.value = b.h / 2;
        im.mesh.material.uniforms.uZoom.value = 1.25 - 0.25 * k;
        stage.placeGlass(g, b.x, top, w2, b.h);
        g.mesh.material.uniforms.uRadius.value = b.h / 2;
        g.mesh.material.uniforms.uBevel.value = b.h * 0.42;
        g.mesh.material.uniforms.uTilt.value.copy(tilt);
      }
    });
  }
  // hero "now" chip (the first chip in the DOM)
  {
    const b = chipBox[0];
    const top = b.y - sy;
    const im = chipImgs[0], g = chipGlass[0];
    if (chipEls[0].classList.contains('chip--now')) {
      const vis = placeImg(im, b.x, top, b.w, b.h) && root.classList.contains('ready');
      im.mesh.visible = vis; g.mesh.visible = vis;
      if (vis) {
        im.mesh.material.uniforms.uRadius.value = 12;
        im.mesh.material.uniforms.uReveal.value = smooth(1.0, 2.2, t);
        stage.placeGlass(g, b.x, top, b.w, b.h);
        g.mesh.material.uniforms.uRadius.value = 12;
        g.mesh.material.uniforms.uBevel.value = 12;
        g.mesh.material.uniforms.uOpacity.value = smooth(1.0, 1.6, t);
        g.mesh.material.uniforms.uTilt.value.copy(tilt);
      }
    }
  }
  // marquee drifts with time and runs faster with the scroll
  if (sy > box.manifesto.y - H && sy < box.manifesto.y + box.manifesto.h) {
    const half = marquee.scrollWidth / 2;
    const mx = -(((t * 28 + sy * 0.35) % half) + half) % half;
    marquee.style.transform = `translate3d(${mx.toFixed(1)}px,0,0)`;
  }

  // index: the hovered row's picture follows the hand, under a lens of glass
  {
    const indexIn = sy > box.index.y - H && sy < box.index.y + box.index.h;
    const pw = narrow ? 0 : Math.min(260, W * 0.18), ph = pw * 1.25;
    if (pointerX >= 0) {
      const tx = clamp(pointerX + 36, 8, W - pw - 8), ty = clamp(pointerY - ph * 0.55, 70, H - ph - 8);
      if (!lens.on) { lens.x = tx; lens.y = ty; }
      lens.x = damp(lens.x, tx, 9, dt); lens.y = damp(lens.y, ty, 9, dt);
    }
    const on = indexIn && hoverRow >= 0 && !narrow;
    lens.on = on || lens.k > 0.02;
    lens.k = damp(lens.k, on ? 1 : 0, 7, dt);
    rowImgs.forEach((im, i) => {
      rowReveal[i] = damp(rowReveal[i], on && hoverRow === i ? 1 : 0, 9, dt);
      const vis = im.ready && rowReveal[i] > 0.004 && indexIn;
      im.mesh.visible = vis;
      if (vis) {
        stage.place(im.mesh, lens.x, lens.y, pw, ph);
        im.mesh.material.uniforms.uReveal.value = rowReveal[i];
        im.mesh.renderOrder = 35 + (hoverRow === i ? 1 : 0);
      }
    });
    const g = lensGlass!;
    g.mesh.visible = indexIn && lens.k > 0.004;
    if (g.mesh.visible) {
      stage.placeGlass(g, lens.x, lens.y + ph * (1 - lens.k), pw, ph * lens.k);
      g.mesh.material.uniforms.uTilt.value.copy(tilt);
    }
  }
  // header button glass (read every frame: the bar slides in, and it is fixed)
  {
    pillBox = view(pillEl);
    const g = pillGlass!;
    g.mesh.visible = root.classList.contains('ready') && pillBox.w > 0;
    stage.placeGlass(g, pillBox.x, pillBox.y, pillBox.w, pillBox.h);
    g.mesh.material.uniforms.uTilt.value.copy(tilt);
    g.mesh.material.uniforms.uDark.value = barDark;
    g.mesh.material.uniforms.uOpacity.value = smooth(0.6, 1.6, t);
  }
  // the slab at ground level
  {
    const g = slabGlass!;
    const top = slabBox.y - sy;
    g.mesh.visible = top < H + 80 && top + slabBox.h > -80;
    if (g.mesh.visible) {
      stage.placeGlass(g, slabBox.x, top, slabBox.w, slabBox.h);
      g.mesh.material.uniforms.uTilt.value.copy(tilt);
    }
  }

  // ------------------------------------------------ practice leaders and labels
  const pa = clamp((sy - (box.practice.y - H * 0.45)) / (box.practice.h - H * 0.55));
  partEls.forEach((el, i) => el.style.setProperty('--in', narrow ? '1' : String(smooth(0.06 + i * 0.12, 0.2 + i * 0.12, pa))));
  if (!narrow && sy > box.practice.y - H && sy < box.practice.y + box.practice.h) {
    const ang = (a: number) => (a + M.spin) / (Math.PI * 2);
    const anchors = [
      M.bellPoint(ang(0.55), 0.3, new THREE.Vector3()),
      M.bellPoint(ang(0.75), 0.42, new THREE.Vector3()).lerp(M.localPoint(0, 0.3, 0, new THREE.Vector3()), 0.5),
      M.bellPoint(ang(0.25), 0.985, new THREE.Vector3()),
      M.tentaclePoint(M.rightmostTentacle(), 0.42, new THREE.Vector3()),
    ];
    anchors.forEach((p, i) => {
      stage.toScreen(p, sc);
      const tr = ticks[i].getBoundingClientRect();
      const lx = tr.left - 6, ly = tr.top + tr.height / 2;
      const dx = lx - sc.x;
      leaderPath[i].setAttribute('d', `M${sc.x.toFixed(1)} ${sc.y.toFixed(1)} C${(sc.x + dx * 0.45).toFixed(1)} ${sc.y.toFixed(1)} ${(lx - dx * 0.4).toFixed(1)} ${ly.toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)}`);
      leaderDot[i].setAttribute('cx', sc.x.toFixed(1)); leaderDot[i].setAttribute('cy', sc.y.toFixed(1));
      const draw = smooth(0.08 + i * 0.12, 0.28 + i * 0.12, pa) * (1 - smooth(0.9, 1.0, pa));
      leaderPath[i].style.strokeDashoffset = String(1 - draw);
      leaderDot[i].style.opacity = String(smooth(0.6, 1, draw));
      leaderEls[i].classList.toggle('hot', hoverPart === i);
    });
  } else {
    leaderPath.forEach((p) => { p.style.strokeDashoffset = '1'; });
    leaderDot.forEach((c) => { c.style.opacity = '0'; });
  }

  // ------------------------------------------------ quote
  const qtop = box.studio.y + H * 0.2 - sy;
  lift(quoteWords, clamp((H * 0.95 - qtop) / (H * 0.55)));

  // ------------------------------------------------ menu
  const mid = sy + H * 0.45;
  const order = [box.work, box.practice, box.lab, box.studio, box.index];
  let act = -1;
  order.forEach((b, i) => { if (mid >= b.y) act = i; });
  if (sy >= maxScroll - 4 || mid >= box.contact.y) act = -1;
  if (act !== activeSec) { activeSec = act; menuLinks.forEach((l, j) => l.classList.toggle('on', j === act)); }

  stage.render();
}

let rt = 0;
addEventListener('resize', () => { clearTimeout(rt); rt = window.setTimeout(layout, 120); });
// anything that changes the page's height after load (fonts, wrapping, open rows) re-measures it
let lastHeight = 0;
new ResizeObserver(() => {
  const h = document.querySelector('main')!.getBoundingClientRect().height;
  if (types.length && Math.abs(h - lastHeight) > 1) { lastHeight = h; clearTimeout(rt); rt = window.setTimeout(layout, 60); }
}).observe(document.querySelector('main')!);
boot();

// Debug hooks for scripted checks.
function bench(n = 60) {
  const gl = stage.renderer.getContext();
  const px = new Uint8Array(4);
  stage.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const t0 = performance.now();
  for (let i = 0; i < n; i++) { stage.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
  return (performance.now() - t0) / n;
}
Object.assign(window, { __aer: { stage, M, get keys() { return keys; }, get box() { return box; }, get slabBox() { return slabBox; }, get glyphBox() { return glyphBox; }, layout, scrollTo, bench } });
