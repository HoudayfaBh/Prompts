import './style.css';
import Lenis from 'lenis';
import art from './art.json';
import { Stage, type Rect, type Tex } from './gl';
import { programs } from './shaders';

const $ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as E;
const $$ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as E[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lin = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeIn = (x: number) => x * x * x;
const back = (x: number) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (k: string) => `${base}underground/${k}${lite ? '-s' : ''}.webp`;

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]underground|public[\\/]underground)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/underground/');
  if (!mine) return new Promise<void>(() => {});
});

history.scrollRestoration = 'manual';

// ---------------------------------------------------------------- inks
const INK = [0.047, 0.047, 0.051];
const PAPER = [0.953, 0.937, 0.898];
const YEL = [0.965, 0.773, 0];
const PET = [0.024, 0.098, 0.125];      // the black of the platform leans petrol
const PETROL = [0.075, 0.286, 0.345];
const css = (c: number[]) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;

// ---------------------------------------------------------------- stage and pictures
const st = new Stage($<HTMLCanvasElement>('#gl'), lite ? 1.5 : 2);
const P = programs(st);
st.globals.uInk = INK; st.globals.uPaper = PAPER; st.globals.uYellow = YEL; st.globals.uTime = 0;

const NAMES = ['well', 'city', 'man', 'steps', 'walker', 'shoe', 'hand', 'face', 'platform', 'train', 'front', 'waiting', 'eyes', 'work', 'parka', 'squat', 'vest', 'exit', 'climb'] as const;
type Name = typeof NAMES[number];
// the two plain pages are a long way down: their pictures come in once the first screen is up
const LATER = ['w-work-f', 'w-parka-f', 'w-coach-f', 'w-vest-f', 'w-work-b', 'w-parka-b', 'w-coach-b', 'w-vest-b', 'x-print', 'x-snap', 'x-hood', 'x-cargo', 'x-label', 'x-quilt'] as const;
type Late = typeof LATER[number];
const A = art as unknown as Record<Name | Late, { w: number; h: number }> & { opening: { x0: number; x1: number; y0: number; y1: number }; stepsN: number };
const T = {} as Record<Name, Tex>;
const T2: Partial<Record<Late, Tex>> = {};
async function later() {
  const jobs = LATER.map((k) => fetch(src(k)).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).catch(() => null));
  for (let i = 0; i < LATER.length; i++) {
    const bm = await jobs[i];
    if (bm) { T2[LATER[i]] = st.tex(bm); bm.close(); }
    await new Promise(requestAnimationFrame);      // one upload a frame, so a scroll in progress never stalls
  }
}
const veilBar = $('.veil-bar');
let loaded = 0;
async function picture(k: Name) {
  const bm = await createImageBitmap(await (await fetch(src(k))).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  veilBar.style.setProperty('--p', String(++loaded / NAMES.length));
  return bm;
}

// ---------------------------------------------------------------- lettering drawn on canvases
type Label = Tex & { cw: number; ch: number };
const DELA = '"Dela Gothic One", sans-serif';
const labels: Label[] = [];
function label(text: string, o: { size: number; fill: string; stroke?: string; sw?: number; outer?: string; ow?: number; track?: number; knock?: { color: string; px: number; py: number }; vertical?: boolean }): Label {
  const d = Math.min(devicePixelRatio || 1, 2);
  const c = document.createElement('canvas');
  const x = c.getContext('2d')!;
  const font = `${o.size}px ${DELA}`;
  const track = (o.track ?? 0) * o.size;
  x.font = font;
  (x as unknown as { letterSpacing: string }).letterSpacing = `${track}px`;
  const chars = o.vertical ? [...text] : [text];
  const ms = chars.map((s) => x.measureText(s));
  const asc = Math.max(...ms.map((m) => m.actualBoundingBoxAscent)), desc = Math.max(...ms.map((m) => m.actualBoundingBoxDescent));
  const pad = Math.ceil((o.sw ?? 0) + (o.ow ?? 0) + 2);
  const kx = o.knock?.px ?? 0, ky = o.knock?.py ?? 0;
  const lineH = o.size * 1.02;
  const tw = o.vertical ? Math.max(...ms.map((m) => m.width)) : ms[0].width - track;
  const th = o.vertical ? lineH * (chars.length - 1) + asc + desc : asc + desc;
  const cw = Math.ceil(tw + 2 * pad + 2 * kx), ch = Math.ceil(th + 2 * pad + 2 * ky);
  c.width = Math.ceil(cw * d); c.height = Math.ceil(ch * d);
  x.scale(d, d);
  x.font = font;
  (x as unknown as { letterSpacing: string }).letterSpacing = `${track}px`;
  x.textBaseline = 'alphabetic';
  x.lineJoin = 'round';
  const each = (fn: (s: string, px: number, py: number) => void) => chars.forEach((s, i) => {
    const px = o.vertical ? pad + kx + (tw - ms[i].width) / 2 : pad + kx;
    fn(s, px, pad + ky + asc + (o.vertical ? i * lineH : 0));
  });
  if (o.knock) {
    x.fillStyle = o.knock.color;
    x.fillRect(0, 0, cw, ch);
    x.globalCompositeOperation = 'destination-out';
    x.fillStyle = '#000';
    each((s, px, py) => x.fillText(s, px, py));
  } else {
    if (o.outer) { x.strokeStyle = o.outer; x.lineWidth = ((o.sw ?? 0) + (o.ow ?? 0)) * 2; each((s, px, py) => x.strokeText(s, px, py)); }
    if (o.stroke) { x.strokeStyle = o.stroke; x.lineWidth = (o.sw ?? 0) * 2; each((s, px, py) => x.strokeText(s, px, py)); }
    x.fillStyle = o.fill;
    each((s, px, py) => x.fillText(s, px, py));
  }
  const t = st.tex(c) as Label;
  t.cw = cw; t.ch = ch;
  labels.push(t);
  return t;
}
/** The font size at which a line is exactly this wide. */
function fit(text: string, width: number, track = 0) {
  const x = document.createElement('canvas').getContext('2d')!;
  x.font = `100px ${DELA}`;
  (x as unknown as { letterSpacing: string }).letterSpacing = `${track * 100}px`;
  return (width / (x.measureText(text).width - track * 100)) * 100;
}

// ---------------------------------------------------------------- layout
const secs = { street: $('#street'), descent: $('#descent'), platform: $('#platform'), crew: $('#uniform'), wear: $('#wear'), close: $('#close'), exit: $('#exit') };
type Key = keyof typeof secs;
const KEYS = Object.keys(secs) as Key[];
// a staged scene is as long as its scroll needs; the two plain pages are as long as what is on them
const STAGED: Key[] = ['street', 'descent', 'platform', 'crew', 'exit'];
const top = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<Key, number>;
const high = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<Key, number>;
/** A box the page lays out and the canvas draws into: where it is in the document. */
type Box = { el: HTMLElement; x: number; y: number; w: number; h: number };
const boxes: Box[] = [];
const boxOf = (el: HTMLElement): Box => { const b = { el, x: 0, y: 0, w: 0, h: 0 }; boxes.push(b); return b; };
function measure() {
  KEYS.forEach((k) => { top[k] = secs[k].offsetTop; if (!STAGED.includes(k)) high[k] = secs[k].offsetHeight; });
  const sy = window.scrollY;
  for (const b of boxes) { const r = b.el.getBoundingClientRect(); b.x = r.left; b.y = r.top + sy; b.w = r.width; b.h = r.height; }
}
let W = innerWidth, H = innerHeight;
let PW = 0, PH = 0, stepsW = 0, tileH = 0, stepPx = 0, BR = 0, SL = 0;
let narrow = false;
let lastW = 0;

const PIECES = [['WORK', 'JACKET'], ['SHELL', 'PARKA'], ['COACH', 'JACKET'], ['DOWN', 'VEST']];
const L = {} as {
  wm: Label; chi: Label; ka: Label; tap: Label; scuff: Label; grip: Label; rumble: Label; clack: Label; sign: Label;
  rest: Label[]; names: Label[][]; out: Label;
};
// the blank name board that hangs over the platform, in the plate's own pixels
const SIGN = { x: 1408 / 2560, y: 256 / 1440, w: 495, h: 105 };

/** The station name board: this level, and the levels either side of it. */
function signLabel(): Label {
  const d = 2, c = document.createElement('canvas');
  c.width = SIGN.w * d; c.height = SIGN.h * d;
  const x = c.getContext('2d')!;
  x.scale(d, d);
  const k = css(PET), ls = x as unknown as { letterSpacing: string };
  x.fillStyle = css(YEL); x.fillRect(3, 9, 86, 86);
  x.strokeStyle = k; x.lineWidth = 4; x.strokeRect(5, 11, 82, 82);
  x.fillStyle = k; x.textBaseline = 'alphabetic';
  x.font = `38px ${DELA}`; x.textAlign = 'center'; x.fillText('B2', 46, 66);
  x.textAlign = 'left';
  x.font = `57px ${DELA}`; x.fillText('黄色い線', 104, 59);
  x.font = `18px ${DELA}`; ls.letterSpacing = '1.4px'; x.fillText('THE YELLOW LINE', 106, 90);
  ls.letterSpacing = '0px';
  x.fillRect(371, 11, 3, 82);
  x.font = `21px ${DELA}`;
  x.fillText('↑ 降りる', 387, 43); x.fillText('↓ 制服', 387, 84);
  const t = st.tex(c) as Label;
  t.cw = SIGN.w; t.ch = SIGN.h;
  labels.push(t);
  return t;
}

function layout() {
  const w = innerWidth;
  if (touch && w === lastW) return;       // the URL bar hiding must not rebuild the page
  lastW = w;
  // the picture is as tall as the screen with the phone's address bar hidden: draw it for its own height
  W = w; H = st.canvas.clientHeight;
  narrow = W < 760;
  st.resize(W, H);
  PW = Math.max(W, H * 1.55) * 1.03;
  PH = PW * A.well.h / A.well.w;
  stepsW = Math.max(W, 1000);
  tileH = stepsW * A.steps.h / A.steps.w;
  stepPx = tileH / A.stepsN;
  BR = Math.round(H * 0.82);
  SL = Math.round((3.25 * H) / stepPx) * stepPx;
  high.street = Math.round(PH);
  high.descent = Math.round(BR + SL);
  high.platform = Math.round(H * 3.6);
  high.crew = Math.round(H * 2.5);
  high.exit = Math.round(H * 2.0);
  STAGED.forEach((k) => (secs[k].style.height = `${high[k]}px`));
  secs.crew.style.marginTop = `${-H}px`;
  document.documentElement.style.setProperty('--vh', `${H}px`);
  document.documentElement.style.setProperty('--bridge', `${BR}px`);
  measure();

  // lettering
  for (const l of labels.splice(0)) st.gl.deleteTexture(l.t);
  const y = css(YEL), k = css(INK), p = css(PAPER);
  const wmW = W * (narrow ? 0.92 : 0.94);
  const wmSize = fit('UNDERGROUND', wmW, -0.01);
  L.wm = label('UNDERGROUND', { size: wmSize, fill: y, stroke: k, sw: wmSize * 0.032, track: -0.01 });
  const kanji = Math.min(H * 0.5, W * 0.22);
  L.chi = label('地', { size: kanji, fill: y });
  L.ka = label('下', { size: kanji, fill: y });
  const s1 = Math.max(30, H * 0.062);
  L.tap = label('タッ', { size: s1, fill: y, stroke: k, sw: s1 * 0.09 });
  L.scuff = label('ザッ', { size: s1 * 1.5, fill: k, stroke: p, sw: s1 * 0.1 });
  L.grip = label('スッ', { size: s1 * 1.3, fill: k, stroke: p, sw: s1 * 0.1 });
  L.rumble = label('ゴゴゴゴ', { size: Math.max(44, W * 0.05), fill: p, stroke: k, sw: 6 });
  L.clack = label('ガタンゴトン', { size: Math.max(54, W * 0.07), fill: y, stroke: k, sw: 9, outer: p, ow: 5 });
  L.sign = signLabel();
  // the masthead: one line across a wide page, two on a phone
  const size2 = narrow ? Math.min(fit('JACKET', W * 0.9, -0.015), H * 0.3) : Math.min(fit('COACH JACKET', W * 0.92, -0.015), H * 0.26);
  const mk = (s: string) => label(s, { size: size2, fill: k, track: -0.015 });
  L.rest = narrow ? [mk('UNI'), mk('FORM')] : [mk('UNIFORM 01')];
  L.names = PIECES.map(([a, b]) => (narrow ? [mk(a), mk(b)] : [mk(`${a} ${b}`)]));
  L.out = label('UNDERGROUND', { size: fit('UNDERGROUND', W * 0.94, -0.01), fill: k, track: -0.01 });
  // the exit sign hangs from the name
  const sign = $('.sign');
  sign.style.setProperty('--hang', `${Math.max(20, sign.offsetTop - H * (narrow ? 0.13 : 0.115) - L.out.ch * 0.5)}px`);
}

// ---------------------------------------------------------------- pointer
let mx = 0, my = 0, pmx = 0, pmy = 0, ptx = -1e4, pty = -1e4;
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  ptx = e.clientX; pty = e.clientY;
  mx = (e.clientX / W) * 2 - 1; my = (e.clientY / H) * 2 - 1;
});
document.documentElement.addEventListener('pointerleave', () => { ptx = pty = -1e4; });
const inside = (r: Rect, x: number, y: number) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3];

