import '@fontsource-variable/imbue/opsz.css';
import '@fontsource-variable/instrument-sans/wdth.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource/la-belle-aurore/400.css';
import './style.css';
import Lenis from 'lenis';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const root = document.documentElement;
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const small = new Set(['cover', 'kiln', 'salt', 'north', 'archive']);
const src = (k: string) => `${base}other/${k}${lite && small.has(k) ? '-s' : ''}.webp`;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]other|public[\\/]other)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/other/');
  if (!mine) { console.info('[other] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);
root.classList.toggle('lite', lite);
root.classList.add('pre');

for (const img of $$<HTMLImageElement>('img[data-src]')) img.src = src(img.dataset.src!);

// ---------------------------------------------------------------- type splitting
/** Where the thorn line sits inside a letter's box, as a share of the line height. */
const thornOrigin = (el: HTMLElement) => {
  const cs = getComputedStyle(el);
  const lh = parseFloat(cs.lineHeight) / parseFloat(cs.fontSize);
  if (!isFinite(lh)) return '49%';
  return `${(((0.95 + (lh - 1.2) / 2) - 0.359) / lh * 100).toFixed(1)}%`;
};
/** Thorn: every letter its own box, opening out of the thorn line. */
function splitThorn(el: HTMLElement, step?: number, delay = 0) {
  const nodes: Text[] = [];
  const walk = (n: Node) => { if (n.nodeType === 3) nodes.push(n as Text); else n.childNodes.forEach(walk); };
  walk(el);
  const count = nodes.reduce((s, n) => s + (n.textContent ?? '').replace(/\s/g, '').length, 0);
  const st = step ?? Math.min(0.055, 0.7 / Math.max(1, count));
  let i = 0;
  for (const n of nodes) {
    const frag = document.createDocumentFragment();
    (n.textContent ?? '').split(/(\s+)/).forEach((w) => {
      if (!w) return;
      if (/^\s+$/.test(w)) { frag.append(' '); return; }
      const wd = document.createElement('span');
      wd.className = 'tw';
      for (const c of w) {
        const ch = document.createElement('span');
        ch.className = 'tl';
        ch.textContent = c;
        ch.style.setProperty('--d', `${(delay + i++ * st).toFixed(3)}s`);
        wd.append(ch);
      }
      frag.append(wd);
    });
    n.parentNode!.replaceChild(frag, n);
  }
  el.style.setProperty('--tO', thornOrigin(el));
}
/** Ink: words print in the second ink and dry to the first. */
function splitInk(el: HTMLElement) {
  let i = 0;
  const walk = (n: Node) => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      (n.textContent ?? '').split(/(\s+)/).forEach((w) => {
        if (!w) return;
        if (/^\s+$/.test(w)) { frag.append(w); return; }
        const s = document.createElement('span');
        s.className = 'iw';
        s.textContent = w;
        s.style.setProperty('--d', `${Math.min(0.7, i++ * 0.01).toFixed(3)}s`);
        frag.append(s);
      });
      n.parentNode!.replaceChild(frag, n);
    } else if (!(n as HTMLElement).classList?.contains('drop')) [...n.childNodes].forEach(walk);
  };
  [...el.childNodes].forEach(walk);
}
/** Lines: measured after the fonts load, each line in its own slot. */
function splitLines(el: HTMLElement) {
  const text = (el.dataset.txt ??= el.textContent!.trim().replace(/\s+/g, ' '));
  el.innerHTML = text.split(' ').map((w) => `<span class="wd">${w}</span>`).join(' ');
  const lines: string[][] = [];
  let top = -1e9;
  for (const w of $$('.wd', el)) {
    if (Math.abs(w.offsetTop - top) > 4) { lines.push([]); top = w.offsetTop; }
    lines[lines.length - 1].push(w.textContent!);
  }
  el.innerHTML = lines.map((l, i) => `<span class="lm"><span class="li" style="--d:${(i * 0.08).toFixed(2)}s">${l.join(' ')}</span></span>`).join('');
}
/** Sorting: a small label shuffles through the type case before it settles. */
const CASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
function scramble(el: HTMLElement, dur = 0.7) {
  const text = (el.dataset.txt ??= el.textContent ?? '');
  if (still) { el.textContent = text; return; }
  const t0 = performance.now();
  const tick = () => {
    const k = clamp((performance.now() - t0) / (dur * 1000));
    const n = Math.floor(text.length * k);
    el.textContent = text.slice(0, n) + [...text.slice(n)].map((c) => (/\s|[—·,.&]/.test(c) ? c : CASE[(Math.random() * CASE.length) | 0])).join('');
    if (k < 1) requestAnimationFrame(tick);
  };
  tick();
}

