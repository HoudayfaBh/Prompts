// The stylesheet (and the type it brings) is linked from the page's head, not imported here: the first paint has
// to be the styled, still-hidden one, or there is nothing left for the arrival to reveal.
import artJson from './art.json';
import { euro, looks, two, type Look, type Piece } from './data';
import { Stage, type Tex } from './gl';

type Box = { x: number; y: number; w: number; h: number };
type Pose = { x: number; base: number; h: number };
type Spot = { c: number[]; box: number[] };
type Pixels = { w: number; h: number; d: Uint8ClampedArray };
const art = artJson as { margin: number; men: Record<string, { w: number; h: number; cx: number; fx: number; spots: Spot[] }>; pieces: Record<string, { w: number; h: number }> };

const $ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as E;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const lin = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const easeIO = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeOut4 = (x: number) => 1 - Math.pow(1 - x, 4);
const easeOut5 = (x: number) => 1 - Math.pow(1 - x, 5);
const smooth = (x: number) => x * x * (3 - 2 * x);
const easeIn = (x: number) => x * x;
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const url = (f: string) => `${base}uniform/${f}`;
const pace = still ? 0.02 : 1;

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]uniform|public[\\/]uniform)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/uniform/');
  if (!mine) return new Promise<void>(() => {});
});

/** A value that travels from where it is to a target in a set time. Linear: ease it where it is read. */
class Tween {
  v: number;
  private a: number;
  private b: number;
  private t = 1;
  private d = 1;
  constructor(v = 0) { this.v = this.a = this.b = v; }
  to(b: number, d: number) {
    if (b === this.b) return;
    this.a = this.v; this.b = b; this.t = 0;
    this.d = Math.max(d * pace * Math.abs(b - this.v), 1e-3);
  }
  jump(v: number) { this.v = this.a = this.b = v; this.t = 1; }
  step(dt: number) {
    if (this.t >= 1) return false;
    this.t = Math.min(1, this.t + dt / this.d);
    this.v = mix(this.a, this.b, this.t);
    return true;
  }
  get busy() { return this.t < 1; }
  get goal() { return this.b; }
}

// ───────────────────────── the page's parts ─────────────────────────
const stageEl = $('.stage');
const canvas = $<HTMLCanvasElement>('#gl');
const markEl = $('.mark');
const barEl = $('.bar');
const threadEl = $<SVGSVGElement>('.thread');
const threadDot = $<SVGCircleElement>('circle', threadEl);
const rollEl = $('.roll');
const lookEl = $('.look');
const headEl = $('.head');
const eyebrowEl = $('.eyebrow');
const nameEl = $('.name');
const lineEl = $('.line');
const capsEl = $('.caps');
const stripEl = $('.strip');
const sumEl = $('.sum');
const addEl = $<HTMLButtonElement>('.add');
const addText = $('span', addEl);
const bagEl = $('.bag');
const bagCount = $('b', bagEl);

const gl = new Stage(canvas);
gl.paper = [0xed / 255, 0xe7 / 255, 0xda / 255];
const OLIVE: [number, number, number] = [0x6f / 255, 0x73 / 255, 0x55 / 255];
const GHOST: [number, number, number] = [0.5, 0.52, 0.39];

type PieceRt = { p: Piece; file: string; ar: number; tex: Tex | null; seen: number };
type Man = {
  i: number; look: Look; ar: number; cx: number; fx: number; spots: Spot[];
  tex: Tex; hi: Tex | null; hiAsked: boolean; mask: Tex;
  a: Pixels; ids: Pixels; pieces: PieceRt[];
  focus: number; laid: Tween; rect: Box; home: Box;
};
const men: Man[] = [];

const load = async (file: string) => {
  const im = new Image();
  im.decoding = 'async';
  im.src = url(file);
  await im.decode();
  return im;
};
const pixels = (im: HTMLImageElement, h: number): Pixels => {
  const w = Math.max(1, Math.round((im.naturalWidth * h) / im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, 0, 0, w, h);
  return { w, h, d: g.getImageData(0, 0, w, h).data };
};

// ───────────────────────── state ─────────────────────────
let vw = 1, vh = 1, pad = 40, portrait = false;
let slots: Pose[] = [];
let paper: Box = { x: 0, y: 0, w: 1, h: 1 };
let manPose: Pose = { x: 0, base: 0, h: 1 };
let right: Box = { x: 0, y: 0, w: 1, h: 1 };
let knollTop = 0, knollBot = 0;
let mark = { x: 0, y: 0, w: 1, tx: 0, ty: 0, ts: 0.1 };
const knolls = new Map<number, Box[]>();

let sel = -1;                 // the look that is open; -1 is the line-up
let from = -1;                // while one man replaces another on the paper: the one leaving
let dir = 1;
const open = new Tween(0);    // 0 line-up, 1 one look
const slide = new Tween(1);   // the change from one man to the next
const intro = new Tween(0);
// The arrival, in seconds: the name rises first, then the men come in from the wings, the middle one first.
// Each is in full view within half a second of setting off and spends the rest of his time gliding to a stop.
const ARRIVE = 2.4, MAN_AT = 0.26, MAN_GAP = 0.15, MAN_FOR = 1.75;
let hoverMan = -1;
let hot = -1;                 // the piece the hand is on
let pinned = -1;              // the piece that was chosen and stays
let lastHot = 0;              // the last piece shown, so the camera has something to leave from
const hotW = [0, 0, 0, 0];
let ghostW = 0;
let zoomW = 0;
let threadJ = -1;             // the piece the thread runs to
let threadW = 0;              // how far along it has run
let pending = -1;             // a piece to hold once its look has opened
let px = -1, py = -1;         // pointer in the stage, CSS pixels
let parX = 0, parY = 0;
let dirty = true;
let bag = 0;
let started = false;

const timers: { t: number; fn: () => void }[] = [];
const after = (s: number, fn: () => void) => { timers.push({ t: s * pace, fn }); };
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms * pace));

