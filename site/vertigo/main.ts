// VERTIGO: the page. One number carries everything: the level `s` (0 = first
// work, 9 = last, 10 = the floor). Three more blend the camera: `w` out to the
// opening view, `e` into a screen, and the pointer.
import * as THREE from 'three';
import { World, N, G, frame, STEP_Y, STEP_U, DECK_Y, levelY, U_MIN, BAND } from './world';
import { works, archive, STILLS } from './data';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}vertigo/`;
const $ = <T extends Element>(q: string) => document.querySelector(q) as T;
const params = new URLSearchParams(location.search);
const lite = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.body.classList.toggle('lite', lite);
document.body.classList.toggle('bare', params.has('bare'));   // the picture alone, for looking at views

const canvas = $<HTMLCanvasElement>('canvas.well');
const world = new World(canvas, lite);
const cam = world.camera;

type Mode = 'wide' | 'focus' | 'project';
const st = {
  mode: 'wide' as Mode,  // wide = the opening view from the top of the well
  target: 0,             // level we are heading for
  s: 0, sA: 0, sV: 0,    // level, its first smoothing stage, its speed (levels per second)
  w: 1, wA: 1,           // 1 = opening view
  e: 0, eA: 0,           // 1 = inside the screen
  lx: 0, ly: 0, px: 0, py: 0,
  hot: -1,               // the work the pointer is on
  steps: 0,              // how many times the visitor has moved: the hint retires once they know
  power: 0, lit: 0,
  t: 0, open: -1, frozen: false,
  then: -1,              // a work to open on arrival ("next project")
  it: 0,                 // seconds into the opening shot; INTRO.end and over = settled
};

// ---------------------------------------------------------------- camera

type Pose = { p: [number, number, number]; l: [number, number, number]; fov: number };
const pose = { focus: {} as Pose, wide: {} as Pose, enter: {} as Pose, end: {} as Pose };
function layout() {
  const w = innerWidth, h = innerHeight, a = w / h;
  const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt((lite ? 2.3e6 : 5.2e6) / (w * h)));
  world.resize(w, h, dpr);
  const tall = a < 0.9;
  const fov = tall ? 58 : a < 1.35 ? 52 : 46;
  const half = Math.tan((fov * Math.PI) / 360);
  // far enough back for the screen to take about half the window's width (most of it on a phone)
  const share = tall ? 0.96 : a < 1.35 ? 0.74 : 0.55;
  const z = Math.min(58, G.FW / share / (2 * half * a));
  pose.focus = tall
    ? { p: [0.4, 3.6, z], l: [0.2, -4, 0], fov }
    : { p: [-9.5, 1.8, z], l: [4.6, -1.4, 0], fov };
  pose.wide = tall
    ? { p: [3, 30, 60], l: [1, -24, 0], fov: 74 }
    : { p: [-10, 16, 56], l: [6, -17, 0], fov: 58 };
  const fit = Math.min(G.FH / (2 * half), G.FW / (2 * half * a));
  const top = G.FH / 2 - fit * half;             // top edges together, as the opened film is laid out
  pose.enter = { p: [0, top, fit], l: [0, top, 0], fov };
  pose.end = tall
    ? { p: [3, DECK_Y + 1.3, 32], l: [0, 0, 0], fov: 78 }
    : { p: [-7, DECK_Y + 1.1, 29], l: [0, 0, 0], fov: 70 };
  // views can be tried from the address bar: ?wp=x,y,z&wl=x,y,z&wf=fov (wide), fp/fl/ff (focus), ep/ef (floor)
  const nums = (k: string) => params.get(k)?.split(',').map(Number) as [number, number, number] | undefined;
  for (const [key, po] of [['w', pose.wide], ['f', pose.focus], ['e', pose.end]] as const) {
    po.p = nums(`${key}p`) ?? po.p; po.l = nums(`${key}l`) ?? po.l; po.fov = +(params.get(`${key}f`) ?? po.fov);
  }
}

const M = new THREE.Matrix4(), P = new THREE.Vector3(), L = new THREE.Vector3(), E = new THREE.Vector3();

// ---- the opening shot: a vertigo shot. High above the well, looking straight down, the camera drops while the
// lens widens at the same rate, so the top ring keeps its size and the coil below stretches away into the dark,
// turning. Then it tilts up and glides down into the first view. The coil lights from the top, chasing down.
const INTRO = { zoom: 1.55, from: 1.0, end: 3.25, text: 1.25, d0: 150, d1: 34, ring: 40, spin: -1.5 };
const Y_RING = -G.PITCH * U_MIN + BAND / 2;          // the top edge of the ribbon
const IQ = new THREE.Quaternion(), HQ = new THREE.Quaternion(), IM = new THREE.Matrix4(), HP = new THREE.Vector3();
const IX = new THREE.Vector3(), IY = new THREE.Vector3(), IZ = new THREE.Vector3(0, 1, 0);
const sine = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * sat(x));
const quint = (x: number) => { const t = sat(x); return t * t * t * (t * (t * 6 - 15) + 10); };
const cubicOut = (x: number) => 1 - Math.pow(1 - sat(x), 3);
let introDone = 0;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sat = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function aim() {
  const { focus, wide, enter, end } = pose;
  const { s, w, e } = st;
  const q = smooth(N - 1, N, s);                 // sinking to the floor
  frame(s, M);
  let fov = mix(focus.fov, wide.fov, w);
  P.set(mix(focus.p[0], wide.p[0], w), mix(focus.p[1], wide.p[1], w), mix(focus.p[2], wide.p[2], w));
  L.set(mix(focus.l[0], wide.l[0], w), mix(focus.l[1], wide.l[1], w), mix(focus.l[2], wide.l[2], w));
  // into the screen: the camera travels first, the frame squares up late
  const eg = e * e * (3 - 2 * e);
  P.set(mix(P.x, enter.p[0], eg), mix(P.y, enter.p[1], eg), mix(P.z, enter.p[2], eg));
  L.lerp(E.set(enter.l[0], enter.l[1], enter.l[2]), smooth(0.1, 0.9, e));
  // the floor: stand beside the man and look up the whole shaft
  P.set(mix(P.x, end.p[0], q), mix(P.y, end.p[1], q), mix(P.z, end.p[2], q));
  fov = mix(fov, end.fov, q);
  P.applyMatrix4(M); L.applyMatrix4(M);
  if (q > 0) L.lerp(E.set(P.x * 0.12, levelY(s) + 150, P.z * 0.12), q * q * (3 - 2 * q));
  // a slow breath, so a resting view is never a still
  const br = calm ? 0 : 1 - e;
  P.y += Math.sin(st.t * 0.42) * 0.16 * br;
  cam.position.copy(P);
  cam.up.set(0, 1, 0);
  cam.lookAt(L);
  // the pointer turns the head: down into the shaft, up to the light
  const reach = (1 - e) * (1 - q * 0.6);
  cam.rotateY(-st.lx * (0.07 + 0.06 * w) * reach);
  cam.rotateX(-st.ly * (0.15 + 0.07 * w) * reach);
  cam.translateX(st.lx * 0.9 * reach);
  cam.fov = fov;
  // the opening shot, laid over the view it ends on
  let focusAt = -1;
  if (st.it < INTRO.end) {
    const t = st.it, a = sine(t / INTRO.zoom), b = quint((t - INTRO.from) / (INTRO.end - INTRO.from));
    const d = mix(INTRO.d0, INTRO.d1, a);
    const wide = Math.min(1, Math.sqrt(cam.aspect));
    const iFov = Math.min(118, (2 * Math.atan(INTRO.ring / (d * wide)) * 180) / Math.PI);
    // straight down, with the top of the picture towards where the first view will look
    IY.set(L.x - P.x, 0, L.z - P.z).normalize();
    IX.crossVectors(IY, IZ);
    IQ.setFromRotationMatrix(IM.makeBasis(IX, IY, IZ));
    IQ.multiply(HQ.setFromAxisAngle(IZ.set(0, 0, 1), INTRO.spin * (1 - cubicOut(t / INTRO.end))));
    IZ.set(0, 1, 0);
    HQ.copy(cam.quaternion); HP.copy(cam.position);
    cam.position.set(0, Y_RING + d, 0).lerp(HP, b);
    cam.quaternion.copy(IQ).slerp(HQ, b);
    cam.fov = mix(iFov, fov, b);
    focusAt = mix(d + 10, -1, b);
    world.setIntro(b);
  } else if (introDone < 1) { introDone = 1; world.setIntro(1); }
  cam.updateProjectionMatrix();
  // what is sharp: the ribbon in front of you; from the top of the well, the first work
  world.shared.uFocus.value = focusAt > 0 ? focusAt : mix(pose.focus.p[2], Math.hypot(pose.wide.p[1], pose.wide.p[2]), w);
  world.shared.uBlur.value = mix(1, 0.6, w) * (1 - q * 0.6);
  // the small screens step back once you stand in front of a work; from the top, and on the way, they are the picture
  world.shared.uWall.value = mix(mix(0.5, 0.74, sat(Math.abs(st.sV) * 1.4)), +(params.get('wall') ?? 0.84), Math.max(w, q));
}

// ---------------------------------------------------------------- the page around it

const ui = {
  plate: $<HTMLElement>('.plate'),
  index: $<HTMLElement>('.index ol'),
  gauge: $<HTMLElement>('.index .gauge b'),
  tag: $<HTMLElement>('.tag'),
  tagText: $<HTMLElement>('.tag span'),
  project: $<HTMLElement>('.project'),
  film: $<HTMLElement>('.project .film'),
  poster: $<HTMLImageElement>('.project .film img'),
  sheet: $<HTMLElement>('.project .sheet'),
  loader: $<HTMLElement>('.loader'),
  bar: $<HTMLElement>('.loader b'),
};
const body = document.body;
const two = (n: number) => String(n).padStart(2, '0');
const items: HTMLElement[] = [];
const rows: HTMLButtonElement[] = [];
works.forEach((wk, k) => {
  const it = document.createElement('div');
  it.className = 'item';
  it.style.setProperty('--len', String(wk.name.length));
  it.innerHTML = `<p class="n"><b>${two(k + 1)}</b> / ${two(N)}</p><h2>${wk.name}</h2><p class="kind">${wk.kind} <i></i> ${wk.year}</p><p class="line">${wk.line}</p>`;
  ui.plate.append(it); items.push(it);
  const li = document.createElement('li');
  li.innerHTML = `<button type="button" data-k="${k}"><span class="n">${two(k + 1)}</span><span class="t">${wk.name}</span></button>`;
  ui.index.append(li); rows.push(li.firstElementChild as HTMLButtonElement);
});

let uiState = '';
function setUi() {
  const v = st.mode === 'project' ? 'project' : st.mode === 'wide' ? 'home' : st.target === N ? 'end' : 'focus';
  if (v !== uiState) { uiState = v; body.dataset.ui = v; }
  body.classList.toggle('knows', st.steps > 2);
  body.classList.toggle('last', st.target === N - 1);
}

let shownRow = -1, moving = false;
function paint() {
  const mv = Math.abs(st.s - st.target) > 0.12 || st.w > 0.3;
  if (mv !== moving) { moving = mv; body.classList.toggle('moving', mv); }
  // the plate rolls with the descent: the work you leave goes up, the next rises from below
  const travel = Math.max(200, innerHeight * 0.34);
  const stretch = 1 + Math.min(0.42, Math.abs(st.sV) * 0.24);
  for (let k = 0; k < N; k++) {
    const d = k - st.s, a = Math.abs(d), it = items[k];
    if (a > 1.05) { if (it.dataset.on) { it.style.opacity = '0'; it.style.visibility = 'hidden'; delete it.dataset.on; } continue; }
    it.dataset.on = '1';
    it.style.visibility = 'visible';
    it.style.opacity = String(1 - smooth(0.06, 0.46, a));
    it.style.transform = `translate3d(0,${(d * travel).toFixed(1)}px,0) scaleY(${stretch.toFixed(3)})`;
  }
  const row = Math.round(Math.min(N - 1, st.s));
  if (row !== shownRow) { rows[shownRow]?.classList.remove('on'); rows[row]?.classList.add('on'); shownRow = row; }
  ui.gauge.style.transform = `translate3d(0,${(sat(st.s / (N - 1)) * 100).toFixed(2)}%,0)`;
}

// ---------------------------------------------------------------- pictures on the featured screens

const loader = new THREE.TextureLoader();
const stillOf: (THREE.Texture | 'loading' | null)[] = Array(N).fill(null);
function wantStill(k: number) {
  if (k < 0 || k >= N || stillOf[k]) return;
  stillOf[k] = 'loading';
  loader.load(`${base}h-${works[k].slug}.webp`, (t) => {
    t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace;
    stillOf[k] = t;
    world.screens[k].mat.uniforms.uStill.value = t;
    world.renderer.initTexture(t);
  }, undefined, () => { stillOf[k] = null; });
}
function dropStills(around: number) {
  for (let k = 0; k < N; k++) {
    const t = stillOf[k];
    if (t && t !== 'loading' && Math.abs(k - around) > 2) {
      world.screens[k].mat.uniforms.uStillMix.value = 0; world.screens[k].mat.uniforms.uStill.value = null;
      t.dispose(); stillOf[k] = null;
    }
  }
}

// two films at most, one for even levels and one for odd, so neighbours never share
const holder = document.createElement('div');
holder.className = 'films'; holder.setAttribute('aria-hidden', 'true');
document.body.append(holder);
const films = [0, 1].map(() => {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
  v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
  holder.append(v);
  const tex = new THREE.VideoTexture(v);
  tex.colorSpace = THREE.NoColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  return { v, tex, k: -1, mix: 0, rest: 0 };
});
function runFilms(dt: number) {
  const near = Math.round(st.s);
  const resting = st.mode !== 'wide' && near < N && Math.abs(st.s - near) < 0.04 && Math.abs(st.sV) < 0.05;
  for (const f of films) {
    const mine = near % 2 === films.indexOf(f);
    if (resting && mine && f.k !== near) {
      f.rest += dt;
      if (f.rest > 0.35) {                       // settled on a new work: hand it this film
        if (f.k >= 0) { world.screens[f.k].mat.uniforms.uFilmMix.value = 0; world.screens[f.k].mat.uniforms.uFilm.value = null; }
        f.k = near; f.mix = 0; f.rest = 0;
        f.v.src = `${base}f-${works[near].slug}.mp4`;
        world.screens[near].mat.uniforms.uFilm.value = f.tex;
        f.v.play().catch(() => {});
      }
    } else f.rest = 0;
    if (f.k < 0) continue;
    const v = f.v, here = Math.abs(st.s - f.k) < 0.5;
    const tail = v.duration ? v.duration - v.currentTime : 9;
    let want = v.readyState >= 2 && v.currentTime > 0.04 && tail > 0.55 ? 1 : 0;
    if (!here) { if (!v.paused) v.pause(); want = f.mix > 0.5 ? 1 : 0; }   // leaving: hold the frame it had
    else if (st.mode !== 'project') {
      if (tail <= 0.55 && f.mix < 0.03) { v.currentTime = 0; v.play().catch(() => {}); }   // loop through the still
      else if (v.paused && tail > 0.55 && resting) v.play().catch(() => {});
    }
    f.mix += (want - f.mix) * (1 - Math.exp(-dt / 0.14));
    world.screens[f.k].mat.uniforms.uFilmMix.value = st.mode === 'project' ? 1 : f.mix;
  }
}

// ---------------------------------------------------------------- going places

function go(k: number) {
  st.then = -1; queued = 0;
  st.target = Math.max(0, Math.min(N, k));
  st.mode = 'focus';
  setUi();
}
function home() { st.then = -1; queued = 0; st.target = 0; st.mode = 'wide'; setUi(); }
// A work is held until the visitor asks again. A move cannot start until the last one has landed and
// the work has had a moment; asking a little early is remembered, asking in mid-flight is not.
const DWELL = 600;
let landed = 0, queued = 0;
/** how far the view still is from where it is going, 0..1 */
const adrift = () => Math.max(Math.abs(st.s - st.target), Math.abs(st.w - (st.mode === 'wide' ? 1 : 0)), st.e);
const rested = () => landed > 0 && performance.now() - landed >= DWELL;
/** The visitor asks to move. `sure`: a press or a swipe, which is one clear wish; a wheel is not. */
function ask(dir: number, sure = false) {
  if (st.mode === 'project') return;
  if (rested()) { queued = 0; landed = 0; step(dir); }
  else if (sure || adrift() < 0.3) queued = dir;
}
/** One move down (1) or up (-1). From the opening view any move down lands on the first work. */
function step(dir: number) {
  if (st.mode === 'project') return;
  if (st.mode === 'wide') { if (dir > 0) { st.steps++; go(0); } return; }
  if (dir < 0 && st.target === 0) { home(); return; }
  st.steps++;
  go(st.target + dir);
}

function openProject(k: number) {
  st.then = -1; queued = 0;
  if (st.mode === 'project' || k < 0 || k >= N) return;
  st.target = k; st.mode = 'project'; st.open = k;
  const wk = works[k], next = works[(k + 1) % N];
  ui.poster.src = `${base}h-${wk.slug}.webp`;
  ui.sheet.innerHTML = `
    <header style="--len:${wk.name.length}"><p class="n"><b>${two(k + 1)}</b> / ${two(N)}</p><h2>${wk.name}</h2><p class="kind">${wk.kind} <i></i> ${wk.year}</p></header>
    <div class="about"><p class="text">${wk.text}</p><p class="scope">${wk.scope}</p></div>
    <div class="shots">${[1, 2, 3, 4, 5, 6].map((i) => `<figure class="f${i}"><img src="${base}p-${wk.slug}-${i}.webp" alt="${wk.name}, screen ${i} of 6" loading="lazy" decoding="async" width="1280" height="800"></figure>`).join('')}</div>
    <footer><button type="button" class="next" data-next="${(k + 1) % N}" style="--len:${next.name.length}"><span>Next project</span><b>${next.name}</b></button><button type="button" class="back" data-act="close">Back to the well</button></footer>`;
  setUi();
}
let shown = false;
function showProject(on: boolean) {
  if (on === shown) return;
  shown = on;
  const f = films[st.open % 2];
  if (on) {
    if (f.k === st.open) { ui.film.append(f.v); if (f.v.paused) f.v.play().catch(() => {}); }
    ui.project.scrollTop = 0;
    ui.project.removeAttribute('inert'); ui.project.setAttribute('aria-hidden', 'false');
  } else {
    holder.append(f.v);
    if (f.k === st.open) f.v.play().catch(() => {});
    ui.project.setAttribute('inert', ''); ui.project.setAttribute('aria-hidden', 'true');
  }
  body.classList.toggle('inside', on);
}
function closeProject(then?: () => void) {
  if (st.mode !== 'project') return;
  showProject(false);
  st.mode = 'focus';
  setUi();
  then?.();
}

document.addEventListener('click', (ev) => {
  const el = (ev.target as Element).closest<HTMLElement>('[data-go],[data-act],[data-k],[data-next]');
  if (!el) return;
  ev.preventDefault();
  if (el.dataset.k) { closeProject(); go(+el.dataset.k); }
  else if (el.dataset.next) { const k = +el.dataset.next; closeProject(() => { go(k); st.then = k; }); }   // out of this screen, down a storey, into the next
  else if (el.dataset.go === 'top') { closeProject(); home(); }
  else if (el.dataset.go === 'end') { closeProject(); go(N); }
  else if (el.dataset.act === 'dive') ask(1, true);
  else if (el.dataset.act === 'enter') openProject(Math.round(st.s));
  else if (el.dataset.act === 'close') closeProject();
});

// one gesture is one work, however long it rolls on: a wheel spun for a second, or a swipe on a trackpad
// and the glide after it, ask once. Only silence ends a gesture.
const GAP = 350;
let wheelAt = 0, wheelSum = 0, wheelSpent = false;
addEventListener('wheel', (ev) => {
  if (st.mode === 'project') return;
  ev.preventDefault();
  if (ev.ctrlKey) return;                         // a pinch
  const now = performance.now();
  if (now - wheelAt > GAP) { wheelSum = 0; wheelSpent = false; }
  wheelAt = now;
  if (wheelSpent) return;
  wheelSum += ev.deltaY * (ev.deltaMode === 1 ? 32 : ev.deltaMode === 2 ? innerHeight : 1);
  if (Math.abs(wheelSum) < 4) return;
  wheelSpent = true;
  ask(wheelSum > 0 ? 1 : -1);
}, { passive: false });
addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') { if (st.mode === 'project') closeProject(); return; }
  if (st.mode === 'project') return;
  if (['ArrowDown', 'PageDown', ' '].includes(ev.key)) { ev.preventDefault(); if (!ev.repeat) ask(1, true); }   // a held key asks once
  else if (['ArrowUp', 'PageUp'].includes(ev.key)) { ev.preventDefault(); if (!ev.repeat) ask(-1, true); }
  else if (ev.key === 'Enter' && st.mode === 'focus' && st.target < N && document.activeElement === document.body) openProject(Math.round(st.s));
});

// pointer: look around, and point at a work
let pointer: { x: number; y: number } | null = null, moved = false, downAt: { x: number; y: number; t: number } | null = null;
addEventListener('pointermove', (ev) => {
  if (ev.pointerType === 'touch') return;
  pointer = { x: ev.clientX, y: ev.clientY }; moved = true;
  st.px = (ev.clientX / innerWidth) * 2 - 1; st.py = (ev.clientY / innerHeight) * 2 - 1;
});
document.documentElement.addEventListener('pointerleave', () => { pointer = null; st.px = 0; st.py = 0; });
canvas.addEventListener('pointerdown', (ev) => { downAt = { x: ev.clientX, y: ev.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', (ev) => {
  const d = downAt; downAt = null;
  if (!d) return;
  const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
  if (ev.pointerType === 'touch' && Math.abs(dy) > 44 && Math.abs(dy) > Math.abs(dx)) { ask(dy < 0 ? 1 : -1, true); return; }
  if (Math.hypot(dx, dy) > 12) return;
  const hit = world.pick((ev.clientX / innerWidth) * 2 - 1, -((ev.clientY / innerHeight) * 2 - 1));
  if (st.mode === 'wide') { ask(1, true); return; }   // from the top, a click anywhere starts the way down
  if (!hit || st.target === N) return;
  if (hit.k === Math.round(st.s) && hit.front && Math.abs(st.s - hit.k) < 0.2) openProject(hit.k);
  else go(hit.k);
});
canvas.addEventListener('touchmove', (ev) => { if (st.mode !== 'project') ev.preventDefault(); }, { passive: false });

let tagText = '';
function point() {
  let hot = -1, label = '', hand = false;
  if (pointer && st.mode !== 'project' && !downAt && st.target < N) {
    const over = document.elementFromPoint(pointer.x, pointer.y);
    if (over === canvas) {
      if (st.mode === 'wide') { hand = true; label = st.it >= INTRO.end ? 'Go down' : ''; }   // one thing to do from the top, wherever you click
      else {
        const hit = world.pick(st.px, -st.py);
        const cur = Math.round(st.s);
        if (hit && hit.front && hit.k === cur) { hot = hit.k; hand = true; label = Math.abs(st.s - cur) < 0.2 && st.w < 0.12 ? 'Open project' : ''; }
        else if (hit && hit.front && moved) { hot = hit.k; hand = true; label = `${two(hit.k + 1)}  ${works[hit.k].name}`; }
      }
    }
  }
  st.hot = hot;
  if (label !== tagText) { tagText = label; if (label) ui.tagText.textContent = label; ui.tag.classList.toggle('on', !!label); }
  canvas.style.cursor = hand ? 'pointer' : '';
  if (pointer) ui.tag.style.transform = `translate3d(${pointer.x}px,${pointer.y}px,0)`;
}

// ---------------------------------------------------------------- the frame

/** Runs the clock of the opening shot: the light, then the words. */
function opening(dt: number) {
  st.it = Math.min(INTRO.end, st.it + dt);
  const t = st.it;
  world.shared.uPowerAt.value = U_MIN;                       // from the top of the coil, down
  st.power = 17 * cubicOut((t - 0.05) / 1.8) + (t > 2 ? 20 : 0);
  st.lit = smooth(0, 0.7, t);
  if (t >= INTRO.text) body.classList.remove('boot');
  if (t >= INTRO.end) body.classList.remove('arriving');
}

const follow = (v: number, to: number, dt: number, tau: number) => v + (to - v) * (1 - Math.exp(-dt / tau));
const hotAmt = new Float32Array(N);
function tick(dt: number) {
  st.t += dt;
  if (!st.frozen) {
    // two smoothing stages in a row: every move starts and ends gently, and can be redirected at any time
    const far = Math.abs(st.target - st.s);
    const tau = calm ? 0.08 : mix(0.3, 0.46, sat((far - 1) / 4));
    const before = st.s;
    st.sA = follow(st.sA, st.target, dt, tau); st.s = follow(st.s, st.sA, dt, tau);
    st.sV = dt > 0 ? (st.s - before) / dt : 0;
    const wT = st.mode === 'wide' ? 1 : 0, eT = st.mode === 'project' ? 1 : 0;
    st.wA = follow(st.wA, wT, dt, calm ? 0.08 : 0.44); st.w = follow(st.w, st.wA, dt, calm ? 0.08 : 0.44);
    st.eA = follow(st.eA, eT, dt, calm ? 0.08 : 0.4); st.e = follow(st.e, st.eA, dt, calm ? 0.08 : 0.4);
    st.lx = follow(st.lx, st.px, dt, 0.5); st.ly = follow(st.ly, st.py, dt, 0.5);
    if (running && st.it < INTRO.end) opening(dt);
  }
  if (st.mode === 'project') showProject(st.e > 0.992);
  else if (st.then >= 0 && Math.abs(st.s - st.then) < 0.06 && st.e < 0.1) openProject(st.then);
  // landed: the view has stopped in front of something. What was asked for early goes once it has rested.
  // a wish made during the opening waits for it
  if (st.mode === 'project' || adrift() > 0.035 || st.it < INTRO.end) landed = 0; else if (!landed) landed = performance.now();
  if (queued && rested()) { const d = queued; queued = 0; landed = 0; step(d); }

  aim();
  point();
  // lights
  const sh = world.shared;
  sh.uPower.value = st.power; sh.uLit.value = st.lit;
  sh.uSmear.value = calm ? 0 : Math.min(0.03, Math.abs(st.sV) * STEP_Y * 0.0011);
  const cur = Math.round(Math.min(N - 1, st.s));
  for (let k = 0; k < N; k++) {
    const u = world.screens[k].mat.uniforms;
    hotAmt[k] = follow(hotAmt[k], st.hot === k ? 1 : 0, dt, 0.14);
    // the work you are at comes forward out of the ribbon, lights its frame and plays; the others wait in the ribbon
    const here = 1 - smooth(0.12, 0.62, Math.abs(st.s - k));
    world.setPop(k, here * (1 - st.w));
    u.uGlow.value = hotAmt[k];
    // from the top of the well all ten carry the lit frame: that is how you tell the works from the wall
    u.uEdge.value = mix(here * (0.62 + 0.38 * hotAmt[k]), 0.7, st.w) * (1 - st.e);
    u.uLit.value = sat((st.power - Math.abs(k * STEP_U - (sh.uPowerAt.value as number))) / 0.4) * mix(mix(0.66, 1, here), 1, st.w);
    const t = stillOf[k];
    u.uStillMix.value = follow(u.uStillMix.value, t && t !== 'loading' ? 1 : 0, dt, 0.2);
  }
  if (!st.frozen) { wantStill(cur); wantStill(cur + 1); wantStill(cur - 1); if (Math.abs(st.sV) < 0.02) dropStills(cur); }
  runFilms(dt);
  world.place(st.s);
  paint();
  world.render();
}

let last = 0, running = false;
function loop(now: number) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000) || 0.016); last = now;
  tick(dt);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- start

const image = (url: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => fail(new Error(url)); i.src = url;
});

async function start() {
  layout();
  addEventListener('resize', layout);
  await Promise.all([
    document.fonts.load('700 100px "Sofia Sans Extra Condensed"'), document.fonts.load('600 20px "Sofia Sans"'),
  ]).catch(() => {});
  let done = 0;
  const total = N + 2;
  const mark = () => { done++; ui.bar.style.transform = `scaleX(${(done / total).toFixed(3)})`; };
  const sheets = works.map((wk) => image(`${base}s-${wk.slug}.webp`));
  const rest = image(`${base}archive.webp`);
  const manImg = image(`${base}man.webp`);
  for (let k = 0; k < N; k++) { await world.sheet(await sheets[k], k * STILLS, STILLS, 4); mark(); }
  await world.sheet(await rest, N * STILLS, archive.length, 6); mark();
  const mi = await manImg;
  const mt = new THREE.Texture(mi); mt.colorSpace = THREE.NoColorSpace; mt.needsUpdate = true; mt.anisotropy = 4;
  world.setMan(mt, mi.naturalWidth / mi.naturalHeight); mark();
  world.finish();
  wantStill(0); wantStill(1);

  // a state can be pinned from the address bar, for looking at one view: ?s=3&w=0&e=0
  if (params.has('s') || params.has('w')) {
    st.frozen = true; st.power = 40; st.lit = 1; st.it = +(params.get('intro') ?? INTRO.end);
    if (st.it < INTRO.end) { world.shared.uPowerAt.value = U_MIN; st.power = 17 * cubicOut((st.it - 0.05) / 1.8); st.lit = smooth(0, 0.7, st.it); }
    st.s = st.sA = st.target = +(params.get('s') ?? 0); st.w = st.wA = +(params.get('w') ?? 0); st.e = st.eA = +(params.get('e') ?? 0);
    st.mode = st.w > 0.5 ? 'wide' : 'focus'; st.steps = +(params.get('steps') ?? 0);
    st.lx = st.px = +(params.get('lx') ?? 0); st.ly = st.py = +(params.get('ly') ?? 0);
  }
  setUi();
  world.renderer.compile(world.scene, cam);
  tick(0);
  ui.loader.classList.add('gone');
  if (calm && !st.frozen) { st.it = INTRO.end; st.power = 40; st.lit = 1; }
  if (calm || st.frozen) body.classList.remove('boot', 'arriving');
  running = true;
  last = performance.now();
  requestAnimationFrame(loop);
}

// for scripted checks
Object.assign(window, { __vertigo: { st, world, tick, go, home, step, openProject, closeProject, ask, pose, layout, get running() { return running; } } });

start().catch((err) => { console.error(err); ui.loader.classList.add('failed'); });
