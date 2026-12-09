// LULL: a sleep app, set in the Plume system (white page, condensed serif over Inter, white cards on a hairline ring).
//   hero      a soft-focus cloud bank rises from the lower right, a far cloud sits up left, the copy on open sky;
//             hold anywhere and it breathes in with you (swells, comes a little into focus), let go and it breathes out
//   sessions  one evening on a time line, 21:30 to 22:20; a small moon walks it as you scroll and lights each session
//   calm      one dusk card: a line and three plain steps
//   why       a text box beside a dreamy portrait, then two figures that count over growing bars
//   plans     two cards
//   close     two cloud banks from the lower corners, the copy in the open sky between them
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/inter';
import Lenis from 'lenis';
import { Cloud } from './cloud';

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]lull|public[\\/]lull)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/lull/');
  if (!mine) return new Promise<void>(() => {});
});

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}lull/`;
const $ = <T extends Element = HTMLElement>(q: string, r: ParentNode = document) => r.querySelector(q) as T;
const $$ = <T extends Element = HTMLElement>(q: string, r: ParentNode = document) => [...r.querySelectorAll(q)] as T[];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(hover: none)').matches;
const narrow = () => innerWidth < 820;
const smooth = (t: number) => t * t * (3 - 2 * t);

for (const im of $$<HTMLImageElement>('img[data-src]')) im.src = `${base}${im.dataset.src}.webp`;

// ---------------------------------------------------------------- scroll --
const lenis = calm ? null : new Lenis({ lerp: 0.1, wheelMultiplier: 0.9 });
for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) a.addEventListener('click', (e) => {
  const t = $(a.getAttribute('href')!); if (!t) return;
  e.preventDefault();
  if (lenis) lenis.scrollTo(t, { duration: 1.6 }); else t.scrollIntoView({ behavior: 'smooth' });
});
const hooks: Record<string, () => void> = {};
const io = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) { const el = e.target as HTMLElement; el.dataset.seen = ''; io.unobserve(el); hooks[el.id]?.(); }
}, { rootMargin: '0px 0px -14% 0px' });
for (const s of $$('[data-sec]')) io.observe(s);
requestAnimationFrame(() => document.body.classList.add('armed'));

// --------------------------------------------------------------- the sky --
type Sky = { sec: HTMLElement; cloud: Cloud; vis: boolean; W: number; H: number; px: number; py: number; tx: number; ty: number };
function sky(sec: HTMLElement, later: boolean): Sky {
  const cloud = new Cloud($<HTMLCanvasElement>('.cloud-gl', sec));
  const s: Sky = { sec, cloud, vis: true, W: 0, H: 0, px: 0, py: 0, tx: 0, ty: 0 };
  const size = () => { const r = sec.getBoundingClientRect(); s.W = r.width; s.H = r.height; cloud.resize(r.width, r.height, touch || narrow() ? 1 : 1.5); };
  size(); addEventListener('resize', size);
  new IntersectionObserver(([e]) => { s.vis = e.isIntersecting; }).observe(sec);
  // the dot grid brightens in a soft patch around the pointer
  const spot = $('.d-spot', sec), si = $('i', spot);
  const put = (x: number, y: number) => {
    const r = innerWidth * 0.15;
    spot.style.transform = `translate3d(${x - r}px, ${y - r}px, 0)`;
    si.style.transform = `translate3d(${r - x}px, ${r - y}px, 0)`;
  };
  sec.addEventListener('pointermove', (e) => {
    const r = sec.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    put(x, y); s.tx = x / r.width - 0.5; s.ty = y / r.height - 0.5;
  });
  sec.addEventListener('pointerleave', () => { put(-2000, -2000); s.tx = 0; s.ty = 0; });
  // the canvas fades in only after it has drawn a real frame (see the loop), never while it is still empty
  const go = () => cloud.load(`${base}cloud.webp`, `${base}cloud-soft.webp`, 0.15);
  if (later) new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); go(); } }, { rootMargin: '100% 0px' }).observe(sec);
  else go();
  return s;
}
const heroSec = $('.hero'), closeSec = $('.close');
const hero = sky(heroSec, false), close = sky(closeSec, true);
// where the clouds sit. Hero: a bank rising from the lower right and running off the frame, a far cloud up left,
// the copy on open sky at the lower left. Close: two banks from the lower corners, the copy in the gap between.
type Place = { cx: number; cy: number; w: number; far: { cx: number; cy: number; w: number; dim: number } };
const place = (s: Sky): Place => {
  const { W, H } = s;
  if (narrow()) return s === hero
    ? { cx: W * 0.8, cy: H * 0.36, w: W * 1.75, far: { cx: W * 0.08, cy: H * 0.13, w: W * 0.6, dim: 0.42 } }
    : { cx: W * 0.88, cy: H * 0.92, w: W * 1.5, far: { cx: W * 0.1, cy: H * 0.97, w: W * 1.3, dim: 0.8 } };
  return s === hero
    ? { cx: W * 0.86, cy: H * 0.72, w: Math.max(W * 1.05, H * 1.5), far: { cx: W * 0.16, cy: H * 0.2, w: W * 0.3, dim: 0.5 } }
    : { cx: W * 0.9, cy: H * 0.9, w: Math.max(W * 1.02, H * 1.45), far: { cx: W * 0.1, cy: H * 0.94, w: Math.max(W * 0.92, H * 1.3), dim: 1.05 } };
};

// ---------------------------------------------------------------- breath --
// on its own: four seconds in, six out. Held: in, as long as you hold. Let go: out.
const btn = $('.breath'), say = $('.b-say', btn), count = $('.b-n', btn);
let b = 0, held = false, sinceRelease = 99, autoT = 0, autoMix = 1;
const auto = (t: number) => { const p = t % 10; return p < 4 ? smooth(p / 4) : 1 - smooth((p - 4) / 6); };
heroSec.addEventListener('pointerdown', (e) => {
  if ((e.target as Element).closest('a')) return;
  held = true; heroSec.classList.add('holding');
});
const stop = () => { if (held) { held = false; sinceRelease = 0; heroSec.classList.remove('holding'); } };
addEventListener('pointerup', stop); addEventListener('pointercancel', stop); addEventListener('blur', stop);
btn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); held = true; } });
btn.addEventListener('keyup', stop);
heroSec.addEventListener('contextmenu', (e) => { if (held) e.preventDefault(); });
let said = '', counted = '';
function breath(dt: number) {
  sinceRelease += dt;
  if (held) { b += (1 - b) * (1 - Math.exp(-dt / 1.4)); autoMix = 0; }
  else if (sinceRelease < 7) { b += (0 - b) * (1 - Math.exp(-dt / 2.1)); autoMix = 0; }
  else {
    if (autoMix === 0) autoT = 0; // rejoin the rhythm from the bottom of a breath
    autoT += dt; autoMix = Math.min(1, autoMix + dt / 2);
    b += (auto(autoT) - b) * (1 - Math.exp(-dt * 3 * autoMix));
  }
  const text = held ? (b > 0.93 ? 'Hold it, then let go' : 'Breathe in') : sinceRelease < 6.5 ? 'And out, slowly' : 'Hold to breathe in';
  if (text !== said) { said = text; say.textContent = text; }
  const c = held || sinceRelease < 6.5 ? (held ? 'Hold anywhere' : 'Six counts') : '4 in, 6 out';
  if (c !== counted) { counted = c; count.textContent = c; }
  heroSec.style.setProperty('--b', b.toFixed(3));
}

// -------------------------------------------------------------- sessions --
// one evening on a time line; a small moon walks it with scroll and lights each session as it passes its time
const sessSec = $('.sessions'), eve = $('.eve'), eveLine = $('.eve-line', eve), evs = $$('.ev', eve);
let evAt: number[] = [], eveP = 0, eveShown = -1;
const measureEve = () => {
  const L = eveLine.getBoundingClientRect();
  evAt = evs.map((ev) => {
    const r = ev.getBoundingClientRect();
    return narrow() ? clamp((r.top + 9 - L.top) / L.height) : clamp((r.left + innerWidth * 0.026 - L.left) / L.width);
  });
};
addEventListener('resize', measureEve); addEventListener('load', measureEve); document.fonts?.ready.then(measureEve);
measureEve();
function eveTick(dt: number) {
  const r = eve.getBoundingClientRect();
  if (r.bottom < -100 || r.top > innerHeight + 100) return;
  // desktop: the section is pinned and the walk spans its extra scroll; phones: the list scrolls and the moon follows
  const S = sessSec.getBoundingClientRect();
  const to = calm ? 1 : narrow()
    ? clamp((innerHeight * 0.8 - r.top) / (innerHeight * 0.9))
    : clamp((-S.top + innerHeight * 0.05) / (S.height - innerHeight * 1.05));
  eveP += (to - eveP) * (1 - Math.exp(-dt * 7));
  if (Math.abs(eveP - eveShown) < 0.0005) return;
  eveShown = eveP;
  eve.style.setProperty('--p', eveP.toFixed(4));
  evs.forEach((ev, i) => ev.classList.toggle('on', eveP >= evAt[i] - 0.015));
}

// ------------------------------------------------------------- the figures --
// The bars fill in one by one like a progress bar, each night growing straight to its own value,
// while the figure above counts along with the newest bar.
let figTick: (now: number) => void = () => {};
{
  // minutes to fall asleep over fourteen nights, and deep sleep growing over the same nights
  const down = [31, 29, 27, 26, 23, 22, 20, 18, 17, 15, 14, 13, 12, 11];
  const up = [0.44, 0.47, 0.46, 0.53, 0.56, 0.6, 0.62, 0.68, 0.7, 0.76, 0.8, 0.86, 0.9, 0.97];
  const dn = down.map((m) => m / 31);
  $('.bars.down').innerHTML = dn.map((h) => `<i style="--h:${h.toFixed(3)}"></i>`).join('');
  $('.bars.up').innerHTML = up.map((h) => `<i style="--h:${h}"></i>`).join('');
  const lerpAt = (a: number[], f: number) => { const k = Math.min(a.length - 2, Math.floor(f)); return a[k] + (a[k + 1] - a[k]) * (f - k); };
  const charts = $$('.num').map((card, c) => ({
    bars: $$('i', $('.bars', card)), hs: c ? up : dn, v: $('.n-v', card), t0: Infinity, shown: '',
    say: c
      ? (f: number) => `x${(1 + (lerpAt(up, f) - up[0]) / (up[13] - up[0])).toFixed(1).replace(/\.0$/, '')}`
      : (f: number) => `${Math.round(lerpAt(down, f))} min`,
  }));
  const outC = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
  const STEP = 0.1, RISE = 0.55, END = STEP * 13 + RISE;
  const at = (ch: (typeof charts)[number], t: number) => {
    const n = ch.bars.length;
    // like a progress bar: night after night grows straight to its own height, left to right
    ch.bars.forEach((b, k) => { b.style.transform = `scaleY(${outC((t - k * STEP) / RISE).toFixed(4)})`; });
    // the figure counts along with the newest bar
    const s = ch.say(clamp((t - RISE * 0.4) / (STEP * (n - 1))) * (n - 1));
    if (s !== ch.shown) { ch.shown = s; ch.v.textContent = s; }
  };
  charts.forEach((ch) => at(ch, 0));
  hooks.why = () => {
    const t = performance.now() + 380;
    charts.forEach((ch, c) => { ch.t0 = t + c * 260; if (calm) at(ch, 99); });
  };
  figTick = (now) => {
    if (calm) return;
    for (const ch of charts) {
      if (now < ch.t0) continue;
      const t = (now - ch.t0) / 1000;
      at(ch, t);
      if (t > END + 0.1) ch.t0 = Infinity;
    }
  };
}

// ------------------------------------------------------------------ loop --
let last = performance.now();
const born = last;
function frame(now: number) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = Math.max(last, now);
  lenis?.raf(now);
  breath(calm ? 0 : dt);
  const time = (now - born) / 1000;
  for (const s of [hero, close]) {
    if (!s.vis) continue;
    const k = 1 - Math.exp(-dt * 2.5);
    s.px += (s.tx - s.px) * k; s.py += (s.ty - s.py) * k;
    const p = place(s);
    const br = s === hero ? b : 0.3 + 0.3 * auto(time);
    // soft focus like a dreamy photograph; breathing in brings it a little closer to sharp
    const focus = s === hero ? 0.03 + 0.24 * br : 0.14;
    s.cloud.draw(p.cx - s.px * 16, p.cy - s.py * 10, p.w, time, br, 0, s.px * 0.004, s.py * 0.003, focus,
      { ...p.far, cx: p.far.cx - s.px * 6, cy: p.far.cy - s.py * 4 });
    if (s.cloud.ready && !s.sec.classList.contains('lit')) s.sec.classList.add('lit');
  }
  eveTick(dt);
  figTick(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
