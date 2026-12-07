import * as THREE from 'three';
import { PENS, FAMILIES, euro } from './pens';
import { buildPen, makeShared, type Rig } from './build';
import { studio } from './env';
import { Bloom, Pad, rgb } from './ink';

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]nib|public[\\/]nib)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/nib/');
  if (!mine) return new Promise<void>(() => {});
});

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const N = PENS.length;
const TAU = Math.PI * 2;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);     // in-out cubic
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const span = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const wrap = (d: number) => ((((d + N / 2) % N) + N) % N) - N / 2;
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const touch = matchMedia('(hover: none)').matches;
if (touch) document.documentElement.classList.add('touch');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- renderer, studio, pens
const canvas = $<HTMLCanvasElement>('canvas.gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x000000, 0);
renderer.autoClear = false;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.02;
const env = studio(renderer);

await Promise.all([
  document.fonts.load('600 40px Boska'), document.fonts.load('500 40px Switzer'), document.fonts.load('600 40px Switzer'),
]).catch(() => undefined);

const shared = makeShared(env);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(20, 1, 20, 6000);
const rigs: Rig[] = PENS.map((p) => buildPen(p, shared));
for (const r of rigs) { scene.add(r.root); setLayer(r, 1); }

function setLayer(r: Rig, l: number) { for (const m of r.meshes) m.layers.set(l); }

// ---------------------------------------------------------------- layout
const lay = { W: 1, H: 1, Hv: 250, Wv: 400, S: 36, G: 18, phone: false, dpr: 1, groundFrac: 0.8 };

function layout() {
  lay.W = innerWidth; lay.H = innerHeight;
  lay.phone = lay.W < 760;
  lay.dpr = Math.min(devicePixelRatio || 1, lay.phone ? 1.75 : 2);
  renderer.setPixelRatio(lay.dpr);
  renderer.setSize(lay.W, lay.H, false);
  const aspect = lay.W / lay.H;
  const frac = lay.phone ? 0.33 : 0.56;               // pen height as a share of the screen
  lay.Hv = 150 / frac;
  lay.Wv = lay.Hv * aspect;
  lay.S = lay.phone ? lay.Wv / 5.6 : Math.max(36, lay.Wv / 11.3);
  lay.G = lay.S * (lay.phone ? 0.32 : 0.52);
  lay.groundFrac = lay.phone ? 0.6 : 0.74;
  camera.aspect = aspect;
  const D = lay.Hv / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const yc = (lay.groundFrac - 0.5) * lay.Hv;
  const el = THREE.MathUtils.degToRad(3.2);
  camera.position.set(0, yc + Math.sin(el) * D, Math.cos(el) * D);
  camera.lookAt(0, yc, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  // the guide sheet's rules: baseline under the pens, waist where caps meet barrels, cap line at their tops
  const ry = (y: number) => screen(new THREE.Vector3(0, y, 0)).y;
  const rs = document.documentElement.style;
  const base = ry(0), cap = ry(141);
  rs.setProperty('--base', `${base}px`);
  rs.setProperty('--waist', `${ry(85)}px`);
  rs.setProperty('--cap', `${cap}px`);
  rs.setProperty('--desc', `${base + (base - cap) * 0.3}px`);
  bloom.u.uRes.value.set(lay.W * lay.dpr, lay.H * lay.dpr);
  pad.size();
  loupe.size();
}

const v3 = new THREE.Vector3();
/** world -> css px */
function screen(p: THREE.Vector3, out = new THREE.Vector2()) {
  v3.copy(p).project(camera);
  return out.set((v3.x * 0.5 + 0.5) * lay.W, (-v3.y * 0.5 + 0.5) * lay.H);
}
/** css px -> world point on the plane z = z0 */
function world(x: number, y: number, z0 = 0) {
  const ndc = new THREE.Vector3((x / lay.W) * 2 - 1, -(y / lay.H) * 2 + 1, 0.5).unproject(camera);
  const dir = ndc.sub(camera.position).normalize();
  const t = (z0 - camera.position.z) / dir.z;
  return camera.position.clone().addScaledVector(dir, t);
}

// ---------------------------------------------------------------- state
type Mode = 'shelf' | 'opening' | 'view' | 'closing';
const st = {
  mode: 'shelf' as Mode,
  pos: 0, target: 0,         // the row: float index at the centre, and where it is heading
  cur: 0,                    // the pen at the centre
  t: 0,
  intro: 0,                  // seconds since the row arrived
  hover: -1,                 // pen under the pointer
  overActive: false,
  p: 0,                      // opening / closing progress
  open: -1,                  // the pen on its own page
  turn: 0, turnV: 0,         // drag turn on the pen's page
  px: -1e4, py: -1e4,        // pointer
  dragging: false, dragX: 0, dragPos: 0, dragV: 0, lastX: 0, lastT: 0, downX: 0, downY: 0, down: false, moved: false,
  wheel: 0, wheelT: 0,
};
const anim = rigs.map(() => ({ lift: 0, cap: 0 }));

type Pose = { x: number; y: number; z: number; k: number; tilt: number; spin: number; capX: number; capY: number; capZ: number; capSpin: number };
const SPIN_FACE = 1.95;       // how far the chosen pen turns: its clip shows at the side

function rowPose(i: number, t: number): Pose {
  const d = wrap(i - st.pos);
  const ad = Math.abs(d);
  const s = smooth(1, 0, ad);
  const push = ad < 1 ? 1.5 * d - 0.5 * d * d * d : Math.sign(d);
  const x = d * lay.S + push * lay.G;
  let spin = 0;
  if (ad < 1) spin = d >= 0 ? SPIN_FACE * (1 - d) : SPIN_FACE + (TAU - SPIN_FACE) * -d;
  spin += s * 0.42 * Math.sin(t * 0.45);
  const a = anim[i];
  // arrival: each pen rises from below, from the middle out
  const order = Math.abs(d);
  const rise = reduce ? 1 : easeOut(clamp((st.intro - 0.15 - order * 0.07) / 1.0));
  const drop = (1 - rise) * -(rigs[i].L + 60);
  return {
    x, y: s * 5 + a.lift + drop, z: s * 16, k: 1 + s * 0.04,
    tilt: -s * THREE.MathUtils.degToRad(9), spin,
    capX: 0, capY: a.cap, capZ: 0, capSpin: spin + a.cap * 0.075,
  };
}

function viewPose(r: Rig, t: number): Pose {
  const visible = r.yb + 37;                               // uncapped length
  const tilt = lay.phone ? 0.3 : 0.4;
  const share = lay.phone ? 0.5 : 0.86;
  const k = (share * lay.Hv) / (visible * Math.cos(tilt) + 30);
  const c = world(lay.phone ? lay.W * 0.5 : lay.W * 0.665, lay.phone ? lay.H * 0.33 : lay.H * 0.5);
  // the pivot is the capped pen's middle; the uncapped pen's middle sits (visible - L) / 2 lower
  const mid = (visible - r.L) / 2;
  const x = c.x + Math.sin(tilt) * mid * k, y = c.y - r.L / 2 * k - Math.cos(tilt) * mid * k;
  // nib face toward us, swaying slowly so the lacquer and the engraving catch moving light
  const spin = -0.25 + 0.55 * Math.sin(t * 0.33) + st.turn;
  return {
    x, y, z: 0, k, tilt, spin,
    capX: r.pen.r * 5.2, capY: -r.L * 0.2, capZ: -14, capSpin: 0.55 + 0.3 * Math.sin(t * 0.27 + 1.0) + st.turn * 0.4,
  };
}

function apply(r: Rig, P: Pose, shade = 1) {
  r.root.position.set(P.x, P.y, P.z);
  r.root.scale.setScalar(P.k);
  r.tilt.rotation.z = P.tilt;
  r.spin.rotation.y = P.spin;
  r.capHolder.position.set(P.capX, P.capY, P.capZ);
  r.capSpin.rotation.y = P.capSpin;
  // the shadow stays on the ground
  r.shadow.position.y = -P.y / P.k + 0.05;
  const m = r.shadow.material as THREE.MeshBasicMaterial;
  m.opacity = clamp(0.85 - P.y * 0.02 - Math.abs(P.tilt) * 0.8, 0, 0.85) * shade;
}

function mixPose(a: Pose, b: Pose, t: number, out: Partial<Pose> = {}): Pose {
  for (const k of Object.keys(a) as (keyof Pose)[]) out[k] = lerp(a[k], b[k], t);
  return out as Pose;
}

// ---------------------------------------------------------------- DOM
const body = document.body;
const tabs = $('.tabs');
const caption = $('.caption');
const count = $('.count');
const cursor = $('.cursor');
const view = $('.view');
FAMILIES.forEach((f) => {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.f = f;
  b.innerHTML = `${f}<sup>${String(PENS.filter((p) => p.family === f).length).padStart(2, '0')}</sup>`;
  b.addEventListener('click', () => goFamily(f));
  tabs.append(b);
});
const ticks = $('.ticks');
PENS.forEach((p, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.setAttribute('aria-label', p.name);
  b.addEventListener('click', () => go(i));
  ticks.append(b);
});

let capEl: HTMLElement | null = null;
function setCaption(i: number, dir: number) {
  const p = PENS[i];
  const el = document.createElement('div');
  el.className = `cap-in ${dir >= 0 ? 'below' : 'above'}`;
  el.innerHTML = `<p class="no">No. ${String(i + 1).padStart(2, '0')} · ${p.family}</p><h2>${p.name}</h2><div class="side-note"><p class="meta">${p.material} / 18k ${p.nib} nib</p><p class="price">${euro(p.price)}</p></div>`;
  caption.append(el);
  void el.offsetWidth;
  el.classList.remove('below', 'above');
  if (capEl) {
    const old = capEl;
    old.classList.add(dir >= 0 ? 'above' : 'below');
    setTimeout(() => old.remove(), 800);
  }
  capEl = el;
  count.textContent = `${String(i + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')}`;
  for (const b of tabs.querySelectorAll<HTMLElement>('button')) b.classList.toggle('on', b.dataset.f === p.family);
  ticks.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === i));
}

