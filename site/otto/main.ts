import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/fraunces/full-italic.css';
import '@fontsource-variable/figtree/index.css';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import './style.css';
import Lenis from 'lenis';
import art from './art.json';

type Pt = [number, number];
type M3 = number[]; // 3x3, row-major

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
const span = (v: number, a: number, b: number) => clamp((v - a) / (b - a));

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 900 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (k: string) => `${base}otto/${k}.webp`;

// Dev only: the shared dev server reloads every open page when another design's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]otto|public[\\/]otto)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/otto/');
  if (!mine) { console.info('[otto] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);
const root = document.documentElement;
root.classList.toggle('lite', lite);

const pin = $('.pin');
const theatre = $('.theatre');
const world = $('.world');
const fig = $<HTMLImageElement>('.fig');
const faceEl = $<HTMLCanvasElement>('canvas.face');
const floor = $('.floor');
const lying = $<HTMLImageElement>('.lying');
const lyingBlink = $<HTMLImageElement>('.lying-blink');
const screen = $('.screen');
const gripL = $<HTMLImageElement>('.grip-l');
const gripR = $<HTMLImageElement>('.grip-r');
const gripC = $<HTMLImageElement>('.grip-c');
const restHand = $<HTMLImageElement>('.rest-hand');
const topBar = $('.top');
const tip = $('.tip');
const projs = $$('.proj');
const pages = $$('.page');
const tabs = $$<HTMLButtonElement>('.tab');

for (const img of $$<HTMLImageElement>('img[data-src]')) {
  const k = img.dataset.src!;
  img.src = src(lite && k === 'hero' ? 'hero-s' : k);
}

// ---------------------------------------------------------------- little moving parts inside the previews
{
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  $('.fz-bub').innerHTML = Array.from({ length: 16 }, () =>
    `<i style="--x:${(rnd() * 96).toFixed(1)}%;--s:${(1.2 + rnd() * 3.4).toFixed(2)}cqw;--d:${(4.5 + rnd() * 5).toFixed(2)}s;--w:${(-rnd() * 9).toFixed(2)}s"></i>`).join('');
  $('.nb-eq').innerHTML = Array.from({ length: 46 }, () =>
    `<i style="--h:${(0.25 + rnd() * 0.75).toFixed(2)};--d:${(0.32 + rnd() * 0.5).toFixed(2)}s;--w:${(-rnd()).toFixed(2)}s"></i>`).join('');
}

// ---------------------------------------------------------------- plane-to-plane maps
/** The 3x3 map that carries four points onto four others. */
function solveH(s: Pt[], d: Pt[]): M3 {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = s[i], [u, v] = d[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    const d0 = A[c][c] || 1e-12;
    for (let k = c; k < 9; k++) A[c][k] /= d0;
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c]; if (f) for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
  }
  return [A[0][8], A[1][8], A[2][8], A[3][8], A[4][8], A[5][8], A[6][8], A[7][8], 1];
}
const apply = (m: M3, [x, y]: Pt): Pt => { const w = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]; };
const IDENT: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** CSS for "m, after first moving the element to (tx, ty)". */
function css(m: M3, tx = 0, ty = 0): string {
  const c = m[0] * tx + m[1] * ty + m[2], f = m[3] * tx + m[4] * ty + m[5], i = m[6] * tx + m[7] * ty + m[8];
  return `matrix3d(${m[0]},${m[3]},0,${m[6]},${m[1]},${m[4]},0,${m[7]},0,0,1,0,${c},${f},0,${i})`;
}
/** Where m puts the point (x, y). */
const ap = (m: M3, x: number, y: number): Pt => { const w = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]; };
const UNIT: Pt[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const GLASS = 1560 / 913; // the laptop's glass, width over height
/** The largest rectangle of the window's proportions that fits the laptop's glass, leaving a bezel. */
function screenQuad(glass: Pt[], aspect: number, top: number, side: number, bottom: number): Pt[] {
  const G = solveH(UNIT, glass);
  let x0 = side, x1 = 1 - side, y0 = top, y1 = 1 - bottom;
  const w = (x1 - x0) * GLASS, h = y1 - y0;
  if (w / h > aspect) { const nw = (h * aspect) / GLASS; x0 = 0.5 - nw / 2; x1 = 0.5 + nw / 2; } else { const nh = w / aspect, cy = (y0 + y1) / 2; y0 = cy - nh / 2; y1 = cy + nh / 2; }
  return ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Pt[]).map((p) => apply(G, p));
}
const inQuad = (x: number, y: number, q: Pt[], pad = 0) => x > Math.min(q[0][0], q[3][0]) - pad && x < Math.max(q[1][0], q[2][0]) + pad && y > Math.min(q[0][1], q[1][1]) - pad && y < Math.max(q[2][1], q[3][1]) + pad;

