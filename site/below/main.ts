import '@fontsource/marcellus/400.css';
import '@fontsource-variable/chivo-mono/wght.css';
import '@fontsource/gloock/400.css';
import './style.css';
import * as THREE from 'three';
import { Renderer } from './render';
import { Logbook, SIGHTINGS } from './log';
import { onBonnet } from './helmet';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const root = document.documentElement;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]below|public[\\/]below)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/below/');
  if (!mine) { console.info('[below] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

const canvas = $<HTMLCanvasElement>('#gl');
const R = new Renderer(canvas, lite);
const LOG = new Logbook();
if (query.has('ink')) R.printMat.uniforms.uInk.value = Number(query.get('ink'));

// ---------------------------------------------------------------- the timeline, in screens of scroll
const T = {
  descend: [0.1, 1.12], lamp: [0.72, 1.1], deepCopy: 0.8,
  turn: [1.35, 1.8],         // the helmet turns to face us
  dolly: [1.5, 2.38],        // and we go in through its faceplate
  inside: 2.38,              // from here we look out of it
  rimIn: [2.4, 2.95],
  first: 3.45, gap: 0.95,    // a sighting every ~screen
  ascend: [7.8, 8.85],
  rimOut: [8.35, 9.0],
  window: [8.25, 9.3],
  surface: 8.95,
  end: 9.6,
} as const;
const sAt = (i: number) => T.first + i * T.gap;
const ramp = (r: readonly number[], s: number) => smooth(r[0], r[1], s);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------------------------------------------------------------- layout
let W = innerWidth, H = innerHeight;
let narrow = W < 760;
const look = new THREE.Vector3();
function layout() {
  // the canvas's own height: on a phone it stays a little taller than the window while the address bar shows
  W = innerWidth; H = canvas.clientHeight; narrow = W < 760;
  R.resize(W, H);
  LOG.resize(W, H);
  const gut = Math.max(16, Math.min(36, W * 0.022));
  // the wordmark lies across the water behind the bonnet
  const top = narrow ? 70 : Math.max(64, H * 0.115);
  const wm = R.drawWordmark('BELOW', '"Marcellus", serif', top, narrow ? W * 0.3 : H * 0.42, narrow ? gut : gut + W * 0.005);
  root.style.setProperty('--wm-bottom', `${wm.bottom.toFixed(1)}px`);
  placeCamera();
  buildScale();
}

function placeCamera() {
  const cam = R.camera;
  // fit the helmet: height on wide screens, width on narrow ones
  const share = narrow ? 0.56 : 0.82;
  const vis = 1.98 / share;                         // world units visible vertically
  const fovV = THREE.MathUtils.degToRad(cam.fov);
  let D = vis / 2 / Math.tan(fovV / 2);
  if (narrow) { const fovH = 2 * Math.atan(Math.tan(fovV / 2) * cam.aspect); D = Math.max(D, (2.05 / 0.98) / 2 / Math.tan(fovH / 2)); }
  // the helmet sits low in the frame, its crown under the wordmark's top
  const cy = narrow ? 1.0 : 0.9;
  const tilt = THREE.MathUtils.degToRad(7);
  look.set(0, cy, 0);
  cam.position.set(0, cy + Math.sin(tilt) * D, Math.cos(tilt) * D);
  cam.lookAt(look);
  cam.updateMatrixWorld();
}

// ---------------------------------------------------------------- the gauge
const gauge = $('.gauge'), scale = $('.scale'), reading = $('.reading');
const MIN_D = 38, MAX_D = 1240, BOTTOM = 8400;
const depthAt = (d: number) => MIN_D * Math.pow(MAX_D / MIN_D, d);
const yAt = (m: number) => clamp(Math.log(Math.max(m, MIN_D) / MIN_D) / Math.log(BOTTOM / MIN_D));
function buildScale() {
  scale.innerHTML = '';
  const hgt = gauge.clientHeight;
  for (const m of [50, 70, 100, 150, 200, 300, 500, 700, 1000, 1500, 2000, 3000, 5000, 7000, 8000]) {
    const b = document.createElement('b');
    const major = [100, 200, 500, 1000, 2000, 5000, 8000].includes(m);
    if (major) { b.className = 'major'; const sp = document.createElement('span'); sp.textContent = m.toLocaleString('en-GB'); b.append(sp); }
    b.style.top = `${(yAt(m) * hgt).toFixed(1)}px`;
    scale.append(b);
  }
}
/** Metres below the surface at scroll position s (screens). */
function metresAt(s: number, d1: number) {
  if (s < T.inside) return depthAt(d1);
  if (s < T.ascend[0]) {
    const stops = [[T.inside, MAX_D], ...SIGHTINGS.map((g, i) => [sAt(i), g.depth])];
    for (let i = 0; i < stops.length - 1; i++) {
      const [s0, m0] = stops[i], [s1, m1] = stops[i + 1];
      if (s <= s1) return m0 * Math.pow(m1 / m0, smooth(s0, s1, s));
    }
    return SIGHTINGS[SIGHTINGS.length - 1].depth;
  }
  const k = ramp(T.ascend, s);
  return SIGHTINGS[SIGHTINGS.length - 1].depth * Math.pow(1 - k, 2.2);
}
const out = Object.fromEntries($$('[data-r]').map((e) => [e.dataset.r!, e]));
let lastRead = '';
function updateReadings(m: number) {
  m = Math.max(0, m);
  const bar = 1.013 + m / 10.06;
  const temp = m < MAX_D ? 4.1 + (12.6 - 4.1) * (1 - smooth(0, 1, yAt(m) / yAt(MAX_D) * 1.15)) : 4.1 - 2.6 * smooth(MAX_D, 6000, m);
  const light = 100 * Math.exp(-m * 0.0228);
  const fmtL = light >= 10 ? light.toFixed(0) : light >= 0.1 ? light.toFixed(1) : light >= 0.001 ? light.toFixed(3) : '0.000';
  const str = `${m < 100 ? m.toFixed(1) : Math.round(m).toLocaleString('en-GB')} m|${bar.toFixed(1)} bar|${temp.toFixed(1)} °C|${fmtL} %`;
  if (str === lastRead) return;
  lastRead = str;
  const [a, b, c, e] = str.split('|');
  out.depth.textContent = a; out.bar.textContent = b; out.temp.textContent = c; out.light.textContent = e;
  const y = yAt(m);
  reading.style.setProperty('--y', `${(y * gauge.clientHeight - 6).toFixed(1)}px`);
  reading.style.setProperty('--d', y.toFixed(3));
}

// ---------------------------------------------------------------- pointer
const P = { x: W / 2, y: H / 2, px: W / 2, py: H / 2, present: false, last: 0, speed: 0 };
addEventListener('pointermove', (e) => {
  if (!P.present) { P.px = e.clientX; P.py = e.clientY; }
  P.x = e.clientX; P.y = e.clientY; P.present = true; P.last = performance.now();
}, { passive: true });
document.addEventListener('pointerleave', () => { P.present = false; });
addEventListener('blur', () => { P.present = false; });
let drop: THREE.Vector4 | null = null;
addEventListener('pointerdown', (e) => {
  if ((e.target as HTMLElement).closest('a, button')) return;
  drop = new THREE.Vector4(e.clientX, e.clientY, 9, 1.6);
  if (mode === 'log') tap = 1; else burstAtCursor(e.clientX, e.clientY, 7);
});

// ---------------------------------------------------------------- scroll: the descent
let scrollS = scrollY / innerHeight;
addEventListener('scroll', () => { scrollS = scrollY / innerHeight; }, { passive: true });
$('.descend').addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: (T.rimIn[1] + 0.1) * innerHeight, behavior: 'smooth' }); });
let mode: 'helmet' | 'log' = 'helmet';
let tap = 0;

