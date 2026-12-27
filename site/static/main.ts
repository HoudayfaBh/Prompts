import Lenis from 'lenis';
import { Ribbons, type Horn } from './ribbons';

// STATIC: a short story about noise and attention, printed as linocut in two inks.
// 01 hands reach in from every edge for the cursor; 02 a pole of loudspeakers pours
// ribbons of headlines; 03 a face pulled apart into channels comes back where you look;
// 04 a dial turns the noise down until the screen switches off into one quiet print.

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}static/`;
const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lin = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
const sm = (a: number, b: number, x: number) => { const k = lin(a, b, x); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const eo = (k: number, p = 3) => 1 - Math.pow(1 - k, p);
const eio = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]static|public[\\/]static)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/static/');
  if (!mine) { console.info('[static] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

for (const img of document.querySelectorAll<HTMLImageElement>('img[data-src]')) img.src = base + img.dataset.src;

let W = innerWidth, H = innerHeight;
const pointer = { x: W / 2, y: H / 2, vx: 0, vy: 0, last: -1e9, inside: false, travel: 0 };

// ===================================================================================
// 01 — the noise: hands
// ===================================================================================
type Meta = { w: number; h: number; pivot: number; sleeve: number };
const META: Record<string, Meta> = {
  h1: { w: 2292, h: 530, pivot: 0.4597, sleeve: 0.5245 }, h2: { w: 1970, h: 613, pivot: 0.7978, sleeve: 0.5245 },
  h3: { w: 2401, h: 526, pivot: 0.6019, sleeve: 0.5244 }, h4: { w: 2799, h: 419, pivot: 0.5481, sleeve: 0.5244 },
  h5: { w: 2263, h: 528, pivot: 0.6407, sleeve: 0.5245 }, h6: { w: 2282, h: 549, pivot: 0.4662, sleeve: 0.5244 },
  h7: { w: 2686, h: 413, pivot: 0.5382, sleeve: 0.5243 }, h8: { w: 2788, h: 386, pivot: 0.4872, sleeve: 0.5243 },
};
type Side = 'l' | 'r' | 't' | 'b';
type Spec = { id: string; side: Side; at: number; aim: [number, number]; flip: boolean; size: number; first: boolean };
// Where each arm comes from, what it aims at when nobody is there, and whether it's there from the start.
const DESK: Spec[] = [
  { id: 'h1', side: 'l', at: 0.3, aim: [0.42, 0.4], flip: false, size: 1, first: true },
  { id: 'h2', side: 'r', at: 0.24, aim: [0.6, 0.36], flip: true, size: 0.95, first: true },
  { id: 'h3', side: 't', at: 0.33, aim: [0.4, 0.5], flip: true, size: 0.92, first: true },
  { id: 'h5', side: 'r', at: 0.7, aim: [0.58, 0.55], flip: true, size: 0.98, first: true },
  { id: 'h6', side: 't', at: 0.76, aim: [0.66, 0.5], flip: false, size: 0.9, first: false },
  { id: 'h8', side: 'b', at: 0.63, aim: [0.55, 0.42], flip: false, size: 1, first: false },
  { id: 'h7', side: 'l', at: 0.56, aim: [0.45, 0.5], flip: false, size: 0.95, first: false },
  { id: 'h4', side: 'b', at: 0.9, aim: [0.7, 0.45], flip: true, size: 0.92, first: false },
];
const PHONE: Spec[] = [
  { id: 'h1', side: 'l', at: 0.56, aim: [0.55, 0.56], flip: false, size: 1, first: true },
  { id: 'h2', side: 'r', at: 0.47, aim: [0.4, 0.52], flip: true, size: 0.95, first: true },
  { id: 'h3', side: 't', at: 0.76, aim: [0.62, 0.3], flip: true, size: 0.9, first: true },
  { id: 'h5', side: 'r', at: 0.66, aim: [0.45, 0.62], flip: true, size: 0.9, first: true },
];
const INWARD: Record<Side, number> = { l: 0, r: Math.PI, t: Math.PI / 2, b: -Math.PI / 2 };

type Hand = Spec & {
  el: HTMLImageElement; m: Meta; s: number; hw: number; joinX: number; joinY: number; px: number; py: number;
  th: number; vth: number; e: number; ve: number; on: number; want: number; ph: number; kt: number; ke: number;
};
const handsBox = $('.hands');
const hands: Hand[] = (phone ? PHONE : DESK).map((sp, i) => {
  const el = document.createElement('img');
  el.className = 'hand'; el.alt = ''; el.decoding = 'async';
  el.src = `${base}${sp.id}.webp`;
  handsBox.append(el);
  return { ...sp, el, m: META[sp.id], s: 1, hw: 1, joinX: 0, joinY: 0, px: 0, py: 0, th: INWARD[sp.side], vth: 0, e: -2000, ve: 0, on: 0, want: 0, ph: i * 1.7 + Math.random(), kt: 34 + Math.random() * 22, ke: 26 + Math.random() * 16 };
});

function layoutHands() {
  for (const h of hands) {
    const hw = (phone ? 0.62 * W : clamp(0.26 * W, 280, 560)) * h.size;
    h.hw = hw;
    h.s = hw / ((1 - h.m.sleeve) * h.m.w);
    h.el.style.width = `${(h.m.w * h.s).toFixed(1)}px`;
    h.el.style.height = `${(h.m.h * h.s).toFixed(1)}px`;
    h.joinX = h.m.sleeve * h.m.w * h.s;
    h.joinY = h.m.pivot * h.m.h * h.s;
    const out = 30;
    h.px = h.side === 'l' ? -out : h.side === 'r' ? W + out : h.at * W;
    h.py = h.side === 't' ? -out : h.side === 'b' ? H + out : h.at * H;
    if (h.e < -1000) h.e = -hw - 40;
  }
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function stepHands(t: number, dt: number, exit: number) {
  // On phones there is no cursor: the arms chase a point of attention that wanders the middle.
  if (phone && nowT - pointer.last > 2.4) {
    pointer.x = W * (0.5 + 0.22 * Math.sin(t * 0.37)); pointer.y = H * (0.52 + 0.12 * Math.sin(t * 0.53 + 1));
  }
  const active = phone || (nowT - pointer.last < 2.4 && pointer.inside);
  const order = active
    ? hands.filter((h) => h.on > 0.5).sort((a, b) => Math.hypot(a.px - pointer.x, a.py - pointer.y) - Math.hypot(b.px - pointer.x, b.py - pointer.y))
    : [];
  for (const h of hands) {
    // presence: arrive / leave with a spring of its own
    const want = h.want * (1 - clamp(exit * 1.6 - hands.indexOf(h) * 0.05));
    h.on += (want - h.on) * Math.min(1, dt * 5);
    let tx: number, ty: number, reach = 0, gap = 40;
    if (active) {
      tx = pointer.x; ty = pointer.y;
      const rank = order.indexOf(h);
      reach = rank < 0 ? 0 : rank === 0 ? 1 : rank === 1 ? 0.88 : rank === 2 ? 0.74 : 0.34;
      gap = 22 + Math.max(0, rank) * 26;
    } else {
      tx = h.aim[0] * W + Math.sin(t * 0.31 + h.ph) * W * 0.03;
      ty = h.aim[1] * H + Math.cos(t * 0.27 + h.ph) * H * 0.03;
    }
    // aim, kept within 72 degrees of the edge's inward direction
    const inward = INWARD[h.side];
    let want_th = Math.atan2(ty - h.py, tx - h.px);
    const off = clamp(wrap(want_th - inward), -1.26, 1.26);
    want_th = inward + off + Math.sin(t * 0.5 + h.ph) * 0.025;
    const dth = wrap(want_th - h.th);
    const ct = 2 * Math.sqrt(h.kt) * 0.72;
    h.vth += (h.kt * dth - ct * h.vth) * dt;
    h.th += h.vth * dt;
    // extension along the arm
    const hidden = -h.hw - 60;
    const rest = -h.hw * 0.3 + Math.sin(t * 0.7 + h.ph) * 10;
    const D = Math.hypot(tx - h.px, ty - h.py);
    const full = Math.min(h.joinX - 30, D - h.hw * 0.97 - gap);
    const live = Math.max(rest, mix(rest, full, reach));
    const target = mix(hidden, live, h.on);
    const ce = 2 * Math.sqrt(h.ke) * 0.8;
    h.ve += (h.ke * (target - h.e) - ce * h.ve) * dt;
    h.e += h.ve * dt;
    const fy = h.flip ? -1 : 1;
    h.el.style.transform = `translate3d(${h.px.toFixed(1)}px,${h.py.toFixed(1)}px,0) rotate(${h.th.toFixed(4)}rad) scale(1,${fy}) translate3d(${(h.e - h.joinX).toFixed(1)}px,${(-h.joinY).toFixed(1)}px,0)`;
  }
}

// ---------- the wordmark: seven bands of the same word, each slipping on its own ----------
const mark = $('.mark');
const BANDS = 7;
const bandEls: HTMLElement[] = [];
const ghost = document.createElement('span');
ghost.className = 'ghost'; ghost.textContent = 'STATIC';
mark.append(ghost);
for (let i = 0; i < BANDS; i++) {
  const b = document.createElement('span');
  b.className = 'band'; b.textContent = 'STATIC'; b.setAttribute('aria-hidden', 'true');
  const top = i === 0 ? -30 : (i / BANDS) * 100;
  const bot = i === BANDS - 1 ? -30 : ((BANDS - 1 - i) / BANDS) * 100;
  b.style.clipPath = `inset(${top}% -10% ${bot}% -10%)`;
  mark.append(b);
  bandEls.push(b);
}
const bx = new Float32Array(BANDS), bv = new Float32Array(BANDS);
let fs = 200;
function layoutMark() {
  mark.style.setProperty('--fs', '100px');
  const r = ghost.getBoundingClientRect().width / 100;
  fs = Math.min((phone ? 0.94 : 0.86) * W / r, (phone ? 0.3 : 0.5) * H / 0.8);
  mark.style.setProperty('--fs', `${fs.toFixed(1)}px`);
}
function kickBands(amount: number, count = BANDS) {
  for (let k = 0; k < count; k++) {
    const i = count === BANDS ? k : Math.floor(Math.random() * BANDS);
    bv[i] += (Math.random() * 2 - 1) * amount * fs;
  }
}
let varKey = '';
function setVariation(scan: number, bled: number) {
  const key = `${Math.round(scan / 3) * 3},${Math.round(bled / 3) * 3}`;
  if (key === varKey) return;
  varKey = key;
  const [s, b] = key.split(',');
  mark.style.fontVariationSettings = `'SCAN' ${s}, 'BLED' ${b}`;
}

// ---------- ticker tape ----------
{
  const run = $('.tape .run');
  const words = ['BREAKING', '3 NEW MESSAGES', 'DON’T MISS THIS', 'LIVE NOW', 'YOU MIGHT ALSO LIKE', 'LAST CHANCE', 'TRENDING', 'AUTOPLAY IN 3', 'JUST IN', 'SOMEONE IS TYPING'];
  const half = words.map((w) => `<span>${w}</span>`).join('');
  run.innerHTML = half + half;
}

// ===================================================================================
// 02 — overload: the stepped edge, the pole, the ribbons
// ===================================================================================
const edgeSvg = $<SVGSVGElement>('.s2 .edge');
const edgePath = $<SVGPathElement>('.s2 .edge path');
type Seg = { x: number; w: number; y: number };
let segs: Seg[] = [];
const slivers: Seg[] = [];
function layoutEdge() {
  segs = [];
  let x = 0;
  while (x < W) {
    const w = 14 + Math.random() * (Math.random() < 0.3 ? 220 : 80);
    segs.push({ x, w, y: 44 + (Math.random() < 0.5 ? 0 : (Math.floor(Math.random() * 5) - 2) * 9) });
    x += w;
  }
  slivers.length = 0;
  for (let i = 0; i < Math.round(W / 120); i++) slivers.push({ x: Math.random() * W, w: 10 + Math.random() * 70, y: 6 + Math.random() * 26 });
  edgeSvg.setAttribute('viewBox', `0 0 ${W} 80`);
  drawEdge();
}
function drawEdge() {
  let d = `M0 80 L0 ${segs[0].y}`;
  for (const s of segs) d += ` L${s.x.toFixed(1)} ${s.y} L${(s.x + s.w).toFixed(1)} ${s.y}`;
  d += ` L${W} 80 Z`;
  for (const s of slivers) d += ` M${s.x.toFixed(1)} ${s.y}h${s.w.toFixed(1)}v${(3 + (s.w % 5)).toFixed(1)}h${(-s.w).toFixed(1)}Z`;
  edgePath.setAttribute('d', d);
}
let edgeClock = 0;
function jitterEdge(t: number) {
  if (t < edgeClock) return;
  edgeClock = t + 0.08 + Math.random() * 0.14;
  for (let k = 0; k < 4; k++) {
    const s = segs[Math.floor(Math.random() * segs.length)];
    s.y = 44 + (Math.random() < 0.35 ? 0 : (Math.floor(Math.random() * 7) - 3) * 9);
  }
  for (const s of slivers) if (Math.random() < 0.25) { s.x = Math.random() * W; s.y = 6 + Math.random() * 26; }
  drawEdge();
}

const pole = $<HTMLImageElement>('.pole');
// Horn mouths on the pole drawing (1024 x 1536), with the way each horn faces.
const HORNS: [number, number, number, number][] = [
  [310, 160, -0.75, -0.62], [640, 75, 0.45, -0.9], [822, 292, 1, 0.02], [350, 325, -1, -0.15],
  [190, 420, -1, 0.0], [612, 492, -0.35, 0.94], [776, 455, 1, 0.05], [268, 592, -1, 0.05],
  [832, 630, 1, 0.12], [196, 765, -1, 0.12], [737, 815, 1, 0.2],
];
const ribbons = new Ribbons($<HTMLCanvasElement>('.rib'), phone);
function layoutRibbons() {
  const dpr = Math.min(devicePixelRatio || 1, phone ? 1.5 : 2);
  ribbons.resize(W, H, dpr);
  const pr = { x: pole.offsetLeft, y: pole.offsetTop, w: pole.offsetWidth, h: pole.offsetHeight };
  if (!pr.w) return;
  const horns: Horn[] = HORNS.map(([x, y, dx, dy]) => ({ x: pr.x + (x / 1024) * pr.w, y: pr.y + (y / 1536) * pr.h, dx, dy }));
  ribbons.setHorns(horns);
}
pole.addEventListener('load', () => layoutRibbons());
document.fonts.load('600 30px "Geist Mono"').then(() => ribbons.atlas());

// beats: one statement at a time; the old one leaves upward, the new one rises in
function beats(root: HTMLElement) {
  const els = [...root.querySelectorAll<HTMLElement>('.beat')];
  let cur = -1;
  return (i: number) => {
    if (i === cur) return;
    const prev = cur;
    cur = i;
    if (prev >= 0) els[prev].animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-46px)' }], { duration: 420, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
    if (i >= 0) els[i].animate([{ opacity: 0, transform: 'translateY(64px)' }, { opacity: 1, transform: 'translateY(16px)', offset: 0.3 }, { opacity: 1, transform: 'translateY(0)' }], { duration: 1300, delay: prev >= 0 ? 300 : 0, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' });
  };
}
const beat2 = beats($('.s2 .copy'));
const beat3 = beats($('.c3'));

// ===================================================================================
// 03 — fragments: a face cut into channels; bands that later collapse into scanlines
// ===================================================================================
const NB = phone ? 18 : 26;
const bandsBox = $('.bands');
const bandEls3: HTMLElement[] = [];
for (let i = 0; i < NB; i++) { const b = document.createElement('i'); bandsBox.append(b); bandEls3.push(b); }
const NS = phone ? 20 : 30;
const face = $('.face');
type Strip = { el: HTMLElement; a: number; x: number; v: number; f: number };
const strips: Strip[] = [];
{
  let i = 0;
  while (i < NS) {
    const run = 1 + Math.floor(Math.random() * 3);
    const dir = Math.random() < 0.5 ? -1 : 1;
    const amp = 0.35 + Math.random() * 0.65;
    for (let k = 0; k < run && i < NS; k++, i++) {
      const el = document.createElement('div');
      el.className = 'strip';
      const im = document.createElement('img');
      im.src = `${base}face.webp`; im.alt = '';
      el.append(im);
      face.append(el);
      strips.push({ el, a: dir * amp * (0.8 + Math.random() * 0.4), x: 0, v: 0, f: 0 });
    }
  }
}
const TAGS: [number, string][] = [[2, '12 tabs open'], [7, 'Unread (241)'], [11, 'Autoplay in 3'], [15, 'For you'], [19, 'Live now'], [23, '47% off — today only'], [27, 'Someone mentioned you']];
const tags = TAGS.filter(([i]) => i < NS).map(([i, text], k) => {
  const el = document.createElement('div');
  el.className = 'tag'; el.textContent = text;
  face.append(el);
  return { el, i, side: strips[i].a > 0 ? 1 : -1, rot: (k % 2 ? 1 : -1) * (2 + Math.random() * 3), at: 0.08 + k * 0.035 };
});
let fw = 1, fh = 1, sh = 1, fLeft = 0, fTop = 0;
function layoutFace() {
  fh = face.offsetHeight; fw = face.offsetWidth; sh = fh / NS;
  fLeft = face.offsetLeft - fw / 2; fTop = face.offsetTop;
  strips.forEach((s, i) => {
    s.el.style.top = `${(i * sh).toFixed(2)}px`;
    s.el.style.height = `${(sh + 0.6).toFixed(2)}px`;
    (s.el.firstChild as HTMLElement).style.top = `${(-i * sh).toFixed(2)}px`;
  });
  bandEls3.forEach((b, i) => { b.style.top = `${((i * H) / NB).toFixed(2)}px`; b.style.height = `${(H / NB + 1).toFixed(2)}px`; });
}
const cue = $('.cue');
let cueShown = false;
let focus = 0;

// punched tape along the top of the sheet
function layoutTape() {
  const box = $('.tapeedge .code');
  box.innerHTML = '';
  const c = document.createElement('canvas');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  c.width = W * dpr; c.height = 44 * dpr;
  const x = c.getContext('2d')!;
  x.scale(dpr, 1 * dpr);
  x.fillStyle = '#0F0F12';
  for (let col = 0; col * 15 < W; col++) {
    for (let row = 0; row < 3; row++) {
      if (Math.random() < 0.46) { x.beginPath(); x.arc(col * 15 + 7.5, 8 + row * 14, 4.6, 0, Math.PI * 2); x.fill(); }
    }
  }
  box.append(c);
}

// ===================================================================================
// 04 — the dial
// ===================================================================================
const screen = $('.screen');
const lines = $<HTMLCanvasElement>('.lines');
const lx = lines.getContext('2d')!;
const knob = $('.knob');
const knobImg = $<HTMLImageElement>('.knob img');
const ring = $<SVGSVGElement>('.knob .ring');
const spark = $('.spark');
const quiet = $('.quiet');
const quietImg = $<HTMLImageElement>('.quiet img');
const endSpans = [...document.querySelectorAll<HTMLElement>('.end span')];
const c4 = $('.c4');
const c3 = $('.c3');
const A0 = 135; // degrees: LOUD
const A1 = -135; // OFF
{
  const NS_ = 'http://www.w3.org/2000/svg';
  const rI = 72, rO = 78, rL = 91;
  let svg = '';
  for (let k = 0; k <= 30; k++) {
    const a = ((A1 + (k / 30) * (A0 - A1)) * Math.PI) / 180;
    const big = k % 5 === 0;
    const sx = Math.sin(a), sy = -Math.cos(a);
    const r2 = big ? rO + 4 : rO;
    svg += `<line x1="${(sx * rI).toFixed(2)}" y1="${(sy * rI).toFixed(2)}" x2="${(sx * r2).toFixed(2)}" y2="${(sy * r2).toFixed(2)}" stroke="#E3FF1F" stroke-width="${big ? 1.6 : 0.8}"/>`;
  }
  const lab = (deg: number, s: string) => {
    const a = (deg * Math.PI) / 180;
    return `<text x="${(Math.sin(a) * rL).toFixed(2)}" y="${(-Math.cos(a) * rL + 3).toFixed(2)}" text-anchor="middle">${s}</text>`;
  };
  svg += lab(A1 - 4, 'OFF') + lab(A0 + 4, 'LOUD') + lab(0, 'NOISE');
  svg += `<path class="lvl" fill="none" stroke="#E3FF1F" stroke-width="3.4" stroke-linecap="butt"/>`;
  ring.innerHTML = svg;
  void NS_;
}
const lvl = ring.querySelector('.lvl') as SVGPathElement;
function arc(r: number, a0: number, a1: number) {
  const p = (d: number) => { const a = (d * Math.PI) / 180; return `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`; };
  return `M${p(a0)} A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} 1 ${p(a1)}`;
}
function layoutLines() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  lines.width = W * dpr; lines.height = H * dpr;
  lx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
// Value noise for the broken scanlines
const R = new Float32Array(512).map(() => Math.random());
const vn = (x: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return mix(R[i & 511], R[(i + 1) & 511], u); };
function drawLines(t: number, noise: number, thick: number) {
  lx.clearRect(0, 0, W, H);
  lx.fillStyle = '#E3FF1F';
  const step = H / NB;
  for (let i = 0; i < NB; i++) {
    const y0 = (i + 0.5) * step;
    const shift = noise * (vn(i * 7.1 + t * 9) - 0.5) * 120;
    const wave = noise * Math.sin(t * 2.3 + i * 0.7) * 10;
    // break the line into segments; gaps grow with the noise
    let x = -40 + shift;
    let k = i * 31 + Math.floor(t * 14) * 7;
    while (x < W + 40) {
      const len = 30 + vn(k * 1.37) * 260 * (1.2 - noise);
      const gap = noise * (6 + vn(k * 2.11 + 5) * 90);
      const dy = noise * (vn(k * 0.73 + t * 3) - 0.5) * 18 + wave;
      const th = thick * (1 + noise * (vn(k * 3.3) - 0.3) * 2.2);
      lx.fillRect(x, y0 - th / 2 + dy, len, th);
      x += len + gap;
      k++;
    }
  }
}
// Where the sun sits in the closing print (1536 x 1024), and how the print is fitted.
const SUN = { x: 1267, y: 605, r: 57 };
function sunOnScreen() {
  const s = Math.max(W / 1536, H / 1024);
  const posX = phone ? 0.78 : 0.5;
  return { x: (W - 1536 * s) * posX + SUN.x * s, y: (H - 1024 * s) * 0.5 + SUN.y * s, r: SUN.r * s };
}
if (phone) quietImg.style.objectPosition = '78% 50%';

// ===================================================================================
// scroll, layout, frame loop
// ===================================================================================
const s2 = $('.s2'), s3 = $('.s3');
const pin1 = $('.s1 .pin'), pin2 = $('.s2 .pin');
const lead = $('.s1 .lead');
let top2 = 0, top3 = 0, len2 = 1, len3 = 1;
let laid = '';
function layout() {
  // the stages keep the height a phone has with its address bar hidden: draw for that, and only when it changes
  if (laid === `${pin1.clientWidth} ${pin1.clientHeight}`) return;
  W = pin1.clientWidth; H = pin1.clientHeight; laid = `${W} ${H}`;
  layoutMark(); layoutHands(); layoutEdge(); layoutRibbons(); layoutFace(); layoutTape(); layoutLines();
  top2 = s2.offsetTop; top3 = s3.offsetTop;
  len2 = s2.offsetHeight - H; len3 = s3.offsetHeight - H;
  $('#dial').style.top = `${(0.53 * len3).toFixed(0)}px`;
  $('#quiet').style.top = `${len3.toFixed(0)}px`;
}

const lenis = phone || still ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
if (import.meta.env.DEV) (window as unknown as { __lenis: Lenis | null }).__lenis = lenis;
const scrollY_ = () => (lenis ? lenis.animatedScroll : scrollY);
const GO: Record<string, () => number> = {
  top: () => 0,
  overload: () => top2 + 0.2 * len2,
  fragments: () => top3 + 0.2 * len3,
  dial: () => top3 + 0.62 * len3,
  quiet: () => top3 + len3,
};
for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-go]')) {
  a.addEventListener('click', (e) => {
    const f = GO[a.dataset.go!];
    if (!f) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(f(), { duration: 2.8, easing: (k) => eio(k) });
    else scrollTo({ top: f(), behavior: still ? 'auto' : 'smooth' });
  });
}

addEventListener('pointermove', (e) => {
  const now = performance.now() / 1000;
  const dt = Math.max(0.008, now - pointer.last);
  const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
  if (now - pointer.last < 0.2) { pointer.vx = dx / dt; pointer.vy = dy / dt; } else { pointer.vx = pointer.vy = 0; }
  pointer.travel += Math.hypot(dx, dy);
  pointer.x = e.clientX; pointer.y = e.clientY; pointer.last = now; pointer.inside = true;
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { pointer.inside = false; });
addEventListener('pointerdown', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.last = performance.now() / 1000; pointer.inside = true; }, { passive: true });

// grain: one tile of print noise
{
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  const img = x.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) { const v = 150 + Math.random() * 105; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  x.putImageData(img, 0, 0);
  $('.grain').style.backgroundImage = `url(${c.toDataURL()})`;
}

// ---------- intro ----------
let t0 = -1;
const introEls: [HTMLElement, number, number][] = [
  [$('.bar'), 0.55, -24], [$('.s1 .lead'), 0.62, 26], [$('.say .l1'), 0.38, 70], [$('.say .l2'), 0.5, 80], [$('.tape'), 0.3, 90],
];
function intro() {
  document.body.classList.remove('boot');
  for (const [el, delay, dy] of introEls) {
    if (still) continue;
    const rot = el.classList.contains('l2') ? ' rotate(-1.6deg)' : el.classList.contains('tape') ? ' rotate(-1.4deg)' : '';
    el.animate([{ opacity: 0, transform: `translateY(${dy}px)${rot}` }, { opacity: 1, offset: 0.25 }, { opacity: 1, transform: `translateY(0)${rot}` }], { duration: 1700, delay: delay * 1000, easing: 'cubic-bezier(.16,.8,.2,1)', fill: 'backwards' });
  }
  hands.forEach((h, i) => { if (h.first) setTimeout(() => { h.want = 1; }, still ? 0 : 120 + i * 140); });
}

let joined = 0;
let nowT = 0; // absolute seconds, same clock as pointer.last
let idleGlitch = 3;
let last = performance.now() / 1000;
const ft: number[] = [];
if (import.meta.env.DEV) (window as unknown as { __ft: number[] }).__ft = ft;
function frame(ms: number) {
  const fa = performance.now();
  const t = ms / 1000;
  const dt = Math.min(1 / 30, Math.max(0.001, t - last));
  last = t;
  if (t0 < 0) t0 = t;
  const it = t - t0; // seconds since the first frame
  nowT = t;
  lenis?.raf(ms);
  const y = scrollY_();

  // ----- 01 -----
  const exit1 = lin(top2 - H, top2, y); // the black sheet rising over the hero
  if (y < top2 + 2) {
    pin1.style.visibility = '';
    // more arms join as the hand keeps moving
    const want = Math.min(hands.length - hands.filter((h) => h.first).length, Math.floor(pointer.travel / 900));
    if (want > joined) { joined++; const next = hands.filter((h) => !h.first)[joined - 1]; if (next) next.want = 1; }
    stepHands(it, dt, exit1);
    // wordmark: tunes in, slips under fast moves, smears when you leave
    const tune = still ? 1 : eo(lin(0.05, 1.25, it), 3);
    setVariation(mix(-53, 0, tune) + mix(0, -40, exit1), exit1 * 80);
    const speed = Math.hypot(pointer.vx, pointer.vy);
    if (t - pointer.last < 0.1 && speed > 700) kickBands(Math.min(0.035, speed / 90000), 2);
    if (it > idleGlitch) { idleGlitch = it + 3.5 + Math.random() * 3; if (it > 2) kickBands(0.012, 2); }
    if (it < 1.2 && !still) for (let i = 0; i < BANDS; i++) bv[i] += (Math.random() - 0.5) * fs * 0.25 * (1 - it / 1.2) * dt * 60;
    for (let i = 0; i < BANDS; i++) {
      bv[i] += (-260 * bx[i] - 2 * Math.sqrt(260) * 0.32 * bv[i]) * dt;
      bx[i] += bv[i] * dt;
      bandEls[i].style.transform = `translate3d(${(bx[i] + exit1 * (i % 2 ? 1 : -1) * fs * 0.08 * (i / BANDS)).toFixed(1)}px,0,0)`;
    }
    mark.style.opacity = String(still ? 1 : sm(0, 0.35, it));
    pin1.style.transform = `translate3d(0,${(-exit1 * H * 0.12).toFixed(1)}px,0)`;
    lead.style.opacity = String(1 - lin(0, 0.4, exit1));
  } else pin1.style.visibility = 'hidden';

  // ----- 02 -----
  const p2 = (y - top2) / len2;
  if (y > top2 - H && y < top3 + 2) {
    pin2.style.visibility = '';
    jitterEdge(it);
    ribbons.draw(still ? 4 : it, clamp((p2 + 0.16) / 1.16));
    beat2(p2 < 0.3 ? 0 : p2 < 0.6 ? 1 : 2);
  } else if (y >= top3 + 2) pin2.style.visibility = 'hidden';

  // ----- 03 + 04 -----
  const p3 = (y - top3) / len3;
  if (y > top3 - H) {
    // fragments
    const spread = eio(lin(0.03, 0.3, p3));
    const collapse = eio(lin(0.44, 0.52, p3));
    const overFace = pointer.inside && t - pointer.last < 3 && pointer.x > fLeft - 40 && pointer.x < fLeft + fw + 40 && pointer.y > fTop;
    focus += ((overFace && collapse < 0.1 ? 1 : 0) - focus) * Math.min(1, dt * 6);
    const showFrag = p3 < 0.53;
    face.style.visibility = bandsBox.style.visibility = c3.style.visibility = showFrag ? '' : 'hidden';
    if (showFrag) {
      const R_ = H * 0.15;
      strips.forEach((s, i) => {
        const cy = fTop + (i + 0.5) * sh;
        const f = focus * Math.exp(-(((cy - pointer.y) / R_) ** 2));
        s.f += (f - s.f) * Math.min(1, dt * 7);
        const wob = Math.sin(it * 0.6 + i * 1.3) * 8 * spread;
        const target = (spread * s.a * W * 0.17 + wob) * (1 - s.f) + collapse * s.a * W * 0.5;
        s.v += (90 * (target - s.x) - 2 * Math.sqrt(90) * 0.7 * s.v) * dt;
        s.x += s.v * dt;
        const gapY = spread * (i - NS / 2) * 2.2;
        s.el.style.transform = `translate3d(${s.x.toFixed(1)}px,${gapY.toFixed(1)}px,0) scaleY(${(1 - collapse).toFixed(3)})`;
      });
      for (const g of tags) {
        const s = strips[g.i];
        const k = sm(g.at, g.at + 0.04, p3) * (1 - sm(0.42, 0.46, p3));
        const x = s.x + (g.side > 0 ? fw * 0.86 : fw * 0.02 - 150);
        const yy = g.i * sh + spread * (g.i - NS / 2) * 2.2 - 10;
        g.el.style.opacity = String(k);
        g.el.style.transform = `translate3d(${x.toFixed(1)}px,${(yy + (1 - k) * 24).toFixed(1)}px,0) rotate(${(g.rot * k).toFixed(2)}deg) scale(${(0.8 + 0.2 * k).toFixed(3)})`;
      }
      const sy = mix(1, 0.08, collapse);
      bandEls3.forEach((b) => { b.style.transform = `scaleY(${sy.toFixed(4)})`; });
      beat3(p3 < 0.2 ? 0 : 1);
      c3.style.transform = `translate3d(0,${(-collapse * H * 0.3).toFixed(1)}px,0)`;
      c3.style.opacity = String(1 - collapse);
      const showCue = p3 > 0.24 && p3 < 0.43;
      if (showCue !== cueShown) {
        cueShown = showCue;
        cue.animate([{ opacity: showCue ? 0 : 1, transform: `translateY(${showCue ? 20 : 0}px)` }, { opacity: showCue ? 1 : 0, transform: `translateY(${showCue ? 0 : -14}px)` }], { duration: 600, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' });
      }
    }

    // the dial
    const onDial = p3 >= 0.52;
    screen.style.visibility = onDial ? 'visible' : 'hidden';
    const off1 = eio(lin(0.8, 0.845, p3)); // squash to a line
    const off2 = eio(lin(0.845, 0.875, p3)); // line to a dot
    const travel = eio(lin(0.875, 0.905, p3)); // dot to the sun
    const open = lin(0.905, 0.985, p3); // the quiet print opens out of the sun
    if (onDial && off2 < 1) {
      const rise = eo(lin(0.52, 0.6, p3), 3);
      const turn = eio(lin(0.6, 0.8, p3));
      const noise = sm(0.52, 0.56, p3) * (1 - turn);
      drawLines(still ? 1 : it, noise, (H / NB + 1) * 0.08 * (1 + 0.6 * (1 - turn) * sm(0.52, 0.56, p3)));
      const ang = mix(A0, A1, turn);
      knobImg.style.transform = `rotate(${ang.toFixed(2)}deg)`;
      lvl.setAttribute('d', turn < 0.995 ? arc(68, A1, ang) : '');
      knob.style.transform = `translate(-50%,-50%) translate3d(0,${((1 - rise) * H * 0.95).toFixed(1)}px,0)`;
      const cr = eo(lin(0.53, 0.61, p3), 3);
      c4.style.transform = `translate3d(0,${((1 - cr) * H * 0.35).toFixed(1)}px,0)`;
      c4.style.opacity = String(sm(0.53, 0.57, p3));
      const sy = mix(1, 0.003, off1), sx = mix(1, 0.002, off2);
      screen.style.transform = off1 > 0 ? `scale(${sx.toFixed(4)},${sy.toFixed(4)})` : '';
      screen.style.filter = off1 > 0 ? `brightness(${(1 + off1 * 1.8).toFixed(2)})` : '';
    } else if (onDial) screen.style.visibility = 'hidden';
    // the spark: a bright line, then a dot that travels to the sun
    const sun = sunOnScreen();
    const sparkOn = sm(0.81, 0.84, p3) * (1 - sm(0.0, 0.18, open));
    spark.style.opacity = String(sparkOn);
    if (sparkOn > 0) {
      const lineW = mix(W * 1.02, 12, off2), lineH = mix(mix(H, 3, off1), 12, off2);
      const dotR = mix(12, sun.r * 2, travel);
      const w_ = travel > 0 ? dotR : lineW, h_ = travel > 0 ? dotR : lineH;
      const cx = mix(W / 2, sun.x, travel), cy = mix(H / 2, sun.y, travel);
      spark.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0) scale(${(w_ / 100).toFixed(4)},${(h_ / 100).toFixed(4)})`;
    }
    quiet.style.visibility = open > 0 ? 'visible' : 'hidden';
    if (open > 0) {
      const far = Math.hypot(Math.max(sun.x, W - sun.x), Math.max(sun.y, H - sun.y));
      const r = mix(sun.r, far + 20, Math.sqrt(eio(open)));
      quiet.style.clipPath = open >= 1 ? 'none' : `circle(${r.toFixed(1)}px at ${sun.x.toFixed(1)}px ${sun.y.toFixed(1)}px)`;
      const er = lin(0.93, 1, p3);
      endSpans.forEach((s, i) => {
        const k = eo(clamp(er * 1.4 - i * 0.3), 3);
        s.style.opacity = String(clamp(k * 3));
        s.style.transform = `translate3d(0,${((1 - k) * 90).toFixed(1)}px,0)${i ? ' rotate(-1.8deg)' : ''}`;
      });
    }
  }
  if (import.meta.env.DEV) { ft.push(performance.now() - fa); if (ft.length > 4000) ft.shift(); }
  requestAnimationFrame(frame);
}

function start() {
  layout();
  addEventListener('resize', () => { layout(); });
  intro();
  requestAnimationFrame(frame);
}
Promise.all([document.fonts.load(`400 100px "Workbench"`), document.fonts.load(`400 60px "Sedgwick"`)]).finally(start);