// ---------------------------------------------------------------- his face: one photograph, seven expressions
type Look = 'rest' | 'blink' | 'down' | 'left' | 'right' | 'up' | 'wink';
const FACES = art.hero.faces;
const sheet = new Image();
sheet.src = src('hero-faces');
const sheetReady = sheet.decode().catch(() => {});
function paintFace(ctx: CanvasRenderingContext2D, look: Look, dx: number, dy: number, dw: number, dh: number) {
  const i = FACES.names.indexOf(look);
  if (i < 0 || !sheet.complete || !sheet.naturalWidth) return;
  ctx.drawImage(sheet, i * FACES.cell[0], 0, FACES.cell[0], FACES.cell[1], dx, dy, dw, dh);
}
faceEl.width = FACES.cell[0]; faceEl.height = FACES.cell[1];
const faceCtx = faceEl.getContext('2d')!;
let shown: Look = 'rest';
let want: Look = 'rest';      // where he is looking
let held: Look | null = null; // a wink or a forced look, on top of that
let blinkUntil = 0;
function showFace(look: Look) {
  if (look === shown) return;
  shown = look;
  faceCtx.clearRect(0, 0, faceEl.width, faceEl.height);
  if (look !== 'rest') paintFace(faceCtx, look, 0, 0, faceEl.width, faceEl.height);
}
function hold(look: Look, ms: number) { held = look; window.setTimeout(() => { if (held === look) held = null; }, ms); }

// ---------------------------------------------------------------- measurements
let vw = 0, vh = 0, theatreTop = 0;
const hero = { k: 1, x: 0, y: 0, quad: UNIT as Pt[], eye: [0, 0] as Pt, S: 1 };
const ab = { k: 1, x: 0, y: 0, quad: UNIT as Pt[], S: 1 };
let VIEW: Pt[] = UNIT;
// the scroll, in screen heights from the top of the stage
const DIVE = 1.35, REST0 = 0.5, RISE = 0.75, REST = 0.45, EXIT = 1.5, HOLD = 0.4, N = projs.length;
const WORK = REST0 + (N - 1) * (RISE + REST);
const TOTAL = DIVE + WORK + EXIT + HOLD;
const restAt = (i: number) => DIVE + (i === 0 ? 0.18 : REST0 + (i - 1) * (RISE + REST) + RISE + 0.14);

// the name: four letters that are also four keys
const letters = $$<SVGGElement>('.name .L').map((g, i) => ({ g, t: $<SVGTextElement>('text', g), key: g.dataset.k!, i, y: 0, v: 0, press: 0, spin: 0, sv: 0, intro: 1 }));
const nameBox = { F: 100, cap: 70, base: 0, pressBy: 10 };
const DISPLAY = `'Fraunces Variable', Georgia, serif`;
let CAP = 0.7;
const adv = [0, 0.74, 1.43, 2.12, 2.86]; // start of each letter in ems, measured below
function measureName() {
  const c = document.createElement('canvas').getContext('2d')!;
  c.font = `900 200px ${DISPLAY}`;
  const m = c.measureText('T');
  if (m.actualBoundingBoxAscent > 60) CAP = m.actualBoundingBoxAscent / 200;
  const probe = document.createElement('span');
  probe.style.cssText = `position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;font:900 200px ${DISPLAY};font-variation-settings:'SOFT' 100,'WONK' 0,'opsz' 144;`;
  document.body.append(probe);
  ['', 'O', 'OT', 'OTT', 'OTTO'].forEach((s, i) => { probe.textContent = s; adv[i] = probe.getBoundingClientRect().width / 200; });
  probe.remove();
}

