// DECK: a wall of twelve boards. The one in front of you lifts, tilts and flips
// over to show its graphic; the wall slides one board per scroll notch, drag or
// arrow; its name rolls up huge along the bottom edge and a sticker slaps on
// under it. Open it and the board's own outline floods the screen in its colour
// while it spins once and lands across its own title, like a poster.
//
// Everything hangs on a few numbers: `s` (where the wall is, in boards; the ring
// holds every board twice so it loops on any screen), `o` (0 = wall, 1 = room),
// `intro`, and the pointer.
import * as THREE from 'three';
import { decks, SERIES, WIDTHS, CREAM, INK } from './data';
import { boardGeometry, topCanvas, bottomCanvas, edgeCanvas, shadowCanvas, luminance, W, L } from './board';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}deck/`;
const $ = <T extends Element>(q: string) => document.querySelector(q) as T;
const lite = matchMedia('(pointer: coarse), (max-width: 760px)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]deck|public[\\/]deck)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/deck/');
  if (!mine) { console.info('[deck] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

const N = decks.length;
const R = N * 2;            // the ring: every board twice
const SLOT = 0.93;          // board to board on the wall
const EXTRA = 0.44;         // the gap that opens around the chosen one
const FOV = 22;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mod = (n: number, m: number) => ((n % m) + m) % m;
const wrap = (d: number) => mod(d + R / 2, R) - R / 2;

// ------------------------------------------------------------------ scene --
const canvas = $<HTMLCanvasElement>('canvas.wall');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.6 : 2));
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 80);
// Calibrated so a board facing the camera shows its print at its true colour.
scene.add(new THREE.AmbientLight(0xffffff, 1.36));
const key = new THREE.DirectionalLight(0xfff4e8, 1.9);
key.position.set(-5, 7, 10);
scene.add(key);

const geo = boardGeometry(lite);
const shadowTex = new THREE.CanvasTexture(shadowCanvas());
const shadowGeo = new THREE.PlaneGeometry(W * 1.5, L * (561 / 497));
const maxAniso = renderer.capabilities.getMaxAnisotropy();

interface Item { g: THREE.Group; shadow: THREE.Mesh; shadowMat: THREE.MeshBasicMaterial; deck: number; hover: number; sx: number; sy: number; sw: number; sh: number; sr: number }
const items: Item[] = [];

const tex = (c: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, maxAniso);
  return t;
};
const loadImage = (src: string) => new Promise<HTMLImageElement>((res, rej) => {
  const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = rej; im.src = src;
});

async function build() {
  await Promise.all([document.fonts.load('40px "Bowlby One"'), document.fonts.load('20px "Space Mono"')]);
  const arts = await Promise.all(decks.map((d) => loadImage(`${base}art/${d.id}${lite ? '-lite' : ''}.webp`)));
  decks.forEach((d, n) => {
    const top = new THREE.MeshStandardMaterial({ map: tex(topCanvas(d, n, lite ? 256 : 512)), roughness: 0.72 });
    const bottom = new THREE.MeshStandardMaterial({ map: tex(bottomCanvas(arts[n])), roughness: 0.45 });
    const edge = new THREE.MeshStandardMaterial({ map: tex(edgeCanvas(d)), roughness: 0.8 });
    for (const copy of [0, 1]) {
      const g = new THREE.Group();
      g.rotation.order = 'ZYX';
      g.add(new THREE.Mesh(geo.top, top), new THREE.Mesh(geo.bottom, bottom), new THREE.Mesh(geo.edge, edge));
      const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, color: 0x5a4527, transparent: true, opacity: 0.22, depthWrite: false });
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.renderOrder = -1;
      scene.add(shadow, g);
      items[copy * N + n] = { g, shadow, shadowMat, deck: n, hover: 0, sx: 0, sy: 0, sw: 0, sh: 0, sr: 0 };
    }
  });
}

// ----------------------------------------------------------------- layout --
let vw = 1, vh = 1, viewH = 1, viewW = 1, dist = 1, portrait = false, lookY = 0;
function resize() {
  vw = innerWidth; vh = innerHeight;
  renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh;
  portrait = vw / vh < 0.8;
  viewH = L / (portrait ? 0.38 : 0.46);
  viewW = viewH * camera.aspect;
  dist = viewH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  lookY = (portrait ? -0.1 : -0.09) * viewH;   // the row hangs at 40-41% of the height
  camera.position.set(0, lookY + 0.13 * viewH, dist);
  camera.lookAt(0, lookY, 0);
  camera.updateProjectionMatrix();
  placeTabs();
  if (st.shown >= 0) refitGiant();
}
/** Screen pixels per world unit at depth z. */
const ppu = (z: number) => vh / (2 * (dist - z) * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));

// ------------------------------------------------------------------ state --
type Mode = 'boot' | 'wall' | 'opening' | 'room' | 'closing';
const st = {
  mode: 'boot' as Mode,
  t: 0, s: 0, v: 0,          // target and current wall position (boards), speed
  intro: 0,
  o: 0,                      // 0 wall .. 1 room
  sel: 0,                    // ring index of the board being opened
  shown: -1,                 // deck index on the label
  mx: -1, my: -1, lx: 0, ly: 0, px: 0, py: 0,   // pointer in px, and -1..1 (eased)
  spin: 0, spinV: 0,
  drag: null as null | { x0: number; y0: number; t0: number; moved: boolean; lastX: number; lastT: number; vel: number; spin: boolean },
};

interface Pose { x: number; y: number; z: number; sc: number; rx: number; ry: number; rz: number; lift: number }
const pose = (): Pose => ({ x: 0, y: 0, z: 0, sc: 1, rx: 0, ry: 0, rz: 0, lift: 0 });

/** Where ring item k hangs on the wall, given the wall position s. */
function wallPose(k: number, s: number, p: Pose, it?: Item) {
  const d = wrap(k - s), ad = Math.abs(d);
  const a = clamp(1 - ad);
  const lift = smooth(a);
  const turn = Math.sign(d) * smooth(clamp(ad));
  p.x = d * SLOT + EXTRA * clamp(d, -1, 1);
  p.y = 0.05 * lift;
  p.z = 0.5 * lift;
  p.sc = 1 + 0.035 * lift;
  p.rx = 0;
  p.ry = Math.PI * (1 - turn);
  p.rz = -0.12 * lift;
  p.lift = lift;
  // the chosen board leans toward the pointer
  p.ry += st.lx * 0.2 * lift;
  p.rx -= st.ly * 0.1 * lift;
  if (it) { p.z += 0.16 * it.hover; p.y += 0.06 * it.hover; }
  // arrival: boards rise into place from below, the middle one turns over last
  if (st.intro < 1) {
    const q = outCubic(clamp(st.intro * 1.5 - ad * 0.05));
    p.y -= (1 - q) * viewH * 0.85;
    p.rz += (1 - q) * 0.25 * (d >= 0 ? -1 : 1);
    const f = smooth(clamp((st.intro - 0.5) / 0.5));
    p.ry = lerp(0, p.ry > Math.PI * 1.5 ? p.ry - 2 * Math.PI : p.ry, f); p.z *= f; p.sc = lerp(1, p.sc, f); p.rz = lerp(0, p.rz, f) + (1 - q) * 0.25 * (d >= 0 ? -1 : 1);
  }
  return p;
}

/** The board in its room: a poster, the board laid diagonally across its own title. */
function roomPose(p: Pose) {
  if (portrait) {
    const sp = (1.3 * viewW) / L;
    p.x = 0; p.y = lookY + 0.12 * viewH; p.z = 0; p.sc = sp; p.rz = -1.1;
  } else {
    const sp = (1.42 * viewH) / L;
    p.x = viewW * 0.13; p.y = lookY; p.z = 0; p.sc = sp; p.rz = -0.42;
  }
  p.rx = -st.ly * 0.08; p.ry = Math.PI + st.lx * 0.22; p.lift = 1;
  return p;
}

// ------------------------------------------------------------------ the DOM --
const body = document.body;
const card = $<HTMLDivElement>('.card');
const giant = $<HTMLElement>('.giant');
const headline = $<HTMLElement>('.headline');
const sticker = $<HTMLElement>('.sticker');
const sIn = sticker.querySelector<HTMLElement>('.s-in')!;
const countEl = $<HTMLElement>('.count b');
const tabsEl = $<HTMLElement>('.tabs');
const cursor = $<HTMLDivElement>('.cursor');
const cursorText = cursor.querySelector('span')!;

const pill = document.createElement('i'); pill.className = 'pill'; tabsEl.append(pill);
const tabs = SERIES.map((s) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = `<span>${s}<i>${decks.filter((d) => d.series === s).length}</i></span>`;
  b.addEventListener('click', () => goSeries(s));
  tabsEl.append(b);
  return b;
});
function placeTabs() {
  const on = tabs.find((b) => b.classList.contains('on')) ?? tabs[0];
  pill.style.width = `${on.offsetWidth}px`;
  pill.style.transform = `translateX(${on.offsetLeft}px)`;
}

// Type is fitted by measuring Bowlby One on a canvas (letter-spacing included).
const meas = document.createElement('canvas').getContext('2d')!;
const em = (t: string, track: number) => { meas.font = '100px "Bowlby One"'; return (meas.measureText(t).width + track * 100 * (t.length - 1)) / 100; };

/** The giant name along the bottom edge: one line, or a word per line on a phone. */
function giantFit(name: string) {
  let lines = [name];
  let size = Math.min(vh * 0.235, (vw * 0.93) / em(name, -0.025));
  if (portrait && size < vh * 0.085) {
    lines = name.split(' ');
    size = Math.min(vh * 0.15, (vw * 0.9) / Math.max(...lines.map((l) => em(l, -0.025))));
  }
  return { lines, size };
}
function refitGiant() {
  const w = giant.lastElementChild as HTMLElement | null;
  if (w) w.style.fontSize = `${giantFit(decks[st.shown].name).size}px`;
}
function showGiant(n: number, first: boolean) {
  const { lines, size } = giantFit(decks[n].name);
  const w = document.createElement('div');
  w.className = 'w';
  w.style.fontSize = `${size}px`;
  w.innerHTML = lines.map((l) => `<span class="l">${[...l].map((ch) => `<span class="c">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('')}</span>`).join('');
  const old = [...giant.children] as HTMLElement[];
  giant.append(w);
  if (calm) { old.forEach((o) => o.remove()); return; }
  // the old name drops out of the bottom edge, the new one comes up through it
  old.forEach((o) => {
    const cs = [...o.querySelectorAll<HTMLElement>('.c')];
    cs.forEach((c, i) => c.animate([{ transform: 'none' }, { transform: 'translateY(1.25em)' }], { duration: 280, delay: i * 10, easing: 'cubic-bezier(.5,0,.9,.4)', fill: 'forwards' }));
    setTimeout(() => o.remove(), 300 + cs.length * 10);
  });
  [...w.querySelectorAll<HTMLElement>('.c')].forEach((c, i) => c.animate(
    [{ transform: 'translateY(1.25em) rotate(6deg)' }, { transform: 'none' }],
    { duration: 640, delay: (first ? 750 : 110) + i * 24, easing: 'cubic-bezier(.2,.85,.25,1)', fill: 'backwards' },
  ));
}

