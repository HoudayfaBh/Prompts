// LEEWARD: a minute-by-minute weather API, on hairline-ruled ink.
// One signature graphic, a grainy filled-contour pressure map, painted from one
// fixed WebGL canvas (field.ts) into every surface that needs it:
//   hero        the question sits in the calm eye of a low; the rings dent toward the cursor
//               and turn around the card while it answers
//   evening     a sticky map: scrolling is time, a rain front crosses it toward "you"
//   places      a numbered index; the open row shows its sentence and its own map strip
//   wordmark    the map flows through the letters of a giant LEEWARD at the end
import '@fontsource-variable/geist';
import '@fontsource/martian-mono/400.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import Lenis from 'lenis';
import { Field, type Mode, type View } from './field';

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/]site[\\/]leeward[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/leeward/');
  if (!mine) return new Promise<void>(() => {});
});

const $ = <T extends Element = HTMLElement>(q: string, r: ParentNode = document) => r.querySelector(q) as T;
const $$ = <T extends Element = HTMLElement>(q: string, r: ParentNode = document) => [...r.querySelectorAll(q)] as T[];
const lite = matchMedia('(pointer: coarse), (max-width: 760px)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- scroll --
const lenis = calm ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
$$<HTMLAnchorElement>('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  const id = a.getAttribute('href')!.slice(1);
  const el = id && document.getElementById(id);
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { duration: 1.6 }); else el.scrollIntoView();
}));

// ----------------------------------------------------------------- views --
const field = new Field($<HTMLCanvasElement>('canvas.gl'), lite ? 0.75 : 1);
interface Live { v: View; hover: boolean }
const live: Live[] = [];
for (const el of $$('[data-view]')) {
  const mode = el.dataset.view as Mode;
  const row = el.closest<HTMLElement>('.row');
  const src = row ?? el;
  const o: Partial<View> = { lo: parseFloat(src.dataset.lo ?? '0'), hi: parseFloat(src.dataset.hi ?? '1') };
  if (mode === 'field') Object.assign(o, { bands: 15, intro: 0, seed: 3.7 });
  if (mode === 'front') Object.assign(o, { bands: 9, gap: 0.55, seed: 8.2, lo: 0, hi: 1 });
  if (mode === 'card') Object.assign(o, { bands: row ? 6 : 9, gap: row ? 0 : 0.7, seed: Math.random() * 20 });
  if (row) o.clip = $<HTMLElement>('.row-in', row);
  const l: Live = { v: field.add(el, mode, o), hover: false };
  el.addEventListener('pointerenter', () => { l.hover = true; });
  el.addEventListener('pointerleave', () => { l.hover = false; });
  live.push(l);
}

const ptr = { x: -9999, y: -9999 };
addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; }, { passive: true });
addEventListener('resize', () => field.resize());

// ------------------------------------------------------------- ask demo --
const ASKS = [
  { place: 'Lisbon', q: 'Will the 17:40 ferry to Seixal stay dry?', a: 'Rain reaches the river at 17:52, twelve minutes after you sail. It stays light, under half a millimetre. A jacket, not an umbrella.' },
  { place: 'Porto', q: 'Can the crew finish the roof before the gusts?', a: 'Gusts pass 40 km/h at roof height from 15:20. You have until three. Tie down the sheets first, they lift before the tiles do.' },
  { place: 'Douro', q: 'Is tomorrow morning dry enough to pick?', a: 'Dry from 06:00 to 13:40, with dew off the north rows by eight. Start on the south slope and work up.' },
];
const ask = $('.ask');
const qText = $('.q-text', ask);
const aBox = $('.a', ask);
const placeName = $('.place-name', ask);
const chips = $$<HTMLButtonElement>('.chip');
const ring = $<SVGCircleElement>('.send .ring', ask);
const RING = 116.3;
let run = 0;
let answeredAt = -1;