// ───────────────────────── layout ─────────────────────────
const NEAR_FIRST = [3, 1, 4, 0, 2];
const FAR_FIRST = [2, 0, 4, 1, 3];

function layout() {
  const r = stageEl.getBoundingClientRect();
  vw = r.width; vh = r.height;
  portrait = vw < vh * 0.95 || vw < 700;
  pad = clamp(vw * 0.044, 18, 72);
  stageEl.classList.toggle('portrait', portrait);
  gl.resize(vw, vh, Math.min(devicePixelRatio || 1, 2));
  knolls.clear();

  if (!portrait) {
    // Five across. Two stand a step nearer, one a step back.
    const fit = Math.min(1, vw / (vh * 1.62));
    const H0 = vh * 0.705 * fit;
    const span = Math.min(vw, vh * 2.1);
    const fx = [0.132, 0.318, 0.5, 0.69, 0.87];
    const deep = [1, 1.07, 0.92, 1.07, 1];
    const drop = [0, 0.03, -0.028, 0.03, 0];
    slots = looks.map((lk, i) => ({
      x: vw / 2 + (fx[i] - 0.5) * span,
      base: vh * (0.885 - (1 - fit) * 0.1) + drop[i] * vh * fit,
      h: H0 * deep[i] * lk.stature,
    }));
    const mw = Math.min(vw - pad * 2, span * 0.94);
    const ms = mw / markEms();
    const top = Math.min(...slots.map((s) => s.base - s.h));
    mark = { x: (vw - mw) / 2, y: Math.max(58, top - ms * 0.36), w: mw, tx: pad, ty: 24, ts: 148 / mw };
    markEl.style.setProperty('--mw', `${mw}px`);
    markEl.style.setProperty('--ms', `${ms}px`);

    paper = { x: pad, y: Math.round(vh * 0.118), w: Math.round(Math.min(vw * 0.36, vh * 0.7)), h: 0 };
    paper.h = vh - paper.y;
    manPose = { x: paper.x + paper.w / 2, base: vh * 0.957, h: paper.h * 0.9 };
    const gap = clamp(vw * 0.05, 36, 96);
    right = { x: paper.x + paper.w + gap, y: paper.y - 3, w: vw - pad - (paper.x + paper.w + gap), h: 0 };
    const nameSize = clamp(right.w * 0.096, 36, 72);
    lookEl.style.setProperty('--name', `${nameSize}px`);
    knollTop = right.y + 16 + nameSize + 62 + clamp(vh * 0.035, 14, 34);
    knollBot = vh - 22 - 46 - 14 - clamp(vh * 0.03, 12, 26);
  } else {
    // Upright: three behind, two in front.
    const H0 = Math.min(vh * 0.47, vw * 1.02);
    const fx = [0.17, 0.3, 0.5, 0.71, 0.84];
    const row = [0, 1, 0, 1, 0];
    slots = looks.map((lk, i) => ({
      x: vw * fx[i],
      base: vh * (row[i] ? 0.92 : 0.69),
      h: H0 * (row[i] ? 1.06 : 0.93) * lk.stature,
    }));
    const mw = vw - pad * 2;
    const ms = mw / markEms();
    const top = Math.min(...slots.map((s) => s.base - s.h));
    mark = { x: pad, y: Math.max(96, top - ms * 0.36), w: mw, tx: pad, ty: 19, ts: 104 / mw };
    markEl.style.setProperty('--mw', `${mw}px`);
    markEl.style.setProperty('--ms', `${ms}px`);

    paper = { x: 0, y: 54, w: vw, h: Math.round(vh * 0.46) };
    manPose = { x: vw / 2, base: paper.y + paper.h * 0.972, h: paper.h * 0.92 };
    right = { x: pad, y: paper.y + paper.h + 16, w: vw - pad * 2, h: 0 };
    const nameSize = clamp(vw * 0.088, 28, 46);
    lookEl.style.setProperty('--name', `${nameSize}px`);
    knollTop = right.y + 16 + nameSize + 54;
    knollBot = vh - 12 - 44 - 10 - 14;
  }

  lookEl.style.setProperty('--rx', `${right.x}px`);
  lookEl.style.setProperty('--ry', `${right.y}px`);
  lookEl.style.setProperty('--rw', `${right.w}px`);
  barEl.style.left = `${paper.x - 12}px`;
  barEl.style.top = `${paper.y - 2}px`;
  barEl.style.width = `${paper.w + 24}px`;
  barEl.style.display = portrait ? 'none' : '';

  [...rollEl.children].forEach((li, i) => {
    const s = slots[i];
    (li as HTMLElement).style.transform = `translate(${s.x.toFixed(1)}px, ${(s.base + (portrait ? 2 : 8)).toFixed(1)}px)`;
  });
  if (sel >= 0) placeCaps(sel);
  dirty = true;
}

/** The name's seven letters end to end, in ems, with even gaps between them. */
function markEms() {
  const fs = parseFloat(getComputedStyle(markEl).fontSize) || 100;
  return sum(([...markEl.children] as HTMLElement[]).map((s) => s.offsetWidth)) / fs + 6 * 0.135;
}

/** Where a man's picture lies for a pose: placed by his centre of mass, standing on `base`. */
function rectOf(m: Man, p: Pose): Box {
  const w = p.h * m.ar;
  return { x: p.x - m.cx * w, y: p.base - p.h, w, h: p.h };
}