/** The sticker: slapped on under the board once it settles, peeled off as soon as the wall moves. */
let stickerDeck = -1, stickerOn = false, stickerAnim: Animation | null = null;
function slap(n: number) {
  const d = decks[n];
  sIn.style.setProperty('--st', d.top);
  sIn.style.setProperty('--sf', d.ink);
  sIn.querySelector('.s-no')!.textContent = `No. ${String(n + 1).padStart(2, '0')} \u2014 ${d.series} series`;
  sIn.querySelector('.s-by')!.textContent = `${d.medium} by ${d.artist}`;
  sIn.querySelector('.s-price')!.textContent = `${d.width}\u2033 \u00b7 \u20ac${d.price}`;
  stickerAnim?.cancel();
  stickerAnim = sIn.animate(
    [{ opacity: 0, transform: 'rotate(-17deg) scale(1.5)' }, { opacity: 1, transform: 'rotate(-3deg) scale(0.97)', offset: 0.7 }, { opacity: 1, transform: 'rotate(-4deg) scale(1)' }],
    { duration: calm ? 1 : 420, easing: 'cubic-bezier(.3,1.2,.4,1)', fill: 'forwards' },
  );
}
function peel() {
  stickerAnim?.cancel();
  stickerAnim = sIn.animate(
    [{ opacity: 1, transform: 'rotate(-4deg) scale(1)' }, { opacity: 0, transform: 'translateY(-10px) rotate(7deg) scale(0.92)' }],
    { duration: calm ? 1 : 170, easing: 'ease-in', fill: 'forwards' },
  );
}

