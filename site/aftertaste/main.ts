import gsap from 'gsap';
import * as THREE from 'three';
import { BLANK, FLAVOURS } from './bars';
import { Bar, Crumbs, EYE, Loose, LONG, RATIO, STRIP_Y, TAB, Table, grey, load, shut } from './gl';
import { LETTERS, MARK_W } from './mark';
import { type Body, body, grab, hand, hit, letGo, near, step } from './physics';

type Mode = 'table' | 'tidy' | 'one' | 'box';
const $ = <T extends Element = HTMLElement>(q: string, r: ParentNode = document) => r.querySelector<T>(q)!, $$ = <T extends Element = HTMLElement>(q: string, r: ParentNode = document) => [...r.querySelectorAll<T>(q)];
const url = (n: string) => `${import.meta.env.BASE_URL}aftertaste/${n}.webp`.replace(/^\.\//, '../');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, doc = document.documentElement, page = document.body;
const N = FLAVOURS.length, HOME = '#f3d9d2', INK = '#2a100b', DEG = Math.PI / 180, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const TILT = [-9, 7, -12, 5, 11, -6, 13, -4, 8, -13, 6, -8, 10], IN = [0, 16, -8, 12, -4, 20, 4, -10, 14, 0, 18, -6, 8];

const table = new Table($('canvas')), bars = FLAVOURS.map((f) => new Bar(table.scene, f)), crumbs = new Crumbs(table.scene);
const bodies = bars.map(() => body(150, RATIO)); let pile = bars.map((_, i) => i);
/** Loose things on the table while a bar is open: ingredients, and the rows that have been broken off. */
let loose: { b: Body; row?: number; pic?: Loose }[] = [];

let mode: Mode = 'table', W = 1, H = 1, tall = false, bw = 150, cur = -1, opened = false, busy = false, eaten = 0;
let ring: { u: number; x: number; y: number }[] = [], us = bars.map((_, k) => k / N), order = bars.map((_, i) => i), spin = 0, sort: 'hue' | 'cocoa' | 'minutes' = 'hue', line = order.slice().sort((a, b) => FLAVOURS[a].hue - FLAVOURS[b].hue);
const box: number[] = [];

/* ---------- where everything belongs ---------- */
function measure() {
  W = innerWidth; H = innerHeight; tall = W < 760 || W < H; table.size(W, H);
  bw = tall ? Math.min(W * .245, H * .128) : clamp(Math.min(W * .124, H * .212), 70, 330);
  // A rounded path around the words, measured in bars rather than pixels: tall things need more room where the path runs up and down.
  const a = W / 2 - bw * (tall ? .13 : .42), b = H / 2 - bw * (tall ? .6 : .47), e = tall ? 2 / 5 : 2 / 3.4, pow = (v: number) => Math.sign(v) * Math.abs(v) ** e, pts: { u: number; x: number; y: number }[] = []; let s = 0;
  for (let i = 0; i <= 720; i++) { const t = (i / 720) * Math.PI * 2, x = W / 2 + a * pow(Math.cos(t)), y = H / 2 + b * pow(Math.sin(t)), p = pts[i - 1]; if (p) s += Math.hypot(x - p.x, y - p.y); pts.push({ u: s, x, y }); }
  ring = pts.map((p) => ({ ...p, u: p.u / s })); relax(500); doc.style.setProperty('--bar', `${one().w}px`); aim(true);
}
function at(u: number) { u -= Math.floor(u); let lo = 0, hi = ring.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ring[m].u <= u) lo = m; else hi = m; } const p = ring[lo], q = ring[hi], k = (u - p.u) / Math.max(1e-6, q.u - p.u); return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k }; }
/** Upright bars miss each other when they are a width apart sideways or a height apart up and down. This evens out that distance all the way round, corners included. */
function relax(times: number) {
  const P = us.map(at), gap = (p: { x: number; y: number }, q: { x: number; y: number }) => ((Math.abs(p.x - q.x) / bw) ** 6 + (Math.abs(p.y - q.y) / bw / RATIO) ** 6) ** (1 / 6);
  while (times--) for (let k = 0; k < N; k++) { const d = gap(P[k], P[(k + 1) % N]) - gap(P[(k + N - 1) % N], P[k]); us[k] += clamp(d * .012, -.004, .004); P[k] = at(us[k]); }
}
/** Every other bar leans the other way. */
const lean = () => (cur >= 0 && order.indexOf(cur) % 2 ? -1 : 1);
/** The open bar: its width, and its middle while shut and once open. */
function one() {
  if (tall) { const w = Math.min(W * .46, (H - 385) / 2.68); return { w, x: W / 2, y: (150 + H - 200) / 2, oy: 152 + w * 1.76, a: lean() * 4 }; }
  const w = Math.min(H * .33, W * .25); return { w, x: W / 2, y: H / 2 + 8, oy: H / 2 + w * .43, a: lean() * 5 };
}
function wall() {
  const pad = tall ? 18 : Math.max(30, W * .023), cols = tall ? 4 : 7, rows = tall ? 4 : 2, gap = tall ? 12 : W * .0135, low = H < 480 && !tall, top = tall ? 74 : low ? 62 : 84, tag = tall ? 26 : low ? 2 : 34, foot = tall ? 12 : low ? 8 : 22;
  const w = Math.min((W - pad * 2 - gap * (cols - 1)) / cols, (H - top - foot - rows * tag - gap * .4 * (rows - 1)) / rows / RATIO), left = (W - cols * w - (cols - 1) * gap) / 2, rh = w * RATIO + tag + gap * .4, t0 = top + Math.max(0, (H - top - foot - rows * rh) / 2);
  const cell = (i: number) => ({ x: left + (i % cols) * (w + gap), y: t0 + Math.floor(i / cols) * rh });
  return { w, cell, span: tall ? 3 : 1, gap };
}
function tray() {
  const g = tall ? 14 : 20, n = tall ? 2 : 4, b = tall ? Math.min(W * .32, (H - 400) / 2 / RATIO) : Math.min((W * .6 - g * 5) / 4, H * .36), w = b * n + g * (n + 1), h = b * RATIO * (4 / n) + g * (4 / n + 1), x = tall ? (W - w) / 2 : Math.max(44, W * .055), y = tall ? 92 : (H - h) / 2;
  return { g, b, w, h, x, y, at: (k: number) => ({ x: g + (k % n) * (b + g), y: g + Math.floor(k / n) * (b * RATIO + g) }) };
}
/** Off the table, in the direction it was already lying. */
function away(i: number) { const b = bodies[i], dx = b.tx - W / 2 || .1, dy = b.ty - H / 2, r = Math.hypot(dx / W, dy / H) || .1, k = 1 / r; b.tx = W / 2 + dx * k * .98; b.ty = H / 2 + dy * k * 1.12; b.ta = (TILT[i] * 2.4) * DEG; b.tw = bw; }