// Departments: a second copy of each word, filled with a picture, opens on hover.
for (const li of $$('.dept')) {
  const w = $('.dept-w', li);
  const fill = document.createElement('span');
  fill.className = 'fill';
  fill.setAttribute('aria-hidden', 'true');
  fill.textContent = w.textContent;
  w.style.setProperty('--img', `url(${src(li.dataset.img!)})`);
  w.append(fill);
}

for (const el of $$('[data-rv="thorn"]')) {
  const t = el.textContent!.replace(/\s+/g, ' ').trim();
  if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', t);
  const fill = $('.fill', el);
  fill?.remove();
  splitThorn(el);
  if (fill) el.append(fill);
  for (const c of el.children) if (!c.classList.contains('fill')) c.setAttribute('aria-hidden', 'true');
}
for (const el of $$('[data-rv="ink"]')) splitInk(el);
const mastInk = $('.mast .plate-ink');
const mastLime = $('.mast .plate-lime');
splitThorn(mastInk, 0.06, 0.2);
splitThorn(mastLime, 0.06, 0.2);
const footMast = $('.foot-mast');
splitThorn($('span', footMast), 0.07);
const drop = $('.drop');
drop.classList.add('tl');
drop.style.setProperty('--d', '.75s');

// ---------------------------------------------------------------- reveals on scroll
const manual = new Set<Element>([...$$('.s-cover [data-rv]')]);
const io = new IntersectionObserver((es) => {
  for (const e of es) {
    if (e.isIntersecting) {
      e.target.classList.add('in');
      for (const l of $$('.sh-t', e.target)) scramble(l, 0.55);
    } else if (e.boundingClientRect.top > 0) e.target.classList.remove('in');
  }
}, { rootMargin: '0px 0px -10% 0px', threshold: 0.15 });
const watch = () => {
  for (const el of $$('[data-rv]')) if (!manual.has(el)) io.observe(el);
  io.observe(footMast);
  for (const el of $$('.sec-head')) io.observe(el);
};

// ---------------------------------------------------------------- the print run
async function printRun() {
  const cover = $<HTMLImageElement>('.cover-fig img');
  await Promise.race([
    Promise.all([document.fonts.ready, cover.decode().catch(() => {})]),
    new Promise((r) => setTimeout(r, 2600)),
  ]);
  for (const el of $$('[data-rv="lines"]')) splitLines(el);
  layout();
  watch();
  if (still) {
    root.classList.remove('pre');
    root.classList.add('run', 'trim');
    for (const el of $$('.s-cover [data-rv], .mast')) el.classList.add('in');
    reg.tx = reg.x = REST[0]; reg.ty = reg.y = REST[1];
    return;
  }
  requestAnimationFrame(() => {
    root.classList.remove('pre');
    root.classList.add('run');
    for (const el of $$('.dateline .sort')) scramble(el, 0.9);
    setTimeout(() => $('.mast').classList.add('in'), 30);
    setTimeout(() => { reg.free = true; }, 700);
    setTimeout(() => $('.lead').classList.add('in'), 600);
    setTimeout(() => $('.intro').classList.add('in'), 700);
    setTimeout(() => root.classList.add('trim'), 1250);
    // The loupe's halftones, fetched once the cover has settled.
    if (!lite) setTimeout(() => { for (const k of Object.keys(HT)) new Image().src = `${base}other/ht-${k}.webp`; }, 3500);
  });
}

// ---------------------------------------------------------------- smooth scroll
const lenis = lite || still ? null : new Lenis({ lerp: 0.105, wheelMultiplier: 0.95 });
const go = (id: string) => {
  const el = id === 'top' ? 0 : document.getElementById(id);
  if (el === null) return;
  if (lenis) lenis.scrollTo(el as HTMLElement | number, { duration: 1.7, easing: inOut });
  else if (el === 0) scrollTo({ top: 0, behavior: 'smooth' });
  else (el as HTMLElement).scrollIntoView({ behavior: 'smooth' });
};

