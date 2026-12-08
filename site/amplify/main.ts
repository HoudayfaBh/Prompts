import Lenis from 'lenis';
import type { Dial } from './dial';

const light = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const outQuart = (t: number) => 1 - Math.pow(1 - t, 4);

const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: !still });
if (import.meta.env.DEV) (window as unknown as { __lenis: Lenis }).__lenis = lenis;

const bar = $('.bar');
const hero = $('.hero');
const heroIn = $('.hero-in', hero);
const heroDim = $('.dim', hero);
const bust = $('.bust');
const bustImg = $<HTMLImageElement>('.bust img');
const ringsEl = $('.rings');
const cards = $$('.stream .card');
const dialSec = $('.dial');
const dialDim = $('.dial .dim');
const canvas = $<HTMLCanvasElement>('.gl');
const roll = $('.roll');
const cap = $('.cap');
const notches = $$('.notches li');
const work = $('.work');
const eq = $('.eq');
const bars = $$('.bar-item');
const burst = $$<SVGCircleElement>('.burst circle');
const burstSvg = $<SVGSVGElement>('.burst svg');
const disc = $('.disc');
const approach = $('.approach');
const track = $('.track');
const lineSvg = $<SVGSVGElement>('.line');
const ghost = $<SVGPathElement>('.line .ghost');
const ink = $<SVGPathElement>('.line .ink');
const steps = $$('.steps li');
const contact = $('.contact');

// ---------- layout ----------
let W = 0, VH = 0;
let dialTop = 0, dialTravel = 0, dialActive = 0, workTop = 0, workTravel = 0, apTop = 0, ctTop = 0;
let trackTop = 0, trackH = 0, trackW = 0;
let segs: string[] = []; // 'L x y' for each sampled point of the line
let linePts: [number, number][] = [];
let lastHead = -1;
const nodeY: number[] = [];

// hero stream path (cubic bezier, sampled by arc length)
let P: number[][] = [];
let arc: { t: number; x: number; y: number; ang: number }[] = [];
let cardW = 200;

function bez(t: number, a: number, b: number, c: number, d: number) {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
}

function layout() {
  W = innerWidth;
  VH = innerHeight;
  dialTop = dialSec.offsetTop;
  dialTravel = dialSec.offsetHeight - VH;
  dialActive = dialTravel - VH;
  workTop = work.offsetTop;
  workTravel = work.offsetHeight - VH;
  apTop = approach.offsetTop;
  ctTop = contact.offsetTop;
  disc.style.setProperty('--d', `${Math.ceil(Math.hypot(W, VH) * 1.06)}px`);

  // the mouth of the figure, in hero coordinates
  const bx = bust.offsetLeft, by = bust.offsetTop, bw = bust.offsetWidth, bh = bust.offsetHeight;
  const mx = bx + bw * 0.335, my = by + bh * 0.335;
  const Hh = hero.offsetHeight;
  P = light
    ? [[mx, my], [mx - W * 0.16, my - Hh * 0.12], [W * 0.3, Hh * 0.1], [-W * 0.35, Hh * 0.3]]
    : [[mx, my], [mx - W * 0.08, my - Hh * 0.16], [W * 0.36, Hh * 0.17], [-W * 0.2, Hh * 0.36]];
  const raw: { t: number; x: number; y: number; d: number }[] = [];
  let d = 0, px = P[0][0], py = P[0][1];
  for (let i = 0; i <= 200; i++) {
    const t = i / 200;
    const x = bez(t, P[0][0], P[1][0], P[2][0], P[3][0]);
    const y = bez(t, P[0][1], P[1][1], P[2][1], P[3][1]);
    d += Math.hypot(x - px, y - py); px = x; py = y;
    raw.push({ t, x, y, d });
  }
  // resample uniformly by length so cards travel at an even pace
  arc = [];
  for (let i = 0, j = 0; i <= 200; i++) {
    const want = (i / 200) * d;
    while (j < 199 && raw[j + 1].d < want) j++;
    const a = raw[j], b = raw[j + 1];
    const f = (want - a.d) / Math.max(1e-6, b.d - a.d);
    arc.push({ t: i / 200, x: mix(a.x, b.x, f), y: mix(a.y, b.y, f), ang: Math.atan2(b.y - a.y, b.x - a.x) });
  }
  cardW = cards[0].offsetWidth;
  ringsEl.style.transform = `translate(${mx - W * 0.012}px, ${my}px)`;

  // approach line
  trackTop = apTop + track.offsetTop;
  trackH = track.offsetHeight;
  trackW = track.offsetWidth;
  buildLine();
  dial?.resize();
}

