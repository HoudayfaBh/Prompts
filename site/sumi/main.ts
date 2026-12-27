import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource/zen-antique/400.css';
import './style.css';
import Lenis from 'lenis';
import * as THREE from 'three';
import { camera, clamp, layout, smooth, timeline, type Layout } from './layout';
import { World, type Tex } from './world';
import { Sound } from './sound';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const url = (k: string) => `${base}sumi/${k}${lite ? '-s' : ''}.webp`;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]sumi|public[\\/]sumi)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/sumi/');
  if (!mine) { console.info('[sumi] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

// ---------------------------------------------------------------- renderer
const canvas = $<HTMLCanvasElement>('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the paintings are used as they are
renderer.setClearColor(0x120908, 1);
const dpr = () => Math.min(devicePixelRatio || 1, lite ? 1.5 : 1.75);

async function bitmap(src: string) {
  const blob = await (await fetch(src)).blob();
  return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}
function tex(img: ImageBitmap) {
  const t = new THREE.Texture(img);
  t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return t;
}
const files: Record<string, string> = {
  storm: 'storm', red: 'red', alcove: 'alcove', callig: 'callig', dragon: 'dragon', cloudsA: 'clouds-a', cloudsB: 'clouds-b',
  coil: 'coil', tail: 'tail', seal: 'seal', w0: 'w-kumadori', w1: 'w-forge', w2: 'w-karasu',
};
const veil = $('.veil');
const keys = Object.keys(files);
const bms = await Promise.all(keys.map((k) => bitmap(url(files[k]))));
const T: Tex = {};
keys.forEach((k, i) => { T[k] = tex(bms[i]); });

// ---------------------------------------------------------------- layout, world, scroll
let W = innerWidth, Hp = canvas.clientHeight, A = W / Hp;
let L: Layout = layout(A);
let world = new World(T, L, lite);
let fin = world.finalView(A);
let TL = timeline(L);
const spacer = $('.spacer');

function rebuild() {
  world.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  world = new World(T, L, lite);
  renderer.compile(world.scene, world.camera);
}
function resize() {
  W = innerWidth; Hp = canvas.clientHeight; // the canvas's own box: it follows the window, also while a phone's address bar comes and goes
  const a = W / Hp;
  const changed = Math.abs(a - A) > 0.002;
  A = a;
  if (changed) { L = layout(A); rebuild(); }
  fin = world.finalView(A); TL = timeline(L);
  renderer.setPixelRatio(dpr()); renderer.setSize(W, Hp, false);
  spacer.style.height = `${(TL.total + 1) * Hp}px`;
  placeRiders();
}

const lenis = touch || still ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, anchors: false });
const goS = (S: number) => { const y = S * Hp; if (lenis) lenis.scrollTo(y, { duration: 2.6, force: true }); else scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' }); };
$$<HTMLAnchorElement>('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  const g = a.dataset.go!;
  goS(g === 'practice' ? L.statementY - 0.42 : g === 'work' ? L.workHeadY - 0.12 : g === 'studio' ? L.redTop - 0.3 : g === 'contact' ? TL.total : 0);
}));

// ---------------------------------------------------------------- words painted onto the painting
type Rider = { el: HTMLElement; x: number; y: number; r?: boolean; c?: boolean };
let riders: Rider[] = [];
function placeRiders() {
  const R = (k: string) => $(`[data-k="${k}"]`);
  const pad = Math.max(20, Math.min(48, W * 0.032)) / Hp;
  const n = L.narrow;
  riders = [
    { el: R("hero"), x: pad, y: n ? 0.68 : 0.6 },
    { el: R('heroR'), x: pad, y: n ? 0.9 : 0.66 + 0.2 },
    { el: R('cue'), x: A / 2, y: 0.92, c: true },
    { el: R('state'), x: 0, y: L.statementY - 0.22 },
    ...L.practice.map((p, i) => ({ el: R(`p${i}`), x: n ? pad : p.text.x, y: p.text.y - 0.07, r: p.text.align === 'r' })),
    { el: R('workH'), x: pad, y: L.workHeadY },
    ...L.works.map((w, i) => ({ el: R(`w${i}`), x: n ? pad : w.text.x, y: w.text.y, r: w.text.align === 'r' })),
    { el: R('mantra'), x: 0, y: L.mantraY },
    { el: R('facts'), x: 0, y: L.factsY },
    { el: R('sign'), x: pad, y: L.H - 0.62 },
  ];
  for (const r of riders) r.el.classList.toggle('r', !!r.r);
  // the clouds darken softly behind the hero's headline
  const say = R('hero').querySelector('.say') as HTMLElement;
  const bw = say.offsetWidth / Hp, bh = say.offsetHeight / Hp;
  if (!n) riders[1].y = riders[0].y + bh + 0.03;
  const rh = (R('heroR').offsetHeight / Hp) + 0.03;
  world.quiet.set(riders[0].x + bw * 0.5, riders[0].y + (bh + rh) * 0.5, bw * 0.8, (bh + rh) * 0.85);
}