// ---------------------------------------------------------------- index sheet
const idxBtn = $<HTMLButtonElement>('.idx-btn');
const idx = $('.index');
const setIndex = (open: boolean) => {
  idx.classList.toggle('open', open);
  idxBtn.setAttribute('aria-expanded', String(open));
  if (open) { idx.hidden = false; lenis?.stop(); } else lenis?.start();
};
idxBtn.addEventListener('click', () => setIndex(!idx.classList.contains('open')));
addEventListener('keydown', (e) => { if (e.key === 'Escape') setIndex(false); });
for (const a of $$<HTMLAnchorElement>('[data-go]')) a.addEventListener('click', (e) => {
  e.preventDefault();
  const was = idx.classList.contains('open');
  setIndex(false);
  setTimeout(() => go(a.dataset.go!), was ? 350 : 0);
});


// ---------------------------------------------------------------- layout
const bar = $('.bar');
const proofSec = $('.s-proof');
const stage = $('.s-proof .stage');
const proof = $('.proof');
const marks = $<SVGSVGElement>('.marks');
const hand = $<HTMLImageElement>('.hand');
const marginLis = $$('.margin li');
const stack = $('.stack');
const plates = $$('.plate');
const plateIns = plates.map((p) => $('.pt-in', p));
const stamp = $('.stamp');
const coverSec = $('.s-cover');

const NS = 'http://www.w3.org/2000/svg';
type Stroke = { el: SVGPathElement; x0: number; x1: number; y: number };
type Fix = { strokes: Stroke[]; dels: HTMLElement[]; ins: HTMLElement; ix: number; iy: number; iw: number; ih: number; li?: HTMLElement };
let fixes: Fix[] = [];
let fs = 100;
let zones: { y: number; tone: string }[] = [];
let geo = { vh: innerHeight, proofTop: 0, proofLen: 1, stackTop: 0, plateH: 1, coverH: 1, proofX: 0, proofY: 0, stageW: 1, stageH: 1 };
const absTop = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;

/** A marker stroke: slightly wavy, rising a touch, like a hand pulling a highlighter. */
function strokePath(x0: number, x1: number, y: number, seed: number) {
  const n = Math.max(2, Math.round((x1 - x0) / 140));
  const amp = fs * 0.022;
  let d = `M${x0.toFixed(1)} ${(y + fs * 0.02).toFixed(1)}`;
  for (let i = 1; i <= n; i++) {
    const xa = x0 + ((i - 0.5) / n) * (x1 - x0);
    const xb = x0 + (i / n) * (x1 - x0);
    const ya = y - (i - 0.5) / n * fs * 0.04 + Math.sin(seed * 7.1 + i * 2.3) * amp;
    const yb = y - i / n * fs * 0.04;
    d += ` Q${xa.toFixed(1)} ${ya.toFixed(1)} ${xb.toFixed(1)} ${yb.toFixed(1)}`;
  }
  return d;
}