function layout() {
  vw = pin.clientWidth; vh = lite ? ($('.hero-m')?.clientHeight ?? innerHeight) : pin.clientHeight;
  VIEW = [[0, 0], [vw, 0], [vw, vh], [0, vh]];
  theatreTop = theatre.getBoundingClientRect().top + scrollY;
  const A = art.hero, [iw] = A.size;

  // the name fills the bottom of the hero; he leans on its top edge
  const track = -0.012;
  const wide = adv[4] + track * 3;
  let lineY = Math.round(vh * (lite ? 0.8 : 0.715));
  let F = ((vh - lineY) * 0.955) / CAP;
  if (F * wide > vw * 0.95) { F = (vw * 0.95) / wide; if (lite) lineY = Math.round(vh - F * CAP - vh * 0.035); }
  const cap = F * CAP, baseY = lineY + cap, x0 = (vw - F * wide) / 2;
  Object.assign(nameBox, { F, cap, base: baseY, pressBy: cap * 0.085 });
  for (const L of letters) {
    const x = x0 + (adv[L.i] + track * L.i) * F, w = (adv[L.i + 1] - adv[L.i]) * F;
    L.t.setAttribute('x', x.toFixed(2)); L.t.setAttribute('y', baseY.toFixed(2));
    L.t.style.fontSize = `${F}px`;
    L.g.style.transformOrigin = `${(x + w / 2).toFixed(1)}px ${(baseY - cap / 2).toFixed(1)}px`;
  }

  // the photograph: its table line sits on the letters
  const headroom = lite ? Math.max(vh * 0.2, 150) : vh * 0.045;
  let k = (lineY - headroom) / A.line;
  if (!lite) k = Math.min(k, (vw * 0.7) / iw);
  hero.k = k; hero.x = vw / 2 - 1750 * k; hero.y = lineY - A.line * k;
  fig.style.width = `${iw * k}px`;
  faceEl.style.width = `${FACES.cell[0] * k}px`; faceEl.style.height = `${FACES.cell[1] * k}px`;
  gripL.style.width = `${A.grips.l.size[0] * k}px`; gripR.style.width = `${A.grips.r.size[0] * k}px`; gripC.style.width = `${A.grips.c.size[0] * k}px`;
  hero.quad = screenQuad(A.glass as Pt[], vw / vh, 0.037, 0.013, 0.02).map(([x, y]) => [hero.x + x * k, hero.y + y * k] as Pt);
  hero.S = vw / (hero.quad[1][0] - hero.quad[0][0]);
  hero.eye = [hero.x + 1750 * k, hero.y + 620 * k];

  if (lite) { layoutLite(); return; }
  theatre.style.setProperty('--len', String(1 + TOTAL));

  // the floor he lies on, one screen later
  const B = art.about, [bw, bh] = B.size;
  const kb = Math.min((vw * 0.74) / bw, (vh * 0.59) / bh);
  ab.k = kb; ab.x = (vw - bw * kb) / 2 + vw * 0.035; ab.y = vh - bh * kb - vh * 0.065;
  lying.style.width = `${bw * kb}px`;
  restHand.style.width = `${B.fingers.size[0] * kb}px`;
  lyingBlink.style.width = `${B.blink.size[0] * kb}px`;
  ab.quad = screenQuad(B.glass as Pt[], vw / vh, 0.03, 0.02, 0.025).map(([x, y]) => [ab.x + x * kb, ab.y + y * kb] as Pt);
  ab.S = vw / Math.hypot(ab.quad[1][0] - ab.quad[0][0], ab.quad[1][1] - ab.quad[0][1]);
  // his words sit in the hollow above his back, between head and heels
  floor.style.setProperty('--cx', `${ab.x + bw * kb * 0.425}px`);
  floor.style.setProperty('--cb', `${vh - (ab.y + bh * kb * 0.2)}px`);
  floor.style.setProperty('--cw', `${bw * kb * 0.3}px`);
  frame(true);
}

