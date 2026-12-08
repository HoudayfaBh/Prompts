import Lenis from 'lenis';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}pelagic/`;
const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- assets ----------
for (const img of document.querySelectorAll<HTMLImageElement>('img[data-src]')) img.src = base + img.dataset.src;

const jellies = [...document.querySelectorAll<HTMLElement>('.jelly')];
type Drifter = { bob: HTMLElement; v: HTMLVideoElement | null; rate: number; off: number; ax: number; ay: number; px: number; py: number; ph: number; rise: number };
const drifters: Drifter[] = [];
const LOOP = 5.04; // seconds in jelly.mp4; the bell contracts at about 2.0-3.3 s
const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
// Each jellyfish surges up as its bell contracts, sinks back over the rest of the loop,
// and wanders on its own slow path, tilting toward where it is heading.
function drift(t: number) {
  const s = t / 1000;
  const vw = innerWidth / 100, vh1 = innerHeight / 100;
  for (const d of drifters) {
    const tt = d.v && d.v.readyState > 1 ? d.v.currentTime : (s * d.rate + d.off) % LOOP;
    const pulse = -smooth(1.9, 3.4, tt) + tt / LOOP; // -1..0, returns to 0 each loop
    const wx = Math.sin(s * 6.283 / d.px + d.ph);
    const vx = Math.cos(s * 6.283 / d.px + d.ph);
    const wy = Math.sin(s * 6.283 / d.py + d.ph * 1.7);
    const x = wx * d.ax * vw;
    const y = wy * d.ay * vh1 + pulse * d.rise * vh1;
    const rot = vx * 7 + Math.sin(s * 0.9 + d.ph) * 1.5;
    d.bob.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${rot.toFixed(2)}deg)`;
  }
}
for (const j of jellies) {
  const bob = document.createElement('div');
  bob.className = 'bob';
  const v = j.querySelector('video')!;
  if (phone || still) {
    const im = document.createElement('img');
    im.className = 'still';
    im.alt = '';
    im.src = `${base}jelly.webp`;
    bob.append(im);
    v.remove();
  } else {
    v.src = `${base}jelly.mp4`;
    v.playbackRate = Number(v.dataset.rate ?? 1);
    v.addEventListener('loadedmetadata', () => { v.currentTime = Number(v.dataset.offset ?? 0) % (v.duration || 6); }, { once: true });
    bob.append(v);
  }
  j.append(bob);
  drifters.push({
    bob,
    v: bob.querySelector('video'),
    rate: Number(v.dataset.rate ?? 1),
    off: Number(v.dataset.offset ?? 0),
    ax: 2.5 + Math.random() * 2.5, // sideways wander, vw
    ay: 3 + Math.random() * 3, // vertical wander, vh
    px: 19 + Math.random() * 9, // seconds
    py: 13 + Math.random() * 6,
    ph: Math.random() * 6.28,
    rise: 5 + Math.random() * 3, // surge per pulse, vh
  });
}
const vids = new IntersectionObserver((es) => {
  for (const e of es) {
    const v = e.target.querySelector('video');
    if (!v) continue;
    if (e.isIntersecting) { v.preload = 'auto'; v.play().catch(() => {}); } else v.pause();
  }
}, { rootMargin: '30% 0px' });
jellies.forEach((j) => vids.observe(j));

// ---------- smooth scroll ----------
const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: !still });
if (import.meta.env.DEV) (window as unknown as { __lenis: Lenis }).__lenis = lenis;
for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-go]')) {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    const id = a.dataset.go!;
    const el = id === 'top' ? 0 : document.getElementById(id);
    if (el !== null) lenis.scrollTo(el as HTMLElement | number, { duration: 2.6, easing: (t) => 1 - Math.pow(1 - t, 4) });
  });
}

// ---------- depth: every layer moves at its own rate ----------
type Layer = { el: HTMLElement; speed: number; tilt: number; anchor: number; clamp: boolean };
let layers: Layer[] = [];
let vh = innerHeight;

