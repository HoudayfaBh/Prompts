import '@fontsource-variable/literata/opsz.css';
import '@fontsource-variable/literata/opsz-italic.css';
import '@fontsource-variable/figtree/wght.css';
import './style.css';
import Lenis from 'lenis';
import * as THREE from 'three';
import { ARCHES, camera, clamp, layout, plates, smooth, type Layout } from './timeline';
import { World } from './world';
import { Flock } from './flock';
import { buildAtlas } from './pages';
import { Sound } from './sound';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const url = (k: string) => `${base}aurel/${k}${lite ? '-s' : ''}.webp`;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]aurel|public[\\/]aurel)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/aurel/');
  if (!mine) { console.info('[aurel] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

// ---------------------------------------------------------------- renderer
const canvas = $<HTMLCanvasElement>('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.autoClear = false;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the paintings are used as they are
const dpr = () => Math.min(devicePixelRatio || 1, lite ? 1.25 : 1.75);

async function bitmap(src: string) {
  const blob = await (await fetch(src)).blob();
  return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}
function tex(img: ImageBitmap | HTMLCanvasElement, mips = true) {
  const t = img instanceof HTMLCanvasElement ? new THREE.CanvasTexture(img) : new THREE.Texture(img);
  t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = mips;
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return t;
}

const names = ['dusk', 'dawn', 'night', 'pines', 'mist', 'arcade', 'arcade-mask', 'w-lemon', 'w-north', 'w-sand'] as const;
const keys: Record<(typeof names)[number], string> = { dusk: 'tDusk', dawn: 'tDawn', night: 'tNight', pines: 'tPines', mist: 'tMist', arcade: 'tArc', 'arcade-mask': 'tMask', 'w-lemon': 'tW0', 'w-north': 'tW1', 'w-sand': 'tW2' };

const veil = $('.veil');
const bitmaps = await Promise.all(names.map((n) => bitmap(url(n))));
const T: Record<string, THREE.Texture> = {};
names.forEach((n, i) => { T[keys[n]] = tex(bitmaps[i]); });
const atlas = await buildAtlas({ lemon: bitmaps[names.indexOf('w-lemon')], north: bitmaps[names.indexOf('w-north')] });
const pagesTex = tex(atlas);

// each world's light, thrown on the stone and the water
const WORLD_COL = [new THREE.Color(1.0, 0.82, 0.42), new THREE.Color(0.45, 0.95, 0.72), new THREE.Color(1.0, 0.62, 0.52)];
const world = new World(T, WORLD_COL);
world.u.uLite.value = lite ? 1 : 0;
const worldScene = new THREE.Scene(); worldScene.add(world.mesh);
const worldCam = new THREE.Camera();
const flock = new Flock(pagesTex, lite);

// ---------------------------------------------------------------- layout & scroll
// H is the canvas's own height: on a phone it stays the same whether the address bar shows or not
let W = innerWidth, H = canvas.clientHeight, L: Layout = layout(W / H), cam = camera(L);
const spacer = $('.spacer');
const doors = $$('.doors li');

function resize() {
  W = innerWidth; H = canvas.clientHeight;
  L = layout(W / H); cam = camera(L);
  renderer.setPixelRatio(dpr()); renderer.setSize(W, H, false);
  world.setLayout(L, W * dpr(), H * dpr());
  flock.resize(W / H, H * dpr());
  spacer.style.height = `${(cam.total + 1) * H}px`;
  // the door labels sit on the terrace under their arches
  const x0 = (L.asp - L.wArc) / 2;
  doors.forEach((li, i) => { const b = ARCHES[i]; li.style.left = `${(x0 + L.wArc * (b[0] + b[2]) / 2) * H}px`; li.style.width = `${L.wArc * (b[2] - b[0]) * H * (L.narrow ? 1.05 : 1.15)}px`; });
  document.documentElement.style.setProperty('--vh', `${H}px`);
}
resize();
addEventListener('resize', resize);

const lenis = touch || still ? null : new Lenis({ lerp: 0.08, wheelMultiplier: 0.85, anchors: false });
const goC = (C: number) => { const y = cam.sAt(C) * H; if (lenis) lenis.scrollTo(y, { duration: 2.4, force: true }); else scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' }); };
$$<HTMLAnchorElement>('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  const g = a.dataset.go!;
  goC(g === 'house' ? L.HOUSE_Y - 0.3 : g === 'list' ? L.ARC_FRAME : g === 'craft' ? L.CRAFT_Y - 0.3 : g === 'end' ? L.END : 0);
}));

// ---------------------------------------------------------------- text that rides the plates
type Rider = { el: HTMLElement; at: (C: number) => { y: number; o: number } };
const P0 = (C: number) => plates(L, C);
const enter = (y: number, h = 0.2) => smooth(1.02, 0.78, y) * smooth(-h - 0.05, 0.1, y);
const riders: Rider[] = [
  { el: $('[data-at="hero"]'), at: (C) => ({ y: -C * 0.55, o: 1 - smooth(0.22, 0.62, C) }) },
  { el: $('[data-at="hero-l"]'), at: (C) => ({ y: -C * 0.8, o: 1 - smooth(0.02, 0.2, C) }) },
  { el: $('[data-at="cue"]'), at: (C) => ({ y: -C * 0.8, o: 1 - smooth(0.02, 0.12, C) }) },
  { el: $('[data-at="house"]'), at: (C) => { const y = L.HOUSE_Y - C; return { y, o: enter(y, 0.45) }; } },
  { el: $('[data-at="list"]'), at: (C) => { const y = L.LIST_Y - C; return { y, o: enter(y, 0.16) }; } },
  { el: $('[data-at="doors"]'), at: (C) => { const y = P0(C).arcadeTop + L.hArc * 0.86; return { y, o: enter(y, 0.1) }; } },
  { el: $('[data-at="craft"]'), at: (C) => { const y = L.CRAFT_Y - C; return { y, o: enter(y, 0.5) }; } },
  // the last words ride the dawn (slowly) and arrive once the book has formed
  { el: $('[data-at="end"]'), at: (C) => { const y = (L.narrow ? 0.1 : 0.075) + (L.END - C) * 0.45; return { y, o: smooth(L.END - 0.32, L.END - 0.04, C) }; } },
  { el: $('[data-at="foot"]'), at: (C) => { const y = 0.945 + (L.END - C) * 0.45; return { y, o: smooth(L.END - 0.2, L.END - 0.02, C) }; } },
];
function placeText(C: number) {
  for (const r of riders) {
    const { y, o } = r.at(C);
    r.el.style.transform = `translate3d(0, ${(y * H).toFixed(1)}px, 0)`;
    r.el.style.opacity = o.toFixed(3);
    r.el.style.visibility = o < 0.005 ? 'hidden' : 'visible';
  }
}

// ---------------------------------------------------------------- pointer
const ptr = new THREE.Vector2(), ptrT = new THREE.Vector2();
let px = -1, py = -1, lastMove = 0, lastDrop = 0, dropX = 0, dropY = 0;
let doorHover = -1;
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  px = e.clientX / H; py = e.clientY / H; lastMove = performance.now();
  ptrT.set((e.clientX / W) * 2 - 1, (e.clientY / H) * 2 - 1);
});
document.addEventListener('pointerleave', () => { px = -1; });
doors.forEach((li, i) => { li.addEventListener('pointerenter', () => { doorHover = i; }); li.addEventListener('pointerleave', () => { doorHover = -1; }); });

