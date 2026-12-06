import art from './art.json';
import { Stage, Camera, type Tex, type V3 } from './gl';
import { programs } from './shaders';
import { LOOKS, BLUE, INK, BONE, CONCRETE, HAZE, hex } from './data';

const $ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as E;
const $$ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as E[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const toward = (a: number, b: number, d: number) => (a < b ? Math.min(b, a + d) : Math.max(b, a - d));
const RAD = Math.PI / 180;

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (k: string, small = lite) => `${base}district/${k}${small ? '-s' : ''}.webp`;

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]district|public[\\/]district)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/district/');
  if (!mine) return new Promise<void>(() => {});
});

// ---------------------------------------------------------------- the world, in metres
type PieceArt = { l: [number, number]; r: [number, number]; mid: [number, number]; box: [number, number, number, number]; area: number };
type ManArt = { w: number; h: number; pxm: number; pad: number; range: number; top: number; sole: number; foot: number; left: number; right: number; pieces: PieceArt[] };
type PaintArt = { w: number; h: number; pad: number; marks: Record<string, [number, number, number, number]> };
const A = art as unknown as Record<string, ManArt> & { paint: PaintArt };

const N = LOOKS.length;
const Z0 = 6, GAP = 13;                       // the first man, and the walk between two men
const manZ = (k: number) => Z0 + GAP * k;
const PLATE_W = 7.8, PLATE_L = 8.6, HINGE = 0.34, PLATE_OFF = 0.8;   // each plate sits a little to its man's side
const WALL_Z = manZ(N - 1) + GAP + 9.5, WALL_W = 14, WALL_H = 5.4, VIEW_W = 11.4;   // the wall, and how much of it the last view takes in
const EYE = 1.6;
const SEE = 18.5;                             // how far the air lets you see

const men = LOOKS.map((L, k) => {
  const a = A[L.key];
  const W = a.w / a.pxm, H = a.h / a.pxm, x = L.side * 0.6;
  const left = x - a.foot / a.pxm;            // world x of the picture's left edge
  return {
    L, a, k, z: manZ(k), W, H, x, left,
    top: a.sole / a.pxm,                      // world y of the picture's top edge: his soles are on the floor
    tall: (a.sole - a.top) / a.pxm,
    mid: left + (a.left + a.right) / 2 / a.pxm,
    wide: (a.right - a.left) / a.pxm,
    col: hex(L.plate), ink: hex(L.paint),
    px: L.side * PLATE_OFF,                   // the middle of his plate
  };
});
type Man = (typeof men)[number];

const col = { floor: hex(CONCRETE), haze: hex(HAZE), top: hex('#b1b3b0'), bone: hex(BONE), ink: hex(INK), blue: hex(BLUE) };

// A word of the paint sheet, laid into a box so that its ink (not its margin) fills the box.
const mark = (key: string) => {
  const [x, y, w, h] = A.paint.marks[key], p = A.paint.pad;
  return { uv: [x / A.paint.w, y / A.paint.h, w / A.paint.w, h / A.paint.h], padX: p / (w - 2 * p), padY: p / (h - 2 * p), ratio: (w - 2 * p) / (h - 2 * p) };
};
const boxed = (key: string, x0: number, y0: number, x1: number, y1: number) => {
  const m = mark(key), w = x1 - x0, h = y1 - y0;
  return { rect: [x0 - w * m.padX, y0 - h * m.padY, x1 + w * m.padX, y1 + h * m.padY], uv: m.uv };
};

// The word on each plate: letters of one width, stretched long like road markings, set against the side he does not stand on.
const WORD_V0 = 2.75, WORD_V1 = PLATE_L - 0.75, LETTER = 0.518;
const words = men.map((m) => {
  const natural = mark(m.L.mark).ratio;                           // width over height of the word as drawn
  const letters = m.L.mark.length;
  const w = Math.min(PLATE_W - 1.3, (letters * LETTER * natural) / (letters * 0.86));
  const width = m.L.mark === 'district' ? PLATE_W - 1.35 : w;
  const x0 = m.L.mark === 'district' ? -width / 2 : m.L.side > 0 ? -PLATE_W / 2 + 0.68 : PLATE_W / 2 - 0.68 - width;
  return boxed(m.L.mark, x0, WORD_V0, x0 + width, WORD_V1);
});

