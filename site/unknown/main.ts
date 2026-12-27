import '@fontsource/michroma/400.css';
import '@fontsource-variable/azeret-mono/wght.css';
import './style.css';
import * as THREE from 'three';
import { Renderer } from './render';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

const query = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const root = document.documentElement;

// Dev only (gone from the build): the shared dev server reloads every open page whenever another
// hero's script changes. Decline those; still reload for this page's own files.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]unknown|public[\\/]unknown)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/unknown/');
  if (!mine) { console.info('[unknown] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

const canvas = $<HTMLCanvasElement>('#gl');
const R = new Renderer(canvas, lite);
const WIDE = '"Michroma", "Eurostile Extended", sans-serif';

// ---------------------------------------------------------------- layout
type Layout = { bx: number; top: number; share: number; horizon: number };
let L: Layout;
let D = 3, centreY = 0.55;
function layout(w: number, h: number): Layout {
  const narrow = w < 760;
  const gut = narrow ? 16 : Math.max(16, Math.min(38, w * 0.023));
  // the wordmark spans the page under the bar; the helmet rises into its lower half
  const wm = R.drawWordmark('UNKNOWN', WIDE, gut, narrow ? 70 : 74, w - gut * 2, h * (narrow ? 0.1 : 0.21));
  const cap = wm.bottom - wm.top;
  root.style.setProperty('--wm-bottom', `${wm.bottom.toFixed(1)}px`);
  return narrow
    ? { bx: 0.5, top: (wm.bottom + 40) / h, share: Math.min(0.44, (w * 0.92) / 1.05 / h), horizon: 0.2 }
    : { bx: 0.5, top: (wm.top + cap * 0.6) / h, share: 0.74, horizon: 0.13 };
}

function placeCamera(px = 0, py = 0) {
  const { w, h } = R;
  const cam = R.camera;
  const height = R.bust!.height;
  const vis = height / L.share;
  D = vis / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  centreY = height - vis * (0.5 - L.top);
  // a small orbit with the hand gives the plate, the stars and the motes their depth
  const a = px * 0.07, b = py * 0.035;
  cam.position.set(Math.sin(a) * D, centreY + 0.02 + Math.sin(b) * D, Math.cos(a) * D);
  cam.lookAt(0, centreY, 0);
  cam.setViewOffset(w, h, -(L.bx - 0.5) * w, 0, w, h);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

function resize() {
  // the canvas's own height: on a phone it stays a little taller than the window while the address bar shows
  const w = innerWidth, h = canvas.clientHeight;
  R.resize(w, h);
  L = layout(w, h);
  if (R.bust) placeCamera(par.x, par.y);
  R.postMat.uniforms.glowAt.value.set(L.bx, 1 - (L.top + 0.3));
  // the planet: a wide sphere whose top edge is the horizon
  const rad = Math.max(w, h) * 1.45 * R.dpr;
  R.postMat.uniforms.planet.value.set(w * 0.5 * R.dpr, L.horizon * h * R.dpr - rad, rad);
}

// ---------------------------------------------------------------- pointer, wheel
const P = { x: innerWidth * 0.5, y: innerHeight * 0.5, px: 0, py: 0, present: false, moved: false, vx: 0, vy: 0, last: -1e9 };
P.px = P.x; P.py = P.y;
addEventListener('pointermove', (e) => {
  P.x = e.clientX; P.y = e.clientY;
  if (!P.present) { P.px = P.x; P.py = P.y; }
  P.present = true; P.moved = true; P.last = performance.now();
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { P.present = false; });
addEventListener('blur', () => { P.present = false; });

let spin = 0, spinUntil = 0;
const addSpin = (v: number) => { spin = clamp(spin + v, -5, 5); spinUntil = performance.now() + 1600; };
addEventListener('wheel', (e) => addSpin((e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.0045), { passive: true });
let touchY = 0;
addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; }, { passive: true });
addEventListener('touchmove', (e) => {
  const y = e.touches[0].clientY;
  addSpin((touchY - y) * 0.012);
  touchY = y;
}, { passive: true });

// ---------------------------------------------------------------- tags pinned to the bust
const tags = $$('.tag').map((el) => ({ el, key: el.dataset.tag!, near: 0 }));
const leads = $<SVGSVGElement>('.leads');
const NS = 'http://www.w3.org/2000/svg';
const leadEls = tags.map(() => {
  const g = document.createElementNS(NS, 'g');
  const path = document.createElementNS(NS, 'path');
  const dot = document.createElementNS(NS, 'circle');
  dot.setAttribute('r', '2.2');
  g.append(path, dot);
  leads.append(g);
  return { g, path, dot };
});
const OFF: Record<string, [number, number, boolean]> = { visor: [180, 6, false], seal: [160, 18, false], suit: [-170, -38, true] };
const v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), e3 = new THREE.Vector3();
function placeTags(show: number) {
  if (R.w < 760) return;
  const m = R.mesh!.matrixWorld;
  const cam = R.camera;
  tags.forEach((tag, i) => {
    const a = R.bust!.anchors[tag.key];
    v3.copy(a).applyMatrix4(m);
    n3.set(a.x, 0, a.z + 0.05).normalize().transformDirection(m);
    const facing = n3.dot(e3.copy(cam.position).sub(v3).normalize());
    v3.project(cam);
    const x = (v3.x * 0.5 + 0.5) * R.w, y = (-v3.y * 0.5 + 0.5) * R.h;
    const [ox, oy, left] = OFF[tag.key];
    const tx = x + ox, ty = y + oy;
    const near = P.present ? smooth(220, 60, Math.hypot(P.x - x, P.y - y)) : 0;
    tag.near += (near - tag.near) * 0.1;
    const vis = smooth(0.05, 0.4, facing) * show;
    tag.el.classList.toggle('left', left);
    tag.el.style.transform = `translate(${(left ? tx - tag.el.offsetWidth : tx).toFixed(1)}px, ${(ty - 8).toFixed(1)}px)`;
    tag.el.style.opacity = (vis * (0.78 + 0.22 * tag.near)).toFixed(3);
    tag.el.classList.add('on');
    const { path, dot, g } = leadEls[i];
    const mx = x + ox * 0.42;
    path.setAttribute('d', `M${x.toFixed(1)},${y.toFixed(1)} L${mx.toFixed(1)},${ty.toFixed(1)} L${(tx - (left ? -6 : 6)).toFixed(1)},${ty.toFixed(1)}`);
    dot.setAttribute('cx', x.toFixed(1));
    dot.setAttribute('cy', y.toFixed(1));
    g.style.opacity = (vis * (0.7 + 0.3 * tag.near)).toFixed(3);
  });
}

// ---------------------------------------------------------------- motion state
let time = 0, t0 = 0, last = 0, loaded = false;
let yaw = -0.7, yawV = 0.05, pitch = 0.04, pitchV = 0;
const par = { x: 0, y: 0 };
let lensAmt = 0, lensX = 0, lensY = 0;
const AUTO = still ? 0.05 : 0.17;          // rad/s when nobody is looking
const visorW = new THREE.Vector3(), visorN = new THREE.Vector3(), edgeW = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
const debug = query.has('debug');
const manual = query.has('manual');

function frame(now: number) {
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
  last = now;
  step(dt, now);
  if (!manual) requestAnimationFrame(frame);
}

function step(dt: number, now = performance.now()) {
  time += dt;
  if (!loaded) return;
  const since = time - t0;
  const engaged = P.present && now - P.last < 2600 && since > 2.6;

  // ---- yaw: a slow turn on its own; it turns to meet a moving hand; the wheel spins it
  if (spin !== 0) { yawV += spin; spin = 0; }
  if (engaged && now > spinUntil) {
    const cx = L.bx * R.w;
    const gaze = Math.tanh(((P.x - cx) / (R.w * 0.42)) * 1.3) * 0.72;
    const target = gaze + Math.round((yaw - gaze) / (Math.PI * 2)) * Math.PI * 2;
    const k = 7;
    yawV += (k * (target - yaw) - 2 * Math.sqrt(k) * 0.85 * yawV) * dt;
  } else {
    // lingers while it faces us, passes its back more quickly
    const away = 0.5 - 0.5 * Math.cos(yaw);
    yawV = damp(yawV, (since < 2.6 ? 1.6 : 1) * AUTO * (0.35 + 1.7 * away * away), now < spinUntil ? 0.9 : 1.4, dt);
  }
  yaw += yawV * dt;
  const tp = engaged ? Math.tanh(((P.y - (L.top + 0.2) * R.h) / (R.h * 0.5)) * 1.1) * 0.18 : Math.sin(time * 0.13) * 0.035;
  pitchV += (9 * (tp - pitch) - 2 * 3 * 0.9 * pitchV) * dt;
  pitch += pitchV * dt;
  R.pivot.rotation.set(pitch, yaw, -yawV * 0.012);

  // ---- camera: a small orbit with the hand
  const hx = P.present ? (P.x / R.w - 0.5) * 2 : 0, hy = P.present ? (P.y / R.h - 0.5) * 2 : 0;
  par.x = damp(par.x, hx, 2.2, dt);
  par.y = damp(par.y, hy, 2.2, dt);
  placeCamera(par.x, par.y);
  R.postMat.uniforms.par.value.set(par.x, -par.y);

  // ---- the hand in the dust
  const dx = P.x - P.px, dy = P.y - P.py;
  P.vx = damp(P.vx, dx / Math.max(dt, 1e-3), 18, dt);
  P.vy = damp(P.vy, dy / Math.max(dt, 1e-3), 18, dt);
  const speed = Math.hypot(P.vx, P.vy);
  const aspect = R.w / R.h;
  const su = R.dust!.sim.uniforms;
  su.uA.value.set(((P.px / R.w) * 2 - 1) * aspect, 1 - (P.py / R.h) * 2);
  su.uB.value.set(((P.x / R.w) * 2 - 1) * aspect, 1 - (P.y / R.h) * 2);
  const on = P.present && since > 2.4 ? 1 : 0;
  su.uBrush.value = on * (0.45 + 0.55 * clamp(speed / 1400)) * (1 - 0.85 * lensAmt);
  su.uRadius.value = (R.w < 760 ? 0.17 : 0.2) * (0.85 + 0.3 * clamp(speed / 2000));
  const wpp = (2 * D * Math.tan(THREE.MathUtils.degToRad(R.camera.fov / 2))) / R.h;
  right.setFromMatrixColumn(R.camera.matrixWorld, 0);
  up.setFromMatrixColumn(R.camera.matrixWorld, 1);
  const push = right.multiplyScalar(P.vx * wpp * 0.55).add(up.multiplyScalar(-P.vy * wpp * 0.55));
  if (push.length() > 2.5) push.setLength(2.5);
  su.uPush.value.copy(push);
  su.uDecay.value = since < 5 ? 0.62 : 0.3;
  // the wordmark's grains feel the same hand
  const tu = R.title.sim.uniforms;
  tu.uA.value.copy(su.uA.value);
  tu.uB.value.copy(su.uB.value);
  tu.uAspect.value = aspect;
  tu.uRadius.value = su.uRadius.value;
  tu.uBrush.value = on * (0.45 + 0.55 * clamp(speed / 1400));
  tu.uPush.value.set((P.vx / R.w) * 0.35, (-P.vy / R.h) * 0.35);
  tu.uDecay.value = since < 4 ? 0.7 : 0.3;
  R.titleShow = smooth(0.1, 1.2, since);
  R.titleLetters = smooth(0, 0.3, since);
  (R.dust!.points.material as THREE.RawShaderMaterial).uniforms.uShow.value = smooth(0.0, 1.4, since);
  P.px = P.x; P.py = P.y;

  // ---- the visor bends light around the cursor when the hand is over it and it faces us
  R.pivot.updateMatrixWorld(true);
  const b = R.bust!;
  const mw = R.mesh!.matrixWorld;
  visorW.copy(b.visorC).applyMatrix4(mw);
  visorN.set(0, 0, 1).transformDirection(mw);
  const front = visorN.dot(e3.copy(R.camera.position).sub(visorW).normalize());
  const vs = visorW.clone().project(R.camera);
  const vsx = (vs.x * 0.5 + 0.5) * R.w, vsy = (-vs.y * 0.5 + 0.5) * R.h;
  edgeW.set(b.visorC.x + b.visorR * 0.8, b.visorC.y, b.visorC.z).applyMatrix4(mw).project(R.camera);
  const vr = Math.max(20, Math.abs((edgeW.x * 0.5 + 0.5) * R.w - vsx));
  const over = P.present && since > 2.4 ? smooth(1.05, 0.7, Math.hypot(P.x - vsx, (P.y - vsy) * 0.9) / vr) * smooth(0.55, 0.85, front) : 0;
  lensAmt = damp(lensAmt, over, 6, dt);
  lensX = damp(lensX, P.x, 14, dt);
  lensY = damp(lensY, P.y, 14, dt);
  R.sceneMat.uniforms.lens.value.set(lensX * R.dpr, (R.h - lensY) * R.dpr, Math.max(0, lensAmt));

  R.postMat.uniforms.skyAmt.value = smooth(0, 1.6, since);
  R.render(time, dt);
  placeTags(smooth(3.0, 4.2, since));
}

// ---------------------------------------------------------------- start
const bar = $<HTMLElement>('.load-line');
async function start() {
  await Promise.all([
    document.fonts.load(`100px ${WIDE}`, 'UNKNOWN').catch(() => undefined),
  ]);
  resize();
  try {
    await R.load(base, (p) => bar.style.setProperty('--p', p.toFixed(3)));
  } catch (e) {
    console.error(e);
    return;
  }
  resize();
  placeCamera();
  R.gl.compile(R.scene, R.camera);
  R.render(0, 1 / 60);
  loaded = true;
  t0 = time;
  requestAnimationFrame(() => root.classList.add('ready'));
}
addEventListener('resize', resize);
start();
if (!manual) requestAnimationFrame(frame);

if (debug || manual) {
  Object.assign(window, {
    unk: {
      R, P, step: (dt = 1 / 60) => step(dt, performance.now()),
      point: (x: number, y: number) => { P.x = x; P.y = y; P.present = true; P.moved = true; P.last = performance.now(); },
      leave: () => { P.present = false; },
      wheel: (d: number) => addSpin(d * 0.0045),
      state: () => ({ yaw, yawV, time: time - t0 }),
    },
  });
}