// ---------------------------------------------------------------- sound: water, and bubbles
const soundBtn = $<HTMLButtonElement>('.sound');
let ac: AudioContext | null = null, master: GainNode | null = null, bed: AudioBuffer | null = null, bedSrc: AudioBufferSourceNode | null = null;
let soundOn = false;
async function startSound() {
  if (!ac) {
    ac = new AudioContext();
    master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(master);
    (master as unknown as { lp: BiquadFilterNode }).lp = lp;
    const buf = await (await fetch(`${base}below/water.mp3`)).arrayBuffer();
    bed = await ac.decodeAudioData(buf);
  }
  await ac.resume();
  if (!bedSrc && bed) {
    bedSrc = ac.createBufferSource(); bedSrc.buffer = bed; bedSrc.loop = true;
    bedSrc.connect((master as unknown as { lp: BiquadFilterNode }).lp); bedSrc.start();
  }
  master!.gain.cancelScheduledValues(ac.currentTime);
  master!.gain.setTargetAtTime(0.9, ac.currentTime, 0.6);
}
function stopSound() { if (ac && master) { master.gain.cancelScheduledValues(ac.currentTime); master.gain.setTargetAtTime(0, ac.currentTime, 0.3); } }
soundBtn.addEventListener('click', () => {
  soundOn = !soundOn;
  soundBtn.setAttribute('aria-pressed', String(soundOn));
  if (soundOn) startSound(); else stopSound();
});
/** A bubble: a short upward chirp with a quick decay, the way air sounds leaving a valve. */
function blip(size: number, delay = 0) {
  if (!soundOn || !ac || !master) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  const f0 = 260 + (1 - size) * 900 + Math.random() * 120;
  o.type = 'sine';
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f0 * (2.2 + Math.random()), t + 0.05 + size * 0.04);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.05 + size * 0.05, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09 + size * 0.06);
  o.connect(g); g.connect((master as unknown as { lp: BiquadFilterNode }).lp);
  o.start(t); o.stop(t + 0.2);
}