// Marks on bare concrete: each district's number beside its crossing.
const marks = men.map((m) => {
  const w = 1.5, l = 3.3, x = m.L.side * 3.7, z = m.z - 4.9;
  const b = boxed(`k${m.k + 1}`, x - w / 2, z, x + w / 2, z + l);
  return { O: [b.rect[0], 0.003, b.rect[1]] as V3, U: [b.rect[2] - b.rect[0], 0, 0] as V3, V: [0, 0, b.rect[3] - b.rect[1]] as V3, uv: b.uv, ink: col.blue };
});
for (const m of men) for (const s of [-1, 1]) {
  const ax = m.px + s * (PLATE_W / 2 + 0.85);
  const b = boxed('arrow', ax - 0.33, m.z + 3.4, ax + 0.33, m.z + 7.6);
  marks.push({ O: [b.rect[0], 0.003, b.rect[1]], U: [b.rect[2] - b.rect[0], 0, 0], V: [0, 0, b.rect[3] - b.rect[1]], uv: b.uv, ink: col.bone });
}

// The wall at the end: the five of them printed on it, shoulder to shoulder.
const mural = new Float32Array(N * 4);
let printScale = 1;
function printMural(scale: number, gap: number) {
  const total = men.reduce((s, m) => s + m.wide * scale, 0) + gap * (N - 1);
  let x = -total / 2;
  men.forEach((m, k) => {
    const padL = (m.a.left / m.a.pxm) * scale, padB = ((m.a.h - m.a.sole) / m.a.pxm) * scale;
    mural.set([x - padL, -padB, m.W * scale, m.H * scale], k * 4);
    x += m.wide * scale + gap;
  });
  printScale = scale;
}
let wallWord = boxed('district', -WALL_W / 2 + 0.75, 1.2, WALL_W / 2 - 0.75, 2.7);

// ---------------------------------------------------------------- stage and pictures
const canvas = $<HTMLCanvasElement>('#gl');
const st = new Stage(canvas, lite ? 1.5 : 2);
const P = programs(st);
const cam = new Camera();
const none = st.blank();
const flat = st.blank(128, 128, 128, 255);

let concrete: Tex = flat, paint: Tex = none;
const figs: Tex[] = men.map(() => none), maps: Tex[] = men.map(() => none);
const hits: ({ w: number; h: number; d: Uint8Array } | null)[] = men.map(() => null);

const bitmap = async (u: string, pre: boolean) => createImageBitmap(await (await fetch(u)).blob(), { premultiplyAlpha: pre ? 'premultiply' : 'none', colorSpaceConversion: 'none' });
const frameGap = () => new Promise(requestAnimationFrame);

/** Which garment each cell of the figure belongs to (1..4), or 5 for the rest of him; read once from the distance fields. */
function hitMap(bm: ImageBitmap) {
  const w = 96, h = Math.round((w * bm.height) / (bm.width / 2));
  const c = document.createElement('canvas');
  c.width = w * 2; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(bm, 0, 0, w * 2, h);
  const px = x.getImageData(0, 0, w * 2, h).data, d = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = (j * w * 2 + i) * 4, b = a + w * 4;
    // the nearest garment within about a finger's width counts, so the gap between two legs is still the trousers
    const v = [px[a], px[a + 1], px[a + 2], px[b]], n = v.indexOf(Math.max(...v));
    d[j * w + i] = v[n] > 96 ? n + 1 : px[b + 1] > 120 ? 5 : 0;
  }
  return { w, h, d };
}

async function loadMan(k: number) {
  const key = LOOKS[k].key;
  const [f, m] = await Promise.all([bitmap(src(`m-${key}`), true), bitmap(src(`m-${key}-map`), false)]);
  await frameGap();
  figs[k] = st.tex(f, f.width, f.height);
  await frameGap();
  maps[k] = st.tex(m, m.width, m.height, false);
  hits[k] = hitMap(m);
  f.close(); m.close();
}

// ---------------------------------------------------------------- the walk
// Scroll is counted in steps: 0 the start, then one stop per man, then the wall.
const US = [0, 0.7, 1.7, 2.7, 3.7, 4.7, 6.05];
const stopU = (k: number) => US[k + 1];
let unit = 1, restD = 4.6, pitch = -8 * RAD, endPitch = -8 * RAD, aside = 0.17, portrait = false;

const restZ = (k: number) => manZ(k) - restD;
const restX = (k: number) => men[k].mid - men[k].L.side * aside * 2 * restD * cam.half * cam.aspect;
const endD = () => (portrait ? 9.5 : clamp(VIEW_W * 0.47 / (cam.half * cam.aspect), 8.5, 12.5));

function path(u: number): [number, number] {
  u = clamp(u, 0, US[N + 1]);
  let i = 0;
  while (i < N && u > US[i + 1]) i++;
  const t = (u - US[i]) / (US[i + 1] - US[i]);
  const zs = [restZ(0) - 1.15, ...men.map((_, k) => restZ(k)), WALL_Z - endD()];
  const xs = [restX(0), ...men.map((_, k) => restX(k)), 0];
  // slow near a man, quick across the open floor, and never quite still
  const f = 0.14 * t + 0.86 * smoother(t);
  return [mix(zs[i], zs[i + 1], f), mix(xs[i], xs[i + 1], smoother(t))];
}

