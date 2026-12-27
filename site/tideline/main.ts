import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import Lenis from 'lenis';
import * as THREE from 'three';
import { cover, ground, image, shared } from './gl';

THREE.ColorManagement.enabled = false; // hex colours and photographs are used as they are

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const sstep = (t: number, a: number, b: number) => { const x = span(t, a, b); return x * x * (3 - 2 * x); };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (k: string, small = true) => `${base}tideline/${k}${lite && small ? '-s' : ''}.webp`;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]tideline|public[\\/]tideline)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/tideline/');
  if (!mine) { console.info('[tideline] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

const C = { ivory: '#eee6d6', abyss: '#0f2830', ink: '#10262d' };

// ---------------------------------------------------------------- renderer
const canvas = $<HTMLCanvasElement>('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(new THREE.Color(C.ivory), 1);
const scene = new THREE.Scene();
const camera = new THREE.Camera();
const dpr = () => Math.min(devicePixelRatio || 1, 2);

async function load(url: string) {
  const blob = await (await fetch(url)).blob();
  const bm = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new THREE.Texture(bm);
  t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const names = ['hero', 'arch', 'pair', 'room-pool', 'room-bed', 'room-bath', 'room-table'] as const;
const birdN = [1, 3, 4];
await document.fonts.load('520 200px "Newsreader Variable"');
const [texs, birdTex] = await Promise.all([
  Promise.all(names.map((n) => load(src(n)))),
  Promise.all(birdN.map((i) => load(src(`bird${i}`, false)))),
]);
const T = Object.fromEntries(names.map((n, i) => [n, texs[i]])) as Record<(typeof names)[number], THREE.Texture>;
const B = Object.fromEntries(birdN.map((n, i) => [n, birdTex[i]])) as Record<number, THREE.Texture>;
const size = (t: THREE.Texture) => { const im = t.image as ImageBitmap; return { w: im.width, h: im.height, a: im.width / im.height }; };
$$<HTMLImageElement>('img[data-src]').forEach((im) => { im.src = src(im.dataset.src!); im.decoding = 'async'; });

// The wordmark, drawn once to a canvas.
function wordmark() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  const fs = 360, font = `520 ${fs}px "Newsreader Variable"`;
  const spacing = (x: CanvasRenderingContext2D) => { (x as unknown as { letterSpacing: string }).letterSpacing = `${fs * 0.035}px`; };
  g.font = font; spacing(g);
  const m = g.measureText('TIDELINE');
  const pad = 12;
  c.width = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + pad * 2;
  c.height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + pad * 2;
  g.font = font; spacing(g);
  g.fillStyle = '#fff'; g.fillText('TIDELINE', pad + m.actualBoundingBoxLeft, pad + m.actualBoundingBoxAscent);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
const WM = wordmark();

// ---------------------------------------------------------------- the plates, in drawing order
type M = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
const add = <X extends THREE.Mesh>(m: X) => { scene.add(m); return m as unknown as M; };
const u = (m: M) => m.material.uniforms;

// strokes on ivory: deep ink for dark feathers, a lighter ink for white ones
const onIvory = { ink: '#4a6870', inkLo: '#0c2128', tone: 2, levels: [0.05, 0.95] as [number, number], photo: false, drop: 0.06 };
// strokes on the dark plates: positive, brighter = wider
const onAbyss = { ink: '#f3ebdc', inkLo: '#58797a', tone: 4, levels: [0.04, 0.92] as [number, number], photo: false, drop: 0.06 };

// 1. hero: photograph above the tide, ink engraving on ivory below
const hero = add(image(T.hero, 100, { ink: C.ink, ground: C.ivory, tone: 0, levels: [0.28, 0.9], drop: 0.22, band: 120, tideAmp: 22, seed: 1.3 }));
const mark = add(image(WM, 110, { ink: C.ink, tone: 3, solid: C.abyss, levels: [0.22, 0.95], wob: 0.25, drop: 0, band: 26, tideAmp: 5, seed: 4.1 }));
const heroBirds = [1, 3, 4].map((i, k) => add(image(B[i], 120 + k, { solid: C.ink, seed: 7 + k })));
// 2. prologue and about, on ivory: two gannets beside the quote, the house rises from below
const g2 = add(ground(C.ivory, 200, 0.4));
const flankers = [3, 1].map((i, k) => add(image(B[i], 210 + k, { ...onIvory, seed: 31 + k })));
const glider2 = add(image(B[1], 215, { ...onIvory, seed: 35 }));
const arch = add(image(T.arch, 220, { seed: 9 }));
// 3. rooms, on the deep plate: photographs that develop out of strokes as they rise in
const g3 = add(ground(C.abyss, 300, 0.7));
const rooms = (['room-pool', 'room-bed', 'room-bath', 'room-table'] as const).map((n, k) => add(image(T[n], 320 + k, { ...onAbyss, tone: 1, levels: [0.12, 0.95], photo: true, band: 170, tideAmp: 14, seed: 20 + k })));
// 4. slow days, on ivory: a gannet between the two words of the title
const g4 = add(ground(C.ivory, 400, 2.9));
const gull4 = add(image(B[1], 410, { ...onIvory, seed: 37 }));
// 5. arrive, on the deep plate: a pair of gannets as the emblem
const g5 = add(ground(C.abyss, 500, 5.1));
const pair = add(image(T.pair, 510, { ...onAbyss, levels: [0.04, 1.0], gamma: 1.7, k: 0.88, seed: 51 }));

const solids = [...heroBirds];
const photosOnly = [arch];

// ---------------------------------------------------------------- layout
// H is the canvas's own height: on a phone it stays the same whether the address bar shows or not
let W = innerWidth, H = canvas.clientHeight, narrow = W < 760;
const L = {
  wm: { x: 0, y: 0, w: 0, h: 0 }, rest: 0, P: 5,
  arch: { x: 0, w: 0, h: 0, y: 0 }, card: { w: 0, h: 0, xs: [0, 0, 0, 0] },
};
// when each plate starts to rise (in screens of scroll)
const R2 = 0.35, R3 = 4.4, R4 = 7.9, R5 = 9.9, TOTAL = 11.4;
const spacer = $('.spacer');

function setRect(m: M, x: number, y: number, w: number, h: number, rot = 0) { u(m).uRect.value.set(x, y, w, h); u(m).uRot.value = rot; }
function lodFor(m: M, t: THREE.Texture, rectW: number) {
  const s = size(t), uvw = u(m).uUvT.value.x as number;
  u(m).uLod.value = Math.max(0, Math.log2((s.w * uvw) / Math.max(1, rectW / L.P)) - 0.7);
}

function layout() {
  W = innerWidth; H = canvas.clientHeight; narrow = W < 760;
  L.P = narrow ? 4 : W > 2000 ? 6 : 5;
  shared.uP.value = L.P; shared.uB.value = narrow ? 2 : 2.5;
  shared.uView.value.set(W, H); shared.uDpr.value = dpr();
  renderer.setPixelRatio(dpr()); renderer.setSize(W, H, false);
  spacer.style.height = `${(TOTAL + 1) * H}px`;

  const hs = size(T.hero);
  u(hero).uUvT.value.copy(cover(hs.a, W / H, narrow ? 0.66 : 0.6, 0.5));
  lodFor(hero, T.hero, W);
  const ws = size(WM);
  L.wm.w = narrow ? W - 44 : Math.min(W * 0.55, 1100); L.wm.h = L.wm.w / ws.a;
  L.wm.x = narrow ? 22 : W * 0.042; L.wm.y = narrow ? 76 : Math.max(84, H * 0.12);
  lodFor(mark, WM, L.wm.w); u(mark).uLod.value = Math.max(0, u(mark).uLod.value - 1);
  L.rest = H * 0.9;

  const as = size(T.arch);
  L.arch.w = narrow ? W * 2.3 : W * 1.0; L.arch.h = L.arch.w / as.a;
  L.arch.x = narrow ? -W * 0.62 : 0; L.arch.y = (narrow ? 0.7 : 0.54) * H - 0.27 * L.arch.h;

  L.card.w = narrow ? W * 0.58 : Math.max(220, W * 0.19); L.card.h = L.card.w * 4 / 3;
  L.card.xs = narrow ? [W * 0.36, W * 0.06, W * 0.38, W * 0.08] : [W * 0.47, W * 0.73, W * 0.5, W * 0.76];

  for (const m of [...flankers, glider2, gull4]) lodFor(m, u(m).uTex.value as THREE.Texture, W * 0.18);
  for (const r of rooms) lodFor(r, u(r).uTex.value as THREE.Texture, L.card.w);
  lodFor(pair, T.pair, H * 0.5);
}

// ---------------------------------------------------------------- text that gathers
function scatterize(el: HTMLElement) {
  const words = (el.textContent ?? '').trim().split(/\s+/);
  el.textContent = '';
  const n = words.length;
  words.forEach((w, i) => {
    const s = document.createElement('span'); s.className = 'w'; s.textContent = w + (i < n - 1 ? ' ' : '');
    const r = (a: number) => (Math.random() * 2 - 1) * a;
    s.style.setProperty('--x', `${r(2.2).toFixed(2)}em`);
    s.style.setProperty('--y', `${r(1.1).toFixed(2)}em`);
    s.style.setProperty('--s', (0.55 + Math.random() * 0.95).toFixed(2));
    s.style.setProperty('--d', `${(Math.random() * 0.55 + (i / n) * 0.45).toFixed(2)}s`);
    s.style.setProperty('--o', `${(Math.random() * 0.15).toFixed(2)}s`);
    if (lite) s.style.setProperty('--b', '0px');
    el.appendChild(s);
  });
}
$$('.scatter').forEach(scatterize);
$$('.rise').forEach((el) => [...el.children].forEach((c, i) => (c as HTMLElement).style.setProperty('--i', String(i))));

const layers = $$('.layer');
const anim = layers.map((l) => $$('.scatter, .rise', l));
const animOn = layers.map(() => false);
function setOn(i: number, on: boolean) {
  if (animOn[i] === on) return;
  animOn[i] = on;
  anim[i].forEach((e, k) => { e.style.setProperty('--rd', `${k * 120}ms`); e.classList.toggle('on', on); });
}

// ---------------------------------------------------------------- scroll
const lenis = touch || still ? null : new Lenis({ lerp: 0.08, wheelMultiplier: 0.85, anchors: false });
const stops: Record<string, number> = { top: 0, retreat: 1.6, rooms: 5.6, days: R4 + 1.05, arrive: TOTAL };
const go = (t: number) => { const y = t * H; if (lenis) lenis.scrollTo(y, { duration: 2.0, force: true }); else scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' }); };
$$('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
  const k = a.dataset.go!; if (!(k in stops)) return;
  e.preventDefault();
  go(stops[k]);
}));

// ---------------------------------------------------------------- pointer
const ptr = { x: -1e4, y: -1e4, in: false };
const par = { x: 0, y: 0 };
let indexHover = -1;
if (!touch) {
  addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.in = true; });
  document.documentElement.addEventListener('pointerleave', () => { ptr.in = false; });
}
const index = $$('.index li');
index.forEach((li, k) => {
  li.style.pointerEvents = 'auto';
  li.addEventListener('pointerenter', () => { indexHover = k; });
  li.addEventListener('pointerleave', () => { if (indexHover === k) indexHover = -1; });
  li.addEventListener('click', () => go(cardT0() + (1.15 + 0.62 * k - 0.45) / CARD_SPEED[k])); // bring that room to the middle
});
const caps = $$('.caps li');
// slow days: the entered panel opens and stays open until another one is entered
const panels = $('.panels'), plis = $$('.panels li');
plis.forEach((li) => li.addEventListener('pointerenter', () => {
  panels.classList.add('has');
  plis.forEach((o) => o.classList.toggle('on', o === li));
}));
panels.addEventListener('pointerleave', () => { panels.classList.remove('has'); plis.forEach((o) => o.classList.remove('on')); });
const bar = $('.bar');

// ---------------------------------------------------------------- frame
const cardState = rooms.map(() => ({ hover: 0 }));
const CARD_SPEED = [1.0, 1.1, 0.97, 1.06];
const cardT0 = () => R3 + (narrow ? 1.05 : 0.5);
const cardsAt = (t: number) => {
  const rot = [-0.04, 0.032, -0.026, 0.036];
  return rooms.map((_, k) => ({ x: L.card.xs[k], y: H * (1.15 + 0.62 * k) - (t - cardT0()) * H * CARD_SPEED[k] - L.card.h / 2, rot: rot[k] }));
};
const bars = $$<HTMLElement>('.index .prog i');
let intro = 0, last = performance.now(), introStart = -1;
const veil = $('.veil');
const tex = (m: M) => size(u(m).uTex.value as THREE.Texture);

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  lenis?.raf(now);
  if (introStart < 0) introStart = now;
  intro = still ? 1 : clamp((now - introStart - 120) / 1700);
  const t = (lenis ? lenis.scroll : scrollY) / H;
  const s = now / 1000;
  shared.uTime.value = s;

  // plate tops (CSS px from the top of the screen) and how far each has risen
  const top2 = H * (1 - (t - R2)), top3 = H * (1 - (t - R3)), top4 = H * (1 - (t - R4)), top5 = H * (1 - (t - R5));
  const rise2 = span(t, R2, R2 + 1), rise3 = span(t, R3, R3 + 1), rise4 = span(t, R4, R4 + 1), rise5 = span(t, R5, R5 + 1);
  for (const g of [g2, g3, g4, g5]) { setRect(g, 0, 0, W, H); u(g).uAmp.value = 26; u(g).uBand.value = 170; }
  for (const b of solids) u(b).uTide.value = 1e6;
  for (const p of photosOnly) u(p).uTide.value = 1e6;

  // ---- 1. hero
  const io = 1 - (1 - intro) ** 4;
  const tide1 = lerp(-H * 0.12, L.rest, io) - Math.min(t, 1) * H * 0.18;
  const drift1 = -rise2 * H * 0.35;
  const on1 = rise2 < 1;
  // the picture leans a few pixels away from the cursor; the wordmark and birds sit at other depths
  const px = ptr.in && !lite ? ptr.x / W * 2 - 1 : 0, py = ptr.in && !lite ? ptr.y / H * 2 - 1 : 0;
  par.x = damp(par.x, px, 2.2, dt); par.y = damp(par.y, py, 2.2, dt);
  setRect(hero, -18 - par.x * 12, drift1 - 18 - par.y * 8, W + 36, H + 36);
  u(hero).uTide.value = tide1 + drift1; u(hero).uDim.value = rise2 * 0.3;
  u(hero).uBand.value = lerp(380, 120, io);
  setRect(mark, L.wm.x + par.x * 5, L.wm.y + drift1 + par.y * 3, L.wm.w, L.wm.h);
  u(mark).uTide.value = Math.min(L.wm.y + L.wm.h * lerp(-0.2, 0.6, io), tide1) + drift1; u(mark).uDim.value = rise2 * 0.3;
  const anchors = narrow ? [[0.7, 0.315, 34], [0.86, 0.285, 28], [2, 0, 1]] : [[0.68, 0.1, 96], [0.8, 0.19, 70], [0.91, 0.1, 54]];
  heroBirds.forEach((b, k) => {
    const [ax, ay, bw] = anchors[k], a = tex(b).a, depth = 16 + k * 6;
    setRect(b, W * ax + Math.sin(s * 0.11 + k * 2.1) * 16 - bw / 2 - t * W * 0.05 * (k + 1) + par.x * depth, H * ay + Math.sin(s * 0.19 + k) * 8 + drift1 + par.y * depth * 0.5, bw, bw / a, Math.sin(s * 0.15 + k) * 0.05);
    u(b).uAlpha.value = clamp(intro * 2 - 0.3); u(b).uDim.value = rise2 * 0.3;
  });
  groups[0].forEach((m) => { m.visible = on1; });

  // ---- 2. prologue, then about (both ride the ivory plate)
  const p2 = Math.max(0, top2);
  const leave = clamp((t - 2.5) / 0.8, 0, 1);      // the prologue scrolls away (at scroll speed) as the about arrives
  const pro = p2 - leave * H * 0.8;
  const ab = p2 + H * 0.8 * (1 - leave) - rise3 * H * 0.35;
  u(g2).uTop.value = top2;
  const on2 = top2 - 260 < H && rise3 < 1;
  // two gannets hold their places beside the quote, drifting slowly; they ride the plate and leave with the prologue
  const fl = narrow ? [[0.08, 0.075, 0.26], [0.6, 0.76, 0.3]] : [[0.05, 0.16, 0.2], [0.79, 0.56, 0.15]];
  flankers.forEach((b, k) => {
    const [fx, fy, fw] = fl[k], w = W * fw, h = w / tex(b).a;
    const x = W * fx + Math.sin(s * 0.12 + k * 2.3) * 14 + (t - 1.6) * W * (k ? -0.025 : 0.025);
    const y = H * fy + Math.sin(s * 0.18 + k) * 9 + pro * (k ? 1.12 : 0.9);
    setRect(b, x, y, w, h, Math.sin(s * 0.14 + k) * 0.04 + (k ? 0.02 : -0.06));
  });
  const gw = narrow ? W * 0.4 : W * 0.15, gp = span(t, 2.7, 4.7);
  setRect(glider2, lerp(-0.25, 1.1, gp) * W, H * (narrow ? 0.52 : 0.37) + ab * 1.05 + Math.sin(gp * 7) * 10, gw, gw / tex(glider2).a, -0.05 + Math.sin(gp * 6) * 0.03);
  const archRise = 1 - sstep(t, 2.45, 3.45);
  setRect(arch, L.arch.x, L.arch.y + archRise * H * 1.1 + p2 - rise3 * H * 0.35, L.arch.w, L.arch.h);
  u(arch).uDim.value = rise3 * 0.3;
  groups[1].forEach((m) => { m.visible = on2; });

  // ---- 3. rooms
  const on3 = top3 - 260 < H && rise4 < 1;
  const off3 = Math.max(0, top3) - rise4 * H * 0.35 - (narrow ? sstep(t, R3 + 0.95, R3 + 1.6) * H * 0.8 : 0); // on phones the title leaves before the cards
  const dim3 = rise4 * 0.3;
  u(g3).uTop.value = top3; u(g3).uDim.value = dim3;
  const cs = cardsAt(t);
  let best = -1, bestD = 1e9, hovered = -1;
  cs.forEach((cd, k) => {
    const st = cardState[k];
    const y = cd.y - rise4 * H * 0.35;
    const inside = ptr.in && on3 && Math.abs(ptr.x - (cd.x + L.card.w / 2)) < L.card.w / 2 && Math.abs(ptr.y - (y + L.card.h / 2)) < L.card.h / 2;
    if (inside) hovered = k;
    st.hover = damp(st.hover, inside || indexHover === k ? 1 : 0, 7, dt);
    const sc = 1 + st.hover * 0.04, w = L.card.w * sc, h = L.card.h * sc;
    setRect(rooms[k], cd.x - (w - L.card.w) / 2, y - (h - L.card.h) / 2, w, h, cd.rot * (1 - st.hover));
    u(rooms[k]).uDim.value = dim3; u(rooms[k]).uTide.value = H * 0.97 - rise4 * H * 0.35;
    bars[k].style.setProperty('--p', clamp((H - (y + L.card.h / 2)) / H).toFixed(3));
    const capY = y + L.card.h + 16;
    caps[k].style.transform = `translate(${cd.x}px, ${capY - off3}px)`;
    caps[k].style.width = `${L.card.w}px`;
    caps[k].classList.toggle('on', on3 && capY < H - 30 && capY > 70);
    const dc = Math.abs(y + L.card.h / 2 - H * 0.45);
    if (dc < bestD && y < H && y + L.card.h > 0) { bestD = dc; best = k; }
  });
  index.forEach((li, k) => li.classList.toggle('on', (indexHover >= 0 ? indexHover : best) === k));
  groups[2].forEach((m) => { m.visible = on3; });

  // ---- 4. a day by the tide
  const on4 = top4 - 260 < H && rise5 < 1;
  const off4 = Math.max(0, top4) - rise5 * H * 0.35;
  u(g4).uTop.value = top4; u(g4).uDim.value = rise5 * 0.3;
  const g4w = W * 0.13, g4h = g4w / tex(gull4).a, title = Math.min(170, Math.max(64, W * 0.096));
  setRect(gull4, W * 0.5 - g4w / 2 + Math.sin(s * 0.13) * 18, H * 0.12 + 18 + title * 0.58 - g4h / 2 + off4 * 1.04 + Math.sin(s * 0.2) * 7, g4w, g4h, -0.04 + Math.sin(s * 0.16) * 0.04);
  gull4.visible = on4 && !narrow;
  g4.visible = on4;

  // ---- 5. arrive
  const on5 = top5 - 260 < H;
  const off5 = Math.max(0, top5);
  u(g5).uTop.value = top5;
  const ph = narrow ? H * 0.36 : H * 0.56, pw = ph * tex(pair).a;
  setRect(pair, (W - pw) / 2, H - (narrow ? 70 : 66) - ph + off5 * 1.15, pw, ph);
  u(pair).uReveal.value = sstep(t, R5 + 0.35, R5 + 1.25); u(pair).uRevealSoft.value = 0.4;
  u(pair).uHot.value.set(ptr.x, ptr.y, ptr.in && t > R5 + 0.9 && !lite ? 1.2 : 0);
  groups[4].forEach((m) => { m.visible = on5; });

  // ---- DOM layers ride on their plates (and are cut by the next plate's edge)
  const pos = [
    { y: drift1, clip: H - top2, op: 1 - span(t, R2, R2 + 0.4), vis: t < R2 + 1.1 },
    { y: pro, clip: 0, op: 1, vis: top2 - 100 < H && t < 3.8 },
    { y: ab, clip: H - top3, op: 1 - span(t, R3, R3 + 0.4), vis: t > 2.6 && t < R3 + 1.1 },
    { y: off3, clip: H - top4, op: 1 - span(t, R4, R4 + 0.4), vis: top3 - 100 < H && t < R4 + 1.1 },
    { y: off4, clip: H - top5, op: 1 - span(t, R5, R5 + 0.4), vis: top4 - 100 < H && t < R5 + 1.1 },
    { y: off5, clip: 0, op: 1, vis: top5 - 100 < H },
  ];
  layers.forEach((l, i) => {
    const p = pos[i];
    l.classList.toggle('off', !p.vis || p.op <= 0);
    if (!p.vis) return;
    l.style.transform = `translate3d(0, ${p.y.toFixed(1)}px, 0)`;
    const cut = p.clip > 0 ? p.clip + p.y : 0;
    l.style.clipPath = cut > 0 ? `inset(0 0 ${cut.toFixed(0)}px 0)` : '';
    l.style.opacity = p.op.toFixed(3);
  });

  setOn(0, intro > 0.3 && t < 0.3);
  setOn(1, t > 0.95 && t < 2.95);
  setOn(2, t > 2.7 && t < R3 + 0.5);
  setOn(3, t > R3 + 0.5 && t < R4 + 0.4);
  setOn(4, t > R4 + 0.45 && t < R5 + 0.4);
  setOn(5, t > R5 + 0.4);

  // header: dark over the sky and ivory, light over the deep plates
  const dark = top5 < 40 || (top4 >= 40 && top3 < 40);
  bar.classList.toggle('light', dark);
  bar.classList.toggle('logo-on', t > 0.8);
  document.body.style.cursor = hovered >= 0 ? 'pointer' : '';

  renderer.render(scene, camera);
}

const groups: M[][] = [[hero, mark, ...heroBirds], [g2, ...flankers, glider2, arch], [g3, ...rooms], [g4, gull4], [g5, pair]];

layout();
addEventListener('resize', layout);
if (import.meta.env.DEV) Object.assign(window, { __tl: { rooms, hero, arch, u, renderer, scene, camera } });
renderer.compile(scene, camera);
requestAnimationFrame((n) => { last = n; frame(n); veil.classList.add('off'); });