function slots() { order.forEach((i, k) => { const b = bodies[i], p = at(us[k]), dx = W / 2 - p.x, dy = H / 2 - p.y, l = Math.hypot(dx, dy) || 1; b.tx = p.x + (dx / l) * IN[i] * bw / 170; b.ty = p.y + (dy / l) * IN[i] * bw / 170; b.ta = (TILT[i] + clamp(spin * 60, -14, 14)) * DEG; b.tw = bw; }); }
function aim(jump = false) {
  doc.style.setProperty('--bar', `${one().w}px`);
  if (mode === 'table') slots();
  if (mode === 'tidy') { const g = wall(); line.forEach((i, k) => { const c = g.cell(tall ? k : k + 1), b = bodies[i]; b.tx = c.x + g.w / 2; b.ty = c.y + g.w * RATIO / 2; b.ta = 0; b.tw = g.w; }); const c = g.cell(tall ? 13 : 0), el = $('.cell'); el.style.cssText = `--x:${c.x}px;--y:${c.y}px;--w:${g.w * g.span + g.gap * (g.span - 1)}px;--h:${g.w * RATIO}px`; labels(); }
  if (mode === 'one') { slots(); const o = one(); bodies.forEach((b, i) => { if (i === cur) { b.tx = o.x; b.ty = opened ? o.oy : o.y; b.ta = (cur === BLANK && !opened ? 0 : o.a) * DEG; b.tw = o.w; } else away(i); }); if (!tall) for (const [i, side] of [[step1(-1), -1], [step1(1), 1]]) { const b = bodies[i]; b.tx = side < 0 ? W * .012 + bw * .5 : W * .988 - bw * .5; b.ty = H + bw * .16; b.ta = side * -9 * DEG; b.tw = bw * .92; } }
  if (mode === 'box') { slots(); const t = tray(); bodies.forEach((b, i) => { const k = box.indexOf(i); if (k < 0) away(i); else { const c = t.at(k); b.tx = t.x + c.x + t.b / 2; b.ty = t.y + c.y + t.b * RATIO / 2; b.ta = 0; b.tw = t.b * .97; } }); const el = $('.tray'); el.style.cssText = `--x:${t.x}px;--y:${t.y}px;--w:${t.w}px;--h:${t.h}px;--b:${t.b}px`; $$('i', el).forEach((s, i) => { const c = t.at(i); s.style.left = `${c.x}px`; s.style.top = `${c.y}px`; }); }
  if (jump) for (const b of bodies) if (mode !== 'table') { b.x = b.tx; b.y = b.ty; b.a = b.ta; b.w = b.tw; b.vx = b.vy = b.va = 0; }
}
const step1 = (d: number) => order[(order.indexOf(cur) + d + N) % N];
/** Hands the bars a new place, one after the other. */
function deal(k: number, gap: number, by: (i: number) => number) { const seq = bars.map((_, i) => i).sort((a, b) => by(a) - by(b)); seq.forEach((i, n) => { const b = bodies[i]; if (b.held) return; b.k = k; b.grip = 1; b.free = 0; b.wait = calm ? 0 : n * gap; b.lift = 0; }); }

