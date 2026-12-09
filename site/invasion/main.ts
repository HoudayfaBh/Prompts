import Lenis from 'lenis';
import { Network, Surface, rng } from './roots';
import { Curtain } from './curtain';
import { Stage, type Rect } from './stage';

// INVASION: a natural-history atlas that is slowly overrun. Only the invaders carry colour.
// 01 knotweed through the wordmark, a pinned lanternfly that is still alive, a rhizome front eats the page;
// 02 a drawer of five arrivals; kudzu vines cover the screen and drop their leaves on
// 03 a native forest that kudzu smothers; the flood lifts its ink as spores into
// 04 a stippled world of routes, which closes into
// 05 one seed: a loosestrife grows and its seeds become the last wordmark.

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}invasion/`;
const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lin = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
const sm = (a: number, b: number, x: number) => { const k = lin(a, b, x); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const eo = (k: number, p = 3) => 1 - Math.pow(1 - k, p);
const eio = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const PAL = { paper: '#ECE7DC', ink: '#16130F', mag: '#E2177D' };

if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]invasion|public[\\/]invasion)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/invasion/');
  if (!mine) { console.info('[invasion] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = no; i.src = base + src; });
for (const img of $$<HTMLImageElement>('img[data-src]')) img.src = base + img.dataset.src;

let W = innerWidth, H = innerHeight;
const now = () => performance.now() / 1000;
/** a rect relative to the sticky pin that holds it, so measuring works at any scroll position */
const rel = (el: Element, pin: Element) => { const a = el.getBoundingClientRect(), b = pin.getBoundingClientRect(); return { left: a.left - b.left, top: a.top - b.top, width: a.width, height: a.height, right: a.right - b.left, bottom: a.bottom - b.top }; };
const T0 = now();

// ===================================================================================
// layout
// ===================================================================================
const heroPin = $('.hero .pin'), arrPin = $('.arrivals .pin');
const arr = $('.arrivals'), world = $('.world'), worldPin = $('.world .pin');
let arrTop = 0, arrSpan = 1, worldTop = 0, worldSpan = 1;
// resting places: stretches of scroll where the story barely moves, so a picture or a note can be read.
// [from, to, screens of scroll]
function holds(): [number, number, number][] {
  const r0 = M.routes[0], per = (M.routes[1] - M.routes[0]) / 5;
  return [
    [0.055, 0.062, 1.1],                                                   // the woodland, untouched
    [0.19, 0.196, 0.85],                                                   // covered, all three captions in
    ...[0, 1, 2, 3, 4].map((i) => [r0 + (i + 0.64) * per, r0 + (i + 0.74) * per, 0.6] as [number, number, number]), // each route's tag
    [0.835, 0.84, 0.7],                                                    // the grown plant
    [0.988, 1, 0.9],                                                       // the last frame
  ];
}
let knots: [number, number][] = [[0, 0], [1, 1]];   // [scroll px, progress]
function buildKnots() {
  const hs = holds();
  const holdPx = hs.reduce((s, h) => s + h[2] * H, 0), moving = 1 - hs.reduce((s, h) => s + h[1] - h[0], 0);
  const rate = Math.max(1, worldSpan - holdPx) / moving;
  knots = [[0, 0]]; let raw = 0, p = 0;
  for (const [a, b, n] of hs) { raw += (a - p) * rate; knots.push([raw, a]); raw += n * H; knots.push([raw, b]); p = b; }
  if (p < 1) knots.push([raw + (1 - p) * rate, 1]);
}
function along(v: number, from: 0 | 1) {
  const to = from ? 0 : 1;
  for (let i = 1; i < knots.length; i++) {
    const A = knots[i - 1], B = knots[i];
    if (v <= B[from] || i === knots.length - 1) return A[to] + (B[to] - A[to]) * clamp((v - A[from]) / ((B[from] - A[from]) || 1));
  }
  return v;
}
const worldP = (raw: number) => along(raw, 0);     // scroll px into the world -> story progress
const worldRaw = (p: number) => along(p, 1);       // and back, for the nav anchors
function measure() {
  W = innerWidth; H = heroPin.getBoundingClientRect().height || innerHeight;
  arrTop = arr.offsetTop; arrSpan = arr.offsetHeight - H;
  worldTop = world.offsetTop; worldSpan = world.offsetHeight - H;
  buildKnots();
  // anchors for the nav, at moments where each plate is readable
  const set = (id: string, y: number) => { const a = document.getElementById(id); if (a) a.style.top = `${y}px`; };
  set('takeover', worldRaw(0.058)); set('spread', worldRaw(0.4)); set('seed', worldRaw(0.84));
}

// ===================================================================================
// 01 hero
// ===================================================================================
const letters = $$('.mark span');
letters.forEach((s, i) => { s.style.setProperty('--d', `${0.05 + Math.abs(i - 3.5) * 0.07}s`); s.style.setProperty('--r', `${(i % 2 ? 1 : -1) * (4 + i * 1.3)}deg`); });
const knot = $('.knot'), fly = $('.fly');
const fw = $$<HTMLImageElement>('.fly .fw'), hw = $$<HTMLImageElement>('.fly .hw');
const back = new Surface($<HTMLCanvasElement>('.hero .roots.back'), phone ? 1.5 : 2);
const front = new Surface($<HTMLCanvasElement>('.hero .roots.front'), phone ? 1.5 : 2);
const runners = new Network(7), climbers = new Network(8);
let lastHeroT = -1;

function fitMark(el: HTMLElement, spans: HTMLElement[]) {
  el.style.fontSize = '100px';
  const sum = spans.reduce((a, s) => a + s.offsetWidth, 0);
  el.style.fontSize = `${(100 * el.clientWidth / (sum * 1.045)).toFixed(2)}px`;
}
function buildHero() {
  fitMark($('.mark'), letters);
  back.fit(); front.fit();
  runners.clear(); climbers.clear();
  const k = rel(knot, heroPin);
  const m = rel($('.mark'), heroPin);
  const bx = k.left + k.width * 0.5, by = Math.min(H - 10, k.top + k.height * 0.86);
  const sc = W / 1440;
  // runners along the bottom, from the knotweed's rhizome both ways
  for (const dir of [-1, 1]) for (let i = 0; i < 3; i++) {
    runners.grow({ x: bx + dir * 20, y: by - i * 22, ang: dir < 0 ? Math.PI + 0.12 * i : -0.12 * i, aim: dir < 0 ? Math.PI - 0.08 : 0.08, pull: 0.03, len: Math.round((dir < 0 ? bx : W - bx) / 4.2 * (0.8 + i * 0.12)), step: 4.2, width: (2.6 - i * 0.6) * sc + 0.6, wander: 0.14, branch: 0.06, spread: 0.9, maxDepth: 3, speed: 900 * sc, ink: 0, t0: i * 0.15 });
  }
  // magenta climbers going up into the letters
  const r = rng(31);
  const n = phone ? 5 : 9;
  for (let i = 0; i < n; i++) {
    const x = m.left + (i + 0.3 + r() * 0.4) / n * m.width;
    if (!phone && x < W * 0.29 && i % 2) continue;   // keep the text column under the wordmark readable
    climbers.grow({ x, y: H + 4, ang: -Math.PI / 2 + (r() - 0.5) * 0.3, aim: -Math.PI / 2, pull: 0.05, len: Math.round((H - (m.bottom - m.height * (0.25 + r() * 0.35))) / 4), step: 4, width: 1.5 * sc + 0.5, wander: 0.2, branch: 0.05, spread: 0.7, maxDepth: 2, speed: 700 * sc, ink: 1, t0: 0.4 + r() * 0.6, curl: r() < 0.6 ? 1.2 : 0 });
  }
  lastHeroT = -1;
}

// cursor hyphae: you carry it
type Sprout = { net: Network; born: number };
const sprouts: Sprout[] = [];
let travel = 0, lastPX = -1, lastPY = -1, sproutSeed = 100;
const pointer = { x: 0.5, y: 0.5, sx: 0.5, sy: 0.5 };
addEventListener('pointermove', (e) => {
  pointer.x = e.clientX / W; pointer.y = e.clientY / H;
  if (phone || e.pointerType !== 'mouse' || scrollY > H * 0.9) return;
  if (lastPX >= 0) travel += Math.hypot(e.clientX - lastPX, e.clientY - lastPY);
  lastPX = e.clientX; lastPY = e.clientY;
  if (travel > 38) {
    travel = 0;
    const net = new Network(sproutSeed++), r = rng(sproutSeed * 7);
    const arms = 2 + Math.floor(r() * 2);
    for (let a = 0; a < arms; a++) net.grow({ x: e.clientX, y: e.clientY, ang: r() * 6.28, len: 7 + Math.floor(r() * 12), step: 3.2, width: 1.25, wander: 0.5, branch: 0.16, spread: 1.0, maxDepth: 2, speed: 55, ink: r() < 0.4 ? 1 : 0 });
    sprouts.push({ net, born: now() });
    if (sprouts.length > 90) sprouts.shift();
  }
});

// lanternfly: pinned, but not quite dead
let startle = 0, startleTo = 0, nextFlick = T0 + 3.2, flickAt = -9;
fly.addEventListener('pointerenter', () => { startleTo = 1; });
fly.addEventListener('pointerleave', () => { startleTo = 0; });
function wings(t: number, dt: number) {
  startle += (startleTo - startle) * (1 - Math.exp(-dt * (startleTo > startle ? 9 : 3)));
  if (!still && t > nextFlick) { flickAt = t; nextFlick = t + 3.5 + Math.random() * 4.5; }
  const k = clamp((t - flickAt) / 0.62);
  const flick = k > 0 && k < 1 ? Math.sin(k * Math.PI) * (1 - k * 0.3) : 0;
  const breath = still ? 0 : Math.sin(t * 1.4) * 1.1 + Math.sin(t * 3.1) * 0.35;
  const shiver = startle * Math.sin(t * 42) * 1.4;
  const f = breath - flick * 24 + startle * 17 + shiver, h = breath * 0.6 - flick * 11 + startle * 6;
  for (const e of fw) e.style.transform = `rotate(${f.toFixed(2)}deg)`;
  for (const e of hw) e.style.transform = `rotate(${h.toFixed(2)}deg)`;
}

function heroFrame(t: number, dt: number, hp: number) {
  // the roots: they grow in at the start, keep creeping, and the scroll feeds them
  const intro = eo(clamp((t - T0 - 0.3) / 2.8), 3);
  const creep = clamp((t - T0 - 3) / 70) * 0.22;
  const T = clamp(intro * 0.5 + creep + hp * 0.5, 0, 1.2);
  if (Math.abs(T - lastHeroT) > 0.0005) {
    lastHeroT = T;
    back.clear(); runners.draw(back.c, T * runners.tMax, [PAL.ink]);
  }
  // front canvas: climbers + hyphae, redrawn while anything is alive
  front.clear();
  climbers.draw(front.c, clamp(T * 1.15) * climbers.tMax, [PAL.ink, PAL.mag]);
  for (let i = sprouts.length - 1; i >= 0; i--) {
    const s = sprouts[i], age = t - s.born;
    const a = 1 - clamp((age - 3.4) / 2.6);
    if (a <= 0) { sprouts.splice(i, 1); continue; }
    s.net.draw(front.c, age, [PAL.ink, PAL.mag], 1, a);
  }
  wings(t, dt);
  if (!still && !phone && introDone) {
    pointer.sx += (pointer.x - pointer.sx) * 0.05; pointer.sy += (pointer.y - pointer.sy) * 0.05;
    const px = pointer.sx - 0.5, py = pointer.sy - 0.5;
    knot.style.transform = `translate(${(px * -10).toFixed(1)}px, ${(hp * -6 * H / 100).toFixed(1)}px) rotate(${(Math.sin(t * 0.55) * 0.5 + px * 1.2).toFixed(2)}deg)`;
    letters.forEach((s, i) => { s.style.transform = `translate(${(px * (i - 3.5) * 2.2).toFixed(1)}px, ${(py * 5 - hp * H * 0.03 * (1 + (i % 3) * 0.4)).toFixed(1)}px)`; });
    fly.style.transform = `translate(${(px * 14).toFixed(1)}px, ${(py * 10).toFixed(1)}px) rotate(-11deg)`;
  }
}

// ===================================================================================
// 02 arrivals
// ===================================================================================
const board = $('.board');
const specs = $$('.spec');
const PINS: Record<string, [number, number]> = { knotweed: [0.5, 0.4], lanternfly: [0.5, 0.31], hornet: [0.5, 0.3], hyacinth: [0.52, 0.46], kudzu: [0.27, 0.06] };
const WIN: Record<string, [number, number]> = { knotweed: [0.03, 0.15], lanternfly: [0.1, 0.25], hornet: [0.2, 0.34], hyacinth: [0.3, 0.44], kudzu: [0.4, 0.54] };
for (const s of specs) {
  const img = $<HTMLImageElement>('img', s), tag = $('.tag', s);
  img.classList.add('art');
  const lift = document.createElement('div'); lift.className = 'lift';
  const shade = img.cloneNode() as HTMLImageElement; shade.className = 'shade'; shade.alt = '';
  const pin = document.createElement('i'); pin.className = 'pinhead';
  const [px, py] = PINS[s.dataset.k!]; pin.style.left = `${px * 100}%`; pin.style.top = `${py * 100}%`;
  lift.append(shade, img, pin, tag); s.prepend(lift);
  s.addEventListener('pointerenter', () => board.classList.add('hovering'));
  s.addEventListener('pointerleave', () => board.classList.remove('hovering'));
  if (phone) s.addEventListener('click', () => { const was = s.classList.contains('lit'); specs.forEach((o) => o.classList.remove('lit')); if (!was) s.classList.add('lit'); });
}
const drawer = new Surface($<HTMLCanvasElement>('.arrivals .roots'), phone ? 1.5 : 2);
const spreadNet = new Network(77);
let lastDrawer = -1;
function buildDrawer() {
  drawer.fit(); spreadNet.clear(); lastDrawer = -1;
  const r = rng(5), sc = W / 1440;
  for (const s of specs) {
    const b = rel(s, arrPin);   // measured at rest (no transform yet: see resize)
    const ox = b.left + b.width * 0.5, oy = b.top + b.height * (s.dataset.k === 'kudzu' ? 0.7 : 0.8);
    for (let i = 0; i < 2; i++) {
      const side = i ? Math.PI : 0;   // one runner each way, hugging the ground
      spreadNet.grow({ x: ox, y: oy, ang: side + (r() - 0.5) * 0.7, aim: side + (i ? -0.25 : 0.25), pull: 0.05, len: Math.round((45 + r() * 60) * sc + 12), step: 4, width: 1.1 * sc + 0.3, wander: 0.16, branch: 0.035, spread: 0.7, maxDepth: 2, speed: 500, ink: 1, t0: r() * 0.15, curl: r() < 0.5 ? 1.2 : 0 });
    }
  }
}
function arrivalPose(k: string, l: number, t: number) {
  const e = eo(l, 3), q = 1 - e;
  let x = 0, y = 0, r = 0;
  switch (k) {
    case 'knotweed': x = -6 * q; y = 78 * q; r = 14 * q; break;
    case 'lanternfly': { // flies in on a curve and banks
      const a = 1 - e; x = -78 * a * a + -20 * 2 * a * e * 0.5; y = -34 * a * a + 28 * 2 * a * e * 0.5; r = -38 * q + Math.sin(l * 16) * 7 * q; break; }
    case 'hornet': x = 46 * q + Math.sin(l * 13) * 7 * q; y = -52 * q + Math.cos(l * 10) * 5 * q; r = 34 * q + Math.sin(l * 21) * 10 * q; break;
    case 'hyacinth': x = 24 * q; y = 70 * q + Math.sin(l * 9 + t) * 2 * q; r = -22 * q; break;
    case 'kudzu': x = 0; y = -96 * q; r = Math.sin(l * 11) * 16 * q; break;
  }
  return `translate(${x.toFixed(2)}vw, ${y.toFixed(2)}vh) rotate(${r.toFixed(2)}deg)`;
}
let arrIn = false;
function arrivalsFrame(t: number, ap: number) {
  for (const s of specs) {
    const [a0, a1] = WIN[s.dataset.k!];
    const l = lin(a0, a1, ap);
    s.style.opacity = l > 0 ? '' : '0';
    s.style.transformOrigin = s.dataset.k === 'kudzu' ? '30% 0%' : '50% 50%';
    s.style.transform = l >= 1 ? 'none' : arrivalPose(s.dataset.k!, l, t);
    s.classList.toggle('pinned', l >= 1);
  }
  const T = sm(0.5, 0.68, ap);
  if (Math.abs(T - lastDrawer) > 0.0005) { lastDrawer = T; drawer.clear(); spreadNet.draw(drawer.c, T * spreadNet.tMax, [PAL.paper, PAL.mag], 1, 0.5); }
  const want = ap > -0.02;
  if (want !== arrIn) { arrIn = want; arr.classList.toggle('in', want); }
}

// ===================================================================================
// 03–05 world
// ===================================================================================
const take = $('.chap.take'), spread = $('.chap.spread'), seedC = $('.chap.seed');
const worldRoots = new Surface($<HTMLCanvasElement>('.world .roots'), phone ? 1.5 : 2);
const tendrils = new Network(91), seedRoots = new Network(92);
const grain = document.createElement('i'); grain.className = 'grain'; worldPin.append(grain);
const loose = $('.seed .loose');

// plate cover rect (with a slow push), in css px
const PLATE_A = 2688 / 1520;
function plateRect(zoom: number, panX: number): Rect {
  const s = Math.max(W / PLATE_A, H) * zoom;
  const w = s * PLATE_A, h = s;
  const fx = phone ? 0.5 : 0.5;
  return [(W - w) * fx + panX * W, (H - h) * 0.62, w, h];
}
// tree crowns on the smothered plate (uv), where the tendrils go up into the sky
const CROWNS: [number, number][] = [[0.15, 0.3], [0.31, 0.14], [0.47, 0.4], [0.6, 0.07], [0.84, 0.07]];

// map: Natural Earth projection, same window as art/invasion/world.py
const X0 = -2.75, X1 = 2.75, Y0 = -1.02, Y1 = 1.36;
function proj(lon: number, lat: number): [number, number] {
  const l = lon * Math.PI / 180, p = lat * Math.PI / 180, p2 = p * p, p4 = p2 * p2;
  const x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * p2 * (0.003971 - 0.001529 * p2)));
  const y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  return [(x - X0) / (X1 - X0), (Y1 - y) / (Y1 - Y0)];
}
type Cam = { u: number; v: number; z: number };

function mapRect(c: Cam): Rect {
  const w = (phone ? W * 2.3 : Math.max(W, H * 2 * 0.9)) * c.z, h = w / 2;
  return [W * (phone ? 0.5 : 0.56) - c.u * w, H * 0.54 - c.v * h, w, h];
}
const routesSvg = $<SVGSVGElement & HTMLElement>('.routes');
const trips = $$('.trips li');
type Trip = { a: [number, number]; b: [number, number]; wrap: number; el: HTMLElement; paths: SVGPathElement[]; dot: SVGCircleElement; at: SVGCircleElement; cam: Cam };
const NS = 'http://www.w3.org/2000/svg';
const mk = <K extends keyof SVGElementTagNameMap>(n: K, cls: string) => { const e = document.createElementNS(NS, n); e.setAttribute('class', cls); routesSvg.append(e); return e; };
const lonlat = (s: string) => s.split(',').map(Number) as [number, number];
const PORTS: Record<string, [number, number]> = { rot: [4.5, 51.9], ny: [-74, 40.7], sha: [121.5, 31.2], sin: [103.8, 1.3], san: [-46.3, -23.9], cpt: [18.4, -33.9], mum: [72.8, 19], syd: [151.2, -33.9], la: [-118.2, 33.7], pan: [-79.5, 9], lag: [3.4, 6.4], dxb: [55.3, 25.3], yok: [139.6, 35.4], val: [-71.6, -33], lis: [-9.1, 38.7], hou: [-95, 29.7] };
const WEB = [['rot', 'ny'], ['rot', 'sin'], ['sha', 'la'], ['sin', 'dxb'], ['dxb', 'rot'], ['ny', 'san'], ['lag', 'lis'], ['cpt', 'sin'], ['mum', 'cpt'], ['syd', 'sin'], ['yok', 'la'], ['val', 'pan'], ['sha', 'syd'], ['lis', 'ny'], ['pan', 'sha'], ['hou', 'rot'], ['san', 'cpt'], ['mum', 'sha']];
type Web = { a: [number, number]; b: [number, number]; wrap: number; paths: SVGPathElement[] };
const webs: Web[] = WEB.filter(([p, q]) => Math.abs(PORTS[p][0] - PORTS[q][0]) <= 180).map(([p, q]) => { const a = proj(...PORTS[p]), b = proj(...PORTS[q]); const wrap = Math.abs(PORTS[p][0] - PORTS[q][0]) > 180 ? 1 : 0; return { a, b, wrap, paths: [mk('path', 'web'), ...(wrap ? [mk('path', 'web')] : [])] }; });
trips.forEach((el, i) => {
  const card = document.createElement('div'); card.className = 'card';
  const no = document.createElement('b'); no.className = 'no'; no.textContent = `Carried · ${String(i + 1).padStart(2, '0')}`;
  card.append(no, ...Array.from(el.childNodes)); el.append(card);
});
const tripsData: Trip[] = trips.map((el) => {
  const A = lonlat(el.dataset.from!), B = lonlat(el.dataset.to!);
  const a = proj(...A), b = proj(...B), wrap = Math.abs(A[0] - B[0]) > 180 ? 1 : 0;
  const paths = [mk('path', 'trip'), ...(wrap ? [mk('path', 'trip')] : [])];
  const cam: Cam = wrap ? { u: 0.5, v: (a[1] + b[1]) / 2, z: 1.08 } : (() => {
    const bw = Math.abs(a[0] - b[0]) + 0.04, bh = Math.abs(a[1] - b[1]) + 0.04;
    return { u: (a[0] + b[0]) / 2, v: (a[1] + b[1]) / 2 - 0.02, z: clamp(Math.min(0.55 / bw, 0.62 / bh), 1.0, 1.85) };
  })();
  return { a, b, wrap, el, paths, dot: mk('circle', 'go'), at: mk('circle', 'at'), cam };
});
const OVERVIEW: Cam = { u: 0.5, v: 0.5, z: phone ? 1.05 : 1.0 };

function arcD(ax: number, ay: number, bx: number, by: number) {
  const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
  const lift = len * 0.22, nx = dy / len, ny = -dx / len;
  const s = ny < 0 ? 1 : -1;   // always bow upward
  return `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${(mx + nx * lift * s).toFixed(1)} ${(my + ny * lift * s).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
}
function setArc(paths: SVGPathElement[], a: [number, number], b: [number, number], wrap: number, R: Rect) {
  const P = (u: number, v: number): [number, number] => [R[0] + u * R[2], R[1] + v * R[3]];
  const [ax, ay] = P(...a), [bx, by] = P(...b);
  if (!wrap) { paths[0].setAttribute('d', arcD(ax, ay, bx, by)); return; }
  const sh = (bx > ax ? -1 : 1) * R[2] * (proj(180, 0)[0] - proj(-180, 0)[0]);
  paths[0].setAttribute('d', arcD(ax, ay, bx + sh, by));
  paths[1].setAttribute('d', arcD(ax - sh, ay, bx, by));
}
function lerpCam(a: Cam, b: Cam, k: number): Cam { return { u: mix(a.u, b.u, k), v: mix(a.v, b.v, k), z: Math.exp(mix(Math.log(a.z), Math.log(b.z), k)) }; }