/** A look's four pieces laid out at one scale: outer piece, worn-under piece above the shoes, trousers. */
function knoll(i: number): Box[] {
  const hit = knolls.get(i);
  if (hit) return hit;
  const m = men[i];
  const cm = m.pieces.map((pc) => (pc.p.wide ? { w: pc.p.cm, h: pc.p.cm / pc.ar } : { w: pc.p.cm * pc.ar, h: pc.p.cm }));
  const out: Box[] = [];
  if (portrait) {
    const order = [0, 1, 2, 3].sort((a, b) => m.pieces[a].p.col - m.pieces[b].p.col || Number(!!m.pieces[a].p.wide) - Number(!!m.pieces[b].p.wide));
    const gap = 10;
    const s = Math.min((right.w - gap * 3) / sum(cm.map((c) => c.w)), (knollBot - knollTop) / Math.max(...cm.map((c) => c.h)));
    let x = right.x + (right.w - (sum(cm.map((c) => c.w)) * s + gap * 3)) / 2;
    const mid = (knollTop + knollBot) / 2;
    for (const j of order) {
      const w = cm[j].w * s, h = cm[j].h * s;
      out[j] = { x, y: mid - h / 2, w, h };
      x += w + gap;
    }
  } else {
    const cols: number[][] = [[], [], []];
    m.pieces.forEach((pc, j) => cols[pc.p.col].push(j));
    cols.forEach((c) => c.sort((a, b) => Number(!!m.pieces[a].p.wide) - Number(!!m.pieces[b].p.wide)));
    const capH = 62, rowGap = 10;
    const minGap = clamp(vw * 0.018, 14, 30);
    const colW = cols.map((c) => Math.max(...c.map((j) => cm[j].w)));
    let s = (right.w - minGap * 2) / sum(colW);
    cols.forEach((c) => { s = Math.min(s, (knollBot - knollTop - c.length * capH - (c.length - 1) * rowGap) / sum(c.map((j) => cm[j].h))); });
    const gap = Math.min((right.w - sum(colW) * s) / 2, 120);
    let x = right.x;
    cols.forEach((c, k) => {
      let y = knollTop;
      for (const j of c) {
        const w = cm[j].w * s, h = cm[j].h * s;
        out[j] = { x, y, w, h };
        y += h + capH + rowGap;
      }
      x += colW[k] * s + gap;
    });
  }
  knolls.set(i, out);
  return out;
}

function placeCaps(i: number) {
  const k = knoll(i);
  [...capsEl.children].forEach((li, j) => {
    const b = k[j];
    (li as HTMLElement).style.transform = `translate(${b.x.toFixed(1)}px, ${(b.y + b.h).toFixed(1)}px)`;
  });
}

// ───────────────────────── words ─────────────────────────
const total = (lk: Look) => sum(lk.pieces.map((p) => p.price));
// the look's price stands beside the button; on a phone there is no room for that, so the button carries it
const lookAdd = (lk: Look) => (portrait ? `Add the look · ${euro(total(lk))}` : 'Add the look');
const shown = () => (pinned >= 0 ? pinned : hot);

let titleKey = '';
let titleWant = '';
let titleBusy = false;
function fillTitle(key: string) {
  if (sel < 0) return;
  const lk = looks[sel];
  if (key.startsWith('p')) {
    const j = Number(key.slice(1).split('@')[0]);
    const p = lk.pieces[j];
    eyebrowEl.textContent = `${lk.name} · Piece ${j + 1} of 4`;
    nameEl.textContent = p.name;
    lineEl.textContent = `${p.cloth}. ${euro(p.price)}`;
  } else {
    eyebrowEl.textContent = `Look ${two(sel + 1)} of ${two(looks.length)}`;
    nameEl.textContent = lk.name;
    lineEl.textContent = lk.line;
  }
}
async function runTitle() {
  titleBusy = true;
  while (titleKey !== titleWant) {
    if (titleKey) { headEl.classList.add('out'); await wait(170); }
    titleKey = titleWant;
    fillTitle(titleKey);
    headEl.classList.remove('out');
    await wait(90);
  }
  titleBusy = false;
}
function wantTitle() {
  if (sel < 0) return;
  const j = shown();
  titleWant = j >= 0 ? `p${j}@${sel}` : `look@${sel}`;
  if (!titleBusy) void runTitle();
}

let addKey = '';
function addLabel() {
  if (sel < 0) return;
  const lk = looks[sel];
  const j = shown();
  const key = `${sel}:${j}`;
  if (key === addKey) return;
  addKey = key;
  const text = j >= 0 ? `Add ${lk.pieces[j].name.toLowerCase()} · ${euro(lk.pieces[j].price)}` : lookAdd(lk);
  addEl.classList.remove('done');
  addEl.classList.add('swap');
  setTimeout(() => { addText.textContent = text; addEl.classList.remove('swap'); }, 160 * pace);
}

function fillLook(i: number) {
  const lk = looks[i];
  capsEl.innerHTML = lk.pieces.map((p, j) => `<li><button type="button" data-piece="${j}"><b>${p.name}</b><span>${p.cloth}</span><i>${euro(p.price)}</i></button></li>`).join('');
  capIn.fill(false);
  placeCaps(i);
  [...stripEl.children].forEach((li, k) => li.classList.toggle('on', k === i));
  sumEl.innerHTML = `Four pieces<b>${euro(total(lk))}</b>`;
  addKey = '';
  addText.textContent = lookAdd(lk);
  addEl.classList.remove('done');
}
const capIn = [false, false, false, false];

// ───────────────────────── choosing ─────────────────────────
let closing = false;
const settled = () => !open.busy && !slide.busy && !closing;

function setHot(j: number) {
  if (j === hot) return;
  hot = j;
  if (j >= 0) lastHot = j;
  [...capsEl.children].forEach((li, k) => li.classList.toggle('on', k === shown()));
  capsEl.classList.toggle('dim', shown() >= 0);
  wantTitle();
  addLabel();
  dirty = true;
}
function setPin(j: number) {
  pinned = j;
  if (j >= 0) lastHot = j;
  stageEl.classList.toggle('is-pinned', j >= 0);
  [...capsEl.children].forEach((li, k) => li.classList.toggle('on', k === shown()));
  capsEl.classList.toggle('dim', shown() >= 0);
  wantTitle();
  addLabel();
  if (j >= 0 && sel >= 0) askHi(men[sel]);
  dirty = true;
}

