import './style.css';
import Lenis from 'lenis';
import { Box, CIST, Frame, PROJECTS, Plate, SEC_ASPECT, Stage } from './stage';
import { $, $$, asset, clamp, hump, lerp, lite, part, query, ramp, seeded, Spring, still, touch } from './util';
import { Sound } from './sound';

const root = document.documentElement, body = document.body; let small = lite();
let stage: Stage | null = null; try { if (!query.has('plain')) stage = new Stage($<HTMLCanvasElement>('#gl')); } catch (e) { console.error(e); }
if (!stage) body.classList.add('ready', 'plain');
const lenis = touch || still || !stage ? null : new Lenis({ lerp: 0.09, wheelMultiplier: 0.8, anchors: false });
const sound = new Sound(asset(''));

/* Writes a style only when it changes. */
const seen = new WeakMap<Element, Record<string, string>>();
const css = (el: HTMLElement, p: string, v: string | number) => { const s = String(v); let o = seen.get(el); if (!o) seen.set(el, o = {}); if (o[p] !== s) { o[p] = s; el.style.setProperty(p, s); } };
const fade = (el: HTMLElement, a: number) => { a = Math.round(clamp(a) * 100) / 100; css(el, 'opacity', a); css(el, 'visibility', a < 0.01 ? 'hidden' : 'visible'); };
const text = (el: Element, s: string) => { if (el.textContent !== s) el.textContent = s; };
const E = Object.fromEntries(['k0', 'h0', 'p0', 'n0', 'lens-tag', 'cue', 'year', 't1', 'h1', 't3', 'ruler', 'h2', 'p2', 'notes2', 'n2', 'tank', 'vellum', 'herb', 'h3', 'p3', 'n3', 'work', 'n4', 'practice', 'visit', 'n5', 'foot', 'small'].map((k) => [k, $(`.x.${k}`)])) as Record<string, HTMLElement>;
/** Words that rise a little as they come and sink a little as they go. */
const say = (el: HTMLElement, a: number, b: number, c: number, d: number, s: number, dy = 22, y0 = 0) => { const o = hump(a, b, c, d, s); fade(el, o); if (o > 0) css(el, 'transform', `translate3d(0,${(y0 + (1 - ramp(a, b, s)) * dy - ramp(c, d, s) * dy).toFixed(1)}px,0)`); };
/** Headlines come up line by line from behind a mask. */
for (const h of $$('.head')) for (const l of $$('.ln', h)) { const w = document.createElement('span'); w.className = 'lw'; w.innerHTML = l.innerHTML; l.innerHTML = ''; l.append(w); }
const lines = (el: HTMLElement, k: number) => $$('.lw', el).forEach((w, i, all) => { const t = clamp(k * (all.length + 0.6) - i * 0.8); css(w, 'transform', `translate3d(0,${((1 - t * t * (3 - 2 * t)) * 105).toFixed(1)}%,0)`); });