// ---------------------------------------------------------------- phones: the same scenes laid out as a page
function layoutLite() {
  const k = hero.k, A = art.hero, B = art.about;
  fig.style.transform = `translate3d(${hero.x}px, ${hero.y}px, 0)`;
  faceEl.style.transform = `translate3d(${hero.x + FACES.at[0] * k}px, ${hero.y + FACES.at[1] * k}px, 0)`;
  for (const [el, g] of [[gripL, A.grips.l], [gripR, A.grips.r], [gripC, A.grips.c]] as const) {
    el.style.left = `${hero.x + g.at[0] * k}px`; el.style.top = `${hero.y + g.at[1] * k}px`;
  }
  // a still of the work on each laptop, laid onto the glass
  const MW = 400, MH = MW / (GLASS * 0.96), box: Pt[] = [[0, 0], [MW, 0], [MW, MH], [0, MH]];
  const onGlass = (el: HTMLElement, glass: Pt[], x: number, y: number, s: number, top: number, side: number, bottom: number) => {
    el.style.width = `${MW}px`; el.style.height = `${MH}px`;
    el.style.transform = css(solveH(box, screenQuad(glass, GLASS * 0.96, top, side, bottom).map(([gx, gy]) => [x + gx * s, y + gy * s] as Pt)));
  };
  onGlass($('.mini'), A.glass as Pt[], hero.x, hero.y, k, 0.037, 0.013, 0.02);
  const kb = lying.clientWidth / B.size[0], lx = lying.offsetLeft, ly = lying.offsetTop;
  onGlass($('.mini-b'), B.glass as Pt[], lx, ly, kb, 0.03, 0.02, 0.025);
  restHand.style.width = `${B.fingers.size[0] * kb}px`;
  restHand.style.left = `${lx + B.fingers.at[0] * kb}px`; restHand.style.top = `${ly + B.fingers.at[1] * kb}px`;
}
if (lite) {
  const hm = document.createElement('div');
  hm.className = 'hero-m';
  const mini = document.createElement('div');
  mini.className = 'mini';
  mini.innerHTML = [0, 1, 2, 3].map((i) => `<img src="${src(`s-${i}`)}" alt="" decoding="async" draggable="false">`).join('');
  pin.prepend(hm);
  hm.append(world, fig, mini, faceEl, gripC, gripL, gripR);
  const wrap = document.createElement('div');
  wrap.className = 'lying-wrap';
  const miniB = document.createElement('img');
  miniB.className = 'mini-b'; miniB.alt = ''; miniB.src = src('s-3');
  lying.before(wrap); wrap.append(lying, miniB, restHand);
  lyingBlink.remove();
  screen.after(floor, wrap); // on a phone it reads top to bottom: him, the work, then the man behind it
  lying.addEventListener('load', () => layout());
  pages.forEach((p) => { p.classList.add('vis'); });
  // only the preview on screen keeps moving
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('live', e.isIntersecting)), { rootMargin: '-10% 0px' });
  pages.forEach((p) => io.observe(p));
  // his laptop pages through the four projects, each rising over the last
  const ims = [...mini.querySelectorAll('img')];
  let cur = 0;
  ims[0].classList.add('on');
  if (!still) window.setInterval(() => {
    if (document.hidden || scrollY > innerHeight) return;
    const prev = ims[cur]; cur = (cur + 1) % ims.length; const next = ims[cur];
    ims.forEach((im) => { im.style.zIndex = '0'; });
    prev.style.zIndex = '1'; next.style.zIndex = '2';
    next.classList.remove('on'); void next.offsetWidth; next.classList.add('on');
  }, 2600);
}

// ---------------------------------------------------------------- one frame
const lenis = lite ? null : new Lenis({ lerp: 0.1, smoothWheel: true });
let active = -1;
let lastS = -1;
let grip = 0, gripV = 0; // the squeeze when a project changes
let sink = 0;
let introT = still ? 1 : 0;
let H1: M3 = IDENT;
let phase = '';
let idleSince = performance.now();
let pointer: Pt = [-1, -1];
let overScreen = false;

function setActive(i: number) {
  if (i === active) return;
  active = i;
  projs.forEach((p, k) => p.classList.toggle('on', k === i));
  tabs.forEach((t, k) => { t.classList.toggle('on', k === i); t.setAttribute('aria-selected', String(k === i)); });
  gripV += 2.4;
}