function buildWorld() {
  worldRoots.fit(); tendrils.clear(); seedRoots.clear();
  const R = plateRect(1, 0), r = rng(12), sc = W / 1440;
  for (const [u, v] of CROWNS) {
    const x = R[0] + u * R[2], y = R[1] + v * R[3];
    for (let i = 0; i < 2; i++) tendrils.grow({ x: x + (r() - 0.5) * 40 * sc, y: y + 10, ang: -Math.PI / 2 + (r() - 0.5) * 0.9, aim: -Math.PI / 2, pull: 0.02, len: Math.round((40 + r() * 50) * sc + 10), step: 4, width: 2 * sc + 0.4, wander: 0.2, branch: 0.05, spread: 0.7, maxDepth: 2, speed: 300, ink: r() < 0.5 ? 1 : 0, t0: r() * 0.3, curl: 1.3 + r() });
  }
  const [cx, cy] = crown();
  for (let i = 0; i < 9; i++) seedRoots.grow({ x: cx, y: cy, ang: Math.PI / 2 + (i - 4) * 0.28 + (r() - 0.5) * 0.2, aim: Math.PI / 2, pull: 0.015, len: Math.round((70 + r() * 110) * Math.max(0.7, H / 900)), step: 3.5, width: 2.1 * sc + 0.5, wander: 0.22, branch: 0.07, spread: 0.8, maxDepth: 3, speed: 400, ink: i % 3 === 0 ? 0 : 1, t0: r() * 0.2 });
}
// where the loosestrife's root crown sits on screen
function looseRect(): Rect { const h = H * (phone ? 0.64 : 0.94), w = h * 570 / 1536, cx = W * (phone ? 0.64 : 0.74); return [cx - w / 2, H * 1.02 - h, w, h]; }
function crown(): [number, number] { const L = looseRect(); return [L[0] + L[2] * 0.5, L[1] + L[3] * 0.835]; }