/** Where the camera stands for one man's look: him large, and to the left of the list. */
function lookPose(m: Man): { pos: V3; pitch: number } {
  const span = portrait ? 0.4 : 0.8, feet = portrait ? 0.47 : 0.065, fx = portrait ? 0.5 : 0.35;
  const reach = 2 * cam.half * cam.aspect;
  const d = Math.max(m.tall / (span * 2 * cam.half), m.wide / ((portrait ? 0.9 : 0.47) * reach));
  const beta = Math.atan((1 - 2 * feet) * cam.half);
  // he stands left of the list, but never so far that the edge of his wall comes into view
  const shift = Math.min((0.5 - fx) * reach * d, 0.56);
  return { pos: [m.mid + shift, d * Math.tan(beta - pitch), m.z - d], pitch };
}

// ---------------------------------------------------------------- state
const track = $('.track');
let target = 0, cur = 0, u = 0;
let lookK = 0, want = 0, openT = 0, openedAt = 0, pending = -1;
let hoverMan = -1, hint = 0, focus = 0;
let sel = -1, pinned = -1;
let stirred = false;                          // the hand has moved since the wall finished rising
const ks = [0, 0, 0, 0];
const ptr = { x: -1, y: -1, in: false, nx: 0, ny: 0, sx: 0, sy: 0, vx: 0 };
let see = 3.2, born = 0, ready = false;
let bag = 0;
const inBag = new Set<number>();

function layout() {
  const w = innerWidth, h = innerHeight;
  st.resize(w, h);
  cam.aspect = w / h;
  portrait = cam.aspect < 0.9;
  const t = clamp((cam.aspect - 0.8) / (1.35 - 0.8));
  restD = mix(5.9, 4.6, t);
  pitch = -mix(6.5, 8, t) * RAD;
  aside = mix(0, 0.17, t);
  unit = h * 1.15;
  // the word on the last wall sits just under the bar, whatever the shape of the screen
  // at the wall the camera lifts its eyes a little, so the name has room above their heads
  endPitch = portrait ? pitch : -4 * RAD;
  const d = endD(), tall = 2 * d * cam.half, topY = EYE + d * Math.tan(cam.fov / 2 + endPitch);
  if (portrait) {
    // a narrow screen: the five stand closer and smaller, and the name stands tall behind them in the narrow cut
    const fit = tall * cam.aspect * 0.9, scale = fit / (men.reduce((s, m) => s + m.wide, 0) - 0.14 * (N - 1));
    printMural(scale, -0.14 * scale);
    wallWord = boxed('tall', -fit / 2, 1.02 * scale, fit / 2, Math.min(topY - 0.115 * tall, WALL_H - 0.7));
  } else {
    printMural(1, 0.3);
    // the name at its own proportions, midway between their heads and the bar
    const ww = Math.min(VIEW_W - 1.5, tall * cam.aspect * 0.92), wh = ww / mark('district').ratio;
    const top = Math.min((1.9 + topY - (92 / h) * tall) / 2 + wh / 2, WALL_H - 0.55);
    wallWord = boxed('district', -ww / 2, top - wh, ww / 2, top);
  }
  track.style.height = `${Math.round(US[N + 1] * unit + h)}px`;
}

// ---------------------------------------------------------------- the page over the picture
const body = document.body;
const intro = $('.intro'), outro = $('.outro'), cardsEl = $('.cards'), indexEl = $('.index');
const lookEl = $('.look'), rowsEl = $('.rows', lookEl), tagsEl = $('.tags'), cursor = $('.cursor');
const bagEl = $('.bag');

cardsEl.innerHTML = LOOKS.map((L, k) => `
  <article class="card" data-k="${k}" data-side="${L.side > 0 ? 'l' : 'r'}">
    <p class="card-no"><span class="ln"><span><b>${L.no}</b><i lang="ja">${L.ku}</i></span></span></p>
    <h2 class="card-name"><span class="ln"><span>${L.name}</span></span></h2>
    <p class="card-line"><span class="ln"><span>${L.who}. ${L.line}</span></span></p>
    <p class="card-act"><span class="ln"><span><button class="card-open" type="button" data-open="${k}" tabindex="-1"><span>Open the look</span><i aria-hidden="true"></i></button></span></span></p>
  </article>`).join('');