// ---------------------------------------------------------------- navigation
function go(i: number) {
  if (st.mode !== 'shelf') return;
  const d = Math.round(wrap(i - st.target));
  st.target += d;
}
function step(n: number) { if (st.mode === 'shelf') st.target = Math.round(st.target) + n; }
function goFamily(f: string) {
  const i = PENS.findIndex((p) => p.family === f);
  if (i >= 0) go(i);
}
$('.step.prev').addEventListener('click', () => step(-1));
$('.step.next').addEventListener('click', () => step(1));
$('.back').addEventListener('click', () => close());
const bag = $('.bag');
$('.add').addEventListener('click', () => {
  const n = $('.bag .n');
  n.textContent = String(Number(n.textContent) + 1);
  bag.classList.add('bump'); setTimeout(() => bag.classList.remove('bump'), 380);
  const a = $('.add'); a.textContent = 'Added'; setTimeout(() => { a.textContent = 'Add to bag'; }, 1400);
});

addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'Enter' && st.mode === 'shelf') open();
  else if (e.key === 'Escape') close();
});

addEventListener('wheel', (e) => {
  if (st.mode !== 'shelf') return;
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  const now = performance.now();
  if (now - st.wheelT > 220) st.wheel = 0;
  st.wheel += d;
  if (Math.abs(st.wheel) > 34 && now - st.wheelT > 240) {
    step(Math.sign(st.wheel));
    st.wheel = 0; st.wheelT = now;
  } else if (Math.abs(st.wheel) <= 34) st.wheelT = Math.min(st.wheelT, now);
}, { passive: true });