// ---------------------------------------------------------------- scroll
const lenis = new Lenis({ lerp: lite || still ? 1 : 0.1, smoothWheel: !lite && !still });
let scroll = 0, vel = 0;
/** The screen position of a section's pinned stage and how far through its pin we are. */
function pin(k: Key) {
  const s = scroll - top[k], len = high[k] - H;
  return { s, p: clamp(s / len), y0: s < 0 ? -s : s > len ? len - s : 0 };
}

let t = 0, t0 = -1;
// the cursor carries a light into the dark parts of the page; it is off until the hand first moves
let lampX = 0, lampY = 0, lampK = 0;
const lamp = () => [lampX, lampY, Math.max(W, H) * 0.3, lampK];

// ---------------------------------------------------------------- 01 street
function street() {
  const y = top.street - scroll;
  if (y + PH < -40) return;
  const s = -y;
  const iv = t0 < 0 ? 0 : still ? 1 : clamp((t - t0 - 0.05) / 1.25);
  const px = (W - PW) / 2 - pmx * 13, py = y - pmy * 6;
  const O = A.opening;
  const ox = px + O.x0 * PW, oy = py + O.y0 * PH, ow = (O.x1 - O.x0) * PW, oh = (O.y1 - O.y0) * PH;

  // through the opening: the city, further away, lags behind the frame
  st.scissor([ox - 3, oy - 3, ow + 6, oh + 6]);
  st.fill([ox - 3, oy - 3, ow + 6, oh + 6], [...PAPER, 1]);
  const cw = ow * 2.2, ch = cw * A.city.h / A.city.w;
  st.draw(P.ink, [ox + ow / 2 - cw * 0.5 + pmx * 40, oy + oh / 2 - ch * 0.49 + s * 0.2 + pmy * 18, cw, ch], { uMap: T.city, uOpaque: 1, uLift: 0.12 });
  const mh = oh * 0.9, mw = mh * A.man.w / A.man.h;
  st.draw(P.ink, [ox + ow / 2 - mw / 2 + pmx * 7, oy + oh * 0.992 - mh + s * 0.015, mw, mh], { uMap: T.man });
  st.scissor(null);

  // the stairwell around it
  const rev = iv >= 1 ? 99 : 0.2 + easeOut(iv) * 1.35;
  st.draw(P.ink, [px, py, PW, PH], {
    uMap: T.well, uBand: [-1e6, -1e6 + 1, y + PH * 0.86, y + PH * 0.995], uBandKeep: 1,
    uSpot: [W / 2, oy + oh * 0.55, PW * (touch ? 0.2 : 0.15), PW * (touch ? 0.6 : 0.5)], uSpotK: touch ? 0.78 : 0.9, uLamp: lamp(),
    uRev: [0.5, (O.y0 + O.y1) / 2, rev, 0.3],
  });

  // 地 | man | 下: the two characters of "underground" hang on the walls either side of him
  const ka = easeOut(lin(iv, 0.35, 0.9));
  const gap = ow * 0.5 + (narrow ? 4 : PW * 0.03);
  const ky = oy + oh * 0.5 - L.chi.ch * 0.5 + (1 - ka) * 30 + s * 0.06;
  if (!narrow) {
    st.draw(P.mask, [W / 2 - gap - L.chi.cw - pmx * 26, ky - pmy * 10, L.chi.cw, L.chi.ch], { uMap: L.chi, uColor: [...YEL, ka] });
    st.draw(P.mask, [W / 2 + gap - pmx * 26, ky - pmy * 10, L.ka.cw, L.ka.ch], { uMap: L.ka, uColor: [...YEL, ka] });
  }
  // the wordmark lies across the stairs
  const wa = easeOut(lin(iv, 0.5, 1));
  const wy = y + Math.min(H * 0.985, PH * 0.74) - L.wm.ch - (narrow ? H * 0.16 : H * 0.035) + (1 - wa) * 40 - s * 0.1;
  st.draw(P.rgba, [(W - L.wm.cw) / 2 - pmx * 36, wy - pmy * 12, L.wm.cw, L.wm.ch], { uMap: L.wm, uAlpha: wa });
}