indexEl.innerHTML = LOOKS.map((L, k) => `<a href="#look-${L.no}" data-go="${k}" lang="ja" aria-label="${L.no} ${L.name}"><i></i><span>${L.ku}</span></a>`).join('');
tagsEl.insertAdjacentHTML('beforeend', [0, 1, 2, 3].map((n) => `<div class="tag" data-n="${n}"><i></i><b>${n + 1}</b><span></span><em></em></div>`).join(''));
const strings = $<SVGSVGElement>('.strings', tagsEl);
strings.innerHTML = [0, 1, 2, 3].map(() => '<line/>').join('');
const lines = $$<SVGLineElement>('line', strings), tagEls = $$('.tag', tagsEl);

type Rise = { el: HTMLElement; lines: HTMLElement[]; w: number; dir: number };
const rise = (el: HTMLElement): Rise => ({ el, lines: $$('.ln > span', el), w: -1, dir: 0 });
const cards = $$('.card', cardsEl).map(rise), introR = rise(intro), outroR = rise(outro);
const openers = $$<HTMLButtonElement>('.card-open', cardsEl);
const indexLinks = $$('a', indexEl);

/** Lines rise into place from below and leave upwards: w 0..1 shown, dir +1 still below, -1 gone above. */
function show(r: Rise, w: number, dir: number) {
  w = Math.round(w * 500) / 500;
  if (w === r.w && dir === r.dir) return;
  r.w = w; r.dir = dir;
  r.el.style.visibility = w <= 0 ? 'hidden' : 'visible';
  const n = r.lines.length;
  r.lines.forEach((l, i) => {
    const lag = dir > 0 ? i : n - 1 - i;
    const wi = clamp(w * (1 + 0.22 * (n - 1)) - 0.22 * lag);
    l.style.transform = `translate3d(0,${(dir * (1 - smoother(wi)) * 124).toFixed(2)}%,0)`;
  });
}

const euro = (n: number) => `€${n}`;

function fillLook(k: number) {
  const L = LOOKS[k], next = LOOKS[(k + 1) % N];
  lookEl.dataset.k = String(k);
  $('.look-no b', lookEl).textContent = L.no;
  $('.look-no span', lookEl).textContent = L.ku;
  $('.look-name .ln > span', lookEl).textContent = L.name;
  $('.look-who .ln > span', lookEl).textContent = `${L.who} wears four pieces.`;
  rowsEl.innerHTML = L.pieces.map((p, n) => `
    <li class="row" data-n="${n}"><button type="button" data-n="${n}">
      <span class="row-n">${n + 1}</span><span class="row-name">${p.name}</span><span class="row-price">${euro(p.price)}</span>
      <span class="row-more"><span><img src="${src(`p-${L.key}-${n + 1}`, false)}" alt="${p.name}" decoding="async" draggable="false"><span class="row-note">${p.note}</span></span></span>
    </button></li>`).join('');
  $('.look-sum b', lookEl).textContent = euro(L.pieces.reduce((s, p) => s + p.price, 0));
  $('.next span').innerHTML = `Next<em>, ${next.no} ${next.name}</em>`;
  $('.add span', lookEl).textContent = inBag.has(k) ? 'In the bag' : 'Add the look to bag';
  $('.add', lookEl).classList.toggle('on', inBag.has(k));
  tagEls.forEach((t, n) => {
    $('span', t).textContent = L.pieces[n].name;
    $('em', t).textContent = euro(L.pieces[n].price);
  });
}

function setMode() {
  const on = want === 1;
  body.dataset.mode = on ? 'look' : 'walk';
  body.dataset.text = on ? LOOKS[lookK].text : 'dark';
  body.dataset.plate = on ? (LOOKS[lookK].plate === BONE ? 'bone' : LOOKS[lookK].plate === INK ? 'ink' : 'blue') : '';
  lookEl.setAttribute('aria-hidden', String(!on));
  openers.forEach((b, k) => { b.tabIndex = !on && k === focus ? 0 : -1; });
}

function open(k: number) {
  if (want === 1 && lookK === k) return;
  if (!hits[k]) return;
  lookK = k; want = 1; openedAt = scrollY; pending = -1; stirred = false;
  select(-1); pinned = -1;
  fillLook(k);
  void lookEl.offsetWidth;                      // the new rows take their hidden place before they are asked to rise
  setMode();
  // the tags drop in swinging
  tags.forEach((t, n) => { t.th = (n % 2 ? -1 : 1) * (0.7 + 0.2 * n); t.om = 0; t.ph = t.th; t.ax = NaN; t.sc = 1; });
}
function close() {
  if (want === 0) return;
  want = 0; select(-1); pinned = -1;
  setMode();
}
const go = (k: number, smoothly = true) => scrollTo({ top: Math.round(stopU(k) * unit), behavior: smoothly && !still ? 'smooth' : 'auto' });