function showLabel(n: number) {
  const d = decks[n];
  showGiant(n, st.shown < 0);
  countEl.textContent = String(n + 1).padStart(2, '0');
  tabs.forEach((b, i) => b.classList.toggle('on', SERIES[i] === d.series));
  placeTabs();
  st.shown = n;
}

// --------------------------------------------------------------- the room --
const room = $<HTMLElement>('.room');
const widths = room.querySelector<HTMLElement>('.widths')!;
const addBtn = room.querySelector<HTMLButtonElement>('.add')!;
const bag = $<HTMLButtonElement>('.bag');
let bagCount = 0;

function fillRoom(n: number) {
  const d = decks[n];
  const dark = luminance(d.top) < 0.5;
  const accent = luminance(d.top) > 0.55 ? '#1f3fd6' : '#f4b400';
  const rs = document.documentElement.style;
  rs.setProperty('--bg', d.top);
  rs.setProperty('--fg', dark ? CREAM : INK);
  rs.setProperty('--accent', accent);
  rs.setProperty('--afg', accent === '#1f3fd6' ? CREAM : INK);
  card.style.background = d.top;
  room.querySelector('.kick')!.innerHTML = `<i></i>${d.series} series — No. ${String(n + 1).padStart(2, '0')}`;
  const words = d.name.split(' ');
  const wide = Math.max(...words.map((w) => em(w, -0.03)));
  const size = portrait
    ? Math.min((vw * 0.88) / wide, (vh * 0.36) / (words.length * 0.84))
    : Math.min((vw * 0.6) / wide, (vh * 0.62) / (words.length * 0.84), vw * 0.19);
  headline.style.fontSize = `${size}px`;
  headline.innerHTML = words.map((w) => `<span><b>${w}</b></span>`).join('');
  room.querySelector('.by')!.innerHTML = `${d.medium} by <b>${d.artist}</b>`;
  room.querySelector('.line')!.textContent = d.line;
  widths.innerHTML = WIDTHS.map((w) => `<button type="button" role="radio" aria-checked="${w === d.width}">${w}″</button>`).join('');
  addBtn.querySelector('span')!.textContent = 'Add to bag';
  addBtn.querySelector('b')!.textContent = `€${d.price}`;
}
widths.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  widths.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
});
addBtn.addEventListener('click', () => {
  bagCount++;
  bag.querySelector('b')!.textContent = String(bagCount);
  bag.classList.remove('bump'); void bag.offsetWidth; bag.classList.add('bump');
  setTimeout(() => bag.classList.remove('bump'), 320);
  addBtn.querySelector('span')!.textContent = 'In the bag';
  setTimeout(() => { addBtn.querySelector('span')!.textContent = 'Add to bag'; }, 1600);
});

