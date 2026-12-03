import '@fontsource-variable/imbue/standard.css';
import '@fontsource/pinyon-script/400.css';
import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import Lenis from 'lenis';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const inOutQuint = (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - Math.pow(-2 * t + 2, 5) / 2);

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (k: string) => `${base}calea/${k}${lite ? '-s' : ''}.webp`;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]calea|public[\\/]calea)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/calea/');
  if (!mine) { console.info('[calea] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);
document.documentElement.classList.toggle('lite', lite);

for (const img of $$<HTMLImageElement>('img[data-src]')) img.src = src(img.dataset.src!);
for (const el of $$('.peek-in')) el.style.backgroundImage = `url(${src(el.dataset.k!)})`;

// ---------------------------------------------------------------- reveals
/** Letters: every text node becomes words of letter spans, each with its own delay. */
function splitChars(el: HTMLElement, step = 0.034) {
  let i = 0;
  const walk = (n: Node) => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      (n.textContent ?? '').split(/(\s+)/).forEach((w) => {
        if (!w) return;
        if (/^\s+$/.test(w)) { frag.append(' '); return; }
        const wd = document.createElement('span');
        wd.className = 'wd';
        for (const c of w) {
          const ch = document.createElement('span');
          ch.className = 'ch';
          ch.textContent = c;
          ch.style.setProperty('--d', `${(i++ * step).toFixed(3)}s`);
          wd.append(ch);
        }
        frag.append(wd);
      });
      n.parentNode!.replaceChild(frag, n);
    } else [...n.childNodes].forEach(walk);
  };
  [...el.childNodes].forEach(walk);
}
/** Lines: measured after the fonts load, each line wrapped in its own mask. */
function splitLines(el: HTMLElement) {
  const text = (el.dataset.txt ??= el.textContent!.trim().replace(/\s+/g, ' '));
  el.innerHTML = text.split(' ').map((w) => `<span class="wd">${w}</span>`).join(' ');
  const lines: string[][] = [];
  let top = -1e9;
  for (const w of $$('.wd', el)) {
    if (Math.abs(w.offsetTop - top) > 4) { lines.push([]); top = w.offsetTop; }
    lines[lines.length - 1].push(w.textContent!);
  }
  el.innerHTML = lines.map((l, i) => `<span class="lm"><span class="li" style="--d:${(i * 0.09).toFixed(2)}s">${l.join(' ')}</span></span>`).join('');
}
for (const el of $$('[data-rv="chars"]')) splitChars(el, el.classList.contains('wordmark') ? 0.07 : 0.034);
const lineEls = $$('[data-rv="lines"]');

// Revealed as they come into view, and again when you come back down to them.
// Inside pinned plates the scroll decides instead.
const manual = new Set($$('.s-hero .rv, .s-grow .rv, .s-house .rv, .s-dusk .rv'));
// A fully clipped element never counts as visible, so script lines are watched through their parent.
const watched = new Map<Element, Element[]>();
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const below = e.boundingClientRect.top > innerHeight * 0.5 || e.boundingClientRect.left > innerWidth * 0.5;
    for (const el of watched.get(e.target) ?? []) {
      if (e.isIntersecting) setIn(el, true);
      else if (below) setIn(el, false);
    }
  }
}, { rootMargin: '0px -4% -9% 0px' });
function watch(el: Element) {
  const t = el.getAttribute('data-rv') === 'script' ? el.parentElement! : el;
  if (!watched.has(t)) { watched.set(t, []); io.observe(t); }
  watched.get(t)!.push(el);
}
const setIn = (el: Element, on: boolean) => { if (el.classList.contains('in') !== on) el.classList.toggle('in', on); };