function buildLine() {
  const H = trackH, cx = trackW * 0.5;
  const y0 = H * 0.1, dd = H * 0.255;
  const amp = (y: number) => trackW * (light ? 0.05 + 0.26 * Math.pow(y / H, 1.1) : 0.03 + 0.3 * Math.pow(y / H, 1.15)) * smooth(0, y0 * 0.85, y);
  const fx = (y: number) => cx + amp(y) * Math.sin(Math.PI / 2 + (Math.PI * (y - y0)) / dd);
  const pts: [number, number][] = [];
  const N = 420;
  for (let i = 0; i <= N; i++) { const y = (i / N) * H * 0.985; pts.push([fx(y), y]); }
  let dStr = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) dStr += `L${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)}`;
  lineSvg.setAttribute('viewBox', `0 0 ${trackW} ${H}`);
  ghost.setAttribute('d', dStr);
  const sw = clamp(trackW * 0.0088, 7, 15);
  ghost.style.strokeWidth = ink.style.strokeWidth = `${sw}px`;
  // the orange line is rebuilt each frame from the top down to the scroll point (no dash tricks)
  linePts = pts;
  segs = pts.map(([x, py]) => `L${x.toFixed(1)} ${py.toFixed(1)}`);
  lastHead = -1;
  nodeY.length = 0;
  steps.forEach((li, i) => {
    const y = y0 + dd * i;
    nodeY.push(y);
    const x = fx(y);
    const node = $('.node', li), txt = $('.txt', li);
    node.style.left = `${x - 23}px`;
    node.style.top = `${y - 23}px`;
    const right = i % 2 === 0; // node on the right, words on the left
    const gap = light ? trackW * 0.06 : trackW * 0.05;
    const tw = txt.offsetWidth;
    if (light) txt.style.left = right ? `${Math.max(16, x - gap - tw)}px` : `${Math.min(trackW - tw - 16, x + gap)}px`;
    else txt.style.left = right ? `${Math.min(x - gap - tw, cx - trackW * 0.06 - tw)}px` : `${Math.max(x + gap, cx + trackW * 0.06)}px`;
    txt.style.top = `${y - txt.offsetHeight * 0.42}px`;
    txt.style.textAlign = right ? 'right' : 'left';
  });
}

// ---------- pointer ----------
let mxT = 0, myT = 0, mxS = 0, myS = 0;
if (!light) addEventListener('pointermove', (e) => { mxT = (e.clientX / W) * 2 - 1; myT = (e.clientY / VH) * 2 - 1; }, { passive: true });

// ---------- hero stream ----------
let flow = 0.03, speed = 1, reveal = 0;
const PERIOD = light ? 26 : 34;
const hover = cards.map(() => 0);
const hoverT = cards.map(() => 0);
let hovering = -1;
cards.forEach((c, i) => {
  c.addEventListener('pointerenter', () => { hovering = i; hoverT[i] = 1; });
  c.addEventListener('pointerleave', () => { if (hovering === i) hovering = -1; hoverT[i] = 0; });
});
const zCache = cards.map(() => -1);

