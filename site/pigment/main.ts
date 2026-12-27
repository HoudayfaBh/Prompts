import '@fontsource-variable/libre-caslon-condensed/wght.css';
import '@fontsource-variable/libre-caslon-condensed/wght-italic.css';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import './style.css';
import Lenis from 'lenis';
import { GL } from './gl';
import { Scene, State, heroFrame, project, SHEETS, END, PARALLAX, sheetTop, ramp, HEAPS, heapLayout } from './scene';
import { PIGMENTS, WAYS } from './data';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };

const query = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const root = document.documentElement;
root.classList.toggle('touch', touch);
for (let i = 1; i <= 6; i++) root.style.setProperty(`--s${i}`, `url(${base}pigment/img/stroke${i}.webp)`);
root.style.setProperty('--paper', `url(${base}pigment/img/paper-s.webp)`);
for (const el of $$('[data-touch]')) if (touch) el.textContent = el.dataset.touch!;

// Dev only (gone from the build): the shared dev server reloads every open page whenever another
// hero's script changes. Decline those; still reload for this page's own files.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]pigment|public[\\/]pigment)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/pigment/');
  if (!mine) { console.info('[pigment] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

// ---------------------------------------------------------------- canvas and pictures
const canvas = $<HTMLCanvasElement>('#gl');
const gl = new GL(canvas);
const scene = new Scene(gl, lite);
const NAMES = ['hero', 'valley', 'cave', 'furnace', 'macro', 'grains', 'paper', 'lapis', 'powder', 'cactus', 'vial', 'jars', 'murex', 'crucible-raw', 'crucible-blue'];
let loaded = 0, shown = 0, ready = false, readyAt = 0;
const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.decoding = 'async'; i.onload = () => i.decode().then(() => res(i), () => res(i)); i.onerror = rej; i.src = src; });
let heroSmall: HTMLImageElement | null = null;
Promise.all([
  ...NAMES.map((n) => loadImg(`${base}pigment/img/${n}${lite && n !== 'murex' ? '-s' : ''}.webp`).then((im) => { scene.tx[n] = gl.texture(im); if (n === 'hero') { heroSmall = im; scene.buildGrains(im); buildHeaps(); } loaded++; })),
  document.fonts.load('500 100px "Libre Caslon Condensed Variable"').then(() => { scene.makeWord('ultra', 'ULTRAMARINE'); scene.makeWord('carmine', 'CARMINE'); loaded++; }),
  loadImg(`${base}pigment/img/hand.png`).then((h) => { scene.hand = h; return loadImg(`${base}pigment/img/muller.webp`); }).then((m) => { $<HTMLImageElement>('.muller').src = m.src; loaded++; }),
]);
const TOTAL = NAMES.length + 2;

// ---------------------------------------------------------------- scroll
const spacer = $('.spacer');
// H is the canvas's own height: on a phone it stays the same whether the address bar shows or not
let W = innerWidth, H = canvas.clientHeight;
const lenis = touch || still ? null : new Lenis({ lerp: 0.075, wheelMultiplier: 0.7, anchors: false });
const go = (S: number) => { const y = S * H; lenis ? lenis.scrollTo(y, { duration: 2.4 }) : scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' }); };
for (const a of $$<HTMLAnchorElement>('[data-go]')) a.addEventListener('click', (e) => { e.preventDefault(); go(+a.dataset.go!); });
function resize() {
  W = innerWidth; H = canvas.clientHeight;
  gl.resize(W, H, Math.min(devicePixelRatio || 1, lite ? 1.5 : 2));
  spacer.style.height = `${(END + 1) * H}px`;
  buildWheel(); placeHeaps();
}

// ---------------------------------------------------------------- pointer
const ptr = { x: -1, y: -1, sx: 0, sy: 0, has: false, moved: 0 };
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  if (ptr.has) ptr.moved += Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y); else { ptr.sx = e.clientX; ptr.sy = e.clientY; }
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.has = true;
}, { passive: true });
document.addEventListener('pointerleave', () => { ptr.has = false; });

