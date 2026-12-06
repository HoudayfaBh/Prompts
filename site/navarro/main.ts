import './style.css';
import Lenis from 'lenis';
import art from './art.json';
import { Laptop, euler, slerp, type LaptopArt, type Pose, type Quat } from './laptop';
import { Room, type RGB, type Sheet } from './room';
import { Shell } from './shell';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
const span = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
const lum = (c: RGB) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const sine = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const pad2 = (n: number) => String(n).padStart(2, '0');
const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const btn = (cls: string, text = '') => { const b = mk('button', cls, text); b.type = 'button'; return b; };

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let lite = touch || innerWidth < 900 || innerWidth / innerHeight < 1.2 || query.has('lite');   // a tall narrow window gets the phone's layout too
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (k: string) => `${base}navarro/${k}.webp`;
const filmSrc = (slug: string) => `${base}navarro/f-${slug}.mp4`;
const pic = (k: string, alt = '', lazy = false) => { const i = mk('img'); i.alt = alt; i.decoding = 'async'; i.draggable = false; if (lazy) i.loading = 'lazy'; i.src = src(k); return i; };

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]navarro|public[\\/]navarro)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/navarro/');
  if (!mine) { console.info('[navarro] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);
const root = document.documentElement;

// ---------------------------------------------------------------- the projects, as the page lists them
interface Project { i: number; slug: string; name: string; line: string; more: string; meta: string; kind: string; year: string; alt: string; hex: string; rgb: RGB; tone: 'ink' | 'cream'; featured: boolean; anchor: string }
const projects: Project[] = $$('.cap-i').map((el, i) => {
  const hx = el.dataset.paint!, rgb = hex(hx), meta = $('.meta-i', el).innerHTML, lines = meta.split(/<br\s*\/?>/);
  return { i, slug: el.dataset.slug!, name: $('h2', el).textContent ?? '', line: $('.cap-d', el).textContent ?? '', more: $('.cap-p', el).textContent ?? '', meta, kind: lines[0] ?? '', year: lines[2] ?? '',
    alt: $<HTMLImageElement>('.shot', el).alt, hex: hx, rgb, tone: lum(rgb) > 0.5 ? 'ink' : 'cream', featured: el.hasAttribute('data-featured'), anchor: el.dataset.anchor ?? '' };
});
const FEAT = projects.filter((p) => p.featured).length;   // these take the screen one by one; all of them are in the list
const FRAMES = 6;                                         // pictures of each site, top to bottom
const paintOf = (el: HTMLElement, p: Project) => { el.style.setProperty('--c', p.hex); el.style.setProperty('--t', p.tone === 'ink' ? 'var(--ink)' : 'var(--cream)'); };

// ---------------------------------------------------------------- paints
const COBALT = art.paint as RGB;                 // the paint the sets were photographed in
const PRIMER: RGB = [0.925, 0.9, 0.845];         // what the wall is before its first coat
const BONE = hex('#e6dfcf');
const INK = hex('#14151a');
const PAINTS: RGB[] = [...projects.slice(0, FEAT).map((p) => p.rgb), INK];     // the wall at each rest in the work: the projects, then the list
const N = PAINTS.length;
const BAND_PAINT: RGB[] = ['#f2b01e', '#1f5c48', '#b94b31', '#3b2346'].map(hex);   // the four bands on the laptop's screen
const OPEN_BAND = 1;                             // the one that says WORK: it takes the screen when the laptop is opened

/** A wall's coat: the one that is on, the one coming, and how far it has climbed. */
class Coat {
  from: RGB; to: RGB; climb = 1; private speed = 1 / 0.62;
  constructor(c: RGB) { this.from = c; this.to = c; }
  set(c: RGB, seconds = 0.62) {
    if (c === this.to) return;
    this.from = this.climb > 0.55 ? this.to : this.from;
    this.to = c; this.climb = 0; this.speed = 1 / seconds;
  }
  step(dt: number) { if (this.climb < 1) { this.climb = Math.min(1, this.climb + dt * this.speed); return true; } return false; }
  get now(): RGB { return this.climb > 0.5 ? this.to : this.from; }
}

// ---------------------------------------------------------------- elements
const canvas = $<HTMLCanvasElement>('canvas.paint');
const topBar = $('.top');
const mainEl = $('main');
const heroEl = $('.hero');
const heroRoom = $('.hero .room');
const man = $<HTMLImageElement>('.man');
const lpShadow = $<HTMLImageElement>('.lp-shadow');
const work = $('.work');
const about = $('.about');
const windowEl = $('.window');
const aboutMan = $<HTMLImageElement>('.about-man');
const practice = $('.practice');
const contact = $('.contact');
const contactRoom = $('.contact .room');
const contactMan = $<HTMLImageElement>('.contact-man');
const laptopEl = $('.laptop');
const glass = $('.glass');
const chartEl = $('.chart');
const showEl = $('.show');
const caseEl = $('.case');
const nameEl = $('.letters.name');
const titleEls = $$('.letters.title');
const helloEl = $('.letters.hello');
const bands = $$('.band');
const NB = bands.length;
const rows = $$('.row');
const rowsEl = $('.rows');
const rowTs = rows.map((r) => $('.row-t', r));
const bigEms = $$('.big em');
const sayEl = $('.say'), whoEl = $('.who');
const contactIn = $('.contact-in'), mailEl = $('.mail');
const sheetEls: HTMLElement[] = [];

for (const img of $$<HTMLImageElement>('img[data-src]:not(.shot)')) img.src = src(img.dataset.src!);

// ---------------------------------------------------------------- lettering that fills a width by changing its own width
const SAMPLES = [25, 40, 60, 80, 100, 120, 140, 151];
class Letters {
  spans: HTMLElement[]; table: number[][] = []; wd: number[] = []; size = 100; gap = 0; private shown = '';
  constructor(readonly el: HTMLElement) { this.spans = $$('span', el); }
  /** widths of every letter at every sample width, per 100px of size (the optical size is pinned, so they scale).
   *  Must run while nothing above the letters is scaled or turned: the laptop's are measured before it is first placed. */
  measure() {
    const el = this.el, keep = el.style.fontSize;
    el.style.fontSize = '100px';
    this.table = this.spans.map(() => []);
    for (const s of SAMPLES) {
      for (const sp of this.spans) sp.style.fontStretch = `${s}%`;
      this.spans.forEach((sp, i) => this.table[i].push(sp.getBoundingClientRect().width));
    }
    el.style.fontSize = keep; this.shown = '';
  }
  widthOf(i: number, wd: number) {
    const t = this.table[i]; wd = clamp(wd, 25, 151);
    let k = 0; while (k < SAMPLES.length - 2 && SAMPLES[k + 1] < wd) k++;
    return mix(t[k], t[k + 1], (wd - SAMPLES[k]) / (SAMPLES[k + 1] - SAMPLES[k]));
  }
  total(b: number, bias?: number[]) { let w = 0; for (let i = 0; i < this.spans.length; i++) w += this.widthOf(i, b + (bias ? bias[i] : 0)); return (w * this.size) / 100; }
  /** set every letter's width so the word is `width` wide at `size`; bias pushes single letters wider or narrower */
  fit(size: number, width: number, bias?: number[]) {
    this.size = size;
    let lo = -140, hi = 151;
    for (let n = 0; n < 22; n++) { const m = (lo + hi) / 2; if (this.total(m, bias) < width) lo = m; else hi = m; }
    const b = (lo + hi) / 2;
    this.wd = this.spans.map((_, i) => clamp(b + (bias ? bias[i] : 0), 25, 151));
    // a short word at its widest still leaves room: it goes between the letters
    const used = this.total(b, bias);
    this.gap = used < width - 0.5 ? (width - used) / (this.spans.length - 1) : 0;
    const sig = `${size.toFixed(1)}|${this.gap.toFixed(1)}|${this.wd.map((v) => v.toFixed(1)).join(',')}`;
    if (sig === this.shown) return;
    this.shown = sig;
    this.el.style.fontSize = `${size}px`;
    const last = this.spans.length - 1;
    this.spans.forEach((sp, i) => { sp.style.fontStretch = `${this.wd[i].toFixed(1)}%`; sp.style.marginRight = i < last && this.gap ? `${this.gap.toFixed(1)}px` : ''; });
  }
  /** left edge and width of every letter, from the word's left edge */
  boxes() { let x = 0; return this.spans.map((_, i) => { const w = (this.widthOf(i, this.wd[i] ?? 100) * this.size) / 100, b = [x, w] as [number, number]; x += w + this.gap; return b; }); }
  /** centre x of every letter from the word's left edge */
  centres() { return this.boxes().map(([x, w]) => x + w / 2); }
}
/** the largest size at which a word still fits `width` with its letters no narrower than `wd` */
const maxSize = (L: Letters, width: number, wd = 25) => (width / L.total(wd)) * L.size;
const nameL = new Letters(nameEl);
const titleL = titleEls.map((el) => new Letters(el));           // on a wall only on phones
const bandL = bands.map((b) => new Letters($('.band-w', b)));   // on the laptop's screen
const helloL = new Letters(helloEl);
const PAUSE = helloL.spans.findIndex((sp) => sp.classList.contains('gap'));
const helloBase = helloL.spans.map((_, i) => (i < PAUSE ? -46 : 0));   // SAY is said quietly, HELLO out loud
const HEAD = [553, 940];                                                // his head in the contact photograph, left and right edge

// cap height and where the baseline sits in a line-height:1 box, as fractions of the font size
let CAP = 0.711, BASE = 0.842;
function metrics() {
  const c = document.createElement('canvas').getContext('2d')!;
  c.font = `900 200px "Roboto Flex"`;
  const m = c.measureText('N');
  if (m.actualBoundingBoxAscent > 50) CAP = m.actualBoundingBoxAscent / 200;
  if (m.fontBoundingBoxAscent) BASE = (1 - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / 200) / 2 + m.fontBoundingBoxAscent / 200;
}

// ---------------------------------------------------------------- the laptop
const LA = art.laptop as unknown as LaptopArt;
const laptop = new Laptop(LA);
const HALF = 0.5;   // photo pieces are laid out at half their pixel size
for (const [name, kind] of [['deck', 'base'], ['side', 'base'], ['front', 'base'], ['lid', 'lid']] as const) {
  const el = $<HTMLImageElement>(`.lp.${name}`), px = LA.parts[name].px;
  el.style.width = `${px[0] * HALF}px`; el.style.height = `${px[1] * HALF}px`;
  laptop.photo(el, name, kind).w = px[0] * HALF;
  laptop.pieces[laptop.pieces.length - 1].h = px[1] * HALF;
}
laptop.pane(glass, 1216, 800);
const photoEls = $$<HTMLImageElement>('.lp');
const shellEl = $<SVGSVGElement>('.shell');
const shell = new Shell(shellEl, laptop);
let shellOn = -1, photoOn = -1;
const Q0 = LA.quat as Quat;
const Q1: Quat = euler(0, 0, 0);
const ANGLE1 = 93.5, K1 = 0.07;
const DW = 1190, DH = 770;   // its display

// ---------------------------------------------------------------- the painted world
let room: Room | null = null;
let texHero: WebGLTexture | null = null, texAbout: WebGLTexture | null = null, texContact: WebGLTexture | null = null;
const heroCoat = new Coat(PRIMER);
const windowCoat = new Coat(BONE);
const light = { x: 0, y: 0, on: 0, tx: 0, ty: 0, want: 0 };

const load = (url: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = fail; i.src = url; });

// ---------------------------------------------------------------- layout
const [PW, PH] = art.size;
const SHELF = 46;
let vw = innerWidth, vh = innerHeight;
let sc = 1, ox = 0, oy = 0;                         // hero plate on screen
let csc = 1, cox = 0, coy = 0;                      // contact plate on screen (relative to its section)
let workTop = 0, workEnd = 0, aboutTop = 0, practiceTop = 0, contactTop = 0, winTop = 0, winLeft = 0, winW = 0, winH = 0;
let stops: number[] = [0];                          // where the page may rest above the about section: the desk, each project, the list
let C = { F: 1500, x: 0, y: 0 };                    // the laptop at the end of its flight: its display covers the window
let chartW = 1100, bandMax: number[] = [];          // how wide the words on its screen run, and how big each can get
let nameGeo = { size: 300, x: 0, capTop: 0, width: 0 };
let helloGeo = { size: 300, x: 0, capTop: 0, width: 0 };
let bigTables: number[][] = [];
let pauseAt = 0;
let caseOpen = -1;                                  // the project whose own view is up (-1: none)
const WIN = { y0: 0.262 };                           // the about window starts this far down its plate
const pageTop = (el: HTMLElement) => { let y = 0; for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop; return y; };

const padOf = () => clamp(vw * 0.032, 18, 56);   // --pad, as the stylesheet computes it
function layout() {
  if (lite) { layoutLite(); return; }
  vw = document.documentElement.clientWidth; vh = innerHeight;
  root.style.setProperty('--shelf', `${SHELF}px`);
  // hero: the plate covers the screen above the shelf; the desk's front face carries on below it
  sc = Math.max(vw / PW, (vh - SHELF) / PH);
  ox = (vw - PW * sc) * 0.5; oy = 0;
  place(heroRoom, ox, oy, PW * sc, PH * sc);
  placeIn(man, art.man, sc); placeIn(lpShadow, art.shadow, sc);
  whoEl.style.display = vw / vh < 1.45 ? 'none' : '';   // in a narrow window his shoulder is where that paragraph would go

  // the work: one screen per rest, each with a strip of its paint along the bottom
  const pad = padOf();
  root.style.setProperty('--strip', `${Math.round(clamp(vh * 0.094, 66, 108))}px`);
  work.style.height = `${vh * N}px`;
  // the laptop's flight ends with its display over the whole window and a little to spare
  const cover = Math.max(vw / DW, vh / DH) * 1.04;
  C = { F: 1216 * cover, x: vw / 2, y: vh / 2 + 2 * cover };
  chartW = vw / cover - 60;
  chartFit();

  // wall lettering
  const fullW = vw - pad * 2;
  const nameCap = (770 - 205) * sc;
  nameGeo = { size: nameCap / CAP, x: pad, capTop: 205 * sc + oy, width: fullW };
  nameL.fit(nameGeo.size, nameGeo.width);

  // contact: the two words leave a pause between them, and that is where he stands
  const CP = art.contact.size;
  csc = Math.max(vw / CP[0], vh / CP[1]); coy = (vh - CP[1] * csc) * 0.35;
  const hSize = (vh * 0.235) / CAP;
  const pause = (HEAD[1] - HEAD[0]) * csc + hSize * 0.09;
  if (helloL.table.length) helloL.table[PAUSE] = SAMPLES.map(() => (pause / hSize) * 100);
  helloL.spans[PAUSE].style.width = `${pause.toFixed(1)}px`;
  helloGeo = { size: hSize, x: pad, capTop: vh * 0.115, width: fullW };
  helloL.fit(helloGeo.size, helloGeo.width, helloBase);
  const pb = helloL.boxes()[PAUSE];
  pauseAt = pb[0] + pb[1] / 2;
  cox = Math.max(0, pad + pauseAt - ((HEAD[0] + HEAD[1]) / 2) * csc);
  place(contactRoom, cox, coy, CP[0] * csc, CP[1] * csc);
  placeIn(contactMan, art.contact.man, csc);
  // the invitation takes the wall to his right
  const left = Math.min(cox + (art.contact.man[0] + art.contact.man[2]) * csc + vw * 0.035, vw * 0.62);
  contactIn.style.left = `${left.toFixed(0)}px`; contactIn.style.width = `${(vw - pad - left).toFixed(0)}px`;
  mailEl.style.fontSize = '';
  const over = mailEl.scrollWidth / Math.max(1, vw - pad - left);
  if (over > 1) mailEl.style.fontSize = `${(parseFloat(getComputedStyle(mailEl).fontSize) / over - 0.3).toFixed(1)}px`;
  fitRows();

  // about: the two lines of the title each fill the column
  fitBig(lastBig);
  // the window shows its plate from WIN.y0 down; the man keeps his place on the plate and stands out of the top
  const AP = art.about.size;
  winW = windowEl.offsetWidth;
  const asc = winW / AP[0];
  winH = AP[1] * (1 - WIN.y0) * asc;
  windowEl.style.aspectRatio = 'auto'; windowEl.style.height = `${winH}px`;
  const [mx, my, mw, mh] = art.about.man;
  Object.assign(aboutMan.style, { left: `${mx * asc}px`, top: `${(my - AP[1] * WIN.y0) * asc}px`, width: `${mw * asc}px`, height: `${mh * asc}px` });

  workTop = pageTop(work); workEnd = workTop + (N - 1) * vh;
  stops = [0, ...PAINTS.map((_, i) => workTop + i * vh)];
  aboutTop = pageTop(about); practiceTop = pageTop(practice); contactTop = pageTop(contact);
  winTop = pageTop(windowEl); winLeft = windowEl.getBoundingClientRect().left + scrollX;
  room?.resize(vw, vh, Math.min(devicePixelRatio || 1, 2));
  fitCase();
}
function place(el: HTMLElement, x: number, y: number, w: number, h: number) { Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }); }
function placeIn(el: HTMLElement, r: number[], s: number) { Object.assign(el.style, { left: `${r[0] * s}px`, top: `${r[1] * s}px`, width: `${r[2] * s}px`, height: `${r[3] * s}px` }); }