/* ---------- the words ---------- */
const slot = $('.slot'), said = $('.line'), pics = new Map<number, HTMLImageElement>(); let shown = 0, spoken = -1, idle = 0;
const DEFAULT = said.firstElementChild!.textContent!;
const picture = (i: number) => { let p = pics.get(i); if (!p) { p = new Image(); p.src = url(`ing-${FLAVOURS[i].slug}`); p.alt = ''; p.draggable = false; pics.set(i, p); } return p; };
function swap(i: number) {
  if (i === shown && slot.firstChild) return; shown = i; idle = 0; const img = picture(i).cloneNode() as HTMLImageElement; slot.setAttribute('aria-label', FLAVOURS[i].little);
  for (const o of $$<HTMLImageElement>('img', slot)) if (!o.dataset.off) { o.dataset.off = '1'; o.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-38%) scale(.3) rotate(-40deg)', opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' }).onfinish = () => o.remove(); }
  slot.append(img); img.animate([{ transform: 'translateY(46%) scale(.2) rotate(50deg)', opacity: 0 }, { transform: 'translateY(-7%) scale(1.1) rotate(-7deg)', opacity: 1, offset: .55 }, { transform: 'none', opacity: 1 }], { duration: calm ? 1 : 620, delay: 60, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
}
function say(i: number) { if (i === spoken) return; spoken = i; const f = FLAVOURS[i], s = document.createElement('span'); s.textContent = i < 0 ? DEFAULT : i === BLANK ? (drawn ? 'Your own wrapper. Not bad at all.' : 'This one is blank. Draw on it.') : `${f.name.join(' ')}. ${f.medium} by ${f.by}.`; said.replaceChildren(s); s.animate([{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.16,1,.3,1)' }); }

const tags = $('.tags'); tags.innerHTML = FLAVOURS.map((f) => `<p><span>${f.name.join(' ')}</span><span></span></p>`).join('');
function labels() { const g = wall(), t = [...tags.children] as HTMLElement[]; line.forEach((i, k) => { const c = g.cell(tall ? k : k + 1); t[i].style.cssText = `--w:${g.w}px;transform:translate(${c.x}px,${c.y + g.w * RATIO + (tall ? 5 : 9)}px)`; t[i].lastElementChild!.textContent = i === BLANK ? '' : sort === 'cocoa' ? `${FLAVOURS[i].cocoa}%` : sort === 'minutes' ? `${FLAVOURS[i].minutes} min` : ''; }); }
function resort(by: typeof sort) {
  sort = by; const v = (i: number) => (i === BLANK ? 1e9 : FLAVOURS[i][by]); line = bars.map((_, i) => i).sort((a, b) => v(a) - v(b)); $$('[data-sort]').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.sort === by)));
  if (mode !== 'tidy') return; tags.classList.remove('on'); deal(34, .022, (i) => line.indexOf(i)); aim(); bodies.forEach((b) => { b.vz += 240; }); clearTimeout(tagT); tagT = window.setTimeout(() => tags.classList.add('on'), 620);
}
let tagT = 0;

/* ---------- the colour of the table ---------- */
const flood = $('.flood'); let wet: Animation | null = null, ground = HOME;
function paint(color: string, ink: string, x: number, y: number) {
  if (color === ground) return; const R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) + 4, was = ground; ground = color; wet?.cancel(); page.style.background = doc.style.background = was; flood.style.background = color;
  wet = flood.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${R}px at ${x}px ${y}px)` }], { duration: calm ? 1 : 950, easing: 'cubic-bezier(.6,0,.15,1)', fill: 'forwards' }); wet.onfinish = () => { page.style.background = doc.style.background = color; wet?.cancel(); wet = null; };
  table.shade(ink === INK || lum(ink) < .5 ? ink : '#1a0a06'); $('meta[name=theme-color]').setAttribute('content', color); doc.style.setProperty('--ink', ink); doc.style.setProperty('--ground', color);
}
const rgb = (c: string) => { const v = parseInt(c.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; }, apart = (a: string, b: string) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const lum = (c: string) => { const v = parseInt(c.slice(1), 16); return ((v >> 16) * .3 + ((v >> 8) & 255) * .6 + (v & 255) * .1) / 255; };

/* ---------- moving between them ---------- */
const show = (m: Mode) => { mode = m; page.dataset.mode = m; for (const [k, q] of [['table', '.hero'], ['tidy', '.wall'], ['one', '.one'], ['box', '.pack']]) $(q).toggleAttribute('inert', k !== m); $('.back span').textContent = 'Back to the table'; };
const top = (i: number) => { pile = [...pile.filter((k) => k !== i), i]; };
function go(m: Mode, push = true) {
  if (m === 'one') return; leave(); const from = mode; show(m); tags.classList.remove('on'); clearTimeout(tagT);
  if (m === 'table') { deal(from === 'tidy' ? 17 : 13, .018, (i) => order.indexOf(i)); paint(HOME, INK, W / 2, H / 2); say(-1); }
  if (m === 'tidy') { deal(26, .032, (i) => line.indexOf(i)); paint('#dde6c4', INK, W / 2, H / 2); tagT = window.setTimeout(() => tags.classList.add('on'), 1050); }
  if (m === 'box') { deal(22, .03, (i) => (box.indexOf(i) + 14) % 14); paint('#5a2716', '#ffe3cf', W - 60, 40); bill(); }
  aim(); if (push) history.replaceState(null, '', m === 'table' ? location.pathname + location.search : `#${m}`);
}
/** Closes whatever is open; the wrapper goes back on while it travels. */
function leave() {
  if (cur < 0) return; const bar = bars[cur], o = bar.open; gsap.killTweensOf(o); tl?.kill(); $('.one').classList.remove('in', 'open', 'ready', 'eaten'); bar.mend(); crumbs.clear();
  for (const l of loose) if (l.pic) { const p = l.pic; gsap.to(p, { alpha: 0, duration: .22, onComplete: () => p.gone() }); fading.push(l as { b: Body; pic: Loose }); } loose = [];
  if (o.cap > 0 || o.tear > .5) { o.strip = o.cap = 1; gsap.to(o, { rise: 0, peel: 0, duration: calm ? 0 : .5, ease: 'power2.inOut' }); gsap.to(o, { cap: 0, strip: 0, tear: 0, pullX: 0, pullY: 0, duration: calm ? 0 : .5, delay: calm ? 0 : .3, ease: 'power2.out' }); } else gsap.to(o, { tear: 0, pullX: 0, pullY: 0, duration: .35 });
  opened = false; eaten = 0; busy = false; cur = -1;
}
const fading: { b: Body; pic: Loose }[] = [];
let tl: gsap.core.Timeline | null = null, hintT = 0;
const words = (e: Element, lines: string[]) => { e.replaceChildren(...lines.map((t) => { const l = document.createElement('span'), s = document.createElement('span'); l.className = 'ln'; s.textContent = t; l.append(s); return l; })); };
const big = new Set<number>();
async function fetchBig(i: number) { const f = FLAVOURS[i]; if (i !== BLANK) load(url(`art-${f.slug}`)).then((t) => { big.add(i); bars[i].art(t); }).catch(() => {}); return load(url(`choc-${f.choc}`)).then((t) => bars[i].fill(t)).catch(() => {}); }

function pick(i: number, dir = 0) {
  if (mode === 'one' && i === cur) return; const before = cur, sec = $('.one'); leave(); const was = mode; cur = i; show('one'); top(i); void fetchBig(i); swap(i);
  const f = FLAVOURS[i], b = bodies[i]; b.hx = b.hy = 0; const start = { x: clamp(b.x, 0, W), y: clamp(b.y, 0, H) };
  bodies.forEach((q, k) => { q.wait = 0; q.lift = 0; q.grip = 1; q.free = 0; q.k = k === i ? 24 : was === 'one' ? 20 : 11; });
  aim(); if (before >= 0 && dir) { const p = bodies[before]; p.tx = tall ? W / 2 - dir * W : p.tx; }
  b.vz += 420; paint(f.ground, f.ink, start.x, start.y);
  const plain = apart(f.strip, f.ground) < 90; sec.style.setProperty('--strip', plain ? f.ink : f.strip); sec.style.setProperty('--on', plain ? f.ground : f.on);
  setTimeout(() => { if (cur !== i) return; words($('h2', sec), f.name); $('.by', sec).textContent = i === BLANK ? 'A wrapper by you' : `${f.medium} by ${f.by}`; $('.made').textContent = f.made; $('.draw').hidden = i !== BLANK; $('.made').hidden = i === BLANK;
    const n = $$('.taste .n'); [f.first, f.then, f.after].forEach((t, k) => { n[k].textContent = t; n[k].classList.remove('now'); }); $('.inside').textContent = `${f.cocoa}% cocoa. ${f.inside} No alcohol, no gelatine. Halal.`; label(); requestAnimationFrame(() => sec.classList.add('in')); }, before >= 0 ? 240 : 60);
  clearTimeout(hintT); hintT = window.setTimeout(() => { if (cur !== i || opened) return; sec.classList.add('ready'); nudge(); }, 1150);
  history.replaceState(null, '', `#${f.slug}`); for (const d of [1, -1]) void fetchBig(step1(d));
}
/** The tab lifts by itself, once, to show that it can. */
function nudge() { if (calm || cur < 0) return; const o = bars[cur].open; gsap.timeline().to(o, { tear: .17, pullY: -.03, duration: .5, ease: 'power2.out' }).to(o, { tear: .085, pullY: 0, duration: .8, ease: 'elastic.out(1, .5)' }); }