// chapter lines arrive with travel and leave the same way
function lines(els: HTMLElement[], wp: number, a: number, b: number, stagger = 0.006, dist = 70) {
  els.forEach((el, i) => {
    const k = sm(a + i * stagger, a + i * stagger + 0.03, wp), o = sm(b + i * stagger * 0.5, b + i * stagger * 0.5 + 0.022, wp);
    el.style.opacity = (k * (1 - o)).toFixed(3);
    el.style.transform = `translateY(${((1 - k) * dist - o * dist * 0.6).toFixed(1)}px)`;
  });
}
const takeLines = [$('.take .kick'), ...$$('.take h2 span'), $('.take .lead')];
const spreadLines = [$('.spread .kick'), ...$$('.spread h2 span'), $('.spread .lead')];
const seedLines = [$('.seed .one .kick'), ...$$('.seed .one h2 span'), $('.seed .one .lead')];
const caps = $$('.cap'), fig = $('.fig');
caps.forEach((c) => { const w = document.createElement('span'); w.className = 'w'; w.append(...Array.from(c.childNodes)); c.append(w); });
const lastSpans = $$('.last span'), coda = $('.coda');

// the moments of the world, as fractions of its scroll
const M = {
  grow: [0.062, 0.2], tendril: [0.1, 0.22], flood: [0.205, 0.255], lift: [0.25, 0.345],
  mapIn: [0.3, 0.35], routes: [0.36, 0.635], collapse: [0.64, 0.7], iris: [0.655, 0.712],
  drop: [0.712, 0.735], roots: [0.728, 0.8], plant: [0.74, 0.835], release: [0.842, 0.95], last: [0.935, 0.962], coda: [0.958, 0.985],
};