// practice: how wide each word can get before it reaches the sentence beside it
const rowWide = rows.map(() => 151);
const rowW = rows.map(() => 100), rowA = rows.map(() => 1);   // each word's width and the strength of its ink, now
function fitRows() {
  const rg = document.createRange();
  rows.forEach((_, i) => {
    const t = rowTs[i];
    const w = (st: number) => { t.style.fontStretch = `${st}%`; rg.selectNodeContents(t); return rg.getBoundingClientRect().width; };
    const w100 = w(100), w151 = w(151), space = t.clientWidth - vw * 0.02;
    rowWide[i] = clamp(100 + (51 * (space - w100)) / Math.max(1, w151 - w100), 70, 151);
    t.style.fontStretch = `${rowW[i].toFixed(2)}%`;
  });
}

// about title: each line's width per 100px of size at every sample width
function measureBig() {
  bigTables = bigEms.map((em) => {
    const keep = em.style.fontSize; em.style.fontSize = '100px';
    const t = SAMPLES.map((s) => { em.style.fontStretch = `${s}%`; return em.getBoundingClientRect().width; });
    em.style.fontSize = keep; return t;
  });
}
let lastBig = 0;
function fitBig(t: number) {
  lastBig = t;
  if (!bigTables.length) return;
  const col = ($('.big') as HTMLElement).clientWidth;
  const wd = [mix(151, 32, t), mix(32, 151, t)];
  bigEms.forEach((em, i) => {
    const tb = bigTables[i], w = clamp(wd[i], 25, 151);
    let k = 0; while (k < SAMPLES.length - 2 && SAMPLES[k + 1] < w) k++;
    const per100 = mix(tb[k], tb[k + 1], (w - SAMPLES[k]) / (SAMPLES[k + 1] - SAMPLES[k]));
    em.style.fontStretch = `${w.toFixed(1)}%`;
    em.style.fontSize = `${Math.min((col / per100) * 100, vh * 0.42).toFixed(1)}px`;
  });
}

