import Lenis from 'lenis';
import * as THREE from 'three';
import { GL, loadTexture, type SData, type Plane } from './gl';
import { GATE } from './bars';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}shift/`;
const light = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const ioq = (t: number) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);
const outC = (t: number) => 1 - Math.pow(1 - t, 3);
/** dwell at both ends of every step: 0..1 -> 0..1 with flat shoulders */
const dwell = (t: number, a = 0.16, b = 0.84) => clamp((t - a) / (b - a));

const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, smoothWheel: !still });
if (import.meta.env.DEV) (window as unknown as { __lenis: Lenis }).__lenis = lenis;
document.documentElement.style.setProperty('--grain', `url(${base}grain.png)`);

const nav = $('.nav');
const stage = $('.stage');
const lines = $$('.headline .ln > span');
const lede = $('.lede span');
const cue = $('.cue');
const kicker = $('.caps .kicker span');
const capItems = $$('.cap-list li');
const ticks = $$('.ticks i');
const ticksEl = $('.ticks');
const projs = $$('.proj');
const process = $('.process');
const gears = $$('.gears li');
const gnums = $('.gnums');
const gnum = $$('.gnums i');
const contact = $('.contact');
const mark = $('.mark');
const canvas = $<HTMLCanvasElement>('.gl');
let lastY = 0, anyVisWas = true;

// fallback pictures (also what phones without WebGL see)
projs.forEach((p) => { $<HTMLImageElement>('img', p).src = `${base}work/${p.dataset.img}-s.webp`; });

/** a stack of captions where item i is centred at P = i: outgoing slides up, incoming rises */
function slide(items: HTMLElement[], P: number, gate = true) {
  items.forEach((li, i) => {
    const d = clamp(P - i, -1, 1);
    const vis = Math.abs(d) < 1 && gate;
    li.style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) return;
    const kids = li.children;
    for (let c = 0; c < kids.length; c++) {
      const dd = clamp(d * 1.15 + (d > 0 ? -c * 0.06 : c * 0.06), -1, 1);
      (kids[c] as HTMLElement).style.transform = `translate3d(0,${(-dd * 140).toFixed(1)}%,0)`;
      (kids[c] as HTMLElement).style.opacity = `${1 - Math.abs(dd) * 1.4}`;
    }
  });
}

// ---------- layout ----------
let W = innerWidth, VH = canvas.clientHeight;
let stageTop = 0, stageTravel = 1, procTop = 0, procTravel = 1, contactTop = 0, markTop = 0, markH = 0;
let frames: { top: number; left: number; w: number; h: number; plane?: Plane; hover: number; hT: number; mx: number; my: number; tmx: number; tmy: number }[] = [];
let mbands: HTMLElement[] = [];

const docTop = (el: HTMLElement) => { let y = 0, e: HTMLElement | null = el; while (e) { y += e.offsetTop; e = e.offsetParent as HTMLElement | null; } return y; };
const docLeft = (el: HTMLElement) => { let x = 0, e: HTMLElement | null = el; while (e) { x += e.offsetLeft; e = e.offsetParent as HTMLElement | null; } return x; };

function fontMetrics(px: number) {
  const c = document.createElement('canvas').getContext('2d')!;
  c.font = `860 ${px}px "Mona Sans Variable"`;
  const m = c.measureText('HEXPS');
  const cap = c.measureText('H').actualBoundingBoxAscent;
  return { asc: m.fontBoundingBoxAscent, desc: m.fontBoundingBoxDescent, cap };
}

function buildMark() {
  const meas = document.createElement('span');
  meas.className = 'mtext';
  meas.style.cssText = 'position:absolute;left:auto;right:auto;width:auto;visibility:hidden;font-size:100px';
  meas.textContent = 'SHIFT';
  mark.appendChild(meas);
  const avail = W - 2 * parseFloat(getComputedStyle(contact).paddingLeft);
  const fs = 100 * avail / meas.getBoundingClientRect().width;
  meas.remove();
  const fm = fontMetrics(fs);
  const half = (fs - (fm.asc + fm.desc)) / 2;
  const top = half + fm.asc - fm.cap - fs * 0.015;
  const h = fm.cap + fs * 0.03;
  mark.style.height = `${h}px`;
  mark.innerHTML = '';
  const n = 5;
  mbands = [];
  for (let i = 0; i < n; i++) {
    const y0 = Math.round(h * i / n), y1 = Math.round(h * (i + 1) / n);
    const b = document.createElement('div');
    b.className = 'mband';
    b.style.top = `${y0}px`; b.style.height = `${y1 - y0}px`;
    b.innerHTML = `<span class="mtext" style="font-size:${fs}px;top:${-(top + y0)}px">SHIFT</span>`;
    mark.appendChild(b);
    mbands.push(b);
  }
}

function layout() {
  // the picture is as tall as the screen with the phone's address bar hidden: draw it for its own height
  W = innerWidth; VH = canvas.clientHeight;
  buildMark();
  stageTop = docTop(stage);
  stageTravel = stage.offsetHeight - VH;
  procTop = docTop(process);
  procTravel = process.offsetHeight - VH;
  contactTop = docTop(contact);
  markTop = docTop(mark); markH = mark.offsetHeight;
  frames.forEach((f, i) => {
    const el = $('.frame', projs[i]);
    f.top = docTop(el); f.left = docLeft(el); f.w = el.offsetWidth; f.h = el.offsetHeight;
  });
  gl?.resize(W, VH);
}

// ---------- WebGL ----------
let gl: GL | null = null;
frames = projs.map(() => ({ top: 0, left: 0, w: 1, h: 1, hover: 0, hT: 0, mx: .5, my: .5, tmx: .5, tmy: .5 }));
const readyAt: number[] = projs.map(() => Infinity);
let yaw = 0, pitch = 0;
let cursor = { x: -1, y: -1, in: false };
let t0 = 0;
let introAt = Infinity;

async function startGL() {
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) throw new Error('no webgl2');
    const data: SData = await (await fetch(`${base}s.json`)).json();
    gl = new GL(canvas, data, light);
  } catch (e) {
    console.warn('SHIFT: no WebGL', e);
    document.documentElement.classList.add('no-gl');
    return;
  }
  document.documentElement.classList.add('gl-on');
  if (import.meta.env.DEV) (window as unknown as { __gl: GL }).__gl = gl;
  projs.forEach((p, i) => {
    const tex = loadTexture(gl!.renderer, `${base}work/${p.dataset.img}${light ? '-s' : ''}.webp`);
    const plane = gl!.addPlane(tex);
    tex.then(() => { readyAt[i] = performance.now(); });
    frames[i].plane = plane;
    const el = $('.frame', p);
    el.addEventListener('pointerenter', () => { frames[i].hT = 1; });
    el.addEventListener('pointerleave', () => { frames[i].hT = 0; });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      frames[i].tmx = (e.clientX - r.left) / r.width; frames[i].tmy = 1 - (e.clientY - r.top) / r.height;
    });
  });
  layout();
  gl.warm();
}

addEventListener('pointermove', (e) => { cursor = { x: e.clientX, y: e.clientY, in: true }; }, { passive: true });
document.addEventListener('pointerleave', () => { cursor.in = false; });

// gate path lengths (plate units)
const CUM = GATE.map(() => 0);
for (let i = 1; i < GATE.length; i++) CUM[i] = CUM[i - 1] + Math.hypot(GATE[i][0] - GATE[i - 1][0], GATE[i][1] - GATE[i - 1][1]);
const GEAR = [0, CUM[2], CUM[3], CUM[6], CUM[7]];
function along(L: number): [number, number] {
  for (let i = 1; i < GATE.length; i++) {
    if (L <= CUM[i] || i === GATE.length - 1) {
      const t = clamp((L - CUM[i - 1]) / (CUM[i] - CUM[i - 1]));
      return [mix(GATE[i - 1][0], GATE[i][0], t), mix(GATE[i - 1][1], GATE[i][1], t)];
    }
  }
  return GATE[0];
}
const NUMS: [number, number][] = [[-0.25, 0.318], [-0.25, -0.318], [0.25, 0.318], [0.25, -0.318]];
const v3 = new THREE.Vector3();

// ---------- frame ----------
let last = performance.now();
let mx = 0;

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const y = lenis.scroll;
  const time = (now - t0) / 1000;

  // ===== stage: the S, then what the pieces can build =====
  const u = clamp((y - stageTop) / VH, 0, stageTravel / VH);
  const b = clamp((u - 0.12) / 1.15);        // hero leaves; the S rebuilds itself as a website
  const s = clamp((u - 1.42) / 1.05, 0, 3);  // website -> product -> system -> experience
  const k = Math.min(2, Math.floor(s));
  const ts = dwell(s - k, 0.14, 0.86);
  const P = s <= 0 ? dwell(b, 0.1, 0.95) : 1 + k + ts;
  const Pc = s <= 0 ? -1 + io(clamp((b - 0.45) / 0.55)) : k + io(ts);

  if (introAt < now) {
    lines.forEach((l, i) => {
      const q = ioq(clamp((b - i * 0.06) / 0.42));
      l.style.transform = q > 0 ? `translate3d(0,${(-112 * q).toFixed(2)}%,0)` : '';
    });
    const ql = ioq(clamp(b / 0.36));
    lede.style.transform = ql > 0 ? `translate3d(0,${(-110 * ql).toFixed(2)}%,0)` : '';
    cue.style.opacity = `${1 - clamp(b / 0.2)}`;
  }
  const qk = outC(clamp((b - 0.45) / 0.5));
  kicker.style.transform = `translate3d(0,${(110 * (1 - qk)).toFixed(2)}%,0)`;
  slide(capItems, Pc, b > 0.45);
  ticks.forEach((t, i) => t.style.setProperty('--f', clamp(Pc - i + 1).toFixed(3)));
  ticksEl.style.opacity = `${clamp((b - 0.5) / 0.3)}`;

  nav.classList.toggle('on-paper', y + 30 > procTop && y + 30 < contactTop);
  if (y > lastY + 3 && y > VH * 0.6) nav.classList.add('away');
  else if (y < lastY - 3 || y < VH * 0.6) nav.classList.remove('away');
  lastY = y;

  if (gl) {
    // ----- stage -----
    const exit = Math.max(0, y - (stageTop + stageTravel));
    const stageOn = exit < VH * 1.1;
    gl.stage.visible = gl.wall.visible = stageOn;
    if (stageOn) {
      const eb = io(clamp(b / 0.9));
      const hx = light ? W * 0.5 : W * 0.7, hy = light ? VH * 0.6 : VH * 0.53;
      const hh = light ? Math.min(W * 0.62, VH * 0.36) : Math.min(VH * 0.66, W * 0.38);
      const fx = light ? W * 0.5 : W * 0.665, fy = light ? VH * 0.36 : VH * 0.5;
      const fh = light ? Math.min(W * 0.5, VH * 0.26) : Math.min(VH * 0.5, W * 0.29);
      const sx = mix(hx, fx, eb), sy = mix(hy, fy, eb) - exit;
      const intro = still ? 1 : outC(clamp((now - t0 - 100) / 1200));
      const sh = mix(hh, fh, eb) * mix(0.94, 1, intro);

      let cur = { y: 0, dx: 0, w: 0 };
      if (cursor.in && b < 0.4 && !light) {
        cur = {
          y: (sy - cursor.y) / sh,
          dx: clamp((cursor.x - sx) / (W * 0.3), -1, 1),
          w: clamp(1.5 - Math.abs((cursor.y - sy) / (sh * 0.6))) * (1 - b / 0.4),
        };
      }
      const yt = cursor.in && !light ? clamp((cursor.x - sx) / W, -1, 1) * 0.26 * (1 - eb) : 0;
      const pt = cursor.in && !light ? clamp((cursor.y - sy) / VH, -1, 1) * 0.1 * (1 - eb) : 0;
      yaw += (yt - yaw) * (1 - Math.exp(-dt * 3));
      pitch += (pt - pitch) * (1 - Math.exp(-dt * 3));
      gl.spin.rotation.set(pitch, yaw + Math.sin(time * 0.35) * 0.05, 0);
      gl.updateStage(P, sx, sy, sh, time, dt, now - t0 > 60, cur, ioq);
    }

    // ----- work frames -----
    frames.forEach((f, i) => {
      const p = f.plane;
      if (!p) return;
      const top = f.top - y;
      const on = top < VH + 40 && top + f.h > -40;
      p.mesh.visible = on;
      if (!on) return;
      f.hover += (f.hT - f.hover) * (1 - Math.exp(-dt * 5));
      f.mx += (f.tmx - f.mx) * (1 - Math.exp(-dt * 9));
      f.my += (f.tmy - f.my) * (1 - Math.exp(-dt * 9));
      const cy = top + f.h / 2;
      const grow = 1 + 0.025 * f.hover;
      const enter = outC(clamp((VH - top) / (VH * 0.7)));
      const lift = (1 - enter) * 60;
      p.set(W, VH, f.left - f.w * (grow - 1) / 2, top + lift - f.h * (grow - 1) / 2, f.w * grow, f.h * grow);
      p.u.uFlip.value = clamp((cy - VH * 0.82) / (VH * 0.16), -2, 2);
      p.u.uHover.value = f.hover;
      (p.u.uMouse.value as { set(a: number, b: number): void }).set(f.mx, f.my);
      p.u.uTime.value = time;
      p.u.uReady.value = clamp((now - readyAt[i]) / 500);
    });

    // ----- process: the gear shift -----
    const screenTop = procTop - y + clamp(y - procTop, 0, procTravel);
    const procOn = screenTop < VH && screenTop > -VH;
    gl.shifter.visible = procOn;
    gnums.style.visibility = procOn ? 'visible' : 'hidden';
    if (procOn) {
      const pu = clamp((y - procTop) / VH, 0, procTravel / VH);
      const gs = clamp((pu - 0.35) / (procTravel / VH - 0.85)) * 4;
      const gk = Math.min(3, Math.floor(gs));
      const ge = io(dwell(gs - gk, 0.12, 0.8));
      const L = mix(GEAR[gk], GEAR[gk + 1], gs >= 4 ? 1 : ge);
      const [gx, gy] = along(L);
      const px = light ? W * 0.5 : W * 0.7, py = screenTop + (light ? VH * 0.47 : VH * 0.56);
      const pw = light ? W * 0.86 : Math.min(W * 0.4, VH * 0.74);
      gl.updateShifter(gx, gy, L, px, py, pw, dt, 0.72);
      const reached = GEAR.filter((v, i) => i > 0 && L >= v - 0.01).length;
      slide(gears, gs >= 4 ? 3 : gk + ge - 1, pu > 0.05);
      gl.shifter.updateMatrixWorld();
      gnum.forEach((el, i) => {
        v3.set(NUMS[i][0], NUMS[i][1], 0.05);
        gl!.shifter.localToWorld(v3);
        v3.project(gl!.camera);
        el.style.transform = `translate3d(${((v3.x + 1) / 2 * W).toFixed(1)}px,${((1 - v3.y) / 2 * VH).toFixed(1)}px,0) translate(-50%,-50%)`;
        el.classList.toggle('on', i < reached);
      });
    }

    // keep drawing while anything is on screen, plus one clearing frame after the last thing leaves
    const anyVis = gl.stage.visible || gl.shifter.visible || frames.some((f) => f.plane?.mesh.visible);
    if (anyVis || anyVisWas) gl.render();
    anyVisWas = anyVis;
  }

  // work captions rise with their frame
  projs.forEach((pj, i) => {
    const f = frames[i];
    const top = f.top - y;
    if (top > VH * 1.2 || top + f.h < -VH * 0.4) return;
    const q = clamp((VH * 0.95 - top) / (VH * 0.45));
    const kids = $('.meta', pj).children;
    for (let c = 0; c < kids.length; c++) {
      const e = outC(clamp(q * 1.4 - c * 0.1));
      (kids[c] as HTMLElement).style.transform = `translate3d(0,${((1 - e) * 46).toFixed(1)}px,0)`;
      (kids[c] as HTMLElement).style.opacity = `${e}`;
    }
  });

  // ===== contact wordmark: bands come together at the bottom, then lean with the cursor =====
  const mtop = markTop - y;
  if (mtop < VH && mtop + markH > 0) {
    const q = outC(clamp(1 - (lenis.limit - y) / (VH * 0.7)));
    const inC = cursor.in && cursor.y > mtop - VH * 0.6;
    mx += ((inC ? (cursor.x / W - 0.5) * 2 : 0) - mx) * (1 - Math.exp(-dt * 3));
    mbands.forEach((el, i) => {
      const c = i - (mbands.length - 1) / 2;
      const target = (1 - q) * (i % 2 ? -1 : 1) * W * 0.28 * (0.6 + Math.abs(c) * 0.25) + mx * c * W * 0.012;
      el.style.transform = `translate3d(${target.toFixed(2)}px,0,0)`;
    });
  }
}

// ---------- links ----------
$$('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  const id = a.dataset.go!;
  let to = id === 'top' ? 0 : docTop($(`#${id}`));
  if (id === 'capabilities') to = stageTop + VH * 1.5;
  if (id === 'process') to = procTop + VH * 0.6;
  lenis.scrollTo(to, { duration: 2.4, easing: (t) => 1 - Math.pow(1 - t, 4) });
}));