let ground: 'paper' | 'ink' | 'mag' = 'paper';
function worldFrame(t: number, wp: number) {
  const g = stage;
  // 03 takeover
  const grow = sm(M.grow[0], M.grow[1], wp);
  const zoom = mix(1.1, 1.0, eio(lin(0, M.flood[1], wp)));
  g.plate = plateRect(zoom, mix(0.025, -0.02, lin(0, M.flood[1], wp)));
  g.frame = (phone ? [W * 0.054, H * 0.43, W * 0.892, H * 0.41] : [W * 0.37, H * 0.135, W * 0.6, H * 0.765]) as Rect;
  g.grow = grow;
  g.flood = sm(M.flood[0], M.flood[1], wp) * 1.02;
  g.lines = 1 - sm(M.lift[0], M.lift[0] + 0.035, wp);
  g.mapA = sm(M.mapIn[0], M.mapIn[1], wp);
  // 04 the map camera follows the routes
  const rk = lin(M.routes[0], M.routes[1], wp) * tripsData.length;
  let cam = OVERVIEW;
  tripsData.forEach((tr, i) => { cam = lerpCam(cam, tr.cam, sm(i, i + 0.4, rk)); });
  cam = lerpCam(cam, { u: 0.5, v: 0.5, z: 0.92 }, sm(M.routes[1] - 0.02, M.collapse[0] + 0.02, wp));

  g.map = mapRect(cam);
  // spores
  const ph = wp < M.collapse[0] ? lin(M.lift[0], M.lift[1], wp) : wp < M.drop[0] ? 1 + lin(M.collapse[0], M.collapse[1], wp) : wp < M.release[0] ? 2.5 : 3 + lin(M.release[0], M.release[1], wp);
  g.phase = ph;
  g.time = t;
  // 05 the iris closes into the seed
  const diag = Math.hypot(W, H);
  const ik = sm(M.iris[0], M.iris[1], wp);
  g.irisR = ik <= 0 ? 1e5 : mix(diag * 0.75, 0, eio(ik));
  g.seed = [W / 2, H * 0.5];
  g.flower = looseRect();

  // words
  take.classList.toggle('on', wp < M.lift[1]);
  lines(takeLines, wp, 0.006, 0.105);
  fig.style.opacity = (sm(0.0, 0.02, wp) * (1 - sm(0.05, 0.08, wp))).toFixed(3);
  const capAt = [0.11, 0.134, 0.158];
  caps.forEach((c, i) => {
    const k = sm(capAt[i], capAt[i] + 0.025, wp), o = sm(M.flood[0] - 0.003, M.flood[0] + 0.014, wp);
    c.style.opacity = (k * (1 - o)).toFixed(3);
    c.style.transform = `translateY(${((1 - k) * 30).toFixed(1)}px) rotate(${i === 1 ? 3 : -2}deg)`;
    c.style.setProperty('--u', eo(sm(capAt[i], capAt[i] + 0.022, wp), 3).toFixed(3));
    c.style.setProperty('--w', sm(capAt[i] + 0.01, capAt[i] + 0.03, wp).toFixed(3));
  });
  spread.classList.toggle('on', wp > M.mapIn[0] - 0.02 && wp < M.iris[1]);
  lines(spreadLines, wp, M.mapIn[0], M.routes[0] + (phone ? 0 : 0.04));
  routesSvg.style.opacity = (sm(M.mapIn[0] + 0.02, M.mapIn[1] + 0.02, wp) * (1 - sm(M.collapse[0], M.collapse[0] + 0.025, wp))).toFixed(3);
  if (spread.classList.contains('on')) {
    for (const w of webs) setArc(w.paths, w.a, w.b, w.wrap, g.map);
    tripsData.forEach((tr, i) => {
      setArc(tr.paths, tr.a, tr.b, tr.wrap, g.map);
      const k = eio(sm(i + 0.12, i + 0.55, rk));
      let pt: DOMPoint | null = null;
      tr.paths.forEach((p, j) => {
        const L = p.getTotalLength();
        p.style.strokeDasharray = `${L} ${L}`;
        p.style.strokeDashoffset = `${(L * (1 - k)).toFixed(1)}`;
        if (j === (tr.wrap && k > 0.5 ? 1 : 0)) pt = p.getPointAtLength(L * (tr.wrap ? clamp(k * 2 - (k > 0.5 ? 1 : 0)) : k));
      });
      const P = pt as DOMPoint | null;
      if (P && k > 0 && k < 1) { tr.dot.setAttribute('cx', P.x.toFixed(1)); tr.dot.setAttribute('cy', P.y.toFixed(1)); tr.dot.setAttribute('r', '4.5'); } else tr.dot.setAttribute('r', '0');
      const bx = g.map[0] + tr.b[0] * g.map[2], by = g.map[1] + tr.b[1] * g.map[3];
      const land = sm(i + 0.5, i + 0.62, rk);
      tr.at.setAttribute('cx', bx.toFixed(1)); tr.at.setAttribute('cy', by.toFixed(1));
      tr.at.setAttribute('r', (land * (6 + 3 * Math.sin(t * 3 + i))).toFixed(2));
      // the note: arrives with its route, leaves when the next one starts
      const n = sm(i + 0.42, i + 0.6, rk) * (1 - sm(i + 0.96, i + 1.1, rk) * (i < tripsData.length - 1 ? 1 : 0)) * (1 - sm(M.collapse[0] - 0.01, M.collapse[0] + 0.01, wp));
      // a cargo tag, tied to where it landed: the string runs from the punched hole to the dot
      const nw = tr.el.offsetWidth || 240, gap = phone ? 34 : 64;
      const flip = bx + gap + nw > W - 16;
      const left = flip ? bx - gap - nw : bx + gap;
      const top = clamp(by - 30, 84, H - tr.el.offsetHeight - 24);
      const sway = Math.sin(t * 1.3 + i * 2) * 1.6 * n + (1 - n) * (flip ? -9 : 9);
      tr.el.classList.toggle('flip', flip);
      const hx = flip ? nw - 15 : 15, hy = 27, dx = bx - left - hx, dy = by - top - hy;
      tr.el.style.setProperty('--hx', `${hx}px`);
      tr.el.style.setProperty('--len', `${Math.hypot(dx, dy).toFixed(1)}px`);
      tr.el.style.setProperty('--ang', `${Math.atan2(dy, dx).toFixed(4)}rad`);
      tr.el.style.opacity = n.toFixed(3);
      tr.el.style.transform = `translate(${left.toFixed(1)}px, ${(top + (1 - n) * 24).toFixed(1)}px) rotate(${sway.toFixed(2)}deg)`;
    });
  }
  // 05 one seed
  seedC.classList.toggle('on', wp > M.iris[0]);
  const drop = eio(sm(M.drop[0], M.drop[1], wp));
  const [cx, cy] = crown();
  const gv = sm(M.collapse[1] - 0.012, M.iris[1], wp) * (1 - sm(M.plant[0] + 0.03, M.plant[0] + 0.06, wp));
  grain.style.opacity = gv.toFixed(3);
  grain.style.transform = `translate(${mix(W / 2, cx, drop).toFixed(1)}px, ${mix(H * 0.5, cy, drop).toFixed(1)}px) rotate(${(drop * 70 - 20).toFixed(1)}deg) scale(${(1 + Math.sin(t * 2.4) * 0.08 * (1 - drop)).toFixed(3)})`;
  const plant = sm(M.plant[0], M.plant[1], wp);
  loose.style.clipPath = `inset(${((1 - eo(plant, 2)) * 100).toFixed(2)}% -10% 0 -10%)`;
  // the plant gives everything away: it fades while its seeds write the name
  const gone = sm(M.release[0] + 0.01, M.release[0] + 0.065, wp);
  loose.style.opacity = (1 - gone).toFixed(3);
  loose.style.transform = `translateX(-50%) translateY(${(gone * 3).toFixed(2)}vh)`;
  lines(seedLines, wp, M.drop[1], M.release[0] + 0.012);
  lastSpans.forEach((s, i) => {
    const k = sm(M.last[0] + i * 0.007, M.last[0] + i * 0.007 + 0.02, wp);
    s.style.opacity = k.toFixed(3); s.style.transform = `translateY(${((1 - eo(k, 3)) * 18).toFixed(1)}px)`;
    s.style.filter = k < 1 ? `blur(${((1 - k) * 6).toFixed(2)}px)` : '';
  });
  const ck = sm(M.coda[0], M.coda[1], wp);
  coda.style.setProperty('--k', ck.toFixed(3));
  coda.style.visibility = ck > 0 ? 'visible' : 'hidden';

  // roots on the world pin: kudzu tendrils into the sky, then the seed's roots
  worldRoots.clear();
  const tk = sm(M.tendril[0], M.tendril[1], wp) * (1 - sm(M.flood[0], M.flood[0] + 0.03, wp));
  if (tk > 0) {
    worldRoots.c.save();
    const R0 = plateRect(1, 0), R = g.plate, s = R[2] / R0[2];
    worldRoots.c.translate(R[0] - R0[0] * s, R[1] - R0[1] * s); worldRoots.c.scale(s, s);
    tendrils.draw(worldRoots.c, sm(M.tendril[0], M.tendril[1], wp) * tendrils.tMax, [PAL.ink, PAL.mag], 1, 1 - sm(M.flood[0], M.flood[0] + 0.03, wp));
    worldRoots.c.restore();
  }
  const rk2 = sm(M.roots[0], M.roots[1], wp);
  const rootA = 1 - sm(M.release[0], M.release[1] - 0.01, wp);
  if (rk2 > 0 && rootA > 0.001) seedRoots.draw(worldRoots.c, rk2 * seedRoots.tMax, [PAL.paper, PAL.mag], 1, rootA);

  ground = wp < M.flood[0] + 0.03 ? 'paper' : wp < M.iris[0] + 0.03 ? 'mag' : 'ink';
}