// ---------------------------------------------------------------- scroll
// From the desk to the list of all work the page does not scroll freely: it rests at the desk, at each
// project and at the list, and one push of the wheel (or one key) carries it to the next rest. The work
// always begins with the first project. Below the list it is an ordinary page again.
const FLY = 2.9, FLY_WHEEL = 2.5, FLY_BACK = 2.3, STEP = 1.15;   // seconds: into the screen by a click, by the wheel, back out, rest to rest
const FLY_END = 0.7;     // of the way from the desk to the first project: here the screen has become the window
const RISE0 = 0.66;      // and from here the project's sheet comes up over it
const FLOOD = [0.1, 0.5];
let busy = false;        // a locked move is under way
let skip = false;        // ...and it is passing the work without stopping (desk to about, say): the laptop stays on its desk
let alias: [number, number] | null = null;   // during a move, the sheet shown in another's place, so a jump never flips through the ones between
let idle = 0;
const scrub = query.has('scrub');   // for looking at a move one frame at a time: the page may rest anywhere
const wheel = { t: 0, mag: 0, spent: false, pass: false };

const lenis = lite ? null : new Lenis({ lerp: 0.1, smoothWheel: true, virtualScroll: onVirtual });
const al = (k: number) => (alias && alias[0] === k ? alias[1] : k);
const restAt = (i: number) => (lite ? mTops[i] ?? workTop : workTop + i * vh);
const nearestStop = (y: number) => { let k = 0; stops.forEach((s, i) => { if (Math.abs(s - y) < Math.abs(stops[k] - y)) k = i; }); return k; };
const current = () => clamp(Math.round(((lenis ? lenis.scroll : scrollY) - workTop) / Math.max(1, vh)), 0, N - 1);

function jump(y: number) { lenis?.scrollTo(y, { immediate: true, force: true }); }
function travel(to: number, seconds: number, easing: (t: number) => number = inOut, done?: () => void) {
  if (!lenis) return;
  const end = () => { busy = false; skip = false; wheel.spent = true; idle = 0; done?.(); };
  if (still || Math.abs(to - lenis.scroll) < 1) { jump(to); end(); return; }
  busy = true;
  lenis.scrollTo(to, { duration: seconds, easing, lock: true, force: true, onComplete: end });
}

/** the wheel, before Lenis has it: false keeps the page where it is */
function onVirtual({ deltaY, event }: { deltaX: number; deltaY: number; event: Event }): boolean {
  if (!lenis || lite || caseOpen >= 0 || event.type !== 'wheel' || (event as WheelEvent).ctrlKey) return true;
  const now = performance.now(), mag = Math.abs(deltaY), y = lenis.scroll;
  const gap = now - wheel.t, prev = wheel.mag;
  wheel.t = now; wheel.mag = mag;
  // a new push: after a silence, or stronger than the last (a trackpad's coasting only ever fades), or a mouse wheel's next notch
  if (gap > 160 || (mag > prev * 1.3 && mag > 8) || (mag >= 50 && mag === prev && gap > 70)) { wheel.spent = false; wheel.pass = false; }
  const swallow = () => { if (event.cancelable) event.preventDefault(); return false; };
  if (busy) { wheel.spent = true; return swallow(); }
  if (y > workEnd + 2) {
    // an ordinary page down here. Coming back up, it lands on the list and stops
    if (deltaY < 0 && lenis.targetScroll + deltaY <= workEnd) { wheel.spent = true; lenis.scrollTo(workEnd, { programmatic: false, lerp: 0.1 }); return swallow(); }
    return true;
  }
  if (wheel.pass) return true;
  if (wheel.spent || mag < 3) return swallow();
  wheel.spent = true;
  if (deltaY > 0 && y >= workEnd - 2) { wheel.pass = true; return true; }   // past the last rest the push is the page's own
  step(deltaY > 0 ? 1 : -1);
  return swallow();
}

function step(dir: 1 | -1) {
  if (busy || !lenis) return;
  const k = nearestStop(lenis.scroll), to = k + dir;
  if (to < 0 || to > N) return;
  if (k === 0) fly(FLY_WHEEL);
  else if (to === 0) flyBack();
  else travel(stops[to], STEP);
}

/** the laptop leaves the desk and comes at you until its screen is the window; the first project comes up over it */
function fly(seconds = FLY) {
  if (busy || !lenis) return;
  pick(OPEN_BAND); alias = null;
  travel(stops[1], seconds, sine, () => pick(-1));
}
/** and the way back, from whichever sheet is on screen */
function flyBack() {
  if (busy || !lenis) return;
  const i = current();
  if (i) { alias = [0, i]; jump(stops[1]); }
  travel(0, FLY_BACK, sine, () => { alias = null; });
}