function archAt(x: number, y: number, P: ReturnType<typeof plates>) {
  const x0 = (L.asp - L.wArc) / 2 + ptr.x * 0.022;
  for (let i = 0; i < 3; i++) {
    const b = ARCHES[i];
    const ax0 = x0 + b[0] * L.wArc, ax1 = x0 + b[2] * L.wArc, ay0 = P.arcadeTop + b[1] * L.hArc, ay1 = P.arcadeTop + b[3] * L.hArc;
    const r = (ax1 - ax0) / 2, cy = ay0 + r;
    if (x < ax0 || x > ax1 || y > ay1) continue;
    if (y >= cy || Math.hypot(x - (ax0 + r), y - cy) < r) return i;
  }
  return -1;
}

// ---------------------------------------------------------------- sound
const sound = new Sound(base);
const soundBtn = $<HTMLButtonElement>('.sound');
soundBtn.addEventListener('click', () => { const on = sound.toggle(); soundBtn.setAttribute('aria-pressed', String(on)); document.body.classList.toggle('sound-on', on); });

// ---------------------------------------------------------------- loop
const hov = [0, 0, 0];
const bookHov = new THREE.Vector2();
let last = performance.now(), t = 0, lastS = 0, sv = 0, idleDrop = 0;
const manual = query.has('manual');
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
  lenis?.raf(now);
  const S = scrollY / H;
  sv = damp(sv, (S - lastS) / Math.max(dt, 1e-3), 6, dt); lastS = S;
  const C = cam.cOf(S);
  const P = plates(L, C);
  const active = px >= 0 && now - lastMove < 4000;
  ptr.x = damp(ptr.x, active && !lite ? ptrT.x : 0, 3, dt); ptr.y = damp(ptr.y, active && !lite ? ptrT.y : 0, 3, dt);

  // doors
  const arcOn = P.arcadeTop < 1 && P.waterY > 0;
  const a = arcOn && active ? archAt(px, py, P) : -1;
  const want = doorHover >= 0 ? doorHover : a;
  for (let i = 0; i < 3; i++) hov[i] = damp(hov[i], want === i ? 1 : 0, 5, dt);
  doors.forEach((li, i) => li.classList.toggle('on', want === i));
  canvas.style.cursor = want >= 0 ? 'pointer' : '';

  // water: the hand stirs it, and now and then something touches it
  if (P.waterY < 1 && active && py > P.waterY + 0.01 && now - lastDrop > 70 && Math.hypot(px - dropX, py - dropY) > 0.012) {
    world.drop(px, py, P.Cw, t, 0.7); lastDrop = now; dropX = px; dropY = py;
  }
  if (P.waterY < 0.95 && P.mistTop > 0.3 && t > idleDrop) { world.drop(Math.random() * L.asp, Math.max(P.waterY, 0) + 0.15 + Math.random() * 0.7, P.Cw, t, 0.35); idleDrop = t + 1.6 + Math.random() * 2.5; }

  // the book
  const R = flock.bookRect;
  const onBook = active && flock.gather > 0.98 && px > R.x && px < R.x + R.w && py > R.y && py < R.y + R.h;
  bookHov.x = damp(bookHov.x, onBook ? clamp(((px - R.x) / R.w) * 2 - 1, -1, 1) : 0, 4, dt);
  flock.bookHover.copy(bookHov);

  flock.pointer = px >= 0 && flock.gather < 0.5 ? { x: px, y: py } : null; // a resting hand keeps holding a sheet
  const hour = C < 1.6 ? smooth(0.4, 1.6, C) : 1 + smooth(L.MIST_Y - 0.2, L.MIST_Y + L.hMist + 0.4, C);
  flock.light(hour);
  flock.update(L, C, t, dt, sv * (still ? 0 : 1), P.waterY);
  world.update(L, C, t, ptr, hov);

  renderer.clear();
  renderer.render(worldScene, worldCam);
  renderer.render(flock.scene, flock.camera);
  placeText(C);
  document.body.classList.toggle('dawn', P.mistTop + L.hMist * 1.45 < 0.1);
  sound.update(C, L, flock.n, hov, active && P.waterY < 1, Math.abs(sv));
  if (!manual) requestAnimationFrame(frame);
}

// Compile everything before showing the page.
renderer.compile(worldScene, worldCam); renderer.compile(flock.scene, flock.camera);
for (const t of [...Object.values(T), pagesTex]) renderer.initTexture(t);
frame(performance.now());
requestAnimationFrame(() => { veil.classList.add('gone'); document.body.classList.add('ready'); });

// debugging hooks for scripted checks
const gl = renderer.getContext(), px1 = new Uint8Array(4);
const perf = (n = 60) => { const t0 = performance.now(); for (let i = 0; i < n; i++) { frame(last + 16); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); } return (performance.now() - t0) / n; };
Object.assign(window, { __aurel: { step: (ms = 16) => frame(last + ms), cam: () => cam, L: () => L, goC, perf } });