/* ---------- unwrapping ---------- */
function tearAll(fast = 1) {
  if (cur < 0 || opened || busy) return; busy = true; const o = bars[cur].open, left = 1 - o.tear; $('.one').classList.remove('ready'); gsap.killTweensOf(o);
  gsap.to(o, { tear: 1, duration: calm ? 0 : Math.max(.12, .85 * left * fast), ease: 'power1.inOut', onUpdate: () => { o.pullY = -.16 * Math.sin(o.tear * 2.6); }, onComplete: reveal });
}
function reveal() {
  if (cur < 0) return; const i = cur, bar = bars[i], o = bar.open, b = bodies[i], k = calm ? 0 : 1; o.tear = 1; opened = true; busy = true; $('.one').classList.remove('ready'); b.k = 13; b.vz += 260; b.va += .5; aim();
  const c = Math.cos(b.a), s = Math.sin(b.a), y = -STRIP_Y * b.w; crumbs.burst(b.x - y * s, b.y + y * c, b.a, b.w, FLAVOURS[i].strip, 7, 4, .7);
  tl = gsap.timeline({ onComplete: () => { busy = false; } });
  tl.to(o, { strip: 1, duration: .95 * k, ease: 'power1.in' }, 0).to(o, { cap: 1, duration: .75 * k, ease: 'power2.in' }, .04 * k)
    .to(o, { rise: .88, duration: 1.15 * k, ease: 'power3.inOut' }, .3 * k).to(o, { peel: 1, duration: 1.25 * k, ease: 'power2.inOut' }, .95 * k)
    .add(() => scatter(i), 1.35 * k).add(() => $('.one').classList.add('open'), 1.0 * k);
}
/** Three of whatever is in it land around the bar. */
async function scatter(i: number) {
  const img = picture(i); const t = await load(img.src); if (cur !== i) return; const p = img.naturalHeight / img.naturalWidth || 1, o = one(), w = o.w;
  const spots = tall ? [[-.93, -.62, .4, -12], [.9, .1, .34, 20]] : [[-.86, -1.02, .5, -14], [.86, 1.02, .54, 16], [-.8, .96, .36, 38]];
  spots.forEach(([sx, y, s, a], n) => { const x = tall ? sx : sx * lean(); const b = body(w * s, p), pic = new Loose(table.scene, t, p); b.x = o.x + x * w; b.y = o.y + y * w; b.a = a * DEG; b.z = 260 + n * 120; b.vz = -100; b.va = (n % 2 ? 1 : -1) * 1.6; b.tw = b.w; b.w *= .9; b.grip = 0; b.free = 1e9; b.k = 60; b.wait = n * .09; loose.push({ b, pic }); });
}
function snap(held = false): Body | null {
  if (!opened || cur < 0 || eaten > 3 || bars[cur].open.rise < .85) return null; const bar = bars[cur], m = bodies[cur], r = bar.rowAt(eaten, m), b = body(r.w, r.ratio), n = eaten++;
  b.x = r.x; b.y = r.y; b.a = m.a; b.z = 4; b.grip = 0; b.free = 1e9; b.k = 60; bar.snap(n, b, table.scene); loose.push({ b, row: n });
  const c = Math.cos(m.a), s = Math.sin(m.a), h = r.w * r.ratio / 2; crumbs.burst(r.x - h * s, r.y + h * c, m.a, r.w, FLAVOURS[cur].crumb, 30, r.w * .026);
  if (!held) { const side = n % 2 ? -1 : 1; b.vx = side * (tall ? 380 : 620) + (Math.random() - .5) * 80; b.vy = -60 + n * 150; b.va = side * (1.6 + Math.random()); b.vz = 420; } m.vy += 90; m.va += (n % 2 ? .35 : -.35);
  $('.one').classList.add('eaten'); $$('.taste .n').forEach((p, k) => p.classList.toggle('now', k === Math.min(2, n))); return b;
}

/* ---------- the blank one ---------- */
const paper = document.createElement('canvas'); paper.width = 753; paper.height = 1338; const pen = paper.getContext('2d')!; const sheetTex = new THREE.CanvasTexture(paper); sheetTex.flipY = false; sheetTex.generateMipmaps = true; sheetTex.minFilter = THREE.LinearMipmapLinearFilter; sheetTex.anisotropy = 4;
let drawn = false, pencil = '#e5281f', last: [number, number] | null = null; const KEEP = 'aftertaste-wrapper';
function blankPaper() { pen.globalAlpha = 1; pen.fillStyle = '#ebe8e1'; pen.fillRect(0, 0, 753, 1338); pen.fillStyle = '#e5281f'; pen.textAlign = 'center'; pen.font = '560 92px "Radio Canada Big", sans-serif'; pen.letterSpacing = '-5px'; pen.fillText('This one', 376, 690); pen.fillText('is yours.', 376, 782); sheetTex.needsUpdate = true; drawn = false; }
function stroke(x: number, y: number) {
  if (!drawn) { pen.globalAlpha = 1; pen.fillStyle = '#ebe8e1'; pen.fillRect(0, 0, 753, 1338); drawn = true; } const [ox, oy] = last ?? [x - .1, y], d = Math.hypot(x - ox, y - oy), n = Math.max(1, Math.round(d / 2.5)); pen.fillStyle = pencil;
  for (let i = 0; i < n; i++) { const t = i / n, px = ox + (x - ox) * t, py = oy + (y - oy) * t; for (let k = 0; k < 9; k++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 11; pen.globalAlpha = .25 + Math.random() * .5; pen.beginPath(); pen.arc(px + Math.cos(a) * r, py + Math.sin(a) * r, 1.2 + Math.random() * 3.2, 0, 7); pen.fill(); } }
  last = [x, y]; sheetTex.needsUpdate = true;
}
const PENCILS: [string, string][] = [['#e5281f', 'Red'], ['#f5a81c', 'Honey'], ['#1f8a4c', 'Leaf'], ['#1f49d8', 'Blue'], ['#ef7fb0', 'Pink'], ['#1b1412', 'Black']];
$('.pencils').innerHTML = PENCILS.map(([c, n], i) => `<button type="button" role="radio" aria-label="${n}" aria-checked="${!i}" style="--c:${c}"></button>`).join('');
$$('.pencils button').forEach((b, i) => b.addEventListener('click', () => { pencil = PENCILS[i][0]; $$('.pencils button').forEach((o) => o.setAttribute('aria-checked', String(o === b))); }));
$('.again').addEventListener('click', () => { blankPaper(); try { localStorage.removeItem(KEEP); } catch { /* private window */ } });