let tween: { from: number; to: number; t0: number; dur: number } | null = null;
function open() {
  if (st.mode !== 'wall') return;
  st.t = Math.round(st.t);
  st.sel = mod(Math.round(st.t), R);
  fillRoom(items[st.sel].deck);
  st.mode = 'opening'; st.spin = 0; st.spinV = 0;
  body.classList.add('open');
  room.setAttribute('aria-hidden', 'false');
  tween = { from: st.o, to: 1, t0: performance.now(), dur: calm ? 1 : 1500 };
}
function close() {
  if (st.mode !== 'room') return;
  st.mode = 'closing';
  body.classList.remove('shown');
  room.setAttribute('aria-hidden', 'true');
  st.spin = Math.round(st.spin / (2 * Math.PI)) * 2 * Math.PI + (mod(st.spin, 2 * Math.PI) > Math.PI / 2 && mod(st.spin, 2 * Math.PI) < 1.5 * Math.PI ? Math.PI : 0);
  tween = { from: st.o, to: 0, t0: performance.now() + (calm ? 0 : 180), dur: calm ? 1 : 1300 };
}
$<HTMLButtonElement>('.back').addEventListener('click', close);
$<HTMLAnchorElement>('.logo').addEventListener('click', (e) => { e.preventDefault(); close(); });