const docTop = (el: HTMLElement) => {
  let y = 0;
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
  return y;
};
function measure() {
  vh = innerHeight;
  layers = [...document.querySelectorAll<HTMLElement>('[data-speed],[data-tilt]')].map((el) => {
    const speed = Number(el.dataset.speed ?? 0) * (phone ? 0.6 : 1);
    const top = docTop(el);
    const h = el.offsetHeight;
    let anchor = Math.max(0, top + h / 2 - vh / 2);
    let clamp = false;
    if (el.closest('.hero') || el.classList.contains('bank')) anchor = 0;
    if (el.classList.contains('ceiling')) { anchor = docTop(el.closest('section')!) - vh * 0.55; clamp = true; }
    return { el, speed, tilt: phone ? 0 : Number(el.dataset.tilt ?? 0), anchor, clamp };
  });
}

// quiet pointer drift on the surface
const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', (e) => {
  ptr.tx = e.clientX / innerWidth - 0.5;
  ptr.ty = e.clientY / innerHeight - 0.5;
}, { passive: true });

const nav = [...document.querySelectorAll<HTMLAnchorElement>('.bar nav a')];
const marks = nav.map((a) => document.getElementById(a.dataset.go!)!);
let markTops: number[] = [];

function frame(scroll: number) {
  ptr.x += (ptr.tx - ptr.x) * 0.045;
  ptr.y += (ptr.ty - ptr.y) * 0.045;
  for (const l of layers) {
    let d = scroll - l.anchor;
    if (l.clamp) d = Math.max(0, d);
    const y = -d * l.speed;
    if (y < -vh * 3 || y > vh * 3) continue;
    const tx = l.tilt && scroll < vh * 1.2 ? -ptr.x * l.tilt : 0;
    const ty = l.tilt && scroll < vh * 1.2 ? -ptr.y * l.tilt * 0.6 : 0;
    l.el.style.transform = `translate3d(${tx.toFixed(2)}px,${(y + ty).toFixed(2)}px,0)`;
  }
  let on = -1;
  markTops.forEach((y, i) => { if (y - vh * 0.5 <= scroll) on = i; });
  nav.forEach((a, i) => a.classList.toggle('on', i === on));
}

// ---------- the pictures answer the pointer ----------
for (const w of document.querySelectorAll<HTMLElement>('.work')) {
  w.addEventListener('click', (e) => e.preventDefault());
  w.addEventListener('pointerenter', () => { w.classList.add('on'); w.parentElement!.classList.add('focus'); });
  w.addEventListener('pointerleave', () => { w.classList.remove('on'); w.parentElement!.classList.remove('focus'); });
}

