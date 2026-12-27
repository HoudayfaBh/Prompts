import '@fontsource/shippori-mincho-b1/800.css';
import '@fontsource/shippori-mincho-b1/500.css';
import '@fontsource/zen-kaku-gothic-new/500.css';
import '@fontsource/noto-serif-jp/latin-900.css';
import './style.css';
import Lenis from 'lenis';
import { Stage } from './stage';
import * as THREE from 'three';
import { loadModel } from './model';
import { Sound } from './sound';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../') + 'musashi/';
const root = document.documentElement;
if (lite) root.classList.add('lite');
root.style.setProperty('--seal', `url(${base}seal.png)`);

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]musashi|public[\\/]musashi)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/musashi/');
  if (!mine) { console.info('[musashi] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

// ---------------------------------------------------------------- the timeline, in screens of scroll
const CH = {
  earth: { s: 1.5, cell: 0, side: -1, dusk: false },
  water: { s: 3.0, cell: 1, side: 1, dusk: false },
  fire: { s: 5.5, cell: 2, side: -1, dusk: false },
  wind: { s: 7.85, cell: 3, side: 1, dusk: true },
  sky: { s: 9.0, cell: 4, side: -1, dusk: true },
} as const;
const AT = { open: 0, earth: CH.earth.s, water: CH.water.s, vow: 4.3, fire: CH.fire.s, wind: CH.wind.s, sky: CH.sky.s, end: 10.2 };
const TOTAL = 10.2;
const CUT = { draw: [5.98, 6.2], split: [6.2, 7.05] } as const;
const INK = { down: [8.4, 8.95], up: [9.45, 9.95] } as const;

// orbit: scroll -> frame (240 frames = one full turn, 0 = facing us)
const ORBIT: [number, number][] = [[0.1, 0], [2.2, 60], [3.9, 118], [4.75, 127], [6.7, 180], [9.5, 240]];
// camera height: a little below his chest to begin (he stands over us), above him for the vow
const ELEV: [number, number][] = [[0, -0.05], [1.5, 0.02], [3.0, 0.07], [4.3, 0.3], [5.5, 0.04], [6.6, -0.06], [7.85, 0.05], [9.0, 0.02], [10.2, -0.05]];
// the camera keys are in px of the old 1920x1080 turn, where he stood from y=170 (top) to y=1080 (frame edge);
// in the model he is 1 tall, so a frame y becomes a height on him
const FY0 = 1080, FSPAN = 910;
const hAt = (fy: number) => (FY0 - fy) / FSPAN;
// camera: scroll -> zoom, focus in the frame (px of 1920x1080), anchor on screen (fraction)
type Key = [s: number, z: number, fx: number, fy: number, ax: number, ay: number];
const CAM: Key[] = [
  [0.0, 1.0, 960, 600, 0.5, 0.53],
  [0.45, 1.0, 960, 600, 0.5, 0.53],
  [1.5, 1.1, 960, 560, 0.66, 0.53],
  [3.0, 1.12, 960, 560, 0.34, 0.53],
  [4.3, 1.45, 960, 440, 0.7, 0.52],
  [5.5, 1.32, 960, 500, 0.66, 0.55],
  [6.6, 1.0, 960, 590, 0.5, 0.53],
  [7.85, 1.1, 960, 560, 0.34, 0.53],
  [9.0, 1.04, 960, 580, 0.63, 0.54],
  [10.2, 0.92, 960, 600, 0.5, 0.56],
];

function piece(keys: [number, number][], s: number) {
  if (s <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [s1, v1] = keys[i], [s0, v0] = keys[i - 1];
    if (s <= s1) return v0 + (v1 - v0) * ((s - s0) / (s1 - s0));
  }
  return keys[keys.length - 1][1];
}
// Catmull-Rom through the camera keys so the camera never stops dead between them
function camAt(s: number) {
  const k = CAM;
  let i = 0;
  while (i < k.length - 2 && s > k[i + 1][0]) i++;
  const t = clamp((s - k[i][0]) / (k[i + 1][0] - k[i][0]));
  const p0 = k[Math.max(0, i - 1)], p1 = k[i], p2 = k[i + 1], p3 = k[Math.min(k.length - 1, i + 2)];
  const out = [0, 0, 0, 0, 0];
  for (let j = 1; j <= 5; j++) {
    const a = p0[j], b = p1[j], c = p2[j], d = p3[j];
    const tt = t * t * (3 - 2 * t) * 0.35 + t * 0.65; // a little settle at each key
    out[j - 1] = 0.5 * (2 * b + (-a + c) * tt + (2 * a - 5 * b + 4 * c - d) * tt * tt + (-a + 3 * b - 3 * c + d) * tt * tt * tt);
  }
  return { z: out[0], fx: out[1], fy: out[2], ax: out[3], ay: out[4] };
}

// ---------------------------------------------------------------- setup
const SND = new Sound(base);
const soundBtn = $<HTMLButtonElement>('.sound');
soundBtn.addEventListener('click', async () => { soundBtn.setAttribute('aria-pressed', String(await SND.toggle())); });
document.addEventListener('visibilitychange', () => SND.suspend(document.hidden));
let lastDraw = 0;

const canvas = $<HTMLCanvasElement>('#gl');
canvas.addEventListener('webglcontextlost', () => console.error('[musashi] webgl context lost'));
const S = new Stage(canvas, lite);
const veil = $('.veil'), veilCount = $('.veil-count');
const story = $('#story');
const sections = $$('[data-k]');

// H is the canvas's own height: on a phone it stays the same whether the address bar shows or not
let W = innerWidth, H = canvas.clientHeight, narrow = W < 760;
let wordH = 0;
function layout() {
  W = innerWidth; H = canvas.clientHeight; narrow = W < 760;
  S.resize(W, H);
  story.style.height = `${(TOTAL + 1) * H}px`;
  lenis?.resize();
  for (const el of sections) {
    const k = el.dataset.k as keyof typeof AT;
    el.style.top = `${AT[k] * H}px`;
  }
  drawWord();
}
function drawWord() {
  if (!document.fonts.check('800 20px "Shippori Mincho B1"')) return;
  wordH = S.drawWord('800 $px "Shippori Mincho B1"', 'MUSASHI', W * (narrow ? 0.92 : 0.94), -0.01);
}

// ---------------------------------------------------------------- input: ink let fall into water
const hand = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, inside: false, fresh: true };
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  if (hand.fresh || !hand.inside) { hand.px = e.clientX; hand.py = e.clientY; hand.fresh = false; }
  hand.x = e.clientX; hand.y = e.clientY; hand.inside = true;
}, { passive: true });
document.addEventListener('pointerleave', () => { hand.inside = false; });

