import './style.css';
import art from './art.json';
import { Stage, type Tex } from './gl';
import { programs } from './shaders';
import { glyph, path } from './glyphs';
import { LOOKS, PAPER, INK, ORANGE, hex } from './data';

const $ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as E;
const $$ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as E[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lin = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const expo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const toward = (a: number, b: number, d: number) => (a < b ? Math.min(b, a + d) : Math.max(b, a - d));
const mix3 = (a: number[], b: number[], k: number) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (k: string) => `${base}altitude/${k}${lite ? '-s' : ''}.webp`;

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]altitude|public[\\/]altitude)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/altitude/');
  if (!mine) return new Promise<void>(() => {});
});

// ---------------------------------------------------------------- the pictures
type PieceArt = { l: [number, number]; r: [number, number]; anchor: [number, number]; box: [number, number, number, number]; area: number };
type LookArt = { w: number; h: number; top: number; sole: number; left: number; right: number; range: number; pieces: PieceArt[] };
const A = art as unknown as Record<string, LookArt> & { products: Record<string, { w: number; h: number }> };
const KEYS = LOOKS.map((l) => l.key);
const COL = LOOKS.map((l) => ({ ground: hex(l.ground), tone: hex(l.tone), mark: hex(l.mark) }));
const paper = hex(PAPER);

const stage = $('.stage');
const st = new Stage($<HTMLCanvasElement>('#gl'), lite ? 1.5 : 2);
const P = programs(st);

const figs: Tex[] = [], maps: Tex[] = [];
const hits: { w: number; h: number; d: Uint8Array }[] = [];
const prods: (Tex | undefined)[][] = [[], [], [], []];
const cloth: (Tex | undefined)[][] = [[], [], [], []];

const bitmap = async (u: string, pre: boolean) => createImageBitmap(await (await fetch(u)).blob(), { premultiplyAlpha: pre ? 'premultiply' : 'none', colorSpaceConversion: 'none' });

/** Which garment each cell of the figure belongs to (1..4), read once from the distance fields. */
function hitMap(bm: ImageBitmap) {
  const w = 80, h = Math.round((80 * bm.height) / (bm.width / 2));
  const c = document.createElement('canvas');
  c.width = w * 2; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(bm, 0, 0, w * 2, h);
  const px = x.getImageData(0, 0, w * 2, h).data, d = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = (j * w * 2 + i) * 4, b = a + w * 4;
    // the nearest garment within about a finger's width counts, so the gap between two legs is still the trousers
    const v = [px[a], px[a + 1], px[a + 2], px[b]], n = v.indexOf(Math.max(...v));
    d[j * w + i] = v[n] > 84 ? n + 1 : 0;
  }
  return { w, h, d };
}

async function loadMen() {
  await Promise.all(KEYS.map(async (key, k) => {
    const [f, m] = await Promise.all([bitmap(src(key), true), bitmap(src(`${key}-map`), false)]);
    figs[k] = st.tex(f, f.width, f.height);
    maps[k] = st.tex(m, m.width, m.height, false);
    hits[k] = hitMap(m);
    f.close(); m.close();
  }));
}

// The pieces and their fabrics are brought in quietly behind the picture: one decode at a time, one upload
// every few frames, and nothing at all while the picture is making a big move. Choosing a man or a garment
// then costs nothing but drawing it.
type Job = { k: number; i: number; x: boolean };          // look, piece, its fabric or itself
const queue: Job[] = [];
for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) queue.push({ k, i, x: true }, { k, i, x: false });
const chores: (() => void)[] = [];                        // uploads and first draws, run by the loop
const waiting = new Map<string, (() => void)[]>();        // pieces someone has asked for by name
let feeding = false, sinceChore = 0, preferred = '';

/** Drawn once into a hidden corner, so the first time it is really shown is already paid for. */
function warm(t: Tex, x: boolean) {
  st.clip(0, 0, 2, 2);
  if (x) st.quad(P.lens, 0, 0, 2, 2, { uTex: t, uTex2: t, uMix: 0, uC: [1, 1], uR: 1, uPan: [0.5, 0.5], uZoom: 0.2, uA: 0, uRim: [0, 0, 0] });
  else st.quad(P.prod, 0, 0, 2, 2, { uTex: t, uAlpha: 0, uShade: 0, uDrop: [0, 0] });
  st.clip();
}
/** Move a look, or one piece of it, to the head of the line. `prod`: the piece itself before its fabric. */
function prefer(k: number, i = -1, prod = false) {
  const key = `${k}/${i}/${prod}`;
  if (key === preferred || !queue.length) return;
  preferred = key;
  const rank = (j: Job) => (j.k !== k ? 3 : i < 0 ? 1 : j.i !== i ? 2 : j.x === prod ? 1 : 0);
  queue.sort((a, b) => rank(a) - rank(b));
}
async function feed() {
  if (feeding) return;
  feeding = true;
  for (let j = queue.shift(); j; j = queue.shift()) {
    const { k, i, x } = j;
    const bm = await bitmap(src(`${KEYS[k]}-${i + 1}${x ? '-x' : ''}`), !x).catch(() => null);
    if (!bm) continue;
    await new Promise<void>((done) => chores.push(() => {
      const t = st.tex(bm, bm.width, bm.height);
      bm.close();
      (x ? cloth : prods)[k][i] = t;
      chores.push(() => { if (S.visible) warm(t, x); });
      if (!x) { waiting.get(`${k}-${i}`)?.forEach((f) => f()); waiting.delete(`${k}-${i}`); }
      done();
    }));
  }
  feeding = false;
}
/** Resolves when a piece can be shown. */
function arrived(k: number, i: number) {
  if (prods[k][i]) return Promise.resolve();
  prefer(k, i, true);
  return new Promise<void>((ok) => { const key = `${k}-${i}`; waiting.set(key, [...(waiting.get(key) ?? []), ok]); });
}