// ===================================================================================
// spores: where every particle lives in each chapter
// ===================================================================================
async function pixels(src: string, w: number, h: number) {
  const img = await load(src);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
}
function sampler(weights: Float32Array) {
  const cdf = new Float32Array(weights.length); let s = 0;
  for (let i = 0; i < weights.length; i++) { s += weights[i]; cdf[i] = s; }
  return (u: number) => { const t = u * s; let lo = 0, hi = cdf.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < t) lo = m + 1; else hi = m; } return lo; };
}
const N = phone ? 16000 : 52000;
async function spores() {
  const r = rng(2026);
  // plate: the smothered engraving's ink
  const pw = 672, phh = 380, pd = await pixels(phone ? 'plate_b_s.jpg' : 'plate_b_s.jpg', pw, phh);
  const pwgt = new Float32Array(pw * phh); for (let i = 0; i < pwgt.length; i++) { const v = pd[i * 4] / 255; pwgt[i] = v > 0.2 ? Math.pow(v, 1.4) : 0; }
  const pick = sampler(pwgt);
  const P = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const k = pick(r()); P[i * 2] = ((k % pw) + r()) / pw; P[i * 2 + 1] = (Math.floor(k / pw) + r()) / phh; }
  // map: land stipple, denser at the coast, plus engraved lines along the coasts at sea
  const mw = 1024, mh = 512, md = await pixels('land.png', mw, mh);
  const land = new Uint8Array(mw * mh); for (let i = 0; i < land.length; i++) land[i] = md[i * 4] > 127 ? 1 : 0;
  const dist = new Float32Array(mw * mh).fill(1e4);   // sea distance to land (chamfer)
  for (let i = 0; i < land.length; i++) if (land[i]) dist[i] = 0;
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const i = y * mw + x; if (x) dist[i] = Math.min(dist[i], dist[i - 1] + 1); if (y) dist[i] = Math.min(dist[i], dist[i - mw] + 1); if (x && y) dist[i] = Math.min(dist[i], dist[i - mw - 1] + 1.414); if (y && x < mw - 1) dist[i] = Math.min(dist[i], dist[i - mw + 1] + 1.414); }
  for (let y = mh - 1; y >= 0; y--) for (let x = mw - 1; x >= 0; x--) { const i = y * mw + x; if (x < mw - 1) dist[i] = Math.min(dist[i], dist[i + 1] + 1); if (y < mh - 1) dist[i] = Math.min(dist[i], dist[i + mw] + 1); if (x < mw - 1 && y < mh - 1) dist[i] = Math.min(dist[i], dist[i + mw + 1] + 1.414); if (y < mh - 1 && x) dist[i] = Math.min(dist[i], dist[i + mw - 1] + 1.414); }
  const lw = new Float32Array(mw * mh), sw = new Float32Array(mw * mh);
  for (let y = 1; y < mh - 1; y++) for (let x = 1; x < mw - 1; x++) {
    const i = y * mw + x;
    if (land[i]) { const coast = land[i - 1] & land[i + 1] & land[i - mw] & land[i + mw] ? 0 : 1; lw[i] = 1 + coast * 5; }
    else { const d = dist[i]; for (const b of [3, 6.5, 11]) if (Math.abs(d - b) < 0.55) sw[i] = 1; }
  }
  const pl = sampler(lw), ps = sampler(sw);
  const Mv = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const k = (r() < 0.8 ? pl : ps)(r()); Mv[i * 2] = ((k % mw) + r()) / mw; Mv[i * 2 + 1] = (Math.floor(k / mw) + r()) / mh; }
  // flowers: the magenta of the loosestrife spike
  const fw2 = 190, fh = 512, fd = await pixels('loosestrife_cut.webp', fw2, fh);
  const fwgt = new Float32Array(fw2 * fh); for (let i = 0; i < fwgt.length; i++) { const R = fd[i * 4], G = fd[i * 4 + 1], A = fd[i * 4 + 3]; fwgt[i] = A > 200 && R > 150 && G < 110 ? 1 : 0; }
  const pf = sampler(fwgt);
  const F = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const k = pf(r()); F[i * 2] = ((k % fw2) + r()) / fw2; F[i * 2 + 1] = (Math.floor(k / fw2) + r()) / fh; }
  const R4 = new Float32Array(N * 4); for (let i = 0; i < R4.length; i++) R4[i] = r();
  stage.particles(P, Mv, F, R4);
  wordTargets();
}
// the last wordmark, set in Kalnia and sampled into particle targets
function wordTargets() {
  if (!stageOk) return;
  const c = document.createElement('canvas'); c.width = Math.round(W); c.height = Math.round(H);
  const x = c.getContext('2d', { willReadFrequently: true })!;
  let size = 200; x.font = `700 ${size}px Kalnia`;
  const target = W * (phone ? 0.9 : 0.86);
  size = size * target / x.measureText('INVASION').width; x.font = `700 ${size}px Kalnia`;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000';
  x.fillText('INVASION', W / 2, H * (phone ? 0.44 : 0.43));
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const idx: number[] = [];
  for (let i = 0, n = c.width * c.height; i < n; i += 1) if (d[i * 4 + 3] > 140) idx.push(i);
  const r = rng(9), Wt = new Float32Array(stage.count * 2);
  for (let i = 0; i < stage.count; i++) { const k = idx[Math.floor(r() * idx.length)] ?? 0; Wt[i * 2] = (k % c.width) + r(); Wt[i * 2 + 1] = Math.floor(k / c.width) + r(); }
  stage.word(Wt);
}

