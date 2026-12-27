import * as THREE from 'three';
import Lenis from 'lenis';
import { View, type Man } from './view';
import { GATE, TARGETS, route, ROUTE_LEN, routeAtZ } from './forms';
import { WORKS } from './data';

const $ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as E;
const $$ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as E[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const outQuart = (x: number) => 1 - Math.pow(1 - clamp(x), 4);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const RAD = Math.PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (k: string) => `${base}monolith/${k}`;

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]monolith|public[\\/]monolith)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/monolith/');
  if (!mine) return new Promise<void>(() => {});
});

const loader = new THREE.TextureLoader();
const load = (k: string, repeat = false) => loader.loadAsync(src(k)).then((t) => {
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = repeat ? 8 : 1;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; else { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  return t;
});

// ---------------------------------------------------------------- the wordmark: Jost 700, with a gap where the I should be
const ADVANCE: Record<string, number> = { M: 891, O: 821, N: 794, L: 528, I: 320, T: 561, H: 786 };   // font units, 1000 to the em
const WORD = 'MONOLITH', I_LEFT = 74, I_WIDE = 172, CAP = 700, UNITS = [...WORD].reduce((s, c) => s + ADVANCE[c], 0);
const I_AT = [...WORD.slice(0, WORD.indexOf('I'))].reduce((s, c) => s + ADVANCE[c], 0) + I_LEFT;
function wordSheet() {
  const c = document.createElement('canvas'); c.width = 4096; c.height = 608;
  const g = c.getContext('2d')!, px = c.width / UNITS;
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff'; g.font = `700 ${1000 * px}px Jost`; g.textBaseline = 'alphabetic';
  let pen = 0;
  for (const ch of WORD) { if (ch !== 'I') g.fillText(ch, pen * px, 564); pen += ADVANCE[ch]; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
  return { t, tall: c.height / px, foot: (c.height - 564) / px };      // sheet height and the space under the baseline, in font units
}

// ---------------------------------------------------------------- the walk, measured in screens of scroll
const KEY = { rest: 0.12, gate: 2.7, slot: 4.15, out: 4.9, end: 12.0, plan: 13.7 };
const PAGE = KEY.plan + 1;
const EYE = 1.7;
/** A curve through points that never overshoots (so the walk never steps backwards). */
function curve(xs: number[], ys: number[]) {
  const n = xs.length, h: number[] = [], dl: number[] = [], m = new Array<number>(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; dl[i] = (ys[i + 1] - ys[i]) / h[i]; }
  m[0] = dl[0]; m[n - 1] = dl[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (dl[i - 1] * dl[i] <= 0) continue;
    const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1];
    m[i] = (a + b) / (a / dl[i - 1] + b / dl[i]);
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}
// Where to look, by how far along (z) you are: [z, turn left °, look up °, lens °, exposure]
const LOOK: number[][] = [
  [240, 0, 0, 58, 1], [80, 0, 8, 60, 1], [38, 0, 6, 64, 1.2], [22, 0, 3, 66, 1.9], [-24, 0, 1.5, 66, 2.0], [-46, 3, 2, 60, 1],
  [-110, 9, 6, 58, 1], [-200, 15, 10, 58, 1], [-262, 4, 3, 58, 1], [-322, 0, 2, 60, 1], [-348, 2, 3, 62, 1.12], [-380, 12, 5, 64, 1.1], [-416, 0, 2, 60, 1.1],
  [-452, -8, 5, 58, 1], [-500, -34, 12, 60, 1], [-540, -62, 15, 62, 1], [-574, -30, 9, 60, 1], [-606, -4, 4, 58, 1], [-642, 0, 8, 60, 1.05], [-700, 0, 10, 62, 1.3], [-748, 6, 4, 60, 1.2], [-800, 4, 3, 58, 1],
  [-850, 0, 6, 58, 1], [-890, 0, 8, 62, 1.1], [-908, 0, 4, 62, 1.2], [-940, 0, 5, 58, 1], [-1020, 0, 12, 60, 1], [-1045, 0, 16, 64, 1.1], [-1076, 0, 9, 58, 1], [-1100, 0, 6, 56, 1],
];
function lookAt(z: number) {
  if (z >= LOOK[0][0]) return LOOK[0];
  const last = LOOK[LOOK.length - 1];
  if (z <= last[0]) return last;
  let i = 0; while (z < LOOK[i + 1][0]) i++;
  const a = LOOK[i], b = LOOK[i + 1], k = smooth(a[0], b[0], z);
  return a.map((v, j) => mix(v, b[j], k));
}

// ---------------------------------------------------------------- poses: where the camera is, however it got there
type Pose = { eye: THREE.Vector3; target: THREE.Vector3; fov: number; sx: number; sy: number };
const qA = new THREE.Quaternion(), qI = new THREE.Quaternion();
/** Between two poses: the point looked at slides, the bearing swings, and the size of the view at that point changes evenly. */
function between(a: Pose, b: Pose, k: number, lift = 0): Pose {
  const target = a.target.clone().lerp(b.target, k);
  const da = a.eye.clone().sub(a.target), db = b.eye.clone().sub(b.target), la = da.length(), lb = db.length();
  da.divideScalar(la); db.divideScalar(lb);
  qA.setFromUnitVectors(da, db); qI.identity().slerp(qA, k);
  const dir = da.applyQuaternion(qI);
  const fov = mix(a.fov, b.fov, k), bump = Math.sin(Math.PI * k) * lift;
  const size = Math.exp(mix(Math.log(la * Math.tan(a.fov * RAD / 2)), Math.log(lb * Math.tan(b.fov * RAD / 2)), k)) * (1 + bump * 0.9);
  dir.y += bump * 0.5; dir.normalize();
  const eye = target.clone().addScaledVector(dir, size / Math.tan(fov * RAD / 2));
  eye.y = Math.max(eye.y, 0.8);
  return { eye, target, fov, sx: mix(a.sx, b.sx, k), sy: mix(a.sy, b.sy, k) };
}
const FIELD = V(14, 0, -540);
// The plan: from high in the east on a wide screen, so that the walk runs left to right; from the south on a tall one, so that it runs bottom to top.
const PLAN = { wide: V(0.74, 0.66, 0.05).normalize(), tall: V(0.2, 0.66, 0.72).normalize(), fov: 9 };
// On the way up to it the camera first backs out between the drums and climbs over them.
const CRANE: Pose = { eye: V(0, 170, -930), target: V(0, 0, -1070), fov: 40, sx: 0, sy: 0 };

async function start() {
  const [lightA, lightB, mat, nor, manBack, manWalk] = await Promise.all([load('light-a.webp'), load('light-b.webp'), load('mat.webp', true), load('nor.webp', true), load('man-back.webp'), load('man-walk.webp'), document.fonts.load('700 100px Jost')]);
  const canvas = $<HTMLCanvasElement>('#gl');
  // the picture is as tall as the screen with the phone's address bar hidden: draw it for its own height
  const high = () => canvas.clientHeight;
  const view = new View(canvas, { lightA, lightB, mat, nor, men: [manBack, manWalk] }, lite);
  const men: Man[] = [
    { kind: 0, x: 0.7, z: 418 }, { kind: 1, x: -0.4, z: 150 }, { kind: 0, x: 0.5, z: 39 },
    { kind: 1, x: 0.4, z: -196 }, { kind: 0, x: 20.6, z: -372 }, { kind: 0, x: 33.2, z: -538 }, { kind: 1, x: 2.6, z: -690 }, { kind: 0, x: 0.8, z: -890 }, { kind: 1, x: -0.5, z: -1052 },
  ];
  view.setMen(men, [manBack, manWalk], [0.3187, 0.3187]);
  $<HTMLElement>('#top').style.height = `${PAGE * 100}vh`;

  // ---------------------------------------------------------------- the opening: the gate stands exactly where the I belongs
  const sheet = wordSheet();
  let fov0 = 45, z0 = 640, yaw0 = 0, dOf = (_: number) => 0, svOf = (_: number) => 0;
  const D_END = routeAtZ(-1068);
  function compose() {
    const W = innerWidth, H = high(), aspect = W / H;
    fov0 = 45;
    const tanV = Math.tan(fov0 * RAD / 2), tanH = tanV * aspect;
    const span = 0.88, x0 = -span, perUnit = (2 * span) / UNITS;                 // the word across the screen, in half-screens
    const iL = x0 + I_AT * perUnit, iR = iL + I_WIDE * perUnit, iC = (iL + iR) / 2;
    yaw0 = Math.atan(iC * tanH);                                                  // look left of the gate by this much
    // how far back must we stand for the gate to be exactly as wide as the I?
    let lo = 60, hi = 5000;
    for (let i = 0; i < 50; i++) {
      const D = (lo + hi) / 2, half = Math.atan(GATE.w / 2 / D), wide = (Math.tan(yaw0 + half) - Math.tan(yaw0 - half)) / tanH;
      if (wide > iR - iL) lo = D; else hi = D;
    }
    const D = Math.min((lo + hi) / 2, 700);
    z0 = GATE.d / 2 + D;
    // the gate's foot and head on screen, and so the height the letters must have
    const depth = D * Math.cos(yaw0), yFoot = -EYE / (depth * tanV), yHead = (GATE.h - EYE) / (depth * tanV), perUnitY = (yHead - yFoot) / CAP;
    // the sheet, as a rectangle in front of the opening camera, far behind the gate
    const far = 1500, cam = new THREE.Object3D();
    cam.position.set(0, EYE, z0); cam.rotation.set(0, yaw0, 0); cam.updateMatrix();
    const wide = UNITS * perUnit * tanH * far, tall = sheet.tall * perUnitY * tanV * far;
    const cx = ((x0 + span) / 2) * tanH * far, bottom = (yFoot - sheet.foot * perUnitY) * tanV * far;
    const m = new THREE.Matrix4().makeTranslation(cx, bottom + tall / 2, -far).multiply(new THREE.Matrix4().makeScale(wide, tall, 1));
    view.setWord(sheet.t, cam.matrix.clone().multiply(m));

    const dz = routeAtZ;
    dOf = curve([0, KEY.rest, KEY.gate, KEY.slot, KEY.out, KEY.end, KEY.plan], [dz(z0), dz(z0), dz(46), dz(-36), dz(-100), D_END, D_END]);
    svOf = (d: number) => { let a = 0, b = KEY.end; for (let i = 0; i < 40; i++) { const mid = (a + b) / 2; if (dOf(mid) < d) a = mid; else b = mid; } return (a + b) / 2; };
  }

  // ---------------------------------------------------------------- scroll
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lenis = lite || calm ? null : new Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: 0.85 });
  const scrollTo = (sv: number, seconds = 1.6, now = false) => {
    const y = sv * high();
    if (lenis) lenis.scrollTo(y, now ? { immediate: true, force: true } : { duration: seconds, easing: ease, force: true });
    else scrollTo_(y, now);
  };
  const scrollTo_ = (y: number, now: boolean) => window.scrollTo({ top: y, behavior: now ? 'instant' as ScrollBehavior : 'smooth' });
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);

  // ---------------------------------------------------------------- state
  type Mode = 'walk' | 'open' | 'plan';
  let mode: Mode = 'walk';
  let planAsk = 0, planGo = 0;            // the plan asked for with the button, and how far that has got
  let clear = 0;
  let opened = -1, flight = 0, flying: { from: Pose; to: Pose; lift: number } | null = null, held: Pose | null = null;
  let reveal = 0, swap = 0, push = 0;
  let hover = -1, mx = 0, my = 0, px = -1, py = -1, lookX = 0, lookY = 0;
  let arrive = 0, last = 0;
  const wake = new Float32Array(8);
  let dim = 0;
  const body = document.body;

  const tween = (seconds: number, step: (k: number) => void, curve_ = ease) => new Promise<void>((done) => {
    const t0 = performance.now();
    const tick = (now: number) => { const k = clamp((now - t0) / (seconds * 1000)); step(curve_(k)); if (k < 1) requestAnimationFrame(tick); else done(); };
    requestAnimationFrame(tick);
  });

  // ---------------------------------------------------------------- camera
  const P = V(), Q = V(), fwd = V();
  function walkPose(sv: number): Pose & { z: number; exposure: number; d: number } {
    const d = dOf(sv) - (1 - outQuart(arrive)) * 34;
    route.getPointAt(clamp(d / ROUTE_LEN), P); route.getPointAt(clamp((d + 28) / ROUTE_LEN), Q);
    const [, turn, up, lens, exposure] = lookAt(P.z);
    const start = 1 - smooth(KEY.rest, 1.5, sv);
    const yaw = Math.atan2(-(Q.x - P.x), -(Q.z - P.z)) + turn * RAD + yaw0 * start + lookX * 3.2 * RAD, pitch = up * RAD * (1 - start) + lookY * 2 * RAD;
    fwd.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const inSlot = smooth(60, 30, P.z) * smooth(-50, -30, P.z);
    const eye = V(P.x + Math.cos(yaw) * lookX * mix(0.5, 0.12, inSlot), EYE, P.z - Math.sin(yaw) * lookX * mix(0.5, 0.12, inSlot));
    const fov = mix(fov0, lens, smooth(dOf(0), dOf(0) + 300, d));
    return { eye, target: eye.clone().addScaledVector(fwd, 80), fov, sx: 0, sy: 0, z: P.z, exposure, d };
  }
  function planPose(): Pose {
    const aspect = innerWidth / high(), tall = aspect < 1, size = tall ? Math.max(840, 150 / aspect) : Math.max(250, 700 / aspect);
    return { eye: FIELD.clone().addScaledVector(tall ? PLAN.tall : PLAN.wide, size / Math.tan(PLAN.fov * RAD / 2)), target: FIELD.clone(), fov: PLAN.fov, sx: 0, sy: tall ? -0.34 : -0.1 };
  }
  /** The photographer's frame is 16:9. The screen shows a part of it: all of its width on a wide screen, all of its height on a tall one. */
  function heroPose(k: number, v = viewAt): Pose & { window: THREE.Vector4 } {
    const w = WORKS[k].views[v] ?? WORKS[k].views[0], a = innerWidth / high(), A = 16 / 9, eye = V(...w.eye), target = V(...w.look);
    if (a >= A) { const f = A / a; return { eye, target, fov: 2 * Math.atan(Math.tan(w.fov * RAD / 2) * f) / RAD, sx: 0, sy: 0, window: new THREE.Vector4(0, (1 - f) / 2, 1, f) }; }
    const f = a / A, u0 = clamp((w.at ?? 0.64) - f / 2, 0, 1 - f), mid = (0.5 - u0) / f;      // keep the building in view
    return { eye, target, fov: w.fov, sx: -(mid * 2 - 1), sy: 0, window: new THREE.Vector4(u0, 0, f, 1) };
  }
  const apply = (p: Pose) => {
    view.camera.position.copy(p.eye); view.camera.up.set(0, 1, 0); view.camera.lookAt(p.target);
    view.lens.fov = p.fov; view.lens.sx = p.sx; view.lens.sy = p.sy;
    view.lens.near = Math.max(0.5, p.eye.y * 0.2, p.eye.distanceTo(FIELD) - 1700);
  };

  // ---------------------------------------------------------------- name tags and the strip
  const tagBox = $('.tags');
  const tags = WORKS.map((w, k) => {
    const a = document.createElement('a');
    a.className = 'tag'; a.href = `#${w.name.toLowerCase()}`; a.style.setProperty('--stem', `${56 + (k % 3) * 20}px`);
    a.innerHTML = `<b>${w.no}</b><span>${w.name}</span><em>${w.kind}</em><u>Step up to it</u>`;
    a.addEventListener('click', (e) => { e.preventDefault(); open(k); });
    a.addEventListener('pointerenter', () => { tagHover = k; });
    a.addEventListener('pointerleave', () => { if (tagHover === k) tagHover = -1; });
    tagBox.append(a);
    return { el: a, anchor: V(...w.anchor), stem: 56 + (k % 3) * 20, shown: 56 + (k % 3) * 20, wide: 0, o: 0, near: false, on: false };
  });
  let tagHover = -1;

  const ICONS = [
    '<path d="M8 0h4v20H8zM14 0h4v20h-4z"/>', '<path d="M2 20h22V3z"/>', '<path fill-rule="evenodd" d="M13 3a8.5 8.5 0 1 0 0 17a8.5 8.5 0 0 0 0-17zm0 3a5.5 5.5 0 1 1 0 11a5.5 5.5 0 0 1 0-11z"/>',
    '<path d="M2 20v-4h5v-4h5V8h5V4h7v16z"/>', '<path d="M1 6h24v5h-3v9h-5v-9H1z"/>',
    '<path fill-rule="evenodd" d="M1 4h24v16H1zM4 20v-8a2.5 2.5 0 0 1 5 0v8zM10.500 20v-8a2.5 2.5 0 0 1 5 0v8zM17 20v-8a2.5 2.5 0 0 1 5 0v8z"/>', '<path d="M3 20V2h6v18zM11 20V7h6v13zM19 20v-9h5v9z"/>',
  ];
  const strip = $('.strip');
  const stops = [{ name: 'The gate', z: 60 }, ...WORKS.map((w) => ({ name: w.name, z: w.z + 70 }))];
  const stripFrom = () => routeAtZ(160), stripAt = (d: number) => clamp((d - stripFrom()) / (D_END - stripFrom()));
  const stopEls = stops.map((s, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.innerHTML = `<svg viewBox="0 0 26 20" aria-hidden="true">${ICONS[i]}</svg><span>${i ? WORKS[i - 1].no + ' ' : ''}${s.name}</span>`;
    b.setAttribute('aria-label', s.name);
    b.addEventListener('click', () => { if (mode === 'open') return; planAsk = 0; planBtn.setAttribute('aria-pressed', 'false'); scrollTo(svOf(routeAtZ(s.z)), 3); });
    strip.append(b);
    return b;
  });
  const dot = document.createElement('i'); dot.className = 'dot'; strip.append(dot);
  const layStrip = () => stopEls.forEach((b, i) => { b.style.left = `${stripAt(routeAtZ(i ? WORKS[i - 1].z : 0)) * 100}%`; });

  // ---------------------------------------------------------------- the plan
  const planBtn = $<HTMLButtonElement>('.plan');
  planBtn.addEventListener('click', () => {
    if (mode === 'open') return;
    planAsk = planAsk ? 0 : 1; planBtn.setAttribute('aria-pressed', String(!!planAsk));
  });
  addEventListener('wheel', () => { if (planAsk && mode !== 'open') { planAsk = 0; planBtn.setAttribute('aria-pressed', 'false'); } }, { passive: true });

  // ---------------------------------------------------------------- stepping up to a work
  const slab = $('.slab'), slabPic = $<HTMLImageElement>('.slab-pic img');
  const photos = new Map<string, Promise<THREE.Texture | null>>();
  const photo = (k: number, v: number) => {
    const key = `w${k + 1}-${'abc'[v]}.webp`;
    if (!photos.has(key)) photos.set(key, loader.loadAsync(src(key)).then((t) => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; view.renderer.initTexture(t); return t; }).catch(() => null));
    return photos.get(key)!;
  };
  let viewAt = 0, busy = false;
  function fill(k: number) {
    const w = WORKS[k];
    $('.slab-no').textContent = `${w.no} / 0${WORKS.length}`; $('.slab-name').textContent = w.name; $('.slab-kind').textContent = w.kind;
    $('.slab-where').innerHTML = `${w.place}, ${w.year}<br>${w.office}`; $('.slab-text').textContent = w.text; $('.slab-cap').textContent = w.views[0].cap;
    const box = $('.slab-views'); box.textContent = '';
    w.views.slice(0, w.shots).forEach(({ cap }, v) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = v ? '' : 'on'; b.setAttribute('aria-label', cap);
      b.innerHTML = `<img src="${src(`w${k + 1}-${'abc'[v]}-s.webp`)}" alt="" loading="lazy">`;
      b.addEventListener('click', () => look(k, v));
      b.addEventListener('pointerenter', () => { photo(k, v); });
      box.append(b);
    });
    const prev = WORKS[k - 1], next = WORKS[k + 1];
    $('.slab-prev').textContent = prev ? `← ${prev.name}` : ''; $('.slab-next').textContent = next ? `${next.name} →` : '';
    if (w.shots) slabPic.src = src(`w${k + 1}-a.webp`); else slabPic.removeAttribute('src');
    slabPic.style.objectPosition = `${(w.views[0].at ?? 0.64) * 100}% 50%`;
    slab.classList.toggle('bare', !w.shots); slab.classList.toggle('single', w.shots === 1);
    viewAt = 0;
  }
  async function look(k: number, v: number) {
    if (busy || v === viewAt || k !== opened) return;
    $$('.slab-views button').forEach((b, i) => b.classList.toggle('on', i === v)); $('.slab-cap').textContent = WORKS[k].views[v].cap;
    slabPic.style.objectPosition = `${(WORKS[k].views[v].at ?? 0.64) * 100}% 50%`;
    if (lite) { viewAt = v; slabPic.src = src(`w${k + 1}-${'abc'[v]}.webp`); return; }
    busy = true;
    const from = held ?? current(), ready = photo(k, v);
    if (reveal > 0) await tween(0.5, (x) => { reveal = 1 - x; });
    viewAt = v;
    const to = heroPose(k, v);
    view.window.copy(to.window);
    held = null; flying = { from, to, lift: 0.04 };
    await tween(2.8, (x) => { flight = x; });
    held = to; flying = null; flight = 0;
    const t = await ready;
    if (t && opened === k && viewAt === v) {
      view.setPhotos(t); centreOf(k, to);
      await tween(1.4, (x) => { reveal = x; }, (x) => 1 - Math.pow(1 - x, 2.2));
    }
    busy = false;
  }
  const centreOf = (k: number, p: Pose) => {
    apply(p); view.camera.updateMatrixWorld(); view.project();
    const c = V(...(WORKS[k].views[viewAt] ?? WORKS[k].views[0]).look).project(view.camera);
    view.centre.set(clamp(c.x * 0.5 + 0.5, 0.3, 0.9), clamp(c.y * 0.5 + 0.5, 0.25, 0.75));
  };
  async function open(k: number) {
    if (busy || (mode === 'open' && opened === k) || arrive < 1) return;
    busy = true;
    const from = current(), wasOpen = mode === 'open';
    if (wasOpen) { slab.classList.remove('set'); await tween(0.45, (x) => { reveal = 1 - x; }); }
    mode = 'open'; opened = k; body.dataset.mode = 'open'; slab.inert = false; lenis?.stop();
    viewAt = 0;
    const to = heroPose(k, 0);
    view.window.copy(to.window);
    const ready = lite || !WORKS[k].shots ? Promise.resolve(null) : photo(k, 0);
    if (!wasOpen) fill(k); else setTimeout(() => fill(k), 60);
    flying = { from, to, lift: wasOpen ? 1 : 0.12 };
    setTimeout(() => slab.classList.add('set'), wasOpen ? 1500 : 1300);
    await tween(wasOpen ? 3 : 2.6, (x) => { flight = x; });
    held = to; flying = null; flight = 0;
    // leave the walk standing beside this work, for when the slab is closed
    scrollTo(svOf(routeAtZ(WORKS[k].z + 70)), 0, true);
    planAsk = 0; planBtn.setAttribute('aria-pressed', 'false');
    const t = await ready;
    if (t && opened === k) {
      view.setPhotos(t); centreOf(k, to);
      await tween(1.5, (x) => { reveal = x; }, (x) => 1 - Math.pow(1 - x, 2.2));
    }
    busy = false;
  }
  async function close() {
    if (busy || mode !== 'open') return;
    busy = true;
    slab.classList.remove('set'); body.dataset.mode = 'walk'; slab.inert = true;
    if (reveal > 0) await tween(0.55, (x) => { reveal = 1 - x; });
    const from = held ?? current();
    held = null; mode = 'walk';
    flying = { from, to: walkPose(sv), lift: 0.1 };
    await tween(2.2, (x) => { flight = x; if (flying) flying.to = walkPose(sv); });
    flying = null; flight = 0; opened = -1; lenis?.start(); busy = false;
  }
  $('.slab-close').addEventListener('click', close);
  $('.slab-prev').addEventListener('click', () => { if (opened > 0) open(opened - 1); });
  $('.slab-next').addEventListener('click', () => { if (opened < WORKS.length - 1) open(opened + 1); });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (mode === 'open') close(); else if (planAsk) planBtn.click(); }
    if (mode === 'open' && e.key === 'ArrowRight' && opened < WORKS.length - 1) open(opened + 1);
    if (mode === 'open' && e.key === 'ArrowLeft' && opened > 0) open(opened - 1);
  });
  for (const a of $$('[data-top], .mark')) a.addEventListener('click', (e) => { e.preventDefault(); if (mode === 'open') return; planAsk = 0; planBtn.setAttribute('aria-pressed', 'false'); scrollTo(0, 3); });

  // ---------------------------------------------------------------- pointer
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = V();
  const aimAt = () => {
    if (px < 0 || mode === 'open' || busy) return -1;
    ndc.set((px / innerWidth) * 2 - 1, 1 - (py / high()) * 2);
    ray.setFromCamera(ndc, view.camera);
    let best = -1, near = 1e9;
    TARGETS.forEach((boxes, w) => { for (const b of boxes) { if (!b.containsPoint(view.camera.position) && ray.ray.intersectBox(b, hit)) { const d = hit.distanceTo(view.camera.position); if (d < near) { near = d; best = w - 1; } } } });
    return near < (planGo > 0.5 ? 1e9 : 640) ? best : -1;
  };
  if (!touch) {
    addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; mx = (e.clientX / innerWidth) * 2 - 1; my = (e.clientY / high()) * 2 - 1; });
    document.documentElement.addEventListener('pointerleave', () => { px = py = -1; mx = my = 0; });
  }
  canvas.addEventListener('click', (e) => {
    if (mode === 'open') { if (!lite) close(); return; }
    px = e.clientX; py = e.clientY;
    const k = aimAt();
    if (k >= 0 && sv > KEY.out - 0.4) open(k);
    if (touch) px = py = -1;
  });

  // ---------------------------------------------------------------- words
  const says = {
    lede: $('.lede'), cue: $('.cue'), s1: $('.say-1'), s2: $('.say-2'), field: $('.field'), end: $('.end'),
  };
  const put = (el: HTMLElement, o: number, y: number) => {
    const key = `${o.toFixed(3)},${y.toFixed(1)}`;
    if (el.dataset.at === key) return;
    el.dataset.at = key; el.style.opacity = o.toFixed(3); el.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`;
  };

  // ---------------------------------------------------------------- frame
  const dbg = { sv: query.has('sv') ? +query.get('sv')! : NaN, hero: query.has('hero') ? +query.get('hero')! : -1, v: query.has('v') ? +query.get('v')! : 0, plan: query.has('plan'), clean: query.has('clean'), reveal: NaN };
  let sv = 0, pose: Pose = walkPose(0);
  const current = () => ({ eye: pose.eye.clone(), target: pose.target.clone(), fov: pose.fov, sx: pose.sx, sy: pose.sy });
  const scr = V();
  function frame(ms: number) {
    const t = ms / 1000, dt = Math.min(0.05, t - last || 0.016); last = t;
    lenis?.raf(ms);
    view.resize(innerWidth, high(), devicePixelRatio);
    sv = Number.isNaN(dbg.sv) ? scrollY / high() : dbg.sv;
    if (arrive < 1) arrive = Math.min(1, arrive + dt / 2.6);
    lookX = damp(lookX, mode === 'open' ? 0 : -mx, 3, dt); lookY = damp(lookY, mode === 'open' ? 0 : -my, 3, dt);

    // the camera: the walk, bent towards the plan at the end of the page or on request; or in flight to or from a work
    const walk = walkPose(sv);
    planGo = clamp(planGo + (planAsk ? dt : -dt) / 2.8);
    const lift = smooth(KEY.end, KEY.plan, sv), asked = ease(planGo), plan = mode === 'open' && !flying ? 0 : Math.max(asked, lift);
    let ground: Pose = walk;
    if (lift > 0.001 || asked > 0.001) {
      const top = planPose();
      if (lift > 0.001) ground = between(between(walk, CRANE, lift), between(CRANE, top, lift), lift);
      if (asked > 0.001) ground = between(ground, top, asked);
    }
    if (flying) pose = between(flying.from, flying.to, flight, flying.lift);
    else if (held) { pose = held; const h = heroPose(opened); held = h; view.window.copy(h.window); }
    else pose = ground;
    if (dbg.hero >= 0) { const h = heroPose(dbg.hero, dbg.v); pose = h; view.window.copy(h.window); }
    if (dbg.plan) pose = planPose();
    if (body.classList.contains('clean') !== dbg.clean) body.classList.toggle('clean', dbg.clean);
    apply(pose);

    // the air: thick on the ground, clear from above; a bank of mist hides the field until you are through the gate
    const planish = smooth(40, 1500, pose.eye.y);
    clear += ((mode === 'open' ? 1 : 0) - clear) * Math.min(1, dt * 1.4);          // the air thins a little around a building you have stepped up to
    view.fog = mix(1, 0.045, smooth(0.15, 0.95, planish)) * mix(1, 0.6, clear);
    view.veil = (1 - smooth(-4, -40, walk.z)) * (1 - planish) * (mode === 'open' || dbg.hero >= 0 ? 0 : 1);
    view.wordShow = (1 - smooth(60, 24, walk.z)) * (1 - plan) * (mode === 'open' || dbg.hero >= 0 ? 0 : 1) * smooth(0, 0.5, arrive);
    view.exposure = mix(walk.exposure, 1, Math.max(planish, flying || held || dbg.hero >= 0 ? 1 : 0)) * mix(1, 1.08, planish);
    view.paper = smooth(0.45, 1, planish); view.grain = dbg.clean ? 0 : 0.045;
    view.shafts = 1 - planish;
    view.fade = smooth(0, 0.42, arrive);
    view.showMen(planish < 0.6 && !dbg.clean);
    view.reveal = Number.isNaN(dbg.reveal) ? reveal : dbg.reveal; view.swap = swap;
    push = mode === 'open' && reveal >= 1 ? damp(push, 0.04, 0.22, dt) : damp(push, 0, 4, dt);
    view.push = push; view.lean.set(damp(view.lean.x, mode === 'open' ? -mx : 0, 2.5, dt), damp(view.lean.y, mode === 'open' ? my : 0, 2.5, dt));


    // what the hand is on
    const aim = touch ? -1 : tagHover >= 0 ? tagHover : aimAt();
    if (aim !== hover) { hover = aim; body.classList.toggle('aim', hover >= 0 && sv > KEY.out - 0.4); }
    const lit = sv > KEY.out - 0.4 && mode !== 'open' ? hover : mode === 'open' ? -2 : -1;
    for (let k = 0; k < 6; k++) wake[k + 1] = damp(wake[k + 1], lit === k ? 1 : 0, 6, dt);
    dim = damp(dim, lit >= 0 ? 1 : 0, 5, dt);
    view.wake.set(wake); view.dim = dim;

    view.render(t);

    // ---- the page over it
    const inside = smooth(52, 34, walk.z) * smooth(-40, -28, walk.z), under = smooth(-640, -655, walk.z) * smooth(-770, -750, walk.z);
    const light = mode === 'open' ? 0 : inside > 0.5 || under > 0.5 ? 1 : 0;
    if (body.dataset.text !== (light ? 'light' : 'dark')) body.dataset.text = light ? 'light' : 'dark';
    body.classList.toggle('intro', sv < KEY.gate - 0.6 && planGo < 0.3);
    body.classList.toggle('planned', plan > 0.5);
    const a = outQuart(smooth(0.25, 1, arrive));
    put(says.lede, a * (1 - smooth(0.08, 0.5, sv)), (1 - a) * 44 - sv * 90);
    put(says.cue, a * (1 - smooth(0.04, 0.3, sv)), (1 - a) * 44);
    const quiet = mode === 'open' ? 0 : 1 - plan;
    const say = (el: HTMLElement, i0: number, i1: number, o0: number, o1: number) => { const i = smooth(i0, i1, sv), o = smooth(o0, o1, sv); put(el, i * (1 - o) * quiet, (1 - outQuart(i)) * 46 - o * 40); };
    say(says.s1, 0.42, 0.8, 1.22, 1.5); say(says.s2, 1.5, 1.85, 2.2, 2.5); say(says.field, KEY.out - 0.5, KEY.out - 0.05, KEY.out + 0.7, KEY.out + 1.05);
    const endIn = Math.max(smooth(KEY.plan - 0.5, KEY.plan - 0.05, sv), smooth(0.75, 1, planGo)) * (mode === 'open' ? 0 : 1);
    put(says.end, endIn, (1 - outQuart(endIn)) * 46); says.end.classList.toggle('live', endIn > 0.9);

    // name tags: on the walk, the work you are at, the one after it and the one the hand is on; in the plan, all six
    const W = innerWidth, H = high(), cam = view.camera;
    let nearest = -1, nearD = 190, next = -1;
    WORKS.forEach((w, k) => { const d = Math.abs(walk.z - w.z); if (d < nearD) { nearD = d; nearest = k; } });
    for (let k = 0; k < WORKS.length && next < 0; k++) if (k !== nearest && WORKS[k].z < walk.z - 30) next = k;
    const rank = (k: number) => (hover === k ? 0 : k === nearest ? 1 : k === next ? 2 : 3);
    const taken: number[][] = [];
    for (const k of [0, 1, 2, 3, 4, 5].sort((i, j) => rank(i) - rank(j))) {
      const g = tags[k];
      scr.copy(g.anchor).project(cam);
      const behind = scr.z > 1 || scr.z < -1, x = (scr.x * 0.5 + 0.5) * W, y = (1 - (scr.y * 0.5 + 0.5)) * H;
      const dist = g.anchor.distanceTo(cam.position);
      let o = behind || x < -40 || x > W - 90 ? 0 : 1;
      o *= mix(smooth(700, 540, dist) * smooth(26, 60, dist) * (rank(k) < 3 ? 1 : 0), 1, smooth(0.5, 0.9, plan));
      o *= smooth(KEY.out - 0.5, KEY.out + 0.1, sv) * (flying ? 0 : 1) * (plan < 0.5 && y < 84 + g.stem ? smooth(40, 84 + g.stem, y) : 1);
      // a name must not sit on another: on the walk the lesser one gives way; in the plan each takes the shortest stem that clears the rest
      if (!g.wide) g.wide = g.el.offsetWidth + 14;
      const clear = (st: number) => { const t0 = y - st - 15, b = [x - 8, t0, x + g.wide, t0 + (W < H && plan > 0.5 ? 28 : 50)]; return taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]) ? null : b; };
      let stem = g.stem, box = o > 0.05 ? clear(stem) : null;
      if (plan > 0.5 && o > 0.05) for (const st of W < H ? [14, 40, 66, 92] : [44, 100, 156, 212]) { stem = st; box = clear(st); if (box) break; }
      if (o > 0.05) { if (box) taken.push(box); else o = 0; }
      const top = y - stem - 9;
      if (stem !== g.shown) { g.shown = stem; g.el.style.setProperty('--stem', `${stem}px`); }
      g.o = damp(g.o, o, 8, dt);
      const on = hover === k && mode !== 'open', near = (nearest === k && plan < 0.5) || on || plan > 0.8;
      if (on !== g.on) { g.on = on; g.el.classList.toggle('on', on); }
      if (near !== g.near) { g.near = near; g.el.classList.toggle('near', near); }
      g.el.style.opacity = g.o.toFixed(3);
      g.el.classList.toggle('shut', g.o < 0.3);
      g.el.style.transform = `translate3d(${x.toFixed(1)}px,${top.toFixed(1)}px,0)`;
    }

    // the strip
    const at = stripAt(walk.d);
    dot.style.transform = `translate3d(${(at * strip.clientWidth).toFixed(1)}px,0,0)`;
    let here = -1; stops.forEach((_, i) => { if (Math.abs(walk.z - (i ? WORKS[i - 1].z : 0)) < 70) here = i; });
    stopEls.forEach((b, i) => b.classList.toggle('here', i === here));

    requestAnimationFrame(frame);
  }

  addEventListener('resize', () => { compose(); layStrip(); });
  compose(); layStrip();
  view.resize(innerWidth, high(), devicePixelRatio);
  apply(walkPose(0)); view.fade = 0; view.render(0);          // compile everything before the page is shown
  // What a frame really costs here (rAF intervals cannot say: browsers cap them). A machine that needs longer gets a smaller picture from the start.
  if (!lite) {
    const gl = view.renderer.getContext(), px = new Uint8Array(4);
    const frameMs = () => { const t0 = performance.now(); for (let i = 0; i < 4; i++) { view.render(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t0) / 4; };
    frameMs();
    const ms = frameMs();
    view.quality = query.has('q') ? +query.get('q')! : ms > 14 ? 0.68 : ms > 8.5 ? 0.84 : 1;
    view.resize(innerWidth, high(), devicePixelRatio);
  }
  requestAnimationFrame(() => requestAnimationFrame(() => { body.classList.remove('loading'); requestAnimationFrame(frame); }));
  Object.assign(window as unknown as Record<string, unknown>, { ready: true, monolith: { open, close, look: (v: number) => look(opened, v), view, scrollTo, dbg, svAt: (z: number) => svOf(routeAtZ(z)), state: () => ({ sv, mode, opened, hover, reveal, plan: planGo, z: pose.eye.z }) } });
}
start();