// ---------------------------------------------------------------- state
type Mode = 'lineup' | 'look' | 'piece';
const S = {
  mode: 'lineup' as Mode,
  t: 0,
  intro: 0,                 // the columns arriving
  sel: 1,                   // the look in play
  open: 0,                  // line-up -> look
  travel: null as null | { from: number; to: number; t: number },
  pc: 0,                    // look -> piece
  piece: 0,                 // the garment in play
  swap: null as null | { from: number; t: number },
  hov: [0, 0, 0, 0], hovTo: -1, kbd: -1,
  foc: [0, 0, 0, 0], focTo: -1, focOld: -1,
  ring: 1,
  garment: -1,              // under the pointer, on him
  call: -1,                 // label under the pointer
  onLink: false,
  swell: 0,
  ptr: { x: -1e4, y: -1e4, sx: 0, sy: 0, nx: 0, ny: 0, in: false },
  lens: { x: 0, y: 0, v: 0, on: false, a: undefined as Tex | undefined, b: undefined as Tex | undefined, mix: 1, cap: '' },
  man: [0, 0, 1, 1] as [number, number, number, number],     // where the man in play is drawn
  prod: [0, 0, 1, 1] as [number, number, number, number],    // and the piece
  visible: true,
};

// ---------------------------------------------------------------- geometry
let W = 1, H = 1, wide = true;
const tall = matchMedia('(max-aspect-ratio: 108/100)');
const WORD = 'ALTITUDE';
const lg = { m: 0, g: 0, lw: 0, sv: 0, base: 0, manH: 0, x: new Array<number>(8).fill(0), h: new Array<number>(8).fill(0), top: new Array<number>(8).fill(0) };
const lk = { cx: 0, pcx: 0, pmh: 0, feet: 0, mh: 0, dx: [0, 0, 0, 0], dw: 0, dh: 0, dsv: 0, lensR: 0, slot: [0, 0, 0, 0] as [number, number, number, number] };

function resize() {
  const r = stage.getBoundingClientRect();
  W = r.width; H = r.height; wide = !tall.matches;
  st.resize(W, H);
  lg.m = clamp(W * 0.03, 16, 60); lg.g = W * 0.0075;
  lg.lw = (W - 2 * lg.m - 7 * lg.g) / 8; lg.sv = lg.lw * 0.27;
  lg.base = H - Math.max(lg.m * 0.85, 14);
  lg.manH = wide ? Math.min(H * 0.44, lg.lw * 2.5) : Math.min(H * 0.33, W * 0.6);
  for (let i = 0; i < 8; i++) lg.x[i] = lg.m + i * (lg.lw + lg.g);

  if (wide) {
    lk.mh = H * 0.8; lk.feet = H * 0.93; lk.cx = W * 0.5; lk.pmh = H * 0.6; lk.pcx = lg.m + lk.pmh * 0.2;
    const gapHalf = lk.mh * 0.2, dg = W * 0.011;
    lk.dw = (lk.cx - gapHalf - lg.m - dg) / 2;
    lk.dx = [lg.m, lg.m + lk.dw + dg, lk.cx + gapHalf, lk.cx + gapHalf + lk.dw + dg];
    lk.dh = lk.feet - H * 0.2;
    const sw = W * 0.31, sh = H * 0.66;
    lk.slot = [W * 0.46 - sw / 2, H * 0.535 - sh / 2, sw, sh];
  } else {
    lk.mh = Math.min(H * 0.5, W * 1.45); lk.feet = H * 0.735; lk.cx = W * 0.5; lk.pmh = lk.mh; lk.pcx = lk.cx;
    const dg = W * 0.018;
    lk.dw = (W - 2 * lg.m - 3 * dg) / 4;
    lk.dx = [0, 1, 2, 3].map((i) => lg.m + i * (lk.dw + dg));
    lk.dh = lk.feet - H * 0.2;
    const sw = W * 0.8, sh = H * 0.37;
    lk.slot = [W * 0.5 - sw / 2, H * 0.35 - sh / 2, sw, sh];
  }
  lk.dsv = lk.dw * 0.25;
  lk.lensR = clamp(H * 0.088, 50, 96);
  layCalls();
  layLockups();
}

/** The staircase, this frame: it breathes, swells under the hand and lifts the man being looked at. */
function lineupGeo() {
  const lo = wide ? 0.105 : 0.1, step = wide ? 0.0405 : 0.052, flat = lg.sv * 0.5;
  for (let i = 0; i < 8; i++) {
    const k = i >> 1, lead = (i & 1) === 0, far = Math.abs(i - S.sel * 2);
    // on a narrow screen a man stands across both letters of his pair, so they share a height
    let h = H * (lo + step * (wide ? i : k * 2 + 0.5));
    if (!still) h += H * 0.0042 * Math.sin(S.t * 0.75 + (wide ? i : k * 2) * 0.85);
    const dx = (S.ptr.sx - (lg.x[i] + lg.lw / 2)) / (lg.lw * 1.45);
    h += H * 0.02 * S.swell * Math.exp(-dx * dx);
    h += H * (lead || !wide ? 0.046 : 0.015) * S.hov[k];
    // the word starts flat on its baseline and climbs; when one man is chosen the others sink back
    let grow = expo(lin(S.intro, 0.1 + i * 0.045, 0.68 + i * 0.045));
    if (S.open > 0 && i !== S.sel * 2) grow *= 1 - ease(lin(S.open, 0.02 * far, 0.5 + 0.02 * far));
    h = mix(flat, h, grow);
    lg.h[i] = h; lg.top[i] = lg.base - h;
  }
}