function moveRiders(top: number, height: number, zoom: number, cx: number) {
  const k = Hp / height, left = cx - (A * height) / 2;
  const fade = 1 - smooth(0.0, 0.12, zoom);
  for (const r of riders) {
    const sx = (r.x - left) * k, sy = (r.y - top) * k;
    const vis = fade > 0.003 && sy < Hp * 1.1 && sy > -Hp * 0.9;
    r.el.style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) continue;
    r.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)${r.r ? ' translateX(-100%)' : r.c ? ' translateX(-50%)' : ''}`;
    r.el.style.opacity = fade.toFixed(3);
  }
}

// the wall: contact beside the hanging scroll, in screen space
const endEl = $('[data-k="end"]'), footEl = $('[data-k="foot"]');
function moveWall(zoom: number) {
  const o = smooth(0.55, 0.95, zoom);
  for (const el of [endEl, footEl]) { el.style.opacity = o.toFixed(3); el.style.visibility = o > 0.003 ? 'visible' : 'hidden'; }
  const left = L.narrow ? W * 0.07 : W * 0.09;
  endEl.style.transform = `translate3d(${left}px, ${(Hp * (L.narrow ? 0.3 : 0.34) + (1 - o) * 24).toFixed(1)}px, 0)`;
  footEl.style.transform = `translate3d(0, ${Hp - 46}px, 0)`;
}

// ---------------------------------------------------------------- pointer
let px = -1, py = -1, lastMove = 0;
addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; px = e.clientX; py = e.clientY; lastMove = performance.now(); });
document.addEventListener('pointerleave', () => { px = -1; });
const workEls = $$('.works li');

// ---------------------------------------------------------------- sound
const sound = new Sound(base);
const soundBtn = $<HTMLButtonElement>('.sound');
soundBtn.addEventListener('click', () => { const on = sound.toggle(); soundBtn.setAttribute('aria-pressed', String(on)); document.body.classList.toggle('sound-on', on); });

// ---------------------------------------------------------------- loop
let last = performance.now(), t = 0, t0 = -1;
let ptrOn = 0, press = 0, atEnd = 0, drawing = 0;
const prevP: number[] = [];
const wx = { x: -9, y: -9 };
const hovP = [0, 0, 0], hovW = [0, 0, 0];
const manual = query.has('manual');
const startS = query.has('s') ? parseFloat(query.get('s')!) : -1;
const freeze = query.has('freeze');

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!freeze) t += dt;
  if (t0 < 0) t0 = t;
  lenis?.raf(now);
  const S = scrollY / Hp;
  const cam = camera(L, S, fin);
  const z = ease(cam.zoom);
  world.view(cam.top, cam.height, cam.cx, A);
  world.update(cam.top, 1 - z);
  world.alcove.visible = world.mountMesh.visible = cam.zoom > 0;

  // hand in world units
  const active = px >= 0 && now - lastMove < 5000 && !lite;
  const viewW = A * cam.height, left = cam.cx - viewW / 2;
  if (px >= 0) { wx.x = left + (px / W) * viewW; wx.y = cam.top + (py / Hp) * cam.height; }
  const inStorm = 1 - smooth(0.5, 1.1, cam.top);
  ptrOn = damp(ptrOn, active ? inStorm : 0, 2.5, dt);
  const c = world.common;
  c.uTime.value = t; c.uZoom.value = z; c.uPtrOn.value = ptrOn;
  (c.uPtr.value as THREE.Vector2).set(wx.x, wx.y);

  // the hero's calligraphy writes itself once
  world.kanji.uniforms.uIn.value = smooth(0.35, 2.2, t - t0);
  world.dragon.uniforms.uIn.value = 1;

  // the great stroke, then the three vermilion ones and the three windows, all by scroll
  world.big.mat.uniforms.uP.value = ease(smooth(L.bigFrom, L.bigTo, cam.top));
  L.practice.forEach((_, i) => {
    const s = world.practice[i];
    const ys = s.midY - cam.top;
    const p = ease(smooth(0.95, 0.5, ys));
    s.mat.uniforms.uP.value = cam.zoom > 0 ? 1 : p;
    const on = active && p > 0.98 && World.onStroke(wx.x, wx.y, s) < 1;
    hovP[i] = damp(hovP[i], on ? 1 : 0, 5, dt);
    s.mat.uniforms.uHover.value = hovP[i]; s.mat.uniforms.uFill.value = hovP[i] * 0.5;
  });
  let workOn = -1;
  L.works.forEach((wk, i) => {
    const s = world.works[i];
    const ys = wk.rect.y - cam.top;
    const p = smooth(0.92, 0.25, ys);
    let on = false;
    s.parts.forEach((part, j) => {
      // the second pass follows the first
      const q = ease(smooth(j * 0.42, 0.58 + j * 0.42, p));
      part.mat.uniforms.uP.value = cam.zoom > 0 ? 1 : q;
      if (active && p > 0.98 && World.onStroke(wx.x, wx.y, part) < 1) on = true;
    });
    if (on) workOn = i;
    hovW[i] = damp(hovW[i], on ? 1 : 0, 4, dt);
    s.hover.value = hovW[i]; s.fill.value = hovW[i];
  });
  workEls.forEach((el, i) => el.classList.toggle('on', workOn === i));
  canvas.style.cursor = workOn >= 0 ? 'pointer' : '';

  // vermilion bleeds upward as you come to it
  world.ground.uniforms.uBleed.value = 0.28 * smooth(L.redTop - 1.4, L.redTop - 0.5, cam.top);

  // the seal: pressed once the foot of the painting has been reached, lifted if you go back up
  atEnd = S >= TL.end - 0.03 ? atEnd + dt : 0;
  const want = atEnd > 0.12 ? 1 : S < TL.end - 0.2 ? 0 : press > 0 ? 1 : 0;
  press = want ? Math.min(1, press + dt / 1.0) : Math.max(0, press - dt / 0.5);
  world.seal.uniforms.uPress.value = press;
  // how fast ink is being laid down right now (for the brush's sound)
  let laid = 0;
  const strokes = [world.big.mat, ...world.practice.map((p) => p.mat), ...world.works.flatMap((w) => w.parts.map((p) => p.mat))];
  strokes.forEach((mt, i) => { const v = mt.uniforms.uP.value as number; laid += Math.abs(v - (prevP[i] ?? v)); prevP[i] = v; });
  drawing = damp(drawing, laid / Math.max(dt, 1e-3) * (cam.zoom > 0 ? 0 : 1), 10, dt);
  sound.update({ top: cam.top, L, zoom: z, press, drawing });

  renderer.render(world.scene, world.camera);
  moveRiders(cam.top, cam.height, cam.zoom, cam.cx);
  moveWall(cam.zoom);
  const redEdge = L.redTop - world.ground.uniforms.uBleed.value - cam.top;
  document.body.classList.toggle('red', cam.zoom === 0 && redEdge < 0.06 && L.endTop - 0.1 - cam.top > 0.08);
  document.body.classList.toggle('wall', cam.zoom > 0.3);
  if (!manual) requestAnimationFrame(frame);
}

resize();
addEventListener('resize', resize);
renderer.compile(world.scene, world.camera);
for (const x of Object.values(T)) renderer.initTexture(x);
if (startS >= 0) scrollTo(0, startS * Hp);
frame(performance.now());
requestAnimationFrame(() => { veil.classList.add('gone'); document.body.classList.add('ready'); });

// debugging hooks for scripted checks
const gl = renderer.getContext(), px1 = new Uint8Array(4);
const perf = (n = 60) => { const a = performance.now(); for (let i = 0; i < n; i++) { frame(last + 16); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); } return (performance.now() - a) / n; };
Object.assign(window, { __sumi: { step: (ms = 16) => frame(last + ms), L: () => L, TL: () => TL, goS, perf, clamp } });