function go(to: string) {
  if (lite || !lenis) {
    const y = to === 'top' ? 0 : to === 'work' ? restAt(0) : to === 'about' ? aboutTop : to === 'practice' ? practiceTop : contactTop;
    scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' }); return;
  }
  if (busy) return;
  const y = lenis.scroll, here = y < workTop * 0.5 ? 'desk' : y <= workEnd + 2 ? 'work' : 'below';
  const far = (ty: number) => clamp(Math.abs(ty - lenis.scroll) / vh / 2.2, 1.2, 2.6);
  if (to === 'work') {
    if (here === 'desk') fly();
    else if (here === 'work') { const i = current(); if (i > 1) { alias = [1, i]; jump(restAt(1)); } if (i) travel(restAt(0), STEP + 0.1, inOut, () => { alias = null; }); }
    else { alias = [N - 1, 0]; travel(workEnd, far(workEnd), inOut, () => { jump(restAt(0)); alias = null; }); }   // from below, the first project is the one waiting
    return;
  }
  if (to === 'top') {
    if (here === 'work') flyBack();
    else { skip = here === 'below'; travel(0, far(0)); }
    return;
  }
  const ty = to === 'about' ? aboutTop : to === 'practice' ? practiceTop : contactTop;
  if (here === 'desk') skip = true;                                            // the laptop stays on its desk; the walls go by
  else if (here === 'work') { const i = current(); if (i < N - 1) { alias = [N - 1, i]; jump(workEnd); } }   // the sheet on screen leaves as if it were the last
  travel(ty, far(ty), inOut, () => { alias = null; });
}
for (const a of $$<HTMLAnchorElement>('[data-go]')) a.addEventListener('click', (e) => { e.preventDefault(); go(a.dataset.go!); });

// keys move it the same way the wheel does
addEventListener('keydown', (e) => {
  if (caseOpen >= 0) { if (e.key === 'Escape') closeCase(); return; }
  if (!lenis || lite || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target as HTMLElement;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  const down = e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey && t.tagName !== 'BUTTON' && t.tagName !== 'A');
  const up = e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey);
  if (!down && !up) return;
  const y = lenis.scroll;
  if (busy) { e.preventDefault(); return; }
  if (y > workEnd + 2 && !(up && y - vh * 0.9 < workEnd)) return;             // an ordinary page down there
  if (y > workEnd + 2) { e.preventDefault(); lenis.scrollTo(workEnd, { lerp: 0.1 }); return; }
  if (down && y >= workEnd - 2) return;
  e.preventDefault(); step(down ? 1 : -1);
});

// ---------------------------------------------------------------- what the hand does
let heroPick = -1;      // the band of the laptop's screen under the hand: the room takes its colour (-1: its own blue)
function pick(i: number) {
  if (i === heroPick) return;
  heroPick = i;
  heroCoat.set(i < 0 ? COBALT : BAND_PAINT[i]);
}
/** open the laptop: the work, from its first project */
function enter() {
  if (lite || !lenis) { scrollTo({ top: restAt(0), behavior: still ? 'auto' : 'smooth' }); return; }
  if (lenis.scroll < 2) fly();
}
bands.forEach((b, i) => {
  b.addEventListener('pointerenter', () => { if (!touch && !busy) pick(i); });
  b.addEventListener('pointerleave', () => { if (!touch && !busy) pick(-1); });
});
glass.addEventListener('click', enter);
chartEl.tabIndex = 0;
chartEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); enter(); } });

let px = -1, py = -1, pointerIn = false;
addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; px = e.clientX; py = e.clientY; pointerIn = true; light.tx = px; light.ty = py; light.want = 1; });
document.addEventListener('pointerleave', () => { pointerIn = false; light.want = 0; });

// the about window repaints when the hand is on it
let winPaint = -1;
windowEl.addEventListener('pointerenter', () => { winPaint = (winPaint + 1) % BAND_PAINT.length; windowCoat.set(BAND_PAINT[winPaint], 0.8); });
windowEl.addEventListener('pointerleave', () => { windowCoat.set(COBALT, 0.8); });

// practice rows: the one under the hand, or else the one passing the middle of the screen
let rowHover = -1, rowOn = -2;
rows.forEach((r, i) => {
  r.addEventListener('pointerenter', () => { rowHover = i; }); r.addEventListener('pointerleave', () => { rowHover = -1; });
  r.addEventListener('focus', () => { rowHover = i; }); r.addEventListener('blur', () => { rowHover = -1; });
});
let rowMids: number[] = [];

// ---------------------------------------------------------------- frame
let turn = 0;            // 0 at the desk, 1 with the first project on screen
let tone = '', deskTone = '';
let last = performance.now();
let introAt = -1;        // when the first coat started
const bias = nameL.spans.map(() => 0), biasH = helloL.spans.map(() => 0);
let helloShift = 0, heroText = -1;
let showOn = false, showMoving = false, away = false, lapOn = true;
const sheetAt: (number | null)[] = [];

/** practice: the row under the hand, or else the one passing the middle of the screen, takes the width.
 *  Width and ink move here, on one clock: a CSS fade beside a CSS width change tore the word in two. */
function rowsStep(y: number, dt: number) {
  if (y < practiceTop - vh || y > contactTop + vh * 0.2) return;
  let on = rowHover;
  if (on < 0) {
    const mid = y + vh * 0.5;
    if (mid > rowMids[0] - vh * 0.16 && mid < rowMids[rows.length - 1] + vh * 0.16) { let best = 1e9; rowMids.forEach((m, i) => { const d = Math.abs(m - mid); if (d < best) { best = d; on = i; } }); }
  }
  if (on !== rowOn) { rowOn = on; rows.forEach((r, i) => r.classList.toggle('on', i === on)); rowsEl.classList.toggle('has', on >= 0); }
  const narrow = lite ? 60 : 42, dim = lite ? 0.7 : 0.55, k = Math.min(1, dt * 6.5);
  for (let i = 0; i < rows.length; i++) {
    const w = on < 0 ? 100 : i === on ? rowWide[i] : narrow, a = on < 0 || i === on ? 1 : dim;
    if (w === rowW[i] && a === rowA[i]) continue;
    rowW[i] += (w - rowW[i]) * k; rowA[i] += (a - rowA[i]) * k;
    if (Math.abs(w - rowW[i]) < 0.05) rowW[i] = w;
    if (Math.abs(a - rowA[i]) < 0.003) rowA[i] = a;
    rowTs[i].style.fontStretch = `${rowW[i].toFixed(2)}%`;
    rowTs[i].style.color = `rgba(244,239,228,${rowA[i].toFixed(3)})`;
  }
}

/** the laptop's screen: a poster in four bands of paint. The band under the hand grows and the room takes
 *  its colour; when the laptop is opened, the band that says WORK takes the whole screen. */