function drawStream(dt: number, k: number) {
  speed = mix(speed, hovering >= 0 ? 0 : 1, 1 - Math.exp(-dt * 4));
  flow = (flow + (dt / PERIOD) * speed) % 1;
  const n = cards.length;
  const ox = mxS * 26, oy = myS * 14;
  const rv = outQuart(reveal);
  for (let i = 0; i < n; i++) {
    const c = cards[i];
    hover[i] = mix(hover[i], hoverT[i], 1 - Math.exp(-dt * 7));
    let t = (flow + i / n) % 1;
    t = Math.pow(t, 1.32) * rv; // later (bigger) cards spread further apart
    // glide between the sampled points (snapping to the nearest one moved cards in ~7 px steps)
    const fi = clamp(t) * (arc.length - 1);
    const i0 = Math.floor(fi), i1 = Math.min(arc.length - 1, i0 + 1);
    const a0 = arc[i0], a1 = arc[i1];
    if (!a0) continue;
    const a = { x: mix(a0.x, a1.x, fi - i0), y: mix(a0.y, a1.y, fi - i0) };
    const s = (light ? 0.24 + 0.8 * outCubic(t) : 0.18 + 0.86 * outCubic(t)) * (1 + hover[i] * 0.08);
    const ry = mix(42, -16, t) * (1 - hover[i]);
    const rz = mix(-16, 7, t) * (1 - hover[i] * 0.8) + Math.sin(flow * 40 + i * 2) * 1.2;
    const op = smooth(0, 0.07, t) * (1 - smooth(0.9, 1, t)) * smooth(0, 0.25, rv);
    const lift = -hover[i] * 14;
    const x = a.x - cardW / 2 + ox * (0.4 + t), y = a.y - (cardW * 1.25) / 2 + oy * (0.4 + t) + lift - k * VH * 0.05 * t;
    c.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) perspective(900px) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${s.toFixed(4)})`;
    c.style.opacity = op.toFixed(3);
    const z = Math.round(t * 100);
    if (z !== zCache[i]) { c.style.zIndex = String(z); zCache[i] = z; }
  }
}

// ---------- dial ----------
let dial: Dial | null = null;
let dialLoading = false;
function loadDial() {
  if (dial || dialLoading) return;
  dialLoading = true;
  import('./dial').then(({ createDial }) => {
    dial = createDial(canvas, light);
    dial.resize();
    // compile the shaders now, off screen, so the first visible frame doesn't stall
    dial.render({ value: 0, turn: 0, px: 0, py: 0, enter: 0 });
  });
}
const KEYS: [number, number][] = [[0, 0], [0.05, 0], [0.19, 3 / 11], [0.29, 3 / 11], [0.43, 6 / 11], [0.53, 6 / 11], [0.67, 9 / 11], [0.77, 9 / 11], [0.91, 1], [1, 1]];
const DETENTS = [3 / 11, 6 / 11, 9 / 11, 1];
function valueAt(p: number) {
  for (let i = 1; i < KEYS.length; i++) {
    if (p <= KEYS[i][0]) return mix(KEYS[i - 1][1], KEYS[i][1], smooth(KEYS[i - 1][0], KEYS[i][0], p));
  }
  return 1;
}
const STATS: [string, string][] = [
  ['3.4<em>x</em>', 'more reach, on average, in a brand’s first ninety days with us.'],
  ['+212<em>%</em>', 'average growth in followers across our last twelve launches.'],
  ['48', 'emerging brands launched since we opened the studio in 2019.'],
  ['<em>11</em>', 'because ten was never going to be loud enough.'],
];
roll.innerHTML = STATS.map(([n]) => `<span>${n}</span>`).join('');
cap.textContent = STATS[0][1];
let statIdx = 0, reached = 0, capTimer = 0;
let value = 0;
function setStat(i: number) {
  if (i === statIdx) return;
  statIdx = i;
  roll.style.transform = `translateY(${-i * 1.02}em)`;
  cap.classList.add('swap');
  clearTimeout(capTimer);
  capTimer = window.setTimeout(() => { cap.textContent = STATS[i][1]; cap.classList.remove('swap'); }, 380);
}

// ---------- work ----------
const hv = bars.map((b) => parseFloat(b.style.getPropertyValue('--h')) || 0.6);
const hBase = hv.slice();
const ciCache = bars.map(() => '');
let onBar = -1;
function openBar(i: number) {
  onBar = i;
  bars.forEach((b, j) => b.classList.toggle('on', j === i));
  eq.classList.toggle('has-on', i >= 0);
}
bars.forEach((b, i) => {
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') openBar(i); });
  b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && onBar === i) openBar(-1); });
  b.addEventListener('click', (e) => { if (onBar !== i) { e.preventDefault(); e.stopPropagation(); openBar(i); } }, true);
});

// ---------- nav ----------
$$('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
  if (a.closest('.bar-item')) return;
  e.preventDefault();
  const go = a.dataset.go;
  const to = go === 'top' ? 0 : go === 'dial' ? dialTop : go === 'work' ? workTop + VH * 0.4 : go === 'approach' ? apTop : ctTop;
  lenis.scrollTo(to, { duration: 2.4, easing: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) });
}));

// ---------- frame ----------
let last = performance.now(), time = 0, booted = false, idleAt = Infinity;
let heroHidden = false;
let theme = '';
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  lenis.raf(now);
  const y = lenis.scroll;
  mxS = mix(mxS, mxT, 1 - Math.exp(-dt * 3));
  myS = mix(myS, myT, 1 - Math.exp(-dt * 3));
  if (booted) reveal = Math.min(1, reveal + dt / 1.9);

  // 1. hero: recedes under the dial sheet
  const k = clamp(y / VH);
  const hide = y > VH * 1.05;
  if (hide !== heroHidden) { heroHidden = hide; hero.style.visibility = hide ? 'hidden' : ''; }
  if (!hide) {
    heroIn.style.transform = k > 0 ? `translate3d(0, ${(-k * 7).toFixed(3)}vh, 0) scale(${(1 - k * 0.06).toFixed(4)})` : '';
    heroDim.style.opacity = (k * 0.3).toFixed(3);
    bust.style.translate = `${(-mxS * 10).toFixed(1)}px ${(-myS * 6).toFixed(1)}px`;
    drawStream(dt, k);
  }

  // 2. dial
  if (y > dialTop - VH * 0.85 || (booted && time > idleAt)) loadDial();
  const dIn = y > dialTop - VH && y < dialTop + dialTravel;
  if (dIn) {
    const p = clamp((y - dialTop) / dialActive);
    const target = valueAt(p);
    value = mix(value, target, 1 - Math.exp(-dt * 9));
    const cover = clamp((y - (dialTop + dialActive)) / VH);
    dialDim.style.opacity = (cover * 0.5).toFixed(3);
    let r = 0;
    DETENTS.forEach((d) => { if (value >= d - 0.012) r++; });
    if (r !== reached) { reached = r; notches.forEach((n, i) => n.classList.toggle('on', i < r)); }
    setStat(Math.max(0, r - 1));
    if (dial && cover < 1) {
      dial.render({ value, turn: -p * Math.PI * 1.6 - time * 0.03, px: mxS, py: myS, enter: outCubic(clamp(1 - (dialTop - y) / VH)) });
    }
  }

  // 3. work: bars rise like a waveform as the sheet arrives
  const wIn = y > workTop - VH && y < workTop + workTravel + VH;
  if (wIn) {
    const A = 0.035 + 0.965 * outCubic(clamp((y - (workTop - VH * 0.6)) / (VH * 0.95)));
    for (let i = 0; i < bars.length; i++) {
      const tgt = onBar === i ? 1 : onBar >= 0 ? hBase[i] * 0.86 : hBase[i];
      hv[i] = mix(hv[i], tgt, 1 - Math.exp(-dt * 6));
      const breath = 1 + Math.sin(time * 1.5 + i * 1.7) * 0.022 * A * (onBar === i ? 0 : 1);
      const ci = ((1 - clamp(hv[i] * A * breath)) * 50).toFixed(2) + '%';
      if (ci !== ciCache[i]) { bars[i].style.setProperty('--ci', ci); ciCache[i] = ci; }
    }
  }

  // 4. a bone disc opens from the middle of the work screen; the approach follows in the same colour
  const q = clamp((y - (workTop + VH * 0.62)) / (VH * 0.74));
  if (wIn) {
    disc.style.transform = `scale(${(q <= 0 ? 0 : 0.002 + Math.pow(q, 1.6)).toFixed(4)})`;
    const Rmax = Math.hypot(W / 2, VH / 2) * 1.04;
    const R = Rmax * Math.pow(q, 1.6);
    burstSvg.style.opacity = q > 0 && q < 1 ? '1' : '0';
    if (q > 0 && q < 1) burst.forEach((c, j) => {
      c.setAttribute('r', (R + (26 + j * 44) * (0.5 + q)).toFixed(1));
      c.style.strokeWidth = `${(3 - j * 0.85).toFixed(2)}`;
      c.style.opacity = `${((1 - j * 0.28) * smooth(0, 0.06, q) * (1 - smooth(0.8, 1, q))).toFixed(3)}`;
    });
  }

  // the line draws down the page, its head kept a little below the middle of the screen
  if (y > apTop - VH && y < ctTop) {
    const head = y + VH * 0.62 - trackTop;
    const hy = clamp(head, 0, linePts.length ? linePts[linePts.length - 1][1] : 0);
    if (Math.abs(hy - lastHead) > 0.2 && linePts.length) {
      lastHead = hy;
      if (hy <= 0) ink.setAttribute('d', '');
      else {
        // points are evenly spaced in y: take every point above the head, then end exactly at the head
        const f = (hy / linePts[linePts.length - 1][1]) * (linePts.length - 1);
        const i0 = Math.floor(f), i1 = Math.min(linePts.length - 1, i0 + 1);
        const t = f - i0;
        const ex = mix(linePts[i0][0], linePts[i1][0], t), ey = mix(linePts[i0][1], linePts[i1][1], t);
        ink.setAttribute('d', `M${linePts[0][0].toFixed(1)} ${linePts[0][1].toFixed(1)}${segs.slice(1, i0 + 1).join('')}L${ex.toFixed(1)} ${ey.toFixed(1)}`);
      }
    }
    steps.forEach((li, i) => li.classList.toggle('on', head > nodeY[i] - 6));
  }

  // header colours
  const th = y > workTop - 30 && y < workTop + VH * 1.15 ? 'on-dark' : ctTop - y < 40 ? 'on-orange' : '';
  if (th !== theme) { bar.classList.remove('on-dark', 'on-orange'); if (th) bar.classList.add(th); theme = th; }

  requestAnimationFrame(frame);
}

// ---------- start ----------
let lastW = 0;
addEventListener('resize', () => {
  if (light && innerWidth === lastW) return; // phones: ignore the URL bar
  lastW = innerWidth;
  layout();
});
lastW = innerWidth;
// re-measure whenever the page's height changes (fonts, late styles), so scroll-linked parts never use stale positions
let roW = 0, roH = 0, roRaf = 0;
const mainEl = $('main');
new ResizeObserver(() => {
  if (mainEl.offsetHeight === roH && innerWidth === roW) return;
  roH = mainEl.offsetHeight; roW = innerWidth;
  cancelAnimationFrame(roRaf);
  roRaf = requestAnimationFrame(layout);
}).observe(mainEl);

// burst circles are centred in the screen
burstSvg.setAttribute('width', '100%');
burst.forEach((c) => { c.setAttribute('cx', '50%'); c.setAttribute('cy', '50%'); });

const go = () => {
  layout();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.body.classList.remove('boot');
    booted = true;
    idleAt = time + 2.2; // after the arrival has played
    setTimeout(() => { layout(); }, 1200);
  }));
};
layout();
requestAnimationFrame(frame);
const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
Promise.race([Promise.all([bustImg.decode().catch(() => {}), fonts]), new Promise((r) => setTimeout(r, 2000))]).then(go);

if (import.meta.hot) {
  // other sessions edit files in this repo; don't let their reloads reset this page
  import.meta.hot.on('vite:beforeFullReload', (p: { triggeredBy?: string }) =>
    p.triggeredBy && !p.triggeredBy.includes('/amplify/') ? new Promise(() => {}) : undefined);
}