// ---------------------------------------------------------------- scroll
const lenis = new Lenis({ lerp: lite ? 0.14 : 0.085, wheelMultiplier: 0.9, smoothWheel: !still });
let scrollS = 0;
lenis.on('scroll', () => { scrollS = lenis.scroll / H; });

// ---------------------------------------------------------------- the frame
let last = performance.now(), time = 0;
const freeze = query.has('freeze');
let sCam = 0;
const camS = { z: 1, fx: 960, fy: 600, ax: 0.5, ay: 0.53 };
let duskClass = false;
let ringOn = -1;
const ringDots = $$('.ring b');

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  time = freeze ? 3 : time + dt; // ?freeze stops grain and motes, for the pop detector
  lenis.raf(now);
  const s = scrollS;
  sCam = damp(sCam, s, 9, dt);

  // camera
  const c = camAt(sCam);
  const nz = narrow ? 0.66 : 1;
  for (const k of ['z', 'fx', 'fy', 'ax', 'ay'] as const) camS[k] = damp(camS[k], c[k], 14, dt);
  // phones: one column; during the vow he steps down so the words sit on paper above him
  const vowRoom = smooth(3.5, 4.1, sCam) * (1 - smooth(4.6, 5.2, sCam));
  const ax = narrow ? 0.5 : camS.ax, ay = narrow ? camS.ay - 0.06 + vowRoom * 0.2 : camS.ay;
  // the camera: a long lens walking round him; zoom is a dolly, so the perspective changes as it comes close
  const idx = piece(ORBIT, sCam);
  const turns = idx / 240;
  const az = turns * Math.PI * 2;
  const el = piece(ELEV, sCam);
  const zoom = camS.z * nz;
  const fov = S.figCam.fov * Math.PI / 180;
  const dist = 1 / (0.843 * zoom * 2 * Math.tan(fov / 2)); // he fills 84% of the screen height at zoom 1, as before
  const ty = hAt(camS.fy);
  S.figCam.position.set(Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
  S.figCam.lookAt(0, ty, 0);
  S.figCam.setViewOffset(W, H, (0.5 - ax) * W, (0.5 - ay) * H, W, H);
  S.figCam.updateMatrixWorld();
  const anchor = { x: ax * W, y: ay * H };
  const pxPerUnit = 0.843 * H * zoom;
  const at = (_fx: number, fy: number) => S.project(0, hAt(fy), 0);
  const f0 = S.project(0, 0.5, 0), f1 = S.project(0, 0.2, 0);
  S.fig.uniforms.uFoot.value.set(f0.y, f1.y);

  const u = S.world.uniforms;
  u.uTime.value = time;
  u.uOrbit.value = turns;
  const bz = 1 + (camS.z - 1) * 0.25;
  u.uCam.value.set(bz, anchor.x, anchor.y);
  const farW = H * 0.6 * 1.912;
  u.uSunX.value = W * 0.5 + (1 - turns) * 2 * farW;

  // the wordmark: rides away with the page, comes back at the end in the dusk
  const wx = W * (narrow ? 0.04 : 0.03), ww = W * (narrow ? 0.92 : 0.94);
  const wy0 = H * (narrow ? 0.2 : 0.075);
  u.uWordDay.value.set(wx, wy0 - sCam * H * 0.92, ww, wordH);
  u.uWordDusk.value.set(wx, wy0 + (TOTAL - sCam) * H * 0.92, ww, wordH);

  // calligraphy: the two chapters nearest to here
  const near = Object.values(CH).map((ch) => {
    const rev = smooth(ch.s - 0.85, ch.s - 0.12, sCam) * (1 - smooth(ch.s + 0.55, ch.s + 1.05, sCam));
    return { ch, rev };
  }).filter((o) => o.rev > 0.001).sort((a, b) => b.rev - a.rev).slice(0, 2);
  const slot = (o: typeof near[number] | undefined, v: THREE_Vec4) => {
    if (!o) { v.set(0, 0, 0, 1); return [0, 0]; }
    // the character stands above its line of text, on the side away from him
    const size = narrow ? W * 0.8 : Math.min(H * 0.56, W * 0.31);
    const cx = narrow ? W * 0.5 : W * (0.5 + o.ch.side * 0.27);
    const cy = (narrow ? H * 0.34 : H * 0.355) - (sCam - o.ch.s) * H * 0.24;
    v.set(o.ch.cell, cx, cy, size);
    return [o.rev, o.ch.dusk ? 1 : 0];
  };
  const r0 = slot(near[0], u.uK0.value), r1 = slot(near[1], u.uK1.value);
  u.uKs.value.set(r0[0], r0[1], r1[0], r1[1]);

  // the enso, painted round him in the sky chapter and kept to the end
  const ec = at(960, 470);
  u.uEnsoP.value.set(ec.x, ec.y, H * 1.0 * camS.z * nz, smooth(8.55, 9.25, sCam));

  // the cut
  u.uCutA.value.set(-0.05 * W, 0.8 * H);
  u.uCutB.value.set(1.05 * W, 0.16 * H);
  const draw = smooth(CUT.draw[0], CUT.draw[1], sCam);
  const split = ease(clamp((sCam - CUT.split[0]) / (CUT.split[1] - CUT.split[0])));
  u.uCut.value.set(draw, split);
  if (draw > 0.02 && lastDraw <= 0.02) SND.cut(); // only going forward, as the blade starts
  lastDraw = draw;
  SND.update(smooth(CUT.split[0], CUT.split[1], sCam));
  const dusk = split > 0.55;
  if (dusk !== duskClass) { duskClass = dusk; root.classList.toggle('dusk', dusk); }

  // the sky chapter: a brush goes down him and turns him into ink, then back
  const down = smooth(INK.down[0], INK.down[1], sCam), up = smooth(INK.up[0], INK.up[1], sCam);
  const f = S.fig.uniforms;
  f.uInkHold.value = down > 0 && up < 1 ? 1 : 0;
  f.uInkAll.value = up > 0 ? -0.15 * H + (1 - up) * 1.35 * H : -0.15 * H + down * 1.35 * H;
  f.uSun.value = smooth(8.2, 9.8, sCam);

  // motes
  const mc = at(960, 560);
  S.motes.uniforms.uOrbit.value = turns;
  S.motes.uniforms.uCenter.value.set(mc.x, mc.y, pxPerUnit * 0.593);
  S.motes.uniforms.uDusk.value = smooth(6.3, 7.0, sCam);

  // ink in water under the hand (desktops only)
  if (!lite) {
    const mx = hand.x - hand.px, my = hand.y - hand.py;
    const sp = Math.hypot(mx, my) / Math.max(dt, 1 / 240);
    hand.vx = damp(hand.vx, mx / Math.max(dt, 1 / 240), 12, dt); hand.vy = damp(hand.vy, my / Math.max(dt, 1 / 240), 12, dt);
    // even a slow hand leaves a visible drop; a quick one a fuller cloud
    const str = hand.inside && sp > 15 ? (0.35 + 0.65 * clamp(sp / 1400)) * 0.12 * Math.min(1, dt * 60) : 0;
    S.wash({ x: hand.px, y: hand.py }, { x: hand.x, y: hand.y }, { x: hand.vx, y: hand.vy }, str, dt);
    hand.px = hand.x; hand.py = hand.y;
  }

  // the five rings in the bar
  const ring = Object.values(CH).filter((ch) => sCam > ch.s - 0.6).length;
  if (ring !== ringOn) { ringOn = ring; ringDots.forEach((b, j) => b.classList.toggle('on', j < ring)); }

  // copy rides with the page; each line clears as its plate goes
  for (const el of sections) {
    const kk = el.dataset.k as keyof typeof AT;
    const d = sCam - AT[kk];
    el.style.setProperty('--d', d.toFixed(4));
  }

  S.render();
}