function select(n: number) {
  if (sel === n) return;
  sel = n;
  $$('.row', rowsEl).forEach((r, i) => r.classList.toggle('on', i === n));
  rowsEl.classList.toggle('has', n >= 0);
  tagEls.forEach((t, i) => { t.classList.toggle('on', i === n); t.classList.toggle('off', n >= 0 && i !== n); });
}

// ---------------------------------------------------------------- swing tags
const tags = [0, 1, 2, 3].map(() => ({ th: 0, om: 0, ph: 0, ax: NaN, av: 0, hx: 0, hy: 0, sc: 1 }));
const STRING = 30, TAG_LEN = 138;

function swing(dt: number, e: number) {
  const m = men[lookK], L = m.L, vis = smooth(0.72, 0.98, e);
  tagsEl.style.opacity = vis.toFixed(3);
  tagsEl.style.visibility = vis > 0.001 && !portrait ? 'visible' : 'hidden';
  if (vis <= 0.001 || portrait) return;
  const now = performance.now() / 1000;
  const ground = cam.project([m.x, 0, m.z], st.W, st.H)[1] + 30;
  tags.forEach((t, n) => {
    const piece = m.a.pieces[n], side = L.pieces[n].side, at = piece[side];
    const [ax, ay] = cam.project([m.left + at[0] * m.W, m.top - at[1] * m.H, m.z], st.W, st.H);
    // the tie point moving under it sets it swinging; a hand passing by pushes it
    const v = Number.isNaN(t.ax) ? 0 : (ax - t.ax) / Math.max(dt, 1e-3);
    const acc = clamp((v - t.av) / Math.max(dt, 1e-3), -6000, 6000);
    t.ax = ax; t.av = v;
    const len = 96;
    // a tag tied too near the floor to hang comes to rest lying on it, away from him
    const room = (ground - ay) / TAG_LEN;
    const rest = room < 1 ? (side === 'l' ? -1 : 1) * Math.acos(clamp(room, 0.18, 1)) : 0;
    let a = -38 * Math.sin(t.th - rest) - 3.1 * t.om - (acc / len) * Math.cos(t.th) * 0.5;
    a += 0.22 * Math.sin(now * 1.15 + n * 2.3);
    const dx = ptr.sx - t.hx, dy = ptr.sy - (t.hy + 44);
    if (ptr.in) a += clamp(ptr.vx / len, -14, 14) * Math.exp(-(dx * dx + dy * dy) / 5200) * 2.6;
    t.om += a * dt; t.th += t.om * dt;
    t.th = clamp(t.th, -1.45, 1.45);
    t.sc = damp(t.sc, n === sel ? 1.16 : 1, 12, dt);
    t.ph = damp(t.ph, t.th, 16, dt);
    t.hx = ax + Math.sin(t.th) * STRING; t.hy = ay + Math.cos(t.th) * STRING;
    lines[n].setAttribute('x1', ax.toFixed(1)); lines[n].setAttribute('y1', ay.toFixed(1));
    lines[n].setAttribute('x2', t.hx.toFixed(1)); lines[n].setAttribute('y2', t.hy.toFixed(1));
    tagEls[n].style.transform = `translate3d(${t.hx.toFixed(1)}px,${t.hy.toFixed(1)}px,0) rotate(${(-t.ph).toFixed(4)}rad) scale(${t.sc.toFixed(3)})`;
  });
}

// ---------------------------------------------------------------- what is under the hand
function pick(x: number, y: number): { k: number; g: number } | null {
  for (let k = 0; k < N; k++) {
    const m = men[k], d = m.z - cam.pos[2], h = hits[k];
    if (d < 2.6 || d > 26 || !h) continue;        // not a man already fading past the camera
    const [wx, wy] = cam.onPlane(x, y, st.W, st.H, m.z);
    const a = (wx - m.left) / m.W, b = (m.top - wy) / m.H;
    if (a < 0 || a >= 1 || b < 0 || b >= 1) continue;
    const n = h.d[Math.floor(b * h.h) * h.w + Math.floor(a * h.w)];
    if (n) return { k, g: n <= 4 ? n - 1 : -1 };
  }
  return null;
}

function hover() {
  if (!ptr.in || !ready) { hoverMan = -1; return; }
  const hit = pick(ptr.x, ptr.y);
  if (want === 1) {
    hoverMan = -1;
    if (stirred && overCanvas && pinned < 0) select(hit && hit.k === lookK ? hit.g : -1);
  } else hoverMan = overCanvas && hit ? hit.k : -1;
}

