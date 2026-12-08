import Lenis from 'lenis';
import * as THREE from 'three';
import { Tiles, type ClusterDef } from './tiles';
import { Ramp } from './ramp';

// another session editing its own hero must not reload this page (shared dev server)
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]momentum|public[\\/]momentum)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/momentum/');
  if (!mine) return new Promise<void>(() => {});
});

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}momentum/`;
const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.max(innerWidth, innerHeight) < 1000 || phone;
const pic = (n: string) => `${base}${n}${small ? '-s' : ''}.webp`;

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out3 = (t: number) => 1 - Math.pow(1 - t, 3);
const fx = (n: number) => n.toFixed(2);

for (const img of $$<HTMLImageElement>('img[data-src]')) { img.src = pic(img.dataset.src!); img.decoding = 'async'; }

const load = (n: string) => new Promise<HTMLImageElement>((res, rej) => {
  const i = new Image();
  i.decoding = 'async';
  i.onload = () => i.decode().then(() => res(i), () => res(i));
  i.onerror = rej;
  i.src = pic(n);
});

// ---------- renderer: one canvas for the tiles (hero + talent) and the half-pipe (process) ----------
const canvas = $<HTMLCanvasElement>('canvas.gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 2));
renderer.setClearColor('#eef2ec');
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;

const tiles = new Tiles(renderer, { phone, still });
const ramp = new Ramp(renderer, phone);

// ---------- timelines, in screen heights of scroll ----------
// The camera position is counted in STEPs (tiles.ts). The hero sits at 0, then an empty stretch of paper
// where the statement has the screen to itself, then the four talent clusters one STEP apart.
const U = [0, 2, 3, 4, 5];
const H0 = 0.12;    // the hero rests a moment before it starts to move
const LEAVE = 1.0;  // the hero comes apart and leaves
const REST = 0.8;   // empty paper: only the statement
const ARRIVE = 0.95; // the first cluster arrives and lines up
const TR = 1.05;    // one camera move between clusters
const HOLD = 0.3;   // a rest on each lined-up portrait
const N = 4;        // talent clusters after the hero
const KEYS: [number, number][] = [[0, 0], [H0, 0]];
const ALIGN = [0];
{
  let r = H0;
  r += LEAVE; KEYS.push([r, 1]);
  r += REST; KEYS.push([r, 1]);
  r += ARRIVE; KEYS.push([r, U[1]]); ALIGN.push(r);
  for (let k = 2; k <= N; k++) { r += HOLD; KEYS.push([r, U[k - 1]]); r += TR; KEYS.push([r, U[k]]); ALIGN.push(r); }
}
const REST_A = H0 + LEAVE, REST_B = REST_A + REST; // the statement's own screen
const align = (k: number) => ALIGN[k]; // scroll at which cluster k lines up (k >= 1)
const TEND = align(N) + 0.45; // the pin holds until here, then "moves" rises

function talentU(r: number) {
  for (let i = 1; i < KEYS.length; i++) {
    const [ra, ua] = KEYS[i - 1], [rb, ub] = KEYS[i];
    if (r < rb) {
      if (ua === ub) return ua;
      const t = seg(r, ra, rb);
      // the first cluster sets off straight after the statement's rest, so no empty screen lingers
      const e = i === 4 ? 0.5 * io(t) + 0.5 * (1 - (1 - t) * (1 - t)) : io(t);
      return ua + (ub - ua) * e;
    }
  }
  return U[N] + Math.max(0, r - TEND) * 0.4; // keeps drifting down (so up on screen) while "moves" rises
}

// process: the ball rolls on continuously with the scroll; a coral line runs across the four steps
const PH0 = 0.2, PRUN = 2.9;
const PEND = PH0 + PRUN + 0.35;

// ---------- layout ----------
let W = innerWidth, H = innerHeight;
const talentEl = $('.talent');
const movesEl = $('.moves');
const processEl = $('.process');
const contactEl = $('.contact');
const pPin = $('.p-pin');
const pos = { talent: 0, moves: 0, movesEnd: 0, process: 0, processEnd: 0, contact: 0 };

function layout() {
  W = innerWidth; H = innerHeight;
  renderer.setSize(W, H, false);
  tiles.resize(W, H);
  ramp.resize(W, H);
  talentEl.style.height = `${TEND * H}px`;
  processEl.style.height = `${(PEND + 1) * H}px`;
  const top = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;
  pos.talent = top(talentEl);
  pos.moves = top(movesEl);
  pos.movesEnd = pos.moves + movesEl.offsetHeight;
  pos.process = top(processEl);
  pos.processEnd = pos.process + processEl.offsetHeight;
  pos.contact = top(contactEl);
}
let layoutQueued = false;
const queueLayout = () => { if (!layoutQueued) { layoutQueued = true; requestAnimationFrame(() => { layoutQueued = false; layout(); }); } };
addEventListener('resize', queueLayout);
new ResizeObserver(queueLayout).observe($('main'));

// ---------- smooth scroll ----------
const lenis = phone || still ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, autoRaf: false });
for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href')!;
    let target = id === '#top' ? 0 : ($(id)?.getBoundingClientRect().top ?? 0) + scrollY;
    if (id === '#talent') target = align(1) * H; // straight to the first lined-up portrait
    if (id === '#process') target = pos.process;
    e.preventDefault();
    if (lenis) lenis.scrollTo(target, { duration: 2.4, easing: (t) => 1 - Math.pow(1 - t, 4) });
    else scrollTo({ top: target, behavior: 'smooth' });
  });
}

// ---------- pointer ----------
let mx = 0, my = 0, pmx = 0, pmy = 0, pvx = 0, pvy = 0, havePointer = false;
let cx = W / 2, cy = H / 2; // raw pointer px
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  cx = e.clientX; cy = e.clientY;
  mx = (e.clientX / W) * 2 - 1;
  my = (e.clientY / H) * 2 - 1;
  havePointer = true;
}, { passive: true });

// ---------- talent DOM ----------
const items = $$('.t-item');
const itemParts = items.map((el) => ({
  lines: $$('.ln > span', el),
  fades: [$('.t-tag', el), $('.t-line', el), $('.t-stat', el)],
}));
const stateEl = $('.t-state');
const stateLines = $$('.t-state .ln > span');
const countBs = $$('.t-n b');
let lastCount = -1;

function talentDom(r: number) {
  talentEl.classList.toggle('on', r > REST_B - 0.1 && r < TEND + 0.6);
  // the statement, while the hero comes apart
  // held in the middle of the screen while the pin itself is still rising with the page
  stateEl.style.transform = `translate3d(0, calc(-50% - ${fx(Math.max(0, 1 - r) * H)}px), 0)`;
  stateLines.forEach((s, j) => {
    const a = out3(seg(r, 0.5 + j * 0.07, 0.86 + j * 0.07));
    const b = io(seg(r, REST_B + 0.1 + j * 0.05, REST_B + 0.34 + j * 0.05));
    s.style.transform = `translate3d(0, ${fx((1 - a) * 135 - b * 135)}%, 0)`;
  });
  let cur = 0;
  items.forEach((el, i) => {
    const k = i + 1;
    const at = align(k);
    const inA = at - 0.26, inB = at + 0.02;
    const outA = at + HOLD + 0.04, outB = at + HOLD + 0.34;
    const last = k === N;
    const parts = itemParts[i];
    parts.lines.forEach((s, j) => {
      const a = out3(seg(r, inA + j * 0.05, inB + j * 0.05));
      const b = last ? 0 : io(seg(r, outA + j * 0.04, outB + j * 0.04));
      s.style.transform = `translate3d(0, ${fx((1 - a) * 135 - b * 135)}%, 0)`;
    });
    parts.fades.forEach((f, j) => {
      const a = out3(seg(r, inA + 0.04 + j * 0.04, inB + j * 0.04));
      const b = last ? 0 : io(seg(r, outA + j * 0.03, outB - 0.06 + j * 0.03));
      f.style.opacity = fx(a * (1 - b));
      f.style.transform = `translate3d(0, ${fx((1 - a) * 26 - b * 26)}px, 0)`;
    });
    el.classList.toggle('cur', r > inA && (last || r < outB));
    if (r > at - 0.6) cur = i;
  });
  if (cur !== lastCount) {
    lastCount = cur;
    countBs.forEach((b) => { b.style.transform = `translateY(${-cur * 100}%)`; });
  }
}

// ---------- section edges that bulge with the speed of the scroll ----------
const lips = $$<SVGPathElement>('.lip path');
let bulge = 0, bulgeV = 0, lastBulge = -1;
function lipsFrame(v: number) {
  // v: px per frame, positive scrolling down. The rising edge leads in the middle.
  const target = clamp(Math.abs(v) / (v > 0 ? 70 : 120), 0, v > 0 ? 0.9 : 0.5);
  bulgeV += (target - bulge) * 0.09;
  bulgeV *= 0.72;
  bulge = clamp(bulge + bulgeV, 0, 1);
  if (Math.abs(bulge - lastBulge) < 0.002) return;
  lastBulge = bulge;
  const c = fx(100 - 200 * bulge);
  const d = `M0 100 Q500 ${c} 1000 100 Z`;
  for (const p of lips) p.setAttribute('d', d);
}

// ---------- recent moves: a portrait card that swings with the cursor ----------
const card = $('.mv-card');
const track = $('.mv-track');
const list = $('.mv-list');
let cardShow = 0, cardShowT = 0, cardX = W / 2, cardY = H / 2, cardR = 0, cardVX = 0;
if (!phone) {
  for (const row of $$('.mv-row')) {
    row.addEventListener('pointerenter', () => {
      const i = +row.dataset.i!;
      if (cardShow < 0.05) { track.style.transition = 'none'; cardX = cx; cardY = cy; }
      track.style.transform = `translate3d(0, ${-i * 100}%, 0)`;
      void track.offsetWidth;
      track.style.transition = 'transform .75s cubic-bezier(.22,1,.36,1)';
      cardShowT = 1;
    });
  }
  list.addEventListener('pointerleave', () => { cardShowT = 0; });
}
function cardFrame() {
  if (phone) return;
  cardShow += (cardShowT - cardShow) * 0.12;
  if (cardShow < 0.003 && cardShowT === 0) { if (card.style.opacity !== '0') card.style.opacity = '0'; return; }
  const nx = cardX + (cx - cardX) * 0.14;
  const ny = cardY + (cy - cardY) * 0.14;
  cardVX += ((nx - cardX) - cardVX) * 0.3;
  cardX = nx; cardY = ny;
  cardR += (clamp(cardVX * 0.55, -14, 14) - cardR) * 0.14;
  card.style.opacity = fx(clamp(cardShow * 1.4));
  card.style.transform = `translate3d(${fx(cardX + 28)}px, ${fx(cardY - 160)}px, 0) rotate(${fx(cardR)}deg) scale(${fx(0.72 + 0.28 * cardShow)})`;
}

// ---------- process ----------
const steps = $$('.p-step');
const stepsEl = $('.p-steps');
const barFill = $('.p-bar i');
const barHead = $('.p-bar b');
let lastStep = -1;

// ---------- contact wordmark: letters widen with the speed of the scroll ----------
const word = $('.c-word');
const letterEls = [...'momentum'].map((ch) => { const s = document.createElement('span'); s.textContent = ch; word.append(s); return s; });
const stretch = letterEls.map(() => ({ v: 0, x: 0 }));
let lastStretch = '';
function wordFrame(v: number, near: boolean) {
  if (!near) return;
  const target = clamp(Math.abs(v) / 40, 0, 1);
  let key = '';
  stretch.forEach((s, i) => {
    const lag = 0.16 - i * 0.012; // each letter follows a little later, so a wave runs through the word
    s.v += (target - s.x) * lag;
    s.v *= 0.74;
    s.x = clamp(s.x + s.v, -0.15, 1.1);
    key += s.x.toFixed(3);
  });
  if (key === lastStretch) return;
  lastStretch = key;
  letterEls.forEach((el, i) => { el.style.fontStretch = `${fx(92 + 22 * stretch[i].x)}%`; el.style.fontWeight = String(Math.round(800 + 100 * stretch[i].x)); });
}

// ---------- reveals ----------
const io2 = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io2.unobserve(e.target); }
}, { rootMargin: '0px 0px -12% 0px' });
for (const el of $$('.mv-title, .p-title, .contact, .c-title')) io2.observe(el);
$$('.mv-row').forEach((row, i) => { row.style.transitionDelay = `${(i % 6) * 0.06}s`; io2.observe(row); });

// ---------- nav colour ----------
const nav = $('.nav');
let navLight = false;

// ---------- clusters ----------
const SH = (kind: 'arch' | 'circle', y: number, w: number, h: number) => ({ kind, col: '#bff0dd', x: 0, y, w, h, depth: [1.55, 2.0] as [number, number], rows: phone ? 4 : 6, cols: phone ? 3 : 5 });
const defs: { img: string; word?: string; shapes: ClusterDef['shapes'] }[] = [
  { img: 'hero', shapes: [
    { kind: 'arch', col: '#bff0dd', x: 0.03, y: 0.43, w: 0.6, h: 0.86, depth: [1.3, 1.75], rows: phone ? 5 : 7, cols: phone ? 3 : 5 },
    { kind: 'circle', col: '#ff6a4d', x: -0.14, y: 0.7, w: 0.066, h: 0.066, depth: [0.62, 0.62], rows: 1, cols: 1 },
  ] },
  { img: 't-design', word: 'DESIGN', shapes: [SH('circle', 0.6, 0.66, 0.66)] },
  { img: 't-build', word: 'CODE', shapes: [SH('arch', 0.43, 0.58, 0.86)] },
  { img: 't-motion', word: 'MOTION', shapes: [SH('circle', 0.62, 0.62, 0.62)] },
  { img: 't-brand', word: 'STORY', shapes: [SH('arch', 0.43, 0.62, 0.86)] },
];

// ---------- frame ----------
let introStart = 0;
let lastY = scrollY;
let vel = 0;
let camOX = 0, camOY = 0;
let started = false;
const clock = performance.now();

function frame(now: number) {
  requestAnimationFrame(frame);
  lenis?.raf(now);
  const y = lenis ? lenis.scroll : scrollY;
  const dy = y - lastY;
  lastY = y;
  vel += (dy - vel) * 0.35;
  const t = (now - clock) / 1000;

  // the opening: the camera arrives from above, so the tiles rise into line
  let introOff = 0;
  if (started) {
    const it = still ? 1 : clamp((now - introStart) / 1600);
    tiles.intro = it;
    introOff = -0.5 * Math.pow(1 - it, 3);
  }

  const r = y / H;
  const p = talentU(r) + introOff;

  // pointer momentum: a quick move shifts the camera for a moment, then everything settles back into line
  if (havePointer && !phone) {
    pvx += ((mx - pmx) - pvx) * 0.25;
    pvy += ((my - pmy) - pvy) * 0.25;
    pmx = mx; pmy = my;
    camOX += (clamp(pvx * 26, -1.4, 1.4) - camOX) * 0.07;
    camOY += (clamp(-pvy * 18, -1, 1) - camOY) * 0.07;
  }

  const talentOn = y < pos.moves + 2; // until "moves" covers the screen
  const procTop = pos.process - y;
  const procOn = procTop < H && procTop + processEl.offsetHeight > 0;
  renderer.setScissorTest(false);
  if (talentOn && tiles.clusters.length) {
    renderer.setViewport(0, 0, W, H);
    tiles.update(p, camOX, camOY, t);
    renderer.render(tiles.scene, tiles.camera);
  }
  if (procOn) {
    const pinTop = pPin.getBoundingClientRect().top;
    const y0 = Math.max(0, pinTop), y1 = Math.min(H, pinTop + H);
    if (y1 > y0) {
      const prog = seg((y - pos.process) / H, PH0, PH0 + PRUN);
      ramp.update(prog * ramp.stops[3], phone ? 0 : mx, phone ? 0 : my);
      renderer.setScissorTest(true);
      renderer.setScissor(0, H - y1, W, y1 - y0);
      renderer.setViewport(0, H - (pinTop + H), W, H);
      renderer.render(ramp.scene, ramp.camera);
      renderer.setScissorTest(false);
      stepsEl.style.transform = `translate3d(0, ${fx(ramp.faceY(H))}px, 0)`;
      barFill.style.transform = `scaleX(${prog.toFixed(4)})`;
      barHead.style.left = `${(prog * 100).toFixed(3)}%`;
      const s = Math.min(3, Math.floor(prog * 4 + 0.02));
      if (s !== lastStep) { lastStep = s; steps.forEach((el, i) => { el.classList.toggle('on', i === s); el.classList.toggle('done', i < s); }); }
    }
  }

  talentDom(r);
  lipsFrame(vel);
  cardFrame();
  wordFrame(vel, y + H > pos.contact);

  const light = y + 40 > pos.moves && y + 40 < pos.movesEnd;
  if (light !== navLight) { navLight = light; nav.classList.toggle('light', light); }
}

async function start() {
  try { await document.fonts.load('italic 800 expanded 100px "Anybody Variable"'); } catch { /* falls back */ }
  await document.fonts.ready;
  const heroImg = await load('hero');
  tiles.add({ img: heroImg, shapes: defs[0].shapes }, U[0]);
  layout();
  renderer.compile(tiles.scene, tiles.camera);
  document.body.classList.remove('boot');
  started = true;
  introStart = performance.now() + 120;
  requestAnimationFrame(frame);
  setTimeout(() => $('.hero').classList.add('in'), 260);
  // the rest loads behind the opening, in order
  const rest = await Promise.all(defs.slice(1).map((d) => load(d.img)));
  rest.forEach((img, i) => tiles.add({ img, word: defs[i + 1].word, shapes: defs[i + 1].shapes }, U[i + 1]));
  tiles.resize(W, H);
  const warm = () => {
    for (const c of tiles.clusters) for (const p of c.parts) {
      const m = p.mesh.material as THREE.ShaderMaterial;
      renderer.initTexture(m.uniforms.uMap.value);
    }
    renderer.compileAsync(ramp.scene, ramp.camera).catch(() => {});
    // the hover card's portraits, decoded now rather than on the first hover
    for (const img of $$<HTMLImageElement>('.mv-card img')) img.decode().catch(() => {});
  };
  ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(warm as () => void);
}
start();