// ---------------------------------------------------------------- plates that rise over plates
type Sec = { el: HTMLElement; name: string; stage: HTMLElement; hold: number; top: number; h: number; shade?: HTMLElement; join: boolean; side: boolean };
const secs: Sec[] = $$('.sec').map((el) => ({
  el, name: el.dataset.sec!, stage: $('.stage', el), hold: parseFloat(el.dataset.pin ?? '0'), top: 0, h: 0,
  join: el.hasAttribute('data-join'), side: el.hasAttribute('data-side'),
}));
const S = Object.fromEntries(secs.map((s) => [s.name, s])) as Record<string, Sec>;
secs.forEach((s, i) => {
  const next = secs[i + 1];
  if (next && !next.join) { const d = document.createElement('i'); d.className = 'shade'; s.stage.append(d); s.shade = d; }
});
const track = $('.track');
let vw = innerWidth, vh = innerHeight;
const offs = new Map<Element, { s: Sec; off: number; h: number }>();
function measure(el: HTMLElement, s: Sec) {
  let o = 0;
  for (let n: HTMLElement | null = el; n && n !== s.stage; n = n.offsetParent as HTMLElement | null) o += n.offsetTop;
  offs.set(el, { s, off: o, h: el.offsetHeight });
}

// ---------------------------------------------------------------- the coast: a shoreline with its distances
const route = (() => {
  const path = $<SVGPathElement>('.route .shore');
  const list = $('.stops');
  const panel = $('.p-route');
  const stops = [
    { f: 0.05, name: 'Liberia airport', say: '45 min by road' },
    { f: 0.22, name: 'Nosara', say: '20 min' },
    { f: 0.4, name: 'The marina', say: '12 min by boat' },
    { f: 0.58, name: '', say: 'Caléa', home: true },
    { f: 0.76, name: 'Playa Escondida', say: '4 min on foot' },
    { f: 0.93, name: 'The reef', say: 'a short swim' },
  ].map((s) => {
    const li = document.createElement('li');
    li.innerHTML = s.home ? `<svg aria-hidden="true"><use href="#mark"/></svg><b>${s.say}</b>` : `<b>${s.name}</b><span>${s.say}</span>`;
    if (s.home) li.classList.add('home');
    list.append(li);
    return { ...s, li };
  });
  const total = path.getTotalLength();
  for (const s of stops) {
    const p = path.getPointAtLength(s.f * total);
    s.li.style.left = `${(p.x / 1600) * 100}%`;
    s.li.style.top = `${(p.y / 240) * 100}%`;
  }
  path.setAttribute('pathLength', '1');
  path.style.strokeDasharray = '1 1';
  path.style.strokeDashoffset = '1';
  let last = -1;
  return {
    /** x: the track's translation. The shore is drawn as its panel crosses the screen. */
    draw(x: number) {
      const left = panel.offsetLeft + x;
      const p = Math.round(clamp((vw * 0.95 - left) / (panel.offsetWidth * 0.98)) * 1000) / 1000;
      if (p === last) return;
      last = p;
      path.style.strokeDashoffset = (1 - p).toFixed(4);
      for (const s of stops) s.li.classList.toggle('on', s.f < p - 0.01);
    },
  };
})();

function layout() {
  vw = innerWidth; vh = innerHeight;
  for (const el of lineEls) splitLines(el);
  secs.forEach((s, i) => {
    const next = secs[i + 1];
    s.h = s.stage.offsetHeight;
    if (s.side) s.hold = Math.max(0, track.scrollWidth - vw) / vh;
    s.stage.style.top = `${Math.min(0, vh - s.h)}px`;
    s.el.style.height = `${s.h + s.hold * vh + (next && !next.join ? vh : 0)}px`;
    s.el.style.marginTop = i === 0 || s.join ? '' : `${-vh}px`;
  });
  secs.forEach((s) => { s.top = s.el.offsetTop; });
  for (const [el, o] of offs) measure(el as HTMLElement, o.s);
  placeSpots();
  maxScroll = document.documentElement.scrollHeight - vh;
}
let maxScroll = 1;