function bellStrike(v = 1) {
  if (!soundOn || !ac || !master) return;
  const t = ac.currentTime;
  const f = 196;
  for (const [ratio, amp, dec] of [[0.5, 0.5, 3.2], [1, 1, 2.6], [1.19, 0.45, 2.2], [1.5, 0.35, 1.8], [2, 0.3, 1.4], [2.74, 0.18, 0.9], [3.76, 0.1, 0.6]]) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = f * ratio * (1 + (Math.random() - 0.5) * 0.004);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045 * amp * v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dec * 1.4);
    o.connect(g); g.connect((master as unknown as { lp: BiquadFilterNode }).lp);
    o.start(t); o.stop(t + dec * 1.5);
  }
}

// ---------------------------------------------------------------- bubbles
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
function breathe(n: number, size = 0.022) {
  const p = R.exhaustWorld(tmp);
  R.emit(p, n, size, 0.03, 0.15);
  for (let i = 0; i < Math.min(6, n); i++) blip(0.4 + Math.random() * 0.6, i * 0.06 + Math.random() * 0.04);
}
/** The cursor on a plane just in front of the helmet. */
function cursorWorld(x: number, y: number, out: THREE.Vector3) {
  const ndc = tmp2.set((x / W) * 2 - 1, -(y / H) * 2 + 1, 0.5).unproject(R.camera);
  const dir = ndc.sub(R.camera.position).normalize();
  const zPlane = 0.85;
  const t = (zPlane - R.camera.position.z) / dir.z;
  return out.copy(R.camera.position).addScaledVector(dir, t);
}
function burstAtCursor(x: number, y: number, n: number) {
  const p = cursorWorld(x, y, new THREE.Vector3());
  R.emit(p, n, 0.013, 0.06, 0.1);
  for (let i = 0; i < Math.min(3, n); i++) blip(0.2 + Math.random() * 0.4, i * 0.05);
}

// ---------------------------------------------------------------- state
const S = {
  t: 0, intro: 0, arrive: 0,
  yaw: -0.22, yawV: 0, pitch: 0.03, pitchV: 0, roll: 0,
  s: scrollS, depth: 0, lamp: 0,
  nextBreath: 2.6, cursorBubble: 0, rising: 0,
  lampUv: new THREE.Vector2(0.5, 0.5),
};
const acts = $$('.copy');
const logHead = $('.log-head'), surface = $('.surface');
const entries = $$('.entry');
let act = -2;
let centres: { x: number; y: number; w: number; h: number }[] = [];
// the middle of the faceplate glass, in the helmet's own space
const glassLocal = (() => { const { p, n } = onBonnet(new THREE.Vector3(0, -0.02, 1)); return p.addScaledVector(n, 0.075); })();
const heroPos = new THREE.Vector3(), glassW = new THREE.Vector3(), camEnd = new THREE.Vector3(), camLook = new THREE.Vector3();
const lampPx = new THREE.Vector2();
let bellWas = 0;

function setOn(el: HTMLElement, on: boolean) {
  const v = on ? '1' : '0';
  if (el.dataset.on !== v) { el.dataset.on = v; el.setAttribute('aria-hidden', String(!on)); }
}