/* ---------- content made from data */
const HERBS = [
  ['birch', 'Betula pubescens', 'Downy birch', 'Wet heath, dune edge', '0007'], ['molinia', 'Molinia caerulea', 'Purple moor grass', 'Flowers Jul – Sep', '0112'],
  ['burnet', 'Sanguisorba officinalis', 'Great burnet', 'Wet meadow · Jun – Sep', '0215'], ['geranium', 'Geranium pratense', 'Meadow cranesbill', 'Verges · Jun – Aug', '0230'],
  ['fern', 'Dryopteris filix-mas', 'Male fern', 'Shade, any soil', '0301'], ['oak', 'Quercus robur', 'English oak', 'Five hundred years and more', '0002'],
] as const;
/* where each sheet lies on the table: centre x, centre y (parts of the screen), turn, width (part of the width), depth */
const LAY = [[.3, .36, -6, .15, .7], [.43, .3, 4, .14, 1], [.56, .4, -3, .155, .55], [.695, .32, 5, .145, .9], [.815, .42, -4, .14, 1.2], [.925, .3, 3.5, .12, .8]];
const LAY_S = [[.22, .43, -6, .31, .7], [.52, .39, 4, .3, 1], [.81, .45, -3, .3, .6], [.3, .62, 4, .3, .9], [.6, .6, -4, .29, 1.1], [.85, .66, 3, .27, .8]];
const sheets = HERBS.map(([f, lat, com, hab, no]) => { const d = document.createElement('figure'); d.className = 'sheet'; d.innerHTML = `<img src="${asset(`h-${f}.webp`)}" alt="Pressed specimen of ${com.toLowerCase()}, ${lat}" decoding="async" draggable="false"><figcaption class="tag"><i>${lat}</i>${com}<span>${hab}</span><span>Herbarium no. ${no}</span></figcaption>`; E.herb.append(d); return { el: d, lift: new Spring(), over: false }; });
sheets.forEach((h) => { h.el.addEventListener('pointerenter', () => { h.over = true; sound.rustle(); }); h.el.addEventListener('pointerleave', () => { h.over = false; }); h.el.addEventListener('click', () => { if (touch) sheets.forEach((o) => { o.over = o === h ? !o.over : false; }); }); });

const WORKS = [
  { n: 'Waalkade <em>Steps</em>', type: 'Public riverfront', place: 'Rotterdam', year: '2021', size: '3.8 ha', line: 'A riverbank that is allowed to flood. The lower steps go under twice a year, and everything planted on them comes back.' },
  { n: 'Library <em>Meadow</em>', type: 'Roof garden', place: 'Utrecht', year: '2023', size: '2 400 m²', line: 'Four storeys up: 112 species on 300 mm of soil. It is mown once a year, in September, and nobody waters it.' },
  { n: 'Hollow <em>Quarry</em>', type: 'Restoration', place: 'Wallonia, Belgium', year: '2019', size: '11 ha', line: 'We kept the drill marks and the water that filled the pit. The birches had already started; we made room for them.' },
  { n: 'Winter <em>Hof</em>', type: 'Public garden', place: 'Ghent', year: '2017', size: '0.9 ha', line: 'Planted to be seen in January. Nothing is cut back until March, so the frost has something to hold on to.' },
];
const projEls = WORKS.map((w, i) => { const d = document.createElement('article'); d.className = 'proj'; d.innerHTML = `<p class="no">${String(i + 1).padStart(2, '0')} / 04 · ${w.type}</p><h3>${w.n}</h3><p>${w.line}</p><dl><dt>Place</dt><dd>${w.place}</dd><dt>Planted</dt><dd>${w.year}</dd><dt>Area</dt><dd>${w.size}</dd></dl>`; E.work.append(d); return d; });

const NOTES: [number, number, number, number, string, string][] = [
  [.6, .06, 70, 34, 'Topsoil', 'Lifted, stored, put back · 300 mm'], [.716, .2, 112, -6, 'Birch root plate', 'Six metres across at year 25'],
  [.535, .4, 36, 40, 'Moor grass roots', 'Down to 2.4 metres'], [.39, .665, 40, 52, 'Drainage gravel', 'Slows the water down'], [.8, .8, -300, -4, 'Rain cistern', '40 000 litres for August'],
];
E.notes2.innerHTML = `<svg aria-hidden="true"></svg>` + NOTES.map(([, , , , a, b]) => `<p><b>${a}</b>${b}</p>`).join('') + `<p class="cut"><b>A</b></p><p class="cut"><b>A′</b></p>`;
const noteEls = $$('p', E.notes2), noteSvg = $('svg', E.notes2);