// ------------------------------------------------------------------ moving --
function step(n: number) {
  if (st.mode !== 'wall') return;
  st.t = Math.round(st.t) + n;
}
function goTo(k: number) { st.t = Math.round(st.t) + Math.round(wrap(k - Math.round(st.t))); }
function goSeries(s: string) {
  if (st.mode !== 'wall') return;
  const first = decks.findIndex((d) => d.series === s);
  const cur = Math.round(st.t);
  const best = [first, first + N].map((k) => Math.round(wrap(k - cur))).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  st.t = cur + best;
}
$<HTMLButtonElement>('.pager .prev').addEventListener('click', () => step(-1));
$<HTMLButtonElement>('.pager .next').addEventListener('click', () => step(1));

let wheelAcc = 0, wheelLock = 0, wheelLast = 0;
addEventListener('wheel', (e) => {
  e.preventDefault();
  if (st.mode !== 'wall') return;
  const now = performance.now();
  if (now - wheelLast > 220) wheelAcc = 0;
  wheelLast = now;
  if (now < wheelLock) return;
  const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 33 : 1);
  wheelAcc += d;
  if (Math.abs(wheelAcc) > 28) { step(Math.sign(wheelAcc)); wheelAcc = 0; wheelLock = now + 300; }
}, { passive: false });

addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') step(1);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') step(-1);
  else if (e.key === 'Enter' && st.mode === 'wall' && !(e.target as HTMLElement).closest('button, a')) open();
  else if (e.key === 'Escape') close();
});

/** Which ring item is under the pointer (the screen rects are written every frame). */
function hit(x: number, y: number) {
  let best = -1, bz = -Infinity;
  items.forEach((it, k) => {
    if (!it.g.visible) return;
    const dx = x - it.sx, dy = y - it.sy, c = Math.cos(it.sr), s = Math.sin(it.sr);
    const u = dx * c - dy * s, v = dx * s + dy * c;
    if (Math.abs(u) < it.sw / 2 && Math.abs(v) < it.sh / 2 && it.g.position.z > bz) { best = k; bz = it.g.position.z; }
  });
  return best;
}
const selIndex = () => (st.mode === 'wall' ? mod(Math.round(st.s), R) : st.sel);