/** The crop rect that puts a man's soles at `feet` with a body `h` tall, centred on `cx`. */
function manRect(k: number, cx: number, feet: number, h: number): [number, number, number, number] {
  const a = A[KEYS[k]], ch = h / (a.sole - a.top), cw = (ch * a.w) / a.h;
  return [cx - cw * (a.left + a.right) / 2, feet - a.sole * ch, cw, ch];
}
const lineupMan = (k: number): [number, number, number] => [lg.x[k * 2] + lg.lw * (wide ? 0.5 : 0.8), lg.top[k * 2] + lg.manH * 0.012, lg.manH];

// ---------------------------------------------------------------- drawing
const Z4 = [0, 0, 0, 0];
function sheet(x: number, y: number, w: number, h: number, c: number[], a = 1) {
  st.quad(P.bar, x - 1, y - 1, w + 2, h + 2, { uBox: [x, y, w, h], uRad: Z4, uCol: [c[0], c[1], c[2], a] });
}
function bars(ch: string, x: number, y: number, w: number, h: number, sv: number, c: number[], a = 1) {
  if (h < 2) return;
  for (const b of glyph(ch, w, h, sv, sv * 0.86)) st.quad(P.bar, x + b.x - 1, y + b.y - 1, b.w + 2, b.h + 2, { uBox: [x + b.x, y + b.y, b.w, b.h], uRad: b.r, uCol: [c[0], c[1], c[2], a] });
}
type FigOpt = { dim?: number; lod?: number; focus?: number[]; any?: number; ring?: number; alpha?: number; fog: number[]; line?: number[] };
function fig(k: number, r: number[], u: FigOpt) {
  if (!figs[k]) return;
  st.quad(P.fig, r[0], r[1], r[2], r[3], {
    uTex: figs[k], uMap: maps[k], uTexel: [1 / figs[k].w, 1 / figs[k].h], uFocus: u.focus ?? Z4, uAny: u.any ?? 0, uDim: u.dim ?? 0, uLod: u.lod ?? 0,
    uScale: r[3] / A[KEYS[k]].h, uRange: A[KEYS[k]].range, uRing: u.ring ?? 1, uAlpha: u.alpha ?? 1, uFog: u.fog, uLine: u.line ?? paper,
  });
}

function drawLineup() {
  const o = S.open, anyHov = Math.max(...S.hov), arrive = lin(S.intro, 0, 0.16);
  for (let i = 0; i < 8; i++) {
    const k = i >> 1, fade = 0.5 * anyHov * (1 - S.hov[k]);
    bars(WORD[i], lg.x[i], lg.top[i], lg.lw, lg.h[i], lg.sv, mix3(COL[k].ground, paper, fade), arrive);
  }
  for (let k = 0; k < 4; k++) {
    if (o > 0 && k === S.sel) continue;
    const [cx, feet, h] = lineupMan(k), away = anyHov * (1 - S.hov[k]);
    fig(k, manRect(k, cx, feet, h * (1 + 0.035 * S.hov[k])), { dim: 0.42 * away, lod: 1.5 * away, fog: paper, alpha: arrive });
  }
}

/**
 * One look. `oy`: the whole scene's offset while travelling between elevations.
 * `o`: 0..1 as it opens out of the line-up. `grow`: how tall its figures have grown.
 */