// ---------- start ----------
let started = false;
function raf(t: number) { lenis.raf(t); if (started) frame(t); requestAnimationFrame(raf); }
requestAnimationFrame(raf);

let lastH = 0;
let roQueued = false;
new ResizeObserver(() => {
  if (roQueued) return;
  roQueued = true;
  // measured in the next frame, so the layout change it makes never re-enters this observer's loop
  requestAnimationFrame(() => {
    roQueued = false;
    const h = document.documentElement.scrollHeight;
    if (h !== lastH) { lastH = h; layout(); }
  });
}).observe($('main'));
addEventListener('resize', layout);

(async () => {
  await document.fonts.load('860 100px "Mona Sans Variable"');
  await document.fonts.ready;
  layout();
  await startGL();
  t0 = performance.now();
  last = t0;
  started = true;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.body.classList.remove('boot');
    document.body.classList.add('intro');
    introAt = performance.now() + 1500;
    setTimeout(() => document.body.classList.remove('intro'), 1500);
  }));
})();

if (import.meta.hot) {
  const mine = (p?: string) => !p || p.includes('/shift/');
  import.meta.hot.on('vite:beforeFullReload', (p: { triggeredBy?: string }) =>
    mine(p.triggeredBy) ? undefined : new Promise(() => {}));
}