let overCanvas = false;
addEventListener('pointermove', (e) => {
  ptr.vx = e.clientX - (ptr.in ? ptr.x : e.clientX);
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.in = e.pointerType !== 'touch';
  overCanvas = e.target === canvas;
  if (want === 1 && openT > 0.9) stirred = true;
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { ptr.in = false; });
addEventListener('blur', () => { ptr.in = false; });

canvas.addEventListener('click', (e) => {
  const hit = pick(e.clientX, e.clientY);
  if (want === 1) {
    if (hit && hit.k === lookK && hit.g >= 0) { pinned = pinned === hit.g ? -1 : hit.g; select(pinned); }
    else if (pinned >= 0) { pinned = -1; select(-1); }
    return;
  }
  if (!hit) return;
  if (hit.k === focus && Math.abs(u - stopU(focus)) < 0.42) open(hit.k);
  else { pending = hit.k; go(hit.k); }
});

document.addEventListener('click', (e) => {
  const t = (e.target as Element).closest<HTMLElement>('[data-open],[data-go],[data-top],.close,.next,.add,.logo,.bag');
  if (!t) return;
  if (t.dataset.open) { const k = +t.dataset.open; if (Math.abs(u - stopU(k)) < 0.1) open(k); else { pending = k; go(k); } }
  else if (t.dataset.go) { e.preventDefault(); close(); go(+t.dataset.go); }
  else if (t.matches('[data-top],.logo')) { e.preventDefault(); close(); scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); }
  else if (t.matches('.close')) close();
  else if (t.matches('.next')) { const k = (lookK + 1) % N; close(); pending = k; go(k); }
  else if (t.matches('.add')) {
    if (inBag.has(lookK)) inBag.delete(lookK); else inBag.add(lookK);
    bag = inBag.size * 4;
    $('b', bagEl).textContent = String(bag);
    bagEl.classList.remove('bump'); void bagEl.offsetWidth; bagEl.classList.add('bump');
    $('.add span', lookEl).textContent = inBag.has(lookK) ? 'In the bag' : 'Add the look to bag';
    t.classList.toggle('on', inBag.has(lookK));
  }
});

// a row or a tag under the hand lifts its piece; a tap pins it
const overPiece = (e: Event) => {
  const el = (e.target as Element).closest<HTMLElement>('.row button, .tag');
  if (el && want === 1 && pinned < 0 && (stirred || e.type === 'focusin')) select(+el.dataset.n!);
};
rowsEl.addEventListener('pointerover', overPiece);
tagsEl.addEventListener('pointerover', overPiece);
rowsEl.addEventListener('pointerleave', () => { if (pinned < 0) select(-1); });
tagsEl.addEventListener('pointerout', (e) => { if (pinned < 0 && (e.target as Element).closest('.tag')) select(-1); });
rowsEl.addEventListener('focusin', overPiece);
rowsEl.addEventListener('click', (e) => {
  const el = (e.target as Element).closest<HTMLElement>('.row button');
  if (!el) return;
  const n = +el.dataset.n!;
  pinned = pinned === n ? -1 : n; select(pinned);
});

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') close();
});
addEventListener('scroll', () => {
  target = scrollY;
  // walking on lets the wall fall back to the ground
  if (want === 1 && Math.abs(scrollY - openedAt) > innerHeight * 0.1) close();
}, { passive: true });
addEventListener('resize', layout);

// ---------------------------------------------------------------- one frame
const feet = new Float32Array(24), under = new Float32Array(20);
let last = 0;

