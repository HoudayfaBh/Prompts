import Lenis from 'lenis';
import { Strip, type Tile, type Pose } from './strip';
import { Frame } from './frame';
import { backs } from './faces';

// another session editing its own hero must not reload this page (shared dev server)
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]mono|public[\\/]mono)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/mono/');
  if (!mine) return new Promise<void>(() => {});
});

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}mono/`;
const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.max(innerWidth, innerHeight) < 1000 || phone;
const pic = (n: string) => `${base}${n}${small ? '-s' : ''}.webp`;

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out3 = (t: number) => 1 - Math.pow(1 - t, 3);
const outBack = (t: number) => { const c = 1.6; return t <= 0 ? 0 : 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const f3 = (n: number) => n.toFixed(3);

// ---------- the brand, read from the stylesheet so one place re-skins canvas and page alike ----------
const css = getComputedStyle(document.documentElement);
const v = (n: string) => css.getPropertyValue(n).trim();
const B = { ivory: v('--ivory'), paper: v('--paper'), butter: v('--butter'), indigo: v('--indigo'), ink: v('--ink'), peri: v('--peri') };

for (const img of $$<HTMLImageElement>('img[data-src]')) { img.decoding = 'async'; img.src = pic(img.dataset.src!); }

const load = (n: string) => new Promise<HTMLImageElement>((res, rej) => {
  const i = new Image();
  i.decoding = 'async';
  i.onload = () => i.decode().then(() => res(i), () => res(i));
  i.onerror = rej;
  i.src = pic(n);
});

// ---------- elements ----------
const stage = $('.stage'), work = $('.work'), proc = $('.process'), contact = $('.contact');
const hero = $('.hero'), heroSide = $('.hero-side');
const nav = $('.nav');
const mqTrack = $('.mq-track'), marquee = $('.marquee');
const prTitle = $$('.pr-title .ln > span'), prKick = $('.pr-head .kick'), prSteps = $('.pr-steps'), prStep = $$('.pr-step');
const wItems = $$('.w-item'), wN = $$('.w-n b'), wBars = $$('.w-bars i');
const pSteps = $$('.p-step');
const poster = $('.poster.v0'), v1 = $('.poster.v1'), v2 = $('.poster.v2');
const gls = $$('.gl', poster), dot = $('.dot', poster), shs = $$('.sh', poster);
const pimg = $('.win img', poster), ptl = $$('.pt .ln > span', poster), pcap = $('.pc', poster);
const cTitle = $$('.c-title .ln > span'), wordmark = $('.wordmark');

// marquee: two runs so it can loop
mqTrack.append(mqTrack.firstElementChild!.cloneNode(true));

// ---------- canvases ----------
const strip = new Strip($<HTMLCanvasElement>('canvas.strip'), { phone, page: B.ivory, ink: B.ink });
const frame = new Frame($<HTMLCanvasElement>('canvas.frame'), { phone, bg: B.indigo, accent: B.butter, paper: B.paper });

// seams: the next section's colour rises as a row of arches, the middle ones first (one origin, every seam)
class Seam {
  cv: HTMLCanvasElement; ctx: CanvasRenderingContext2D;
  cols = 8; cell = 100; w = 0; h = 0; last = -1;
  constructor(public sec: HTMLElement, public color: string) {
    this.cv = $<HTMLCanvasElement>('canvas.seam', sec);
    this.ctx = this.cv.getContext('2d')!;
  }
  layout(vw: number, vh: number) {
    this.cols = phone || vw < 760 ? 4 : 8;
    this.cell = vw / this.cols;
    this.h = Math.round(vh * 0.62);
    const dpr = Math.min(devicePixelRatio, 2);
    this.w = vw;
    this.cv.width = Math.round(vw * dpr);
    this.cv.height = Math.round(this.h * dpr);
    this.cv.style.height = `${this.h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.last = -1;
  }
  draw(top: number, vh: number) {
    // top: the section's top edge on screen; 0 as it enters at the bottom, 1 once it is 25% from the top
    const base = clamp((vh - top) / (vh * 0.75), 0, 1.3);
    const q = Math.round(base * 1200);
    if (q === this.last) return;
    this.last = q;
    const { ctx, cell, cols, h } = this;
    ctx.clearRect(0, 0, this.w, h);
    ctx.fillStyle = this.color;
    const r = cell / 2;
    for (let c = 0; c < cols; c++) {
      const d = Math.abs(c + 0.5 - cols / 2) / (cols / 2); // 0 in the middle, 1 at the edges
      const g = io(clamp(base * 1.45 - d * 0.42));
      if (g <= 0) continue;
      const top = h - g * (h + r * 1.02); // the arch's crown rises past the band so the band ends solid
      const x = c * cell;
      ctx.beginPath();
      ctx.moveTo(x - 0.5, h + 1);
      ctx.lineTo(x - 0.5, top + r);
      ctx.arc(x + r, top + r, r + 0.5, Math.PI, 0);
      ctx.lineTo(x + cell + 0.5, h + 1);
      ctx.closePath();
      ctx.fill();
    }
  }
}
const seams = [new Seam(work, B.indigo), new Seam(proc, B.ivory), new Seam(contact, B.butter)];