// ---------------------------------------------------------------- 02 descent
type Inset = { key: 'shoe' | 'face' | 'hand'; x: number; w: number; ar: number; at: number; v: number; rot: number; hov: number; box: Rect };
const insets: Inset[] = [
  { key: 'shoe', x: 0.055, w: 0.3, ar: 1.5, at: 1.0, v: 1.22, rot: -0.035, hov: 0, box: [0, 0, 0, 0] },
  { key: 'face', x: 0.69, w: 0.25, ar: 0.88, at: 1.72, v: 1.36, rot: 0.04, hov: 0, box: [0, 0, 0, 0] },
  { key: 'hand', x: 0.045, w: 0.33, ar: 1.5, at: 2.55, v: 1.26, rot: 0.028, hov: 0, box: [0, 0, 0, 0] },
];
const taps: { x: number; y: number; born: number; side: number }[] = [];
let lastStep = -1;

function descent(dt: number) {
  const y = top.descent - scroll;
  if (y > H + 40 || y + high.descent < -H * 0.6) return;
  const s = -y;

  // out of the hero: its nosing strips go on, further apart, until they are the steps under our feet
  const s0 = PW * 0.03, k = stepPx - s0;
  const idx1 = (BR / k) * Math.log(1 + k / s0);
  if (y + BR > -10) st.draw(P.lines, [0, y, W, BR], { uS0: s0, uS1: stepPx, uW0: (0.27 * PW) / W, uTh: 0.15, uPhase: Math.ceil(idx1) - idx1 });

  // the walker: rides the page in, then holds the middle of the screen while the stairs run under him
  const stick = H * 0.5, wh = H * (narrow ? 0.5 : 0.62), ww = wh * A.walker.w / A.walker.h;
  const doc = BR + H * 0.72;
  const sA = doc - stick, sB = BR + SL - H * 0.5;
  const wy = s < sA ? y + doc : s < sB ? stick : stick - (s - sB);
  const walked = clamp((s - sA) / stepPx, 0, (sB - sA) / stepPx);
  const idx = Math.floor(walked), ph = walked - idx;

  // the stairs, seen from above, lit where he is
  const fy0 = y + BR, a = Math.max(fy0, -20), b = Math.min(fy0 + SL, H + 20);
  if (b > a) st.draw(P.ink, [(W - stepsW) / 2, a, stepsW, b - a], {
    uMap: T.steps, uOpaque: 1, uUv: [0, (a - fy0) / tileH, 1, (b - a) / tileH],
    uBand: [fy0 - 4, fy0 + stepPx * 1.6, 1e6, 1e6 + 1], uBandKeep: 1,
    uSpot: [W / 2, wy, H * 0.3, H * 0.88], uSpotK: 0.92, uLamp: lamp(),
  });

  if (wy > -wh && wy < H + wh) {
    const bob = Math.sin(ph * Math.PI);
    st.draw(P.blob, [W / 2 - ww * 0.5, wy + wh * 0.27, ww, wh * 0.24], { uColor: [...INK, 0.6], uSoft: 0.75 });
    st.draw(P.ink, [W / 2 - ww / 2, wy - wh / 2 - bob * H * 0.012, ww, wh], { uMap: T.walker, uUv: idx % 2 ? [1, 0, -1, 1] : [0, 0, 1, 1] });
    if (idx !== lastStep && lastStep >= 0 && s > sA && s < sB && taps.length < 6) taps.push({ x: W / 2 + (idx % 2 ? -1 : 1) * ww * 0.72, y: wy + wh * 0.28, born: t, side: idx % 2 ? -1 : 1 });
    lastStep = idx;
  }
  for (let i = taps.length - 1; i >= 0; i--) {
    const tp = taps[i], age = (t - tp.born) / 0.55;
    if (age >= 1) { taps.splice(i, 1); continue; }
    const sc = 0.6 + 0.5 * back(clamp(age * 2.2)), al = 1 - easeIn(age);
    tp.y -= vel * dt;
    st.draw(P.rgba, [tp.x - (L.tap.cw * sc) / 2, tp.y - (L.tap.ch * sc) / 2 - age * 14, L.tap.cw * sc, L.tap.ch * sc], { uMap: L.tap, uAlpha: al, uRot: tp.side * -0.2 });
  }

  // close-ups pass on either side, nearer to us than the stairs
  for (const it of insets) {
    const w = narrow ? W * (it.key === 'face' ? 0.42 : 0.54) : W * it.w, h = w / it.ar;
    const x = narrow ? (it.key === 'face' ? W * 0.54 : W * 0.04) : W * it.x;
    const cy = H / 2 + (BR + H * it.at - s - H / 2) * it.v;
    if (cy < -h || cy > H + h) { it.box = [0, 0, 0, 0]; it.hov = 0; continue; }
    const q = 1 - (cy + h / 2) / (H + h);
    it.box = [x, cy - h / 2, w, h];
    it.hov = damp(it.hov, inside(it.box, ptx, pty) ? 1 : 0, 7, dt);
    drawInset(it, q);
  }
}