// ---------------------------------------------------------------- pointer
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
const sa = new THREE.Vector2(), sb = new THREE.Vector2();

/** Distance in px from the pointer to the pen's axis on screen, and its radius on screen. */
function hit(r: Rig, x: number, y: number, uncapped: boolean) {
  r.root.updateMatrixWorld(true);
  const top = uncapped ? -r.L / 2 + r.yb + 37 : r.L / 2 + r.capHolder.position.y;
  tmpA.set(0, -r.L / 2, 0).applyMatrix4(r.tilt.matrixWorld);
  tmpB.set(0, top, 0).applyMatrix4(r.tilt.matrixWorld);
  screen(tmpA, sa); screen(tmpB, sb);
  const ex = sb.x - sa.x, ey = sb.y - sa.y;
  const t = clamp(((x - sa.x) * ex + (y - sa.y) * ey) / (ex * ex + ey * ey));
  const dist = Math.hypot(x - (sa.x + ex * t), y - (sa.y + ey * t));
  const rad = (r.pen.r * r.root.scale.x / lay.Hv) * lay.H;
  return { dist, rad };
}

function pick(x: number, y: number) {
  let best = -1, bd = 1e9;
  for (let i = 0; i < N; i++) {
    const { dist, rad } = hit(rigs[i], x, y, false);
    const slack = Math.max(rad * 1.9, lay.S / lay.Hv * lay.H * 0.42);
    if (dist < slack && dist < bd) { bd = dist; best = i; }
  }
  return best;
}