function frame(force = false) {
  if (lite) return;
  const s = (scrollY - theatreTop) / vh;
  const moved = force || Math.abs(s - lastS) > 1e-5;

  // ---- letters: keys under the hand, wheels under the scroll
  let busy = false;
  for (const L of letters) {
    const target = L.press;
    const a = (target - L.y) * 0.22 - L.v * 0.32;
    L.v += a; L.y += L.v;
    if (L.key === 'o') L.spin += (L.sv - L.spin) * 0.085; // half a turn at a time, so an O always lands upright
    if (Math.abs(L.v) > 0.0005 || Math.abs(target - L.y) > 0.0005 || Math.abs(L.sv - L.spin) > 0.05 || L.intro > 0) busy = true;
  }
  const dive = clamp(s / DIVE);
  const exitAt = DIVE + WORK;
  const ex = clamp((s - exitAt) / EXIT);
  if (introT < 1) { introT = Math.min(1, introT + 1 / 70); busy = true; }
  const newSink = Math.max(letters[1].y, letters[2].y) * nameBox.pressBy;
  gripV += -grip * 0.18 - gripV * 0.3; grip += gripV;
  const gripBusy = Math.abs(grip) > 0.01 || Math.abs(gripV) > 0.01;
  if (!moved && !busy && !gripBusy && Math.abs(newSink - sink) < 0.01) return;
  sink = newSink;
  lastS = s;

  const ph = dive < 1 ? 'hero' : ex > 0 ? 'exit' : 'work';
  if (ph !== phase) {
    phase = ph;
    pin.classList.toggle('show-hero', ph === 'hero');
    pin.classList.toggle('show-about', ph === 'exit');
    pin.classList.toggle('is-about', ph === 'exit');
  }
  pin.classList.toggle('moving', (dive > 0 && dive < 1) || (ex > 0 && ex < 1));

  // ---- the name
  if (ph === 'hero') {
    const wheel = s * 240;
    letters.forEach((L) => {
      const up = L.intro > 0 ? (L.intro = Math.max(0, L.intro - 1 / (38 + L.i * 9))) : 0;
      const rise = up > 0 ? Math.pow(up, 2.2) * nameBox.cap * 1.25 : 0;
      const rot = L.key === 'o' ? (L.i === 0 ? -1 : 1) * (wheel + L.spin) : 0;
      L.g.style.transform = `translate3d(0, ${(L.y * nameBox.pressBy + rise).toFixed(2)}px, 0)${rot ? ` rotate(${rot.toFixed(2)}deg)` : ''}`;
    });
  }

  // ---- into the screen
  const k = hero.k, A = art.hero;
  if (ph === 'hero') {
    const e = 0.3 * dive + 0.7 * smooth(dive);
    const u = (Math.pow(hero.S, e) - 1) / (hero.S - 1);
    const c = hero.quad.map((q, i) => [mix(q[0], VIEW[i][0], u), mix(q[1], VIEW[i][1], u)] as Pt);
    const Hw = u < 1e-6 ? IDENT : solveH(hero.quad, c);
    const lift = ((1 - smooth(introT)) * 46 + sink) * (1 - smooth(clamp(dive * 4))); // his own moves: the rise on arrival, the dip when a T is pressed
    world.style.transform = u < 1e-6 ? 'none' : css(Hw);
    fig.style.transform = css(Hw, hero.x, hero.y + lift);
    fig.style.opacity = String(smooth(introT * 1.6));
    faceEl.style.transform = css(Hw, hero.x + FACES.at[0] * k, hero.y + FACES.at[1] * k + lift);
    faceEl.style.opacity = fig.style.opacity;
    // the screen is part of the laptop: it rides every move he makes
    const cs = Math.abs(lift) > 1e-3 ? hero.quad.map(([x, y]) => ap(Hw, x, y + lift)) : c;
    screen.style.transform = css(solveH(VIEW, cs));
    screen.style.setProperty('--scr', `${(16 * (1 - u)).toFixed(2)}px`);
    screen.style.setProperty('--glare', (1 - smooth(dive * 1.6)).toFixed(3));
    screen.style.opacity = String(smooth(introT * 1.6));
    for (const [el, g] of [[gripL, A.grips.l], [gripR, A.grips.r], [gripC, A.grips.c]] as const) {
      el.style.transform = css(Hw, hero.x + g.at[0] * k, hero.y + g.at[1] * k + lift);
      el.style.opacity = fig.style.opacity; el.style.visibility = 'visible';
    }
  } else {
    // inside: the window is the screen, and his fingertips are still on its edges
    if (H1 === IDENT) H1 = solveH(hero.quad, VIEW);
    const out = smooth(ex / 0.16) * vw * 0.14 / hero.S;
    const sq = (grip * 5) / hero.S;
    const gl = A.grips.l, gr = A.grips.r;
    gripL.style.transform = css(H1, hero.x + gl.at[0] * k - out + sq, hero.y + gl.at[1] * k);
    gripR.style.transform = css(H1, hero.x + gr.at[0] * k + out - sq, hero.y + gr.at[1] * k);
    gripL.style.visibility = gripR.style.visibility = ex > 0.17 ? 'hidden' : 'visible';
    gripC.style.visibility = 'hidden';
    screen.style.setProperty('--glare', '0');
  }

  // ---- the work: each project rises over the last
  const w = s - DIVE;
  let cur = 0;
  pages.forEach((p, i) => {
    const r = i === 0 ? 1 : clamp((w - REST0 - (i - 1) * (RISE + REST)) / RISE);
    const next = i < N - 1 ? clamp((w - REST0 - i * (RISE + REST)) / RISE) : 0;
    if (r > 0.5) cur = i;
    const vis = r > 0 && next < 1;
    p.classList.toggle('vis', vis);
    p.classList.toggle('live', vis && r > 0.4 && next < 0.6 && ex < 1);
    p.style.setProperty('--r', r.toFixed(4));
    p.style.setProperty('--out', next.toFixed(4));
  });
  setActive(cur);

  // ---- and back out, onto the floor
  if (ph === 'work') {
    screen.style.transform = 'none'; screen.style.setProperty('--scr', '0px');
  } else if (ph === 'exit') {
    const g = 1 - ex, e = 0.3 * g + 0.7 * smooth(g);
    const u = (Math.pow(ab.S, e) - 1) / (ab.S - 1);
    const c = ab.quad.map((q, i) => [mix(q[0], VIEW[i][0], u), mix(q[1], VIEW[i][1], u)] as Pt);
    const Hb = u < 1e-6 ? IDENT : solveH(ab.quad, c);
    const B = art.about, kb = ab.k;
    floor.style.transform = u < 1e-6 ? 'none' : css(Hb);
    floor.style.setProperty('--in', smooth(span(ex, 0.55, 0.92)).toFixed(3));
    lying.style.transform = css(Hb, ab.x, ab.y);
    // his hand comes down onto the lid as you start to back out (it would pop in otherwise)
    const drop = ((1 - smooth(clamp(ex / 0.14))) * vh * 0.22) / ab.S;
    restHand.style.transform = css(Hb, ab.x + B.fingers.at[0] * kb, ab.y + B.fingers.at[1] * kb - drop);
    lyingBlink.style.transform = css(Hb, ab.x + B.blink.at[0] * kb, ab.y + B.blink.at[1] * kb);
    screen.style.transform = css(solveH(VIEW, c));
    screen.style.setProperty('--scr', `${(18 * (1 - u)).toFixed(2)}px`);
    screen.style.setProperty('--glare', smooth(span(ex, 0.5, 1)).toFixed(3));
  }

  // ---- header ink
  const overContact = contact.getBoundingClientRect().top < 40;
  topBar.dataset.tone = (dive > 0.8 && ex < 0.45) || overContact ? 'cream' : 'ink';
}