function layout() {
  geo.vh = innerHeight;
  // Fit the big words to their columns.
  for (const w of $$('.dept-w')) {
    w.style.setProperty('--fs', '100px');
    const r = document.createRange();
    r.setStartBefore(w.firstChild!);
    r.setEndAfter($$('.tw', w).pop()!);
    const nat = r.getBoundingClientRect().width;
    const avail = w.clientWidth;
    w.style.setProperty('--fs', `${Math.min(100 * avail / nat * 0.985, innerHeight * 0.36)}px`);
  }
  {
    const s = $('span', footMast);
    footMast.style.setProperty('--fF', '100px');
    const r = document.createRange();
    r.selectNodeContents(s);
    const nat = r.getBoundingClientRect().width;
    footMast.style.setProperty('--fF', `${100 * footMast.clientWidth / nat * 0.99}px`);
  }

  // Corrections: strokes, insertions and margin notes, in the proof's own coordinates.
  fs = parseFloat(getComputedStyle(proof).fontSize);
  const pr = proof.getBoundingClientRect();
  const sr = stage.getBoundingClientRect();
  geo.proofX = pr.left - sr.left;
  geo.proofY = pr.top - sr.top;
  geo.stageW = sr.width;
  geo.stageH = sr.height;
  marks.innerHTML = '';
  fixes = [0, 1, 2, 3].map((k) => {
    const dels = $$(`.del[data-k="${k}"]`, proof);
    const strokes = dels.map((d, j) => {
      const r = d.getBoundingClientRect();
      const x0 = r.left - pr.left - fs * 0.05;
      const x1 = r.right - pr.left + fs * 0.05;
      const y = r.top - pr.top + fs * 0.6;
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('class', 'strike');
      el.setAttribute('d', strokePath(x0, x1, y, k * 3 + j));
      el.setAttribute('pathLength', '1');
      el.setAttribute('stroke-width', (fs * 0.15).toFixed(1));
      el.style.strokeDasharray = '1 1';
      el.style.strokeDashoffset = '1';
      marks.append(el);
      return { el, x0, x1, y };
    });
    const ins = $(`.ins[data-k="${k}"]`, proof);
    const anchor = dels[dels.length - 1].getBoundingClientRect();
    const iw = ins.offsetWidth;
    const ih = ins.offsetHeight;
    const ix = Math.max(-fs * 0.2, anchor.left - pr.left + (anchor.width - iw) / 2);
    const iy = anchor.top - pr.top - fs * 0.13;
    ins.style.left = `${ix}px`;
    ins.style.top = `${iy}px`;
    const li = marginLis[k];
    if (li) li.style.top = `${geo.proofY + anchor.top - pr.top + fs * 0.5}px`;
    return { strokes, dels, ins, ix, iy, iw, ih, li };
  });
  hand.dataset.w = String(hand.offsetWidth);

  geo.proofTop = absTop(proofSec);
  geo.proofLen = Math.max(1, proofSec.offsetHeight - innerHeight);
  geo.stackTop = absTop(stack) - (stack.getBoundingClientRect().top < 0 ? 0 : 0);
  geo.plateH = plates[0].offsetHeight;
  geo.coverH = coverSec.offsetHeight;
  // The stack's own top cannot be read while a plate is stuck, so it is measured from the head above it.
  const head = $('.plates-head');
  geo.stackTop = absTop(head) + head.offsetHeight;

  // Header tone by sheet: sections from their top, plates from where they land.
  zones = [];
  for (const el of $$('main > section, main > footer, .plates-head')) {
    if (el.dataset.tone) zones.push({ y: absTop(el), tone: el.dataset.tone });
  }
  plates.forEach((p, i) => zones.push({ y: geo.stackTop + i * geo.plateH, tone: p.dataset.tone! }));
  zones.push({ y: absTop($('.s-write')), tone: 'paper' });
  zones.push({ y: absTop($('.foot')), tone: 'olive' });
  zones.sort((a, b) => a.y - b.y);

  placeCrow();
  coupon.w = couponEl.offsetWidth;
  if (import.meta.env.DEV) Object.assign(window, { __other: { zones, geo } });
}

let rz = 0;
addEventListener('resize', () => {
  clearTimeout(rz);
  rz = window.setTimeout(() => {
    for (const el of $$('[data-rv="lines"]')) splitLines(el);
    layout();
  }, 150);
});

// ---------------------------------------------------------------- masthead registration
const REST: [number, number] = [-5, 3];
const fig = { x: 0, y: 0, tx: 0, ty: 0 };
const figImg = $<HTMLImageElement>('.cover-fig img');
const reg = { x: -22, y: 14, tx: -22, ty: 14, free: false, lx: 0, ly: 0, has: false };
if (!lite) coverSec.addEventListener('pointermove', (e) => {
  if (reg.has) {
    const dx = e.clientX - reg.lx;
    const dy = e.clientY - reg.ly;
    reg.tx = clamp(reg.tx - dx * 0.28, -14, 14);
    reg.ty = clamp(reg.ty - dy * 0.28, -10, 10);
  }
  reg.lx = e.clientX; reg.ly = e.clientY; reg.has = true;
  // The cover figure leans a few pixels away from the hand.
  const r = coverSec.getBoundingClientRect();
  fig.tx = ((e.clientX - r.left) / r.width - 0.5) * -14;
  fig.ty = ((e.clientY - r.top) / r.height - 0.5) * -8;
});