// ---------------------------------------------------------------- the table: tracing pigments by hover
const SWAP: [string, string][] = [['This white', 'lead.'], ['This blue', 'a stone.'], ['This red', 'quicksilver.'], ['This yellow', 'earth.'], ['This green', 'copper.'], ['This black', 'bone.']];
const TEXTC = ['#f3ece0', '#8d9dff', '#ff7a5c', '#e8b259', '#5fd0b2', '#a39a90'];
const NAMES6 = ['Lead white', 'Ultramarine', 'Vermilion', 'Ochre', 'Verdigris', 'Bone black'];
const h1 = $('.hero-h'), sub = $('[data-sub]'), obj = $('[data-obj]'), tag = $('.tag');
let hoverPig = -1, shownPig = -1, mapA = 0, scanA = 1, swapT = 0;
function setWords(i: number) {
  if (i === shownPig) return; shownPig = i; h1.classList.add('swap'); clearTimeout(swapT);
  swapT = window.setTimeout(() => { sub.textContent = i < 0 ? 'Every colour' : SWAP[i][0]; obj.textContent = i < 0 ? 'something else.' : SWAP[i][1]; h1.style.setProperty('--pig', i < 0 ? '' : TEXTC[i]); h1.classList.remove('swap'); }, 240);
  if (i >= 0) scanA = 0;
  for (const b of $$('[data-pig]')) b.classList.toggle('on', +b.dataset.pig! === i);
}
for (const b of $$<HTMLButtonElement>('[data-pig]')) {
  const i = +b.dataset.pig!;
  b.addEventListener('pointerenter', () => { hoverPig = i; }); b.addEventListener('pointerleave', () => { hoverPig = -1; });
  b.addEventListener('focus', () => { hoverPig = i; }); b.addEventListener('blur', () => { hoverPig = -1; });
}
let pix: Uint8ClampedArray | null = null; const PW = 124, PH = 166;
function pigAt(u: number, v: number) {
  if (!pix && heroSmall) { const c = document.createElement('canvas'); c.width = PW; c.height = PH; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(heroSmall, 0, 0, PW, PH); pix = x.getImageData(0, 0, PW, PH).data; }
  if (!pix) return -1;
  const i = (Math.min(PH - 1, Math.floor(v * PH)) * PW + Math.min(PW - 1, Math.floor(u * PW))) * 4;
  const [r, g, b] = [pix[i] / 255, pix[i + 1] / 255, pix[i + 2] / 255], mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, s = mx ? d / mx : 0;
  let h = 0; if (d) h = (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6;
  if (mx < 0.11) return 5; if (mx > 0.66 && s < 0.22) return 0;
  if (h > 0.58 && h < 0.72 && s > 0.32) return 1; if ((h < 0.04 || h > 0.96) && s > 0.5 && mx > 0.2) return 2;
  if (h > 0.065 && h < 0.15 && s > 0.45 && mx > 0.35) return 3; if (h > 0.33 && h < 0.52 && s > 0.2) return 4; return -1;
}
let paintHover = -1, paintSince = 0;
function heroHit(x: number, y: number) {
  const f = heroFrame(W, H), u = (x - (f.cx - f.pw / 2)) / f.pw, v = (y - (f.cy - f.ph / 2)) / f.ph;
  return u > 0 && u < 1 && v > 0 && v < 1 ? [u, v] : null;
}

// ---------------------------------------------------------------- I. grinding by hand (hover) or by scroll
let rubbed = 0, rubbing = 0;
const muller = $('.muller');
function overStone() { const o = scene.objs.stone; return !!o?.on && Math.hypot(ptr.x - o.x, ptr.y - o.y) < o.w * 0.42; }

// ---------------------------------------------------------------- sheets: page text travels with its plate
const acts = $$('.act').map((el) => ({ el, i: +el.dataset.i!, on: false, y: 1e9, clip: 1e9, op: 1e9 }));
function place(S: number) {
  for (const A of acts) {
    const a = SHEETS[A.i], b = SHEETS[A.i + 1] ?? 1e9;
    let y = 0, clip = 0, op = 1;
    const on = S >= a && S < b + 0.5;
    if (on && S < a + 1) y = (1 - (S - a)) * H;
    else if (on && S >= b) {
      // going under the next sheet: drift up, dim, and stay behind its edge
      const q = S - b; y = -q * H * PARALLAX; clip = Math.max(0, H - (sheetTop(q, H) - H * 0.09 - y)); op = 1 - ease(q / 0.4);
    }
    if (on !== A.on) { A.on = on; A.el.classList.toggle('on', on); }
    if (!on) continue;
    if (Math.abs(y - A.y) > 0.05) { A.y = y; A.el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`; }
    if (Math.abs(clip - A.clip) > 0.05) { A.clip = clip; A.el.style.clipPath = clip > 0 ? `inset(0 0 ${clip.toFixed(1)}px 0)` : ''; }
    if (Math.abs(op - A.op) > 0.002) { A.op = op; A.el.style.opacity = op < 1 ? op.toFixed(3) : ''; }
  }
}

// ---------------------------------------------------------------- text that rises line by line, by scroll
interface Fx { el: HTMLElement; a: number; b: number; lines: HTMLElement[]; intro: boolean; vis: boolean }
const fxs: Fx[] = $$('.fx').map((el) => ({ el, a: +el.dataset.in!, b: +el.dataset.out!, lines: el.classList.contains('rise') ? $$('.ln', el) : [], intro: +el.dataset.in! < 0, vis: true }));
const propCache = new WeakMap<HTMLElement, Record<string, string>>();
function prop(el: HTMLElement, k: string, v: string) {
  let m = propCache.get(el); if (!m) propCache.set(el, (m = {})); if (m[k] === v) return; m[k] = v;
  if (k === 'transform') el.style.transform = v; else if (k === 'opacity') el.style.opacity = v; else el.style.setProperty(k, v);
}
let intro = 0;
function text(S: number) {
  for (const f of fxs) {
    const i = f.intro ? intro : clamp((S - f.a) / 0.45), o = clamp((S - f.b) / 0.4);
    if (f.lines.length) f.lines.forEach((l, k) => { prop(l, '--i', ease(i * 1.4 - k * 0.2).toFixed(3)); prop(l, '--o', ease(o * 1.4 - k * 0.2).toFixed(3)); });
    else { prop(f.el, '--i', ease(i).toFixed(3)); prop(f.el, '--o', ease(o).toFixed(3)); }
    const vis = i > 0 && o < 1; if (vis !== f.vis) { f.vis = vis; f.el.style.visibility = vis ? '' : 'hidden'; }
  }
  prop(heroText, 'transform', `translate3d(0, ${(-clamp(S, 0, 1.6) * H * 1.1).toFixed(1)}px, 0)`);
  prop(heroText, 'opacity', (1 - ramp(S, 0.3, 0.8)).toFixed(3));
}
const heroText = $('.hero-text');
const index = $$('.index a'), indexAt = index.map((a) => +a.dataset.go!);
function nav(S: number) { let k = 0; indexAt.forEach((v, j) => { if (S >= v - 0.8) k = j; }); index.forEach((a, j) => a.classList.toggle('on', j === k)); }

// ---------------------------------------------------------------- notes pinned to things on the canvas
const pins = $$('.pin').map((el) => {
  const [u, v] = el.dataset.at!.split(',').map(Number), [dx, dy] = el.dataset.off!.split(',').map(Number);
  el.style.setProperty('--dx', `${dx}px`); el.style.setProperty('--dy', `${dy}px`); el.style.setProperty('--len', `${Math.hypot(dx, dy)}px`); el.style.setProperty('--ang', `${Math.atan2(dy, dx)}rad`);
  el.classList.toggle('left', dx < 0);
  return { el, obj: el.dataset.obj!, u, v, a: +el.dataset.in!, b: +el.dataset.out!, grind: el.hasAttribute('data-grind'), vis: false };
});
function pinsAt(S: number) {
  for (const p of pins) {
    const o = scene.objs[p.obj];
    let i = ease((S - p.a) / 0.35) * (1 - ease((S - p.b) / 0.3));
    if (p.grind) i *= 1 - ease((state.grind - 0.05) / 0.15);
    const vis = i > 0.001 && !!o?.on && !(W < 760 && p.obj !== 'vial');
    if (vis !== p.vis) { p.vis = vis; p.el.style.visibility = vis ? '' : 'hidden'; }
    if (!vis) continue;
    let u = p.u, v = p.v;
    if (p.obj === 'paint') { const f = heroFrame(W, H); u = (f.bd + u * f.pw) / f.fw; v = (f.bd + v * f.ph) / f.fh; }
    const [x, y] = project(o, u, v, H);
    prop(p.el, 'transform', `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`); prop(p.el, '--i', i.toFixed(3));
  }
}

// ---------------------------------------------------------------- colour of the moment
const ACC: [number, string][] = [[0, '#8e9dff'], [6.9, '#e3a85a'], [10.1, '#c2182f'], [11.6, '#ff9aac'], [12.4, '#e07fb4'], [14.9, '#57c0ea'], [19.9, '#24398f'], [21.9, '#d9b46a']];
let accNow = '';
function theme(S: number) {
  let c = ACC[0][1]; for (const [s, v] of ACC) if (S >= s) c = v;
  if (c !== accNow) { accNow = c; root.style.setProperty('--acc', c); }
  root.classList.toggle('light', (S > 10.1 && S < 11.6) || (S > 19.9 && S < 21.9));
}

// ---------------------------------------------------------------- V. the wheel, turned by the scroll
const wheel = $('.wheel'), daubs: HTMLElement[] = [];
let wheelHover = -1, wheelShown = -2, wheelT = 0, wheelLock = -1, wheelPos = 0;
PIGMENTS.forEach((p, i) => {
  const d = document.createElement('div'); d.className = 'daub'; d.style.setProperty('--c', p.hex); d.style.setProperty('--n', String(i));
  d.innerHTML = `<i class="stroke s${(i % 6) + 1}"></i><span>${String(i + 1).padStart(2, '0')}</span>`;
  d.addEventListener('pointerenter', () => { wheelHover = i; }); d.addEventListener('pointerleave', () => { if (wheelHover === i) wheelHover = -1; });
  d.addEventListener('click', () => { wheelLock = i; d.blur(); });
  wheel.append(d); daubs.push(d);
});
const rd = { no: $('[data-wno]'), name: $('[data-wname]'), way: $('[data-wway]'), from: $('[data-wfrom]'), place: $('[data-wplace]'), when: $('[data-wwhen]'), box: $('.w-swap') };
function buildWheel() {
  const small = W < 760, R = small ? W * 0.62 : Math.min(H * 0.62, W * 0.34);
  wheel.style.setProperty('--R', `${R}px`);
  wheel.style.left = `${small ? W * 0.5 : W - R * 0.42}px`; wheel.style.top = `${small ? H * 1.02 : H * 0.56}px`;
}
function showPig(i: number) {
  if (i === wheelShown) return; const first = wheelShown === -2; wheelShown = i; clearTimeout(wheelT);
  const fill = () => {
    const p = PIGMENTS[i];
    rd.box.classList.toggle('empty', i < 0);
    rd.no.textContent = i < 0 ? '' : String(i + 1).padStart(2, '0'); rd.name.textContent = i < 0 ? 'Pick one.' : p.name;
    rd.way.textContent = i < 0 ? 'Hover any colour on the wheel.' : WAYS[p.way];
    if (p && i >= 0) { rd.from.textContent = p.from; rd.place.textContent = p.place; rd.when.textContent = p.when; }
    rd.box.style.setProperty('--c', i < 0 ? '' : p.hex); rd.box.classList.remove('swap');
  };
  if (first) fill(); else { rd.box.classList.add('swap'); wheelT = window.setTimeout(fill, 200); }
}
/** The wheel rests; a click turns it (on a spring) to bring that colour to the reading line; the scroll only drifts it a little. */
function wheelAt(S: number, dt: number) {
  if (S < SHEETS[5]) wheelLock = -1;
  const target = Math.max(0, wheelLock);
  wheelPos += (target - wheelPos) * (1 - Math.exp(-dt * 3.2));
  const pos = wheelPos + (S - 20.45) * 0.9, readA = W < 760 ? -90 : 180;
  prop(wheel, '--rot', `${(-pos * 15).toFixed(2)}deg`); prop(wheel, '--read', `${readA}deg`);
  const shown = wheelHover >= 0 ? wheelHover : wheelLock;
  daubs.forEach((d, i) => { const near = Math.max(0, 1 - Math.abs(i - pos) / 1.6) * 0.35; prop(d, '--k', (i === shown ? 1 : near).toFixed(3)); d.classList.toggle('kept', i === wheelLock); });
  showPig(shown);
}

// ---------------------------------------------------------------- VI. back to the table: labels under the heaps
const heapsEl = $('.heaps');
let heapItems: HTMLElement[] = [];
function buildHeaps() {
  heapsEl.innerHTML = HEAPS.map((h) => `<li><b>${h.name}</b><span>${h.from}</span></li>`).join('');
  heapItems = $$('li', heapsEl); placeHeaps();
}
function placeHeaps() {
  if (!scene.grains || !heapItems.length) return;
  heapLayout(W, H, scene.grains.counts).forEach(([x, y, w], i) => {
    const li = heapItems[i]; li.style.left = `${x}px`; li.style.top = `${y + 14}px`; li.style.width = `${Math.max(w, W < 760 ? 40 : 70)}px`;
    li.style.display = W < 760 && w < 44 ? 'none' : '';   // on a phone the smallest heaps go unlabelled rather than collide
  });
}


// ---------------------------------------------------------------- the frame loop
let last = performance.now(), sS = 0;
const state: State = { S: 0, t: 0, W, H, px: 0, py: 0, has: false, sel: -1, map: 0, scan: 1, grind: 0 };
const counters = { shells: $('[data-shells]'), temp: $('[data-temp]'), load: $('[data-load]'), mag: $('[data-mag]'), magcap: $('[data-magcap]') };
const MAGCAP = ['The painting', 'The paint surface', 'Grains of ultramarine'];
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; state.t += dt;
  lenis?.raf(now);
  const S = (lenis ? lenis.animatedScroll : scrollY) / H; sS += (S - sS) * (lenis ? 1 : Math.min(1, dt * 14));
  shown += (loaded / TOTAL - shown) * Math.min(1, dt * 6);
  counters.load.textContent = String(Math.round(shown * 100));
  if (!ready) { if (loaded >= TOTAL && shown > 0.985) { ready = true; readyAt = state.t; document.body.classList.add('ready'); resize(); } else return; }
  intro = clamp((state.t - readyAt - 0.5) / 1.4);
  const k = Math.min(1, dt * 7); ptr.sx += (ptr.x - ptr.sx) * k; ptr.sy += (ptr.y - ptr.sy) * k;

  // the table: hover a row, or rest on the painting, to see one pigment
  let want = hoverPig;
  if (sS < 0.5 && ptr.has) {
    const h = heroHit(ptr.x, ptr.y), i = h ? pigAt(h[0], h[1]) : -1;
    if (i !== paintHover) { paintHover = i; paintSince = state.t; }
    const held = !!h && i >= 0 && state.t - paintSince > 0.22;
    if (want < 0 && held) want = i;
    tag.classList.toggle('on', held);
    if (held) { tag.textContent = NAMES6[i]; tag.style.transform = `translate(${ptr.x + 18}px, ${ptr.y + 16}px)`; }
  } else tag.classList.remove('on');
  if (sS > 0.5) want = -1;
  setWords(want);
  mapA += ((want >= 0 ? 1 : 0) - mapA) * Math.min(1, dt * 5); scanA = Math.min(1, scanA + dt * 1.3);
  if (want >= 0) state.sel = want;

  // the fall into the blue: a magnification that runs with the scroll
  const Z = 0.5 - 0.5 * Math.cos(Math.PI * clamp((sS - 0.45) / 2.2));
  counters.mag.textContent = String(Math.max(1, Math.round(Math.pow(10, Z * 2.6))));
  counters.magcap.textContent = MAGCAP[Z < 0.45 ? 0 : Z < 0.8 ? 1 : 2];

  // grinding: rubbing the stone with the cursor, or the scroll, whichever is further
  if (sS < 3.2) rubbed = 0;
  const rub = ptr.has && !touch && sS > 3.6 && sS < 5.9 && overStone();
  if (rub) rubbed = Math.min(1, rubbed + ptr.moved / (Math.min(W, H) * 6));
  rubbing = rub && ptr.moved > 0.5 ? 0.25 : Math.max(0, rubbing - dt);
  ptr.moved = 0;
  state.grind = Math.max(rubbed, ramp(sS, 4.7, 5.9));
  muller.classList.toggle('on', rub && state.grind < 0.98);
  if (rub) muller.style.transform = `translate(${ptr.x}px, ${ptr.y}px) rotate(${(ptr.x - ptr.sx) * 0.4}deg)`;
  document.body.classList.toggle('grab', rub && state.grind < 0.98);

  // counters
  const hp = clamp((sS - 12.35) / 1.65); counters.shells.textContent = Math.round(Math.min(1, hp / 0.97) * 12000).toLocaleString('en-GB');
  const heat = ramp(sS, 15.3, 16.6), cool = ramp(sS, 16.7, 17.2); counters.temp.textContent = String(Math.round(20 + 830 * heat - 640 * cool));

  place(sS); text(sS); nav(sS); theme(sS); wheelAt(sS, dt);
  Object.assign(state, { S: sS, W, H, px: ptr.sx, py: ptr.sy, has: ptr.has, map: mapA, scan: scanA });
  scene.draw(state);
  pinsAt(sS);
}
addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);

if (query.has('debug')) Object.assign(window, { pigment: { go: (v: number) => { lenis ? lenis.scrollTo(v * H, { immediate: true, force: true }) : scrollTo(0, v * H); }, get S() { return sS; }, state, hover: (i: number) => { hoverPig = i; }, wheel: (i: number) => { wheelHover = i; } } });