// ---------- the hero frieze: six columns of two tiles ----------
// shape: 0 none · 1 circle · 2 quarter · 3 half disc · 4 arch · 5 diagonal · 6 ring ; rot in quarter turns
const P: Record<string, HTMLImageElement> = {};
// every shape changes under a quarter turn, so each tile visibly answers the cursor; photos keep upright, only their mask turns
const frieze = (): [Tile, Tile][] => [
  [{ bg: B.butter, fg: B.indigo, shape: 4, rot: 0, photo: P.f1 }, { bg: B.paper, fg: B.indigo, shape: 2, rot: 0 }],
  [{ bg: B.indigo, fg: B.butter, shape: 7, rot: 0 }, { bg: B.paper, fg: B.indigo, shape: 2, rot: 2, photo: P.f3 }],
  [{ bg: B.paper, fg: B.indigo, shape: 3, rot: 2 }, { bg: B.indigo, fg: B.butter, shape: 2, rot: 1 }],
  [{ bg: B.indigo, fg: B.indigo, shape: 3, rot: 0, photo: P.f2 }, { bg: B.butter, fg: B.indigo, shape: 4, rot: 0 }],
  [{ bg: B.indigo, fg: B.peri, shape: 2, rot: 3 }, { bg: B.paper, fg: B.indigo, shape: 7, rot: 1, photo: P.f4 }],
  [{ bg: B.butter, fg: B.indigo, shape: 3, rot: 1 }, { bg: B.indigo, fg: B.butter, shape: 5, rot: 3 }],
];

// ---------- timelines, in screen heights of scroll ----------
// stage (hero + practice)
const A0 = 0.04, A1 = 1.1;       // the frieze lifts, turns over and folds
const HOLD = 0.42, TR = 0.5;     // each spread rests open, then the next one opens
const E0 = A1 + 2 * (HOLD + TR) + HOLD; // the leporello closes
const END = E0 + 0.5;
const focus = (r: number) => {
  let t = r - (A1 + HOLD);
  if (t <= 0) return 0;
  if (t < TR) return io(t / TR);
  t -= TR + HOLD;
  if (t <= 0) return 1;
  if (t < TR) return 1 + io(t / TR);
  return 2;
};
// work
const W0 = 0.3, WH = 0.5, WT = 0.7, NW = 5;
const WEND = W0 + (NW - 1) * (WT + WH) - WH + 0.55;
const workP = (r: number) => {
  let t = r - W0;
  for (let k = 0; k < NW - 1; k++) {
    if (t < WT) return k + clamp(t / WT);
    t -= WT;
    if (t < WH) return k + 1;
    t -= WH;
  }
  return NW - 1;
};
// process
const PS = [0, 0.95, 1.9, 2.85], PB = 0.7;
const PEND = PS[3] + PB + 0.55;