function drawInset(it: Inset, q: number) {
  const hv = it.hov, e = ease(hv);
  const sc = 1 + 0.06 * e, rot = it.rot * (1 - e);
  const frameCol = PAPER.map((c, i) => mix(c, YEL[i], e));
  const [bx, by, bw, bh] = it.box;
  const w = bw * sc, h = bh * sc, x = bx - (w - bw) / 2, y = by - (h - bh) / 2;
  const m = Math.max(5, w * 0.018);
  const inner: Rect = [x + m, y + m, w - 2 * m, h - 2 * m];
  const piv = [x + w / 2, y + h / 2, 1];
  st.draw(P.panel, [x, y, w, h], { uFill: [...frameCol, 1], uLine: [...frameCol, 1], uBorder: 0, uRot: rot });
  st.clip(inner, rot);
  if (it.key === 'shoe') {
    st.fill(inner, [...PAPER, 1], rot);
    st.draw(P.streaks, inner, { uRot: rot, uPiv: piv, uAng: 0, uPitch: 6, uAmt: 0.45 + 0.3 * e, uSeed: 3, uLen: w * 0.7, uShift: q * 3 + t * (0.15 + 0.5 * e), uColor: [...INK, 0.85] });
    const land = easeOut(lin(q, 0.12, 0.42));
    const sw = w * 1.06, sh = sw * A.shoe.h / A.shoe.w;
    const stripY = y + h * 0.84;
    st.fill([x, stripY, w, h * 0.2], [...INK, 1], rot, piv);
    st.fill([x, stripY, w, h * 0.075], [...YEL, 1], rot, piv);
    st.draw(P.ink, [x + w * (0.02 - 0.06 * q) - e * w * 0.02, stripY - sh * 0.985 - (1 - land) * h * 0.16, sw, sh], { uMap: T.shoe, uRot: rot, uPiv: piv });
    st.unclip();
    const pop = lin(q, 0.36, 0.5), out = lin(q, 0.72, 0.86);
    if (pop > 0 && out < 1) {
      const k = (0.55 + 0.45 * back(pop)) * (1 + 0.1 * e);
      st.draw(P.rgba, [x + w * 0.74 - (L.scuff.cw * k) / 2, y + h * 0.3 - (L.scuff.ch * k) / 2, L.scuff.cw * k, L.scuff.ch * k], { uMap: L.scuff, uAlpha: 1 - out, uRot: -0.12 + rot });
    }
  } else if (it.key === 'face') {
    st.fill(inner, [...PETROL, 1], rot);
    st.draw(P.burst, inner, { uRot: rot, uPiv: piv, uC: [x + w * 0.42, y + h * 0.42], uN: 70, uInner: 0.1 + 0.03 * Math.sin(t * 2), uAmt: 0.5 + 0.3 * e, uSeed: Math.floor(t * 9) * 0.37, uWidth: 0.75, uColor: [...PAPER, 0.9] });
    const fw = w * (1.18 + 0.1 * q + 0.06 * e), fh = fw * A.face.h / A.face.w;
    st.draw(P.ink, [x + w * 0.5 - fw * 0.5, y + h * 1.02 - fh * (0.86 + 0.05 * q), fw, fh], { uMap: T.face, uRot: rot, uPiv: piv });
    st.unclip();
  } else {
    st.fill(inner, [...PAPER, 1], rot);
    const ang = Math.atan2(A.hand.h * 0.56, A.hand.w);
    st.draw(P.streaks, inner, { uRot: rot, uPiv: piv, uAng: ang, uPitch: 7, uAmt: 0.5 + 0.3 * e, uSeed: 8, uLen: w * 0.6, uShift: -q * 4 - t * (0.2 + 0.6 * e), uColor: [...INK, 0.8] });
    const hw = w * 1.12, hh = hw * A.hand.h / A.hand.w;
    const sl = (q - 0.5) * 0.2 + e * 0.02;
    st.draw(P.ink, [x - w * 0.06 + Math.cos(ang) * sl * w, y + h * 0.5 - hh * 0.5 + Math.sin(ang) * sl * w, hw, hh], { uMap: T.hand, uRot: rot, uPiv: piv });
    st.unclip();
    const pop = lin(q, 0.3, 0.44), out = lin(q, 0.7, 0.84);
    if (pop > 0 && out < 1) {
      const k = 0.55 + 0.45 * back(pop);
      st.draw(P.rgba, [x + w * 0.2 - (L.grip.cw * k) / 2, y + h * 0.2 - (L.grip.ch * k) / 2, L.grip.cw * k, L.grip.ch * k], { uMap: L.grip, uAlpha: 1 - out, uRot: 0.1 + rot });
    }
  }
  st.draw(P.panel, inner, { uFill: [0, 0, 0, 0], uLine: [...INK, 1], uBorder: Math.max(3, w * 0.008), uRot: rot });
}

// ---------------------------------------------------------------- 03 platform
let uF = 30, uFv = 0;
const VP = [0.4875, 0.578];
function trainAt(p: number) {
  if (p < 0.14) return 30;
  if (p < 0.5) return mix(30, 0.32, lin(p, 0.14, 0.5));
  return mix(0.32, -2.42, easeOut(lin(p, 0.5, 0.8)));
}