async function play(i: number) {
  const id = ++run;
  chips.forEach((c, k) => { c.classList.toggle('on', k === i); c.setAttribute('aria-selected', String(k === i)); });
  const { place, q, a } = ASKS[i];
  ring.style.transition = 'stroke-dashoffset 0.5s ease';
  ring.style.strokeDashoffset = String(RING);
  if (calm) { ask.classList.remove('answering'); placeName.textContent = place; qText.textContent = q; aBox.textContent = a; return; }
  // the last question and answer lift away before the next one is typed
  if (qText.textContent || aBox.textContent) {
    ask.classList.add('leaving');
    await wait(480);
    if (id !== run) return;
  }
  ask.classList.remove('answering');
  qText.textContent = ''; aBox.textContent = '';
  placeName.textContent = place;
  ask.classList.remove('leaving');
  await wait(260);
  for (let c = 1; c <= q.length; c++) {
    if (id !== run) return;
    qText.textContent = q.slice(0, c);
    await wait(26 + Math.random() * 34 + (q[c - 1] === ' ' ? 30 : 0));
  }
  await wait(380);
  if (id !== run) return;
  ask.classList.add('answering');
  answeredAt = performance.now();
  const words = a.split(' ');
  aBox.innerHTML = words.map((w) => `<span>${w}</span>`).join(' ');
  const spans = $$('span', aBox);
  const hold = 7200;
  requestAnimationFrame(() => {
    ring.style.transition = `stroke-dashoffset ${hold + words.length * 75}ms linear`;
    ring.style.strokeDashoffset = '0';
  });
  // stagger by CSS delay, so the words rise on the compositor's clock, not on timers
  spans.forEach((s, k) => { s.style.transitionDelay = `${k * 55}ms`; });
  void aBox.offsetWidth;
  spans.forEach((s) => s.classList.add('on'));
  await wait(spans.length * 55 + 600);
  if (id !== run) return;
  await wait(hold);
  if (id !== run) return;
  play((i + 1) % ASKS.length);
}
chips.forEach((c, k) => c.addEventListener('click', () => play(k)));
$('.send', ask).addEventListener('click', () => play(Math.max(0, chips.findIndex((c) => c.classList.contains('on')))));

// --------------------------------------------------------------- evening --
const evMap = $('.ev-map');
const youPin = $('.you');
const evRows = $$('.ev');
let front = 0;

// ---------------------------------------------------------------- places --
const rows = $$('.row');
const openRow = (row: HTMLElement) => rows.forEach((r) => {
  const on = r === row;
  r.classList.toggle('open', on);
  $('.row-head', r).setAttribute('aria-expanded', String(on));
});
rows.forEach((r) => {
  $('.row-head', r).addEventListener('click', () => openRow(r));
  // open on a resting hover only: opening a row moves the rows under a passing cursor
  let t = 0;
  if (!lite) {
    r.addEventListener('pointerenter', () => { clearTimeout(t); t = window.setTimeout(() => openRow(r), 160); });
    r.addEventListener('pointerleave', () => clearTimeout(t));
  }
});