// ---------- layout ----------
let vw = innerWidth, vh = innerHeight;
let stageTop = 0, workTop = 0, workH = 0, procTop = 0, contactTop = 0;
let friezeTop = 0, s0 = 1, s1 = 1, k1 = 0;
let mqW = 1;
function layout() {
  // the pinned screens keep the height a phone has with its address bar showing: draw the pictures for that height
  vw = document.documentElement.clientWidth; vh = $('.pin', stage).clientHeight;
  stage.style.height = `${(END + 1) * vh}px`;
  work.style.height = `${(WEND + 1) * vh}px`;
  proc.style.height = `${(PEND + 1) * vh}px`;
  const top = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;
  stageTop = top(stage); workTop = top(work); workH = work.offsetHeight; procTop = top(proc); contactTop = top(contact);
  strip.resize(vw, vh);
  frame.resize(vw, vh);
  for (const s of seams) s.layout(vw, vh);
  // the frieze sits under the headline and may bleed off the bottom on short screens
  const sideBottom = heroSide.getBoundingClientRect().bottom - (hero.getBoundingClientRect().top);
  if (phone || vw < 760) { s0 = Math.min(vw / 1.9, (vh - sideBottom - 30) / 2); friezeTop = Math.max(sideBottom + 30, vh - 2 * s0 + 24); }
  else { s0 = vw / 6; friezeTop = Math.max(vh * 0.47, sideBottom + 34); }
  // the open leporello fits the gap between the practice title and its steps, on any screen
  const head = $('.pr-head'), steps = prSteps;
  const tb = head.offsetTop + head.offsetHeight;
  const stepH = Math.max(...prStep.map((el) => el.offsetHeight));
  const st = steps.offsetTop + steps.offsetHeight - stepH;
  s1 = Math.min(vw * (phone || vw < 760 ? 0.19 : 0.12), (st - tb - 30) / 2.3);
  k1 = vh / 2 - (tb + st) / 2;
  mqW = (mqTrack.firstElementChild as HTMLElement).offsetWidth;
  // the wordmark fills the width exactly
  wordmark.style.fontSize = '20vw';
  const ww = wordmark.scrollWidth, cw = contact.clientWidth - 2 * parseFloat(getComputedStyle(contact).paddingLeft);
  wordmark.style.fontSize = `${(20 * cw) / ww}vw`;
}

// ---------- pointer ----------
let mx = vw / 2, my = vh / 2, hasPointer = false;
let lean = { x: 0, y: 0 };
addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; hasPointer = e.pointerType === 'mouse'; }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { hasPointer = false; });

// ---------- smooth scroll ----------
const lenis = phone || still ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, autoRaf: false });
const targets: Record<string, () => number> = {
  '#top': () => 0,
  '#practice': () => stageTop + (A1 + 0.05) * vh,
  '#work': () => workTop,
  '#process': () => procTop,
  '#contact': () => contactTop,
};
for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) {
  a.addEventListener('click', (e) => {
    const t = targets[a.getAttribute('href')!];
    if (!t) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(t(), { duration: 2.4, easing: (x) => 1 - Math.pow(1 - x, 4) });
    else scrollTo({ top: t(), behavior: still ? 'auto' : 'smooth' });
  });
}

// ---------- write helpers: only touch the DOM when a value changes ----------
const memo = new WeakMap<HTMLElement, string>();
const set = (el: HTMLElement, tr: string) => { if (memo.get(el) !== tr) { memo.set(el, tr); el.style.transform = tr; } };
const memoO = new WeakMap<HTMLElement, string>();
const op = (el: HTMLElement, o: number) => { const s = o.toFixed(3); if (memoO.get(el) !== s) { memoO.set(el, s); el.style.opacity = s; } };
const memoV = new WeakMap<HTMLElement, string>();
const cssv = (el: HTMLElement, k: string, x: number) => { const s = x.toFixed(3); if (memoV.get(el) !== s) { memoV.set(el, s); el.style.setProperty(k, s); } };
const cls = (el: HTMLElement, c: string, on: boolean) => { if (el.classList.contains(c) !== on) el.classList.toggle(c, on); };

// ---------- the loop ----------
let ready = false, t0 = 0, last = performance.now(), mqX = 0, lastY = 0;
const pose: Pose = { x: 0, y: 0, s: 1, psi: 0, phi: Math.PI, beta: [0, 0, 0], lift: 0, shadow: 0 };