// ---------------------------------------------------------------- where he looks
function gaze(): Look {
  if (phase !== 'hero') return 'rest';
  if (lastS > 0.03) return 'down';
  const [px, py] = pointer;
  if (px < 0) return 'rest';
  if (performance.now() - idleSince > 2600 && !overScreen) return 'rest'; // nothing happening: back to you
  if (overScreen) return 'down';
  const dx = px - hero.eye[0], dy = py - hero.eye[1];
  if (Math.hypot(dx, dy) < hero.k * 560) return 'rest';
  if (dy > 0 && Math.abs(dx) < dy * 1.15) return 'down';
  if (dy < 0 && Math.abs(dx) < -dy * 0.8) return 'up';
  return dx < 0 ? 'left' : 'right';
}
let nextBlink = performance.now() + 2200;
function faceTick(now: number) {
  want = gaze();
  if (now > nextBlink) { blinkUntil = now + 130; nextBlink = now + 2400 + Math.random() * 3200; }
  showFace(now < blinkUntil ? 'blink' : held ?? want);
}

addEventListener('pointermove', (e) => {
  pointer = [e.clientX, e.clientY];
  idleSince = performance.now();
  const on = !lite && phase === 'hero' && lastS < 0.02 && inQuad(e.clientX, e.clientY, hero.quad, 4);
  if (on !== overScreen) { overScreen = on; tip.classList.toggle('on', on); document.body.style.cursor = on ? 'pointer' : ''; }
  if (on) { tip.style.setProperty('--x', `${e.clientX + 16}px`); tip.style.setProperty('--y', `${e.clientY + 18}px`); }
  if (phase === 'work') {
    const mx = (e.clientX / vw - 0.5) * 2, my = (e.clientY / vh - 0.5) * 2;
    screen.style.setProperty('--mx', mx.toFixed(3)); screen.style.setProperty('--my', my.toFixed(3));
  }
}, { passive: true });
addEventListener('pointerdown', (e) => {
  if (overScreen && !(e.target as Element).closest('a, button')) go('work');
});

