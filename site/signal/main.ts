// SIGNAL: a listening station. Pixel cells are the signal itself and nothing else:
//  1 carrier    a live waveform of pixel plasma running behind the title, swells of signal
//               crossing it; it reaches for the cursor, and a moving cursor pushes it.
//  2 on air     a television standing in the surf; the camera pushes in while a message
//               types itself on the screen, until the screen glows into the page.
//  3 between    on that paper, a night log in ghost type inks itself in as it is read;
//    the lines  eight of its letters are pixels, and they lift out to spell the reply.
//  4 stations   scrolling tunes through four stations; each photograph is handed to the
//               next by a band of pixel plasma rising through the frame.
//  5 over       interference rings from a mast and from the cursor; a click sends a pulse.
import '@fontsource-variable/mona-sans/wdth.css';
import '@fontsource/martian-mono/400.css';
import Lenis from 'lenis';
import { Grid, Renderer, hex, type Pic, type RGB, type Rect } from './gl';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}signal/`;
const $ = <T extends Element>(q: string, r: ParentNode = document) => r.querySelector(q) as T;
const lite = matchMedia('(pointer: coarse), (max-width: 760px)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]signal|public[\\/]signal)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/signal/');
  if (!mine) return new Promise<void>(() => {});
});

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
const hash = (x: number, y: number, z = 0) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const box = (el: Element): Rect => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };

// ------------------------------------------------------------- palettes --
const PAPER = hex('#f3f2ee');
const BLUE: RGB[] = ['#2b2fe0', '#4f7bff', '#97c6ff', '#e2f0ff', '#0d0d14', '#ff4a3d'].map(hex);

// ---------------------------------------------------------------- setup --
const canvas = $<HTMLCanvasElement>('canvas.gl');
const R = new Renderer(canvas, lite ? 1.5 : 2);
let CELL = 10, GAP = 1.7;
const sizeCells = () => {
  CELL = lite ? clamp(Math.round(innerWidth / 52), 6, 9) : clamp(Math.round(innerWidth / 112), 9, 16);
  GAP = Math.max(1, CELL * 0.17);
};
sizeCells();

const pointer = { x: -1e4, y: -1e4, vx: 0, vy: 0, on: false, moved: 0 };
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  if (pointer.on) { pointer.vx += e.clientX - pointer.x; pointer.vy += e.clientY - pointer.y; }
  pointer.x = e.clientX; pointer.y = e.clientY; pointer.on = true; pointer.moved = performance.now();
}, { passive: true });
document.addEventListener('pointerleave', () => { pointer.on = false; });

const lenis = calm || lite ? null : new Lenis({ lerp: 0.09, wheelMultiplier: 0.9 });
(window as unknown as { __lenis: Lenis | null }).__lenis = lenis;
if (import.meta.env.DEV) setTimeout(() => { (window as unknown as { __hero: unknown }).__hero = hero; });

// ------------------------------------------------------------ the type --
function fit() {
  for (const g of document.querySelectorAll<HTMLElement>('.giant')) {
    const s = g.querySelector('span')!;
    g.style.fontSize = '100px';
    const w = s.scrollWidth || s.getBoundingClientRect().width;
    g.style.fontSize = `${(100 * innerWidth * 0.975) / Math.max(1, w)}px`;
  }
}

// =================================================================== 1 ==
// The carrier: a live waveform of pixel plasma, mirrored about a line that runs behind the
// title and streams outward like fire, with swells of signal crossing it. The line reaches
// for the cursor and a moving cursor pushes the plasma.
const HPAL: RGB[] = ['#2b2fe0', '#3e62ff', '#5ea6ff', '#ade0ff', '#f1f9ff'].map(hex);
let HCELL = 9;
const sizeHero = () => { HCELL = lite ? clamp(Math.round(innerWidth / 64), 5, 8) : clamp(Math.round(innerWidth / 160), 7, 12); };
sizeHero();

// a lattice of random values, read fast (the plasma samples it ~30k times a frame)
const LAT = new Float32Array(256 * 256).map((_, i) => hash(i & 255, i >> 8, 91));
const fn = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
  const a = LAT[y0 + x0], b = LAT[y0 + x1], c = LAT[y1 + x0], d = LAT[y1 + x1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

// swells of signal crossing the screen, left to right, each with its own strength
type Packet = { u: number; peak: number; s: number };
const SPOTS = lite ? [0.2, 0.62, 1.04] : [0.13, 0.41, 0.69, 0.97];
const SPEED = lite ? 0.04 : 0.03;              // fractions of the width a second
const hero = {
  el: $<HTMLElement>('.hero'),
  grid: new Grid(),
  yc: new Float32Array(0), H: new Float32Array(0),
  dx: new Float32Array(0), dy: new Float32Array(0),
  reach: 0,
  sparks: [] as { x: number; y: number; vy: number; age: number; life: number }[],
  packs: SPOTS.map((u, i) => ({ u, peak: 0.85 + 0.15 * hash(i, 1, 6), s: 0 } as Packet)),
  next: SPOTS.length,
};
function heroPacks(dt: number) {
  for (const p of hero.packs) {
    p.u += SPEED * dt;
    if (p.u > 1.14) { p.u = -0.14; p.peak = 0.8 + 0.2 * hash(hero.next++, 1, 6); }
    p.s = damp(p.s, smooth(-0.1, 0.2, p.u) * (1 - smooth(0.78, 1.08, p.u)) * p.peak, 2.6, dt);
  }
}

function heroStep(r: Rect, t: number, dt: number) {
  const g = hero.grid;
  const w = Math.ceil(r.w / HCELL) + 1, h = Math.ceil(r.h / HCELL) + 1;
  if (g.resize(w, h)) {
    hero.yc = new Float32Array(w); hero.H = new Float32Array(w);
    hero.dx = new Float32Array(w * h); hero.dy = new Float32Array(w * h);
  }
  const n = w * h, { dx, dy, yc, H } = hero;
  const inHero = pointer.on && pointer.y > r.y && pointer.y < r.y + r.h;
  hero.reach = damp(hero.reach, inHero ? 1 : 0, inHero ? 2.2 : 0.8, dt);
  const cx = (pointer.x - r.x) / HCELL, cy = (pointer.y - r.y) / HCELL;
  // the line sits low, so the lower half of the waveform runs behind the title
  const base = h * (lite ? 0.68 : 0.64);
  const k2 = HCELL / innerWidth;                 // columns -> fraction of the width
  for (let x = 0; x < w; x++) {
    const u = x * k2;
    let y = base + (1.6 * Math.sin(u * 9 - t * 0.9) + 0.6 * Math.sin(u * 31 - t * 1.4)) * (9 / HCELL) * 3;
    // a speech-like envelope: packets travel across, a quick flutter rides on them
    let e = 0.2 + 0.1 * Math.sin(u * 23 + t * 1.7) * Math.sin(u * 7 - t * 0.6);
    for (const p of hero.packs) e += (0.28 + 0.85 * p.s) * Math.exp(-(((u - p.u) / 0.07) ** 2));
    // and two empty swells, smaller, for the rhythm of a voice
    for (let k = 0; k < 2; k++) {
      const p = ((t * 0.045 + k * 0.55) % 1.3) - 0.15;
      e += 0.42 * Math.exp(-(((u - p) / 0.04) ** 2));
    }
    e *= 0.82 + 0.18 * Math.sin(u * 70 - t * 5.2);
    if (hero.reach > 0.001) {
      const kk = Math.exp(-(((x - cx) / (lite ? 9 : 16)) ** 2));
      y += hero.reach * kk * clamp(cy - base, -base + 6, h * 0.2) * 0.45;
      e += 0.5 * hero.reach * kk;
    }
    yc[x] = y;
    H[x] = (2.4 + 30 * e) * (9 / HCELL) * (lite ? 0.85 : 1);
  }
  // the cursor pushes the plasma, which springs back
  const sp = Math.hypot(pointer.vx, pointer.vy);
  const kd = Math.exp(-1.7 * dt);
  for (let i = 0; i < n; i++) { dx[i] *= kd; dy[i] *= kd; }
  if (inHero && sp > 0.5) {
    const mx = clamp(pointer.vx / HCELL, -6, 6) * 0.9, my = clamp(pointer.vy / HCELL, -6, 6) * 0.9;
    const rad = lite ? 7 : 13;
    for (let y = Math.max(0, Math.floor(cy - rad)); y < Math.min(h, cy + rad); y++)
      for (let x = Math.max(0, Math.floor(cx - rad)); x < Math.min(w, cx + rad); x++) {
        const k = Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (rad * rad * 0.3));
        const i = y * w + x;
        dx[i] = clamp(dx[i] + mx * k, -30, 30); dy[i] = clamp(dy[i] + my * k, -30, 30);
      }
  }
  // the plasma: distance from the line, eaten by noise that flows outward
  const data = g.data;
  const T1 = t * 1.5, T2 = t * 2.9, f = 9 / HCELL;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const sx = x - dx[i], sy = y - dy[i];
    const xi = clamp(Math.round(sx), 0, w - 1);
    const s = sy - yc[xi];
    const dist = Math.abs(s), Hx = H[xi];
    let v = 1 - dist / Hx;
    if (v < -0.8) { data[i] = 0; continue; }
    const o = s < 0 ? 0 : 37.3;
    const n1 = fn(sx * 0.12 * f + o, dist * 0.085 * f - T1 + o) * 0.62 + fn(sx * 0.29 * f + 5.1 + o, dist * 0.2 * f - T2) * 0.38;
    v += (n1 - 0.5) * (0.85 + 0.5 * clamp(Hx / 30)) - dist * 0.008;
    data[i] = v > 0.93 ? 5 : v > 0.72 ? 4 : v > 0.5 ? 3 : v > 0.27 ? 2 : v > 0.07 ? 1 : 0;
  }
  // embers lift off the top of the flames
  const want = (lite ? 16 : 36) * dt;
  for (let k = 0; k < want + (hash(Math.floor(t * 60), 1) < want % 1 ? 1 : 0); k++) {
    const x = Math.floor(hash(Math.floor(t * 600), k, 8) * w);
    hero.sparks.push({ x, y: yc[x] - H[x] * 0.85, vy: -(7 + 10 * hash(x, k, 9)) * (9 / HCELL), age: 0, life: 0.6 + 0.9 * hash(k, x, 10) });
  }
  hero.sparks = hero.sparks.filter((p) => (p.age += dt) < p.life);
  for (const p of hero.sparks) {
    p.y += p.vy * dt;
    const X = Math.round(p.x + Math.sin(p.age * 6 + p.x) * 0.6), Y = Math.round(p.y);
    if (X >= 0 && Y >= 0 && X < w && Y < h && !data[Y * w + X]) data[Y * w + X] = p.age / p.life < 0.5 ? 2 : 1;
  }
}

// Behind the whole page, the paper is a quiet graticule: a small dot every six cells, fixed to
// the page so it scrolls with it, and a faint brighter band sweeping slowly down the window.
const DOTS: RGB[] = ['#d6d9e3', '#b6c1ec'].map(hex);
const dots = new Grid();
function drawDots(pageTop: number, t: number) {
  const step = HCELL * 6, dot = Math.max(3, Math.round(HCELL * 0.36));
  const cols = Math.ceil(innerWidth / step) + 2, rows = Math.ceil(innerHeight / step) + 2;
  dots.resize(cols, rows);
  const oy = (((pageTop % step) + step) % step) - step;          // the row above the window, on the page's lattice
  const band = ((t * 0.07) % 1.4 - 0.2) * innerHeight;
  for (let y = 0; y < rows; y++) dots.data.fill(Math.abs(oy + y * step - band) < step * 1.3 ? 2 : 1, y * cols, (y + 1) * cols);
  R.drawGrid(dots, -dot / 2 - (step - dot), oy - dot / 2 - (step - dot), step, step - dot, DOTS, { x: 0, y: 0, w: innerWidth, h: innerHeight });
}


// value noise, 0..1
const vn = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

// =================================================================== 2 ==
// Stations. Between two stations a band of the carrier's plasma rises through the frame:
// below its front the next photograph, above it the last one.
const STATIONS = [
  { n: 'lighthouse', f: '88.4', name: 'The lighthouse', line: 'A beam and a low horn, every eleven seconds, out into the fog.' },
  { n: 'man', f: '101.7', name: 'The listener', line: 'A man on the cliff, holding a small radio up to the weather.' },
  { n: 'towers', f: '137.5', name: 'The masts', line: 'A row of masts in the snow, each one blinking red at dusk.' },
  { n: 'dish', f: '1420', name: 'The dish', line: 'Turned to the quiet line where cold hydrogen hums.' },
];
const st = {
  el: $<HTMLElement>('.stations'), frame: $<HTMLElement>('.stations .frame'), needle: $<HTMLElement>('.stations .needle'),
  ruler: $<HTMLElement>('.stations .ruler'),
  rolls: [] as HTMLElement[][], pics: [] as (Pic | null)[], clipH: [0, 0, 0],
  clips: [...document.querySelectorAll<HTMLElement>('.stations .clip')],
  mask: new Grid(), fire: new Grid(), fy: new Float32Array(0),
};
{
  const freq = $<HTMLElement>('.stations .freq'), name = $<HTMLElement>('.stations .name'), line = $<HTMLElement>('.stations .line');
  st.rolls = STATIONS.map((s, i) => {
    const a = document.createElement('span'); a.innerHTML = `${s.f}<small>MHz</small>`; freq.append(a);
    const b = document.createElement('h3'); b.textContent = s.name; name.append(b);
    const c = document.createElement('p'); c.textContent = s.line; line.append(c);
    const m = document.createElement('b'); m.textContent = s.f; m.style.left = `${(i / (STATIONS.length - 1)) * 100}%`; st.ruler.append(m);
    st.pics.push(null);
    R.loadPic(`${base}st_${s.n}.jpg`).then((p) => { st.pics[i] = p; });
    return [a, b, c];
  });
}
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function stationsStep(rs: Rect, rf: Rect, t: number) {
  const vh = innerHeight, N = STATIONS.length;
  const P = clamp(-rs.y / (rs.h - vh));
  const k = P * (N - 1);
  let a: Pic | null, b: Pic | null, w: number, i = 0;
  if (rs.y > 0) { a = null; b = st.pics[0]; w = smooth(0, 1, 1 - rs.y / (vh * 0.62)); }       // arriving: paper gives way to the first
  else {
    i = clamp(Math.floor(k - 0.2), 0, N - 2);
    w = clamp((k - i - 0.2) / 0.6);
    a = st.pics[i]; b = st.pics[i + 1];
  }
  // the words roll with the dial
  // the words change in the middle of the wipe; the name and line follow the numeral a beat later
  const fc = [0, 1, 2].map((c) => (rs.y > 0 ? 0 : i + inOut(smooth(0.3 + c * 0.05, 0.66 + c * 0.05, w))));
  st.rolls.forEach((els, j) => {
    els.forEach((el, c) => {
      // the old line leaves upward before the new one rises in: never two at once; lower lines lag a little
      const p = fc[c] - j;
      const out = smooth(0, 0.46, p), inn = smooth(-0.46, 0, p);
      const o = p >= 0 ? -out : 1 - inn;
      el.style.transform = `translate3d(0,${(o * st.clipH[c] * 0.7).toFixed(1)}px,0)`;
      el.style.opacity = (p >= 0 ? 1 - out : inn).toFixed(3);
    });
  });
  st.needle.style.transform = `translate3d(${(((rs.y > 0 ? 0 : i + w) / (N - 1)) * (st.ruler.clientWidth - 2)).toFixed(1)}px,0,0)`;

  // the plasma front, in cells
  const C = CELL;
  const cols = Math.ceil(rf.w / C), rows = Math.ceil(rf.h / C);
  st.mask.resize(cols, rows); st.fire.resize(cols, rows);
  const H = lite ? 5 : 7;
  const F = lerp(rows + H * 1.9 + 3, -3, w);
  const md = st.mask.data, fd = st.fire.data;
  const T1 = t * 1.7, T2 = t * 3.1;
  for (let x = 0; x < cols; x++) {
    const fy = F + (vn(x * 0.13, t * 0.45) - 0.5) * 5 + (vn(x * 0.41 + 9, t * 0.9) - 0.5) * 1.6;
    const Hx = H * (0.65 + 0.7 * vn(x * 0.09 + 3, t * 0.35));
    for (let y = 0; y < rows; y++) {
      const ix = y * cols + x;
      const dist = fy - y;                       // cells above the front
      md[ix] = dist <= 0 ? 1 : 0;
      let idx = 0;
      if (dist > -1.2 && dist < Hx * 2.2) {
        let v = dist <= 0 ? 0.95 : 1 - dist / Hx;
        v += (vn(x * 0.19, dist * 0.14 - T1) * 0.6 + vn(x * 0.43 + 5, dist * 0.3 - T2) * 0.4 - 0.5) * 1.2;
        idx = v > 0.9 ? 4 : v > 0.62 ? 3 : v > 0.36 ? 2 : v > 0.14 ? 1 : 0;
        if (!idx && v > 0 && hash(x, y, Math.floor(t * 12)) < 0.07) idx = 1;
      }
      fd[ix] = idx;
    }
  }
  // each photograph drifts slowly while it is on, and leans a touch toward the cursor
  const px = pointer.on ? (pointer.x / innerWidth - 0.5) * 0.012 : 0, py = pointer.on ? (pointer.y / innerHeight - 0.5) * 0.012 : 0;
  const zoomOf = (j: number) => 1.1 - 0.08 * clamp((k - j + 1) / 2);
  const ta = a ? R.fit(a, rf, zoomOf(i), [0.5, 0.5], [px, py]) : undefined;
  const bj = rs.y > 0 ? 0 : i + 1;
  const tb = b ? R.fit(b, rf, zoomOf(bj), [0.5, 0.5], [px, py]) : undefined;
  return { a, b, w, ta, tb };
}

// =================================================================== 3 ==
// On air: the plate grows to fill the screen, then the camera pushes into the
// television until its glass is the whole window.
const SCREEN = { x0: 1505, x1: 2185, y0: 905, y1: 1435, iw: 3840, ih: 2160 };
const FONT: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};
const MESSAGE = lite ? ['THIS IS', 'SIGNAL', 'ARE YOU', 'STILL', 'LISTENING'] : ['THIS IS SIGNAL', 'ARE YOU STILL', 'LISTENING'];
const TOTAL = MESSAGE.reduce((n, l) => n + l.length, 0);
const air = {
  el: $<HTMLElement>('.air'), copy: $<HTMLElement>('.air .copy'),
  pic: null as Pic | null, grid: new Grid(), screen: { x: 0, y: 0, w: 0, h: 0 } as Rect,
};
R.loadPic(`${base}${lite ? 'tv-1920' : 'tv'}.jpg`).then((p) => { air.pic = p; });
const SCOLS = 124, SROWS = 97;
air.grid.resize(SCOLS, SROWS);

function airFrame(ra: Rect) {
  const vw = innerWidth, vh = innerHeight;
  const P = clamp(-ra.y / (ra.h - vh));
  // 1: the framed plate grows to the window (also while the section is still arriving)
  const g = smooth(0, 1, clamp((vh - ra.y) / vh * 0.55 + P / 0.2 * 0.45));
  const inset = { x: lerp(vw * (lite ? 0.04 : 0.06), 0, g), y: lerp(vh * (lite ? 0.36 : 0.27), 0, g), w: 0, h: 0 };
  inset.w = vw - inset.x * 2; inset.h = lerp(vh * (lite ? 0.5 : 0.66), vh, g);
  const top = Math.max(ra.y, Math.min(0, ra.y + ra.h - vh));     // where the sticky box is
  const r: Rect = { x: inset.x, y: top + inset.y, w: inset.w, h: inset.h };
  return { P, g, r };
}

function airStep(ra: Rect, t: number) {
  const vh = innerHeight;
  const { P, g, r } = airFrame(ra);
  air.copy.style.transform = `translate3d(0,${(-g * vh * 0.32).toFixed(1)}px,0)`;
  air.copy.style.opacity = String(1 - smooth(0.35, 0.8, g));
  // 2: the push-in, exponential so it feels even
  const ia = SCREEN.iw / SCREEN.ih, ra2 = r.w / r.h;
  const S = [ra2 < ia ? ra2 / ia : 1, ra2 < ia ? 1 : ia / ra2];
  const sw = (SCREEN.x1 - SCREEN.x0) / SCREEN.iw, sh = (SCREEN.y1 - SCREEN.y0) / SCREEN.ih;
  const Cs = [(SCREEN.x0 + SCREEN.x1) / 2 / SCREEN.iw, (SCREEN.y0 + SCREEN.y1) / 2 / SCREEN.ih];
  // first until the glass spans the window (to read), then on until it fills it (as it whitens)
  const zEnd = Math.max(S[0] / (sw * 0.8), S[1] / (sh * 0.8));
  const zText = Math.min(zEnd, S[0] / (sw * 0.96));
  const e = inOut(clamp((P - 0.2) / 0.56));
  const z = Math.exp(Math.log(zText) * e + Math.log(zEnd / zText) * smooth(0.8, 0.97, P));
  // the screen's centre slides to the window's centre as the zoom grows: C = Cs - (Cs - 0.5) * m / z
  const m = (1 - z / zEnd) / (1 - 1 / zEnd);
  const C = [Cs[0] - ((Cs[0] - 0.5) * m) / z, Cs[1] - ((Cs[1] - 0.5) * m) / z];
  const ta = [S[0] / z, S[1] / z, C[0] - 0.5 * S[0] / z, C[1] - 0.5 * S[1] / z];
  const toPx = (u: number, v: number) => [r.x + ((u - ta[2]) / ta[0]) * r.w, r.y + ((v - ta[3]) / ta[1]) * r.h];
  const [sx0, sy0] = toPx(SCREEN.x0 / SCREEN.iw, SCREEN.y0 / SCREEN.ih), [sx1, sy1] = toPx(SCREEN.x1 / SCREEN.iw, SCREEN.y1 / SCREEN.ih);
  air.screen = { x: sx0, y: sy0, w: sx1 - sx0, h: sy1 - sy0 };

  // the message types itself, a cursor blinks after it
  const typed = Math.floor(clamp((P - 0.16) / 0.52) * TOTAL);
  const glow = smooth(0.83, 0.97, P);                       // the screen whitens into the page
  const data = air.grid.data;
  data.fill(1);
  let n = 0;
  const mtop = Math.round((SROWS - (MESSAGE.length * 7 + (MESSAGE.length - 1) * 5)) / 2);
  let cur = [-1, -1];
  MESSAGE.forEach((line, li) => {
    const x0 = Math.round((SCOLS - (line.length * 6 - 1)) / 2), y0 = mtop + li * 12;
    [...line].forEach((ch, ci) => {
      if (n < typed) {
        FONT[ch].forEach((row, yy) => [...row].forEach((c, xx) => {
          if (c === '#') {
            const X = x0 + ci * 6 + xx, Y = y0 + yy;
            if (glow > 0 && hash(X, Y, 3) < glow * 1.15) return;     // letters fall away as the glass whitens
            data[Y * SCOLS + X] = 3;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (Y + dy) * SCOLS + X + dx; if (data[j] === 1) data[j] = 2; }
          }
        }));
        cur = [x0 + (ci + 1) * 6, y0];
      }
      n++;
    });
  });
  if (typed < TOTAL && typed > 0 && Math.floor(t * 2.4) % 2 === 0 && glow === 0)
    for (let yy = 0; yy < 7; yy++) for (let xx = 0; xx < 4; xx++) data[(cur[1] + yy) * SCOLS + cur[0] + xx] = 3;
  for (let i = 0; i < data.length; i++) if (data[i] === 1 && hash(i, Math.floor(t * 9)) < 0.0025 * (1 - glow)) data[i] = 2;   // a little snow
  const screenPal: RGB[] = [
    PAPER.map((p, c) => lerp([0.79, 0.89, 0.95][c], p, glow)) as RGB,
    PAPER.map((p, c) => lerp(BLUE[2][c], p, glow)) as RGB,
    BLUE[0],
  ];
  return { r, ta, pal: screenPal, glow, vig: 0.22 * (1 - glow) };
}

// =================================================================== 4 ==
// Between the lines: a night log in ghost type on the paper the glass became. Reading it
// (scrolling) inks it in behind a pixel cursor; eight of its letters turn out to be pixels,
// and they lift out and answer the television.
const LOG = 'Night log, ten past two. The wind has dropped and the sea is flat. Every band is static except one, far down the dial, where a faint carrier holds as steady as breathing. Under it, something keeps time. We write down what comes through, letter by letter, and leave the receiver on until morning.';
const REPLY = lite ? ['I HEAR', 'YOU'] : ['I HEAR YOU'];
const GLY: RGB[] = ['#2b2fe0', '#5a82ff', '#cddfff'].map(hex);
const rp = {
  el: $<HTMLElement>('.reply'), head: $<HTMLElement>('.reply .head'), log: $<HTMLElement>('.reply .log'), sent: $<HTMLElement>('.reply .sent'),
  chars: [] as (HTMLElement | null)[], at: [] as Rect[], op: [] as number[], base: 0, fs: 40,
  hid: [] as number[], letters: [] as string[], glyph: [] as Grid[], caret: new Grid(),
  lastC: -9, moved: 0,
};
{
  const up = LOG.toUpperCase();
  rp.letters = [...REPLY.join('').replace(/ /g, '')];
  let from = 0;
  rp.letters.forEach((L, k) => {
    const want = Math.round(((k + 0.55) / rp.letters.length) * LOG.length);
    let i = up.indexOf(L, Math.max(from, want - 12));
    if (i < 0) i = up.indexOf(L, from);
    rp.hid.push(i); from = i + 1;
    const g = new Grid(); g.resize(7, 9); rp.glyph.push(g);
  });
  rp.caret.resize(4, 7); rp.caret.data.fill(1);
  const words = LOG.split(' ');
  words.forEach((word, wi) => {
    const w = document.createElement('span'); w.className = 'w';
    for (const ch of word) { const c = document.createElement('span'); c.textContent = ch; w.append(c); rp.chars.push(c); }
    rp.log.append(w);
    if (wi < words.length - 1) { rp.log.append(' '); rp.chars.push(null); }
  });
  const b = document.createElement('i'); b.className = 'base'; rp.log.prepend(b);
  rp.op = rp.chars.map(() => 0.13);
}
function replyMeasure() {
  const lb = rp.log.getBoundingClientRect();
  let prev: Rect = { x: 0, y: 0, w: 0, h: 0 };
  rp.at = rp.chars.map((c) => {
    if (!c) { prev = { x: prev.x + prev.w, y: prev.y, w: prev.w * 0.6, h: prev.h }; return prev; }
    const b = c.getBoundingClientRect();
    return (prev = { x: b.left - lb.left, y: b.top - lb.top, w: b.width, h: b.height });
  });
  const first = rp.chars[0]!.getBoundingClientRect();
  rp.base = rp.log.querySelector('.base')!.getBoundingClientRect().top - first.top;   // baseline below a char box's top
  rp.fs = parseFloat(getComputedStyle(rp.log).fontSize);
}
// the reply's layout, in big cells
function replyLayout() {
  const vw = innerWidth, vh = innerHeight;
  const len = Math.max(...REPLY.map((l) => l.length));
  const H = REPLY.length * 7 + (REPLY.length - 1) * 5;
  const bc = Math.min((vw * (lite ? 0.84 : 0.8)) / (len * 6 - 1), (vh * 0.3) / H);
  const top = vh * 0.45 - (H * bc) / 2;
  const slots: [number, number][] = [];
  REPLY.forEach((line, li) => {
    const x0 = (vw - (line.length * 6 - 1) * bc) / 2;
    [...line].forEach((ch, ci) => { if (ch !== ' ') slots.push([x0 + ci * 6 * bc, top + li * 12 * bc]); });
  });
  return { bc, slots, bottom: top + H * bc };
}

function replyStep(rr: Rect, t: number) {
  const vh = innerHeight, N = LOG.length;
  const P = clamp(-rr.y / (rr.h - vh));
  const stickTop = Math.max(rr.y, Math.min(0, rr.y + rr.h - vh));
  // the head and the log go quiet once the letters have been found
  const quiet = smooth(0.52, 0.64, P);
  rp.head.style.opacity = (1 - quiet).toFixed(3);
  rp.head.style.transform = `translate3d(0,${(-quiet * vh * 0.05).toFixed(1)}px,0)`;
  rp.log.style.opacity = (1 - quiet).toFixed(3);
  rp.log.style.transform = `translate3d(0,${(-quiet * vh * 0.04).toFixed(1)}px,0)`;
  // the reading head moves evenly through the text; ink follows it
  const c = lerp(-3, N + 2, clamp((P - 0.03) / 0.46));
  if (Math.abs(c - rp.lastC) > 0.02) rp.moved = t;
  rp.lastC = c;
  const hidAt = new Map(rp.hid.map((i, k) => [i, k]));
  for (let i = 0; i < N; i++) {
    const el = rp.chars[i]; if (!el) continue;
    let o = 0.13 + 0.87 * clamp((c - i) / 5);
    if (hidAt.has(i)) o *= 1 - clamp((c - i - 0.2) / 0.7);
    if (Math.abs(o - rp.op[i]) > 0.004) { rp.op[i] = o; el.style.opacity = o.toFixed(3); }
  }
  const lb = box(rp.log);
  const gc = rp.fs * 0.1;
  const out: { g: Grid; x: number; y: number; cell: number; alpha: number }[] = [];
  // the cursor rides the reading head (solid while it moves, blinking when it rests)
  const ca = smooth(0.02, 0.06, P) * (1 - smooth(0.49, 0.53, P));
  const blink = t - rp.moved < 0.35 || Math.floor(t * 2.4) % 2 === 0;
  if (ca > 0 && blink && c > -1 && c < N + 1) {
    const a = rp.at[clamp(Math.floor(c), 0, N - 1)];
    out.push({ g: rp.caret, x: lb.x + a.x + a.w + gc * 0.8, y: lb.y + a.y + rp.base - 7 * gc, cell: gc, alpha: ca });
  }
  // the hidden letters: found in place, then lifted out to spell the reply
  const L = replyLayout();
  rp.hid.forEach((i, k) => {
    const d = clamp((c - i - 0.2) / 2.2);
    if (d <= 0) return;
    const a = rp.at[i];
    const sx = lb.x + a.x + a.w / 2 - 3.5 * gc, sy = lb.y + a.y + rp.base - 8 * gc;
    const u = inOut(clamp((P - (0.55 + k * 0.021)) / 0.15));
    const [tx, ty] = L.slots[k];
    const cell = Math.exp(lerp(Math.log(gc), Math.log(L.bc), u));
    const x = lerp(sx, tx - L.bc, u);
    const y = lerp(sy, stickTop + ty - L.bc, u) - Math.sin(Math.PI * u) * vh * (k % 2 ? 0.09 : 0.05);
    const g = rp.glyph[k], data = g.data;
    data.fill(0);
    FONT[rp.letters[k]].forEach((row, yy) => [...row].forEach((ch, xx) => {
      if (ch !== '#' || hash(k, yy * 5 + xx, 7) > d * 1.12) return;
      const X = xx + 1, Y = yy + 1;
      // once home, a slow carrier runs through the letters
      const lit = u >= 1 && Math.sin((tx / L.bc + X) * 0.42 + Y * 0.25 - t * 2.1) > 0.8;
      data[Y * 7 + X] = lit ? 2 : 1;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (Y + dy) * 7 + X + dx; if (!data[j] && hash(k, j, 11) > u * 1.05) data[j] = 3; }   // the highlight falls away in flight
    }));
    out.push({ g, x, y, cell, alpha: 1 });
  });
  // a cursor after the reply, as on the screen
  const end = smooth(0.85, 0.9, P);
  if (end > 0 && Math.floor(t * 2.4) % 2 === 0) {
    const [lx, ly] = L.slots[L.slots.length - 1];
    out.push({ g: rp.caret, x: lx + 6 * L.bc, y: stickTop + ly, cell: L.bc, alpha: end });
  }
  const so = smooth(0.84, 0.93, P);
  rp.sent.style.top = `${(L.bottom + vh * 0.045).toFixed(1)}px`;
  rp.sent.style.opacity = so.toFixed(3);
  rp.sent.style.transform = `translate3d(0,${((1 - so) * 14).toFixed(1)}px,0)`;
  return out;
}

// =================================================================== 5 ==
const over = {
  el: $<HTMLElement>('.over'), grid: new Grid(), b: 0, quiet: [] as Rect[], corners: [...document.querySelectorAll('.over .corner')], pulses: [] as { x: number; y: number; t: number; red: boolean }[],
  last: -10,
};
over.el.addEventListener('pointerdown', (e) => {
  const r = over.el.getBoundingClientRect();
  over.pulses.push({ x: (e.clientX - r.left) / CELL, y: (e.clientY - r.top) / CELL, t: clock, red: true });
});
const MAST = [
  '...#...',
  '..###..',
  '...#...',
  '..#.#..',
  '..#.#..',
  '..###..',
  '.#...#.',
  '.##.##.',
  '.#.#.#.',
  '.##.##.',
  '#.....#',
  '##.#.##',
  '#.#.#.#',
  '#######',
];
function overStep(r: Rect, t: number, dt: number) {
  const g = over.grid;
  g.resize(Math.ceil(r.w / CELL) + 1, Math.ceil(r.h / CELL) + 1);
  const { cols, rows, data } = g;
  const mx = Math.floor(cols * (lite ? 0.5 : 0.5)), my = Math.floor(rows * 0.56);
  const ax = mx, ay = my - MAST.length + 1;          // the tip
  const inOver = pointer.on && pointer.y > r.y && pointer.y < r.y + r.h;
  over.b = damp(over.b, inOver ? 1 : 0, 3, dt);
  const bx = (pointer.x - r.x) / CELL, by = (pointer.y - r.y) / CELL;
  if (t - over.last > 3.6) { over.last = t; over.pulses.push({ x: ax, y: ay, t, red: false }); }
  over.pulses = over.pulses.filter((p) => t - p.t < 4);
  const k = 0.52, w = 3.1;
  const quiet = over.quiet.map((b) => [(b.x - r.x) / CELL - 1.5, (b.y - r.y) / CELL - 1.5, (b.x + b.w - r.x) / CELL + 1.5, (b.y + b.h - r.y) / CELL + 1.5]);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const rA = Math.hypot(x - ax, (y - ay) * 1.0);
    let s = Math.cos(rA * k - t * w) * 1.25 * Math.exp(-rA / 19);
    if (over.b > 0.01) {
      const rB = Math.hypot(x - bx, y - by);
      s += over.b * Math.cos(rB * k - t * w) * 0.95 * Math.exp(-rB / 15);
    }
    let red = 0;
    for (const p of over.pulses) {
      const age = t - p.t, R0 = age * 34;
      const rr = Math.hypot(x - p.x, y - p.y);
      const ring = Math.exp(-(((rr - R0) / 1.6) ** 2)) * Math.exp(-age * 0.7);
      if (p.red) red = Math.max(red, ring); else s += ring * 1.4;
    }
    let idx = s > 1.1 ? 3 : s > 0.7 ? 2 : s > 0.38 ? 1 : 0;
    if (red > 0.35) idx = 6;
    for (const q of quiet) if (x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3]) idx = 0;
    data[y * cols + x] = idx;
  }
  // the mast, in ink
  const ox = mx - 3, oy = my - MAST.length + 1;
  MAST.forEach((row, j) => [...row].forEach((ch, i) => {
    const x = ox + i, y = oy + j;
    if (x >= 0 && y >= 0 && x < cols && y < rows) data[y * cols + x] = ch === '#' ? 5 : data[y * cols + x] && Math.abs(i - 3) < 3 ? 0 : data[y * cols + x];
  }));
  if (Math.floor(t * 1.6) % 2 === 0 && ay >= 0) data[ay * cols + ax] = 6;   // the light on top
}

// ================================================================ loop ==
const where = $<HTMLElement>('.where .what');
const overWord = $<HTMLElement>('.over .giant');
let overLift = -1;
const sections = [...document.querySelectorAll<HTMLElement>('main > section')];
let label = '';
let clock = 0, last = performance.now();
const resize = () => {
  R.resize(); sizeCells(); sizeHero(); fit();
  st.clipH = st.clips.map((c) => c.clientHeight);
  replyMeasure();
};
st.clipH = st.clips.map((c) => c.clientHeight);
addEventListener('resize', resize);

function frame(now: number) {
  requestAnimationFrame(frame);
  lenis?.raf(now);
  const dt = Math.min(1 / 30, Math.max(1 / 240, (now - last) / 1000));
  last = now;
  clock += dt;
  const t = clock;
  const vh = innerHeight;

  // ---- read the layout
  const rh = box(hero.el);
  const rs = box(st.el), rf = box(st.frame);
  const ra = box(air.el);
  const rr = box(rp.el);
  const ro = box(over.el);
  over.quiet = over.corners.map(box);

  // ---- the label in the header
  const mid = sections.find((s) => { const b = s.getBoundingClientRect(); return b.top <= vh * 0.5 && b.bottom > vh * 0.5; });
  const name = mid?.dataset.name ?? '';
  if (name && name !== label) {
    label = name;
    where.classList.add('swap');
    setTimeout(() => { where.textContent = `/ ${label}`; where.classList.remove('swap'); }, 260);
  }

  R.begin();
  drawDots(rh.y, t);

  // ---- 1 carrier
  if (rh.y + rh.h > 0) {
    heroPacks(dt);
    heroStep(rh, t, dt);
    R.drawGrid(hero.grid, rh.x, rh.y, HCELL, Math.max(1, HCELL * 0.17), HPAL, rh);
  }

  // ---- 2 stations
  if (rs.y < vh && rs.y + rs.h > 0) {
    const s2 = stationsStep(rs, rf, t);
    R.drawPlate(rf, { a: s2.a, ta: s2.ta, b: s2.b, tb: s2.tb, mask: { g: st.mask, x: rf.x, y: rf.y, cell: CELL }, paper: PAPER });
    R.drawGrid(st.fire, rf.x, rf.y, CELL, GAP, BLUE, rf);
  }

  // ---- 3 on air
  if (ra.y < vh && ra.y + ra.h > 0 && air.pic) {
    const a3 = airStep(ra, t);
    R.drawPlate(a3.r, { a: air.pic, ta: a3.ta, paper: PAPER });
    const sc = air.screen;
    R.drawGrid(air.grid, sc.x, sc.y, sc.w / SCOLS, Math.max(0.6, (sc.w / SCOLS) * 0.16), a3.pal, a3.r, 1, 1,
      { r: sc, radius: Math.min(sc.w, sc.h) * 0.13, vig: a3.vig });
  }

  // ---- 4 between the lines
  if (rr.y < vh && rr.y + rr.h > 0) {
    const view = { x: 0, y: 0, w: innerWidth, h: vh };
    for (const o of replyStep(rr, t)) R.drawGrid(o.g, o.x, o.y, o.cell, Math.max(1, o.cell * 0.17), GLY, view, 0, o.alpha);
  }

  // ---- 5 over
  if (ro.y < vh && ro.y + ro.h > 0) {
    overStep(ro, t, dt);
    const lift = smooth(0.8, 0.98, (vh - ro.y) / ro.h);   // the last word rises whole as the page ends
    if (Math.abs(lift - overLift) > 0.001) { overLift = lift; overWord.style.setProperty('--sink', `${(15 * (1 - lift)).toFixed(2)}%`); }
    R.drawGrid(over.grid, ro.x, ro.y, CELL, GAP, BLUE, ro);
  }

  pointer.vx = 0; pointer.vy = 0;
}

fit(); replyMeasure();
document.fonts.ready.then(() => {
  fit(); replyMeasure();
  requestAnimationFrame(() => document.body.classList.remove('boot'));
  setTimeout(() => document.body.classList.add('settled'), 1500);   // after the arrival, the words follow the scroll directly
});
requestAnimationFrame(frame);