function overPen(x: number, y: number) {
  if (st.open < 0) return false;
  const r = rigs[st.open];
  const a = hit(r, x, y, true);
  if (a.dist < a.rad * 1.6) return true;
  // the cap beside it
  const c = r.capHolder;
  c.updateMatrixWorld(true);
  tmpA.set(0, r.yb - r.L / 2, 0).applyMatrix4(c.matrixWorld);
  tmpB.set(0, r.L / 2, 0).applyMatrix4(c.matrixWorld);
  screen(tmpA, sa); screen(tmpB, sb);
  const ex = sb.x - sa.x, ey = sb.y - sa.y;
  const t = clamp(((x - sa.x) * ex + (y - sa.y) * ey) / (ex * ex + ey * ey));
  return Math.hypot(x - (sa.x + ex * t), y - (sa.y + ey * t)) < a.rad * 1.6;
}

canvas.addEventListener('pointerdown', (e) => {
  st.down = true; st.moved = false;
  st.downX = e.clientX; st.downY = e.clientY;
  st.lastX = e.clientX; st.lastT = e.timeStamp;
  st.dragPos = st.pos; st.dragV = 0;
  if (st.mode === 'view' && overPen(e.clientX, e.clientY)) { st.dragging = true; canvas.setPointerCapture(e.pointerId); }
  else if (st.mode === 'shelf') canvas.setPointerCapture(e.pointerId);
});
addEventListener('pointermove', (e) => {
  st.px = e.clientX; st.py = e.clientY;
  if (!st.down) return;
  const dx = e.clientX - st.lastX;
  const dt = Math.max(1, e.timeStamp - st.lastT);
  if (Math.hypot(e.clientX - st.downX, e.clientY - st.downY) > 6) st.moved = true;
  if (st.mode === 'shelf' && st.moved) {
    const slotPx = (lay.S / lay.Wv) * lay.W;
    st.dragging = true;
    st.pos -= dx / slotPx;
    st.target = st.pos;
    st.dragV = lerp(st.dragV, -dx / slotPx / dt * 1000, 0.4);
  } else if (st.mode === 'view' && st.dragging) {
    st.turn += dx * 0.012;
    st.turnV = lerp(st.turnV, dx * 0.012 / dt * 1000, 0.4);
  }
  st.lastX = e.clientX; st.lastT = e.timeStamp;
});
addEventListener('pointerup', (e) => {
  if (!st.down) return;
  st.down = false;
  if (st.mode === 'shelf') {
    if (st.dragging) {
      st.target = Math.round(st.pos + clamp(st.dragV * 0.12, -3, 3));
    } else if (!st.moved && e.target === canvas) {
      const i = pick(e.clientX, e.clientY);
      if (i >= 0) {
        if (i === st.cur && Math.abs(st.pos - st.target) < 0.3) open();
        else go(i);
      }
    }
  }
  st.dragging = false;
});

// ---------------------------------------------------------------- the pen's page
const bloom = new Bloom();
const pad = new Pad($<HTMLCanvasElement>('.paper .ink'), $<HTMLCanvasElement>('.paper .wet'), () => $('.paper').classList.add('used'));
$('.clean').addEventListener('click', () => { pad.clear(); $('.paper').classList.remove('used'); });

let fromPose: Pose | null = null;
const DUR_OPEN = reduce ? 0.4 : 2.0, DUR_CLOSE = reduce ? 0.4 : 1.55;
const bloomFrom = new THREE.Vector2();

function fillView(i: number) {
  const p = PENS[i];
  $('.kicker', view).textContent = `No. ${String(i + 1).padStart(2, '0')} · ${p.family}`;
  $('.title .word', view).textContent = p.name;
  $('.spec', view).textContent = `${p.material} / 18k ${p.nib} nib / ${p.filler}`;
  $('.line', view).textContent = p.line;
  $('.buy .price', view).textContent = euro(p.price);
  $('.card figcaption', view).innerHTML = `Try the ${p.nib === 'Italic' || p.nib === 'Stub' ? p.nib.toLowerCase() : p.nib} nib, in <em>${p.inkName}</em>`;
  pad.set(p.ink, p.nib);
  pad.clear(); $('.paper').classList.remove('used');
  bloom.u.uInk.value.copy(rgb(p.ink));
  bloom.u.uGround.value.copy(rgb(p.ground));
  bloom.u.uSeed.value = Math.random() * 40;
}