function openLook(i: number, piece = -1) {
  if (!started || !settled() || i === sel) {
    if (i === sel && piece >= 0) setPin(piece);
    return;
  }
  hoverMan = -1;
  [...rollEl.children].forEach((li) => li.classList.remove('on'));
  setPin(-1);
  hot = -1;
  pending = piece;
  stageEl.style.cursor = '';
  const m = men[i];
  askPieces(m);
  if (sel < 0) {
    sel = i;
    titleKey = '';
    titleWant = `look@${i}`;
    fillLook(i);
    fillTitle(titleWant);
    titleKey = titleWant;
    headEl.classList.add('first');
    stageEl.classList.add('is-open');
    open.to(1, 1.05);
    after(0.42, () => { if (sel === i) m.laid.to(1, 0.95); });
    after(1.4, () => headEl.classList.remove('first'));
    after(1.7, () => { if (sel === i) askHi(m); });
  } else {
    from = sel;
    dir = i > sel ? 1 : -1;
    men[from].laid.to(0, 0.42);
    sel = i;
    slide.jump(0);
    slide.to(1, 0.95);
    capsEl.classList.remove('dim');
    [...capsEl.children].forEach((li) => li.classList.remove('in'));
    after(0.2, () => { if (sel === i) { fillLook(i); } });
    after(0.52, () => { if (sel === i) m.laid.to(1, 0.95); });
    after(1.7, () => { if (sel === i) askHi(m); });
    wantTitle();
  }
  dirty = true;
}

function closeLook() {
  if (sel < 0 || !settled() || men[sel].laid.busy) return;
  setPin(-1);
  hot = -1;
  pending = -1;
  capsEl.classList.remove('dim');
  wantTitle();
  const i = sel;
  closing = true;
  men[i].laid.to(0, 0.5);
  stageEl.classList.remove('is-open');
  [...capsEl.children].forEach((li) => li.classList.remove('in'));
  capIn.fill(false);
  after(0.16, () => { if (sel === i) open.to(0, 1); });
  dirty = true;
}

function addToBag() {
  if (sel < 0) return;
  bag += shown() >= 0 ? 1 : 4;
  bagCount.textContent = String(bag);
  bagEl.classList.remove('bump');
  void bagEl.offsetWidth;
  bagEl.classList.add('bump');
  addEl.classList.add('swap');
  setTimeout(() => { addText.textContent = 'In your bag'; addEl.classList.add('done'); addEl.classList.remove('swap'); addKey = ''; }, 160);
  setTimeout(() => { if (addEl.classList.contains('done')) addLabel(); }, 1700);
}

// ───────────────────────── hits ─────────────────────────
function overMan(m: Man, x: number, y: number) {
  const r = m.rect;
  const u = (x - r.x) / r.w, v = (y - r.y) / r.h;
  if (u < 0 || u >= 1 || v < 0 || v >= 1) return false;
  return m.a.d[((v * m.a.h) | 0) * m.a.w * 4 + ((u * m.a.w) | 0) * 4 + 3] > 70;
}
function pieceOnMan(m: Man, x: number, y: number) {
  const r = m.rect;
  const u = (x - r.x) / r.w, v = (y - r.y) / r.h;
  if (u < 0 || u >= 1 || v < 0 || v >= 1) return -1;
  const o = ((v * m.ids.h) | 0) * m.ids.w * 4 + ((u * m.ids.w) | 0) * 4;
  const R = m.ids.d[o], G = m.ids.d[o + 1], B = m.ids.d[o + 2];
  const w = Math.min(R, G, B);
  const k = [R - w, G - w, B - w, w];
  let best = -1, top = 110;
  k.forEach((val, j) => { if (val > top) { top = val; best = j; } });
  return best;
}
function pieceAt(x: number, y: number) {
  if (sel < 0) return -1;
  const k = knoll(sel);
  const grow = portrait ? 6 : 4;
  for (let j = 0; j < 4; j++) {
    const b = k[j];
    if (x >= b.x - grow && x <= b.x + b.w + grow && y >= b.y - grow && y <= b.y + b.h + grow) return j;
  }
  if (x >= paper.x && x <= paper.x + paper.w && y >= paper.y && y <= paper.y + paper.h) return pieceOnMan(men[sel], x, y);
  return -1;
}
const ready = () => sel >= 0 && settled() && open.v === 1 && men[sel].laid.v > 0.9;
const onControl = (t: EventTarget | null) => t instanceof Element && !!t.closest('button, a');

let coolHot = 0;
function point(e: PointerEvent) {
  const r = stageEl.getBoundingClientRect();
  px = e.clientX - r.left; py = e.clientY - r.top;
  dirty = true;
  if (e.pointerType === 'touch') return;
  if (onControl(e.target)) { if (sel < 0) hover(-1); stageEl.style.cursor = ''; return; }
  if (sel < 0) {
    if (!started || !settled()) return;
    let on = -1;
    for (const i of NEAR_FIRST) if (overMan(men[i], px, py)) { on = i; break; }
    hover(on);
    stageEl.style.cursor = on >= 0 ? 'pointer' : '';
  } else if (ready()) {
    const j = pieceAt(px, py);
    if (j >= 0) { coolHot = 0; setHot(j); } else if (hot >= 0 && coolHot === 0) coolHot = 0.14;
    stageEl.style.cursor = j >= 0 ? 'pointer' : '';
  }
}
function hover(i: number) {
  if (i === hoverMan) return;
  hoverMan = i;
  [...rollEl.children].forEach((li, k) => li.classList.toggle('on', k === i));
  dirty = true;
}

stageEl.addEventListener('pointermove', point);
stageEl.addEventListener('pointerleave', () => { hover(-1); if (hot >= 0) coolHot = 0.1; px = py = -1; });
stageEl.addEventListener('click', (e) => {
  if (onControl(e.target)) return;
  const r = stageEl.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  if (sel < 0) {
    for (const i of NEAR_FIRST) if (overMan(men[i], x, y)) { openLook(i); return; }
  } else if (ready()) {
    const j = pieceAt(x, y);
    if (j >= 0) setPin(pinned === j ? -1 : j);
    else if (pinned >= 0) setPin(-1);
  }
});