/* ---------- the hand */
const hand = { x: innerWidth * 0.6, y: innerHeight * 0.5, moved: false, down: false, over: true };
const L = { x: new Spring(hand.x), y: new Spring(hand.y) }, lensA = new Spring(), lensR = new Spring(0), flip = new Spring(), rainS = new Spring(), wetS = new Spring();
let flipTo = 0, water = 0, tank = 0, raining = false;
const plants: { x: number; y: number; r: number; at: number; k: number }[] = []; const rnd = seeded(5);
let drag: { i: number; x0: number; y0: number; dx: number; dy: number } | null = null; const offs = PROJECTS.map(() => ({ x: new Spring(), y: new Spring(), tx: 0, ty: 0 }));
let s = 0, vw = innerWidth, vh = innerHeight; const LEN = 24;
const toS = (y: number) => y / Math.max(1, root.scrollHeight - innerHeight) * LEN, toY = (v: number) => v / LEN * (root.scrollHeight - innerHeight);
let plates: Plate[] = [];
const inSheet = (P: Plate, x: number, y: number) => { const c = Math.cos(P.rot), n = Math.sin(P.rot), dx = x - P.sheet[0], dy = y - P.sheet[1], qx = c * dx + n * dy, qy = -n * dx + c * dy; return Math.abs(qx) < P.sheet[2] / 2 && Math.abs(qy) < P.sheet[3] / 2; };

