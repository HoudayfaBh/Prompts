import Lenis from 'lenis';
import { Rings } from './rings';
import { WorkGL } from './work';
import { Ripple } from './trans';
import { Disc } from './disc';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}resonance/`;
const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.max(innerWidth, innerHeight) < 1000 || phone;
const pic = (n: string) => `${base}${n}${small ? '-s' : ''}.webp`;

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out = (t: number) => 1 - Math.pow(1 - t, 3);
const out4 = (t: number) => 1 - Math.pow(1 - t, 4);
const sm = (t: number) => t * t * (3 - 2 * t);
const fx = (n: number) => n.toFixed(2);

for (const img of $$<HTMLImageElement>('img[data-src]')) img.src = pic(img.dataset.src!);

/** One span per letter (spaces kept as narrow blocks). */
function letters(el: HTMLElement, text: string) {
  el.textContent = '';
  return [...text].map((ch) => {
    const s = document.createElement('span');
    if (ch === ' ') { s.className = 'sp'; s.innerHTML = '&nbsp;'; } else s.textContent = ch;
    el.append(s);
    return s;
  });
}

// ---------- stages and the one transition between them ----------
const stageEls = ['.hero', '.approach', '.work', '.caps', '.contact'].map((s) => $(s));
const GROUND = ['#0d7550', '#eef3ec', '#04150e', '#eef3ec', '#0d7550'];
const RIM = ['#7cc79c', '#7cc79c', '#1f7a55', '#58b585', '#4fae7f']; // the thin crest lines of each ripple
const INK = [false, true, false, true, false]; // dark nav and cursor on this ground
const ripple = new Ripple($<HTMLCanvasElement>('canvas.ripple'), phone ? 1.25 : 1.5);
const RIP = 0.75; // a ripple takes this much scroll, in screen heights
const outScale = [1, 1, 1, 1, 1];

// the timeline, in screen heights of scroll; capabilities is as long as its content
const TL = {
  tr: [[0, 0], [0, 0], [0, 0], [0, 0]] as [number, number][],
  ap: { start: 0, t1: [0, 0] as [number, number], t2: [0, 0] as [number, number] },
  work: { start: 0, ch: [] as [number, number][] },
  caps: { start: 0, move: 0, end: 0 },
  ct: { start: 0 },
  end: 0,
};
function buildTimeline(capsExtra: number) {
  const REST = 0.6; // extra scroll on each section's first state, so a quick flick doesn't skip it
  let y = 0.3 + REST;
  const tr = (i: number) => { TL.tr[i] = [y, y + RIP]; y += RIP; };
  tr(0);
  TL.ap.start = y;
  TL.ap.t1 = [y + 0.55 + REST, y + 1.25 + REST];
  TL.ap.t2 = [y + 1.75 + REST, y + 2.45 + REST];
  y += 3.0 + REST;
  tr(1);
  TL.work.start = y;
  y += 0.6 + REST;
  TL.work.ch = [];
  for (let i = 0; i < 3; i++) { TL.work.ch.push([y, y + 0.65]); y += 0.65 + 0.5; }
  tr(2);
  TL.caps.start = y;
  TL.caps.move = y + 0.4 + REST; // the strings start moving up here
  y += 1.25 + REST + capsExtra; // and rest again at the end before contact
  TL.caps.end = y;
  tr(3);
  TL.ct.start = y;
  TL.end = y + 0.9 + REST;
}

// ---------- hero ----------
const shellWrap = $('.shell-wrap');
const shellImg = $<HTMLImageElement>('.shell');
const heroTitle = $('.hero-title');
const heroWord = $('.hero-word');
const heroNote = $('.hero-note');
const heroCopy = $('.hero-copy');
const hwLetters = letters($('.hw', heroWord), 'resonate.');
hwLetters.forEach((s, i) => { s.style.transitionDelay = `${(0.35 + i * 0.045).toFixed(3)}s`; });
const rings = new Rings($<HTMLCanvasElement>('.hero .rings'), { col: [0.77, 0.95, 0.83], alpha: 0.28, spacing: phone ? 24 : 30, far: phone ? 420 : 560, maxDpr: phone ? 1.5 : 2, local: 230 });
let mouth: [number, number] = [0, 0];
let shellC: [number, number] = [0, 0];
let tmx = 0.5, tmy = 0.5, mx = 0.5, my = 0.5;
let px = -1, py = -1; // pointer, screen px
const cur: [number, number] = [0, 0];
let w2 = 0;
let introStart = 0;
let hwSettled = false;

// ---------- approach: the disc is the O ----------
const disc = new Disc($<HTMLCanvasElement>('canvas.disc'), ['d-voice', 'd-tone', 'd-move'].map(pic), phone ? 1.5 : 2);
const discWrap = $('.disc-wrap');
const lg = $('.ap-word .lg');
const rgEl = $('.ap-word .rg');
const wls = $$('.ap-word .wl');
const wrs = $$('.ap-word .wr');
const wrLetters = wrs.map((w) => letters(w, w.textContent!));
const apRings = $$('.ap-rings i');
const apTitleSpans = $$('.ap-t .ln > span');
const apLines = $$('.ap-l');
const apNums = $$('.ap-n b');
const A = { D: 0, F: 0, gap: 0, yc: 0, xs: [0, 0, 0], lgW: 0, top: 0 };
const tilt = [0, 0];
let lastPos = 0;
let ringAt = 0;
let ringN = 0;
let arrivalPulse = false;
function pulse(strong: boolean) {
  for (let i = 0; i < (strong ? 2 : 1); i++) {
    const el = apRings[ringN++ % apRings.length];
    el.animate([
      { transform: 'scale(.34)', opacity: 0 },
      { transform: 'scale(.4)', opacity: strong ? 0.8 : 0.45, offset: 0.08 },
      { transform: 'scale(1)', opacity: 0 },
    ], { duration: strong ? 2000 : 2800, delay: i * 240, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }
}

// ---------- work ----------
const WORK = ['w-tea', 'w-rail', 'w-fern', 'w-gallery'];
const wgl = new WorkGL($<HTMLCanvasElement>('.work-gl'), phone ? 1.5 : 2);
const projs = $$('.proj').map((p) => ({ el: p, lines: $$('.ln > span', p) }));
const ticks = $$('.ticks li');
const R = { x: 0, y: 0, w: 0, h: 0 };
let wHov = 0;
const texImgs: HTMLImageElement[] = [];
const texQueue: number[] = [];
function loadTex(j: number) {
  if (texImgs[j]) return;
  const im = new Image();
  texImgs[j] = im;
  im.src = pic(WORK[j]);
  im.decode().then(() => texQueue.push(j)).catch(() => {});
}

// ---------- capabilities: strings ----------
const capsIn = $('.caps-in');
const MODES = 7;
type Str = { li: HTMLElement; cv: HTMLCanvasElement; ctx: CanvasRenderingContext2D; ls: HTMLElement[]; lx: number[]; re: Float32Array; im: Float32Array; lineY: number; left: number; w: number; awake: boolean; dpr: number; drawn: number; rel: number };
const strs: Str[] = $$('.str').map((li) => {
  const name = $('.name', li);
  const ls = letters(name, name.dataset.t!.replace(/&amp;/g, '&'));
  const cv = $<HTMLCanvasElement>('.wire', li);
  return { li, cv, ctx: cv.getContext('2d')!, ls, lx: [], re: new Float32Array(MODES), im: new Float32Array(MODES), lineY: 0, left: 0, w: 0, awake: true, dpr: 1, drawn: -1, rel: NaN };
});
for (const s of strs) {
  s.li.addEventListener('pointerenter', () => s.li.classList.add('on'));
  s.li.addEventListener('pointerleave', () => s.li.classList.remove('on'));
}
let capsShift = 0, capsOver = 0;
const autoPlucked = [false, false, false, false];
function pluck(s: Str, x: number, v: number) {
  for (let n = 0; n < MODES; n++) s.re[n] += (v * Math.sin((n + 1) * Math.PI * x)) / Math.pow(n + 1, 1.25);
  s.awake = true;
}

// ---------- contact ----------
const endRings = new Rings($<HTMLCanvasElement>('.end-rings'), { col: [0.77, 0.95, 0.83], alpha: 0.22, spacing: phone ? 24 : 32, far: phone ? 360 : 440, maxDpr: phone ? 1.25 : 1.5, local: 220 });
const endWord = $('.end-word');
const ewLetters = letters(endWord, 'Resonance');
const ewOff = ewLetters.map(() => 0);
let ewX: number[] = [];
let ewTop = 0;
const ctTitle = $('.ct-title');
let ctC: [number, number] = [0, 0];

// ---------- entrances ----------
// what rises in once the ripple has covered the screen, in this order
const ENTER: [number, string[]][] = [
  [1, ['.ap-top .kick', '.ap-count']],
  [2, ['.work-ui .kick', '.ticks', '.case']],
  [3, ['.caps-head .kick', '.caps-head h2', '.caps-intro', '.str']],
  [4, ['.ct-in .kick', '.ct-title', '.ct-line', '.mail', '.ct-corners p']],
];
for (const [k, sels] of ENTER) {
  let i = 0;
  for (const sel of sels) for (const el of $$(sel, stageEls[k])) { el.classList.add('e'); el.style.setProperty('--i', `${i++}`); }
}
const actT = [1, 0, 0, 0, 0]; // when each stage last made its entrance (0 = not yet)
const since = (k: number, now: number) => (actT[k] ? (now - actT[k]) / 1000 : 0);

// ---------- cursor ----------
const cursor = $('.cursor');
const cDot = $('.c-dot');
const cRing = $('.c-ring');
let crx = 0, cry = 0;
let big = false;

// ---------- layout ----------
const L = { vw: innerWidth, vh: innerHeight };
const spacer = $('.spacer');
const nav = $('.nav');
function measure() {
  L.vw = innerWidth;
  L.vh = innerHeight;
  const { vw, vh } = L;
  stageEls.forEach((el) => (el.style.transform = ''));
  outScale.fill(1);
  rings.resize(vw, vh);
  ripple.resize(vw, vh);
  // hero
  const cx = shellWrap.offsetLeft, cy = shellWrap.offsetTop;
  shellC = [cx, cy];
  mouth = [cx - shellWrap.offsetWidth * 0.17, cy + shellWrap.offsetHeight * 0.2];
  if (!cur[0]) { cur[0] = vw * 0.75; cur[1] = vh * 0.3; }

  // approach: size the word so the widest step fits
  let D = phone ? vw * 0.27 : Math.min(vh * 0.34, vw * 0.22);
  let wl: number[] = [], wr: number[] = [];
  for (let pass = 0; pass < 3; pass++) {
    const F = D * (phone ? 1.2 : 1.32);
    lg.style.fontSize = rgEl.style.fontSize = `${F}px`;
    wl = wls.map((w) => w.offsetWidth);
    wr = wrs.map((w) => w.offsetWidth);
    const gap = F * 0.03;
    const widest = Math.max(...[0, 1, 2].map((i) => wl[i] + wr[i])) + D + gap * 2;
    const room = vw * (phone ? 0.94 : 0.84);
    A.D = D; A.F = F; A.gap = gap;
    if (widest <= room) break;
    D *= room / widest;
  }
  A.yc = vh * (phone ? 0.45 : 0.47);
  A.lgW = Math.max(...wl) + A.F * 0.08;
  lg.style.width = `${A.lgW}px`;
  rgEl.style.width = `${Math.max(...wr) + A.F * 0.08}px`;
  lg.style.height = rgEl.style.height = `${A.F * 1.12}px`;
  for (let i = 0; i < 3; i++) {
    const total = wl[i] + wr[i] + A.D + A.gap * 2;
    A.xs[i] = vw / 2 - total / 2 + wl[i] + A.gap + A.D / 2;
  }
  // put the middle of the capitals on the disc's centre (line-height 1)
  const c2 = document.createElement('canvas').getContext('2d')!;
  c2.font = `760 ${A.F}px ${getComputedStyle(lg).fontFamily}`;
  const m = c2.measureText('VTMNE');
  const asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent;
  const capH = c2.measureText('H').actualBoundingBoxAscent;
  const baseline = (A.F - (asc + desc)) / 2 + asc;
  A.top = A.yc - (baseline - capH / 2);
  const cpx = Math.round(A.D * 1.7);
  disc.resize(cpx);
  disc.canvas.style.width = disc.canvas.style.height = `${cpx}px`;
  for (const r of apRings) { const s = A.D * 2.9; r.style.width = r.style.height = `${s}px`; r.style.margin = `${-s / 2}px 0 0 ${-s / 2}px`; }

  // work picture
  if (phone) {
    R.w = vw - 2 * Math.max(18, vw * 0.044);
    R.h = R.w / 1.5;
    R.x = (vw - R.w) / 2;
    R.y = vh * 0.2;
  } else {
    R.w = Math.min(vw * 0.54, vh * 0.68 * 1.5);
    R.h = R.w / 1.5;
    R.x = vw - Math.max(18, vw * 0.044) - R.w;
    R.y = vh * 0.535 - R.h / 2;
  }
  wgl.resize(vw, vh);

  // capabilities (measured unshifted and without the entrance offset)
  capsIn.style.transform = '';
  capsOver = Math.max(0, capsIn.offsetHeight - vh);
  const sr = stageEls[3].getBoundingClientRect();
  for (const s of strs) {
    s.li.style.transition = 'none';
    s.li.style.transform = 'none';
    const cr = s.cv.getBoundingClientRect();
    s.lineY = cr.top - sr.top + cr.height / 2;
    s.left = cr.left;
    s.w = cr.width;
    s.dpr = Math.min(devicePixelRatio || 1, 2);
    s.cv.width = Math.round(cr.width * s.dpr);
    s.cv.height = Math.round(cr.height * s.dpr);
    s.lx = s.ls.map((l) => { const b = l.getBoundingClientRect(); return b.left + b.width / 2 - cr.left; });
    s.li.style.transform = '';
    void s.li.offsetWidth;
    s.li.style.transition = '';
    s.drawn = -1;
    s.awake = true;
    s.rel = NaN;
  }
  buildTimeline(capsOver / vh);
  spacer.style.height = `${(TL.end + 1) * vh}px`;

  // contact
  endRings.resize(vw, vh);
  const tr = ctTitle.getBoundingClientRect(), cr = stageEls[4].getBoundingClientRect();
  const lift = ctTitle.closest('.stage.in') ? 0 : 48; // still waiting for its entrance
  ctC = [tr.left + tr.width / 2 - cr.left, tr.top + tr.height / 2 - cr.top - lift];
  ewX = ewLetters.map((l) => { const b = l.getBoundingClientRect(); return b.left + b.width / 2; });
  ewTop = endWord.offsetTop;
}

// ---------- pointer ----------
let pointerOn = false;
addEventListener('pointermove', (e) => {
  tmx = e.clientX / L.vw;
  tmy = e.clientY / L.vh;
  px = e.clientX;
  py = e.clientY;
  if (e.pointerType === 'mouse' && !pointerOn) { pointerOn = true; cursor.classList.add('on'); crx = px; cry = py; }
  const t = e.target as Element;
  const b = !!t.closest?.('a, .str, .disc-wrap') || (stage === 2 && px > R.x && px < R.x + R.w && py > R.y && py < R.y + R.h);
  if (b !== big) { big = b; cursor.classList.toggle('big', b); }
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { px = -1; pointerOn = false; cursor.classList.remove('on'); });
addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || still) return;
  const p = document.createElement('i');
  p.className = 'c-pulse';
  cursor.append(p);
  const at = `translate3d(${e.clientX}px,${e.clientY}px,0)`;
  p.animate([{ transform: `${at} scale(.15)`, opacity: 0.8 }, { transform: `${at} scale(1)`, opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' }).onfinish = () => p.remove();
});

// ---------- scroll ----------
const lenis = phone ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: !still });
if (import.meta.env.DEV) Object.assign(window, { __lenis: lenis, __tl: TL });
for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href')!.slice(1);
    const at: Record<string, number> = { top: 0, approach: TL.ap.start, work: TL.work.start, capabilities: TL.caps.start, contact: TL.ct.start };
    if (!(id in at)) return;
    e.preventDefault();
    const t = at[id] * L.vh + (id === 'top' ? 0 : 2);
    if (lenis) lenis.scrollTo(t, { duration: Math.min(3.4, 1.4 + (Math.abs(t - lenis.animatedScroll) / L.vh) * 0.16), easing: io });
    else scrollTo({ top: t, behavior: still ? 'auto' : 'smooth' });
  });
}

// ---------- frames ----------
function heroFrame(Y: number, t: number) {
  const k = seg(Y, 0, TL.tr[0][1]);
  mx += (tmx - mx) * 0.05;
  my += (tmy - my) * 0.05;
  const ox = mx - 0.5, oy = my - 0.5;
  const ts = t / 1000;
  // the shell floats while it waits
  const fy = still ? 0 : Math.sin(ts * 0.9) * 7;
  const fr = still ? 0 : Math.sin(ts * 0.63) * 1.3;
  shellWrap.style.transform = `translate3d(calc(-50% + ${fx(ox * -18)}px), calc(-50% + ${fx(oy * -12 + fy - k * L.vh * 0.04)}px), 0) rotate(${fx(fr + ox * 2)}deg)`;
  heroTitle.style.transform = `translate3d(${fx(ox * 8)}px,${fx(-k * L.vh * 0.05)}px,0)`;
  heroNote.style.transform = `translate3d(0,${fx(-k * L.vh * 0.05)}px,0)`;
  if (k > 0 || t - introStart > 2300) heroCopy.style.transform = `translate3d(0,${fx(k * L.vh * 0.03)}px,0)`;
  heroWord.style.transform = `translate3d(${fx(ox * 14)}px,${fx(k * L.vh * 0.04)}px,0)`;
  // a slow wave runs through "resonate." once it has landed
  if (hwSettled && !still) hwLetters.forEach((l, i) => { l.style.transform = `translate3d(0,${fx(Math.sin(ts * 1.3 - i * 0.55) * 3.2)}px,0)`; });
  // rings, with the cursor as a second source near it
  if (px >= 0) { cur[0] += (px - cur[0]) * 0.07; cur[1] += (py - cur[1]) * 0.07; }
  w2 += ((px >= 0 && pointerOn ? 1 : 0) - w2) * 0.04;
  const sinceIntro = (t - introStart) / 1000;
  const reach = introStart ? out(clamp(sinceIntro / 2.4)) * Math.hypot(L.vw, L.vh) * 1.1 + 40 : 0;
  const ang = ((fr + ox * 2) * Math.PI) / 180;
  const mdx = mouth[0] - shellC[0], mdy = mouth[1] - shellC[1];
  const s1: [number, number] = [
    shellC[0] + ox * -18 + mdx * Math.cos(ang) - mdy * Math.sin(ang),
    shellC[1] + oy * -12 + fy - k * L.vh * 0.04 + mdx * Math.sin(ang) + mdy * Math.cos(ang),
  ];
  rings.render({ s1, s2: cur, w2, t: still ? 0 : t * 0.0011, reach });
}

function apFrame(Y: number, t: number) {
  const s0 = since(1, t);
  const e = still ? 1 : out4(clamp(s0 / 1.6));
  const u1 = seg(Y, TL.ap.t1[0], TL.ap.t1[1]);
  const u2 = seg(Y, TL.ap.t2[0], TL.ap.t2[1]);
  const pos = u1 + u2; // 0..2
  const turning = (u1 > 0 && u1 < 1) || (u2 > 0 && u2 < 1);
  const step = io(u1) + io(u2);
  // one clean half turn per step; on arrival it swings in from edge-on
  const turn = Math.PI * step - (1 - e) * Math.PI * 0.5;
  const x = step < 1 ? lerp(A.xs[0], A.xs[1], step) : lerp(A.xs[1], A.xs[2], step - 1);
  const ts = t / 1000;
  const fy = still ? 0 : Math.sin(ts * 0.9) * 5;
  // lean towards the cursor when it is near
  let tx = 0, ty = 0;
  if (px >= 0) {
    const dx = (px - x) / (A.D * 1.6), dy = (py - A.yc) / (A.D * 1.6);
    const near = clamp(1.4 - Math.hypot(dx, dy));
    tx = clamp(dx, -1, 1) * 0.34 * near;
    ty = clamp(dy, -1, 1) * 0.28 * near;
  }
  tilt[0] += (tx - tilt[0]) * 0.07;
  tilt[1] += (ty - tilt[1]) * 0.07;
  const idle = still ? 0 : Math.sin(ts * 0.55) * 0.06;
  discWrap.style.transform = `translate3d(${fx(x)}px,${fx(A.yc + fy)}px,0)`;
  disc.render(turn, tilt[0] + idle, tilt[1], 0.5 + 0.5 * e);
  // the word halves sit either side of the disc
  lg.style.transform = `translate3d(${fx(x - A.D / 2 - A.gap - A.lgW)}px,${fx(A.top)}px,0)`;
  rgEl.style.transform = `translate3d(${fx(x + A.D / 2 + A.gap)}px,${fx(A.top)}px,0)`;
  const ent = (d: number) => (still ? 1 : out4(clamp((s0 - 0.15 - d) / 1.3)));
  for (let j = 0; j < 3; j++) {
    // letters roll over while the disc is edge-on
    const inP = j === 0 ? 1 : seg(pos, j - 1 + 0.3, j - 1 + 0.62);
    const outP = j === 2 ? 0 : seg(pos, j + 0.3, j + 0.62);
    const a = io(inP), b = io(outP);
    wls[j].style.transform = `translate3d(0,${fx((1 - a) * 110 - b * 110 + (1 - ent(0)) * 110)}%,0)`;
    wrLetters[j].forEach((l, li) => {
      const d = li * 0.08;
      const ai = io(seg(inP, d, d + 0.6)), bo = io(seg(outP, d, d + 0.6));
      l.style.transform = `translate3d(0,${fx((1 - ai) * 110 - bo * 110 + (1 - ent(0.06 + li * 0.06)) * 110)}%,0)`;
    });
    // the title and counter change with the word; the small line leaves before the next comes
    apTitleSpans[j].style.transform = `translate3d(0,${fx((1 - a) * 112 - b * 112 + (1 - ent(0.25)) * 112)}%,0)`;
    apNums[j].style.transform = `translate3d(0,${fx((1 - a) * 110 - b * 110)}%,0)`;
    const lIn = j === 0 ? 1 : seg(pos, j - 1 + 0.5, j - 1 + 0.72);
    const lOut = j === 2 ? 0 : seg(pos, j + 0.22, j + 0.42);
    const le = ent(0.4);
    apLines[j].style.transform = `translate3d(0,${fx((1 - out(lIn)) * 22 - out(lOut) * 22 + (1 - le) * 30)}px,0)`;
    apLines[j].style.opacity = (sm(lIn) * (1 - sm(lOut)) * le).toFixed(3);
  }
  // rings: a pulse as each turn passes edge-on, a quiet one now and then otherwise
  if (still) return;
  if ((lastPos < 0.5) !== (pos < 0.5) || (lastPos < 1.5) !== (pos < 1.5)) { pulse(true); ringAt = t; }
  else if (!arrivalPulse && s0 > 0.9) { arrivalPulse = true; pulse(true); ringAt = t; }
  else if (!turning && e > 0.9 && t - ringAt > 3600) { pulse(false); ringAt = t; }
  lastPos = pos;
}

function workFrame(Y: number, t: number) {
  const s0 = since(2, t);
  const reveal = still ? 1 : io(clamp((s0 - 0.1) / 1.6));
  let k = 0, m = 0;
  TL.work.ch.forEach(([a, b], i) => { if (Y >= a) { k = i; m = seg(Y, a, b); } });
  const a = m >= 1 ? k + 1 : k;
  const b = Math.min(3, k + 1);
  const mix = m >= 1 ? 0 : m;
  const over = px > R.x && px < R.x + R.w && py > R.y && py < R.y + R.h ? 1 : 0;
  wHov += (over - wHov) * 0.06;
  wgl.render({ rect: [R.x, R.y, R.w, R.h], rad: phone ? 6 : 10, a, b, mix, reveal, mouse: [px, py], hov: still ? 0 : wHov, t: t / 1000 });
  const pos = k + m;
  projs.forEach((pr, j) => {
    const inP = j === 0 ? 1 : seg(pos, j - 1 + 0.3, j - 1 + 0.72);
    const outP = j === 3 ? 0 : seg(pos, j + 0.02, j + 0.42);
    const vis = inP > 0 && outP < 1;
    pr.el.style.visibility = vis ? '' : 'hidden';
    if (!vis) return;
    pr.lines.forEach((l, li) => {
      const d = li * 0.09;
      const ai = io(seg(inP, d, d + 0.62));
      const ao = io(seg(outP, d, d + 0.62));
      const en = still ? 1 : out4(clamp((s0 - 0.45 - li * 0.09) / 1.3));
      l.style.transform = `translate3d(0,${fx((1 - ai) * 112 - ao * 112 + (1 - en) * 112)}%,0)`;
    });
  });
  const on = Math.floor(pos + 0.5);
  ticks.forEach((tk, j) => tk.style.setProperty('--k', `${j <= on ? 1 : 0}`));
}

function capsFrame(Y: number, t: number, dt: number) {
  const s0 = since(3, t);
  capsShift = capsOver * sm(seg(Y, TL.caps.move, TL.caps.end - 0.4));
  capsIn.style.transform = capsShift ? `translate3d(0,${fx(-capsShift)}px,0)` : '';
  strs.forEach((s, i) => {
    // the strings sound one after another as the section arrives
    if (!autoPlucked[i] && s0 > 0.9 + i * 0.18 && !still) { autoPlucked[i] = true; pluck(s, 0.22 + i * 0.12, 12); }
    // pluck when the pointer crosses a line, whether the pointer or the page moved
    const ly = s.lineY - capsShift;
    const rel = px >= 0 ? py - ly : NaN;
    if (!Number.isNaN(rel) && !Number.isNaN(s.rel) && rel * s.rel < 0) {
      const x = (px - s.left) / s.w;
      const d = rel - s.rel;
      if (x > 0.01 && x < 0.99) pluck(s, x, clamp(Math.abs(d) * 1.1, 5, phone ? 18 : 28) * Math.sign(d));
    }
    s.rel = rel;
    // the line draws in from the left on arrival
    const draw = still ? 1 : io(clamp((s0 - 0.3 - i * 0.1) / 1.1));
    if (!s.awake && s.drawn === draw) return;
    let energy = 0;
    for (let n = 0; n < MODES; n++) {
      const om = 2 * Math.PI * 2.4 * (n + 1);
      const g = 2.2 + 0.9 * n;
      const c = Math.cos(om * dt), si = Math.sin(om * dt), dmp = Math.exp(-g * dt);
      const re = s.re[n], im = s.im[n];
      s.re[n] = (re * c - im * si) * dmp;
      s.im[n] = (re * si + im * c) * dmp;
      energy += Math.abs(s.re[n]) + Math.abs(s.im[n]);
    }
    const disp = (xf: number) => {
      let yv = 0;
      for (let n = 0; n < MODES; n++) yv += s.re[n] * Math.sin((n + 1) * Math.PI * xf);
      return yv;
    };
    const ctx = s.ctx, dpr = s.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, s.cv.width, s.cv.height);
    if (draw > 0.001) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const mid = s.cv.height / dpr / 2;
      const act = clamp(energy / 14);
      ctx.lineWidth = 1 + act * 0.6;
      ctx.strokeStyle = `rgba(${Math.round(lerp(11, 13, act))},${Math.round(lerp(34, 117, act))},${Math.round(lerp(25, 80, act))},${(0.32 + act * 0.6).toFixed(3)})`;
      ctx.beginPath();
      for (let q = 0; q <= 96; q++) {
        const xf = (q / 96) * draw;
        const yy = mid + disp(xf);
        if (q === 0) ctx.moveTo(0, yy); else ctx.lineTo(xf * s.w, yy);
      }
      ctx.stroke();
    }
    s.ls.forEach((l, li) => {
      const yv = disp(s.lx[li] / s.w) * 0.55;
      l.style.transform = Math.abs(yv) < 0.02 ? '' : `translate3d(0,${fx(yv)}px,0)`;
    });
    s.drawn = draw;
    if (energy < 0.02 && draw >= 1) {
      s.re.fill(0);
      s.im.fill(0);
      for (const l of s.ls) l.style.transform = '';
      s.awake = false;
    }
  });
}

function contactFrame(t: number) {
  const s0 = since(4, t);
  const e = still ? 1 : out(clamp(s0 / 2.2));
  const ts = t / 1000;
  if (px >= 0) { cur[0] += (px - cur[0]) * 0.07; cur[1] += (py - cur[1]) * 0.07; }
  w2 += ((px >= 0 && pointerOn ? 1 : 0) - w2) * 0.04;
  endRings.render({ s1: ctC, s2: cur, w2, t: still ? 0 : t * 0.0009, reach: e * Math.hypot(L.vw, L.vh) + 20 });
  // the wordmark rises letter by letter, keeps a slow wave and lifts under the cursor
  const near = py > ewTop - 80;
  ewLetters.forEach((l, i) => {
    const dx = (ewX[i] - px) / (L.vw * 0.09);
    const tg = near && px >= 0 ? -L.vw * 0.018 * Math.exp(-dx * dx) : 0;
    ewOff[i] += (tg - ewOff[i]) * 0.1;
    const rise = still ? 1 : out4(clamp((s0 - 0.3 - i * 0.06) / 1.4));
    const wave = still ? 0 : Math.sin(ts * 1.2 - i * 0.6) * L.vw * 0.003;
    l.style.transform = `translate3d(0,${fx(ewOff[i] + wave + (1 - rise) * L.vw * 0.12)}px,0)`;
  });
}

// ---------- the loop ----------
let stage = -1;
let lastT = 0;
let lastY = -1;
let navInk = false;
let navHidden = false;
let uploadTick = 0;
const stagesEl = $('.stages');
function setStage(s: number, t: number) {
  if (s === stage) return;
  stage = s;
  // behind a page that sinks back is more of its own ground, not a frame of another colour
  stagesEl.style.background = GROUND[s];
  stageEls.forEach((el, k) => {
    // a stage we have gone back before replays its entrance next time
    if (k > s && actT[k]) {
      actT[k] = 0;
      el.classList.remove('in');
      if (k === 3) autoPlucked.fill(false);
      if (k === 1) arrivalPulse = false;
    }
  });
  if (!actT[s]) {
    actT[s] = t;
    requestAnimationFrame(() => { if (actT[s]) stageEls[s].classList.add('in'); });
  }
}
function frame(t: number) {
  lenis?.raf(t);
  const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 1 / 60;
  lastT = t;
  const y = lenis ? lenis.animatedScroll : scrollY;
  const Y = y / L.vh;
  // one picture upload every few frames, never in a burst
  if (texQueue.length && ++uploadTick % 4 === 0) { const j = texQueue.shift()!; wgl.upload(j, texImgs[j]); }
  // on a stage, or rippling from one to the next
  let s = 4, k = -1, p = 0;
  for (let i = 0; i < 4; i++) {
    if (Y < TL.tr[i][0]) { s = i; break; }
    if (Y < TL.tr[i][1]) { s = i; k = i; p = seg(Y, TL.tr[i][0], TL.tr[i][1]); break; }
  }
  setStage(s, t);
  stageEls.forEach((el, i) => {
    const vis = i === s ? '' : 'hidden';
    if (el.style.visibility !== vis) el.style.visibility = vis;
    // the outgoing page sinks back a little under the ripple
    const sc = i === k ? 1 - 0.05 * io(p) : 1;
    if (sc !== outScale[i]) { outScale[i] = sc; el.style.transform = sc === 1 ? '' : `scale(${sc.toFixed(4)})`; }
  });
  ripple.render(k >= 0 ? p : 0, GROUND[k + 1], RIM[k + 1]);
  if (s === 0) heroFrame(Y, t);
  else if (s === 1) apFrame(Y, t);
  else if (s === 2) workFrame(Y, t);
  else if (s === 3) capsFrame(Y, t, dt);
  else contactFrame(t);
  // nav and cursor take the colour of the ground under them
  const ground = k >= 0 && p > 0.8 ? k + 1 : s;
  if (INK[ground] !== navInk) { navInk = INK[ground]; nav.classList.toggle('ink', navInk); cursor.classList.toggle('ink', navInk); }
  const hide = Y > 0.3 && y > lastY + 0.5 ? true : y < lastY - 2 || Y < 0.3 ? false : navHidden;
  if (hide !== navHidden) { nav.classList.toggle('away', hide); navHidden = hide; }
  // cursor: the dot is exact, the ring trails
  if (pointerOn) {
    crx += (px - crx) * 0.2;
    cry += (py - cry) * 0.2;
    cDot.style.transform = `translate3d(${fx(px)}px,${fx(py)}px,0)`;
    cRing.style.transform = `translate3d(${fx(crx)}px,${fx(cry)}px,0) scale(${big ? 1.6 : 1})`;
  }
  lastY = y;
  requestAnimationFrame(frame);
}

// ---------- start ----------
measure();
addEventListener('resize', () => measure());
const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
Promise.race([
  Promise.all([shellImg.decode().catch(() => {}), fonts]),
  new Promise((r) => setTimeout(r, 2400)),
]).then(() => {
  measure();
  requestAnimationFrame(frame);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    void document.body.offsetWidth;
    document.body.classList.remove('boot');
    document.body.classList.add('ready');
    stageEls[0].classList.add('in');
    introStart = performance.now();
    setTimeout(() => { hwSettled = true; for (const l of hwLetters) l.style.transition = 'none'; }, 2600);
    // what comes later, one thing at a time
    setTimeout(() => {
      disc.load(small ? 512 : 1024).then(() => { for (let j = 0; j < 4; j++) loadTex(j); }).catch(() => {});
    }, 1700);
  }));
});
fonts.then(() => measure());
addEventListener('load', () => measure());

if (import.meta.hot) {
  // other sessions edit files in this repo; don't let their reloads reset this page
  import.meta.hot.on('vite:beforeFullReload', (p: { triggeredBy?: string }) =>
    p.triggeredBy && !p.triggeredBy.includes('/resonance/') ? new Promise(() => {}) : undefined);
}