function platform(dt: number) {
  const { s, p, y0 } = pin('platform');
  const yTop = top.platform - scroll;
  if (yTop > H + 80 || s > high.platform) return;

  const zoom = 1.035 + 0.075 * ease(p);
  const sc = Math.max(W / A.platform.w, H / A.platform.h) * zoom;
  const pw = A.platform.w * sc, ph = A.platform.h * sc;
  let plx = W * (narrow ? 0.42 : 0.47) - pmx * 10 - VP[0] * pw;
  let ply = y0 + H * (0.6 - 0.035 * ease(p)) - pmy * 6 - VP[1] * ph;
  plx = Math.min(0, Math.max(W - pw, plx));
  ply = Math.min(y0, Math.max(y0 + H - ph, ply));
  const vx = plx + VP[0] * pw, vy = ply + VP[1] * ph;

  // the train: where it should be, where it is, how fast it is going
  const target = trainAt(p);
  const before = uF;
  uF = still ? target : damp(uF, target, 5.5, dt);
  uFv = damp(uFv, dt > 0 ? (before - uF) / dt : 0, 12, dt);
  const speed = Math.abs(uFv);
  const K = 0.0368 * pw;
  const rush = clamp(speed / 4) * lin(1 / Math.max(uF, 0.05), 0.2, 1.4) * (uF > -2.3 ? 1 : 0.4);

  st.scissor([0, y0, W, H]);
  const dxf = uF > 0 ? K / uF : 1e5;
  const faceL = vx - dxf * (1 + 2.85);
  const near = lin(dxf, 1.5, pw * 0.05);
  const flick = 0.85 + 0.15 * Math.sin(t * 37) * Math.sin(t * 5.3);
  // its headlights reach the platform before it does
  st.draw(P.ink, [plx, ply, pw, ph], {
    uMap: T.platform, uOpaque: 1, uInk: PET,
    uGlow: [vx - Math.min(dxf, pw * 0.2) * 1.2, vy + Math.min(dxf, pw * 0.2) * 0.2, pw * (0.1 + 0.5 * near), uF > 0 ? 0.42 * near * flick * lin(p, 0.14, 0.2) : 0],
  });
  if (!narrow) st.draw(P.rgba, [plx + SIGN.x * pw, ply + SIGN.y * ph, SIGN.w * sc, SIGN.h * sc], { uMap: L.sign });
  st.draw(P.train, [plx, ply, vx - plx, ph], {
    uSide: T.train, uFront: T.front, uVP: [vx, vy], uK: K, uF: uF, uInk: PET,
    uSlopeT: 1.18, uSlopeB: 1.39, uBlur: clamp(speed * 0.022, 0, 0.3), uFaceT: 1.18, uFaceB: 2.45, uDim: pw * 0.1,
  });
  if (uF > 0 && dxf < W * 2) {
    const fh = dxf * (1.18 + 2.45), fyTop = vy - dxf * 1.18;
    for (const fx of [0.157, 0.843]) {
      const gx = faceL + fx * dxf * 2.85, gy = fyTop + 0.589 * fh;
      const r = Math.max(6, dxf * 1.5) * flick;
      st.draw(P.blob, [gx - r, gy - r, 2 * r, 2 * r], { uColor: [...PAPER, 0.55 * lin(p, 0.14, 0.2)], uSoft: 1 });
      st.draw(P.blob, [gx - r * 0.28, gy - r * 0.28, r * 0.56, r * 0.56], { uColor: [...PAPER, lin(p, 0.14, 0.2)], uSoft: 0.5 });
    }
  }
  // speed lines pulled out of the tunnel mouth
  if (rush > 0.02 && !still) st.draw(P.burst, [0, y0, vx, H], { uC: [vx, vy], uN: 150, uInner: 0.06, uAmt: 0.42 * rush, uSeed: Math.floor(t * 14) * 0.61, uWidth: 0.5, uColor: [...PAPER, 0.9] });

  // he waits behind the line and does not move: the train is the only thing that does
  const mh = H * (narrow ? 0.9 : 1.2), mw = mh * A.waiting.w / A.waiting.h;
  const mX = W * (narrow ? 0.5 : 0.585) - pmx * 22 + (zoom - 1.035) * W * 0.9;
  st.draw(P.ink, [mX, y0 + H * (narrow ? 0.3 : 0.2) - pmy * 9 + (zoom - 1.035) * H * 0.6, mw, mh], { uMap: T.waiting, uInk: PET });

  // lettering for the noise
  if (p > 0.17 && p < 0.47) {
    const k = (0.4 + 0.6 * back(lin(p, 0.17, 0.2))) * (0.55 + 0.7 * lin(p, 0.17, 0.46)), sh = still ? 0 : 3;
    st.draw(P.rgba, [vx - W * 0.035 - L.rumble.cw * k + Math.sin(t * 43) * sh, vy - H * 0.17 - L.rumble.ch * k + Math.cos(t * 51) * sh, L.rumble.cw * k, L.rumble.ch * k], { uMap: L.rumble, uWipe: lin(p, 0.41, 0.47), uRot: -0.06 });
  }
  if (p > 0.5 && p < 0.86) {
    const k = (0.5 + 0.5 * back(lin(p, 0.5, 0.56))) * (narrow ? 0.8 : 1), sh = still ? 0 : 4 * rush;
    st.draw(P.rgba, [W * (narrow ? 0.03 : 0.045) + Math.sin(t * 47) * sh, y0 + H * 0.13 + Math.cos(t * 39) * sh, L.clack.cw * k, L.clack.ch * k], { uMap: L.clack, uWipe: lin(p, 0.74, 0.84), uRot: -0.07, uSkew: [-0.12, 0] });
  }

  // his eyes, in a slit of a panel, lit by the windows going past
  const ey = lin(p, 0.4, 0.57);
  if (ey > 0) {
    const ew = Math.min(W * (narrow ? 0.92 : 0.5), 860), eh = ew / 3.3;
    const ex = narrow ? W * 0.04 : W * 0.06, eyy = y0 + mix(H * 1.04, H * (narrow ? 0.7 : 0.6), easeOut(ey));
    const m = 6, inner: Rect = [ex + m, eyy + m, ew - 2 * m, eh - 2 * m];
    st.draw(P.panel, [ex, eyy, ew, eh], { uFill: [...PAPER, 1], uLine: [...PAPER, 1], uBorder: 0, uRot: -0.012 });
    st.clip(inner, -0.012);
    const iw = inner[2] * (1.1 + 0.08 * lin(p, 0.4, 0.84)), ih = iw * A.eyes.h / A.eyes.w;
    const strobe = still ? 0 : clamp(rush * 1.4) * (0.5 + 0.5 * Math.sign(Math.sin(t * 46)));
    st.draw(P.ink, [inner[0] + inner[2] / 2 - iw * 0.5, inner[1] + inner[3] / 2 - ih * 0.56, iw, ih], { uMap: T.eyes, uOpaque: 1, uRot: -0.012, uLift: strobe * 0.16, uGain: 1 - strobe * 0.1 });
    st.unclip();
    st.draw(P.panel, inner, { uFill: [0, 0, 0, 0], uLine: [...INK, 1], uBorder: 4, uRot: -0.012 });
  }

  // the yellow line takes the page: dots that grow from the bottom until they are one colour
  const fl = lin(p, 0.84, 1);
  if (fl > 0) st.draw(P.dots, [0, y0, W, H], { uCell: Math.max(18, W * 0.022), uEdge: y0 + mix(H * 1.02, -H * 0.62, fl), uSpan: H * 0.6, uDir: 1, uCol: YEL });
  st.scissor(null);

  // the foot of the stairs: a row of tactile paving is the top edge of this floor
  const bandH = Math.max(54, W * 0.058);
  if (yTop > -bandH) st.draw(P.domes, [0, yTop - bandH * 0.5, W, bandH], { uCell: bandH / 3 });
}