addEventListener('pointerdown', (e) => {
  if ((e.target as HTMLElement).closest('button, a') || st.mode === 'boot') return;
  const onBoard = hit(e.clientX, e.clientY);
  if (st.mode === 'room' && onBoard !== st.sel) return;
  if (st.mode !== 'wall' && st.mode !== 'room') return;
  st.drag = { x0: e.clientX, y0: e.clientY, t0: st.t, moved: false, lastX: e.clientX, lastT: performance.now(), vel: 0, spin: st.mode === 'room' };
  st.mx = e.clientX; st.my = e.clientY;
});
addEventListener('pointermove', (e) => {
  st.mx = e.clientX; st.my = e.clientY;
  const g = st.drag;
  if (!g) return;
  const dx = e.clientX - g.x0;
  if (!g.moved && Math.abs(dx) > 6) g.moved = true;
  const now = performance.now(), dt = Math.max(1, now - g.lastT);
  const ddx = e.clientX - g.lastX;
  g.lastX = e.clientX; g.lastT = now;
  if (!g.moved) return;
  if (g.spin) {
    st.spin += ddx * 0.011;
    st.spinV = lerp(st.spinV, (ddx * 0.011 * 1000) / dt, 0.5);
  } else if (st.mode === 'wall') {
    const slotPx = (SLOT + EXTRA * 0.3) * ppu(0);
    st.t = g.t0 - dx / slotPx;
    g.vel = lerp(g.vel, (-ddx / slotPx) * 1000 / dt, 0.4);
  }
});
addEventListener('pointerup', (e) => {
  const g = st.drag;
  st.drag = null;
  if (!g) return;
  if (g.spin) return;
  if (st.mode !== 'wall') return;
  if (g.moved) { st.t = Math.round(st.t + clamp(g.vel * 0.18, -3, 3)); return; }
  const k = hit(e.clientX, e.clientY);
  if (k < 0) return;
  if (k === selIndex() && Math.abs(st.s - st.t) < 0.25) open(); else goTo(k);
});
addEventListener('pointercancel', () => { if (st.drag && !st.drag.spin) st.t = Math.round(st.t); st.drag = null; });
addEventListener('resize', resize);

// ------------------------------------------------------------------ frame --
const P = pose(), Q = pose();
const v3 = new THREE.Vector3();
let last = performance.now();
let cursorX = -100, cursorY = -100, cursorState = '';
let roomDark = false;

