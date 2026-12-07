import * as THREE from 'three';
import { World } from './scene';
import { PRINTS, imageOf, aspectOf } from './data';
import { SLOTS } from './house';
import { poseAt, uOfTheta, U_D, U_E, U_STAIR, U_END, type Pose } from './path';

const $ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as E;
const $$ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as E[];
const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]elsewhere|public[\\/]elsewhere)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/elsewhere/');
  if (!mine) return new Promise<void>(() => {});
});

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * t));
const out3 = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const wrap = (a: number) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

// ---------------------------------------------------------------- scroll -> walk
// the page opens standing in the hall; pixels per metre: across the floor, up the stair, the turn at the top
const U0 = U_STAIR + 4.5;
const SEGS: [number, number][] = [[U_STAIR + U_D - U0, 92], [U_E, 130]];
const uOf = (v: number) => { let u = U0; v = Math.max(0, v); for (const [len, k] of SEGS) { const px = len * k; if (v <= px) return u + v / k; v -= px; u += len; } return U_END; };
const vOf = (u: number) => { let v = 0; u = Math.max(0, u - U0); for (const [len, k] of SEGS) { if (u <= len) return v + u * k; u -= len; v += len * k; } return v; };
const V_END = vOf(U_END);

// ---------------------------------------------------------------- dom
const body = document.body;
const canvas = $<HTMLCanvasElement>('#gl');
const word = $('.word'), kick = $$('.kicker span'), helps = $$('.help p'), enter = $('.enter');
const pill = $('.pill'), pillT = $('.pill b'), lift = $('.lift'), liftImg = $<HTMLImageElement>('.lift img');
const detail = $('.detail'), list = $('.list'), closer = $('.closer'), closerImg = $<HTMLImageElement>('.closer img');
const bagN = $('.bag b');
if (touch) {
  helps[0].innerHTML = 'Drag up to climb';
  helps[1].innerHTML = 'Drag to climb<br>tap a picture to look closer';
}

let W: World;
try { W = new World(canvas, lite); } catch (e) { console.error(e); body.classList.add('nogl'); throw e; }

// ---------------------------------------------------------------- state
let vT = 0, vC = 0;
let tween: { from: number; to: number; t0: number; dur: number; then?: () => void } | null = null;
const mouse = { x: 0, y: 0, nx: 0, ny: 0, in: false };
const look = { x: 0, y: 0 };
let hover = -1, hoverSince = 0, hoverW = 0;
let cand = -1, candSince = 0, leftAt = 0;
/** Is (x, y) inside the screen quad, grown about its centre by `grow`? */
function insideQuad(q: number[], x: number, y: number, grow: number) {
  const cx = (q[0] + q[2] + q[4] + q[6]) / 4, cy = (q[1] + q[3] + q[5] + q[7]) / 4;
  const px = cx + (x - cx) / grow, py = cy + (y - cy) / grow;
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const ax = q[i * 2], ay = q[i * 2 + 1], bx = q[((i + 1) % 4) * 2], by = q[((i + 1) % 4) * 2 + 1];
    const c = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
    if (c !== 0) { if (sign === 0) sign = Math.sign(c); else if (Math.sign(c) !== sign) return false; }
  }
  return true;
}
const glow = new Float32Array(SLOTS.length);
let focus: { slot: number; phase: 'open' | 'shown' | 'close'; t0: number; from: Pose } | null = null;
let hidden = -1, dimV = 0, fov = 52, fovLock = 0;

const stationOf = (k: number) => clamp(uOfTheta(SLOTS[k].t) - 2.3, U0, U_END - U_E);
const inGallery = () => true;

function walkPose(u: number, now: number): Pose {
  const P = poseAt(u);
  const breathe = 0.012 * Math.sin(now * 0.0005);
  return { ...P, y: P.y + breathe, a: P.a - look.x * 0.07, p: P.p - look.y * 0.045 };
}
/** The answer to a hovered picture is a push-in about the pointer, never a turn: a turn slides the picture out
 * from under the pointer, which drops the hover, which turns back, and the view shakes (glitchy.mp4). */