// ---------------------------------------------------------------- points on the hero picture
// Placed in picture coordinates through the same cover crop as the <img>, then moved with it.
const spots = $('.spots');
const spotItems = $$('.spots li');
function placeSpots() {
  const im = $<HTMLImageElement>('.window img');
  const iw = im.naturalWidth, ih = im.naturalHeight;
  if (!iw) return;
  const sc = Math.max(vw / iw, vh / ih), dw = iw * sc, dh = ih * sc;
  const ox = (vw - dw) * 0.46, oy = (vh - dh) * 0.62;
  for (const li of spotItems) {
    const [fx, fy] = li.dataset.at!.split(',').map(Number);
    li.style.left = `${(ox + fx * dw).toFixed(1)}px`;
    li.style.top = `${(oy + fy * dh).toFixed(1)}px`;
  }
}
// A tap opens one label at a time (hover does it on desktop).
for (const li of spotItems) li.querySelector('button')!.addEventListener('click', () => {
  const open = !li.classList.contains('open');
  spotItems.forEach((o) => o.classList.toggle('open', o === li && open));
});
$('.feature-x').addEventListener('click', () => $('.feature').classList.add('closed'));

// ---------------------------------------------------------------- the clock and the sun at Punta Caléa
const LAT = 9.95, LON = -85.65, TZ = 'America/Costa_Rica'; // UTC-6, no daylight saving
const fmt = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;
/** Today's date and minutes since midnight in Costa Rica. */
function hereNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, min: +p.hour * 60 + +p.minute };
}
/** Sunset in local minutes (NOAA approximation, good to a minute or two). */
function sunset(y: number, m: number, d: number) {
  const n = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5);
  const B = (2 * Math.PI * (n - 81)) / 365;
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const dec = (23.44 * Math.PI / 180) * Math.sin((2 * Math.PI * (284 + n)) / 365);
  const lat = LAT * Math.PI / 180;
  const cosH = (Math.sin(-0.833 * Math.PI / 180) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec));
  const H = Math.acos(clamp(cosH, -1, 1)) * 180 / Math.PI;
  return 720 - 4 * LON - eot - 360 + 4 * H;
}
const book = (() => {
  const days = $('.days');
  const now = hereNow();
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const list = [1, 2, 3, 4].map((k) => {
    const dt = new Date(Date.UTC(now.y, now.m - 1, now.d + k));
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate(), name: names[dt.getUTCDay()] };
  });
  let picked = -1;
  const btns = list.map((x, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', 'false');
    b.innerHTML = `${x.name}<b>${x.d}</b>`;
    b.addEventListener('click', () => { picked = picked === i ? -1 : i; render(); });
    days.append(b);
    return b;
  });
  const q = (s: string) => $(`[${s}]`);
  function render() {
    const t = hereNow();
    btns.forEach((b, i) => b.setAttribute('aria-checked', String(i === picked)));
    const day = picked < 0 ? { y: t.y, m: t.m, d: t.d } : list[picked];
    const ss = sunset(day.y, day.m, day.d);
    q('data-book-day').textContent = picked < 0 ? 'Tonight' : `${list[picked].name} ${list[picked].d}`;
    q('data-book-sunset').textContent = fmt(ss);
    q('data-book-arrive').textContent = fmt(ss - 60);
    let left = '';
    if (picked < 0) {
      const mins = ss - t.min;
      left = mins > 0 ? `sunset in ${Math.floor(mins / 60)} h ${Math.round(mins % 60)} min` : 'the sun has set';
    } else left = 'gates open at the pavilion';
    q('data-book-left').textContent = left;
    const label = picked < 0 ? 'Request a viewing' : `Request ${list[picked].name} ${list[picked].d}`;
    const cta = q('data-book-cta') as HTMLAnchorElement;
    cta.textContent = label;
    cta.href = `mailto:viewings@calea.example?subject=${encodeURIComponent(`Viewing, ${picked < 0 ? 'any evening' : `${list[picked].name} ${list[picked].d}`}`)}`;
    q('data-now').textContent = fmt(t.min);
    q('data-sunset').textContent = fmt(sunset(t.y, t.m, t.d));
  }
  render();
  setInterval(render, 20_000);
  return { render };
})();
void book;
$('.book').addEventListener('submit', (e) => e.preventDefault());
function stageTop(s: Sec, y: number) {
  const run = Math.max(0, s.h - vh);
  const drift = s.shade && s.name !== 'homes' ? clamp((y - s.top - run - s.hold * vh) / vh) * 0.3 * vh : 0;
  return s.top - Math.min(y, s.top + run) - drift;
}
const vt = (el: Element, y: number) => { const o = offs.get(el)!; return stageTop(o.s, y) + o.off; };
function where(s: Sec, y: number) {
  const run = Math.max(0, s.h - vh);
  return {
    enter: clamp((y - (s.top - vh)) / vh),
    t: s.hold > 0 ? clamp((y - s.top - run) / (s.hold * vh)) : 1,
    cover: clamp((y - s.top - run - s.hold * vh) / vh),
    on: y > s.top - vh * 1.05 && y < s.top + s.h + s.hold * vh + vh * 0.05,
  };
}