capsEl.addEventListener('pointerover', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-piece]');
  if (b && ready()) { coolHot = 0; setHot(Number(b.dataset.piece)); }
});
capsEl.addEventListener('pointerout', () => { if (hot >= 0) coolHot = 0.14; });
capsEl.addEventListener('focusin', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-piece]');
  if (b && ready()) setHot(Number(b.dataset.piece));
});
capsEl.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-piece]');
  if (b && ready()) { const j = Number(b.dataset.piece); setPin(pinned === j ? -1 : j); }
});
$('.back').addEventListener('click', closeLook);
$('.home').addEventListener('click', (e) => { e.preventDefault(); closeLook(); });
addEl.addEventListener('click', addToBag);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (pinned >= 0) setPin(-1); else closeLook(); }
  if (sel >= 0 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !(e.target instanceof HTMLButtonElement && e.target.closest('.caps'))) {
    openLook((sel + (e.key === 'ArrowRight' ? 1 : looks.length - 1)) % looks.length);
  }
});

// ───────────────────────── pictures on demand ─────────────────────────
// Pictures are decoded off the main thread and handed to the GPU one a frame, so nothing stutters:
// `uploads` are the small ones (clothes), `heavy` the full-size men, which wait for a still moment.
const uploads: (() => void)[] = [];
const heavy: (() => void)[] = [];
function askPieces(m: Man) {
  for (const pc of m.pieces) {
    if (pc.tex || pc.seen) continue;
    pc.seen = 1;
    void load(pc.file).then((im) => {
      const job = () => { pc.tex = gl.texture(im); };
      if (sel === m.i) uploads.unshift(job); else uploads.push(job);
      dirty = true;
    });
  }
}
function askHi(m: Man) {
  if (lite || m.hiAsked) return;
  m.hiAsked = true;
  let big: Tex;
  void load(`m_${m.look.man}_x.webp`).then((im) => heavy.push(() => { big = gl.texture(im, 'later'); }, () => {
    gl.mips(big);
    m.hi = big;
    // two full-size men are plenty to hold
    for (const o of men) if (o.hi && o !== m && o.i !== sel) { gl.free(o.hi); o.hi = null; o.hiAsked = false; }
    dirty = true;
  }));
}

// ───────────────────────── every frame ─────────────────────────
const damp = (a: number, b: number, k: number, dt: number) => {
  const n = a + (b - a) * (1 - Math.exp(-k * dt));
  return Math.abs(b - n) < 0.0006 ? b : n;
};
let last = performance.now();
let quiet = 0;
let markT = '';
let onScreen = true;

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!started || !onScreen) return;

  let live = dirty;
  dirty = false;
  live = open.step(dt) || live;
  live = slide.step(dt) || live;
  live = intro.step(dt) || live;
  for (const m of men) live = m.laid.step(dt) || live;
  for (let k = timers.length - 1; k >= 0; k--) {
    live = true;
    if ((timers[k].t -= dt) <= 0) timers.splice(k, 1)[0].fn();
  }
  if (coolHot > 0 && (coolHot -= dt) <= 0) { coolHot = 0; setHot(-1); }
  if (sel >= 0 && open.v === 0 && !open.busy && open.goal === 0 && men[sel].laid.v === 0) {
    sel = -1; from = -1; titleKey = ''; closing = false; live = true;
  }
  if (from >= 0 && !slide.busy && men[from].laid.v === 0) from = -1;
  if (pending >= 0 && ready()) { setPin(pending); pending = -1; }

  // springs: each man's share of the attention, each piece's, the camera on a held piece
  const want = (v: number, to: number, k: number) => { const n = damp(v, to, k, dt); if (n !== v) live = true; return n; };
  for (const m of men) m.focus = want(m.focus, sel < 0 && hoverMan === m.i ? 1 : 0, 9);
  const sh = sel >= 0 && !slide.busy ? shown() : -1;
  for (let j = 0; j < 4; j++) hotW[j] = want(hotW[j], sh === j ? 1 : 0, 11);
  ghostW = want(ghostW, sh >= 0 ? 1 : 0, 9);
  zoomW = want(zoomW, pinned >= 0 && sel >= 0 && !slide.busy ? 1 : 0, 5.2);
  const tj = sel >= 0 && !portrait && ready() ? shown() : -1;
  if (tj !== threadJ && tj >= 0 && threadJ >= 0) threadW = 0;
  if (tj >= 0) threadJ = tj;
  threadW = want(threadW, tj >= 0 ? 1 : 0, tj >= 0 ? 6.5 : 14);
  if (tj < 0 && threadW === 0) threadJ = -1;
  const tx = px < 0 ? 0 : (px / vw) * 2 - 1, ty = py < 0 ? 0 : (py / vh) * 2 - 1;
  parX = want(parX, touch ? 0 : tx, 4);
  parY = want(parY, touch ? 0 : ty, 4);

  if (uploads.length) { uploads.shift()!(); live = true; }
  else if (heavy.length && settled() && (zoomW === 0 || zoomW === 1) && !men.some((m) => m.laid.busy)) { heavy.shift()!(); live = true; }
  else if (heavy.length) live = true;
  if (!live) { if (++quiet > 2) return; } else quiet = 0;
  draw();
}

