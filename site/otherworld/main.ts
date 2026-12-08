// OTHERWORLD: an independent creative studio, told as one painted morning.
// Every painted piece is a separate cut-out on its own depth (data-f: how much it
// lags the scroll; negative = nearer, faster). The dark meadow ridge rises over the
// hero and becomes the page. Butterflies are live: they drift in the sky and shy
// from the cursor, one crosses the studio, one lands on whatever you point at in
// "What we make", one on the project you hover, and a few rise into the dusk.
import Lenis from 'lenis';
import { Fly, turn } from './fly';

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
document.documentElement.classList.toggle('lite', lite);
const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}otherworld/`;
const src = (k: string) => `${base}${k}${lite ? '-s' : ''}.webp`;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]otherworld|public[\\/]otherworld)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/otherworld/');
  if (!mine) { console.info('[otherworld] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// ---------- type ----------
const split = (el: HTMLElement, text: string, from = 0) => {
  [...text].forEach((c, i) => {
    const s = document.createElement('span');
    s.className = 'ch';
    s.textContent = c;
    s.style.setProperty('--i', String(from + i));
    el.appendChild(s);
  });
};
split($('.other'), 'Other');
split($('.world'), 'WORLD', 3);
$$('.reveal-lines').forEach((block) => {
  [...block.children].forEach((line, i) => {
    const inner = document.createElement('i');
    inner.style.setProperty('--i', String(i));
    while (line.firstChild) inner.appendChild(line.firstChild);
    line.appendChild(inner);
  });
});

// ---------- pictures ----------
const heroImgs = $$<HTMLImageElement>('.hero img[data-src]');
const laterImgs = $$<HTMLImageElement>('img[data-src]').filter((i) => !heroImgs.includes(i));
const sky = document.createElement('i');
sky.className = 'paint';
$('.sky').appendChild(sky);
const dusk = $('.dusk i');
const loadImg = (img: HTMLImageElement) => {
  img.decoding = 'async';
  img.src = src(img.dataset.src!);
  return img.decode().catch(() => {});
};
const loadBg = (el: HTMLElement, key: string) => {
  const i = new Image();
  i.src = src(key);
  return i.decode().then(() => { el.style.backgroundImage = `url(${i.src})`; }).catch(() => {});
};
const flyUrls = { warm: src('fly-warm'), blue: src('fly-blue'), cream: src('fly-cream') };
const flyAspect = { warm: 366 / 560, blue: 374 / 560, cream: 377 / 560 };
const preloadFly = (u: string) => { const i = new Image(); i.src = u; return i.decode().catch(() => {}); };

// ---------- depth layers ----------
type Layer = { el: HTMLElement; f: number; m: number; anchor: number; band: boolean; last: string };
const layers: Layer[] = $$('[data-f], [data-band]').map((el) => ({
  el,
  f: el.dataset.band !== undefined ? -0.32 : parseFloat(el.dataset.f || '0'),
  m: lite ? 0 : parseFloat(el.dataset.m || '0'),
  anchor: 0,
  band: el.dataset.band !== undefined,
  last: '',
}));
const sections = { hero: $('.hero'), studio: $('.studio'), work: $('.work'), contact: $('.contact'), statement: $('.statement') };
let vw = innerWidth;
let vh = innerHeight;
let tops = { studio: 0, contact: 0, statement: 0 };
const measure = () => {
  vw = innerWidth;
  vh = innerHeight;
  for (const l of layers) l.anchor = (l.el.closest('section') as HTMLElement).offsetTop;
  tops = { studio: sections.studio.offsetTop, contact: sections.contact.offsetTop, statement: sections.studio.offsetTop + sections.statement.offsetTop };
};
measure();
addEventListener('resize', () => { measure(); flySize(); });

// ---------- smooth scroll ----------
const lenis = still || touch ? null : new Lenis({ autoRaf: false, lerp: 0.085, wheelMultiplier: 0.9 });
lenis?.stop();
$$<HTMLAnchorElement>('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const id = a.getAttribute('href')!;
  const target = id === '#top' ? 0 : $(id);
  if (!target && target !== 0) return;
  e.preventDefault();
  if (lenis) lenis.scrollTo(target as HTMLElement | number, { duration: 2.6, easing: inOut, offset: id === '#practice' ? -60 : 0 });
  else if (target === 0) scrollTo({ top: 0, behavior: 'smooth' });
  else (target as HTMLElement).scrollIntoView({ behavior: 'smooth' });
}));

// ---------- pointer ----------
let px = -9999;
let py = -9999;
let tmx = 0;
let tmy = 0;
let mx = 0;
let my = 0;
if (!lite) addEventListener('pointermove', (e) => {
  px = e.clientX;
  py = e.clientY;
  tmx = (e.clientX / vw - 0.5) * 2;
  tmy = (e.clientY / vh - 0.5) * 2;
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { px = py = -9999; tmx = tmy = 0; });

// ---------- butterflies ----------
const flyLayer = $('.flies');
const unit = () => Math.min(vw, 1680) / 1440;
let unit0 = unit();
const sized: { fly: Fly }[] = [];
const make = (kind: keyof typeof flyUrls, width: number, seed: number) => {
  const fly = new Fly(flyLayer, flyUrls[kind], width * unit0 * (lite ? 1.25 : 1), flyAspect[kind], seed);
  sized.push({ fly });
  return fly;
};
function flySize() { const k = unit() / unit0; for (const s of sized) s.fly.scale = k; }

/** Wandering about a home point, startled by the cursor. */
type Drifter = {
  fly: Fly; seed: number; amp: number;
  home: () => [number, number];
  from: [number, number]; arriveAt: number; arriveDur: number;
  push: [number, number];
};
const wander = (t: number, s: number, amp: number): [number, number] => [
  amp * (Math.sin(t * 0.37 + s) + 0.45 * Math.sin(t * 0.83 + s * 2.1)),
  amp * 0.65 * (Math.cos(t * 0.29 + s * 1.3) + 0.5 * Math.sin(t * 0.61 + s)),
];
const drifters: Drifter[] = [];
const drifter = (fly: Fly, amp: number, home: () => [number, number], from: [number, number], delay: number, dur: number): Drifter => {
  const d: Drifter = { fly, seed: Math.random() * 50, amp, home, from, arriveAt: delay, arriveDur: dur, push: [0, 0] };
  drifters.push(d);
  return d;
};

// Hero: three placed in the sky, drifting with the far layers.
const heroHome = (hx: number, hy: number, f: number, m: number) => (): [number, number] =>
  [hx * vw + mx * m * 14, hy * vh - window.scrollY * (1 - f) + my * m * 8];
const heroFlies = lite
  ? [
      drifter(make('warm', 92, 3), 16, heroHome(0.7, 0.16, 0.34, 1), [1.2, 0.1], 0.2, 2.4),
      drifter(make('cream', 62, 11), 22, heroHome(0.22, 0.58, 0.3, 1), [-0.2, 0.7], 0.5, 2.6),
    ]
  : [
      drifter(make('warm', 118, 3), 22, heroHome(0.645, 0.2, 0.34, 1.1), [1.15, -0.1], 0.15, 2.5),
      drifter(make('cream', 74, 11), 34, heroHome(0.17, 0.2, 0.44, 0.7), [-0.15, 0.45], 0.45, 2.7),
      drifter(make('blue', 58, 23), 28, heroHome(0.84, 0.6, 0.22, 1.5), [1.15, 0.95], 0.7, 2.6),
    ];
for (const d of heroFlies) d.fly.tilt = 50;

// Contact: they rise out of the clouds into the dusk as the page ends.
const contactP = () => clamp((window.scrollY - (tops.contact - vh * 0.55)) / (vh * 0.95));
const duskHome = (hx: number, hy: number) => (): [number, number] => {
  const p = easeOut(contactP());
  const top = tops.contact - window.scrollY;
  return [hx * vw, top + lerp(hy * vh + vh * 0.75, hy * vh, p)];
};
type DuskSpec = [number, number, keyof typeof flyUrls, number];
const duskSpecs: DuskSpec[] = lite
  ? [[0.2, 0.5, 'cream', 64], [0.8, 0.42, 'warm', 76]]
  : [[0.18, 0.48, 'cream', 70], [0.83, 0.4, 'warm', 88], [0.7, 0.98, 'blue', 54]];
duskSpecs.forEach(([hx, hy, k, w], i) => drifter(make(k, w, 40 + i * 7), 30, duskHome(hx, hy), [0, 0], -1, 0));

// The studio: one crosses the statement while you scroll past it.
const crosser = make('warm', 96, 61);
crosser.tilt = 54;
let crosserHeading = 1.2;
const crossPos = (p: number, t: number): [number, number] => {
  const top = tops.statement - window.scrollY;
  const w = wander(t, 61, 10);
  return [lerp(-0.08, 1.08, p) * vw + w[0], top + lerp(0.72, 0.12, p) * vh - Math.sin(p * Math.PI) * vh * 0.16 + w[1]];
};

/** Flies to an element and lands on it; stays where it landed. */
class Percher {
  fly: Fly;
  target: Element;
  ox: number;
  oy: number;
  dy: number;
  sitHeading: number;
  from: [number, number] | null = null;
  t0 = 0;
  dur = 1;
  constructor(fly: Fly, target: Element, ox: number, oy: number, dy: number, sitHeading: number) {
    this.fly = fly; this.target = target; this.ox = ox; this.oy = oy; this.dy = dy; this.sitHeading = sitHeading;
    fly.rest = 1;
  }
  go(target: Element, ox: number, oy: number, dy: number, sitHeading: number, t: number) {
    if (target === this.target && !this.from) return;
    this.from = [this.fly.x, this.fly.y];
    if (this.fly.x < -500) this.from = [vw * 0.5, vh * 1.2];
    this.target = target; this.ox = ox; this.oy = oy; this.dy = dy; this.sitHeading = sitHeading;
    this.t0 = t;
    const r = target.getBoundingClientRect();
    const dist = Math.hypot(r.left + r.width * ox - this.from[0], r.top + r.height * oy - this.from[1]);
    this.dur = clamp(dist / 520, 1.1, 2.2);
  }
  update(t: number) {
    const r = this.target.getBoundingClientRect();
    const tx = r.left + r.width * this.ox;
    const ty = r.top + r.height * this.oy + this.dy * this.fly.scale;
    const f = this.fly;
    if (!this.from) {
      f.x = tx; f.y = ty; f.rest += (1 - f.rest) * 0.08; f.hurry = 0;
      f.heading = turn(f.heading, this.sitHeading, 0.06);
      return;
    }
    const p = clamp((t - this.t0) / this.dur);
    const e = inOut(p);
    const [ax, ay] = this.from;
    const lift = Math.min(240, Math.hypot(tx - ax, ty - ay) * 0.55);
    const cx = (ax + tx) / 2;
    const cy = Math.min(ay, ty) - lift;
    const bx = (1 - e) ** 2 * ax + 2 * (1 - e) * e * cx + e * e * tx;
    const by = (1 - e) ** 2 * ay + 2 * (1 - e) * e * cy + e * e * ty;
    const dx = 2 * (1 - e) * (cx - ax) + 2 * e * (tx - cx);
    const dyv = 2 * (1 - e) * (cy - ay) + 2 * e * (ty - cy);
    const flutter = Math.sin(t * 7.3) * 6 * (1 - p) * p * 4;
    f.x = bx + flutter * 0.4;
    f.y = by + flutter;
    f.rest = clamp((p - 0.86) / 0.14);
    f.hurry = 0.45 * (1 - f.rest);
    const travel = Math.atan2(dx, -dyv);
    f.heading = turn(f.heading, p > 0.85 ? this.sitHeading : travel, 0.12);
    if (p >= 1) this.from = null;
  }
}

const practiceRows = $$('.practice li');
const cream = make('cream', 78, 5);
cream.tilt = 34;
const perchCream = new Percher(cream, $('.statement h2 em'), 0.95, 0.08, -8, 0.35);
const blue = make('blue', 64, 17);
blue.tilt = 36;
const frames = $$('.frame');
const perchBlue = new Percher(blue, $('.f2 .pic'), 0.8, 0, -14, -0.3);
let clock = 0;

const setRow = (li: HTMLElement | null) => {
  practiceRows.forEach((r) => r.classList.toggle('on', r === li));
  if (li) perchCream.go(li.querySelector('.word')!, 0.88, 0.1, -6, li.querySelector('.sans') ? 0.15 : 0.4, clock);
};
practiceRows.forEach((li) => {
  li.addEventListener(lite ? 'click' : 'mouseenter', () => setRow(li));
});
if (!lite) $('.practice ol').addEventListener('mouseleave', () => setRow(null));

const framesBox = $('.frames');
const setFrame = (fr: HTMLElement | null) => {
  frames.forEach((f) => f.classList.toggle('on', f === fr));
  framesBox.classList.toggle('has-on', !!fr);
  if (fr) perchBlue.go(fr.querySelector('.pic')!, fr.classList.contains('f2') ? 0.8 : fr.classList.contains('f1') ? 0.22 : 0.7, 0, -14, fr.classList.contains('f1') ? 0.4 : -0.3, clock);
};
frames.forEach((fr) => fr.addEventListener(lite ? 'click' : 'mouseenter', () => setFrame(fr)));
if (!lite) framesBox.addEventListener('mouseleave', () => setFrame(null));

// ---------- reveals ----------
const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('shown'); io.unobserve(e.target); }
}, { rootMargin: '0px 0px -12% 0px' });
$$('.reveal, .reveal-lines').forEach((el) => io.observe(el));

// ---------- frame loop ----------
let started = -1;
let last = performance.now();
const frame = (now: number) => {
  requestAnimationFrame(frame);
  lenis?.raf(now);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock = now / 1000;
  const t = clock;
  const sy = window.scrollY;
  mx += (tmx - mx) * Math.min(1, dt * 3.2);
  my += (tmy - my) * Math.min(1, dt * 3.2);

  for (const l of layers) {
    let y = l.f * (sy - l.anchor);
    if (l.band) {
      // Starts just under the fold and rises faster than the page until it settles.
      const y0 = Math.max(0, vh * 1.02 - (l.anchor + (lite ? 0 : vh * 0.02)));
      const span = vh * 0.72;
      y = y0 * (1 - inOut(clamp(sy / span)) * 0.35 - clamp(sy / span) * 0.65);
    }
    if (Math.abs(sy - l.anchor) > vh * 3.2 && !l.band) continue;
    const key = `translate3d(${(mx * l.m * 14).toFixed(2)}px, ${(y + my * l.m * 8).toFixed(2)}px, 0)`;
    if (key !== l.last) { l.el.style.transform = key; l.last = key; }
  }

  if (started < 0) return;
  const since = t - started;

  // Drifters: arrive, wander, shy away from the cursor.
  for (const d of drifters) {
    const f = d.fly;
    const [hx, hy] = d.home();
    const w = wander(t, d.seed, d.amp);
    const w2 = wander(t + 0.05, d.seed, d.amp);
    let x = hx + w[0];
    let y = hy + w[1];
    const dx = f.x - px;
    const dy = f.y - py;
    const dist = Math.hypot(dx, dy);
    const R = 150 * f.scale + 40;
    let gx = 0;
    let gy = 0;
    if (dist < R && dist > 0.01) { const k = ((R - dist) / R) * 130; gx = (dx / dist) * k; gy = (dy / dist) * k - k * 0.3; }
    d.push[0] += (gx - d.push[0]) * Math.min(1, dt * 2.6);
    d.push[1] += (gy - d.push[1]) * Math.min(1, dt * 2.6);
    x += d.push[0];
    y += d.push[1];
    let heading = Math.atan2(w2[0] - w[0], -(w2[1] - w[1]));
    let hurry = clamp(Math.hypot(gx, gy) / 70);
    if (d.arriveDur > 0) {
      const p = clamp((since - d.arriveAt) / d.arriveDur);
      if (p < 1) {
        const e = easeOut(p);
        const fx = d.from[0] * vw;
        const fy = d.from[1] * vh;
        const arc = Math.sin(p * Math.PI) * -vh * 0.12;
        x = lerp(fx, x, e);
        y = lerp(fy, y, e) + arc;
        heading = Math.atan2(x - fx, -(y - fy - arc)) * (1 - e) + heading * e;
        hurry = Math.max(hurry, 0.6 * (1 - p));
      }
    }
    f.x = x;
    f.y = y;
    f.hurry = hurry;
    f.heading = turn(f.heading, heading + Math.sin(t * 1.3 + d.seed) * 0.25, Math.min(1, dt * 3));
    f.update(t, dt);
  }

  // The studio crosser follows the scroll across the statement.
  const p = clamp((sy - (tops.statement - vh * 0.85)) / (vh * 1.25));
  if (p > 0 && p < 1) {
    const a = crossPos(p, t);
    const b = crossPos(Math.min(1, p + 0.01), t + 0.05);
    crosser.x = a[0];
    crosser.y = a[1];
    crosserHeading = turn(crosserHeading, Math.atan2(b[0] - a[0], -(b[1] - a[1])), 0.08);
    crosser.heading = crosserHeading;
    crosser.hurry = 0.2;
  } else {
    crosser.x = -9999;
  }
  crosser.update(t, dt);

  perchCream.update(t);
  cream.update(t, dt);
  perchBlue.update(t);
  blue.update(t, dt);
};
requestAnimationFrame(frame);

// ---------- start ----------
const ready = Promise.all([
  loadBg(sky, 'sky-day').then(() => sky.classList.add('on')),
  ...heroImgs.map(loadImg),
  ...Object.values(flyUrls).map(preloadFly),
  document.fonts.ready,
]);
const timeout = new Promise((r) => setTimeout(r, 3500));
Promise.race([ready, timeout]).then(() => {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    void document.body.offsetWidth;
    document.body.classList.remove('loading');
    started = performance.now() / 1000;
    unit0 = unit();
    lenis?.start();
    measure();
    // The rest, one decode at a time, after the arrival has had its first second.
    setTimeout(async () => {
      await loadBg(dusk, 'sky-dusk');
      for (const img of laterImgs) await loadImg(img);
    }, 900);
  }));
});