function draw(e: number, t: number) {
  const C = cam.pos, m0 = men[lookK];
  st.shared = {
    uVP: cam.vp, uCam: C, uHaze: col.haze, uThick: 1 / see, uTime: t, uConcrete: concrete,
    uTop: col.top, uHorizon: 0.5 + (Math.tan(-cam.pitch) / cam.half) * 0.5, uViewH: canvas.height,
  };
  st.begin(col.haze[0], col.haze[1], col.haze[2]);
  const b = cam.backdrop(300);
  st.sheet(P.sky, b.O, b.U, b.V);

  // every man near enough to matter: how sharp, how solid
  let ahead = 99;
  for (const m of men) { const d = m.z - C[2]; if (d > 2.6 && d < ahead) ahead = d; }
  const focusD = mix(clamp(ahead, restD - 0.5, restD + 1.5), m0.z - lookPose(m0).pos[2], e);
  const seen = men.map((m) => {
    const d = m.z - C[2];
    const alpha = d < 0.7 ? 0 : smooth(1.05, 2.5, d);
    const hpx = (m.H / (2 * d * cam.half)) * st.H;                      // his picture's height on screen
    const soft = Math.abs(1 / Math.max(d, 0.4) - 1 / focusD) * 0.046 * st.H;   // softness in screen pixels
    return { d, alpha, hpx, soft };
  });
  men.forEach((m, k) => feet.set([m.x, m.z, m.wide * 0.43, 0.5 * seen[k].alpha], k * 4));
  // no floor is painted under a plate that lies flat on it
  men.forEach((m, k) => under.set(k === lookK && e > 0 ? [1, 1, 0, 0] : [m.px - PLATE_W / 2 + 0.3, m.z + HINGE + 0.45, m.px + PLATE_W / 2 - 0.3, m.z + HINGE + PLATE_L - 0.45], k * 4));

  st.sheet(P.floor, [-90, 0, C[2] - 3], [180, 0, 0], [0, 0, 210], {
    uFloor: col.floor, uBone: col.bone, uZ0: Z0, uGap: GAP, uFeet: feet, uUnder: under,
    uLifted: [m0.px - PLATE_W / 2, m0.z + HINGE, m0.px + PLATE_W / 2, m0.z + HINGE + PLATE_L], uLift: Math.min(1, e * 4),
  });
  for (const mk of marks) {
    const d = mk.O[2] + mk.V[2] - C[2];
    if (d > 0 && d < 60) st.sheet(P.mark, mk.O, mk.U, mk.V, { uPaint: paint, uUvRect: mk.uv, uInk: mk.ink });
  }
  st.sheet(P.wall, [-WALL_W / 2, 0, WALL_Z], [WALL_W, 0, 0], [0, WALL_H, 0], {
    uPaint: paint, uM0: figs[0], uM1: figs[1], uM2: figs[2], uM3: figs[3], uM4: figs[4], uR: mural,
    uSize: [WALL_W, WALL_H], uCol: col.blue, uInk: col.ink, uBone: col.bone, uWord: wallWord.rect, uWordUv: wallWord.uv, uDot: 0.028 * Math.max(0.62, printScale),
  });

  for (let k = N - 1; k >= 0; k--) {
    const m = men[k], s = seen[k], hinge = m.z + HINGE;
    if (hinge + PLATE_L > C[2] - 1 && s.d < 62) {
      const up = k === lookK ? e : 0;
      const ang = (up * 90 + (k === hoverMan && k === focus ? hint * 4.2 : 0)) * RAD;
      st.sheet(P.plate, [m.px - PLATE_W / 2, 0.002, hinge], [PLATE_W, 0, 0], [0, Math.sin(ang) * PLATE_L, Math.cos(ang) * PLATE_L], {
        uPaint: paint, uMan: figs[k], uSize: [PLATE_W, PLATE_L], uCol: m.col, uInk: m.ink, uFloor: col.floor,
        uWord: words[k].rect, uWordUv: words[k].uv, uUp: up, uSeed: 11.3 * (k + 1),
        uFoot: [m.x, m.z, m.wide * 0.43, 0.5 * s.alpha], uCast: [m.left, m.top - m.H, m.W, m.H],
      });
    }
    if (s.alpha <= 0 || s.d > 62) continue;
    const len = Math.min(1.9, m.tall * 0.85);
    st.sheet(P.shadow, [m.left + 0.02, 0.004, m.z + 0.03], [m.W, 0, 0], [len * 0.5, 0, len], { uTex: figs[k], uAlpha: s.alpha * (1 - (k === lookK ? e : 0)) });
    const by = s.soft / s.hpx, texels = (s.soft * m.a.h * (lite ? 0.5 : 1)) / s.hpx;
    const lift = k === lookK && e > 0.5;
    st.sheet(P.man, [m.left, m.top, m.z], [m.W, 0, 0], [0, -m.H, 0], {
      uTex: figs[k], uMap: maps[k], uBlur: [by * (m.a.h / m.a.w), by], uLod: Math.max(0, Math.log2(Math.max(1, texels * 0.5))),
      uAlpha: s.alpha, uMist: 0, uKs: lift ? ks : [0, 0, 0, 0], uDim: lift ? Math.max(...ks) * 0.62 : 0,
      uLine: m.L.plate === BONE ? col.blue : col.bone, uSink: m.col, uPx: [1 / m.a.w, 1 / m.a.h], uReach: m.a.range,
    });
  }
}