// ---------------------------------------------------------------- scroll
const lenis = touch || still ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, anchors: false });
document.body.classList.add('locked');
lenis?.stop();
const go = (y: number) => { if (lenis) lenis.scrollTo(y, { duration: 2.2, force: true }); else scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' }); };
const targets: Record<string, () => number> = {
  top: () => 0,
  concept: () => S.concept.top + vh * 0.15,
  coast: () => S.coast.top,
  homes: () => S.homes.top + vh * 0.2,
  visit: () => S.dusk.top + S.dusk.hold * vh * 0.75,
};
for (const a of $$('[data-go]')) a.addEventListener('click', (e) => { e.preventDefault(); go(targets[a.dataset.go!]?.() ?? 0); });

// ---------------------------------------------------------------- cursor
const mouse = { nx: 0, ny: 0, sx: 0, sy: 0 };
if (!touch) addEventListener('pointermove', (e) => {
  mouse.nx = (e.clientX / vw) * 2 - 1; mouse.ny = (e.clientY / vh) * 2 - 1;
}, { passive: true });

// ---------------------------------------------------------------- residences: hover a kind, see it
const rows = $$('.homes li');
const peeks = $$('.peek-in');
const peek = $('.peek');
let hovered: HTMLElement | null = null, shown = '';
rows.forEach((r) => {
  r.addEventListener('pointerenter', () => { hovered = r; });
  r.addEventListener('pointerleave', () => { if (hovered === r) hovered = null; });
});
function showHome(k: string) {
  if (k === shown) return;
  for (const p of peeks) {
    if (p.dataset.k === k) { p.classList.remove('off'); p.classList.add('on'); }
    else if (p.classList.contains('on')) {
      p.classList.remove('on'); p.classList.add('off');
      const el = p; setTimeout(() => { if (!el.classList.contains('on')) el.classList.remove('off'); }, 1100);
    }
  }
  rows.forEach((r) => r.classList.toggle('on', r.dataset.img === k));
  shown = k;
}
let peekY = 0;

// ---------------------------------------------------------------- elements driven each frame
const E = {
  bar: $('.bar'),
  window: $('.window'), heroImg: $('.window img'), heroType: $('.hero-type'), heroRv: $$('.s-hero .rv'),
  flame: $('.b-flame'),
  grow: $('.grow'), growImg: $('.grow img'), quoteRv: $$('.quote .rv'),
  photoImg: $('.p-photo img'), coveImg: $('.p-cove img'), hibiscus: $('.b-hibiscus'),
  houseImg: $('.house-photo img'), houseList: $$('.house-list .rv'), houseSay: $$('.house-say .rv'),
  panel: $('.panel-green'), inset: $('.panel-green .inset img'), small: $('.breathe-small'), frangipani: $('.b-frangipani'),
  duskStage: S.dusk.stage, duskPhoto: $('.dusk-photo'), duskRv: $$('.s-dusk .rv'),
  flame2: $('.b-flame2'),
};
const tf = (el: HTMLElement, v: string) => { if ((el as any)._tf !== v) { el.style.transform = v; (el as any)._tf = v; } };
E.houseList.forEach((el, i) => el.style.setProperty('--d', `${(i * 0.12).toFixed(2)}s`));
// The hero's furniture arrives after the title, one piece at a time.
[['.conditions', 0.5], ['.avail', 0.9], ['.feature', 1.25], ['.hero-foot', 1.4]].forEach(([s, d]) => $(s as string).style.setProperty('--d', `${d}s`));
const duskImg = $<HTMLImageElement>('.dusk-photo .night');
const rail = { el: $('.rail'), n: $('[data-rail]'), fill: $('.rail s'), last: '' };
const chapterOf: Record<string, number> = { hero: 1, concept: 2, grow: 2, coast: 3, house: 4, breathe: 5, homes: 6, dusk: 7, foot: 7 };

let intro = 0, started = false, t0 = 0, last = performance.now();

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  lenis?.raf(now);
  const y = lenis ? lenis.animatedScroll : scrollY;
  const time = now / 1000;
  if (started) intro = clamp((now - t0) / 3300);
  mouse.sx = damp(mouse.sx, mouse.nx, 2.6, dt);
  mouse.sy = damp(mouse.sy, mouse.ny, 2.6, dt);
  const mx = mouse.sx, my = mouse.sy;

  for (const s of secs) {
    if (!s.shade) continue;
    const w = where(s, y);
    if (!w.on) continue;
    // The residences stay put while the evening opens over them.
    if (s.name !== 'homes') tf(s.stage, w.cover > 0 ? `translate3d(0,${(-w.cover * 0.3 * vh).toFixed(1)}px,0)` : '');
    s.shade.style.opacity = (w.cover * 0.32).toFixed(3);
  }
  let tone: 'ink' | 'light' = where(S.hero, y).cover < 0.6 && intro > 0.55 ? 'light' : 'ink';

  // ---- 1. Arrival: a line of horizon opens into the view.
  {
    const w = where(S.hero, y);
    if (w.on) {
      const a = inOutQuint(span(intro, 0, 0.36));
      const b = inOutQuint(span(intro, 0.3, 0.9));
      const side = 50 - a * 43 - b * 7;
      // The slit sits on the photo's horizon (64.5% down the picture), wherever the crop puts it.
      const im = E.heroImg as HTMLImageElement, iw = im.naturalWidth || 16, ih = im.naturalHeight || 9;
      const sc = Math.max(vw / iw, vh / ih), dh = ih * sc;
      const zoom = 1.28 - 0.25 * outCubic(span(intro, 0.3, 1));
      const hy = clamp(0.5 + ((0.645 * dh - (dh - vh) * 0.62) / vh - 0.5) * zoom, 0.05, 0.95) * 100;
      const top = hy * (1 - b), bottom = (100 - hy - 0.6) * (1 - b);
      E.window.style.clipPath = intro >= 1 ? 'none' : `inset(${top.toFixed(2)}% ${side.toFixed(2)}% ${bottom.toFixed(2)}% ${side.toFixed(2)}%)`;
      const s = inOut(clamp(w.t + w.cover * 0.4));
      tf(E.heroImg, `translate3d(${(-mx * 0.5).toFixed(3)}vw,${(-my * 0.4 - s * 4).toFixed(3)}vh,0) scale(${(1.28 - 0.25 * outCubic(span(intro, 0.3, 1)) + s * 0.07).toFixed(4)})`);
      tf(E.heroType, `translate3d(0,${(-s * 16).toFixed(2)}vh,0)`);
      tf(spots, E.heroImg.style.transform);
      spots.classList.toggle('on', intro > 0.85 && s < 0.5);
      for (const el of E.heroRv) setIn(el, intro > 0.5);
    }
  }

  // ---- 2. Concept, then the terrace grows out of a small picture.
  {
    const w = where(S.concept, y);
    if (w.on) tf(E.flame, `translate3d(${(mx * -0.6).toFixed(3)}vw,${(stageTop(S.concept, y) * -0.08).toFixed(1)}px,0) scaleX(-1) rotate(${(Math.sin(time * 0.45) * 1.2).toFixed(2)}deg)`);
    const g = where(S.grow, y);
    if (g.on) {
      const p = inOut(span(g.enter * 0.4 + g.t * 0.6, 0.15, 0.7));
      const fw = mix(lite ? 0.78 : 0.3, 1, p) * vw;
      const fh = mix(lite ? 0.28 : 0.3 * 0.5625 * (vw / vh), 1, p) * vh;
      const ix = (vw - fw) / 2, iy = (vh - fh) / 2;
      E.grow.style.clipPath = p >= 1 ? 'none' : `inset(${iy.toFixed(1)}px ${ix.toFixed(1)}px ${iy.toFixed(1)}px ${ix.toFixed(1)}px)`;
      tf(E.growImg, `translate3d(${(-mx * 0.4).toFixed(3)}vw,${(-my * 0.3).toFixed(3)}vh,0) scale(${(1.25 - 0.22 * p).toFixed(4)})`);
      E.grow.style.setProperty('--q', span(g.t, 0.5, 0.72).toFixed(3));
      for (const el of E.quoteRv) setIn(el, g.t > 0.58);
      if (g.enter >= 1 && p > 0.6 && g.cover < 0.5) tone = 'light';
    }
  }

  // ---- 3. The coast, sideways.
  {
    const w = where(S.coast, y);
    if (w.on) {
      const x = -w.t * Math.max(0, track.scrollWidth - vw);
      tf(track, `translate3d(${x.toFixed(1)}px,0,0)`);
      tf(E.photoImg, `translate3d(${(x * 0.05).toFixed(1)}px,0,0) scale(1.22)`);
      tf(E.coveImg, `translate3d(${(x * 0.04 + vw * 0.08).toFixed(1)}px,0,0) scale(1.24)`);
      tf(E.hibiscus, `translate3d(0,${((1 - w.enter) * 20).toFixed(2)}vh,0) rotate(${(Math.sin(time * 0.4) * 1.6).toFixed(2)}deg)`);
      route.draw(x);
    }
  }

  // ---- 4. The house.
  {
    const w = where(S.house, y);
    if (w.on) {
      tf(E.houseImg, `translate3d(${(-mx * 0.5).toFixed(3)}vw,${(-my * 0.35).toFixed(3)}vh,0) scale(${(1.16 - 0.14 * outCubic(clamp(w.enter * 0.5 + w.t * 0.5))).toFixed(4)})`);
      for (const el of E.houseList) setIn(el, w.enter > 0.75);
      for (const el of E.houseSay) setIn(el, w.enter > 0.95 && w.t > 0.06);
      if (w.enter > 0.96) tone = 'light';
    }
  }

  // ---- 5. Room to breathe: rises on a curve that flattens; the green panel lags behind.
  {
    const w = where(S.breathe, y);
    if (w.on) {
      const r = 95 + 70 * outCubic(w.enter);
      S.breathe.stage.style.clipPath = w.enter < 1 ? `ellipse(${r.toFixed(1)}% 170% at 50% 170%)` : '';
      const st = stageTop(S.breathe, y);
      if (!lite) {
        tf(E.panel, `translate3d(0,${(st * -0.16).toFixed(1)}px,0)`);
        tf(E.small, `translate3d(0,${(st * 0.12).toFixed(1)}px,0)`);
        tf(E.inset, `translate3d(0,${(st * -0.05).toFixed(1)}px,0) scale(1.14)`);
      }
      tf(E.frangipani, `rotate(${(Math.sin(time * 0.5) * 1.8 + mx * 2).toFixed(2)}deg)`);
    }
  }

  // ---- 6. Residences.
  {
    const w = where(S.homes, y);
    if (w.on) {
      let pick = hovered;
      if (!pick) {
        let best = 1e9;
        for (const r of rows) { const d = Math.abs(vt(r, y) + offs.get(r)!.h / 2 - vh * 0.5); if (d < best) { best = d; pick = r; } }
      }
      if (pick) {
        showHome(pick.dataset.img!);
        if (!lite) {
          const o = offs.get(pick)!, ph = offs.get(peek)!.h;
          const target = clamp(o.off + o.h / 2 - ph / 2, offs.get(rows[0])!.off - 30, S.homes.h - ph - vh * 0.12);
          peekY = damp(peekY, target, 4, dt);
          tf(peek, `translate3d(${hovered ? (mx * 0.8).toFixed(2) : 0}vw,${peekY.toFixed(1)}px,0)`);
        }
      }
    }
  }

  // ---- 7. Dusk, then contact.
  {
    const w = where(S.dusk, y);
    // The evening opens the way the day did in the hero, driven by the scroll instead of the clock:
    // a line on the horizon stretches sideways, then opens up and down while the picture settles.
    // The plate is held in place while it opens, and hidden entirely until the line starts, so
    // nothing is left on screen above it. Checked every frame, not only near it.
    const la = inOutQuint(span(w.enter, 0.04, 0.42));
    const lb = inOutQuint(span(w.enter, 0.34, 1));
    const p = lb;
    const hidden = la <= 0;
    if (S.dusk.stage.style.visibility !== (hidden ? 'hidden' : '')) S.dusk.stage.style.visibility = hidden ? 'hidden' : '';
    const settle = 1 + 0.22 * (1 - outCubic(span(w.enter, 0.34, 1)));
    if (!hidden) {
      tf(S.dusk.stage, w.enter < 1 ? `translate3d(0,${(-(1 - w.enter) * vh).toFixed(1)}px,0)` : '');
      const im = duskImg, iw = im.naturalWidth || 16, ih = im.naturalHeight || 9;
      const dh = ih * Math.max(vw / iw, vh / ih);
      const hy = clamp(0.5 + ((0.645 * dh - (dh - vh) * 0.62) / vh - 0.5) * settle, 0.05, 0.95) * 100;
      const side = 50 - la * 43 - lb * 7;
      S.dusk.stage.style.clipPath = lb >= 1 ? '' : `inset(${(hy * (1 - lb)).toFixed(2)}% ${side.toFixed(2)}% ${((100 - hy - 0.6) * (1 - lb)).toFixed(2)}% ${side.toFixed(2)}%)`;
    }
    if (w.on) {
      if (p > 0.55) tone = 'light';
      const n = inOut(span(w.t, 0.02, 0.55));
      E.duskStage.style.setProperty('--d', n.toFixed(4));
      tf(E.duskPhoto, `translate3d(${(-mx * 0.5).toFixed(3)}vw,${(-my * 0.35).toFixed(3)}vh,0) scale(${((1.06 - 0.05 * clamp(w.enter * 0.4 + w.t * 0.6)) * settle).toFixed(4)})`);
      E.duskRv.forEach((el, i) => setIn(el, w.t > 0.34 + (i > 1 ? 0.12 : 0)));
      if (w.enter > 0.96) tone = 'light';
    }
    const f = where(S.foot, y);
    if (f.on) {
      tf(E.flame2, `translate3d(${(-mx * 0.8).toFixed(2)}vw,${((1 - f.enter) * 12).toFixed(2)}vh,0) rotate(${(Math.sin(time * 0.4) * 1.4).toFixed(2)}deg)`);
      if (f.enter > 0.96) tone = 'light';
    }
  }
  if (E.bar.dataset.tone !== tone) E.bar.dataset.tone = tone;
  {
    let cur = secs[0];
    for (const s of secs) if (where(s, y).enter > 0.6) cur = s;
    const n = String(chapterOf[cur.name] ?? 1).padStart(2, '0');
    if (n !== rail.last) { rail.last = n; rail.n.textContent = n; }
    rail.fill.style.setProperty('--p', clamp(y / Math.max(1, maxScroll)).toFixed(4));
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- arrival
async function begin() {
  await document.fonts.ready;
  layout();
  for (const el of [...rows, peek]) measure(el, S.homes);
  for (const el of $$('.rv')) if (!manual.has(el)) watch(el);
  requestAnimationFrame(frame);
  const hero = $<HTMLImageElement>('.window img');
  if (!hero.complete) await new Promise((r) => { hero.onload = r; hero.onerror = r; });
  await hero.decode?.().catch(() => {});
  placeSpots();
  started = true;
  t0 = performance.now() + 250;
  setTimeout(() => { document.body.classList.remove('locked'); lenis?.start(); }, still ? 0 : 1800);
}
let rz = 0;
addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { layout(); lenis?.resize(); }); });
addEventListener('load', () => layout());
begin();