function draw() {
  const e = easeIO(open.v);
  // the paper comes down as he arrives, and is back on its roll before the others return
  const roll = open.goal === 0 ? easeIO(lin(open.v, 0.34, 1)) : easeOut(lin(open.v, 0.08, 0.7));
  const inn = intro.v;

  // the name settles into the corner as a look opens
  const me = easeIO(clamp(open.v * 1.12));
  const mt = `translate(${mix(mark.x, mark.tx, me).toFixed(2)}px, ${mix(mark.y, mark.ty, me).toFixed(2)}px) scale(${mix(1, mark.ts, me).toFixed(4)})`;
  if (mt !== markT) { markEl.style.transform = mt; markT = mt; }
  barEl.style.opacity = String(lin(open.v, 0.02, 0.3));
  barEl.style.transform = `scaleX(${mix(0.2, 1, easeOut(lin(open.v, 0, 0.5))).toFixed(3)})`;

  gl.begin();
  const st = slide.busy ? slide.v : 1;
  const sliding = from >= 0 && slide.busy;
  const any = Math.max(...men.map((m) => m.focus));

  // where every man is
  type D = { alpha: number; blur: number; dim: number; clip: boolean };
  const state: D[] = [];
  for (const m of men) {
    const i = m.i;
    const s = slots[i];
    const d: D = { alpha: 1, blur: 0, dim: 0, clip: false };
    let pose: Pose;
    if (sel < 0 || i === sel) {
      // in the line: a little nearer when the hand is on him, the others give him room
      const depth = [0.7, 1.15, 0.45, 1.15, 0.7][i];
      let x = s.x - parX * depth * 11 * (1 - e);
      for (const o of men) if (o.i !== i) x += (o.focus * Math.sign(i - o.i) * (portrait ? 5 : 13)) / Math.abs(i - o.i);
      const lift = 1 + 0.028 * m.focus;
      const lined: Pose = { x, base: s.base - parY * depth * 3 * (1 - e), h: s.h * lift };
      const k = looks[i].stature;
      const tall = Math.min(manPose.h * k, (paper.w * 0.94) / m.ar);
      const alone: Pose = { x: manPose.x, base: manPose.base, h: tall };
      pose = i === sel ? { x: mix(lined.x, alone.x, e), base: mix(lined.base, alone.base, e), h: mix(lined.h, alone.h, e) } : lined;
      d.dim = 0.5 * any * (1 - m.focus) * (1 - e);
      d.blur = 1.5 * any * (1 - m.focus) * (1 - e);
      if (i === sel && sliding) {
        // the two men cross the paper one paper-width apart, like two frames of one strip
        pose.x += dir * paper.w * (1 - easeIO(st));
        d.blur = 2 * Math.sin(Math.PI * st);
        d.clip = true;
      }
      // arriving: in from his own side and a step up, still gliding after he is in full view
      if (inn < 1) {
        const t0 = MAN_AT + Math.abs(i - 2) * MAN_GAP;
        const p = lin(inn * ARRIVE, t0, t0 + MAN_FOR);
        const k = 1 - easeOut4(p);
        const wing = s.x - vw / 2;
        pose.x += (wing * 0.2 + Math.sign(wing) * vw * 0.022) * k;
        pose.base += vh * 0.042 * k;
        pose.h *= 1 - 0.045 * k;
        d.alpha = smooth(lin(p, 0, 0.27));
        d.blur += 5 * (1 - easeOut(lin(p, 0, 0.55)));
      }
    } else if (i === from && (sliding || men[i].laid.v > 0)) {
      const tall = Math.min(manPose.h * looks[i].stature, (paper.w * 0.94) / m.ar);
      pose = { x: manPose.x - dir * paper.w * easeIO(st), base: manPose.base, h: tall };
      d.blur = 2 * Math.sin(Math.PI * st);
      d.alpha = sliding ? 1 : 0;
      d.clip = true;
    } else {
      // the others leave by the nearest side
      const side = s.x === slots[sel].x ? 1 : Math.sign(s.x - slots[sel].x);
      const rank = Math.abs(i - sel) - 1;
      const out = easeIn(lin(open.v, 0.04 + rank * 0.035, 0.62 + rank * 0.035));
      pose = { x: s.x + side * vw * 0.62 * out, base: s.base, h: s.h * (1 + 0.1 * out) };
      d.alpha = 1 - lin(out, 0.25, 0.85);
      d.blur = 3.2 * out;
      d.dim = 0.35 * out;
    }
    m.rect = rectOf(m, pose);
    // his clothes go back to where he stood on the paper, not after him as he leaves
    m.home = i === from ? rectOf(m, { x: manPose.x, base: manPose.base, h: pose.h }) : m.rect;
    state[i] = d;
  }

  // a held piece: the camera closes in on it, inside the paper
  let zr: Box | null = null;
  if (sel >= 0 && zoomW > 0.001) {
    const m = men[sel];
    const r = m.rect;
    const b = m.spots[lastHot].box;
    const gw = (b[2] - b[0]) * r.w, gh = (b[3] - b[1]) * r.h;
    const zT = clamp(Math.min((paper.w * 0.88) / gw, (paper.h * 0.8) / gh), 1.12, portrait ? 1.9 : 2.3);
    const ze = easeIO(zoomW);
    const z = 1 + (zT - 1) * ze;
    const gx = r.x + ((b[0] + b[2]) / 2) * r.w, gy = r.y + ((b[1] + b[3]) / 2) * r.h;
    const nx = mix(gx, paper.x + paper.w / 2, ze), ny = mix(gy, paper.y + paper.h * (portrait ? 0.5 : 0.47), ze);
    zr = { x: nx - (gx - r.x) * z, y: ny - (gy - r.y) * z, w: r.w * z, h: r.h * z };
    m.rect = zr;
    state[sel].clip = true;
  }

  const shadow = (m: Man, a: number, onPaper: boolean) => {
    const r = m.rect;
    const w = r.w * 1.02, h = r.w * (onPaper ? 0.17 : 0.13);
    gl.draw({ mode: 1, x: r.x + ((m.fx + m.cx) / 2) * r.w - w / 2, y: r.y + r.h - h * 0.56, w, h, alpha: a * (onPaper ? 0.42 : 0.3), tint: onPaper ? [0.1, 0.11, 0.06] : [0.24, 0.2, 0.13] });
  };
  const man = (m: Man, d: D, chosen: boolean) => {
    gl.draw({
      mode: 0, ...m.rect, tex: chosen && m.hi ? m.hi : m.tex, mask: m.mask,
      alpha: d.alpha, blur: d.blur, dim: d.dim,
      ghost: chosen ? ghostW * 0.94 : 0, hot: chosen ? [hotW[0], hotW[1], hotW[2], hotW[3]] : [0, 0, 0, 0], ghostTo: GHOST,
    });
  };

  // 1. everyone who is not the chosen man
  for (const i of FAR_FIRST) {
    if (i === sel || i === from) continue;
    const d = state[i];
    if (d.alpha <= 0.003) continue;
    shadow(men[i], d.alpha * (1 - d.dim), false);
    man(men[i], d, false);
  }
  // 2. the paper comes down behind him
  if (sel >= 0 && roll > 0) {
    gl.draw({ mode: 4, x: paper.x, y: paper.y, w: paper.w, h: paper.h * roll, uv: [0, 0, 1, roll], dim: roll, ghost: portrait ? 0 : 1, tint: OLIVE, texel: [1 / paper.w, 1 / paper.h], alpha: 1 });
  }
  // 3. the man leaving the paper, then the chosen man
  if (from >= 0 && state[from].alpha > 0) {
    gl.clip(paper);
    shadow(men[from], state[from].alpha, true);
    man(men[from], state[from], false);
    gl.clip(null);
  }
  if (sel >= 0) {
    const m = men[sel], d = state[sel];
    if (d.clip) gl.clip({ x: paper.x, y: paper.y, w: paper.w, h: paper.h });
    shadow(m, d.alpha * (1 - e) * (1 - lin(roll, 0.2, 0.6)), false);
    shadow(m, d.alpha * lin(roll, 0.55, 1) * (1 - zoomW), true);
    man(m, d, true);
    gl.clip(null);
  }

  // 4. a thread from the garment on him to the same garment on the table; it runs under the clothes laid there
  let dot: [number, number] | null = null;
  if (sel >= 0 && threadJ >= 0 && threadW > 0.002) {
    const m = men[sel];
    const r = m.rect, sp = m.spots[threadJ], to = knoll(sel)[threadJ];
    const ax = clamp(r.x + sp.c[0] * r.w, paper.x + 12, paper.x + paper.w - 12), ay = clamp(r.y + sp.c[1] * r.h, paper.y + 12, vh - 12);
    const bx = to.x + to.w * 0.12, by = to.y + to.h * 0.5;
    const dx = (bx - ax) * 0.5;
    const P = [ax, ay, ax + dx, ay, bx - dx, by, bx, by];
    const at = (t: number): [number, number] => {
      const u = 1 - t;
      const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
      return [a * P[0] + b * P[2] + c * P[4] + d * P[6], a * P[1] + b * P[3] + c * P[5] + d * P[7]];
    };
    const N = 44;
    const run = threadJ === shown() ? easeOut(threadW) : 1;
    const fade = threadJ === shown() ? 1 : threadW;
    let [x0, y0] = at(0);
    for (let s = 1; s <= N; s++) {
      const t = (s / N) * run;
      const [x1, y1] = at(t);
      const len = Math.hypot(x1 - x0, y1 - y0);
      gl.draw({ mode: 5, x: (x0 + x1) / 2 - len / 2 - 0.3, y: (y0 + y1) / 2 - 1.5, w: len + 0.6, h: 3, rot: Math.atan2(y1 - y0, x1 - x0), alpha: fade, tint: [0.2, 0.2, 0.18] });
      x0 = x1; y0 = y1;
    }
    dot = [ax, ay];
  }

  // 5. his clothes, from his body to the table and back
  for (const m of men) {
    if (m.laid.v <= 0) continue;
    const k = knoll(m.i);
    const r = m.i === sel ? m.rect : m.home;
    const mine = m.i === sel;
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < 4; j++) {
        const pc = m.pieces[j];
        if (!pc.tex) continue;
        const order = portrait ? j : [0, 1, 3, 2][j];
        const lp = clamp(m.laid.v * 1.36 - order * 0.12);
        if (lp <= 0) continue;
        const t = easeOut5(lp);
        const to = k[j];
        const sp = m.spots[j];
        const hw = mine ? hotW[j] : 0;
        const sc = mix(0.3, 1, t) * (1 + 0.04 * hw);
        const w = to.w * sc, h = to.h * sc;
        const cx = mix(r.x + sp.c[0] * r.w, to.x + to.w / 2, t);
        const cy = mix(r.y + sp.c[1] * r.h, to.y + to.h / 2, t) - Math.sin(Math.PI * t) * 22 - hw * 5;
        const a = lin(lp, 0, 0.2);
        const rot = (1 - t) * (j % 2 ? -0.16 : 0.14);
        const dimmed = mine ? 0.5 * ghostW * (1 - hw) : 0;
        // the picture carries a clear margin all round, where its shadow can fall
        const W = w * (1 + 2 * art.margin), H = h * (1 + 2 * art.margin);
        if (pass === 0) {
          const off = 4 + 8 * t + 9 * hw;
          gl.draw({ mode: 3, tex: pc.tex, x: cx - W / 2 - off * 0.4, y: cy - H / 2 + off, w: W, h: H, rot, blur: 3.3 + hw * 0.5, alpha: a * t * (0.3 + 0.08 * hw) * (1 - dimmed * 0.6), tint: [0.2, 0.16, 0.09] });
        } else {
          gl.draw({ mode: 2, tex: pc.tex, x: cx - W / 2, y: cy - H / 2, w: W, h: H, rot, alpha: a, dim: dimmed });
        }
      }
    }
  }

  // captions arrive once their piece has landed
  if (sel >= 0) {
    const lv = men[sel].laid;
    for (let j = 0; j < 4; j++) {
      const order = portrait ? j : [0, 1, 3, 2][j];
      const on = lv.goal === 1 && clamp(lv.v * 1.36 - order * 0.12) > 0.82;
      if (on !== capIn[j]) { capIn[j] = on; capsEl.children[j]?.classList.toggle('in', on); }
    }
  }

  // the knot where the thread is tied to him
  if (dot) {
    threadDot.setAttribute('cx', dot[0].toFixed(1));
    threadDot.setAttribute('cy', dot[1].toFixed(1));
  }
  threadEl.classList.toggle('on', !!dot && threadJ === shown());
}