function setCard(o: number, from: { x: number; y: number; w: number; h: number; r: number }) {
  if (o <= 0.001) { card.style.visibility = 'hidden'; return; }
  // The board's own outline grows until it covers the screen: it stays a
  // stadium (radius = half its width), and ends wide enough that the corners
  // of the screen sit inside its straight part.
  const c = inOut(clamp(o / 0.62));
  const W2 = vw * 1.5, H2 = vh + vw * 1.6;
  const w = lerp(from.w, W2, c), h = lerp(from.h, H2, c);
  const x = lerp(from.x, vw / 2, c), y = lerp(from.y, vh / 2, c);
  const rot = lerp(from.r, 0, c) + Math.sin(c * Math.PI) * 9;
  const rad = Math.min(w, h) / 2;
  card.style.visibility = 'visible';
  card.style.width = `${w}px`; card.style.height = `${h}px`;
  card.style.borderRadius = `${rad}px`;
  card.style.transform = `translate(${x - w / 2}px, ${y - h / 2}px) rotate(${rot}deg)`;
}

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // the wall glides to its target (critically damped)
  if (st.drag && !st.drag.spin && st.drag.moved) { st.s = lerp(st.s, st.t, 1 - Math.exp(-dt * 22)); st.v = 0; }
  else {
    const k = 120, c = 2 * Math.sqrt(k);
    st.v += (k * (st.t - st.s) - c * st.v) * dt;
    st.s += st.v * dt;
  }
  if (st.mode !== 'boot' && st.intro < 1) st.intro = calm ? 1 : Math.min(1, st.intro + dt / 1.4);

  // open / close
  if (tween && now >= tween.t0) {
    const q = clamp((now - tween.t0) / tween.dur);
    st.o = lerp(tween.from, tween.to, q);
    if (tween.to === 1 && st.o > 0.55 && !body.classList.contains('shown')) body.classList.add('shown');
    if (q >= 1) {
      tween = null;
      if (st.mode === 'opening') st.mode = 'room';
      else if (st.mode === 'closing') { st.mode = 'wall'; body.classList.remove('open'); st.spin = 0; }
    }
  }
  const dark = st.o > 0.35 && luminance(decks[items[st.sel]?.deck ?? 0].top) < 0.5;
  if (dark !== roomDark) { roomDark = dark; body.classList.toggle('room-dark', dark); }

  // pointer, eased, -1..1 from the centre
  const tx = st.mx < 0 ? 0 : (st.mx / vw) * 2 - 1, ty = st.my < 0 ? 0 : (st.my / vh) * 2 - 1;
  st.lx = lerp(st.lx, tx, 1 - Math.exp(-dt * 4));
  st.ly = lerp(st.ly, ty, 1 - Math.exp(-dt * 4));

  // turning the board in its room
  if (st.mode === 'room' && !(st.drag && st.drag.spin)) {
    st.spin += st.spinV * dt;
    st.spinV *= Math.exp(-dt * 3.2);
    if (Math.abs(st.spinV) < 2.2) {
      const target = Math.round(st.spin / Math.PI) * Math.PI;
      st.spin = lerp(st.spin, target, 1 - Math.exp(-dt * 6));
    }
  }

  // which board is in front
  const cur = mod(Math.round(st.s), R);
  if (items.length && st.mode === 'wall' && items[cur].deck !== st.shown) {
    showLabel(items[cur].deck);
  }

  // hover
  const over = st.mx >= 0 && !st.drag ? hit(st.mx, st.my) : -1;
  const ppu0 = ppu(0);

  const fromRect = { x: 0, y: 0, w: 0, h: 0, r: 0 };
  items.forEach((it, k) => {
    const isSel = k === st.sel && st.mode !== 'wall';
    it.hover = lerp(it.hover, st.mode === 'wall' && k === over && k !== cur ? 1 : 0, 1 - Math.exp(-dt * 10));
    wallPose(k, st.mode === 'wall' ? st.s : st.sel, P, it);
    if (isSel) {
      // card starts exactly behind the board as it hangs on the wall
      v3.set(P.x, P.y, P.z).project(camera);
      fromRect.x = (v3.x * 0.5 + 0.5) * vw; fromRect.y = (-v3.y * 0.5 + 0.5) * vh;
      fromRect.w = W * P.sc * ppu(P.z); fromRect.h = L * P.sc * ppu(P.z); fromRect.r = -THREE.MathUtils.radToDeg(P.rz);
      roomPose(Q);
      const q = inOut(clamp((st.o - 0.04) / 0.96));
      P.x = lerp(P.x, Q.x, q); P.y = lerp(P.y, Q.y, q);
      P.z = lerp(P.z, Q.z, q) + Math.sin(q * Math.PI) * 1.6;
      P.sc = lerp(P.sc, Q.sc, q);
      P.rz = lerp(P.rz, Q.rz, q);
      P.rx = lerp(P.rx, Q.rx, q);
      P.ry = lerp(P.ry, Q.ry, q) + q * 2 * Math.PI + st.spin * q;
    } else if (st.o > 0) {
      // the rest of the wall drops off, nearest boards first, as if knocked loose
      const d = wrap(k - st.sel), ad = Math.abs(d);
      const f = clamp(st.o * 2.2 - ad * 0.07);
      const fall = f * f * f;
      P.y -= fall * viewH * 1.15;
      P.x += Math.sign(d) * fall * (0.4 + ad * 0.05);
      P.rz += Math.sign(d) * -0.5 * fall * (1 + (k % 3) * 0.3);
    }
    const g = it.g;
    g.position.set(P.x, P.y, P.z);
    g.rotation.set(P.rx, P.ry, P.rz);
    g.scale.setScalar(P.sc);
    g.visible = Math.abs(P.x) < viewW * 0.5 + 2 * P.sc;
    // shadow on the wall behind
    const lift = isSel ? Math.max(P.lift, st.o) : P.lift;
    it.shadow.visible = g.visible;
    it.shadow.position.set(P.x + 0.06 + 0.14 * lift, P.y - 0.1 - 0.16 * lift, -0.55);
    it.shadow.rotation.z = P.rz;
    it.shadow.scale.set(P.sc * Math.max(0.08, Math.abs(Math.cos(P.ry))) * (1 + 0.05 * lift), P.sc * (1 + 0.04 * lift), 1);
    it.shadowMat.opacity = (0.2 - 0.07 * lift) * (isSel ? 1 - clamp(st.o * 3) : 1) * smooth(clamp(st.intro * 1.6 - 0.3));
    // its rect on screen, for the pointer
    v3.set(P.x, P.y, P.z).project(camera);
    const s = ppu(P.z) / ppu0;
    it.sx = (v3.x * 0.5 + 0.5) * vw; it.sy = (-v3.y * 0.5 + 0.5) * vh;
    it.sw = W * P.sc * ppu0 * s * Math.max(0.15, Math.abs(Math.cos(P.ry))); it.sh = L * P.sc * ppu0 * s; it.sr = P.rz;
  });
  if (st.mode !== 'wall' || st.o > 0) setCard(st.o, fromRect); else card.style.visibility = 'hidden';

  // the sticker, at the foot of the board in front
  if (items.length) {
    const it = items[st.mode === 'wall' ? cur : st.sel];
    const settled = st.mode === 'wall' && st.intro > 0.92 && Math.abs(st.t - st.s) < 0.04 && Math.abs(st.v) < 0.35 && !(st.drag && st.drag.moved);
    if (stickerOn && st.mode === 'wall' && (!settled || it.deck !== stickerDeck)) { peel(); stickerOn = false; }
    if (!stickerOn && settled) { stickerDeck = it.deck; slap(stickerDeck); stickerOn = true; }
    if (st.mode === 'wall') {
      const bx = it.sx + Math.sin(it.sr) * it.sh / 2, by = it.sy + Math.cos(it.sr) * it.sh / 2;
      sticker.style.transform = `translate(${bx + it.sw * 0.12}px, ${by - it.sh * 0.07}px)`;
    }
  }

  // cursor
  let state = '';
  if (st.mode === 'wall' && over >= 0) state = over === cur ? 'open' : 'go';
  if (st.mode === 'room' && (over === st.sel || (st.drag && st.drag.spin))) state = 'turn';
  if (state !== cursorState) {
    cursor.classList.toggle('open', state === 'open');
    cursor.classList.toggle('turn', state === 'turn');
    cursor.classList.toggle('go', state === 'go');
    cursorText.firstChild ? (cursorText.firstChild.textContent = state === 'open' ? 'OPEN' : state === 'turn' ? 'TURN' : '') : cursorText.append(state === 'open' ? 'OPEN' : state === 'turn' ? 'TURN' : '');
    cursorState = state;
  }
  cursor.classList.toggle('light', roomDark && !state);
  cursor.classList.toggle('hidden', st.mx < 0);
  cursorX = lerp(cursorX, st.mx, 1 - Math.exp(-dt * 22));
  cursorY = lerp(cursorY, st.my, 1 - Math.exp(-dt * 22));
  cursor.style.transform = `translate(${cursorX}px, ${cursorY}px)`;

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------- start --
resize();
build().then(() => {
  resize();
  st.mode = 'wall';
  setTimeout(() => body.classList.remove('boot'), calm ? 0 : 750);
  requestAnimationFrame((t) => { last = t; frame(t); });
});