/* ---------- the box ---------- */
const boxed = $('.boxed'), count = $('b', boxed), add = $('.add');
function label() { const has = box.includes(cur), full = box.length > 3; $('span', add).textContent = has ? 'Take it out of the box' : full ? 'Your box is full' : 'Put it in the box, €9'; }
function put(i: number) { if (box.includes(i) || box.length > 3) return false; box.push(i); tally(); return true; }
function tally() { count.textContent = String(box.length); count.animate([{ scale: 1 }, { scale: 1.45 }, { scale: 1 }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.5,1)' }); if (cur >= 0) label(); }
function bill() {
  const n = box.length, num = ['Four', 'Three', 'Two', 'One'][n]; $('.sum h2').textContent = n === 0 ? 'Nothing in it yet.' : n === 4 ? 'That’s a box.' : 'Your box';
  $('.sum p').textContent = n === 0 ? 'A box holds four. Throw a bar at the button in the corner, or add one while it is open.' : n === 4 ? `${box.map((i) => (i === BLANK ? 'your own' : FLAVOURS[i].name.join(' '))).join(', ').replace(/, ([^,]*)$/, ' and $1')}. Four bars for €34, posted tomorrow.` : `${num} more and it closes. €9 a bar, or €34 for the four. Drag one out if you change your mind.`;
  $('.send span').textContent = n === 4 ? 'Send it, €34' : n ? 'Pick another' : 'Pick a bar'; $('.send').dataset.do = n === 4 ? 'send' : 'pick';
}
add.addEventListener('click', () => {
  if (cur < 0) return; const i = cur; if (box.includes(i)) { box.splice(box.indexOf(i), 1); tally(); return; } if (!put(i)) { go('box'); return; }
  const r = boxed.getBoundingClientRect(), b = bodies[i]; // closes, and flies to the corner
  go('table'); b.k = 30; b.tx = r.left + r.width / 2; b.ty = r.top + r.height / 2; flying = { i, t: .62 };
});
let flying: { i: number; t: number } | null = null;
$('.send').addEventListener('click', (e) => { if ((e.currentTarget as HTMLElement).dataset.do !== 'send') { go('table'); return; } $('.sum h2').textContent = 'It’s on its way.'; $('.sum p').textContent = 'Four bars, four artists. Try to make them last.'; const b = $('.send'); $('span', b).textContent = 'Start another'; b.dataset.do = 'pick'; box.slice().forEach((i, n) => { const q = bodies[i]; q.wait = n * .07; q.k = 9; q.tx += W * 1.4; q.ta = .5; }); $('.tray').animate([{ transform: 'none' }, { transform: `translateX(${-24}px)`, offset: .2 }, { transform: `translateX(${W * 1.2}px) rotate(6deg)` }], { duration: 1100, easing: 'cubic-bezier(.6,0,.4,1)' }); box.length = 0; tally(); });
boxed.addEventListener('click', () => go(mode === 'box' ? 'table' : 'box'));

/* ---------- the hand ---------- */
let over = -1, press: { kind: 'bar' | 'tear' | 'draw' | 'choc' | 'loose' | 'empty'; i: number; b?: Body; x: number; y: number; t: number; moved: boolean; lx: number } | null = null, trail: { x: number; y: number; t: number }[] = [], mx = 0, my = 0, eatClick = false;
const local = (i: number, x: number, y: number) => { const b = bodies[i], c = Math.cos(b.a), s = Math.sin(b.a), dx = x - b.x, dy = y - b.y; return { x: (dx * c + dy * s) / b.w, y: (dx * s - dy * c) / b.w }; };
const under = (x: number, y: number) => { for (let k = pile.length - 1; k >= 0; k--) if (hit(bodies[pile[k]], x, y, EYE, W / 2, H / 2)) return pile[k]; return -1; };
const looseUnder = (x: number, y: number) => { for (let k = loose.length - 1; k >= 0; k--) if (hit(loose[k].b, x, y, EYE, W / 2, H / 2, 4)) return loose[k]; return null; };
/** On the open bar: the tab and strip, the bare chocolate above the sleeve, or the paper. */
function part(x: number, y: number) { const p = local(cur, x, y), o = bars[cur].open; if (opened) return Math.abs(p.x) < .48 && p.y > .64 && p.y < RATIO / 2 - .035 + o.rise - eaten * .28 ? 'choc' : Math.abs(p.x) < .5 && p.y < .64 && p.y > -RATIO / 2 ? 'sleeve' : ''; const inside = Math.abs(p.y) < RATIO / 2 && p.x > -.5 - TAB && p.x < .5; if (p.x > -.5 - TAB - .1 && p.x < .56 && Math.abs(p.y - STRIP_Y) < .12) return 'tear'; return inside ? (cur === BLANK ? 'draw' : 'tear') : ''; }
const blocked = (e: Event) => !!(e.target as Element).closest?.('.over, .nojs');

addEventListener('pointerdown', (e) => {
  eatClick = false; if (e.button || blocked(e)) return; const x = e.clientX, y = e.clientY; hand.x = x; hand.y = y; trail = [{ x, y, t: e.timeStamp }];
  const start = (kind: NonNullable<typeof press>['kind'], i = -1, b?: Body) => { press = { kind, i, b, x, y, t: e.timeStamp, moved: false, lx: cur >= 0 ? local(cur, x, y).x : 0 }; if (kind !== 'empty') { e.preventDefault(); eatClick = true; } };
  if (mode === 'one') { const l = looseUnder(x, y); if (l) { loose = [...loose.filter((q) => q !== l), l]; grab(l.b, x, y); l.b.lift = 46; start('loose', -1, l.b); return; } const p = part(x, y); if (p === 'choc') { start('choc', cur); return; } if (p === 'tear' && !busy) { gsap.killTweensOf(bars[cur].open); start('tear', cur); return; } if (p === 'draw') { start('draw', cur); last = null; const q = local(cur, x, y); stroke((q.x + .5) * 753, (.5 - q.y / RATIO) * 1338); return; } if (p === 'sleeve') { start('empty'); return; } }
  const i = under(x, y); if (i < 0 || i === cur) { if (!(e.target as Element).closest?.('button')) start('empty'); return; }
  if (mode === 'one') { start('bar', i); return; } top(i); grab(bodies[i], x, y); bodies[i].wait = 0; start('bar', i, bodies[i]);
}, { capture: true });
addEventListener('pointermove', (e) => {
  const x = e.clientX, y = e.clientY; hand.x = x; hand.y = y; mx = (x / W) * 2 - 1; my = (y / H) * 2 - 1; if (!press) { hover(x, y, e.pointerType === 'mouse' && !blocked(e), e.target as Element); return; }
  trail.push({ x, y, t: e.timeStamp }); while (trail.length > 2 && e.timeStamp - trail[0].t > 90) trail.shift(); if (Math.hypot(x - press.x, y - press.y) > 7) press.moved = true;
  if (press.kind === 'tear' && press.moved && cur >= 0 && !busy) {
    const o = bars[cur].open, q = local(cur, x, y), go = Math.max(0, q.x - press.lx), t = clamp(go / 1.28, 0, 1); if (t > o.tear) o.tear = t; const p = o.tear * LONG; $('.one').classList.toggle('ready', o.tear < .1);
    const tip = 2 * p - .5 - TAB; o.pullX = clamp(q.x - tip, -.7, .5) * Math.min(1, p * 2); o.pullY = clamp(q.y - STRIP_Y, -.7, .7) * Math.min(1, p * 1.6); const b = bodies[cur]; b.hy = .16 * o.tear; b.hx = -.05 * o.tear; if (o.tear > .93) { b.hx = b.hy = 0; press.kind = 'empty'; reveal(); }
  }
  if (press.kind === 'draw' && cur >= 0) for (const c of points(e)) { const q = local(cur, c.clientX, c.clientY); stroke((q.x + .5) * 753, (.5 - q.y / RATIO) * 1338); }
  if (press.kind === 'choc' && press.moved) { const b = snap(true); if (b) { grab(b, x, y); b.lift = 46; press = { ...press, kind: 'loose', b }; } else press.kind = 'empty'; }
  if (press.kind === 'bar' && press.b) { const n = near2(x, y); boxed.classList.toggle('near', press.moved && mode !== 'box'); boxed.classList.toggle('over-it', press.moved && n && mode !== 'box'); }
});
const points = (e: PointerEvent) => { const all = e.getCoalescedEvents?.() ?? []; return all.length ? all : [e]; };
const near2 = (x: number, y: number) => { const r = boxed.getBoundingClientRect(); return x > r.left - 60 && y < r.bottom + 60; };
function release(e: PointerEvent) {
  const p = press; press = null; boxed.classList.remove('near', 'over-it'); setTimeout(() => { eatClick = false; }, 60); if (!p) return; const quick = !p.moved && e.type === 'pointerup', a = trail[0], z = trail[trail.length - 1], dt = Math.max(.016, (z.t - a.t) / 1000), still = e.timeStamp - z.t > 70, vx = still ? 0 : (z.x - a.x) / dt, vy = still ? 0 : (z.y - a.y) / dt;
  if (p.kind === 'tear' && cur >= 0 && !opened) { const o = bars[cur].open; bodies[cur].hx = bodies[cur].hy = 0; if (quick) tearAll(); else if (o.tear > .55) tearAll(.6); else gsap.to(o, { pullX: 0, pullY: 0, duration: .9, ease: 'elastic.out(1,.45)' }); return; }
  if (p.kind === 'draw') { last = null; try { localStorage.setItem(KEEP, paper.toDataURL('image/webp', .8)); } catch { /* no room, no matter */ } return; }
  if (p.kind === 'choc') { if (quick) snap(); return; }
  if (p.kind === 'loose' && p.b) { p.b.vx = p.b.vx * .4 + vx * .6; p.b.vy = p.b.vy * .4 + vy * .6; letGo(p.b, 1e9); return; }
  if (p.kind === 'empty') { if (mode === 'one' && tall && p.moved && Math.abs(vx) > 260 && Math.abs(vx) > Math.abs(vy) * 1.4) pick(step1(vx < 0 ? 1 : -1), vx < 0 ? 1 : -1); return; }
  if (p.kind !== 'bar') return; if (!p.b) { if (quick) pick(p.i, p.i === step1(1) ? 1 : -1); return; }
  const b = p.b; if (quick) { letGo(b, 0); if (mode === 'box') { go('table'); } pick(p.i); return; }
  b.vx = b.vx * .35 + vx * .65; b.vy = b.vy * .35 + vy * .65;
  if (mode === 'box') { letGo(b, 0); b.grip = .5; const t = tray(); if (z.x < t.x - 10 || z.x > t.x + t.w + 10 || z.y < t.y - 10 || z.y > t.y + t.h + 10) { box.splice(box.indexOf(p.i), 1); tally(); bill(); aim(); } return; }
  const toBox = near2(z.x + vx * .09, z.y + vy * .09) || near2(z.x, z.y); if (toBox && put(p.i)) { letGo(b, 0); b.grip = 1; b.k = 40; const r = boxed.getBoundingClientRect(); b.tx = r.left + r.width / 2; b.ty = r.top + r.height / 2; b.tw = bw * .2; flying = { i: p.i, t: .3 }; return; }
  letGo(b, mode === 'table' ? .75 : .05); if (mode === 'table') reseat(p.i);
}
addEventListener('pointerup', release); addEventListener('pointercancel', release);
addEventListener('click', (e) => { if (eatClick) { e.stopPropagation(); e.preventDefault(); eatClick = false; } }, { capture: true });
/** A thrown bar takes the place nearest to where it is going to stop; the others close up behind it. */
function reseat(i: number) {
  const b = bodies[i], x = clamp(b.x + b.vx * .32, 0, W), y = clamp(b.y + b.vy * .32, 0, H); let best = 1e9, u = 0; for (const p of ring) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < best) { best = d; u = p.u; } }
  const from = order.indexOf(i), off = (k: number) => Math.abs(((us[k] - u) % 1 + 1.5) % 1 - .5), to = us.map((_, k) => k).sort((p, q) => off(p) - off(q))[0]; if (from === to) return; let d = to - from; if (d > N / 2) d -= N; if (d < -N / 2) d += N; const s = Math.sign(d); for (let k = 0; k < Math.abs(d); k++) { const p = (from + s * k + N * 2) % N, q = (p + s + N) % N; [order[p], order[q]] = [order[q], order[p]]; }
}
function hover(x: number, y: number, mouse: boolean, target: Element) {
  let i = -1, cursor = ''; const button = target?.closest?.('button');
  if (mouse && mode === 'one') { if (looseUnder(x, y)) cursor = 'grab'; else { const p = part(x, y); if (p === 'choc' && eaten < 4) cursor = 'grab'; else if (p === 'tear') cursor = 'grab'; else if (p === 'draw') cursor = 'crosshair'; else if (!p) { i = under(x, y); if (i === cur) i = -1; if (i >= 0) cursor = 'pointer'; } } }
  else if (mouse) { i = under(x, y); if (i >= 0) cursor = 'grab'; }
  if (cursor || !button) page.style.cursor = cursor; if (button) page.style.cursor = i >= 0 ? 'grab' : '';
  if (over >= 0 && over !== i) { const b = bodies[over]; b.hx = b.hy = 0; if (!b.held) b.lift = 0; if (mode === 'one') aim(); }
  if (i >= 0 && i !== over) { if (mode === 'table') { swap(i); say(i); } if (mode === 'one') bodies[i].ty -= bw * .3; void load(url(`choc-${FLAVOURS[i].choc}`)).then((t) => bars[i].fill(t)).catch(() => {}); }
  if (i < 0 && over >= 0 && mode === 'table') say(-1); over = i; if (i >= 0) { const b = bodies[i], p = local(i, x, y); b.lift = 16; b.hy = clamp(p.x * .62, -.3, .3); b.hx = clamp(-p.y * .3, -.26, .26); }
}
addEventListener('wheel', (e) => {
  e.preventDefault(); const d = (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : -e.deltaX) * (e.deltaMode ? 16 : 1);
  if (mode === 'table') { spin = clamp(spin + d * .00042, -.42, .42); return; } if (mode === 'one' && d > 14 && !opened) tearAll();
}, { passive: false });
let stirX = 0; addEventListener('pointermove', (e) => { if (press?.kind === 'empty' && mode === 'table' && e.pointerType !== 'mouse') { const cx = press.x - W / 2, cy = press.y - H / 2, dx = e.clientX - trail[Math.max(0, trail.length - 2)].x, dy = e.clientY - trail[Math.max(0, trail.length - 2)].y; stirX = (cx * dy - cy * dx) / (Math.hypot(cx, cy) * 300 || 1); spin = clamp(spin + stirX * .55, -.42, .42); } });