const restH = bands.map(() => DH / NB);   // band heights with no hand on them
const hov = bands.map(() => DH / NB);     // ...and as the hand has left them
const HOT = 2.7;         // the band under the hand takes this many times its share
const NARROW = 40;       // a word on the screen grows with its band until its letters are this narrow, and no further
const FILL = 0.78;       // how much of its band's height a word's capitals take
let chartSig = '';
/** set like a poster: one letter width for all four words, each filling the line, so a short word gets a tall band */
function chartFit() {
  if (!bandL[0].table.length) return;
  bandMax = bandL.map((L) => maxSize(L, chartW, NARROW));
  const at = (wd: number) => bandL.map((L) => (maxSize(L, chartW, wd) * CAP) / FILL);
  let lo = 25, hi = 151;
  for (let n = 0; n < 20; n++) { const m = (lo + hi) / 2; if (at(m).reduce((a, b) => a + b, 0) > DH) lo = m; else hi = m; }
  const hs = at((lo + hi) / 2), sum = hs.reduce((a, b) => a + b, 0);
  hs.forEach((v, i) => { restH[i] = (v / sum) * DH; hov[i] = restH[i]; });
  chartSig = '';
}
function chartStep(dt: number, now: number) {
  const k = Math.min(1, dt * 8), breathe = heroPick < 0 && !still && !lite && turn === 0;
  let sum = 0, all = 0;
  for (let i = 0; i < NB; i++) all += restH[i] * (i === heroPick ? HOT : 1);
  for (let i = 0; i < NB; i++) {
    let want = (restH[i] * (i === heroPick ? HOT : 1) * DH) / all;
    if (breathe) want *= 1 + 0.075 * Math.sin(now * 0.0008 + i * 1.9);
    hov[i] += (want - hov[i]) * k; sum += hov[i];
  }
  const fl = smooth(span(turn, FLOOD[0], FLOOD[1]));
  const hs = hov.map((v, i) => mix((v / sum) * DH, i === OPEN_BAND ? DH : 0, fl));
  const sig = hs.map((v) => v.toFixed(1)).join();
  if (sig === chartSig) return;
  chartSig = sig;
  let top = 0;
  for (let i = 0; i < NB; i++) {
    const hh = hs[i], b = bands[i], L = bandL[i];
    b.style.top = `${top.toFixed(2)}px`; b.style.height = `${(hh + 1).toFixed(2)}px`;
    if (hh > 6) {
      const size = Math.min((hh * FILL) / CAP, bandMax[i] ?? 300);
      L.fit(size, chartW);
      L.el.style.transform = `translate(${((DW - chartW) / 2).toFixed(1)}px,${((hh - CAP * size) / 2 - (BASE - CAP) * size).toFixed(1)}px)`;
    }
    top += hh;
  }
}

/** the films of the sites: only the one whose sheet has the window to itself runs; one that leaves the screen goes back to its start */
const films: HTMLVideoElement[] = [];
let filmOn = -1;
function filmLoad(k: number) { const v = films[k]; if (v && !v.getAttribute('src')) { v.preload = 'auto'; v.src = filmSrc(projects[k].slug); } }
function filmStep(k: number) {
  if (k === filmOn) return;
  films[filmOn]?.pause();
  filmOn = k;
  const v = films[k];
  if (!v) return;
  filmLoad(k); filmLoad(k + 1);
  v.play().catch(() => {});
}

/** the work: which sheets are on screen and where */
function showStep(y: number, p: number) {
  const rise = span(turn, RISE0, 1), over = Math.max(0, y - workEnd);
  const on = !skip && rise > 0 && over < vh;
  if (on !== showOn) { showOn = on; showEl.style.display = on ? 'block' : 'none'; }
  if (!on) { filmStep(-1); return; }
  const i = Math.min(Math.floor(p), N - 1), f = p - i;
  const under = al(i), rising = f > 0.0005 ? al(i + 1) : -1;
  for (let k = 0; k < N; k++) {
    let ty: number | null = null;
    if (k === rising) ty = (1 - f) * vh;
    else if (k === under) ty = (i === 0 ? (1 - rise) * vh : 0) - (rising >= 0 ? f * vh * 0.08 : 0) - over;
    if (ty !== null) ty = Math.round(ty * 2) / 2;
    if (ty === sheetAt[k]) continue;
    sheetAt[k] = ty;
    const el = sheetEls[k];
    if (ty === null) { el.style.visibility = 'hidden'; const v = films[k]; if (v && v.currentTime > 0) { v.pause(); v.currentTime = 0; } }
    else { el.style.visibility = 'visible'; el.style.zIndex = k === rising ? '2' : '1'; el.style.transform = `translate3d(0,${ty}px,0)`; }
  }
  const moving = busy || rise < 1 || rising >= 0;
  if (moving !== showMoving) { showMoving = moving; showEl.classList.toggle('moving', moving); }
  filmStep(moving || still || caseOpen >= 0 || over > 0 ? -1 : under);
}

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  lenis?.raf(now);
  const y = lenis ? lenis.scroll : scrollY;
  turn = skip ? 0 : clamp(y / Math.max(1, workTop));
  const over = y - workEnd;
  const p = clamp((y - workTop) / vh, 0, N - 1);
  const i0 = Math.min(Math.floor(p), N - 1), i1 = Math.min(i0 + 1, N - 1), f = p - i0;

  // ---- the laptop
  const showLaptop = skip ? y < vh * 1.2 : turn < 1;
  if (showLaptop !== lapOn) { lapOn = showLaptop; laptopEl.style.display = showLaptop ? '' : 'none'; }
  if (showLaptop) {
    // it lifts off the desk, turns to face you and keeps coming: e runs out as its display covers the window
    const t = span(turn, 0, FLY_END), e = 1 - Math.pow(1 - t, 1.7), r = smooth(span(turn, 0, 0.5)), m = smooth(span(turn, 0, 0.62));
    const F0 = LA.F * sc;
    const a0: [number, number] = [ox + LA.a[0] * sc, oy + LA.a[1] * sc - (skip ? y : 0)];
    const pose: Pose = {
      q: slerp(Q0, Q1, r),
      a: [mix(a0[0], C.x, m), mix(a0[1], C.y, m) - Math.sin(t * Math.PI) * vh * 0.03],
      F: F0 * Math.pow(C.F / F0, e),
      k: mix(LA.k, K1, r),
      angle: mix(LA.angle, ANGLE1, r),
    };
    laptop.place(pose);
    // facing you, the photographed pieces give way to the same faces drawn clean
    const drawn = smooth(span(turn, 0.22, 0.4)), photo = 1 - smooth(span(turn, 0.4, 0.48));
    if (drawn !== shellOn) { shellOn = drawn; shellEl.style.opacity = drawn.toFixed(3); shellEl.style.visibility = drawn > 0 ? 'visible' : 'hidden'; }
    if (photo !== photoOn) { photoOn = photo; for (const el of photoEls) el.style.opacity = photo.toFixed(3); }
    if (drawn > 0) shell.draw(pose, smooth(span(turn, 0.34, 0.5)));
    chartStep(dt, now);
    lpShadow.style.opacity = `${skip ? 0.9 : 0.9 * (1 - span(turn, 0, 0.06))}`;
  }

  // ---- the work, one sheet per rest
  showStep(y, p);
  const gone = !skip && turn > 0.3 && over < vh * 0.55;   // the header steps aside while the work has the screen
  if (gone !== away) { away = gone; topBar.classList.toggle('away', gone); }

  // a hand on the scrollbar can leave the page between two rests: when it lets go, the nearest one takes it
  if (lenis && !busy && !scrub && caseOpen < 0 && y > 0.5 && y < workEnd + vh * 0.12 && lenis.isScrolling === false) {
    const k = y > workEnd ? N : nearestStop(y), d = Math.abs(stops[k] - y);
    if (d > 1) { idle += dt; if (idle > 0.22) travel(stops[k], clamp((d / vh) * 1.6, 0.5, 1.4)); } else idle = 0;
  } else idle = 0;

  // the words at the desk leave before they reach the header
  const ht = 1 - smooth(span(y, vh * 0.1, vh * 0.3));
  if (ht !== heroText) { heroText = ht; sayEl.style.opacity = ht.toFixed(3); whoEl.style.opacity = (ht * 0.86).toFixed(3); }

  // ---- wall lettering
  // the name: letters widen under the hand, the rest give way
  const nameOn = y < vh;
  if (nameOn) {
    const cs = nameL.centres();
    const near = pointerIn && turn < 0.2 ? clamp(1 - Math.abs(py - (nameGeo.capTop + nameGeo.size * CAP * 0.5)) / (vh * 0.42)) : 0;
    let moving = false;
    for (let i = 0; i < bias.length; i++) {
      const d = (px - (nameGeo.x + cs[i])) / (vw * 0.13);
      const want = near * 78 * Math.exp(-d * d);
      const nb = bias[i] + (want - bias[i]) * Math.min(1, dt * 7);
      if (Math.abs(nb - bias[i]) > 0.02) moving = true;
      bias[i] = nb;
    }
    if (moving) nameL.fit(nameGeo.size, nameGeo.width, bias);
    nameEl.style.transform = `translate3d(${nameGeo.x}px,${(nameGeo.capTop - (BASE - CAP) * nameGeo.size - y).toFixed(2)}px,0)`;
  }
  nameEl.style.visibility = nameOn ? '' : 'hidden';

  // hello, on the contact wall
  const helloOn = y > contactTop - vh;
  helloEl.style.visibility = helloOn ? '' : 'hidden';
  if (helloOn) {
    const cs = helloL.centres();
    const near = pointerIn ? clamp(1 - Math.abs(py - (contactTop - y + helloGeo.capTop + helloGeo.size * CAP * 0.5)) / (vh * 0.4)) : 0;
    let moving = false;
    for (let i = 0; i < biasH.length; i++) {
      const d = (px - (helloGeo.x + helloShift + cs[i])) / (vw * 0.12);
      const want = i === PAUSE ? 0 : near * 70 * Math.exp(-d * d);
      const nb = biasH[i] + (want - biasH[i]) * Math.min(1, dt * 7);
      if (Math.abs(nb - biasH[i]) > 0.02) moving = true;
      biasH[i] = nb;
    }
    if (moving) { helloL.fit(helloGeo.size, helloGeo.width, biasH.map((v, i) => v + helloBase[i])); const b = helloL.boxes()[PAUSE]; helloShift = pauseAt - (b[0] + b[1] / 2); }
    helloEl.style.transform = `translate3d(${(helloGeo.x + helloShift).toFixed(2)}px,${(contactTop - y + helloGeo.capTop - (BASE - CAP) * helloGeo.size).toFixed(2)}px,0)`;
  }

  // ---- about: the title's two lines trade widths as the section passes
  const ab = span(y, aboutTop - vh * 0.75, aboutTop + vh * 0.25);
  if (y > aboutTop - vh * 1.2 && y < practiceTop) {
    const t = smooth(span(ab, 0.3, 1));
    if (Math.abs(t - lastBig) > 0.002) fitBig(t);
  }

  // ---- practice rows
  rowsStep(y, dt);

  // ---- paint
  if (introAt >= 0 && heroCoat.to === PRIMER && now - introAt > 60) heroCoat.set(COBALT, 1.05);
  heroCoat.step(dt); windowCoat.step(dt);
  if (ab > 0.34 && windowCoat.to === BONE) windowCoat.set(COBALT, 1.1);
  if (ab < 0.05 && windowCoat.to !== BONE && winPaint < 0) { windowCoat.from = BONE; windowCoat.to = BONE; windowCoat.climb = 1; }
  light.on += (light.want * (turn < 0.5 || y > contactTop - vh * 0.6 ? 1 : 0.45) - light.on) * Math.min(1, dt * 4);
  light.x += (light.tx - light.x) * Math.min(1, dt * 9); light.y += (light.ty - light.y) * Math.min(1, dt * 9);

  const c0 = PAINTS[al(i0)], c1 = PAINTS[al(i1)];
  const covered = showOn && y >= workTop && over <= 0;   // a sheet has the whole window: nothing of the walls shows
  if (room && texHero && !covered) {
    room.light = [light.x, light.y, 0.17 * light.on];
    const sheets: Sheet[] = [
      { top: -1e5, plate: { tex: texHero, x: ox, y: oy - y, w: PW * sc, h: PH * sc }, from: heroCoat.from, to: heroCoat.to, climb: heroCoat.climb },
      { top: workTop - y, from: c0, to: c1, climb: f, fall: art.front, fallLen: vh * 0.36, seam: true },
      { top: aboutTop - y, from: BONE, to: BONE, climb: 1, seam: true },
    ];
    if (texAbout) {
      const asc = winW / art.about.size[0];
      const wy = winTop - y;
      sheets.push({ top: -1e5, clip: { x: winLeft, y: wy, w: winW, h: winH }, plate: { tex: texAbout, x: winLeft, y: wy - art.about.size[1] * WIN.y0 * asc, w: winW, h: art.about.size[1] * asc }, from: windowCoat.from, to: windowCoat.to, climb: windowCoat.climb });
    }
    sheets.push({ top: practiceTop - y, from: COBALT, to: COBALT, climb: 1, seam: true });
    if (texContact) sheets.push({ top: contactTop - y, plate: { tex: texContact, x: cox, y: contactTop - y + coy, w: art.contact.size[0] * csc, h: art.contact.size[1] * csc }, from: COBALT, to: COBALT, climb: 1, blend: vh * 0.34 });
    room.draw(sheets);
  }

  // ---- the header's colour follows the paint behind it
  const topPaint: RGB = y < workTop - 40 ? heroCoat.now : y < aboutTop - 40 ? (f > 0.5 ? c1 : c0) : y < practiceTop - 40 ? BONE : COBALT;
  const t2 = lum(topPaint) > 0.5 ? 'ink' : 'cream';
  if (t2 !== tone) { tone = t2; topBar.dataset.tone = t2; }
  // and so do the words and the name at the desk, when the room takes a light coat
  const t3 = lum(heroCoat.now) > 0.5 ? 'ink' : 'cream';
  if (t3 !== deskTone) { deskTone = t3; heroEl.dataset.tone = t3; nameEl.dataset.tone = t3; }

  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- the work, built for a desk