// ---------------------------------------------------------------- departments
const deptList = $('.depts');
for (const li of $$('.dept')) {
  li.addEventListener('pointerenter', () => { if (lite) return; li.classList.add('on'); deptList.classList.add('hovering'); });
  li.addEventListener('pointerleave', () => { li.classList.remove('on'); deptList.classList.remove('hovering'); });
  li.addEventListener('pointermove', (e) => {
    const r = li.getBoundingClientRect();
    li.style.setProperty('--mx', ((e.clientX - r.left) / r.width).toFixed(3));
  });
  // On phones a tap opens the picture instead.
  li.addEventListener('click', () => { if (!lite) return; const on = !li.classList.contains('on'); for (const o of $$('.dept')) o.classList.remove('on'); li.classList.toggle('on', on); });
}

// ---------------------------------------------------------------- the loupe
const loupe = $('.loupe');
const lp = { x: -400, y: -400, tx: -400, ty: -400, s: 0, ts: 0, el: null as HTMLElement | null, cx: 0, cy: 0 };
if (!lite) for (const fig of $$('[data-loupe]')) {
  const key = fig.dataset.loupe!;
  fig.addEventListener('pointerenter', (e) => {
    lp.el = fig; lp.ts = 1;
    loupe.style.backgroundImage = `url(${base}other/ht-${key}.webp)`;
    loupe.style.backgroundColor = key === 'cover' ? '#c9d36a' : '#f1ead8';
    lp.cx = e.clientX; lp.cy = e.clientY;
    if (lp.s < 0.05) { lp.x = lp.tx = e.clientX; lp.y = lp.ty = e.clientY; }
  });
  fig.addEventListener('pointermove', (e) => { lp.cx = e.clientX; lp.cy = e.clientY; });
  fig.addEventListener('pointerleave', () => { if (lp.el === fig) { lp.ts = 0; lp.el = null; } });
}
const HT: Record<string, [number, number]> = { kiln: [1440, 1800], salt: [1440, 1800], north: [1440, 1800], archive: [1440, 1800] };
function loupeFrame(dt: number) {
  if (!lp.el && lp.s < 0.002) return;
  lp.tx = lp.cx; lp.ty = lp.cy;
  lp.x = damp(lp.x, lp.tx, 26, dt);
  lp.y = damp(lp.y, lp.ty, 26, dt);
  lp.s = damp(lp.s, lp.ts, 13, dt);
  if (lp.el) {
    const img = $<HTMLImageElement>('img', lp.el);
    const r = img.getBoundingClientRect();
    const [hw, hh] = HT[lp.el.dataset.loupe!];
    const contain = lp.el.dataset.loupe === 'cover';
    const sc = contain ? Math.min(r.width / hw, r.height / hh) : Math.max(r.width / hw, r.height / hh);
    const cw = hw * sc, ch = hh * sc;
    const ox = (r.width - cw) / 2, oy = contain ? r.height - ch : (r.height - ch) / 2;
    const u = (lp.x - r.left - ox) / cw, v = (lp.y - r.top - oy) / ch;
    const cu = (lp.cx - r.left - ox) / cw, cv = (lp.cy - r.top - oy) / ch;
    lp.ts = cu >= 0 && cu <= 1 && cv >= 0 && cv <= 1 && lp.cy > r.top && lp.cy < r.bottom ? 1 : 0;
    const M = 3.1;
    const bw = cw * M, bh = ch * M;
    loupe.style.backgroundSize = `${bw.toFixed(0)}px ${bh.toFixed(0)}px`;
    loupe.style.backgroundPosition = `${(115 - u * bw).toFixed(1)}px ${(115 - v * bh).toFixed(1)}px`;
  }
  loupe.style.setProperty('--lx', `${lp.x.toFixed(1)}px`);
  loupe.style.setProperty('--ly', `${lp.y.toFixed(1)}px`);
  loupe.style.setProperty('--ls', lp.s.toFixed(3));
}