// ---------------------------------------------------------------- 04 the uniform
const crew: { key: Name; cx: number; hF: number; at: number; f: number; sil: number; box: Rect }[] = [
  { key: 'work', cx: 0.175, hF: 0.73, at: 0.0, f: 0, sil: 0, box: [0, 0, 0, 0] },
  { key: 'parka', cx: 0.385, hF: 0.81, at: 0.07, f: 0, sil: 0, box: [0, 0, 0, 0] },
  { key: 'squat', cx: 0.63, hF: 0.5, at: 0.2, f: 0, sil: 0, box: [0, 0, 0, 0] },
  { key: 'vest', cx: 0.85, hF: 0.755, at: 0.13, f: 0, sil: 0, box: [0, 0, 0, 0] },
];
let pick = -1, shown = -1, roll = 1, prev = -1;
const pieceEls = $$<HTMLLIElement>('.pieces li');
pieceEls.forEach((el, i) => {
  el.addEventListener('pointerenter', () => { if (!touch) listPick = i; });
  el.addEventListener('pointerleave', () => { if (!touch) listPick = -1; });
  el.addEventListener('click', () => { tapPick = tapPick === i ? -1 : i; });
});
let listPick = -1, tapPick = -1, crewRise = 0;
const tagX = [-1, -1, -1, -1];
addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  const hit = crew.findIndex((c) => inside(c.box, e.clientX, e.clientY));
  if (hit >= 0 || !(e.target as Element).closest('.pieces')) tapPick = hit === tapPick ? -1 : hit;
});

function uniform(dt: number) {
  const { s, p, y0 } = pin('crew');
  if (s < -2 || s > high.crew) return;
  st.scissor([0, y0, W, H + 2]);
  st.fill([0, y0, W, H + 2], [...YEL, 1]);

  // who is the hand on?
  const ready = p > 0.5;
  let hit = -1;
  if (ready && !touch) for (let i = crew.length - 1; i >= 0; i--) { const b = crew[i].box; if (inside([b[0] + b[2] * 0.12, b[1], b[2] * 0.76, b[3]], ptx, pty)) { hit = i; break; } }
  pick = !ready ? -1 : listPick >= 0 ? listPick : touch ? tapPick : hit;
  if (pick !== shown) { prev = shown; shown = pick; roll = 0; pieceEls.forEach((el, i) => el.classList.toggle('on', i === pick)); }
  roll = still ? 1 : clamp(roll + dt / 0.42);

  // the masthead behind their heads: it rolls like a destination blind
  const rise = easeOut(lin(p, 0, 0.3));
  const nx = W * (narrow ? 0.05 : 0.04), ny = y0 + H * (narrow ? 0.2 : 0.115) + (1 - rise) * H * 0.95;
  const pair = (i: number) => (i < 0 ? L.rest : L.names[i]);
  const lh = L.rest[0].ch * 1.02, block = lh * L.rest.length;
  const r = ease(roll);
  st.scissor([0, Math.max(y0, ny - lh * 0.04), W, block * 1.06]);
  for (const [which, off] of [[prev, -r], [shown, 1 - r]] as const) {
    if (which === shown || roll < 1) pair(which).forEach((l, j) => st.draw(P.mask, [nx, ny + j * lh + off * block * 1.12, l.cw, l.ch], { uMap: l, uColor: [...INK, 1] }));
  }
  st.scissor([0, y0, W, H + 2]);
  crewRise = rise;

  // four men come up as cut black shapes, then the drawing develops inside them
  const any = pick >= 0;
  const order = [0, 1, 3, 2];
  for (const i of order) {
    const c = crew[i];
    const up = easeOut(lin(p, c.at, c.at + 0.3));
    const dev = lin(p, c.at + 0.2, c.at + 0.5);
    c.f = damp(c.f, pick === i ? 1 : 0, 8, dt);
    c.sil = damp(c.sil, any && pick !== i ? 1 : 0, 7, dt);
    const fh = H * c.hF * (narrow ? 0.66 : 1) * (1 + 0.045 * c.f), fw = fh * A[c.key].w / A[c.key].h;
    const cx = narrow ? W * (0.14 + 0.24 * i) : W * c.cx;
    const floor = y0 + H * (narrow ? 0.86 : 0.925);
    const fy = floor - fh + (1 - up) * H * 1.05 - c.f * H * 0.012;
    c.box = [cx - fw / 2, fy, fw, fh];
    if (!narrow && tagX[i] !== Math.round(cx)) pieceEls[i].style.left = `${(tagX[i] = Math.round(cx))}px`;
    st.draw(P.blob, [cx - fw * 0.55, floor - fh * 0.035 + (1 - up) * H * 1.05, fw * 1.1, fh * 0.07], { uColor: [...INK, 0.85], uSoft: 0.35 });
    st.draw(P.ink, c.box, { uMap: T[c.key], uDev: dev, uSil: c.sil });
  }
  st.scissor(null);
}

// ---------------------------------------------------------------- 05 four pieces
type Garment = 'work' | 'parka' | 'coach' | 'vest';
const FIT: Record<Garment, number> = { work: 0.97, parka: 1, coach: 0.95, vest: 0.94 };
const pieces = $$('.piece').map((el) => ({ el, k: el.dataset.k as Garment, frame: boxOf($('.frame', el)), turn: 0, hov: 0, on: false, held: false, focus: false }));
pieces.forEach((pc) => {
  const f = pc.frame.el;
  f.addEventListener('focus', () => { pc.focus = f.matches(':focus-visible'); });
  f.addEventListener('blur', () => { pc.focus = false; });
  f.addEventListener('click', () => { if (touch) pc.held = !pc.held; });
});