function nibScreen(r: Rig, out: THREE.Vector2) {
  r.root.updateMatrixWorld(true);
  tmpA.set(0, -r.L / 2 + r.tip, 2).applyMatrix4(r.spin.matrixWorld);
  return screen(tmpA, out);
}

function open() {
  if (st.mode !== 'shelf') return;
  const i = st.cur;
  st.mode = 'opening'; st.p = 0; st.open = i; st.turn = 0; st.turnV = 0;
  const r = rigs[i];
  fromPose = { ...rowPose(i, st.t) };
  fromPose.capY = anim[i].cap;
  setLayer(r, 2);
  fillView(i);
  nibScreen(r, bloomFrom);
  body.classList.add('away');
  setCursor('');
}

function close() {
  if (st.mode !== 'view') return;
  st.mode = 'closing'; st.p = 0;
  fromPose = { ...viewPose(rigs[st.open], st.t) };
  body.classList.remove('view-in');
  setTimeout(() => body.classList.remove('dark'), 500);
}

function updateTransition(dt: number) {
  if (st.mode !== 'opening' && st.mode !== 'closing') return;
  const r = rigs[st.open];
  const diag = Math.hypot(lay.W, lay.H) * lay.dpr;
  if (st.mode === 'opening') {
    st.p = clamp(st.p + dt / DUR_OPEN);
    const p = st.p;
    const to = viewPose(r, st.t);
    const a = fromPose!;
    // 1. the cap comes off along the pen; 2. the pen flies to its page; 3. the cap settles beside it
    const capOff = { ...a, capY: lerp(a.capY, 54, easeOut(span(p, 0, 0.3))) };
    const fly = ease(span(p, 0.16, 0.92));
    const P = mixPose(capOff, to, fly);
    P.spin = lerp(a.spin, to.spin + TAU, fly);
    const capT = ease(span(p, 0.26, 0.96));
    P.capX = lerp(0, to.capX, capT);
    P.capY = lerp(capOff.capY, to.capY, capT) + Math.sin(capT * Math.PI) * 18;
    P.capZ = lerp(0, to.capZ, capT);
    P.capSpin = lerp(a.capSpin, to.capSpin + TAU, capT);
    apply(r, P, 1 - span(p, 0.1, 0.3));
    const b = ease(span(p, 0.12, 0.7));
    bloom.u.uC.value.set(bloomFrom.x * lay.dpr, (lay.H - bloomFrom.y) * lay.dpr);
    bloom.u.uR.value = Math.pow(b, 1.6) * diag * 1.3;
    bloom.u.uGlowK.value = smooth(0.4, 1, p);
    if (p > 0.38 && !body.classList.contains('dark')) body.classList.add('dark');
    if (p > 0.55 && !body.classList.contains('is-view')) body.classList.add('is-view');
    if (p > 0.58 && !body.classList.contains('view-in')) body.classList.add('view-in');
    if (p >= 1) {
      st.mode = 'view';
      view.setAttribute('aria-hidden', 'false');
    }
  } else {
    st.p = clamp(st.p + dt / DUR_CLOSE);
    const p = st.p;
    const to = rowPose(st.open, st.t);
    const a = fromPose!;
    const fly = ease(span(p, 0.0, 0.85));
    const P = mixPose(a, to, fly);
    P.spin = lerp(a.spin, to.spin + Math.round((a.spin - to.spin) / TAU) * TAU, fly);
    const capT = ease(span(p, 0.0, 0.8));
    P.capX = lerp(a.capX, 0, capT);
    P.capZ = lerp(a.capZ, 0, capT);
    P.capY = lerp(a.capY, 16, capT) + Math.sin(capT * Math.PI) * 14;
    if (p > 0.8) P.capY = lerp(16, 0, ease(span(p, 0.8, 1)));
    P.capSpin = P.spin;
    apply(r, P, span(p, 0.7, 1));
    // the ink draws back into the nib it came from
    nibScreen(r, bloomFrom);
    const b = 1 - ease(span(p, 0.05, 0.78));
    bloom.u.uC.value.set(bloomFrom.x * lay.dpr, (lay.H - bloomFrom.y) * lay.dpr);
    bloom.u.uR.value = Math.pow(b, 1.6) * diag * 1.3;
    bloom.u.uGlowK.value = smooth(0.0, 0.5, 1 - p);
    if (p > 0.15) { body.classList.remove('is-view'); view.setAttribute('aria-hidden', 'true'); }
    if (p > 0.45) body.classList.remove('away');
    if (p >= 1) {
      st.mode = 'shelf';
      anim[st.open].cap = 0;
      setLayer(r, 1);
      st.open = -1;
      bloom.u.uR.value = 0;
    }
  }
}