// Each of the first projects becomes a sheet the size of the window: its site, and under it a strip of the
// project's paint with its number, name, a sentence, the facts and the way in. The last sheet is the list
// of everything.
function buildShow() {
  projects.slice(0, FEAT).forEach((p, i) => {
    const sheet = mk('article', 'sheet'); sheet.dataset.i = String(i); sheet.style.visibility = 'hidden'; paintOf(sheet, p);
    const view = btn('sheet-pg'); view.setAttribute('aria-label', `Open ${p.name}`);
    if (p.anchor) view.style.setProperty('--at', p.anchor);
    // the site, filmed from its first screen to its last. Until the film has a frame to show, its first frame as a picture
    const v = mk('video'); v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'none'; v.tabIndex = -1; v.setAttribute('aria-hidden', 'true'); v.disablePictureInPicture = true;
    view.append(pic(`w-${p.slug}-wide`, p.alt), v); view.addEventListener('click', () => openCase(i));
    films.push(v);
    const n = mk('p', 'cap-n'); n.append(pad2(i + 1), mk('span', '', ` / ${pad2(FEAT)}`));
    const meta = mk('p', 'meta-i'); meta.innerHTML = p.meta;
    const open = btn('open', 'Open project'); open.addEventListener('click', () => openCase(i));
    const next = btn('next'); next.append('Next', mk('b', '', i + 1 < FEAT ? projects[i + 1].name : 'All work'), mk('i'));
    next.addEventListener('click', () => step(1));
    const strip = mk('footer', 'strip'); strip.append(n, mk('h2', '', p.name), mk('p', 'cap-d', p.line), meta, open, next);
    sheet.append(view, strip);
    showEl.append(sheet); sheetEls.push(sheet); sheetAt.push(null);
  });
  const sheet = mk('article', 'sheet index'); sheet.dataset.i = String(FEAT); sheet.style.visibility = 'hidden';
  sheet.append(buildIndex(true));
  showEl.append(sheet); sheetEls.push(sheet); sheetAt.push(null);
  $('.stage').remove();
}