$('.tidy').addEventListener('click', () => go('tidy')); $('.mess').addEventListener('click', () => { go('table'); if (!calm) bodies.forEach((b, i) => { b.vx += (Math.random() - .5) * 1800; b.vy += (Math.random() - .5) * 1400; b.va += (i % 2 ? 1 : -1) * (2 + Math.random() * 5); b.vz += 300 + Math.random() * 300; }); });
$$('[data-sort]').forEach((b) => { const f = () => resort(b.dataset.sort as typeof sort); b.addEventListener('click', f); b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }); }); $('.back').addEventListener('click', () => go('table')); $('.logo').addEventListener('click', () => go('table')); $('.tug').addEventListener('click', () => tearAll());
$('.logo').innerHTML = `<svg viewBox="0 0 ${MARK_W} 1000" aria-hidden="true">${LETTERS.map((d, i) => `<path style="--i:${i}" d="${d}"/>`).join('')}</svg>`;
$('.list').innerHTML = FLAVOURS.map((f, i) => `<button type="button" data-i="${i}">${f.name.join(' ')}${i === BLANK ? '' : `, ${f.medium.toLowerCase()} by ${f.by}`}</button>`).join('');
$('.list').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-i]'); if (b) pick(+b.dataset.i!); }); $('.list').addEventListener('focusin', (e) => { const i = +(e.target as HTMLElement).dataset.i!; if (mode === 'table') { bodies[i].lift = 40; swap(i); say(i); } }); $('.list').addEventListener('focusout', (e) => { bodies[+(e.target as HTMLElement).dataset.i!].lift = 0; });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && mode !== 'table') go('table'); if (mode === 'one') { if (e.key === 'ArrowRight') pick(step1(1), 1); if (e.key === 'ArrowLeft') pick(step1(-1), -1); if (e.key === 'ArrowDown') { if (opened) snap(); else tearAll(); } } else if (mode === 'table' && /^Arrow(Left|Right)$/.test(e.key)) spin = clamp(spin + (e.key === 'ArrowRight' ? .16 : -.16), -.42, .42); });
addEventListener('resize', measure);