// ---------------------------------------------------------------- loupe
const loupe = (() => {
  const SIZE = 236, ZOOM = 3.4;
  const rt = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType });
  const cam = new THREE.PerspectiveCamera();
  const scn = new THREE.Scene();
  const ocam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  const u = {
    tMap: { value: rt.texture }, uGround: { value: new THREE.Vector3() }, uK: { value: 0 },
  };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D tMap; uniform vec3 uGround; uniform float uK; varying vec2 vUv;
      void main(){
        vec2 c = vUv - 0.5;
        float r = length(c) * 2.0;
        // a slight barrel lens toward the rim
        vec2 uv = 0.5 + c * (1.0 - 0.07 * r * r);
        vec4 t = texture2D(tMap, uv);
        gl_FragColor = vec4(t.rgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 col = gl_FragColor.rgb + uGround * (1.0 - t.a);
        col *= 1.0 - 0.28 * smoothstep(0.75, 0.99, r);
        float ring = smoothstep(0.955, 0.97, r) * (1.0 - smoothstep(0.985, 1.0, r));
        col = mix(col, vec3(0.93, 0.85, 0.66), ring * 0.95);
        float a = (1.0 - smoothstep(0.985, 1.0, r)) * uK;
        gl_FragColor = vec4(col * a, a);
      }`,
  }));
  (quad.material as THREE.ShaderMaterial).blending = THREE.CustomBlending;
  (quad.material as THREE.ShaderMaterial).blendSrc = THREE.OneFactor;
  (quad.material as THREE.ShaderMaterial).blendDst = THREE.OneMinusSrcAlphaFactor;
  scn.add(quad);
  let k = 0;
  const pos = new THREE.Vector2();
  return {
    k: () => k,
    size() {
      const s = Math.round(SIZE * lay.dpr);
      rt.setSize(s, s);
      ocam.right = lay.W; ocam.top = lay.H; ocam.updateProjectionMatrix();
    },
    render(on: boolean, x: number, y: number, dt: number) {
      k += ((on ? 1 : 0) - k) * damp(14, dt);
      if (k < 0.01) return;
      pos.x = lerp(pos.x || x, x, damp(30, dt)); pos.y = lerp(pos.y || y, y, damp(30, dt));
      const s = SIZE * (0.7 + 0.3 * k);
      const w = SIZE / ZOOM;
      cam.copy(camera);
      cam.setViewOffset(lay.W, lay.H, pos.x - w / 2, pos.y - w / 2, w, w);
      cam.updateProjectionMatrix();
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      cam.layers.set(2);
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      const g = bloom.u.uGround.value;
      u.uGround.value.set(g.x * 1.5 + 0.02, g.y * 1.5 + 0.02, g.z * 1.5 + 0.02);
      u.uK.value = k;
      quad.position.set(pos.x, lay.H - pos.y, 0);
      quad.scale.set(s, s, 1);
      renderer.render(scn, ocam);
    },
  };
})();

// ---------------------------------------------------------------- cursor
let curState = '';
function setCursor(s: string) {
  if (s === curState) return;
  curState = s;
  cursor.className = `cursor ${s}`;
}
const cpos = { x: -100, y: -100 };

// ---------------------------------------------------------------- frame
let last = performance.now();
let lastCur = -1;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  st.t += dt;
  st.intro += dt;

  // the row
  if (st.mode === 'shelf' && !st.dragging) st.pos += (st.target - st.pos) * damp(st.intro < 1.2 ? 4 : 6.5, dt);
  const cur = ((Math.round(st.pos) % N) + N) % N;
  if (cur !== st.cur || lastCur < 0) {
    const dir = lastCur < 0 ? 1 : Math.sign(wrap(cur - st.cur)) || 1;
    st.cur = cur; lastCur = cur;
    setCaption(cur, dir);
  }

  // hover
  const hov = st.mode === 'shelf' && !st.dragging && !touch ? pick(st.px, st.py) : -1;
  st.hover = hov;
  const settled = Math.abs(st.pos - st.target) < 0.15;
  st.overActive = hov === st.cur && settled;
  for (let i = 0; i < N; i++) {
    if (st.open === i && st.mode !== 'shelf') continue;
    const a = anim[i];
    const isCur = i === st.cur;
    const tl = hov === i && !isCur ? 7 : 0;
    const tc = isCur && st.overActive ? 9 : 0;
    a.lift += (tl - a.lift) * damp(8, dt);
    a.cap += (tc - a.cap) * damp(st.overActive ? 5 : 7, dt);
  }

  for (let i = 0; i < N; i++) {
    if (st.open === i && st.mode !== 'shelf') continue;
    apply(rigs[i], rowPose(i, st.t));
  }
  if (st.mode === 'view') {
    st.turn += st.turnV * dt;
    st.turnV *= Math.exp(-dt * 3.2);
    apply(rigs[st.open], viewPose(rigs[st.open], st.t), 0);
    nibScreen(rigs[st.open], bloomFrom);
    const c = rigs[st.open].root.position;
    screen(c.clone().add(new THREE.Vector3(0, rigs[st.open].L * 0.5 * rigs[st.open].root.scale.x, 0)), sa);
    bloom.u.uG.value.set(sa.x * lay.dpr, (lay.H - sa.y) * lay.dpr);
  }
  updateTransition(dt);
  if (st.mode === 'opening' || st.mode === 'closing') {
    const r = rigs[st.open];
    screen(r.root.position.clone().add(new THREE.Vector3(0, r.L * 0.5 * r.root.scale.x, 0)), sa);
    bloom.u.uG.value.set(sa.x * lay.dpr, (lay.H - sa.y) * lay.dpr);
  }

  // cursor
  cpos.x += (st.px - cpos.x) * damp(26, dt);
  cpos.y += (st.py - cpos.y) * damp(26, dt);
  cursor.style.transform = `translate3d(${cpos.x}px, ${cpos.y}px, 0)`;
  const onPad = (document.elementFromPoint(st.px, st.py) as HTMLElement | null)?.closest('.paper, button, a');
  let loupeOn = false;
  if (st.mode === 'shelf') {
    setCursor(st.overActive ? 'open' : hov >= 0 ? 'pen' : '');
  } else if (st.mode === 'view') {
    const over = !onPad && overPen(st.px, st.py);
    loupeOn = over && !st.dragging && !lay.phone;
    setCursor(onPad ? (onPad.classList.contains('paper') ? 'off' : 'light') : st.dragging ? 'light grab' : over ? 'light off' : 'light');
  } else setCursor(body.classList.contains('dark') ? 'light' : '');
  canvas.style.cursor = '';

  // draw
  renderer.setRenderTarget(null);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  camera.layers.set(1);
  renderer.render(scene, camera);
  if (st.mode !== 'shelf') {
    if (bloom.u.uR.value > 0.5) renderer.render(bloom.scene, bloom.cam);
    renderer.clearDepth();
    camera.layers.set(2);
    renderer.render(scene, camera);
  }
  loupe.render(loupeOn, st.px, st.py, dt);

  if (body.classList.contains('boot') && st.intro > 0.05) body.classList.remove('boot');
  requestAnimationFrame(frame);
}

addEventListener('resize', layout);
layout();
setCaption(0, 1);
lastCur = 0;
requestAnimationFrame((t) => { last = t; frame(t); });

// for checks: window.__nib.go(3), .open(), .close()
(window as unknown as { __nib: unknown }).__nib = {
  go, open, close, st, lay, bloom,
  probe() {
    renderer.setRenderTarget(null); renderer.setClearColor(0xff0000, 1); renderer.clear(); renderer.setClearColor(0, 0);
    bloom.u.uR.value = 5000; bloom.u.uC.value.set(100, 100);
    renderer.render(bloom.scene, bloom.cam);
    const gl = renderer.getContext(); const px = new Uint8Array(4); gl.readPixels(200, 200, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return [...px].join(',') + ' err ' + gl.getError() + ' u ' + JSON.stringify(bloom.u.uGround.value) + ' res ' + JSON.stringify(bloom.u.uRes.value);
  },
  bench(n = 60) {
    const t0 = performance.now();
    for (let i = 0; i < n; i++) { renderer.clear(); camera.layers.set(1); renderer.render(scene, camera); }
    const gl = renderer.getContext(); const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return (performance.now() - t0) / n;
  },
};