// ===================================================================================
// stage, curtain, scroll
// ===================================================================================
const glEl = $<HTMLCanvasElement>('#gl');
let stage!: Stage, stageOk = false;
try { stage = new Stage(glEl, phone ? 1.5 : 1.75); stageOk = true; } catch { document.body.classList.add('nogl'); }
let curtain: Curtain | null = null;
const curtainEl = $<HTMLCanvasElement>('#curtain');

async function assets() {
  if (!stageOk) return;
  const s = phone ? '_s' : '';
  const [a, b, c, t, f, g] = await Promise.all([`plate_a${s}.jpg`, `plate_b${s}.jpg`, `plate_c${s}.jpg`, `plate_t${phone ? '_s' : ''}.jpg`, 'front_up.png', 'globe.png'].map(load));
  stage.texture('tA', a, true); stage.texture('tB', b, true); stage.texture('tC', c, true); stage.texture('tT', t, false);
  stage.texture('tF', f, false); stage.texture('tG', g, true);
  stage.ready = true;
  await spores();
}

const lenis = phone || still ? null : new Lenis({ lerp: 0.09, wheelMultiplier: 0.9 });
if (import.meta.env.DEV) (window as unknown as { __lenis: Lenis | null }).__lenis = lenis;
function go(id: string) {
  const y = id === 'top' ? 0 : id === 'arrivals' ? arrTop + arrSpan * 0.58 : worldTop + (document.getElementById(id)?.offsetTop ?? 0);
  if (lenis) lenis.scrollTo(y, { duration: 2.6, easing: eio }); else scrollTo({ top: y, behavior: 'smooth' });
}
for (const a of $$<HTMLAnchorElement>('[data-go]')) a.addEventListener('click', (e) => { e.preventDefault(); go(a.dataset.go!); });
const navLinks = $$<HTMLAnchorElement>('.nav a');