// the letters are keys: under the cursor, and under O and T on a real keyboard
for (const L of letters) {
  L.t.addEventListener('pointerenter', () => { L.press = 1; if (L.key === 'o') L.sv += 180; });
  L.t.addEventListener('pointerleave', () => { L.press = 0; });
}
let typed = '';
let flip = 0;
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea')) return;
  const key = e.key.toLowerCase();
  if (phase === 'work' && (key === 'arrowright' || key === 'arrowleft')) {
    const to = clamp(active + (key === 'arrowright' ? 1 : -1), 0, N - 1);
    lenis?.scrollTo(theatreTop + restAt(to) * vh, { duration: 1.1 });
    return;
  }
  if (key !== 'o' && key !== 't') { typed = ''; return; }
  const same = letters.filter((L) => L.key === key);
  const L = same[flip++ % same.length];
  L.press = 1; if (key === 'o') L.sv += 180;
  window.setTimeout(() => { L.press = 0; }, 140);
  typed = (typed + key).slice(-4);
  if (typed === 'otto') { hold('wink', 1100); typed = ''; }
});

// ---------------------------------------------------------------- getting around
const contact = $('.contact');
function go(to: string) {
  const y = to === 'top' ? 0
    : to === 'work' ? (lite ? screen.getBoundingClientRect().top + scrollY : theatreTop + restAt(0) * vh)
    : to === 'about' ? (lite ? floor.getBoundingClientRect().top + scrollY : theatreTop + (DIVE + WORK + EXIT + 0.05) * vh)
    : $(`#${to}`).getBoundingClientRect().top + scrollY;
  if (lenis) lenis.scrollTo(y, { duration: clamp(Math.abs(y - scrollY) / vh / 3.2, 1.1, 2.6), easing: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) });
  else scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' });
}
for (const a of $$<HTMLAnchorElement>('[data-go]')) a.addEventListener('click', (e) => { e.preventDefault(); go(a.dataset.go!); });
tabs.forEach((t, i) => t.addEventListener('click', () => lenis?.scrollTo(theatreTop + restAt(i) * vh, { duration: 1.2 })));
const toastEl = $('.toast');
let toastT = 0;
for (const a of $$('[data-case]')) a.addEventListener('click', (e) => {
  e.preventDefault();
  toastEl.textContent = 'This is where the case study opens.';
  toastEl.classList.add('on');
  clearTimeout(toastT); toastT = window.setTimeout(() => toastEl.classList.remove('on'), 2200);
});
$('.hello').addEventListener('pointerenter', () => { held = 'wink'; });
$('.hello').addEventListener('pointerleave', () => { if (held === 'wink') held = null; });