// ---------------------------------------------------------------- reveal --
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  e.target.classList.add('in');
  io.unobserve(e.target);
}), { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
$$('.reveal').forEach((el) => io.observe(el));

// ----------------------------------------------------------------- frame --
let last = performance.now();
let introAt = Infinity;
// ------------------------------------------------------------------ hero --
// a probe reads the chart under the cursor: the point, its pressure and the wind around the low
const hero = $('.hero');
const probe = $('.probe'), prSay = $('.pr-say');
const pr = { x: -999, y: -999 };
let probeOn = false;
hero.addEventListener('pointermove', (e) => { probeOn = !(e.target as HTMLElement).closest('.eye-in'); });
hero.addEventListener('pointerleave', () => { probeOn = false; });
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const readChart = (x: number, y: number, w: number, h: number) => {
  // the same ellipse the shader draws its isobars from (lengths in hero heights)
  const A = w / h, k = clamp((A - 0.6) / 0.6), kk = k * k * (3 - 2 * k);
  const dx = (x - w / 2) / h, dy = (y - h / 2) / h;
  const e = Math.hypot(dx / (A * (0.46 - 0.12 * kk)), dy / (0.42 - 0.07 * kk));
  const hpa = Math.round(1009 + Math.max(-0.03, (e - 1) * 0.95) * 30);
  const kmh = Math.round(6 + 22 * Math.exp(-(((e - 1.05) / 0.55) ** 2)));
  // air turns anticlockwise around a low and leans a little inward; name where it comes from
  const ux = dx, uy = -dy, l = Math.hypot(ux, uy) || 1;
  const tx = (-uy * 0.94 - ux * 0.34) / l, ty = (ux * 0.94 - uy * 0.34) / l;
  const deg = (Math.atan2(-tx, -ty) * 180) / Math.PI;
  const dir = COMPASS[Math.round(((deg + 360) % 360) / 45) % 8];
  return `${hpa} hPa, ${kmh < 12 ? 'light wind' : kmh < 22 ? 'breeze' : 'strong wind'} from the ${dir}`;
};
let clock = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  lenis?.raf(now);
  if (!calm) clock += dt;
  const vh = innerHeight;

  const hr = hero.getBoundingClientRect();
  if (hr.bottom > 0) {
    const inHero = ptr.y > hr.top && ptr.y < hr.bottom && !lite;
    probe.classList.toggle('on', inHero && probeOn);
    if (inHero) {
      pr.x = pr.x < -900 ? ptr.x : damp(pr.x, ptr.x, 14, dt);
      pr.y = pr.y < -900 ? ptr.y - hr.top : damp(pr.y, ptr.y - hr.top, 14, dt);
      probe.style.transform = `translate3d(${(pr.x - hr.left).toFixed(1)}px, ${pr.y.toFixed(1)}px, 0)`;
      probe.classList.toggle('flip', pr.x - hr.left > hr.width - 240);
      const say = readChart(ptr.x - hr.left, ptr.y - hr.top, hr.width, hr.height);
      if (prSay.textContent !== say) prSay.textContent = say;
    }
  }

  // the low turns while an answer is on screen
  const st = answeredAt < 0 ? 99 : (now - answeredAt) / 1000;
  const swell = st < 0.9 ? ease(st / 0.9) : st < 5 ? 1 : 1 - ease((st - 5) / 2.5);

  // the evening: the list is time. Its position under the screen's middle, as a fractional row
  // index, walks the front; it reaches the pin exactly when 17:52 is the active row.
  const mid = vh * 0.5;
  const centres = evRows.map((r) => { const b = r.getBoundingClientRect(); return b.top + Math.min(b.height, 260) / 2; });
  let fi = 0;
  if (mid >= centres[centres.length - 1]) fi = centres.length - 1;
  else for (let k = 0; k < centres.length - 1; k++) if (mid >= centres[k] && mid < centres[k + 1]) fi = k + (mid - centres[k]) / (centres[k + 1] - centres[k]);
  const prog = fi / (evRows.length - 1);
  front = calm ? prog : damp(front, prog, 5, dt);
  const best = Math.round(fi);
  evRows.forEach((r, k) => r.classList.toggle('on', k === best));
  evMap.classList.toggle('wet', best === evRows.length - 1);

  for (const l of live) {
    const v = l.v;
    const r = v.el.getBoundingClientRect();
    if (r.bottom < -50 || r.top > vh + 50) continue;
    const inside = ptr.x >= r.left && ptr.x <= r.right && ptr.y >= r.top && ptr.y <= r.bottom;
    const lx = ptr.x - r.left, ly = ptr.y - r.top;
    const follow = (k: number) => {
      v.ptr[0] = v.ptr[0] < -900 ? lx : damp(v.ptr[0], lx, k, dt);
      v.ptr[1] = v.ptr[1] < -900 ? ly : damp(v.ptr[1], ly, k, dt);
    };
    switch (v.mode) {
      case 'field':
        v.intro = calm ? 1 : ease(clamp((now - introAt) / 1600));
        follow(5);
        v.ptrOn = damp(v.ptrOn, inside && !lite ? 1 : 0, 3, dt);
        v.energy = damp(v.energy, swell, 3, dt);
        v.speed = lite ? 0.7 : 1;
        break;
      case 'front':
        // the front is time: walk it from far left (16:30) to past the pin (17:52)
        v.storm[0] = front;
        v.storm[1] = youPin.offsetLeft / Math.max(1, evMap.clientWidth);
        follow(5);
        v.ptrOn = damp(v.ptrOn, inside && !lite ? 1 : 0, 3, dt);
        break;
      case 'card':
        v.energy = damp(v.energy, l.hover ? 1 : 0, 2.2, dt);
        follow(4);
        v.ptrOn = damp(v.ptrOn, inside && !lite ? 1 : 0, 3, dt);
        v.speed = 1 + v.energy * 1.2;
        break;
    }
  }
  field.render(clock);
  requestAnimationFrame(frame);
}

// -------------------------------------------------------------------- go --
document.fonts.ready.then(() => {
  document.body.classList.remove('boot');
  introAt = performance.now() + 120;
  setTimeout(() => play(0), calm ? 0 : 1000);
});
requestAnimationFrame(frame);