// ───────────────────────── the whole kit, below ─────────────────────────
/** Rows of the kit: what goes on top, what goes under it or in the hand, trousers, shoes. */
const kitRow = (p: Piece) => (p.wide ? 3 : p.col === 2 ? 2 : p.col);

function buildKit() {
  const grid = $('.kit-grid');
  grid.innerHTML = looks.map((lk, i) => `
    <div class="kit-col">
      <h3><button type="button" data-look="${i}"><b>${two(i + 1)}</b><span>${lk.name}</span></button></h3>
      ${lk.pieces.map((p, j) => ({ p, j })).sort((a, b) => kitRow(a.p) - kitRow(b.p)).map(({ p, j }, r) => `
        <button class="kit-cell" type="button" data-look="${i}" data-piece="${j}" style="--c:${i};--r:${r}" aria-label="${p.name}, ${euro(p.price)}, in ${lk.name}">
          <figure><img src="${url(`p_${lk.man}_${p.key}_s.webp`)}" alt="" loading="lazy" decoding="async"></figure>
          <p>${p.name}<i>${euro(p.price)}</i></p>
        </button>`).join('')}
    </div>`).join('');
  grid.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-look]');
    if (!b) return;
    const i = Number(b.dataset.look), j = b.dataset.piece === undefined ? -1 : Number(b.dataset.piece);
    scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    const go = () => { if (scrollY > 4) { requestAnimationFrame(go); return; } openLook(i, j); };
    go();
  });
  const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: 0.12 });
  io.observe(grid);
  io.observe($('.end'));
  [...$('.end-mark').children].forEach((s, i) => (s as HTMLElement).style.setProperty('--i', String(i)));
  new IntersectionObserver((es) => { onScreen = es[0].isIntersecting; dirty = true; }).observe(stageEl);
}