// ---------------------------------------------------------------- services: the small portrait reacts to the row
{
  const cv = $<HTMLCanvasElement>('.does-me canvas'), ctx = cv.getContext('2d')!;
  const me = new Image();
  me.src = src('me');
  let look: Look = 'rest', shownMe = '';
  const sc = cv.width / 1200, at = [FACES.at[0] - 1150, FACES.at[1]];
  const paint = (l: Look) => {
    if (l === shownMe || !me.complete || !me.naturalWidth) return;
    shownMe = l;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(me, 0, 0, cv.width, cv.height);
    if (l !== 'rest') paintFace(ctx, l, at[0] * sc, at[1] * sc, FACES.cell[0] * sc, FACES.cell[1] * sc);
  };
  me.decode().then(() => sheetReady).then(() => paint('rest')).catch(() => {});
  for (const li of $$('.does-list li')) {
    li.addEventListener('pointerenter', () => { look = li.dataset.look as Look; paint(look); });
    li.addEventListener('pointerleave', () => { look = 'rest'; paint(look); });
  }
  let seen = false;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(cv);
  const blink = () => {
    if (seen) { paint('blink'); window.setTimeout(() => paint(look), 130); }
    window.setTimeout(blink, 2600 + Math.random() * 3000);
  };
  window.setTimeout(blink, 3000);
}

// ---------------------------------------------------------------- about and contact: a blink, and a wave
{
  const blinkLoop = (on: () => void, off: () => void, alive: () => boolean) => {
    const tick = () => { if (alive()) { on(); window.setTimeout(off, 130); } window.setTimeout(tick, 2500 + Math.random() * 3200); };
    window.setTimeout(tick, 2000);
  };
  blinkLoop(() => lyingBlink.classList.add('shut'), () => lyingBlink.classList.remove('shut'), () => phase === 'exit');

  const waver = $('.waver'), wb = $<HTMLImageElement>('.wave-blink');
  const C = art.contact;
  wb.style.left = `${(C.blink.at[0] / C.size[0]) * 100}%`; wb.style.top = `${(C.blink.at[1] / C.size[1]) * 100}%`;
  wb.style.width = `${(C.blink.size[0] / C.size[0]) * 100}%`; wb.style.height = 'auto';
  let inView = false, waving = false;
  const wave = (n = 6) => {
    if (waving || still) return;
    waving = true;
    let i = 0;
    const step = () => {
      waver.classList.toggle('b', i % 2 === 0);
      if (++i <= n) window.setTimeout(step, 210); else { waver.classList.remove('b'); waving = false; }
    };
    step();
  };
  new IntersectionObserver(([e]) => { const was = inView; inView = e.isIntersecting; if (inView && !was) window.setTimeout(() => wave(8), 350); }, { threshold: 0.45 }).observe(waver);
  window.setInterval(() => { if (inView) wave(4); }, 5200);
  $('.mail').addEventListener('pointerenter', () => wave(6));
  blinkLoop(() => waver.classList.add('shut'), () => waver.classList.remove('shut'), () => inView);
}

// ---------------------------------------------------------------- go
const costs: number[] = [];
const debug = query.has('debug');
function tick(t: number) {
  lenis?.raf(t);
  const t0 = debug ? performance.now() : 0;
  frame();
  faceTick(t);
  if (debug) costs.push(performance.now() - t0);
  requestAnimationFrame(tick);
}
addEventListener('resize', () => { H1 = IDENT; layout(); });
// below the stage the header steps aside while you read down, and is back the moment you scroll up
let lastY = 0;
addEventListener('scroll', () => {
  const y = scrollY, free = lite ? y > innerHeight * 0.5 : y > theatreTop + (TOTAL + 0.45) * vh;
  if (!free || y < lastY - 3) topBar.classList.remove('away');
  else if (y > lastY + 3) topBar.classList.add('away');
  lastY = y;
}, { passive: true });
const ready = Promise.all([
  document.fonts.load(`900 200px ${DISPLAY}`).catch(() => {}),
  fig.decode().catch(() => {}),
  sheetReady,
]);
Promise.race([ready, new Promise((r) => setTimeout(r, 2500))]).then(() => {
  measureName();
  layout();
  if (still || lite) letters.forEach((L) => { L.intro = 0; });
  pin.classList.add('show-hero');
  phase = '';
  requestAnimationFrame(() => {
    document.body.classList.remove('intro');
    requestAnimationFrame(tick);
  });
  document.fonts.ready.then(() => { measureName(); layout(); });
});

// for checks: ?debug exposes the timeline
if (debug) Object.assign(window, { otto: { lenis, hero, ab, restAt, DIVE, WORK, EXIT, TOTAL, go, costs, state: () => ({ phase, active, face: shown, s: lastS }) } });