// ---------------------------------------------------------------- the order form
const couponEl = $<HTMLFormElement>('.coupon');
const scissors = $<HTMLButtonElement>('.scissors');
const slit = $<SVGLineElement>('.slit');
const post = $<HTMLAnchorElement>('.post');
const crow = $<HTMLImageElement>('.crow');
const coupon = { x: 0, t: 0, w: Infinity, done: false, auto: false, open: 0.5, prev: 0 };
couponEl.addEventListener('submit', (e) => e.preventDefault());
if (!lite) $('.coupon-wrap').addEventListener('pointermove', (e) => {
  if (coupon.done) return;
  const r = couponEl.getBoundingClientRect();
  if (e.clientY > r.top + 70 || e.clientY < r.top - 60) return; // only along the dotted line
  coupon.t = Math.max(coupon.t, clamp(e.clientX - r.left, 0, coupon.w));
});
scissors.addEventListener('click', () => { if (!coupon.done) coupon.auto = true; });
const mail = () => {
  const want = $$<HTMLInputElement>('input[name="want"]:checked', couponEl).map((i) => i.value);
  const body = `Hello OTHER,\n\nI would like you to ${want.length ? want.join(', ') : '…'}.\n\n`;
  post.href = `mailto:hello@other.studio?subject=${encodeURIComponent('Order form Nº 07')}&body=${encodeURIComponent(body)}`;
};
couponEl.addEventListener('change', mail);
mail();
function couponFrame(dt: number, t: number) {
  if (coupon.done) return;
  if (coupon.auto) coupon.t = Math.min(coupon.w, coupon.t + dt * coupon.w * 0.9);
  const before = coupon.x;
  coupon.x = damp(coupon.x, coupon.t, 9, dt);
  const speed = Math.abs(coupon.x - before) / Math.max(dt, 1e-3);
  coupon.open = damp(coupon.open, speed > 20 ? 0.5 + 0.5 * Math.sin(t * 26) : 0.55, 18, dt);
  scissors.style.setProperty('--sx', `${coupon.x.toFixed(1)}px`);
  scissors.style.setProperty('--open', coupon.open.toFixed(3));
  slit.setAttribute('x2', coupon.x.toFixed(1));
  if (coupon.x > coupon.w - 3) {
    coupon.done = true;
    couponEl.classList.add('cut');
    scissors.style.opacity = '0';
    crow.classList.remove('hop'); void crow.offsetWidth; crow.classList.add('hop');
  }
}
function placeCrow() {
  const head = $('.w-head');
  const last = $$('.tw', head).pop();
  if (!last) return;
  const hr = head.getBoundingClientRect();
  const r = last.getBoundingClientRect();
  const f = parseFloat(getComputedStyle(head).fontSize);
  const w = f * 1.18;
  const lh = parseFloat(getComputedStyle(head).lineHeight) / f;
  const baseline = r.top - hr.top + (0.95 + (lh - 1.2) / 2) * f;
  const fits = r.right - hr.left + w * 0.95 < hr.width + 40;
  crow.style.setProperty('--cw', `${w}px`);
  crow.style.setProperty('--cx', `${fits ? r.right - hr.left + f * 0.02 : hr.width - w}px`);
  crow.style.setProperty('--cy', `${baseline - w * 0.985}px`);
  if (crow.parentElement !== head) head.append(crow);
}

// ---------------------------------------------------------------- the frame
const pen = { x: 0, y: 0, init: false };
let stamped = false;
let last = performance.now();
let tone = 'paper';

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  lenis?.raf(now);
  const y = scrollY;
  const vel = lenis ? lenis.velocity : 0;

  // Header follows the sheet under it.
  let z = 'paper';
  for (const zn of zones) { if (zn.y <= y + 22) z = zn.tone; else break; }
  if (z !== tone) { tone = z; bar.dataset.tone = z; }

  // Cover: the lime plate slips out of register with the hand and the scroll, then settles back.
  if (y < geo.coverH + 50) {
    if (reg.free) {
      reg.ty = clamp(reg.ty - vel * 0.2, -12, 12);
      reg.tx = damp(reg.tx, REST[0], 2.6, dt);
      reg.ty = damp(reg.ty, REST[1], 2.6, dt);
    }
    reg.x = damp(reg.x, reg.tx, reg.free ? 12 : 2.4, dt);
    reg.y = damp(reg.y, reg.ty, reg.free ? 12 : 2.4, dt);
    if (!reg.free) { reg.tx = damp(reg.tx, REST[0], 1.4, dt); reg.ty = damp(reg.ty, REST[1], 1.4, dt); }
    mastLime.style.setProperty('--rx', `${reg.x.toFixed(2)}px`);
    mastLime.style.setProperty('--ry', `${reg.y.toFixed(2)}px`);
    fig.x = damp(fig.x, fig.tx, 3, dt); fig.y = damp(fig.y, fig.ty, 3, dt);
    figImg.style.setProperty('--fx', `${fig.x.toFixed(2)}px`);
    figImg.style.setProperty('--fy', `${fig.y.toFixed(2)}px`);
    stamp.style.setProperty('--rot', `${(now / 1000 * 6 + y * 0.12) % 360}deg`);
  }

  // Corrections.
  const p = clamp((y - geo.proofTop) / geo.proofLen, -0.2, 1.2);
  if (p > -0.2 && p < 1.2 && fixes.length) proofFrame(p, dt, now / 1000);

  // Plates land on the pile.
  for (let i = 0; i < plates.length; i++) {
    const rise = i === 0 ? 1 : clamp((y - (geo.stackTop + (i - 1) * geo.plateH)) / geo.plateH);
    const next = i + 1 < plates.length ? clamp((y - (geo.stackTop + i * geo.plateH)) / geo.plateH) : 0;
    const k = 1 - outCubic(rise);
    const dir = i % 2 ? 1 : -1;
    const rot = dir * k * 4.2;
    const sc = 1 - next * 0.045;
    plateIns[i].style.transform = `translate3d(${(dir * k * 28).toFixed(1)}px,0,0) rotate(${rot.toFixed(3)}deg) scale(${sc.toFixed(4)})`;
    plateIns[i].style.setProperty('--dim', (next * 0.5).toFixed(3));
  }

  loupeFrame(dt);
  couponFrame(dt, now / 1000);
  requestAnimationFrame(frame);
}