// ───────────────────────── start ─────────────────────────
async function start() {
  rollEl.innerHTML = looks.map((lk, i) => `<li><button type="button" data-look="${i}" aria-label="Look ${i + 1}, ${lk.name}"><b>${two(i + 1)}</b><span>${lk.name}</span></button></li>`).join('');
  rollEl.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-look]');
    if (b) openLook(Number(b.dataset.look));
  });
  rollEl.addEventListener('focusin', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-look]');
    if (b && sel < 0) hover(Number(b.dataset.look));
  });
  rollEl.addEventListener('focusout', () => hover(-1));
  stripEl.innerHTML = looks.map((lk, i) => `<li><button type="button" data-look="${i}" aria-label="Look ${i + 1}, ${lk.name}"><img src="${url(`t_${lk.man}.webp`)}" alt=""></button></li>`).join('');
  stripEl.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-look]');
    if (b) openLook(Number(b.dataset.look));
  });
  buildKit();

  const got = await Promise.all(looks.map(async (lk) => {
    const [pic, mask, thumb] = await Promise.all([load(`m_${lk.man}.webp`), load(`k_${lk.man}.png`), load(`t_${lk.man}.webp`)]);
    return { pic, mask, thumb };
  }));
  looks.forEach((lk, i) => {
    const meta = art.men[lk.man];
    const { pic, mask, thumb } = got[i];
    men.push({
      i, look: lk, ar: meta.w / meta.h, cx: meta.cx, fx: meta.fx, spots: meta.spots,
      tex: gl.texture(pic), hi: null, hiAsked: false, mask: gl.texture(mask, false, false),
      a: pixels(thumb, 200), ids: pixels(mask, 200),
      pieces: lk.pieces.map((p) => {
        const pm = art.pieces[`${lk.man}_${p.key}`];
        return { p, file: `p_${lk.man}_${p.key}${lite ? '_s' : ''}.webp`, ar: pm.w / pm.h, tex: null, seen: 0 };
      }),
      focus: 0, laid: new Tween(0), rect: { x: 0, y: 0, w: 1, h: 1 }, home: { x: 0, y: 0, w: 1, h: 1 },
    });
  });

  layout();
  new ResizeObserver(layout).observe(stageEl);
  await Promise.race([document.fonts.ready, wait(1200)]);
  layout();
  draw();
  // one drawn frame first, so the pictures are already on the card when things start to move
  await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  started = true;
  requestAnimationFrame(frame);
  arrive();

  // ?look=3&piece=1 opens straight onto a look, for checks and stills
  if (query.has('look')) setTimeout(() => openLook(clamp(Number(query.get('look')) - 1, 0, 4), query.has('piece') ? Number(query.get('piece')) - 1 : -1), 1500);
  Object.assign(window, { __uniform: { openLook, closeLook, setHot, setPin, replay, draw, gl, men, state: () => ({ intro: intro.v * ARRIVE, arriveAt, sel, open: open.v, hot, pinned, hoverMan, ghostW, zoomW, laid: men.map((m) => m.laid.v) }) } });
}

// The line-up comes in. Nothing else is asked of the machine until it has: the clothes load afterwards
// (or at once for a man who is chosen before then).
let arriveT = 0, arriveAt = 0;
function arrive() {
  const body = document.body;
  clearTimeout(arriveT);
  last = arriveAt = performance.now();
  dirty = true;
  body.classList.remove('loading');
  intro.to(1, ARRIVE);
  arriveT = window.setTimeout(() => {
    body.classList.remove('arriving');
    men.forEach((m) => askPieces(m));
  }, (ARRIVE + 0.25) * 1000 * pace);
}
// for checks: the arrival once more
function replay() {
  document.body.classList.add('loading', 'arriving');
  intro.jump(0);
  dirty = true;
  setTimeout(arrive, 500);
}

void start();