/** every project in one list. With `preview`, the one under the hand shows its site beside the list. */
const indexImgs: HTMLImageElement[] = [];
function buildIndex(preview: boolean) {
  const box = mk('div', 'ix'), head = mk('header', 'ix-h'), list = mk('ol', 'ix-list');
  head.append(mk('p', '', 'All work'), mk('p', '', `${projects.length} projects, ${projects[projects.length - 1].year} to ${projects[0].year}`));
  const view = mk('figure', 'ix-view'), frameEl = mk('div', 'ix-frame'), line = mk('figcaption', 'ix-line');
  let z = 1, shown = -1;
  const show = (i: number) => {
    if (!preview || i === shown) return;
    shown = i;
    const im = indexImgs[i];
    // it comes up over the one that was there
    im.style.transition = 'none'; im.style.transform = 'translate3d(0,101%,0)'; im.style.zIndex = String(++z);
    void im.offsetWidth;
    im.style.transition = ''; im.style.transform = '';
    line.textContent = projects[i].line;
  };
  projects.forEach((p, i) => {
    const li = mk('li'), b = btn('ix-r'); paintOf(b, p);
    b.append(mk('span', 'ix-n', pad2(i + 1)), mk('b', 'ix-t', p.name), mk('span', 'ix-k', p.kind), mk('span', 'ix-yr', p.year));
    b.addEventListener('pointerenter', () => show(i)); b.addEventListener('focus', () => show(i));
    b.addEventListener('click', () => openCase(i));
    li.append(b); list.append(li);
    if (preview) { const im = mk('img'); im.alt = ''; im.decoding = 'async'; im.draggable = false; im.dataset.k = `w-${p.slug}-s`; indexImgs.push(im); frameEl.append(im); }
  });
  box.append(head, list);
  if (preview) { view.append(frameEl, line); box.append(view); show(Math.min(FEAT, projects.length - 1)); }
  return box;
}

// ---------------------------------------------------------------- one project, whole
// A sheet that comes up over everything: the name, what it was, and the site from top to bottom in pictures.
// It links nowhere: the project is here. The next project rises over the one you were reading.
const CASE_MOVE = 1250;   // ms a sheet takes to come up or go down, and a little more
let caseAt = 0, caseZ = 1, caseUntil = 0;
let caseFocus: HTMLElement | null = null;
const caseLayers = [0, 1].map(() => { const l = mk('div', 'case-l'), s = mk('div', 'case-sc'); s.setAttribute('data-lenis-prevent', ''); l.append(s); caseEl.append(l); return { l, s, L: null as Letters | null }; });
const behind = () => [mainEl, topBar, showEl, laptopEl];

function renderCase(to: HTMLElement, i: number) {
  const p = projects[i], nx = projects[(i + 1) % projects.length];
  const bar = mk('header', 'case-bar');
  const x = btn('case-x', 'Back to the work'); x.addEventListener('click', closeCase);
  const nb = btn('case-nx'); nb.append('Next', mk('b', '', nx.name)); nb.addEventListener('click', () => openCase(nx.i));
  bar.append(x, mk('p', 'case-id', `${pad2(i + 1)} / ${pad2(projects.length)}`), nb);
  const head = mk('section', 'case-head');
  const t = mk('h2', 'case-t'); t.setAttribute('aria-label', p.name);
  if (/[\u00c0-\u00dd]/.test(p.name.toUpperCase())) t.classList.add('acc');   // an accent stands above the capitals: it needs the room
  for (const ch of p.name.toUpperCase()) { const s = mk('span', '', ch); s.setAttribute('aria-hidden', 'true'); t.append(s); }
  const txt = mk('div', 'case-txt'); txt.append(mk('p', 'case-lead', p.line), mk('p', '', p.more));
  const meta = mk('p', 'meta-i'); meta.innerHTML = p.meta;
  head.append(t, txt, meta);
  const frames = mk('ol', 'case-frames');
  for (let k = 0; k < FRAMES; k++) { const li = mk('li'); li.append(pic(`w-${p.slug}-${k}`, k ? `${p.name}, further down the page` : p.alt, k > 1)); frames.append(li); }
  const foot = mk('footer', 'case-foot');
  const nxt = btn('case-next'); paintOf(nxt, nx); nxt.append(mk('span', '', 'Next project'), mk('b', '', nx.name)); nxt.addEventListener('click', () => openCase(nx.i));
  const back = btn('case-back', 'Back to the work'); back.addEventListener('click', closeCase);
  foot.append(back, nxt);
  to.replaceChildren(bar, head, frames, foot);
  return t;
}
/** the project's name fills the sheet's width */
function fitCase() {
  if (caseOpen < 0) return;
  const c = caseLayers[caseAt];
  if (!c.L) return;
  const head = c.L.el.parentElement!, w = head.clientWidth - parseFloat(getComputedStyle(head).paddingLeft) * 2;
  c.L.fit(Math.min(maxSize(c.L, w, 32), (innerHeight * (lite ? 0.18 : 0.3)) / CAP), w);
}
function openCase(i: number) {
  const now = performance.now();
  if (busy || now < caseUntil) return;
  caseUntil = now + (still ? 0 : CASE_MOVE);
  const first = caseOpen < 0, prev = caseLayers[caseAt];
  if (!first) caseAt = 1 - caseAt;
  const c = caseLayers[caseAt];
  caseOpen = i;
  caseEl.hidden = false;
  paintOf(c.l, projects[i]);
  c.L = new Letters(renderCase(c.s, i)); c.L.measure(); fitCase();
  c.s.scrollTop = 0;
  // from below the window, over whatever is there
  c.l.style.transition = 'none'; c.l.classList.remove('up'); c.l.style.zIndex = String(++caseZ);
  void c.l.offsetWidth;
  c.l.style.transition = ''; c.l.classList.add('up');
  if (first) {
    caseFocus = document.activeElement as HTMLElement | null;
    lenis?.stop(); root.classList.add('case-on');
    for (const el of behind()) el.toggleAttribute('inert', true);
  } else setTimeout(() => { if (caseLayers[caseAt] !== prev && caseOpen >= 0) { prev.l.style.transition = 'none'; prev.l.classList.remove('up'); prev.s.replaceChildren(); prev.L = null; void prev.l.offsetWidth; prev.l.style.transition = ''; } }, CASE_MOVE);
  setTimeout(() => $('.case-x', c.s)?.focus({ preventScroll: true }), 60);
}
function closeCase() {
  const now = performance.now();
  if (caseOpen < 0 || now < caseUntil) return;
  caseUntil = now + (still ? 0 : CASE_MOVE);
  caseOpen = -1;
  for (const c of caseLayers) c.l.classList.remove('up');
  for (const el of behind()) el.toggleAttribute('inert', false);
  lenis?.start(); root.classList.remove('case-on'); wheel.spent = true;
  caseFocus?.focus?.({ preventScroll: true });
  setTimeout(() => { if (caseOpen < 0) { caseEl.hidden = true; for (const c of caseLayers) { c.s.replaceChildren(); c.L = null; } } }, CASE_MOVE);
}

/** an uneven painted edge for the top of a sheet */
function paintedEdge() {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pts: string[] = []; let v = 5;
  for (let i = 0; i <= 48; i++) { v = clamp(v + (rnd() - 0.5) * 5, 0, 11); pts.push(`${((i / 48) * 100).toFixed(2)}% ${v.toFixed(1)}px`); }
  root.style.setProperty('--edge', `polygon(${pts.join(',')},100% 100%,0 100%)`);
}

// ---------------------------------------------------------------- phones and small windows
// The same rooms without the painted canvas or the travelling laptop. Every wall is a plain coat,
// each project is a sheet that rises over the one before it (the browser does that, not a script),
// and all a script still moves is the about title and the practice rows.
const mBlocks: HTMLElement[] = [];
let mTops: number[] = [];

function buildLite() {
  const make = (cls: string, ...kids: Node[]) => { const d = mk('div', cls); d.append(...kids); return d; };
  $<HTMLImageElement>('.hero .plate-img').src = src('plate-s');
  $<HTMLImageElement>('.window .plate-img').src = src('about-s');
  heroRoom.insertBefore(nameEl, lpShadow);                  // plate, lettering, man: in that order
  const wrap = make('m-work');
  projects.slice(0, FEAT).forEach((p, i) => {
    const b = mk('article', 'm-proj'); b.dataset.i = String(i); paintOf(b, p);
    // the name lettered on the sheet: a shade off its paint
    const l = p.tone === 'ink' ? p.rgb.map((v, k) => mix(v, [0.85, 0.3, 0][k], 0.6)) : p.rgb.map((v) => mix(v, 1, 0.3));
    b.style.setProperty('--l', `rgb(${l.map((v) => Math.round(v * 255)).join(',')})`);
    const n = mk('p', 'cap-n'); n.append(pad2(i + 1), mk('span', '', ` / ${pad2(FEAT)}`));
    const meta = mk('p', 'meta-i'); meta.innerHTML = p.meta;
    const screen = btn('m-screen'); screen.setAttribute('aria-label', `Open ${p.name}`);
    screen.append(pic(`w-${p.slug}-s`, p.alt, i > 0)); screen.addEventListener('click', () => openCase(i));
    const open = btn('open', 'Open project'); open.addEventListener('click', () => openCase(i));
    titleEls[i].setAttribute('aria-hidden', 'true');
    b.append(make('m-head', n, meta), titleEls[i], make('m-dev', screen, make('m-base')), make('m-txt', mk('h2', '', p.name), mk('p', 'cap-d', p.line), open));
    wrap.append(b); mBlocks.push(b);
  });
  const ix = mk('article', 'm-proj m-index'); ix.append(buildIndex(false));
  wrap.append(ix); mBlocks.push(ix);
  $('.stage').remove();
  work.append(wrap);
  helloEl.setAttribute('aria-hidden', 'true');
  contact.insertBefore(helloEl, contact.firstChild);
}