function drawLook(k: number, oy: number, o: number, grow: number, live: boolean) {
  const C = COL[k], L = LOOKS[k];
  // the ground: the ledge he stands on opens until it is the whole picture
  let gx = 0, gy = oy, gw = W, gh = H;
  if (o < 1) {
    const f = ease(lin(o, 0.05, 0.8)), i = k * 2;
    gx = mix(lg.x[i], -2, f); gy = mix(lg.top[i], -2, f); gw = mix(lg.lw, W + 4, f); gh = mix(Math.min(lg.sv * 0.86, lg.h[i] / 5.2), H + 4, f);
  }
  sheet(gx, gy, gw, gh, C.ground);
  st.clip(gx, gy, gw, gh);
  const hush = ease(S.pc) * (live ? 1 : 0);
  const tone = mix3(C.tone, C.ground, hush * 0.75);
  for (let d = 0; d < 4; d++) {
    const g = o < 1 ? expo(lin(o, 0.4 + 0.06 * d, 0.92 + 0.02 * d)) : grow < 1 ? expo(lin(grow, 0.08 * d, 0.76 + 0.08 * d)) : 1;
    const h = lk.dh * mix(0.12, 1, g);
    bars(L.metres[d], lk.dx[d], lk.feet + oy - h + (1 - g) * H * 0.5, lk.dw, h, lk.dsv, tone);
  }
  st.clip();

  // the man: from his letter to the middle of the room, then aside when a piece is lifted
  const e = ease(lin(o, 0.03, 0.9)), [lx, lf, lh] = lineupMan(k), pe = live ? ease(S.pc) : 0;
  const cx = mix(mix(lx, lk.cx, e), lk.pcx, pe), feet = mix(lf, lk.feet, e) + oy, mh = mix(mix(lh, lk.mh, e), lk.pmh, pe);
  const r = manRect(k, cx, feet, mh);
  const bw = r[2] * (A[KEYS[k]].right - A[KEYS[k]].left);
  const seen = wide ? 1 : 1 - pe;
  st.quad(P.shadow, cx - bw * 0.62, feet - mh * 0.03, bw * 1.24, mh * 0.062, { uA: 0.3 * e * seen });
  const any = live ? Math.max(...S.foc) : 0;
  if (seen > 0.004) fig(k, r, { focus: live ? S.foc : Z4, any, ring: S.ring, fog: C.ground, line: C.mark, alpha: seen });
  if (!live) return;
  S.man = r;

  // the piece, lifted off him
  if (S.pc > 0.001) {
    const draw = (i: number, a: number, dy: number) => {
      const t = prods[k][i], pa = A.products[`${KEYS[k]}-${i + 1}`];
      if (!t || !pa) return;
      // from where it sits on his body (in the look pose) to its own place
      const b = A[KEYS[k]].pieces[i].box, r0 = manRect(k, lk.cx, lk.feet, lk.mh);
      const from = [r0[0] + b[0] * r0[2], r0[1] + b[1] * r0[3], (b[2] - b[0]) * r0[2], (b[3] - b[1]) * r0[3]];
      const s = Math.min(lk.slot[2] / pa.w, lk.slot[3] / pa.h), tw = pa.w * s, th = pa.h * s;
      const to = [lk.slot[0] + (lk.slot[2] - tw) / 2, lk.slot[1] + (lk.slot[3] - th) / 2, tw, th];
      const p = expo(lin(S.pc, 0, 0.92));
      // keep the picture's proportions while it travels: grow from the garment's height
      const h0 = from[3], w0 = (h0 * pa.w) / pa.h, x0 = from[0] + from[2] / 2 - w0 / 2;
      const w = mix(w0, to[2], p), h = mix(h0, to[3], p);
      const bob = still ? 0 : Math.sin(S.t * 0.9) * 4 * p;
      const x = mix(x0, to[0], p) + S.ptr.nx * -10 * p, y = mix(from[1], to[1], p) + dy + bob + S.ptr.ny * -8 * p;
      if (a >= 0.999 && dy === 0) S.prod = [x, y, w, h];
      st.quad(P.prod, x - w * 0.15, y - h * 0.15, w * 1.3, h * 1.3, { uTex: t, uAlpha: a * lin(S.pc, 0, 0.28), uShade: 0.34 * p, uDrop: [-0.008, 0.034] }, (1 - p) * -0.05);
    };
    if (S.swap) {
      const q = ease(S.swap.t);
      draw(S.swap.from, 1 - lin(q, 0, 0.6), -H * 0.07 * q);
      draw(S.piece, lin(q, 0.35, 1), H * 0.07 * (1 - q));
    } else draw(S.piece, 1, 0);
  }

  // the glass
  const ln = S.lens;
  if (ln.v > 0.01 && (ln.a || ln.b)) {
    const R = lk.lensR * mix(0.55, 1, expo(ln.v)), ref = S.mode === 'piece' ? [S.prod[0] + S.prod[2] / 2, S.prod[1] + S.prod[3] / 2, S.prod[3]] : [r[0] + r[2] / 2, r[1] + r[3] / 2, r[3] * 0.6];
    const pan = [0.5 + clamp(((ln.x - ref[0]) / ref[2]) * 0.55, -0.25, 0.25), 0.5 + clamp(((ln.y - ref[1]) / ref[2]) * 0.55, -0.25, 0.25)];
    st.quad(P.lens, ln.x - R * 1.8, ln.y - R * 1.8, R * 3.6, R * 3.6, { uTex: (ln.a ?? ln.b)!, uTex2: (ln.b ?? ln.a)!, uMix: ln.mix, uC: [ln.x, ln.y], uR: R, uPan: pan, uZoom: 0.2, uA: clamp(ln.v * 1.6), uRim: paper });
  }
}

function draw() {
  st.begin(paper[0], paper[1], paper[2]);
  if (S.open < 1) drawLineup();
  if (S.open > 0) {
    const tr = S.travel;
    if (tr) {
      // a new elevation: the room you are in sinks or rises away and the next arrives from the other side
      const p = ease(tr.t), dir = Math.sign(tr.to - tr.from);
      st.clip(0, dir * p * H, W, H);
      drawLook(tr.from, dir * p * H, 1, 1, false);
      drawLook(tr.to, -dir * (1 - p) * H, 1, lin(tr.t, 0.3, 1), false);
    } else drawLook(S.sel, 0, S.open, 1, S.open >= 1);
  }
  st.quad(P.grain, 0, 0, W, H, { uA: 0.024 });
}

// ---------------------------------------------------------------- the page around the picture
const euro = (n: number) => `€${n}`;
const no = (i: number) => String(i + 1).padStart(2, '0');
const metres = (s: string) => `${s[0]},${s.slice(1)} m`;

const tags = LOOKS.map((L, k) => {
  const b = document.createElement('button');
  b.className = 'tag'; b.type = 'button';
  b.innerHTML = `<i>${no(k)}</i><b>${L.name}</b><span>${metres(L.metres)}</span>`;
  b.setAttribute('aria-label', `Look ${no(k)}, ${L.name}, ${metres(L.metres)}. Open`);
  b.addEventListener('click', (e) => { e.stopPropagation(); openLook(k); });
  b.addEventListener('focus', () => { if (b.matches(':focus-visible')) S.kbd = k; });
  b.addEventListener('blur', () => { S.kbd = -1; });
  $('.lu-tags').append(b);
  return b;
});

const rail = $('.rail');
const railBtns = LOOKS.map((L, k) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = `<span>${metres(L.metres)}</span><em>${L.name}</em>`;
  b.addEventListener('click', (e) => { e.stopPropagation(); travel(k); });
  return b;
});
rail.append(...[...railBtns].reverse());       // highest at the top