type THREE_Vec4 = { set: (a: number, b: number, c: number, d: number) => unknown };

// ---------------------------------------------------------------- boot
async function boot() {
  layout();
  addEventListener('resize', layout);
  // him: the mesh (lighter on phones) and three textures; the counter follows the bytes
  const mbase = base + 'model/';
  let got = 0; const want = lite ? 2.6e6 : 5.6e6;
  const tick = setInterval(() => { const p = Math.min(1, got / want); veilCount.textContent = String(Math.round(p * 99)); veil.style.setProperty('--p', String(p)); }, 80);
  const L = new THREE.TextureLoader();
  const tex = (f: string) => L.loadAsync(mbase + f);
  const [geo, color, normal, rough] = await Promise.all([
    loadModel(mbase + (lite ? 'lo' : 'hi') + '.bin', (n) => { got = n; }),
    tex('color.webp'), tex('normal.webp'), tex('mr.webp'),
    S.load(base),
    document.fonts.load('800 40px "Shippori Mincho B1"'),
    document.fonts.load('900 40px "Noto Serif JP"'),
    document.fonts.ready,
  ]);
  S.setModel(geo, color, normal, rough);
  drawWord();
  S.warm();
  requestAnimationFrame(frame);
  await new Promise((r) => setTimeout(r, 120));
  clearInterval(tick);
  veilCount.textContent = '100';
  root.classList.add('ready');
}
boot();

// debug: jump to a scroll position in screens, ?s=4.3
if (query.has('s')) addEventListener('load', () => setTimeout(() => lenis.scrollTo(Number(query.get('s')) * H, { immediate: true }), 400));
// for scripted checks: jump there and snap the eased camera too
(window as unknown as { musashi: unknown }).musashi = {
  lenis, S,
  // GPU cost of one full frame (ms), measured with a 1px readback after each render
  bench: (n = 60) => {
    const gl = S.r.getContext(); const px = new Uint8Array(4);
    S.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t = performance.now();
    for (let i = 0; i < n; i++) { S.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    return (performance.now() - t) / n;
  },
  go: (s: number) => { lenis.scrollTo(s * H, { immediate: true, force: true }); scrollS = s; sCam = s; Object.assign(camS, camAt(s)); },
};