function layoutLite() {
  vw = document.documentElement.clientWidth; vh = innerHeight;
  const pad = padOf(), fullW = vw - pad * 2;
  // the room, wide enough to hold the laptop and the man; his head comes up into the middle of the name
  const X0 = 440, X1 = 2990;
  sc = Math.max(vw / PW, Math.min(vw / (X1 - X0), (vh * 0.5) / 1500));
  ox = clamp(vw / 2 - ((X0 + X1) / 2) * sc, vw - PW * sc, 0);
  const nSize = Math.min(maxSize(nameL, fullW) * 0.9, (vh * 0.2) / CAP), capTop = 78;
  nameL.fit(nSize, fullW);
  oy = capTop + nSize * CAP * 0.8 - 542 * sc;
  place(heroRoom, ox, oy, PW * sc, PH * sc);
  placeIn(man, art.man, sc); placeIn(lpShadow, art.shadow, sc);
  nameEl.style.transform = `translate3d(${(pad - ox).toFixed(1)}px,${(capTop - (BASE - CAP) * nSize - oy).toFixed(1)}px,0)`;
  const roomH = oy + PH * sc;
  heroEl.style.setProperty('--room', `${roomH.toFixed(0)}px`);
  laptopEl.style.height = `${roomH.toFixed(0)}px`;
  chartW = DW - 110; chartFit();
  chartStep(0, 0);
  laptop.place({ q: Q0, a: [ox + LA.a[0] * sc, oy + LA.a[1] * sc], F: LA.F * sc, k: LA.k, angle: LA.angle });

  // the project sheets: one size of lettering for all of them, and the site on a drawn laptop
  const tSize = Math.min(Math.min(...titleL.map((L) => maxSize(L, fullW))) * 0.94, (vh * 0.17) / CAP);
  titleL.forEach((L) => L.fit(tSize, fullW));
  const dev = Math.min(fullW / 1.1, 620, vh * 0.42 * 1.52);
  root.style.setProperty('--dev', `${dev.toFixed(1)}px`);
  for (const b of mBlocks) b.style.top = `${Math.min(0, vh - b.offsetHeight)}px`;   // a sheet taller than the screen still shows its foot

  // about: the photograph whole, minus the empty wall above his head
  fitBig(lastBig);
  const AP = art.about.size;
  winW = windowEl.offsetWidth;
  windowEl.style.aspectRatio = 'auto'; windowEl.style.height = `${((winW * AP[1] * 0.9) / AP[0]).toFixed(0)}px`;
  fitRows();
  helloL.fit(Math.min(maxSize(helloL, fullW) * 0.92, (vh * 0.17) / CAP), fullW);

  workTop = pageTop(work); aboutTop = pageTop(about); practiceTop = pageTop(practice); contactTop = pageTop(contact);
  let t = pageTop(work); mTops = mBlocks.map((b) => { const at = t; t += b.offsetHeight; return at; });
  fitCase();
}

function frameLite(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  lenis?.raf(now);
  const y = lenis ? lenis.scroll : scrollY;
  if (y > aboutTop - vh * 1.2 && y < practiceTop) { const t = smooth(span(y, aboutTop - vh * 0.5, aboutTop + vh * 0.2)); if (Math.abs(t - lastBig) > 0.01) fitBig(t); }
  rowsStep(y, dt);
  let paint: RGB = COBALT;
  if (y >= aboutTop - 30 && y < practiceTop - 30) paint = BONE;
  else if (y < aboutTop - 30) for (let i = 0; i < mBlocks.length; i++) if (y >= mTops[i] - 30) paint = PAINTS[i];
  const t2 = lum(paint) > 0.5 ? 'ink' : 'cream';
  if (t2 !== tone) { tone = t2; topBar.dataset.tone = t2; }
  requestAnimationFrame(frameLite);
}

// ---------------------------------------------------------------- start
const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }, { rootMargin: '0px 0px -12% 0px' });

async function start() {
  // the painted canvas first: without it this is the phone's version, and that has to be known before anything is built
  if (!lite) {
    try { room = new Room(canvas, COBALT); } catch (err) { console.warn('[navarro] no painted canvas, falling back to plain pictures', err); room = null; lite = true; }
  }
  root.classList.toggle('lite', lite);
  await Promise.all([document.fonts.load('900 100px "Roboto Flex"'), document.fonts.load('400 16px "Roboto Flex"'), document.fonts.load('400 12px "Roboto Mono"')]).catch(() => {});
  paintedEdge();
  if (lite) buildLite(); else buildShow();   // before anything is measured: on phones the lettering moves out of a layer they do not draw
  metrics();
  [nameL, ...(lite ? titleL : []), ...bandL, helloL].forEach((L) => L.measure());   // and before the laptop is placed: its screen is still flat here
  measureBig();

  if (room) {
    try {
      const [plate] = await Promise.all([load(src('plate')), man.decode().catch(() => {}), ...$$<HTMLImageElement>('.lp').map((i) => i.decode().catch(() => {}))]);
      texHero = room.plate(plate as HTMLImageElement);
      load(src('about')).then((i) => { texAbout = room!.plate(i); });
      load(src('contact')).then((i) => { texContact = room!.plate(i); });
    } catch (err) { console.warn('[navarro] the room photograph did not load', err); }
  }
  layout();
  if (lite) layout();   // once more: the first pass changed the height of things the second one measures
  rowMids = rows.map((r) => pageTop(r) + r.offsetHeight / 2);
  for (const el of $$('.reveal, .fade')) io.observe(el);
  document.body.classList.remove('intro');
  root.classList.add('go');
  introAt = performance.now();
  if (still || lite) { heroCoat.from = COBALT; heroCoat.to = COBALT; heroCoat.climb = 1; }
  last = performance.now();
  requestAnimationFrame(lite ? frameLite : frame);
  // the pictures of the sites: decoded now, not at the moment a sheet comes up; the list's can wait a little longer
  setTimeout(() => { for (const i of $$<HTMLImageElement>('.sheet-pg img')) i.decode?.().catch(() => {}); filmLoad(0); }, 1600);
  setTimeout(() => { for (const i of indexImgs) i.src = src(i.dataset.k!); }, 3200);
}
addEventListener('resize', () => {
  // on a phone the address bar sliding away is a resize too: only a change of width is worth laying out again
  if (lite && document.documentElement.clientWidth === vw) return;
  const at = lenis && !lite && !busy && lenis.scroll <= workEnd + 2 ? nearestStop(lenis.scroll) : -1;
  layout(); if (lite) layout();
  rowMids = rows.map((r) => pageTop(r) + r.offsetHeight / 2);
  if (at >= 0) jump(stops[at]);   // the rests moved with the window's height
});
start();

if (query.has('debug')) Object.assign(window, { navarro: { lenis, laptop, heroCoat, windowCoat, pick, go, fly, flyBack, step, openCase, closeCase, restAt, state: () => ({ turn, vw, vh, sc, ox, C, workTop, workEnd, aboutTop, practiceTop, contactTop, tone, busy, skip, alias, stops, caseOpen }) } });