let introDone = false;
let glMode = -1;
function frame(t: number, dt: number) {
  const y = lenis ? lenis.animatedScroll : scrollY;
  const hp = clamp(y / H);
  // 01 + the rhizome front
  if (y < arrTop + 2) heroFrame(t, dt, hp);
  const frontP = lin(0.1, 0.94, hp) * 1.03;
  // 02
  const arrOn = y >= arrTop - 0.5 && y < worldTop - 0.5;
  arr.classList.toggle('on', arrOn);
  const ap = (y - arrTop) / arrSpan;
  if (arrOn) arrivalsFrame(t, ap);
  // the kudzu curtain
  const wp = worldP(y - worldTop);
  const cg = sm(0.64, 1, ap), cf = clamp((y - worldTop) / worldRaw(0.05));
  const showCurtain = curtain && cg > 0 && cf < 1;
  curtainEl.style.visibility = showCurtain ? 'visible' : 'hidden';
  if (showCurtain) curtain!.draw(cg, Math.max(0, cf));
  // 03–05
  const worldOn = y >= worldTop - 0.5;
  world.classList.toggle('on', worldOn);
  if (stageOk && stage.ready) {
    const mode = y < arrTop && frontP > 0 ? 0 : worldOn ? 1 : -1;
    if (mode !== glMode) { glMode = mode; glEl.style.zIndex = mode === 0 ? '40' : '1'; if (mode < 0) stage.clear(); }
    if (mode === 0) { stage.mode = 0; stage.frontP = frontP; stage.draw(PAL); }
    if (mode === 1) { stage.mode = 1; worldFrame(t, clamp(wp)); stage.draw(PAL); }
  } else if (worldOn) worldFrame(t, clamp(wp));
  // the header follows the ground under it
  glEl.style.transform = y > worldTop + worldSpan ? `translateY(${(worldTop + worldSpan - y).toFixed(1)}px)` : '';
  const gr = y < arrTop ? (frontP > 0.62 ? 'ink' : 'paper') : !worldOn ? 'ink' : y > worldTop + worldSpan ? 'ink' : ground;
  if (document.body.dataset.ground !== gr) document.body.dataset.ground = gr;
  const active = !worldOn ? (arrOn ? 0 : -1) : wp < M.lift[0] ? 1 : wp < M.iris[0] ? 2 : 3;
  navLinks.forEach((a, i) => a.classList.toggle('on', i === active));
}