addEventListener('pointermove', (e) => {
  hand.x = e.clientX; hand.y = e.clientY; hand.moved = true; hand.over = true;
  if (drag) { offs[drag.i].tx = drag.dx + e.clientX - drag.x0; offs[drag.i].ty = drag.dy + e.clientY - drag.y0; }
  else if (s > 13.3 && s < 19.6 && !touch) body.style.cursor = plates.some((P) => P.a > .5 && inSheet(P, e.clientX, e.clientY)) ? 'grab' : '';
}, { passive: true });
document.addEventListener('pointerleave', () => { hand.over = false; });
const onUI = (e: Event) => !!(e.target as Element).closest('a,button,.bar,.index,figure,.visit');
addEventListener('pointerdown', (e) => {
  if (onUI(e)) return; hand.down = true; hand.x = e.clientX; hand.y = e.clientY;
  if (s < 0.6 && intro > 3.6) { flipTo = flipTo ? 0 : 1; sound.leaf(); }
  if (s > 5.6 && s < 9.0) { raining = true; sound.rain(1); }
  if (s > 13.3 && s < 19.6 && !touch) { const P = plates.find((P) => P.a > .5 && inSheet(P, e.clientX, e.clientY)); if (P) { drag = { i: P.i, x0: e.clientX, y0: e.clientY, dx: offs[P.i].tx, dy: offs[P.i].ty }; body.style.cursor = 'grabbing'; sound.rustle(); } }
  if (s > 22.0) plant(e.clientX, e.clientY);
}, { passive: true });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { hand.down = false; if (raining) { raining = false; sound.rain(0); } if (drag) { drag = null; body.style.cursor = 'grab'; } }, { passive: true });
function plant(x: number, y: number) {
  const vis = E.visit.getBoundingClientRect(); if (x > vis.left - 20 && x < vis.right + 20 && y > vis.top - 20 && y < vis.bottom + 20) return;
  plants.push({ x, y, r: (small ? 70 : 105) + rnd() * (small ? 40 : 70), at: time, k: rnd() }); if (plants.length > 14) plants.shift(); sound.plant();
}
for (const a of $$<HTMLAnchorElement>('[data-go]')) a.addEventListener('click', (e) => { e.preventDefault(); const y = toY(+a.dataset.go!); lenis ? lenis.scrollTo(y, { duration: 2.4 }) : scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' }); });
const soundBtn = $('.sound'); soundBtn.addEventListener('click', () => soundBtn.setAttribute('aria-pressed', String(sound.toggle())));

/* ---------- loading: the survey */
let loadK = 0, readyAt = -1, time = 0, intro = 0; const lv = $('[data-lv]');
stage?.load((k) => { loadK = k; }).then(() => undefined, (e) => { console.error(e); body.classList.add('ready'); });

/* ---------- layout, measured once per size */
let quietHead: Box = [0, 0, 0, 0], visitBox: Box = [0, 0, 0, 0];
function layout() {
  small = lite(); vw = innerWidth; vh = stage?.h || innerHeight; stage?.resize();
  const LY = small ? LAY_S : LAY; sheets.forEach((h, i) => css(h.el, '--w', `${(LY[i][3] * vw).toFixed(0)}px`));
  const v = E.visit; visitBox = [v.offsetLeft - 40, v.offsetTop - 30, v.offsetWidth + 80, v.offsetHeight + 60];
  quietHead = [E.h2.offsetLeft - 30, 0, Math.max(E.h2.offsetWidth, E.p2.offsetWidth) + 60, E.h2.offsetHeight + E.p2.offsetHeight + 90];
}
addEventListener('resize', layout); layout();

const frame: Frame = {
  paper: 1, con: 1, conP: 0,
  garden: { on: true, r: [0, 0, 1, 1], age: 2, draw: 1, ink: 0, lens: [0, 0, 0, 0], rain: 0, wet: 0, shade: 0, dim: 0, quiet: [0, 0, 0, 0], plants: [], alpha: 1 },
  section: { on: false, r: [0, 0, 1, 1], water: 0, tank: 0, quiet: [0, 0, 0, 0] },
  work: { on: false, plates: [] },
};
const SHEETS = [['01', 'Ground', '1:200'], ['02', 'Time', '1:200'], ['03', 'Below', '1:20'], ['04', 'Palette', '1:1'], ['05', 'Work', '1:500'], ['06', 'Visit', '1:200']];
const idx = $$<HTMLAnchorElement>('.index a'), shEl = $('[data-sheet]'), scEl = $('[data-scale]'), yEl = $('[data-year]'), ytEl = $('[data-yeart]'), mark = $('.ruler s'), litres = $('[data-litres]'), tagEl = E['lens-tag'];

/* ---------- the score. Everything is a function of s, in screens scrolled. */
function play(dt: number) {
  const f = frame, g = f.garden, m = parseFloat(getComputedStyle(root).getPropertyValue('--m')) || 30;
  /* 0. the survey, then the drawing, then the garden grows out of it */
  const t = intro, ink = ramp(0.15, 1.6, t), grow = ramp(1.75, 3.7, t);
  if (readyAt < 0) { text(lv, `+${(loadK * 12.4).toFixed(2).padStart(5, '0')}`); }
  f.paper = 1; f.con = 1; f.conP = loadK * 0.75 + ramp(0, 0.9, t) * 0.25;
  g.on = s < 9.9 || s > 21.2; g.alpha = 1; g.ink = ink; g.age = 2; g.rain = 0; g.wet = wetS.x; g.shade = 0; g.dim = 0; g.quiet = [0, 0, 0, 0]; g.plants = []; g.r = [0, 0, vw, vh];
  flip.step(flipTo, 4, dt); g.draw = Math.max(1 - grow, flip.x);
  /* 1. Ground: the lens shows the first drawing under the garden */
  const lensOn = !touch && hand.moved && hand.over && s < 0.55 && t > 3.6 && !flipTo;
  L.x.step(hand.x, 11, dt); L.y.step(hand.y, 11, dt); lensA.step(lensOn ? 1 : 0, 6, dt); lensR.step(lensOn ? (small ? 90 : 150) : 30, 5, dt);
  g.lens = [L.x.x, L.y.x, lensR.x, lensA.x];
  fade(tagEl, lensA.x > 0.6 ? (lensA.x - 0.6) / 0.4 : 0); if (lensA.x > 0.01) css(tagEl, 'transform', `translate3d(${(L.x.x + lensR.x * 0.72).toFixed(1)}px,${(L.y.x + lensR.x * 0.72).toFixed(1)}px,0)`);
  const heroIn = ramp(3.0, 4.2, t), heroOut = ramp(0.2, 0.75, s);
  g.shade = heroIn * (1 - ramp(0.4, 1.2, s)) * (1 - flip.x);
  lines(E.h0, heroIn * (1 - heroOut)); fade(E.h0, (heroIn > 0 ? 1 : 0) * (1 - heroOut)); css(E.h0, 'transform', `translate3d(0,${(-heroOut * 40).toFixed(1)}px,0)`);
  say(E.k0, 3.3, 4.2, 0.15, 0.55, t < 4.2 ? t : 4.2 + s); say(E.p0, 3.6, 4.5, 0.15, 0.55, t < 4.5 ? t : 4.5 + s); fade(E.n0, ramp(4.6, 5.4, t) * (1 - ramp(0.05, 0.3, s)) * (1 - flip.x * 0.5)); fade(E.cue, ramp(5, 6, t) * (1 - ramp(0.02, 0.2, s)));
  /* 2. Time: back to planting day, then forward to year 25 */
  const back = ramp(1.3, 2.65, s), fwd = ramp(3.25, 4.75, s), age = 2 - 2 * back + 2 * fwd; g.age = age;
  const years = age < 1 ? 6 * age : 6 + 19 * (age - 1), yr = Math.round(years);
  g.dim = 0.2 * hump(0.9, 1.4, 4.75, 5.1, s);
  text(yEl, String(yr)); text(ytEl, yr === 0 ? 'Planting day · October 2001' : yr === 25 ? 'years after planting · today' : 'years after planting');
  say(E.year, 0.95, 1.4, 4.75, 5.05, s, 30); css(E.year, 'translate', '0 -50%'); css(mark, 'left', `${(years / 25 * 100).toFixed(2)}%`);
  say(E.t1, 1.35, 1.7, 2.2, 2.5, s); lines(E.h1, ramp(2.5, 2.95, s)); fade(E.h1, hump(2.45, 2.55, 3.2, 3.5, s)); say(E.t3, 3.5, 3.9, 4.6, 4.95, s); say(E.ruler, 1.0, 1.4, 4.8, 5.1, s, 0);
  /* 3. Below: the garden lifts and the ground opens */
  const secH = small ? vh * 0.7 : vw / SEC_ASPECT, up = ramp(5.0, 6.05, s), deeper = ramp(6.6, 8.4, s), gy = -(up * 0.56 * vh + deeper * Math.max(0, secH - 0.56 * vh)) - ramp(8.7, 9.8, s) * vh * 0.25;
  g.r = [0, gy, vw, vh]; const secTop = gy + vh; f.section.on = s > 4.9 && s < 9.9; f.section.r = [0, secTop, vw, secH];
  const belowOn = s > 5.6 && s < 9.0; if (!belowOn && raining) { raining = false; sound.rain(0); }
  rainS.step(raining ? 1 : 0, raining ? 5 : 1.6, dt); wetS.step(raining ? 1 : 0, raining ? 1.2 : 0.25, dt); g.rain = rainS.x; g.wet = wetS.x * 0.8;
  water = raining ? Math.min(0.86, water + dt * 0.26) : Math.max(water > 0.3 ? 0.3 : water, water - dt * 0.03); if (raining && water > 0.5) tank = Math.min(1, tank + dt * 0.085);
  f.section.water = water; f.section.tank = tank; text(litres, Math.round(tank * 40000).toLocaleString('en-GB').replace(/,/g, ' '));
  const hTop = secTop + secH * (small ? 0.12 : 0.27); css(E.h2, 'top', `${hTop.toFixed(1)}px`); css(E.p2, 'top', `${(hTop + E.h2.offsetHeight + 22).toFixed(1)}px`);
  lines(E.h2, ramp(5.55, 6.2, s)); fade(E.h2, hump(5.5, 5.6, 8.7, 9.2, s)); say(E.p2, 5.9, 6.4, 8.7, 9.2, s, 18);
  f.section.quiet = E.h2.style.opacity !== '0' ? [quietHead[0], hTop - 30, quietHead[2], quietHead[3]] : [0, 0, 0, 0];
  fade(E.notes2, hump(5.3, 5.8, 8.8, 9.3, s) * (small ? 0 : 1)); css(E.notes2, 'transform', `translate3d(0,${secTop.toFixed(1)}px,0)`);
  NOTES.forEach(([u, v, dx, dy], i) => { const el = noteEls[i]; css(el, 'transform', `translate3d(${(u * vw + dx).toFixed(0)}px,${(v * secH + dy).toFixed(0)}px,0)`); fade(el, ramp(6.0 + i * 0.22, 6.4 + i * 0.22, s)); });
  css(noteEls[5], 'transform', `translate3d(${(m + 110).toFixed(0)}px,-26px,0)`); css(noteEls[6], 'transform', `translate3d(${(vw - m - 30).toFixed(0)}px,-26px,0)`);
  if (s > 5 && s < 9.4) { const sw = Math.round(vw), d = NOTES.map(([u, v, dx, dy], i) => { const o = ramp(6.0 + i * 0.22, 6.4 + i * 0.22, s); const x2 = u * vw + dx + (dx < 0 ? 200 : -4), y2 = v * secH + dy + 8; return o > 0 ? `<path d="M${(u * vw).toFixed(0)} ${(v * secH).toFixed(0)}L${x2.toFixed(0)} ${y2.toFixed(0)}" stroke="#d9502b" stroke-width="1" fill="none" stroke-dasharray="${(o * 400).toFixed(0)} 400"/><circle cx="${(u * vw).toFixed(0)}" cy="${(v * secH).toFixed(0)}" r="3" fill="#d9502b" opacity="${o.toFixed(2)}"/>` : ''; }).join('') + `<path d="M${(m + 132).toFixed(0)} 0H${(vw - m - 40).toFixed(0)}" stroke="#d9502b" stroke-width="1" stroke-dasharray="14 5 2 5"/>`; if (noteSvg.dataset.d !== d) { noteSvg.innerHTML = d; noteSvg.dataset.d = d; } void sw; }
  fade(E.n2, hump(6.3, 6.8, 8.6, 8.9, s)); fade(E.tank, hump(6.3, 6.8, 8.6, 8.9, s) * (tank > 0 || raining ? 1 : 0.0));
  /* 4. Palette: a sheet of tracing paper comes over, and the specimens are laid on it */
  const vin = ramp(8.75, 9.75, s), vout = ramp(12.9, 13.75, s), vdown = ramp(20.9, 21.6, s), vgone = ramp(21.75, 22.4, s);
  if (s < 17) { fade(E.vellum, vin > 0 && vout < 1 ? 1 : 0); css(E.vellum, 'transform', `translate3d(${((1 - vin) * 112).toFixed(2)}vw,${(-vout * 118).toFixed(2)}vh,0) rotate(${((1 - vin) * -5 + vout * 3).toFixed(2)}deg)`); }
  else { fade(E.vellum, vdown > 0 ? 1 - vgone : 0); css(E.vellum, 'transform', `translate3d(0,${((vdown - 1) * 118).toFixed(2)}vh,0) rotate(${((1 - vdown) * -3).toFixed(2)}deg)`); }
  const LY = small ? LAY_S : LAY; fade(E.herb, s > 9.2 && s < 13.6 ? 1 : 0);
  if (s > 9.2 && s < 13.6) sheets.forEach((h, i) => {
    const [cx, cy, rot, w, depth] = LY[i], drop = ramp(9.35 + i * 0.11, 9.95 + i * 0.11, s), away = ramp(12.45 + i * 0.05, 13.3 + i * 0.04, s), lift = h.lift.step(h.over && s < 12.4 ? 1 : 0, 9, dt);
    const ww = w * vw, hh = ww * 4 / 3, x = cx * vw - ww / 2, y = cy * vh - hh / 2 + (1 - drop) * vh * 0.95 - (s - 10.8) * depth * 46 - away * vh * (1.1 + depth * 0.3);
    const r = rot * (1 - lift) + (1 - drop) * (i % 2 ? 18 : -14) + away * (i % 2 ? -10 : 12);
    css(h.el, 'transform', `translate3d(${(x + away * (i - 2.5) * 40).toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${r.toFixed(2)}deg) scale(${(1 + lift * 0.06).toFixed(4)})`); css(h.el, '--lift', lift.toFixed(3)); css(h.el, 'z-index', lift > 0.02 ? 9 : i);
  });
  lines(E.h3, ramp(9.8, 10.5, s)); fade(E.h3, hump(9.7, 9.8, 12.5, 12.95, s)); css(E.h3, 'transform', `translate3d(0,${(-ramp(12.5, 12.95, s) * 40).toFixed(1)}px,0)`);
  say(E.p3, 10.2, 10.7, 12.4, 12.85, s); fade(E.n3, hump(10.6, 11.0, 12.2, 12.5, s));
  /* 5. Work: each sheet of tracing paper slides off its photograph */
  f.work.on = s > 12.8 && s < 20.0; plates = []; fade(E.work, f.work.on ? 1 : 0);
  const pW = (s - 13.95) / 1.65, wIn = ramp(12.9, 13.7, s), wOut = ramp(19.1, 19.8, s);
  projEls.forEach((el, i) => {
    const k = i - pW, a = k > -1.05 && k < 1.05 ? 1 : 0, px = k * vw;
    let pw = vw * 0.52, ph = pw / 1.5; if (ph > vh * 0.64) { ph = vh * 0.64; pw = ph * 1.5; }
    let bx = px + vw * 0.94 - pw, by = vh * 0.15 + (vh * 0.7 - ph) / 2; if (small) { pw = vw - m * 2; ph = pw / 1.5; bx = px + m; by = vh * 0.13; }
    const slide = 1 - ramp(0.02, 0.5, k), o = offs[i];
    if (a === 0 && (!drag || drag.i !== i)) { o.tx = 0; o.ty = 0; }
    o.x.step(o.tx, 14, dt); o.y.step(o.ty, 14, dt);
    const cx = bx + pw / 2 + slide * pw * (small ? 0.02 : 0.06) + o.x.x, cy = by + ph / 2 + slide * ph * (small ? 0.7 : 0.66) + o.y.x;
    if (a && f.work.on) plates.push({ photo: [bx, by, pw, ph], sheet: [cx, cy, pw * 1.08, ph * 1.08], rot: slide * 0.045 + o.x.x * 0.00004, a: 1, sheetIn: 1, i });
    fade(el, a * (1 - Math.min(1, Math.abs(k) * 2.4)) * wIn * (1 - wOut));
    css(el, 'transform', small ? `translate3d(${(px + m).toFixed(1)}px,${(by + ph + 0.62 * ph + 20).toFixed(1)}px,0)` : `translate3d(${(px * 1.15 + m + 118).toFixed(1)}px,${(vh * 0.27).toFixed(1)}px,0)`);
  });
  plates.sort((A, B) => Math.abs(A.i - pW) - Math.abs(B.i - pW)).reverse(); f.work.plates = plates.slice(-2);
  fade(E.n4, touch ? 0 : hump(14.0, 14.4, 18.8, 19.2, s));
  /* 6. Practice */
  if (s > 19.6 && s < 21.4) { f.paper = 0; f.con = 0.75; f.conP = ramp(19.6, 20.8, s); }
  say(E.practice, 19.85, 20.35, 21.0, 21.35, s, 30); lines($('.head', E.practice), ramp(19.95, 20.5, s));
  /* 7. Visit: the drawing again, and trees planted by hand */
  const vis = ramp(21.45, 21.6, s);
  if (s > 21.0) { f.paper = vis; f.con = 0.5 * vis; f.conP = 1; g.r = [0, 0, vw, vh]; g.draw = 1; g.age = 2; g.ink = ramp(21.5, 22.55, s); g.shade = 0; g.dim = 0; g.lens = [0, 0, 0, 0]; g.quiet = [visitBox[0], visitBox[1], visitBox[2], visitBox[3]]; g.alpha = vis; }
  for (const p of plants) { const k = clamp((time - p.at) / 1.4), e = 1 - (1 - k) ** 3; g.plants.push(p.x, p.y, p.r * e * ramp(21.6, 22.0, s), p.k); }
  lines($('.head', E.visit), ramp(22.0, 22.6, s)); fade(E.visit, ramp(21.9, 22.05, s)); say($('.t', E.visit), 22.3, 22.7, 99, 99, s); say($('.links', E.visit), 22.5, 22.9, 99, 99, s); say($('address', E.visit), 22.6, 23.0, 99, 99, s);
  css(E.visit, 'pointer-events', s > 22.2 ? 'auto' : 'none');
  fade(E.n5, ramp(22.6, 23.0, s) * (plants.length ? 0.4 : 1)); fade(E.foot, ramp(22.7, 23.2, s) * 0.92); css(E.foot, 'transform', `translate3d(0,${((1 - ramp(22.7, 23.7, s)) * 60).toFixed(1)}%,0)`); fade(E.small, ramp(23.3, 23.8, s));
  /* chrome: ink over paper, light over pictures and night */
  const below = s > 4.9 && s < 9.9, paperTop = (s > 9.45 && s < 13.35) || s > 21.3 || readyAt < 0, gb = gy + vh;
  root.classList.toggle('paper', paperTop || (below && gb < 40)); $('.index').classList.toggle('paper', paperTop || (below && gb < vh * 0.42)); $('.block').classList.toggle('paper', paperTop || (below && gb < vh - 90));
  const act = s < 1.0 ? 0 : s < 5.2 ? 1 : s < 9.5 ? 2 : s < 13.4 ? 3 : s < 21.3 ? 4 : 5; idx.forEach((a, i) => a.classList.toggle('on', i === act));
  const sh = SHEETS[act]; text(shEl, `Sheet ${sh[0]} / 06 · ${act === 4 && s > 19.6 ? 'Practice' : act === 4 ? `Work · ${String(clamp(Math.round(pW), 0, 3) + 1).padStart(2, '0')}` : sh[1]}`); text(scEl, `Scale ${sh[2]}`);
  body.classList.toggle('on-visit', s > 21.6);
  sound.scene(s);
}

/* ---------- the loop */
let last = performance.now();
function tick(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt; if (stage) stage.time = time;
  lenis?.raf(now); s = toS(lenis ? lenis.animatedScroll : scrollY);
  if (readyAt < 0 && stage?.ready) { readyAt = time; body.classList.add('ready'); lenis?.stop(); }
  if (readyAt >= 0) { intro = time - readyAt; if (intro > 3.4) lenis?.start(); }
  if (stage) { play(dt); stage.draw(frame); }
  requestAnimationFrame(tick);
}
if (stage) { lenis?.stop(); requestAnimationFrame(tick); }
void part; void lerp; void CIST;
/* ?debug: jump anywhere in the score from the console or a test */
if (query.has('debug')) Object.assign(window, { verdant: { go: (v: number) => { lenis ? lenis.scrollTo(toY(v), { immediate: true, force: true }) : scrollTo(0, toY(v)); }, get s() { return s; }, get intro() { return intro; }, plant: (x: number, y: number) => plant(x, y), bench: (n = 60) => { const g = stage!.c.gl, px = new Uint8Array(4); play(0); const t0 = performance.now(); for (let i = 0; i < n; i++) { stage!.time += 0.016; stage!.draw(frame); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); } return +((performance.now() - t0) / n).toFixed(2); } } });