const WIN: [number, number][] = [[0.07, 0.25], [0.28, 0.45], [0.48, 0.69], [0.72, 0.87]];
const TIP = [0.089, 0.969];
function proofFrame(p: number, dt: number, t: number) {
  let px = geo.stageW * 1.05, py = geo.stageH * 1.15;
  let active = false;
  fixes.forEach((f, k) => {
    const [a, b] = WIN[k];
    const u = span(p, a, b);
    const sp = span(u, 0, 0.5);
    const wp = span(u, 0.45, 1);
    // Strokes run one after another inside the strike phase.
    const n = f.strokes.length;
    f.strokes.forEach((s, j) => {
      const q = span(sp, j / n, (j + 1) / n);
      s.el.style.strokeDashoffset = (1 - q).toFixed(4);
      s.el.style.visibility = q > 0.002 ? 'visible' : 'hidden';
      if (p >= a && p <= b && q > 0 && q < 1) { px = s.x0 + (s.x1 - s.x0) * q; py = s.y; active = true; }
    });
    f.dels.forEach((d, j) => d.classList.toggle('gone', span(sp, j / n, (j + 1) / n) >= 1));
    f.ins.style.setProperty('--w', wp.toFixed(4));
    if (p >= a && p <= b && sp >= 1) {
      px = f.ix + f.iw * Math.min(wp, 1);
      py = f.iy + f.ih * 0.78 + Math.sin(wp * 46) * fs * 0.03;
      active = true;
    }
    if (p > b && k < 3 && p < WIN[k + 1][0]) {
      // Between corrections the pen lifts and hovers over the next one.
      const nx = fixes[k + 1].strokes[0];
      px = nx.x0; py = nx.y - fs * 0.25; active = true;
    }
    f.li?.classList.toggle('on', p >= a);
  });
  if (p < WIN[0][0] && p > 0.0) { const s0 = fixes[0].strokes[0]; const e = span(p, 0, WIN[0][0]); px = s0.x0 + (1 - e) * geo.stageW * 0.5; py = s0.y + (1 - e) * geo.stageH * 0.7; active = true; }
  if (!active && p > WIN[3][1]) { px = geo.stageW * 1.1; py = geo.stageH * 0.2; }
  const tx = geo.proofX + px;
  const ty = geo.proofY + py;
  if (!pen.init) { pen.x = tx; pen.y = ty; pen.init = true; }
  pen.x = damp(pen.x, tx, 11, dt);
  pen.y = damp(pen.y, ty, 11, dt);
  const hw = +(hand.dataset.w || 300);
  const hh = hw * 1100 / 880;
  hand.style.transform = `translate3d(${(pen.x - TIP[0] * hw).toFixed(1)}px,${(pen.y - TIP[1] * hh).toFixed(1)}px,0) rotate(${(Math.sin(t * 1.3) * 1.2).toFixed(2)}deg)`;
  const st = p >= 0.9;
  if (st !== stamped) { stamped = st; stage.classList.toggle('stamped', st); }
}

printRun();
requestAnimationFrame(frame);