// ---------- the school between the pictures ----------
const field = document.querySelector<HTMLElement>('.field')!;
const cv = document.querySelector<HTMLCanvasElement>('.school')!;
const fishImg = new Image();
fishImg.src = `${base}fish.webp`;
type Fish = { ox: number; oy: number; z: number; ph: number; sp: number; dx: number; dy: number };
const school: Fish[] = Array.from({ length: 38 }, (_, i) => {
  const a = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random());
  return { ox: Math.cos(a) * r * 260 - i * 2, oy: Math.sin(a) * r * 90, z: 0.55 + Math.random() * 0.45, ph: Math.random() * 7, sp: 0.85 + Math.random() * 0.3, dx: 0, dy: 0 };
}).sort((p, q) => p.z - q.z);
let fieldOn = false;
new IntersectionObserver(([e]) => { fieldOn = e.isIntersecting; }, { rootMargin: '10% 0px' }).observe(field);
const fp = { x: -1e4, y: -1e4 };
field.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); fp.x = e.clientX - r.left; fp.y = e.clientY - r.top; });
field.addEventListener('pointerleave', () => { fp.x = fp.y = -1e4; });
const ctx = cv.getContext('2d')!;
let cw = 0, ch = 0, dpr = 1;
function sizeSchool() {
  dpr = Math.min(devicePixelRatio, 1.5);
  cw = cv.clientWidth; ch = cv.clientHeight;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
}
function drawSchool(t: number) {
  if (!fieldOn || phone || !fishImg.complete || !cw) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  const span = cw + 900;
  const lx = ((t * 0.055) % span) - 450; // crosses the field in about 30 s
  const ly = ch * 0.47 + Math.sin(t * 0.00031) * ch * 0.07 + Math.sin(lx / cw * Math.PI * 2) * ch * 0.05;
  const fw = fishImg.naturalWidth, fh = fishImg.naturalHeight;
  const cut = fw * 0.45;
  for (const f of school) {
    const s = t * 0.001 * f.sp + f.ph;
    let x = lx + f.ox + Math.sin(s * 0.7) * 22;
    let y = ly + f.oy + Math.sin(s * 1.1) * 10;
    // part around the cursor and close behind it
    const ddx = x - fp.x, ddy = y - fp.y, dd = Math.hypot(ddx, ddy);
    const push = dd < 170 ? (1 - dd / 170) ** 2 * 120 : 0;
    f.dx += ((dd ? ddx / dd : 0) * push - f.dx) * 0.06;
    f.dy += ((dd ? ddy / dd : 0) * push - f.dy) * 0.06;
    x += f.dx; y += f.dy;
    const ang = Math.cos(s * 1.1) * 0.08 + Math.atan2(f.dy, 260) * 0.6;
    const w = 54 * f.z, h = w * (fh / fw);
    const wag = Math.sin(t * 0.011 * f.sp + f.ph * 3) * (0.22 + push / 400);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 0.35 + f.z * 0.6;
    ctx.translate(x, y);
    ctx.rotate(ang);
    const k = w / fw;
    // head and body
    ctx.drawImage(fishImg, cut, 0, fw - cut, fh, -w * 0.5 + cut * k - 1, -h / 2, (fw - cut) * k + 1, h);
    // tail swings about the joint
    ctx.translate(-w * 0.5 + cut * k, 0);
    ctx.rotate(wag);
    ctx.drawImage(fishImg, 0, 0, cut, fh, -cut * k, -h / 2, cut * k + 1, h);
  }
  ctx.globalAlpha = 1;
}

// ---------- loop ----------
function raf(t: number) {
  lenis.raf(t);
  frame(lenis.scroll);
  drawSchool(t);
  if (!still) drift(t);
  requestAnimationFrame(raf);
}

function layout() { measure(); markTops = marks.map(docTop); sizeSchool(); }
addEventListener('resize', layout);
new ResizeObserver(layout).observe(document.body);
layout();
requestAnimationFrame(raf);

// ---------- arrival ----------
// PELAGIC's letters rise out of their baseline, the middle ones first
const word = document.querySelector<HTMLElement>('.hero h1 .hard')!;
const letters = [...word.textContent!.trim()];
word.setAttribute('aria-label', letters.join(''));
word.replaceChildren(...letters.map((ch, i) => {
  const el = document.createElement('i');
  el.textContent = ch;
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--d', `${(0.42 + Math.abs(i - (letters.length - 1) / 2) * 0.07).toFixed(2)}s`);
  return el;
}));

const hero = document.querySelector<HTMLImageElement>('.hero .plate img')!;
const go = () => requestAnimationFrame(() => requestAnimationFrame(() => {
  document.body.classList.remove('boot');
  document.body.classList.add('ready');
}));
const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
Promise.race([Promise.all([hero.decode().catch(() => {}), fonts]), new Promise((r) => setTimeout(r, 2000))]).then(go);

if (import.meta.hot) {
  // other sessions edit files in this repo; don't let their reloads reset this page
  import.meta.hot.on('vite:beforeFullReload', (p: { triggeredBy?: string }) =>
    p.triggeredBy && !p.triggeredBy.includes('/pelagic/') ? new Promise(() => {}) : undefined);
}