function resize() {
  measure();
  buildHero();
  // measure specimens at rest
  for (const s of specs) s.style.transform = 'none';
  buildDrawer();
  if (curtain) { curtain.fit(); const k = rel($('.spec[data-k="kudzu"]'), arrPin); curtain.build(k.left + k.width * 0.35, k.top + k.height * 0.55); }
  buildWorld();
  if (stageOk) { stage.fit(); if (stage.count) wordTargets(); }
}
let rt = 0;
addEventListener('resize', () => { clearTimeout(rt); rt = window.setTimeout(resize, 120); });

let prev = now();
function loop(ms: number) {
  const t = ms / 1000, dt = Math.min(0.05, t - prev); prev = t;
  lenis?.raf(ms);
  frame(t, dt);
  requestAnimationFrame(loop);
}

(async () => {
  await Promise.race([document.fonts.load('700 100px Kalnia'), new Promise((r) => setTimeout(r, 2500))]);
  await document.fonts.ready;
  const leaves = load('leaves.png').then((img) => { curtain = new Curtain(curtainEl, img, phone); });
  resize();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.body.classList.remove('boot');
    setTimeout(() => { introDone = true; letters.forEach((s) => (s.style.transition = 'transform .9s cubic-bezier(.16,1,.3,1)')); knot.style.transition = 'transform .9s cubic-bezier(.16,1,.3,1)'; fly.style.transition = 'transform .9s cubic-bezier(.16,1,.3,1)'; }, 2100);
  }));
  requestAnimationFrame(loop);
  await leaves; resize();
  setTimeout(() => { assets().then(() => resize()).catch((e) => { console.error(e); document.body.classList.add('nogl'); }); }, 900);
})();