const callsEl = $('.calls'), leaders = $<SVGSVGElement>('.leaders');
const calls = [0, 1, 2, 3].map((i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'call';
  b.innerHTML = '<span class="call-no"></span><span class="call-name"></span><span class="call-kind"></span>';
  b.addEventListener('pointerenter', () => { S.call = i; });
  b.addEventListener('pointerleave', () => { if (S.call === i) S.call = -1; });
  b.addEventListener('focus', () => { if (b.matches(':focus-visible')) S.call = i; });
  b.addEventListener('blur', () => { if (S.call === i) S.call = -1; });
  b.addEventListener('click', (e) => { e.stopPropagation(); openPiece(i); });
  callsEl.append(b);
  return b;
});
const lines = [0, 1, 2, 3].map(() => {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.innerHTML = '<path/><circle r="3.2"/>';
  leaders.append(g);
  return g;
});

const rowsEl = $('.rows'), luEl = $('.lu'), lkEl = $('.lk'), pcEl = $('.pc'), navEl = $('.nav');
const rows = [0, 1, 2, 3].map((i) => {
  const li = document.createElement('li');
  li.className = 'row';
  li.innerHTML = '<button class="row-head" type="button"><span class="row-no"></span><span class="row-name"></span><span class="row-price"></span></button><div class="row-body"><div><p class="row-kind"></p><ul></ul></div></div>';
  $('.row-head', li).addEventListener('click', (e) => { e.stopPropagation(); showPiece(i); });
  rowsEl.append(li);
  return li;
});

/** Everything written about the look in play. */
function fillLook(k: number) {
  const L = LOOKS[k];
  $('.lk-no').textContent = `Look ${no(k)}`;
  $('.lk-name').textContent = L.name;
  $('.lk-line').textContent = L.line;
  railBtns.forEach((b, i) => b.setAttribute('aria-current', String(i === k)));
  L.pieces.forEach((p, i) => {
    $('.call-no', calls[i]).textContent = no(i);
    $('.call-name', calls[i]).textContent = p.name;
    $('.call-kind', calls[i]).textContent = p.kind;
    calls[i].className = `call ${p.side}`;
    calls[i].setAttribute('aria-label', `${p.name}, ${p.kind}. Look closer`);
    $('.row-no', rows[i]).textContent = no(i);
    $('.row-name', rows[i]).textContent = p.name;
    $('.row-price', rows[i]).textContent = euro(p.price);
    $('.row-kind', rows[i]).textContent = `${p.kind} — ${p.cloth}`;
    $('ul', rows[i]).innerHTML = p.notes.map((n) => `<li>${n}</li>`).join('');
  });
  stage.style.setProperty('--fg', L.fg);
  stage.style.setProperty('--mark', L.mark);
  stage.style.setProperty('--cur', L.key === 'summit' ? INK : ORANGE);
  stage.style.setProperty('--ground', L.ground);
  layCalls();
}

/** Labels either side of him, each with a leader to its garment. */
function layCalls() {
  if (!A[KEYS[S.sel]] || !calls.length) return;
  const k = S.sel, a = A[KEYS[k]], r = manRect(k, lk.cx, lk.feet, lk.mh);
  leaders.setAttribute('viewBox', `0 0 ${W} ${H}`);
  if (!wide) { calls.forEach((c) => { c.style.left = c.style.top = ''; }); return; }
  const reach = wide ? lk.mh * 0.36 : W * 0.5 - lg.m, minGap = wide ? Math.max(84, H * 0.115) : 64;
  const items = LOOKS[k].pieces.map((p, i) => {
    const an = a.pieces[i][p.side];
    return { i, side: p.side, ax: r[0] + an[0] * r[2], ay: r[1] + an[1] * r[3], y: r[1] + an[1] * r[3] };
  });
  for (const side of ['l', 'r'] as const) {
    const col = items.filter((q) => q.side === side).sort((p, q) => p.y - q.y);
    col.forEach((q) => { q.y = clamp(q.y, H * 0.27, H * 0.86); });
    for (let n = 1; n < col.length; n++) if (col[n].y - col[n - 1].y < minGap) col[n].y = col[n - 1].y + minGap;
    for (let n = col.length - 2; n >= 0; n--) if (col[n + 1].y > H * 0.9) { col[n + 1].y = H * 0.9; if (col[n + 1].y - col[n].y < minGap) col[n].y = col[n + 1].y - minGap; }
  }
  for (const q of items) {
    const s = q.side === 'l' ? -1 : 1, lx = lk.cx + s * reach, c = calls[q.i];
    c.style.left = `${lx}px`; c.style.top = `${q.y}px`;
    const x0 = lx - s * 12, x1 = x0 - s * Math.min(34, Math.abs(q.ax - x0) * 0.35);
    $('path', lines[q.i]).setAttribute('d', `M${x0.toFixed(1)} ${q.y.toFixed(1)}H${x1.toFixed(1)}L${q.ax.toFixed(1)} ${q.ay.toFixed(1)}`);
    const dot = $<SVGCircleElement>('circle', lines[q.i]);
    dot.setAttribute('cx', q.ax.toFixed(1)); dot.setAttribute('cy', q.ay.toFixed(1));
  }
}

/** The wordmark as it is set small: in the bar, and across the foot of the page. */
function layLockups() {
  const lw = $<SVGSVGElement>('.logo-word'), a = path(WORD, { w: 9, gap: 2.4, sv: 2.6, sh: 2.3, H: 12 });
  lw.setAttribute('viewBox', `0 0 ${a.width} 12`);
  lw.style.width = `${(a.width / 12) * 13}px`;
  $('path', lw).setAttribute('d', a.d);
  const fw = $<SVGSVGElement>('.foot-word'), b = path(WORD, { w: 100, gap: 9, sv: 27, sh: 23, H: 300, h: (i) => 88 + i * 30 });
  fw.setAttribute('viewBox', `0 0 ${b.width} 300`);
  $('path', fw).setAttribute('d', b.d);
}