/** Two bars that met head on and block each other's way simply trade places. */
function trade() {
  const d = (i: number, k: number) => { const p = at(us[k]); return (bodies[i].x - p.x) ** 2 + (bodies[i].y - p.y) ** 2; };
  for (let k = 0; k < N; k++) { const q = (k + 1) % N, a = order[k], b = order[q]; if (bodies[a].held || bodies[b].held || bodies[a].grip < .2 || bodies[b].grip < .2) continue; if (d(a, q) + d(b, k) < .72 * (d(a, k) + d(b, q))) { order[k] = b; order[q] = a; } }
}
let traded = 0;

/* ---------- every frame ---------- */
let then = 0, debt = 0; const STEP = 1 / 240;
function frame(now: number) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - then) / 1000 || 0); then = now;
  if (mode === 'table') { spin *= Math.exp(-1.5 * dt); const by = (spin + (calm || over >= 0 || press ? 0 : .0045)) * dt; us = us.map((u) => u + by); relax(4); if (settled && now - traded > 160) { traded = now; trade(); } const f = flying ? { ...bodies[flying.i] } : null; slots(); if (f && flying) { const b = bodies[flying.i]; b.tx = f.tx; b.ty = f.ty; b.tw = f.tw; } idle += dt; if (idle > 2.6 && over < 0 && !press) { const next = order[(order.indexOf(shown) + 1) % N]; if (picture(next).naturalWidth) swap(next); } }
  if (flying) { const b = bodies[flying.i]; flying.t -= dt; b.tw = bw * .16; if (flying.t < 0 || Math.hypot(b.x - b.tx, b.y - b.ty) < 40) { const i = flying.i; flying = null; b.k = 15; b.tw = bw; boxed.animate([{ scale: 1.3 }, { scale: .94 }, { scale: 1 }], { duration: 480, easing: 'cubic-bezier(.3,1.4,.5,1)' }); if (mode === 'box') bill(); void i; } }
  debt = Math.min(debt + dt, .05); const pieces = loose.map((l) => l.b), bump = mode === 'table' && settled; while (debt > STEP) { debt -= STEP; step(bodies, STEP, W, H, bump); if (pieces.length) step(pieces, STEP, W, H, true); }
  for (const b of bodies) if (!b.held && b.grip >= 1 && b.wait <= 0) b.a += (near(b.a, b.ta) - b.a) * (1 - Math.exp(-14 * dt)); // turns into place, and a knock hardly tilts it
  crumbs.step(dt, W, H, mode !== 'one');
  let n = 1; for (const i of pile) { const b = bodies[i], off = Math.hypot(b.w, b.h) * .62, vis = b.x > -off && b.x < W + off && b.y > -off && b.y < H + off || i === cur; bars[i].g.visible = vis; if (vis) bars[i].place(b, W, H, n); n += 1; }
  for (const l of loose) { if (l.row !== undefined && cur >= 0) bars[cur].placeRow(l.row, W, H, n++); else l.pic?.place(l.b, W, H, n++); } for (let k = fading.length - 1; k >= 0; k--) { fading[k].pic.place(fading[k].b, W, H, n++); if (fading[k].pic.alpha <= 0) fading.splice(k, 1); }
  if (mode === 'one' && cur >= 0) { const b = bodies[cur], c = Math.cos(b.a), s = Math.sin(b.a), px = tall ? -.5 : -.5 - TAB - .04, py = tall ? RATIO / 2 + .03 : STRIP_Y, x = b.x + (px * c + py * s) * b.w, y = b.y + (px * s - py * c) * b.w, t = $('.tug'); t.style.transform = tall ? `translate(${x}px,${y}px) translate(-10px,-100%) rotate(${b.a}rad)` : `translate(${x}px,${y}px) translate(-100%,-50%) rotate(${b.a}rad)`; }
  table.draw(now / 1000, mx, my);
}
let settled = false;