function page(e: number) {
  // the intro leaves upwards as the walk begins; each man's card rises as he comes to rest and leaves as he is passed
  const away = 1 - smooth(0, 0.3, e);
  show(introR, (1 - smooth(0.05, 0.32, u)) * away * smooth(0, 0.6, born), born < 1 ? 1 : -1);
  cards.forEach((c, k) => {
    const d = u - stopU(k);
    let w = 1 - smooth(0.13, 0.36, Math.abs(d));
    if (k === 0 && d < 0) w = smooth(0.36, 0.6, u);
    show(c, w * away, e > 0 ? -1 : d < 0 ? 1 : -1);
  });
  show(outroR, smooth(US[N + 1] - 0.55, US[N + 1] - 0.12, u), 1);

  let near = 0;
  for (let k = 1; k < N; k++) if (Math.abs(u - stopU(k)) < Math.abs(u - stopU(near))) near = k;
  const at = u > stopU(N - 1) + 0.6 ? -1 : near;
  if (near !== focus || indexEl.dataset.at !== String(at)) {
    focus = near;
    indexEl.dataset.at = String(at);
    indexLinks.forEach((a, k) => a.classList.toggle('on', k === at));
    openers.forEach((b, k) => { b.tabIndex = want === 0 && k === focus ? 0 : -1; });
  }
  body.classList.toggle('end', u > US[N + 1] - 0.5);
}

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  if (ready) born = Math.min(1, born + dt / 1.3);
  see = mix(3.4, SEE, smoother(born)) * (1 + 1.5 * smooth(US[N] + 0.35, US[N + 1], u));

  cur = Math.abs(target - cur) < 0.05 ? target : damp(cur, target, still ? 40 : 6.5, dt);
  u = cur / unit;
  openT = still ? want : toward(openT, want, dt / (want ? 1.2 : 0.95));
  const e = ease(openT);
  see *= 1 + 3 * e;                             // the air clears between him and you

  // a look asked for from elsewhere opens once the walk has arrived
  if (pending >= 0 && want === 0 && openT === 0 && Math.abs(u - stopU(pending)) < 0.04) open(pending);

  ptr.nx = damp(ptr.nx, ptr.in ? (ptr.x / st.W) * 2 - 1 : 0, 3.2, dt);
  ptr.ny = damp(ptr.ny, ptr.in ? (ptr.y / st.H) * 2 - 1 : 0, 3.2, dt);
  ptr.sx = damp(ptr.sx, ptr.x, 16, dt); ptr.sy = damp(ptr.sy, ptr.y, 16, dt);

  const [wz, wx] = path(u);
  const look = lookPose(men[lookK]);
  const sway = still ? 0 : 1 - e * 0.6;
  cam.pos = [
    mix(wx, look.pos[0], e) + ptr.nx * 0.13 * sway,
    mix(EYE, look.pos[1], e) - ptr.ny * 0.045 * sway,
    mix(wz, look.pos[2], e),
  ];
  cam.pitch = mix(mix(pitch, endPitch, smooth(US[N] + 0.3, US[N + 1], u)), look.pitch, e);
  cam.update();

  hover();
  hint = damp(hint, hoverMan >= 0 && hoverMan === focus && want === 0 ? 1 : 0, 7, dt);
  for (let i = 0; i < 4; i++) ks[i] = damp(ks[i], want === 1 && i === sel ? 1 : 0, 11, dt);

  draw(e, now / 1000);
  page(e);
  swing(dt, e);
  ptr.vx *= 0.6;

  const pill = hoverMan >= 0 && want === 0 && ptr.in;
  cursor.classList.toggle('on', pill);
  if (pill) {
    cursor.style.transform = `translate3d(${ptr.sx.toFixed(1)}px,${ptr.sy.toFixed(1)}px,0)`;
    const label = hoverMan === focus ? 'Open the look' : `${LOOKS[hoverMan].no} ${LOOKS[hoverMan].name}`;
    if (cursor.dataset.label !== label) { cursor.dataset.label = label; $('span', cursor).textContent = label; }
  }
  canvas.style.cursor = pill || (want === 1 && sel >= 0 && overCanvas) ? 'pointer' : '';
}

// ---------------------------------------------------------------- start
async function start() {
  layout();
  const at = query.get('at'), lk = query.get('look');
  if (lk !== null) scrollTo({ top: Math.round(stopU(+lk) * unit) });
  else if (at !== null) scrollTo({ top: Math.round(+at * unit) });
  target = cur = scrollY;
  setMode();
  requestAnimationFrame(frame);

  const [c, p] = await Promise.all([bitmap(`${base}district/concrete.webp`, false), bitmap(`${base}district/paint.webp`, false), document.fonts.ready]);
  concrete = st.tex(c, c.width, c.height, true, true, 8);
  paint = st.tex(p, p.width, p.height, true, false, 8);
  c.close(); p.close();
  let first = 0;
  for (let k = 1; k < N; k++) if (Math.abs(scrollY / unit - stopU(k)) < Math.abs(scrollY / unit - stopU(first))) first = k;
  await loadMan(first);
  ready = true;
  body.classList.remove('loading');
  if (lk !== null) { openT = 0.999; open(+lk); }
  for (let k = 0; k < N; k++) if (k !== first) await loadMan(k);
}
start();