// ---------------------------------------------------------------- moving between the three depths
const backBtn = $('.back');
function setMode(m: Mode) {
  S.mode = m;
  stage.dataset.mode = m;
  $('.back-label').textContent = m === 'piece' ? 'Back to the look' : 'All looks';
  if (m === 'lineup') {
    stage.style.setProperty('--cur', ORANGE);      // the look keeps its own colours while it fades; the bar is told by the mode
  }
  rows.forEach((r, i) => r.classList.toggle('on', m === 'piece' && i === S.piece));
  // the depths not in use stay drawn but out of reach
  luEl.inert = m !== 'lineup'; lkEl.inert = m === 'lineup'; pcEl.inert = m !== 'piece';
  callsEl.inert = rail.inert = m === 'piece';
}
function openLook(k: number) {
  if (S.mode !== 'lineup' || S.intro < 1 || S.open > 0.02) return;
  S.sel = k; S.hovTo = -1; S.kbd = -1;
  fillLook(k);
  setMode('look');
  prefer(k);
}
function back() {
  if (S.travel) return;
  if (S.mode === 'piece') { setMode('look'); S.swap = null; }
  else if (S.mode === 'look') setMode('lineup');
}
function travel(k: number) {
  if (S.travel || S.mode === 'lineup' || k === S.sel || k < 0 || k > 3 || S.open < 1) return;
  if (S.mode === 'piece') setMode('look');
  S.travel = { from: S.sel, to: k, t: 0 };
  S.focTo = -1; S.call = -1; S.garment = -1;
  stage.classList.add('travelling');
  prefer(k);
}
function openPiece(i: number) {
  if (S.mode !== 'look' || S.travel || S.open < 1) return;
  if (!prods[S.sel][i]) { const k = S.sel; void arrived(k, i).then(() => { if (S.sel === k) openPiece(i); }); return; }
  S.piece = i; S.swap = null;
  setMode('piece');
}
function showPiece(i: number) {
  if (S.mode !== 'piece' || i === S.piece || S.swap) return;
  if (!prods[S.sel][i]) { const k = S.sel; void arrived(k, i).then(() => { if (S.sel === k) showPiece(i); }); return; }
  S.swap = { from: S.piece, t: 0 };
  S.piece = i;
  const was = rows.map((r) => r.getBoundingClientRect().top);
  rows.forEach((r, n) => r.classList.toggle('on', n === i));
  if (still) return;
  rows.forEach((r, n) => {
    const d = was[n] - r.getBoundingClientRect().top;
    if (Math.abs(d) > 0.5) r.animate([{ transform: `translateY(${d.toFixed(1)}px)` }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.2, .7, .2, 1)' });
  });
}

// ---------------------------------------------------------------- the hand
const cursor = $('.cursor'), cursorIn = $('span', cursor), cap = $('.lens-cap');
let cursorState = '';
function setCursor(s: string, label = '') {
  if (s === cursorState) return;
  cursorState = s; cursor.dataset.s = s;
  if (label) cursorIn.dataset.label = label;
}
stage.addEventListener('pointermove', (e) => {
  const r = stage.getBoundingClientRect();
  S.ptr.x = e.clientX - r.left; S.ptr.y = e.clientY - r.top;
  if (!S.ptr.in) { S.ptr.sx = S.ptr.x; S.ptr.sy = S.ptr.y; S.lens.x = S.ptr.x; S.lens.y = S.ptr.y; }
  S.ptr.in = e.pointerType !== 'touch';
  S.onLink = !!(e.target as Element).closest('a, button');
  cursor.style.transform = `translate3d(${S.ptr.x}px, ${S.ptr.y}px, 0)`;
  cursor.classList.toggle('in', S.ptr.in);
});
stage.addEventListener('pointerleave', () => { S.ptr.in = false; cursor.classList.remove('in'); });

/** Garment under a point on the man in play: 0..3, or -1. */
function garmentAt(x: number, y: number) {
  const m = hits[S.sel], r = S.man;
  if (!m) return -1;
  const u = (x - r[0]) / r[2], v = (y - r[1]) / r[3];
  if (u < 0 || u >= 1 || v < 0 || v >= 1) return -1;
  return m.d[Math.floor(v * m.h) * m.w + Math.floor(u * m.w)] - 1;
}
function manAt(x: number, y: number) {
  for (let k = 0; k < 4; k++) {
    const [cx, feet, h] = lineupMan(k), r = manRect(k, cx, feet, h), a = A[KEYS[k]], i = k * 2;
    const inBody = x > r[0] + a.left * r[2] && x < r[0] + a.right * r[2] && y > r[1] + a.top * r[3] && y < feet;
    const inLetter = x > lg.x[i] && x < lg.x[i] + (wide ? lg.lw : lg.lw * 2 + lg.g) && y >= feet - 2 && y < lg.base;
    if (inBody || inLetter) return k;
  }
  return -1;
}
const inRect = (x: number, y: number, r: number[], pad = 0) => x > r[0] + r[2] * pad && x < r[0] + r[2] * (1 - pad) && y > r[1] + r[3] * pad && y < r[1] + r[3] * (1 - pad);

function hand(dt: number) {
  const p = S.ptr, ln = S.lens, settled = S.open >= 1 && !S.travel;
  let lensOn = false, lensTex: Tex | undefined, capText = '';
  let lx = p.x, ly = p.y;
  S.hovTo = -1; S.garment = -1;
  if (S.mode === 'lineup') {
    if (p.in && !S.onLink && S.open < 0.02 && S.intro >= 1) S.hovTo = manAt(p.x, p.y);
    if (S.kbd >= 0) S.hovTo = S.kbd;
    S.focTo = -1;
    if (S.hovTo >= 0) { setCursor('open', 'Open'); prefer(S.hovTo); } else setCursor(S.onLink ? 'link' : 'dot');
  } else if (S.mode === 'look') {
    if (p.in && !S.onLink && settled) S.garment = garmentAt(p.x, p.y);
    if (S.garment >= 0 && !cloth[S.sel][S.garment]) prefer(S.sel, S.garment);
    S.focTo = !settled ? -1 : S.call >= 0 ? S.call : S.garment;
    if (S.garment >= 0 && S.call < 0) {
      lensOn = true; lensTex = cloth[S.sel][S.garment]; capText = LOOKS[S.sel].pieces[S.garment].lens;
      setCursor('lens');
    } else setCursor(S.onLink ? 'link' : 'dot');
  } else {
    S.focTo = S.piece;
    // the glass rests beside the piece, and comes to the hand when the hand is on it
    const pr = S.prod, on = p.in && !S.onLink && inRect(p.x, p.y, pr, 0.08) && S.pc > 0.9;
    const g = p.in && !S.onLink && settled ? garmentAt(p.x, p.y) : -1;
    if (g >= 0 && g !== S.piece) S.garment = g;
    lensOn = S.pc > 0.55; lensTex = cloth[S.sel][S.piece]; capText = LOOKS[S.sel].pieces[S.piece].lens;
    if (!on) { lx = pr[0] + pr[2] * (wide ? 0.9 : 0.84); ly = pr[1] + pr[3] * (wide ? 0.8 : 0.82); }
    setCursor(on ? 'lens' : S.garment >= 0 ? 'open' : S.onLink ? 'link' : 'dot', S.garment >= 0 ? 'Lift' : '');
  }
  if (!lensTex) lensOn = false;

  // springs
  for (let k = 0; k < 4; k++) S.hov[k] = damp(S.hov[k], S.hovTo === k ? 1 : 0, S.hovTo === k ? 9 : 6, dt);
  for (let i = 0; i < 4; i++) S.foc[i] = damp(S.foc[i], S.focTo === i ? 1 : 0, 11, dt);
  if (S.focTo !== S.focOld) {
    if (S.focTo >= 0) S.ring = 0;
    S.focOld = S.focTo;
    callsEl.classList.toggle('has', S.focTo >= 0);
    calls.forEach((c, i) => c.classList.toggle('on', i === S.focTo));
    lines.forEach((g, i) => g.classList.toggle('on', i === S.focTo));
  }
  S.ring = Math.min(1, S.ring + dt / 0.8);
  S.swell = damp(S.swell, p.in && S.mode === 'lineup' && S.intro >= 1 ? 1 : 0, 5, dt);
  p.sx = damp(p.sx, p.x, 10, dt); p.sy = damp(p.sy, p.y, 10, dt);
  // a tap never moves the pointer, so anything that leans with the hand rests when there is no hand
  p.nx = damp(p.nx, p.in ? clamp(p.x / W - 0.5, -0.5, 0.5) : 0, 6, dt); p.ny = damp(p.ny, p.in ? clamp(p.y / H - 0.5, -0.5, 0.5) : 0, 6, dt);

  // the glass
  if (lensOn && lensTex) {
    if (ln.v < 0.02) { ln.x = lx; ln.y = ly; ln.a = ln.b = lensTex; ln.mix = 1; }
    else if (lensTex !== ln.b) { ln.a = ln.mix > 0.5 ? ln.b : ln.a; ln.b = lensTex; ln.mix = 0; }
    if (capText !== ln.cap) { ln.cap = capText; $('span', cap).textContent = capText; }
  }
  ln.on = lensOn;
  ln.v = toward(ln.v, lensOn ? 1 : 0, dt / (lensOn ? 0.32 : 0.2));
  ln.mix = Math.min(1, ln.mix + dt / 0.22);
  const k = S.mode === 'piece' ? 7 : 22;
  ln.x = damp(ln.x, lx, k, dt); ln.y = damp(ln.y, ly, k, dt);
  cap.classList.toggle('on', lensOn && ln.v > 0.6);
  if (ln.v > 0.01) cap.style.transform = `translate3d(${ln.x.toFixed(1)}px, ${(ln.y + lk.lensR - 9).toFixed(1)}px, 0) translateX(-50%)`;
}

stage.addEventListener('click', (e) => {
  if ((e.target as Element).closest('a, button')) return;
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  if (S.mode === 'lineup') { const k = manAt(x, y); if (k >= 0) openLook(k); }
  else if (S.mode === 'look' && S.open >= 1 && !S.travel) {
    const g = garmentAt(x, y);
    if (g < 0) { if (!S.ptr.in) S.call = -1; return; }
    // by touch there is no hover: the first tap reads the garment, the second lifts it
    if (!S.ptr.in && S.call !== g) { S.call = g; return; }
    openPiece(g);
  } else if (S.mode === 'piece') { const g = garmentAt(x, y); if (g >= 0) showPiece(g); }
});
backBtn.addEventListener('click', (e) => { e.stopPropagation(); back(); });
$$<HTMLAnchorElement>('[data-go="lineup"]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault(); e.stopPropagation();
  if (S.mode === 'piece') setMode('look');
  if (S.mode === 'look' && !S.travel) setMode('lineup');
  window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
}));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') back();
  else if (S.mode === 'look' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); travel(S.sel + (e.key === 'ArrowUp' ? 1 : -1)); }
  else if (S.mode === 'piece' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); showPiece(clamp(S.piece + (e.key === 'ArrowDown' ? 1 : -1), 0, 3)); }
});