function wear(dt: number) {
  const y = top.wear - scroll, yEnd = top.close - scroll;
  const live = y < H + 4 && yEnd > -4;
  if (live) {
    // a sheet of paper, with a heavy rule where the yellow stops
    const a = Math.max(y, -4), b = Math.min(yEnd, H + 4);
    st.fill([0, a, W, b - a], [...PAPER, 1]);
    st.fill([0, y, W, 6], [...INK, 1]);
  }
  for (const pc of pieces) {
    const f = pc.frame, fy = f.y - scroll, x = f.x, w = f.w, h = f.h;
    // the hand on a piece turns it round on its hanger
    const on = pc.held || pc.focus || (live && !touch && inside([x, fy, w, h], ptx, pty));
    if (on !== pc.on) { pc.on = on; pc.el.classList.toggle('turned', on); }
    pc.turn = still ? +on : clamp(pc.turn + (on ? dt : -dt) / 0.45);
    pc.hov = damp(pc.hov, on ? 1 : 0, 16, dt);
    if (!live || fy > H + 30 || fy + h < -30 || w < 8) continue;
    // quick off the mark, so the first move of the hand already shows; the frame itself answers at once
    const e = 1 - (1 - pc.turn) * (1 - pc.turn);
    // the plate behind is further back than the frame: it lags as the page moves
    const drift = still ? 0 : (fy + h / 2 - H / 2) * -0.075;
    st.scissor([x, fy - 16, w, h + 16]);
    if (pc.k === 'work') st.fill([x + w * 0.17, fy + h * 0.21 + drift, w * 0.66, h], [...YEL, 1]);
    else if (pc.k === 'parka') { const d = w * 0.82; st.draw(P.blob, [x + w / 2 - d / 2, fy + h * 0.53 - d / 2 + drift, d, d], { uColor: [...YEL, 1], uSoft: 0.012 }); }
    else if (pc.k === 'coach') st.fill([x, fy + h * 0.35 + drift, w, h], [...PETROL, 1]);
    else st.fill([x, fy + h * 0.47 + drift, w, h * 0.31], [...YEL, 1]);
    // the top of the frame is the rail: the hanger hooks over it. Front, then the back printed over it through a screen of dots
    const tf = T2[`w-${pc.k}-f`], tb = T2[`w-${pc.k}-b`], ar = A[`w-${pc.k}-f`].w / A[`w-${pc.k}-f`].h;
    const gh = Math.min(h * 0.9, (w * 0.88) / ar) * FIT[pc.k], gw = gh * ar;
    const g: Rect = [x + w / 2 - gw / 2, fy - 5, gw, gh];
    if (tf && (e < 1 || !tb)) st.draw(P.ink, g, { uMap: tf });
    if (tb && e > 0) st.draw(P.ink, g, { uMap: tb, uScreen: e });
    st.scissor(null);
    st.draw(P.panel, [x, fy, w, h], { uFill: [0, 0, 0, 0], uLine: [...INK, 1], uBorder: 3.5 + 3.5 * pc.hov });
  }
}

// ---------------------------------------------------------------- 06 up close
const details = $$('.cut').map((el) => ({ el, k: `x-${el.dataset.k}` as Late, win: boxOf($('.win', el)), hov: 0, on: false }));

function close(dt: number) {
  const y = top.close - scroll, yEnd = top.exit - scroll, span = Math.round(H * 0.24);
  const live = y - span < H + 4 && yEnd > -4;
  // the paper ends in pen strokes: below them the page is black
  if (live && y > -4) st.draw(P.hatch, [0, y - span, W, span + 1], { uPitch: narrow ? 6 : 7, uCol: INK });
  for (const d of details) {
    const f = d.win, fy = f.y - scroll;
    const on = live && !touch && inside([f.x, fy, f.w, f.h], ptx, pty);
    if (on !== d.on) { d.on = on; d.el.classList.toggle('on', on); }
    d.hov = damp(d.hov, on ? 1 : 0, 8, dt);
    if (!live || fy > H + 30 || fy + f.h < -30 || f.w < 8) continue;
    const e = ease(d.hov), tx = T2[d.k];
    const m = Math.max(4, Math.min(f.w, f.h) * 0.016);
    st.fill([f.x, fy, f.w, f.h], [...PAPER.map((c, i) => mix(c, YEL[i], e)), 1]);
    const inner: Rect = [f.x + m, fy + m, f.w - 2 * m, f.h - 2 * m];
    st.scissor(inner);
    st.fill(inner, [...PAPER, 1]);
    if (tx) {
      // the picture is bigger than its window and further away: it lags as the page moves, and comes closer under the hand
      const sc = Math.max(inner[2] / tx.w, inner[3] / tx.h) * (1.14 + 0.07 * e), iw = tx.w * sc, ih = tx.h * sc;
      const q = still ? 0 : clamp((fy + f.h / 2 - H / 2) / (H / 2 + f.h / 2), -1, 1);
      st.draw(P.ink, [inner[0] + inner[2] / 2 - iw / 2, inner[1] + inner[3] / 2 - ih / 2 - q * (ih - inner[3]) * 0.45, iw, ih], { uMap: tx, uOpaque: 1 });
    }
    st.scissor(null);
    st.draw(P.panel, inner, { uFill: [0, 0, 0, 0], uLine: [...INK, 1], uBorder: 3 });
  }
}

// ---------------------------------------------------------------- 07 exit
function exit() {
  const { s, p, y0 } = pin('exit');
  const yTop = top.exit - scroll;
  if (yTop > H + H * 0.4) return;
  // paper comes up through the black as dots that close
  const span = H * 0.28;
  st.draw(P.dots, [0, yTop - span, W, span + 2], { uCell: Math.max(18, W * 0.022), uEdge: yTop - span, uSpan: span, uDir: 1, uCol: PAPER });
  st.scissor([0, Math.max(0, yTop), W, H * 3]);
  st.fill([0, yTop, W, high.exit], [...PAPER, 1]);

  const pw = Math.max(W, H * 1.5) * 1.03, ph = pw * A.exit.h / A.exit.w;
  const plx = (W - pw) / 2 - pmx * 9, ply = y0 + H * 1.0 - ph * 0.86 - pmy * 4 + (1 - ease(lin(s, -H, 0))) * H * 0.12;
  st.draw(P.ink, [plx, ply, pw, ph], { uMap: T.exit, uOpaque: 1, uTop: [0.13, 0.46] });

  // the name, in ink, on the daylight: part of the sheet, so it comes up with it
  st.draw(P.mask, [(W - L.out.cw) / 2, y0 + H * (narrow ? 0.13 : 0.115), L.out.cw, L.out.ch], { uMap: L.out, uColor: [...INK, 1] });

  // he climbs out in front of it, smaller with every step, into the white
  const cp = ease(lin(p, 0.0, 0.92));
  const ch = mix(H * 0.66, H * 0.3, cp), cw = ch * A.climb.w / A.climb.h;
  const feet = mix(y0 + H * 1.04, ply + ph * 0.5, cp);
  const steps = cp * 9;
  const bob = Math.abs(Math.sin(steps * Math.PI)) * ch * 0.014;
  st.draw(P.blob, [W / 2 - cw * 0.5 - pmx * 9, feet - ch * 0.03, cw, ch * 0.07], { uColor: [...INK, 0.5], uSoft: 0.6 });
  st.draw(P.ink, [W / 2 - cw / 2 - pmx * 9 + Math.sin(steps * Math.PI) * cw * 0.02, feet - ch - bob, cw, ch], { uMap: T.climb, uLift: lin(cp, 0.75, 1) * 0.12 });
  st.scissor(null);
}