function step(dt: number) {
  S.t += dt;
  const t = S.t;

  // arrival: the picture comes up out of the dark; the helmet sinks into place from above
  S.intro = Math.min(1, S.intro + dt / 1.6);
  S.arrive = Math.min(1, S.arrive + dt / 3.4);
  const a = S.arrive;
  const sink = Math.exp(-a * 5.2) * Math.cos(a * 7.5) * 1.15 * (1 - a);

  // the scroll, eased a little so the camera never jerks
  S.s = still ? scrollS : damp(S.s, scrollS, 10, dt);
  const s = S.s;
  const was = mode;
  mode = s >= T.inside ? 'log' : 'helmet';
  // bubbles belong to the side of the glass they were made on
  if (mode !== was) R.bubbles.length = 0;
  root.classList.toggle('deep', s > 0.6);
  root.classList.toggle('in-log', mode === 'log' && s < T.surface);
  root.classList.toggle('at-surface', s >= T.surface);

  // ---- light: daylight goes on the way down and comes back on the way up
  const visDepth = mode === 'helmet' ? ramp(T.descend, s) : 1 - ramp(T.ascend, s);
  S.depth = still ? visDepth : damp(S.depth, visDepth, 5, dt);
  const lampT = ramp(T.lamp, s) * (1 - smooth(T.ascend[0] + 0.1, T.ascend[0] + 0.7, s));
  S.lamp = damp(S.lamp, lampT, 3, dt);

  // ---- words
  const nowAct = s < T.deepCopy ? 0 : s < T.turn[0] + 0.12 ? 1 : -1;
  if (nowAct !== act) { act = nowAct; acts.forEach((el, i) => setOn(el, i === act)); }
  setOn(logHead, s > T.rimIn[0] + 0.3 && s < T.ascend[0] + 0.15);
  setOn(surface, s > T.surface);

  // ---- gaze: the faceplate turns to the hand, heavy and slow; before we go in, it faces us
  const hasHand = P.present && !touch;
  let ty = -0.22, tp = 0.03;
  if (hasHand) { ty = ((P.x / W) - 0.5) * 2 * 0.95; tp = ((P.y / H) - 0.48) * 0.55; }
  else if (touch) { ty = Math.sin(t * 0.21) * 0.55; tp = Math.sin(t * 0.13) * 0.08; }
  const face = ramp(T.turn, s);
  ty = lerp(ty, 0, face); tp = lerp(tp, 0, face);
  const k = 9, c = 2 * 0.62 * Math.sqrt(k);
  S.yawV += ((ty - S.yaw) * k - S.yawV * c) * dt; S.yaw += S.yawV * dt;
  S.pitchV += ((tp - S.pitch) * k - S.pitchV * c) * dt; S.pitch += S.pitchV * dt;
  S.roll = damp(S.roll, -S.yawV * 0.08, 3, dt);
  const calm = 1 - face * 0.7;
  const bob = (Math.sin(t * 0.8) * 0.025 + Math.sin(t * 0.37 + 1) * 0.015) * calm;
  R.body.position.set(Math.sin(t * 0.29) * 0.015 * calm, bob + sink, 0);
  R.body.rotation.set(Math.sin(t * 0.5) * 0.012 * calm, 0, (Math.sin(t * 0.41) * 0.018 + S.roll) * calm);
  R.pivot.rotation.set(S.pitch, S.yaw, 0, 'YXZ');

  // ---- camera: the hero framing, then in through the faceplate
  placeCamera();
  heroPos.copy(R.camera.position);
  const dk = ramp(T.dolly, s);
  if (mode === 'helmet' && dk > 0) {
    R.scene.updateMatrixWorld();
    glassW.copy(glassLocal).applyMatrix4(R.mesh.matrixWorld);
    camEnd.copy(glassW).add(new THREE.Vector3(0, 0, 0.4));
    R.camera.position.lerpVectors(heroPos, camEnd, dk);
    R.camera.lookAt(camLook.lerpVectors(look, glassW, Math.min(1, dk * 1.4)));
    R.camera.updateMatrixWorld();
  }

  // bubbles: the exhaust breathes every few seconds, and harder when the helmet turns fast
  if (mode === 'helmet') {
    if (a > 0.15 && a < 0.7 && Math.random() < dt * 14) breathe(1, 0.02);
    S.nextBreath -= dt;
    if (S.nextBreath <= 0) { breathe(5 + Math.floor(Math.random() * 9)); S.nextBreath = 5 + Math.random() * 4; }
    if (Math.abs(S.yawV) > 1.1 && S.nextBreath > 1.2) { breathe(10); S.nextBreath = Math.max(S.nextBreath, 3.5); }
  } else {
    // on the way up the air comes with us; at the surface, a few stragglers
    const rate = s > T.ascend[0] - 0.15 && s < T.rimOut[1] + 0.2 ? 46 : s >= T.surface ? 2.5 : 0;
    S.rising += dt * rate;
    while (S.rising >= 1) {
      S.rising -= 1;
      const p = cursorWorld(Math.random() * W, H * (1.02 + Math.random() * 0.1), new THREE.Vector3());
      p.z += (Math.random() - 0.5) * 1.6;
      R.emit(p, 1, 0.012 + Math.random() * 0.03, 0.02, 0.5);
      if (Math.random() < 0.08) blip(Math.random() * 0.8);
    }
  }

  // the hand in the water
  const dx = P.x - P.px, dy = P.y - P.py;
  const dist = Math.hypot(dx, dy);
  P.speed = damp(P.speed, dist / Math.max(dt, 1e-3), 10, dt);
  S.cursorBubble -= dt;
  if (hasHand && P.speed > 1400 && S.cursorBubble <= 0 && mode === 'helmet') { burstAtCursor(P.x, P.y, 2); S.cursorBubble = 0.12; }
  R.stepBubbles(dt);

  // water: fixed steps, the stroke shared between them
  const steps = Math.max(1, Math.min(4, Math.round(dt * 120)));
  const amt = hasHand || touch ? clamp(dist / 30, 0, 1) * 0.42 : 0;
  for (let i = 0; i < steps; i++) {
    const f0 = i / steps, f1 = (i + 1) / steps;
    const A = new THREE.Vector2(P.px + dx * f0, P.py + dy * f0), B = new THREE.Vector2(P.px + dx * f1, P.py + dy * f1);
    let dr: THREE.Vector4 | undefined;
    if (i === 0 && drop) { dr = drop; drop = null; }
    if (i === 0 && S.arrive < 1 && S.arrive > 0 && arrivalDrop) { dr = arrivalDrop; arrivalDrop = null; }
    R.stepWater(amt > 0.001 ? A : null, amt > 0.001 ? B : null, amt, dr);
  }
  P.px = P.x; P.py = P.y;

  // ---- the porthole: we are inside the helmet, looking out
  const rP = narrow ? W * 0.41 : H * 0.43;
  const port = { x: W / 2, y: narrow ? H * 0.5 : H * 0.5, r: rP };
  const far = Math.hypot(W, H) * 0.6;
  const portOn = mode === 'log' && s < T.rimOut[1];
  let r = rP;
  if (portOn) {
    const kin = ramp(T.rimIn, s), kout = ramp(T.rimOut, s);
    r = lerp(far, rP, 1 - Math.pow(1 - kin, 2.2));
    r = lerp(r, far * 1.05, Math.pow(kout, 2.2));
  }
  R.printMat.uniforms.uPort.value.set(port.x * R.dpr, (H - port.y) * R.dpr, r * R.dpr, portOn ? 1 : 0);

  // ---- the lamp: the hand; with no hand it looks for whatever is out there
  let lx = W * (0.5 + Math.sin(t * 0.4) * 0.22), ly = H * (0.45 + Math.sin(t * 0.31) * 0.12);
  if (hasHand) { lx = P.x; ly = P.y; }
  else if (mode === 'log' && centres.length) {
    let best = centres[0];
    for (const q of centres) if (Math.abs(q.y - port.y) < Math.abs(best.y - port.y)) best = q;
    lx = best.x + Math.sin(t * 0.5) * best.w * 0.18; ly = best.y + Math.sin(t * 0.37) * best.h * 0.15;
  }
  S.lampUv.set(damp(S.lampUv.x, lx / W, 8, dt), damp(S.lampUv.y, 1 - ly / H, 8, dt));
  lampPx.set(S.lampUv.x * W, (1 - S.lampUv.y) * H);
  const lw = cursorWorld(lampPx.x, lampPx.y, tmp).setZ(0.2);
  const lampPos = R.camera.position.clone().add(new THREE.Vector3(0.6, 0.4, -1.5));
  R.mat.uniforms.uLampPos.value.copy(lampPos);
  R.mat.uniforms.uLampDir.value.copy(lw.sub(lampPos).normalize());
  R.printMat.uniforms.uLampUv.value.copy(S.lampUv);
  R.setDepth(S.depth, S.lamp);
  // going in, the lamp would end up behind the glass: let it go
  R.mat.uniforms.uLamp.value = S.lamp * (1 - smooth(T.dolly[0], T.dolly[0] + 0.5, s));
  R.mat.uniforms.uGlassDark.value = smooth(T.dolly[1] - 0.45, T.dolly[1] - 0.04, s);

  // ---- the logbook
  if (mode === 'log') {
    centres = LOG.update(dt, t, { x: port.x, y: port.y, r: rP }, H, (i) => s - sAt(i), lampPx, S.lamp, smooth(T.inside, T.inside + 0.2, s), tap);
    const bell = LOG.items[3];
    if (bell.react > 0.5 && bellWas <= 0.5 && Math.abs(s - sAt(3)) < 0.6) bellStrike();
    if (tap && Math.abs(s - sAt(3)) < 0.4) bellStrike(0.8);
    bellWas = bell.react;
  } else centres = [];
  tap = 0;
  const textIn = smooth(T.rimIn[0] + 0.25, T.rimIn[1], s) * (1 - smooth(T.ascend[0], T.ascend[0] + 0.3, s));
  entries.forEach((el, i) => {
    const q = centres[i];
    if (!q) { el.style.setProperty('--o', '0'); return; }
    const off = s - sAt(i);
    const y = narrow ? q.y + rP * 1.3 : q.y;
    const o = (1 - smooth(0.3, 0.52, Math.abs(off))) * textIn;
    el.style.setProperty('--y', `${y.toFixed(1)}px`);
    el.style.setProperty('--o', o.toFixed(3));
  });

  // ---- the surface overhead, and the water around it
  const wk = ramp(T.window, s);
  const wy = lerp(2.1, narrow ? 0.84 : 0.79, wk);
  R.bgMat.uniforms.uWindow.value.set(0.5, wy, narrow ? 0.2 : 0.22, smooth(0, 0.25, wk));
  R.printMat.uniforms.uShaftFrom.value.set(lerp(0.62, 0.5, wk), lerp(1.55, wy, wk));
  R.printMat.uniforms.uRefract.value = 19 * R.dpr * (1 + 0.9 * wk);
  R.printMat.uniforms.uWordAmt.value = 1 - smooth(1.4, 1.9, s);
  // through the glass it is black at first; the water comes up as the eyes adjust
  R.printMat.uniforms.uBgAmt.value = mode === 'log' ? smooth(T.inside, T.inside + 0.3, s) : 1;

  // snow streams up past us as we sink, and down as we rise
  const m = metresAt(s, S.depth);
  const sm = R.snow.material as THREE.ShaderMaterial;
  sm.uniforms.uRise.value = Math.log(Math.max(m, MIN_D) / MIN_D) * 1.4;
  sm.uniforms.uAmt.value = mode === 'helmet' ? 1 : smooth(T.inside, T.inside + 0.3, s);

  R.printMat.uniforms.uIntro.value = smooth(0, 1, S.intro);
  updateReadings(m + (mode === 'helmet' ? -bob * 10 : 0));
  R.render(t, mode === 'log' ? LOG : null);
}
let arrivalDrop: THREE.Vector4 | null = null;

// ---------------------------------------------------------------- boot
const loadLine = $('.load-line');
async function boot() {
  await Promise.all([document.fonts.load('400 100px "Marcellus"'), document.fonts.load('400 40px "Gloock"')]);
  await document.fonts.ready;
  layout();
  await Promise.all([R.build((f) => loadLine.style.setProperty('--p', String(f))), LOG.load(base)]);
  R.gl.compile(LOG.scene, LOG.camera);
  R.resize(W, H); layout();
  // warm up: compile, upload, fill the water once
  R.render(0);
  arrivalDrop = new THREE.Vector4(W * 0.5, H * 0.18, 22, 3.2);
  root.classList.add('ready');
  last = performance.now();
  if (!query.has('manual')) requestAnimationFrame(loop);
}
let last = 0;
function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  requestAnimationFrame(loop);
}
let rT = 0;
addEventListener('resize', () => { clearTimeout(rT); rT = window.setTimeout(layout, 120); });

if (query.has('debug')) Object.assign(window, { below: { R, S, P, LOG, step, go: (v: number) => { scrollTo(0, v * innerHeight); scrollS = v; S.s = v; }, point: (x: number, y: number) => { P.x = x; P.y = y; P.present = true; }, leave: () => { P.present = false; } } });
boot();