/* ---------- laying the table ---------- */
/** The words are there first; each bar slides in as soon as its wrapper has loaded. Those that are ready together come in turn. */
let ready: number[] = [], turn = 0;
function come(i: number) {
  const b = bodies[i]; if (calm) { b.wait = 0; b.x = b.tx; b.y = b.ty; b.a = b.ta; return; } ready.push(i); if (ready.length > 1) return;
  setTimeout(() => { const now = performance.now(); turn = Math.max(turn, now); ready.sort((p, q) => order.indexOf(p) - order.indexOf(q)).forEach((k) => { if (bodies[k].wait > 1e3) bodies[k].wait = (turn - now) / 1000; turn += 45; }); ready = []; }, 90);
}
async function begin() {
  await document.fonts.load('600 40px "Radio Canada Big"').catch(() => {}); bars.forEach((b) => b.relabel()); measure(); swap(0); blankPaper(); bars[BLANK].art(sheetTex);
  try { const k = localStorage.getItem(KEEP); if (k) { const im = new Image(); im.src = k; await im.decode(); pen.drawImage(im, 0, 0); drawn = true; sheetTex.needsUpdate = true; } } catch { /* nothing kept */ }
  bodies.forEach((b, i) => { const dx = b.tx - W / 2, dy = b.ty - H / 2, l = Math.hypot(dx, dy) || 1, far = Math.hypot(W, H) * .62 + bw; b.x = W / 2 + (dx / l) * far; b.y = H / 2 + (dy / l) * far; b.a = b.ta + (i % 2 ? 1 : -1) * 1.5; b.w = bw; b.k = 11; b.grip = 1; b.wait = 1e9; });
  requestAnimationFrame((t) => { then = t; page.classList.remove('boot'); frame(t); });
  const deep = FLAVOURS.findIndex((f) => `#${f.slug}` === location.hash), first = new Promise((r) => setTimeout(r, 500)); await Promise.race([picture(0).decode().catch(() => {}), first]); const sheet = load(url('wrap'));
  const all = Promise.all(bars.map(async (bar, i) => {
    try { const small = i === BLANK ? null : load(url(`art-${FLAVOURS[i].slug}-s`)); bar.skin(await sheet, grey); if (small) { const t = await small; if (!big.has(i)) bar.art(t); } } catch { /* a bar without its picture still comes, in plain paper */ }
    come(i); if (i === deep) setTimeout(() => pick(i), 600);
  }));
  load(url('foil')).then(async (f) => { const w = await sheet; bars.forEach((b) => b.skin(w, f)); }).catch(() => {});
  await all; setTimeout(() => { settled = true; }, 2200); FLAVOURS.forEach((_, i) => picture(i)); const h = location.hash.slice(1); if ((h === 'tidy' || h === 'box') && mode === 'table') go(h, false);
}
void begin();
if (import.meta.env.DEV) Object.assign(window, { at_: { bars, bodies, pick, go, tearAll, snap, put, resort, get spin() { return spin; }, set spin(v) { spin = v; }, get order() { return order; }, get loose() { return loose; }, shut } });