const PUSH = 0.14;
const zoom = { z: 1, x: 0, y: 0 };
const view = (P: Pose) => W.view(P, fov, zoom);
function focusPose(k: number): Pose {
  const s = SLOTS[k], d = 2.0;
  return { x: s.c.x + s.n.x * d, y: s.c.y, z: s.c.z + s.n.z * d, a: Math.atan2(-s.n.z, -s.n.x), p: 0 };
}

// ---------------------------------------------------------------- input
const cancelTween = () => { tween = null; };
function push(dpx: number) {
  if (focus || body.classList.contains('listing')) return;
  cancelTween();
  vT = clamp(vT + dpx, 0, V_END);
}
addEventListener('wheel', (e) => { e.preventDefault(); push((e.deltaMode === 1 ? 40 : 1) * (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX)); }, { passive: false });
let drag: { y: number; x: number; id: number; moved: number } | null = null;
addEventListener('pointerdown', (e) => {
  if ((e.target as HTMLElement).closest('button, a, .detail, .list, .closer')) return;
  drag = { y: e.clientY, x: e.clientX, id: e.pointerId, moved: 0 };
});
addEventListener('pointermove', (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true;
  mouse.nx = (e.clientX / innerWidth) * 2 - 1; mouse.ny = (e.clientY / innerHeight) * 2 - 1;
  if (drag && drag.id === e.pointerId) {
    const dy = drag.y - e.clientY, dx = drag.x - e.clientX;
    drag.moved += Math.abs(dy) + Math.abs(dx);
    push((Math.abs(dy) > Math.abs(dx) ? dy : dx) * (touch ? 2.4 : 1.6));
    drag.y = e.clientY; drag.x = e.clientX;
  }
});
addEventListener('pointerup', (e) => {
  const d = drag; drag = null;
  if (!d || d.moved > 8 || focus) return;
  if ((e.target as HTMLElement).closest('button, a, .detail, .list')) return;
  if (!inGallery()) return;
  const k = W.pick(e.clientX, e.clientY);
  if (k >= 0) open(k);
});
addEventListener('pointerleave', () => { mouse.in = false; });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (body.classList.contains('closer-on')) closeCloser(); else if (focus) close(); else if (body.classList.contains('listing')) toggleList(false); return; }
  if (focus || body.classList.contains('listing')) {
    if (focus && e.key === 'ArrowRight') stepFocus(1);
    if (focus && e.key === 'ArrowLeft') stepFocus(-1);
    return;
  }
  const k = ({ ArrowDown: 120, PageDown: 600, ' ': 600, ArrowUp: -120, PageUp: -600 } as Record<string, number>)[e.key];
  if (k) { e.preventDefault(); push(k); }
  if (e.key === 'ArrowRight' && inGallery()) neighbour(1);
  if (e.key === 'ArrowLeft' && inGallery()) neighbour(-1);
});

function goTo(u: number, dur: number, then?: () => void) { tween = { from: vC, to: vOf(u), t0: performance.now(), dur, then }; }
const FIRST = stationOf(0);
enter.addEventListener('click', (e) => { e.preventDefault(); if (inGallery()) toggleList(true); else goTo(stationOf(1), 3200); });
$$('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  const g = (a as HTMLElement).dataset.go;
  if (focus) close();
  if (g === 'in') { toggleList(false); goTo(FIRST, Math.min(9000, 1500 + Math.abs(vOf(FIRST) - vC) * 2.4)); }
  if (g === 'list') toggleList(true);
  if (g === 'visit') { toggleList(true); $('.visit').scrollIntoView({ behavior: 'smooth' }); }
}));

/** Arrows: climb on to the next picture and turn to it. */
function neighbour(dir: number) {
  const u = uOf(vC);
  const order = SLOTS.map((_, k) => ({ k, u: stationOf(k) }));
  const next = dir > 0 ? order.find((x) => x.u > u + 0.5) : [...order].reverse().find((x) => x.u < u - 0.5);
  if (!next) return;
  goTo(next.u, 2800);
  hover = next.k; hoverSince = performance.now() - 1000;
}
$('.arrows .prev').addEventListener('click', () => neighbour(-1));
$('.arrows .next').addEventListener('click', () => neighbour(1));