// ---------------------------------------------------------------- all sixteen, below the stage
const grid = $('.grid');
// a tile's fabric is fetched when the tile comes near, not with the page
const near = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  const x = $('.tile-x', e.target as HTMLElement);
  x.style.backgroundImage = `url(${x.dataset.x})`;
  near.unobserve(e.target);
}), { rootMargin: '500px' });
LOOKS.forEach((L, k) => L.pieces.forEach((p, i) => {
  const a = document.createElement('a');
  a.className = 'tile'; a.href = '#top';
  a.style.setProperty('--g', L.ground); a.style.setProperty('--f', L.fg);
  const pa = A.products?.[`${L.key}-${i + 1}`];
  a.innerHTML = `<i class="tile-x" data-x="${base}altitude/${L.key}-${i + 1}-x-s.webp"></i>`
    + `<img class="tile-p" src="${base}altitude/${L.key}-${i + 1}-s.webp" alt="${p.name}, ${p.kind}" loading="lazy" decoding="async"${pa ? ` width="${pa.w}" height="${pa.h}"` : ''}>`
    + `<span class="tile-top"><em>${metres(L.metres)}</em><em>${p.lens}</em></span>`
    + `<span class="tile-cap"><b>${p.name}</b><em>${euro(p.price)}</em></span>`;
  near.observe(a);
  a.addEventListener('pointermove', (e) => {
    const r = a.getBoundingClientRect();
    a.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`); a.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
  });
  a.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    jump(k, i);
  });
  grid.append(a);
}));

/** Straight to one piece of one look, from anywhere. */
async function jump(k: number, i: number) {
  await arrived(k, i);
  S.travel = null; S.swap = null; stage.classList.remove('travelling');
  S.sel = k; S.piece = i; S.open = 1; S.pc = 0; S.hov.fill(0);
  fillLook(k);
  setMode('piece');
}

// ---------------------------------------------------------------- the loop
let last = performance.now(), warmed = false, navTone = -2;
/** The bar's words take the colour of whatever ground is under them, at the moment it gets there. */
function toneNav() {
  const tr = S.travel;
  let k = -1;
  if (tr) k = (tr.to > tr.from ? ease(tr.t) > 0.06 : ease(tr.t) > 0.94) ? tr.to : tr.from;
  else if (S.open > 0 && ease(lin(S.open, 0.05, 0.8)) > 0.93) k = S.sel;
  if (k === navTone) return;
  navTone = k;
  navEl.style.color = k < 0 ? INK : LOOKS[k].fg;
  navEl.style.setProperty('--nav-mark', k < 0 ? ORANGE : LOOKS[k].mark);
}
const calm = () => S.intro >= 1 && (S.open === 0 || S.open === 1) && (S.pc === 0 || S.pc === 1) && !S.travel && !S.swap;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (S.visible) {
    S.t += dt;
    S.intro = Math.min(1, S.intro + dt / (still ? 0.01 : 1.5));
    S.open = toward(S.open, S.mode === 'lineup' ? 0 : 1, dt / (still ? 0.01 : S.mode === 'lineup' ? 0.95 : 1.2));
    S.pc = toward(S.pc, S.mode === 'piece' ? 1 : 0, dt / (still ? 0.01 : S.mode === 'piece' ? 1.0 : 0.6));
    if (S.travel) {
      const tr = S.travel, was = tr.t;
      tr.t = Math.min(1, tr.t + dt / (still ? 0.01 : 1.15));
      if (was < 0.5 && tr.t >= 0.5) { S.sel = tr.to; fillLook(tr.to); S.sel = tr.from; }
      if (tr.t >= 1) { S.sel = tr.to; S.travel = null; stage.classList.remove('travelling'); layCalls(); }
    }
    if (S.swap) { S.swap.t = Math.min(1, S.swap.t + dt / 0.7); if (S.swap.t >= 1) S.swap = null; }
    lineupGeo();
    hand(dt);
    draw();
    toneNav();
    if (!warmed) { warmed = true; warm(figs[0], false); warm(figs[0], true); }
    if (S.open < 1) for (let k = 0; k < 4; k++) {
      const i = k * 2 + 1;
      if (wide) tags[k].style.transform = `translate3d(${lg.x[i].toFixed(1)}px, ${(lg.top[i] - 10).toFixed(1)}px, 0) translateY(-100%)`;
      else { const [cx, feet, h] = lineupMan(k); tags[k].style.transform = `translate3d(${cx.toFixed(1)}px, ${(feet - h - 8).toFixed(1)}px, 0) translate(-50%, -100%)`; }
      tags[k].classList.toggle('on', S.hovTo === k);
    }
  }
  // one chore every other frame and none during a big move; at once if a piece has been asked for and is not here
  sinceChore++;
  if (chores.length && (waiting.size || (sinceChore >= 2 && calm()))) { sinceChore = 0; chores.shift()!(); }
  requestAnimationFrame(frame);
}

new IntersectionObserver(([e]) => { S.visible = e.isIntersecting; }).observe(stage);
new ResizeObserver(resize).observe(stage);

(async () => {
  resize();
  fillLook(S.sel);
  setMode('lineup');
  await Promise.all([loadMen(), document.fonts.load('800 40px "Sofia X"'), document.fonts.load('500 14px "Sofia Semi"')]);
  layCalls();
  void feed();
  void stage.offsetHeight;      // the waiting state has to have been drawn once, or there is nothing to arrive from
  document.body.classList.remove('loading');
  last = performance.now();
  requestAnimationFrame(frame);
  // deep link for review: ?look=2 or ?look=2&piece=1
  const q = query.get('look');
  if (q) {
    const k = clamp(parseInt(q, 10) - 1, 0, 3), pi = query.get('piece');
    S.intro = 1;
    if (pi) void jump(k, clamp(parseInt(pi, 10) - 1, 0, 3));
    else { S.sel = k; S.open = 1; fillLook(k); setMode('look'); prefer(k); }
  }
})();