// ---------------------------------------------------------------- frame
const body = document.body;
const chapP = $('.platform .chapter'), chapC = $('.crew .chapter'), piecesEl = $('.pieces');
let theme = '';
let last = 0;
function frame(now: number) {
  const f0 = timing ? performance.now() : 0;
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  if (!frozen) t = now / 1000;
  lenis.raf(now);
  const sc = lenis.scroll;
  vel = dt > 0 ? (sc - scroll) / dt : 0;
  scroll = sc;
  pmx = damp(pmx, mx, 4, dt); pmy = damp(pmy, my, 4, dt);
  const lit = !touch && ptx > -1e3;
  if (lit) { const k = lampK < 0.02 ? 1e3 : 10; lampX = damp(lampX, ptx, k, dt); lampY = damp(lampY, pty, k, dt); }
  lampK = damp(lampK, lit ? 1 : 0, 5, dt);
  st.globals.uTime = t;
  st.begin(INK[0], INK[1], INK[2]);
  street();
  descent(dt);
  platform(dt);
  uniform(dt);
  wear(dt);
  close(dt);
  exit();
  if (probe) { probe(); probe = null; }
  if (timing) { st.gl.readPixels(0, 0, 1, 1, st.gl.RGBA, st.gl.UNSIGNED_BYTE, one); times.push(performance.now() - f0); }

  // page furniture follows the scenes
  // nothing fades: captions leave upward, the way the page moves, and arrive from below
  const pp = pin('platform').p, pc = pin('crew'), mid = scroll + H * 0.06;
  chapP.style.transform = `translate3d(0,${Math.round(-easeIn(lin(pp, 0.16, 0.3)) * H * 0.45)}px,0)`;
  chapC.style.visibility = piecesEl.style.visibility = pc.s < 0 ? 'hidden' : 'visible';
  chapC.style.transform = `translate3d(0,${Math.round((1 - crewRise) * H * 0.95)}px,0)`;
  piecesEl.style.transform = `translate3d(0,${Math.round((1 - easeOut(lin(pc.p, 0.4, 0.6))) * 110)}px,0)`;
  piecesEl.style.pointerEvents = pc.p > 0.5 ? 'auto' : 'none';
  const th = mid >= top.exit ? 'on-paper' : mid >= top.close ? 'on-dark' : mid >= top.wear ? 'on-paper' : pc.s >= -H * 0.06 || pp > 0.985 ? 'on-yellow' : 'on-dark';
  if (th !== theme) { body.classList.remove('on-paper', 'on-yellow', 'on-dark'); body.classList.add(th); theme = th; }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- start
const marks = (k: string) => k === 'street' ? 0 : k === 'descent' ? top.descent : k === 'platform' ? top.platform + H * 0.2 : k === 'uniform' ? top.crew + (high.crew - H) * 0.8 : k === 'wear' ? top.wear - H * 0.02 : k === 'close' ? top.close - H * 0.1 : document.documentElement.scrollHeight;
$$<HTMLAnchorElement>('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  lenis.scrollTo(marks(a.dataset.go!), { duration: 2.2 });
}));
// the sign's destinations are stand-ins until the label has real ones
$$<HTMLAnchorElement>('.sign a').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));

let frozen = false;
let probe: (() => void) | null = null;
// with timing on, every frame waits for the GPU to finish, so its cost is the real one
let timing = false;
const times: number[] = [], one = new Uint8Array(4);
/** For checks by script: the canvas as drawn this frame, sampled on a coarse grid (0..255 luminance). */
const grid = (step = 24) => new Promise<number[]>((done) => {
  probe = () => {
    const gl = st.gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4), out: number[] = [];
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let y = h - 1 - (step >> 1); y >= 0; y -= step) for (let x = step >> 1; x < w; x += step) { const i = (y * w + x) * 4; out.push(Math.round(px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11)); }
    done(out);
  };
});
async function start() {
  const [bms] = await Promise.all([Promise.all(NAMES.map(picture)), document.fonts.load(`40px ${DELA}`, 'U地下ガ'), document.fonts.load('600 16px "Barlow Condensed"')]);
  NAMES.forEach((k, i) => (T[k] = st.tex(bms[i], { repeat: k === 'steps' || k === 'train' })));
  layout();
  addEventListener('resize', () => { layout(); lenis.resize(); });
  // the plain pages reflow on their own (a font arriving, a line wrapping): follow them
  let asked = false;
  const again = () => { if (asked) return; asked = true; requestAnimationFrame(() => { asked = false; measure(); }); };
  const ro = new ResizeObserver(again);
  ro.observe(secs.wear); ro.observe(secs.close);
  document.fonts.ready.then(again);
  lenis.scrollTo(0, { immediate: true, force: true });
  // draw every program once behind the veil so the first scroll has nothing to compile
  const keep = scroll;
  for (const k of ['descent', 'platform', 'crew', 'wear', 'close', 'exit'] as Key[]) { scroll = top[k] + H * 0.5; st.begin(0, 0, 0); descent(0.016); platform(0.016); uniform(0.016); wear(0); close(0); exit(); }
  scroll = keep; uF = 30; uFv = 0; taps.length = 0; lastStep = -1;
  st.gl.finish();
  requestAnimationFrame((now) => {
    last = now; t = now / 1000; t0 = t;
    body.classList.remove('loading');
    requestAnimationFrame(frame);
    setTimeout(later, 500);
  });
}
start().catch((err) => { console.error(err); body.classList.add('failed'); });

// for checking the page by script
Object.assign(window, {
  __ug: {
    go: (y: number) => lenis.scrollTo(y, { immediate: true, force: true }),
    top, high, marks,
    freeze: (at?: number) => { frozen = true; if (at !== undefined) t = at; }, thaw: () => { frozen = false; }, get y() { return scroll; },
    get H() { return H; }, get p() { return { platform: pin('platform').p, crew: pin('crew').p, exit: pin('exit').p }; },
    point: (x: number, y: number) => { ptx = x; pty = y; mx = (x / W) * 2 - 1; my = (y / H) * 2 - 1; },
    get draws() { return st.draws; },
    time: (on: boolean) => { timing = on; times.length = 0; }, times,
    glide: (y: number, s: number) => lenis.scrollTo(y, { duration: s, easing: (x: number) => x, force: true }),
    grid, get cols() { return Math.floor((st.gl.drawingBufferWidth - 12) / 24) + 1; },
    get late() { return Object.keys(T2).length; },
    get boxes() { return { pieces: pieces.map((p) => ({ ...p.frame, el: p.k, turn: p.turn })), details: details.map((d) => ({ ...d.win, el: d.k, hov: d.hov })) }; },
  },
});