// ---------------------------------------------------------------- the print view
const state = { paper: 0, size: 0, edition: 0, frame: 1, bag: 0 };
const SIZES = [{ p: 0 }, { p: 140 }, { p: 290 }];
function target(k: number) {
  const s = SLOTS[k], A = s.iw / s.ih;
  const Wd = innerWidth, H = innerHeight, narrow = Wd < 760;
  const boxW = narrow ? Wd * 0.78 : Wd * 0.4, boxH = narrow ? H * 0.42 : H * 0.7;
  let w = boxW, h = w / A; if (h > boxH) { h = boxH; w = h * A; }
  const x = narrow ? (Wd - w) / 2 : Wd * 0.08 + (boxW - w) / 2, y = narrow ? H * 0.1 : (H - h) / 2 + H * 0.02;
  return [x, y, x + w, y, x + w, y + h, x, y + h];
}
function matrix3d(w: number, h: number, q: number[]) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den, hh = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, c = x0, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3, f = y0;
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${hh / h},0,0,1,0,${c},${f},0,1)`;
}
function sizeLift(k: number) {
  const t = target(k), w = t[2] - t[0], h = t[5] - t[1];
  lift.style.width = `${w}px`; lift.style.height = `${h}px`;
  return { w, h };
}
const src = (k: number) => `${base}elsewhere/${imageOf(SLOTS[k].print)}.webp`;
function fill(k: number) {
  const s = SLOTS[k], p = PRINTS[s.print];
  liftImg.src = src(k); closerImg.src = liftImg.src;
  $('.d-no', detail).textContent = `No. ${String(s.print + 1).padStart(2, '0')} / ${PRINTS.length}`;
  $('.d-title', detail).textContent = p.title;
  $('.d-artist', detail).textContent = p.artist;
  $('.d-note', detail).textContent = p.note;
  $('.d-medium', detail).textContent = `${p.medium} · ${p.year}`;
  $$('.frames button img', detail).forEach((im) => ((im as HTMLImageElement).src = liftImg.src));
  $$('.frames button', detail).forEach((b) => ((b as HTMLElement).style.setProperty('--a', String(aspectOf(s.print)))));
  $('.count', detail).textContent = `${String(s.print + 1).padStart(2, '0')} / ${PRINTS.length}`;
  price();
}
function price() {
  if (!focus) return;
  const p = PRINTS[SLOTS[focus.slot].print];
  const v = p.price + SIZES[state.size].p + (state.edition ? 60 : 0) + (state.frame ? 110 + state.size * 40 : 0);
  $('.d-price', detail).textContent = `€${v}`;
  lift.dataset.frame = String(state.frame);
}
$$('.opt', detail).forEach((row) => {
  const key = (row as HTMLElement).dataset.key as 'paper' | 'size' | 'edition' | 'frame';
  $$('button', row).forEach((b, i) => b.addEventListener('click', () => {
    state[key] = i;
    $$('button', row).forEach((x, j) => x.classList.toggle('on', j === i));
    $('.opt-val', row).textContent = b.dataset.label ?? b.textContent ?? '';
    price();
  }));
});
$('.add', detail).addEventListener('click', () => {
  state.bag++; bagN.textContent = String(state.bag);
  const b = $('.add', detail); b.classList.add('done'); b.textContent = 'Added to your bag';
  setTimeout(() => { b.classList.remove('done'); b.textContent = 'Add to bag'; }, 2200);
});
$('.back', detail).addEventListener('click', () => close());
$('.d-prev', detail).addEventListener('click', () => stepFocus(-1));
$('.d-next', detail).addEventListener('click', () => stepFocus(1));
detail.addEventListener('pointerup', (e) => { if (e.target === detail && focus?.phase === 'shown') close(); });

let cur: Pose = walkPose(U0, 0);
let debugPose: Pose | null = null;
function open(k: number) {
  if (focus) return;
  focus = { slot: k, phase: 'open', t0: performance.now(), from: { ...cur } };
  fill(k); sizeLift(k);
  body.classList.add('focusing');
  pill.classList.remove('on');
  hover = -1;
}
let closeQueued = false;
function close() {
  if (focus?.phase === 'open') { closeQueued = true; return; }
  if (!focus || focus.phase !== 'shown') return;
  focus.phase = 'close'; focus.t0 = performance.now(); focus.from = { ...cur };
  vT = vC = vOf(stationOf(focus.slot));
  hover = -1; hoverW = 0;
  body.classList.remove('shown');
}
function stepFocus(dir: number) {
  if (!focus || focus.phase !== 'shown') return;
  const k = (focus.slot + dir + SLOTS.length) % SLOTS.length;
  lift.classList.add('swap');
  setTimeout(() => {
    focus!.slot = k; hidden = k; fill(k); const { w, h } = sizeLift(k);
    lift.style.transform = matrix3d(w, h, target(k));
    lift.classList.remove('swap');
  }, 380);
}
lift.addEventListener('click', () => { if (focus?.phase === 'shown') body.classList.add('closer-on'); });
function closeCloser() { body.classList.remove('closer-on'); }
closer.addEventListener('click', closeCloser);
closer.addEventListener('pointermove', (e) => {
  const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
  closerImg.style.transform = `translate(${-x * 38}%, ${-y * 38}%)`;
});

// ---------------------------------------------------------------- list
function toggleList(on: boolean) {
  body.classList.toggle('listing', on);
  $$('.mode button').forEach((b) => b.classList.toggle('on', (b.dataset.mode === 'list') === on));
}
$$('.mode button').forEach((b) => b.addEventListener('click', () => toggleList(b.dataset.mode === 'list')));
const rows = $('.rows', list);
const thumb = $('.thumb', list), thumbImg = $<HTMLImageElement>('img', thumb);
SLOTS.forEach((s, k) => {
  const p = PRINTS[s.print];
  const r = document.createElement('button');
  r.className = 'row';
  r.innerHTML = `<span class="n">${String(s.print + 1).padStart(2, '0')}</span><span class="t">${p.title}</span><span class="a">${p.artist}</span><span class="m">${p.medium.split(',')[0]}</span><span class="p">from €${p.price}</span>`;
  r.addEventListener('pointerenter', () => { thumbImg.src = src(k); thumb.classList.add('on'); });
  r.addEventListener('pointerleave', () => thumb.classList.remove('on'));
  r.addEventListener('click', () => {
    toggleList(false); thumb.classList.remove('on');
    const st = stationOf(k), from = uOf(vC);
    const dur = from < U_STAIR ? 9000 : Math.min(4200, 2000 + Math.abs(st - from) * 90);
    goTo(st, dur, () => open(k));
    hover = k; hoverSince = performance.now() - 2000;
  });
  rows.append(r);
});
list.addEventListener('pointermove', (e) => { thumb.style.transform = `translate(${e.clientX + 28}px, ${e.clientY - 120}px)`; });
$('.list .shut').addEventListener('click', () => toggleList(false));

// ---------------------------------------------------------------- frame loop
let quality = lite ? 0.75 : 1, frameNo = 0;
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W.size(innerWidth, innerHeight, dpr * quality);
  fov = fovLock || (innerWidth / innerHeight < 0.8 ? 64 : 52);
  if (focus) sizeLift(focus.slot);
}
addEventListener('resize', resize);
resize();

let last = performance.now(), zone = '', wdth = -1, idle = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;

  if (tween) {
    const t = clamp((now - tween.t0) / tween.dur);
    vT = vC = mix(tween.from, tween.to, ease(t));
    if (t >= 1) { const then = tween.then; tween = null; then?.(); }
  } else vC = damp(vC, vT, touch ? 6 : 4.2, dt);
  const u = uOf(vC);

  look.x = damp(look.x, mouse.in && !touch ? mouse.nx : 0, 2.2, dt);
  look.y = damp(look.y, mouse.in && !touch ? mouse.ny : 0, 2.2, dt);

  // hover: once the walk has settled and the hand has rested a moment
  const gallery = true;
  if (!focus && gallery && !touch && mouse.in && !body.classList.contains('listing') && !tween) {
    zoom.x = mouse.x; zoom.y = mouse.y;
    view(walkPose(u, now));
    const k = W.pick(mouse.x, mouse.y);
    // a little grace at the frame's edge and between neighbours, so a hand that wavers doesn't flicker the light
    const holding = hover >= 0 && insideQuad(W.slotQuad(hover), mouse.x, mouse.y, 1.06);
    if (k === hover || (k < 0 && holding)) { cand = -1; leftAt = 0; }
    else if (k >= 0 && hover < 0) { hover = k; hoverSince = now; cand = -1; }
    else if (k >= 0) {
      if (cand !== k) { cand = k; candSince = now; }
      if (now - candSince > 120) { hover = k; hoverSince = now; cand = -1; }
    } else {
      if (!leftAt) leftAt = now;
      if (now - leftAt > 120) { hover = -1; leftAt = 0; }
    }
  } else if (!tween && !focus) hover = -1;
  // the view only pushes in once the climb has come to rest; while a print opens, the push gives way to the flight
  const want = hover >= 0 && !focus && now - hoverSince > 60 && Math.abs(vT - vC) < 60 ? 1 : 0;
  hoverW = damp(hoverW, want, focus ? 3.5 : want > hoverW ? 3.2 : 2.6, dt);
  zoom.z = 1 + PUSH * hoverW * hoverW * (3 - 2 * hoverW);
  const showPill = hover >= 0 && !tween && !focus && now - hoverSince > 60;
  if (showPill && pillT.dataset.k !== String(hover)) { pillT.dataset.k = String(hover); pillT.textContent = PRINTS[SLOTS[hover].print].title; }
  pill.classList.toggle('on', showPill);
  pill.style.transform = `translate(${mouse.x}px, ${mouse.y}px)`;
  body.classList.toggle('pointing', hover >= 0 && !focus);
  for (let k = 0; k < SLOTS.length; k++) glow[k] = damp(glow[k], k === hover ? 1 : 0, 9, dt);

  // camera
  const Wp = walkPose(u, now);
  if (focus) {
    const t = (now - focus.t0) / 1000;
    if (focus.phase === 'open') {
      const F = focusPose(focus.slot), k = ease(clamp(t / 1.6));
      cur = { x: mix(focus.from.x, F.x, k), y: mix(focus.from.y, F.y, k), z: mix(focus.from.z, F.z, k), a: focus.from.a + wrap(F.a - focus.from.a) * k, p: mix(focus.from.p, F.p, k) };
      view(cur);
      const lk = out3(clamp((t - 0.12) / 1.45));
      if (lk > 0 && hidden < 0) { hidden = focus.slot; body.classList.add('lifted'); }
      const live = W.slotQuad(focus.slot), tg = target(focus.slot);
      const w = parseFloat(lift.style.width), h = parseFloat(lift.style.height);
      lift.style.transform = matrix3d(w, h, live.map((x, i) => mix(x, tg[i], ease(lk))));
      dimV = smooth(0.15, 1.2, t) * 0.9;
      if (t > 0.9) body.classList.add('shown');
      if (t > 1.6) { focus.phase = 'shown'; body.classList.add('shown'); if (closeQueued) { closeQueued = false; close(); } }
    } else if (focus.phase === 'close') {
      const k = ease(clamp((t - 0.15) / 2.0));
      cur = { x: mix(focus.from.x, Wp.x, k), y: mix(focus.from.y, Wp.y, k), z: mix(focus.from.z, Wp.z, k), a: focus.from.a + wrap(Wp.a - focus.from.a) * k, p: mix(focus.from.p, Wp.p, k) };
      view(cur);
      const lk = ease(clamp((t - 0.1) / 1.8));
      const live = W.slotQuad(focus.slot), tg = target(focus.slot);
      const w = parseFloat(lift.style.width), h = parseFloat(lift.style.height);
      lift.style.transform = matrix3d(w, h, tg.map((x, i) => mix(x, live[i], lk)));
      dimV = (1 - smooth(0.4, 1.7, t)) * 0.9;
      if (t > 2.2) { focus = null; hidden = -1; body.classList.remove('focusing', 'lifted'); hoverSince = now; hover = -1; }
    } else { cur = focusPose(focus.slot); dimV = 0.9; }
  } else cur = Wp;
  if (debugPose) cur = debugPose;

  // type follows where you are
  const z = u < U0 + 1.2 && !focus ? 'out' : 'gal';
  if (z !== zone) {
    zone = z; body.dataset.zone = z;
    kick.forEach((k) => k.classList.toggle('on', k.dataset.zone === z));
    enter.textContent = z === 'gal' ? 'All twenty prints →' : 'Climb →';
  }
  helps.forEach((p) => p.classList.toggle('on', p.dataset.when === (hover >= 0 ? 'hover' : z === 'gal' ? 'gal' : 'out')));
  const wd = Math.round(mix(150, 56, smooth(U0, U0 + 2.5, u)));
  if (wd !== wdth) { wdth = wd; word.style.setProperty('--wdth', String(wd)); word.style.setProperty('--grow', String((150 - wd) / 94)); }

  const settled = focus?.phase === 'shown' && dimV >= 0.9;
  idle = settled ? idle + 1 : 0;
  if (idle < 3) {
    view(cur);
    W.draw({ dim: dimV, hidden, glow: (k) => glow[k] });
    if (++frameNo % 30 === 0 && frameNo > 60) {
      const t0 = performance.now(); W.finish(); const ms = performance.now() - t0;
      const top = lite ? 0.85 : 1;
      if (ms > 13 && quality > 0.5) { quality = Math.max(0.5, quality * 0.88); resize(); }
      else if (ms < 5 && quality < top) { quality = Math.min(top, quality * 1.06); resize(); }
    }
  }
}

// ---------------------------------------------------------------- start
(async () => {
  await Promise.all([document.fonts.load('500 46px "Newsreader Variable"'), document.fonts.load('400 21px "Fragment Mono"'), document.fonts.load('800 80px "Anybody Variable"')]);
  await W.load();
  const loader = new THREE.TextureLoader();
  const cache = new Map<string, Promise<THREE.Texture>>();
  await Promise.all(SLOTS.map(async (s, k) => {
    const id = imageOf(s.print);
    if (!cache.has(id)) cache.set(id, loader.loadAsync(`${base}elsewhere/${id}.webp`).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }));
    W.setPrint(k, await cache.get(id)!);
  }));
  W.view(cur, fov); W.draw({ dim: 0, hidden: -1, glow: () => 0 });
  requestAnimationFrame(() => requestAnimationFrame(() => { body.classList.remove('loading'); requestAnimationFrame(frame); }));
})();

// For checks from the console / headless.
(window as unknown as { elsewhere: object }).elsewhere = {
  go: (u: number) => { vT = vC = vOf(u); }, u: () => uOf(vC), U_STAIR, U_END, stationOf, open, close,
  pick: (x: number, y: number) => W.pick(x, y),
  centre: (k: number) => { W.view(cur, fov); const q = W.slotQuad(k); return [(q[0] + q[2] + q[4] + q[6]) / 4, (q[1] + q[3] + q[5] + q[7]) / 4]; },
  hoverAt: (x: number, y: number) => { mouse.x = x; mouse.y = y; mouse.in = true; mouse.nx = (x / innerWidth) * 2 - 1; mouse.ny = (y / innerHeight) * 2 - 1; },
  setFov: (f: number) => { fovLock = f; },
  pose: (p: Pose | null) => { debugPose = p; }, poseAt, cur: () => cur,
  hover: () => [hover, +hoverW.toFixed(3)], quad: (k: number) => W.slotQuad(k),
  quality: () => quality, zone: () => zone, focus: () => focus && { ...focus },
  bench: (n = 20) => { W.finish(); const t0 = performance.now(); for (let i = 0; i < n; i++) { W.draw({ dim: 0, hidden: -1, glow: () => 0 }); W.finish(); } return { ms: (performance.now() - t0) / n, w: canvas.width, h: canvas.height }; },
};