function frameLoop(now: number) {
  requestAnimationFrame(frameLoop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  lenis?.raf(now);
  const y = lenis ? lenis.scroll : scrollY;
  const vel = y - lastY; lastY = y;
  const time = now / 1000;

  // ----- stage: hero + practice -----
  const r = (y - stageTop) / vh;
  const stageOn = r < END + 1.05;
  if (stageOn) {
    const e = io(seg(r, A0, A1 * 0.92));
    const ep = io(seg(r, A0 + 0.1, A1));
    const g = io(seg(r, A0 + 0.04, A1 * 0.95));
    const f = focus(r);
    const c = io(seg(r, E0, END));
    const ky = vh / 2 - (friezeTop + s0);
    lean.x += ((hasPointer ? (mx / vw - 0.5) : 0) - lean.x) * (1 - Math.exp(-dt * 3));
    lean.y += ((hasPointer ? (my / vh - 0.5) : 0) - lean.y) * (1 - Math.exp(-dt * 3));
    const lw = ep * (1 - c * 0.6);
    pose.x = 0;
    pose.y = lerp(ky, k1, e);
    pose.s = lerp(s0, s1, io(seg(r, A0, A1 * 0.85))) * lerp(1, 0.94, c);
    // tumble forward about x; swing a little about y on the way, then turn towards the open spread
    pose.phi = Math.PI * (1 - ep) - 0.1 * ep + lean.y * 0.12 * lw;
    pose.psi = Math.sin(ep * Math.PI) * 0.35 + (1 - f) * 0.22 * ep * (1 - c) + lean.x * 0.22 * lw;
    const B0 = 0.95, BF = 0.1, BC = 0.95; // at the end the open spread folds back into the standing zigzag
    for (let k = 0; k < 3; k++) {
      const w = io(clamp(1 - Math.abs(f - k)));
      pose.beta[k] = lerp(g * lerp(B0, BF, w), BC, c);
    }
    pose.lift = seg(r, A1 - 0.1, A1 + 0.1) * (1 - c);
    pose.shadow = 0.075 * seg(r, A0 + 0.35, A1) * (1 - c * 0.7);
    strip.bloom = ready ? clamp((now - t0) / 1000 / 1.25) : 0;
    strip.pointer(mx, my, hasPointer && !phone && r < END);
    strip.update(pose, dt, time);
    strip.render();

    // hero copy leaves at scroll speed
    set(hero, `translate3d(0,${f3(-Math.min(r, 1.3) * vh)}px,0)`);
    // marquee rises in behind the strip and keeps running sideways
    const mrise = 1 - io(seg(r, A0 + 0.2, A1));
    mqX -= (dt * 55 + Math.abs(vel) * 0.35) * (still ? 0 : 1);
    if (mqX < -mqW) mqX += mqW;
    set(mqTrack, `translate3d(${f3(mqX)}px,0,0)`);
    set(marquee, `translate3d(0,${f3(mrise * vh * 0.62)}px,0)`);
    // practice: title rises line by line, the three steps follow the open spread
    prTitle.forEach((el, i) => set(el, `translate3d(0,${f3((1 - io(seg(r, A1 * 0.55 + i * 0.07, A1 * 0.95 + i * 0.07))) * 175)}%,0)`));
    const ke = io(seg(r, A1 * 0.5, A1 * 0.85));
    set(prKick, `translate3d(0,${f3((1 - ke) * 24)}px,0)`); op(prKick, ke);
    const se = io(seg(r, A1 * 0.75, A1 + 0.05));
    set(prSteps, `translate3d(0,${f3((1 - se) * 70)}px,0)`);
    op(prSteps, se);
    const fi = Math.round(f);
    prStep.forEach((el, k) => {
      cls(el, 'on', k === fi);
      // the line over each step fills while its spread is open
      const a = A1 + k * (HOLD + TR);
      cssv(el, '--p', k < fi ? 1 : k > fi ? 0 : seg(r, a - (k ? TR : 0.3), a + HOLD));
    });
  }

  // ----- work -----
  const rw = (y - workTop) / vh;
  const workOn = rw > -1.1 && rw < WEND + 1.05;
  if (workOn) {
    const Pw = workP(rw);
    frame.pointer(mx, my);
    frame.update(Pw, dt);
    frame.render();
    wItems.forEach((it, i) => {
      const a = clamp(Pw - i, -1, 1);
      const parts = it.children;
      const els = [parts[0], ...parts[1].querySelectorAll('.ln > span'), parts[2]] as HTMLElement[];
      els.forEach((el, j) => {
        const m = 1.6 + 0.16 * (a < 0 ? j : 3 - j);
        const vv = clamp(a * m, -1, 1);
        if (j === 0 || j === 3) { set(el, `translate3d(0,${f3(-vv * 44)}px,0)`); op(el, 1 - Math.abs(vv)); }
        else set(el, `translate3d(0,${f3(-vv * 175)}%,0)`);
      });
    });
    wN.forEach((el) => set(el, `translate3d(0,${f3(-io(Pw - Math.floor(Pw)) * 100 - Math.floor(Pw) * 100)}%,0)`));
    wBars.forEach((el, k) => cssv(el, '--p', clamp(Pw - k + 1)));
    $('canvas.frame').style.cursor = frame.over ? 'pointer' : '';
  }
  cls(nav, 'dark', y + 38 >= workTop && y + 38 < workTop + workH);

  // ----- process -----
  const rp = (y - procTop) / vh;
  if (rp > -1.1 && rp < PEND + 1.05) {
    let act = 0;
    PS.forEach((s, k) => { if (rp >= s - 0.3) act = k; });
    pSteps.forEach((el, k) => {
      cls(el, 'on', k === act);
      cssv(el, '--p', k < act ? 1 : k > act ? 0 : seg(rp, PS[k] - 0.3, (PS[k + 1] ?? PEND) - 0.3));
    });
    // 1 · listen: the grid is drawn, one idea lands
    gls.forEach((el, j) => {
      const g = out3(seg(rp, -0.15 + j * 0.07, 0.4 + j * 0.07));
      set(el, el.classList.contains('gx') ? `scaleY(${f3(g)})` : `scaleX(${f3(g)})`);
    });
    cssv(dot, '--s', outBack(seg(rp, 0.2, 0.7)));
    // 2 · define: shapes bloom from their corners
    const order = [0, 2, 1, 3];
    shs.forEach((el, j) => set(el, `scale(${f3(out3(seg(rp, PS[1] - 0.1 + order[j] * 0.1, PS[1] + 0.4 + order[j] * 0.1)))})`));
    // 3 · make: the photograph rises into its arch, the title sets
    const e3 = io(seg(rp, PS[2] - 0.1, PS[2] + 0.55));
    set(pimg, `translate3d(0,${f3((1 - e3) * 118)}%,0) scale(${f3(1.18 - 0.18 * e3)})`);
    ptl.forEach((el, j) => set(el, `translate3d(0,${f3((1 - io(seg(rp, PS[2] + 0.15 + j * 0.08, PS[2] + 0.6 + j * 0.08))) * 175)}%,0)`));
    op(pcap, seg(rp, PS[2] + 0.4, PS[2] + 0.7));
    // 4 · launch: the grid lifts away and the run is printed in its other colourways
    const e4 = io(seg(rp, PS[3] - 0.1, PS[3] + 0.6));
    gls.forEach((el) => op(el, 1 - e4));
    set(poster, `translate3d(0,${f3(-e4 * 10)}px,0) rotate(${f3(-1.2 * e4)}deg)`);
    const spread = phone || vw < 760 ? 22 : 33;
    set(v1, `translate3d(${f3(-e4 * spread)}%,${f3(e4 * 3)}%,0) rotate(${f3(-7 * e4)}deg) scale(${f3(0.94 + 0.02 * e4)})`);
    set(v2, `translate3d(${f3(e4 * spread)}%,${f3(e4 * 4)}%,0) rotate(${f3(6 * e4)}deg) scale(${f3(0.94 + 0.02 * e4)})`);
  }

  // ----- seams -----
  seams.forEach((s) => {
    const top = (s.sec === work ? workTop : s.sec === proc ? procTop : contactTop) - y;
    if (top < vh * 1.6 && top > -vh * 0.6) s.draw(top, vh);
  });

  // ----- contact -----
  const rc = (y - contactTop) / vh;
  if (rc > -1.2) cTitle.forEach((el, i) => set(el, `translate3d(0,${f3((1 - io(seg(rc, -0.75 + i * 0.07, -0.3 + i * 0.07))) * 175)}%,0)`));
}

// ---------- start ----------
let laid = false;
const relayout = () => { laid = false; requestAnimationFrame(() => { if (!laid) { laid = true; layout(); } }); };
addEventListener('resize', relayout);
new ResizeObserver(relayout).observe($('main'));

async function start() {
  layout();
  requestAnimationFrame(frameLoop);
  const names = ['f1', 'f2', 'f3', 'f4', 'b2', 'b3', 'w4', 'w1', 'w2', 'w3', 'w5'];
  const fonts = Promise.all([
    document.fonts.load('800 100px "Gabarito Variable"'),
    document.fonts.load('500 30px "Gabarito Variable"'),
    document.fonts.load('italic 900 100px "Bodoni Moda Variable"'),
  ]).catch(() => {});
  const imgs = await Promise.all(names.map((n) => load(n).then((im) => { P[n] = im; }).catch(() => {})));
  await fonts; void imgs;
  strip.setFront(frieze());
  strip.setBacks(backs(B, P));
  frame.setPictures([P.w1, P.w2, P.w3, P.w4, P.w5]);
  // warm both canvases once so the first scroll does not compile anything
  // upload every texture now (first-use uploads cost 100 ms+ mid-scroll) and compile both programs
  strip.warm(); frame.warm();
  strip.render(); frame.update(0, 0.016); frame.render();
  layout();
  ready = true; t0 = performance.now();
  document.body.classList.remove('boot');
  $$('.hero .ln > span').forEach((el, i) => el.style.setProperty('--i', String(i)));
}
start();
