import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/instrument-sans/wdth.css';
import './style.css';
import Lenis from 'lenis';
import { createHero } from './hero';
import { createShop } from './shop';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const smooth = (t: number) => t * t * (3 - 2 * t);

const query = new URLSearchParams(location.search);
const touch = matchMedia('(hover: none)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = touch || innerWidth < 760 || query.has('lite');
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../');
const src = (k: string) => `${base}sillage/${k}${lite ? '-s' : ''}.webp`;

// Dev only: the shared dev server reloads every open page when another hero's file changes.
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]sillage|public[\\/]sillage)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/sillage/');
  if (!mine) { console.info('[sillage] ignored a reload caused by', p.triggeredBy ?? p.path); return new Promise<void>(() => {}); }
});

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);
document.documentElement.classList.toggle('lite', lite);
for (const img of $$<HTMLImageElement>('img[data-src]')) { img.decoding = 'async'; img.src = src(img.dataset.src!); }

// ---------------------------------------------------------------- the four scents
const SCENT = [
  { name: 'Brume', price: 168, notes: 'Orris butter · Violet leaf · Wet stone', desc: 'Iris root and violet leaf, cool as stone after rain.' },
  { name: 'Racine', price: 175, notes: 'Vetiver · Cedar smoke · Dark earth', desc: 'Vetiver and cedar smoke, dry and close to the skin.' },
  { name: 'Ambre', price: 185, notes: 'Labdanum · Amber · Sea salt', desc: 'Labdanum and amber, warmed on salt-bleached wood.' },
  { name: 'Figuier', price: 160, notes: 'Fig leaf · Green sap · White plaster', desc: 'Fig leaf and green sap in the shade of a white wall.' },
];
const euro = (n: number) => `€${n}`;
const italicFirst = (s: string) => `<i>${s[0]}</i>${s.slice(1)}`;

// ---------------------------------------------------------------- reveals
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.isIntersecting) e.target.classList.add('in');
    else if (e.boundingClientRect.top > innerHeight * 0.5) e.target.classList.remove('in');
  }
}, { rootMargin: '0px 0px -8% 0px' });
const manual = new Set($$('.s-hero .rv-l, .s-hero .rv-f, .grow .rv-l, .grow .rv-f'));
for (const el of $$('.rv-l, .rv-f')) if (!manual.has(el)) io.observe(el);
const cardIo = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('seen')), { rootMargin: '0px 0px -10% 0px' });
$$('.card').forEach((c) => cardIo.observe(c));

/** Words that leave upward while the new ones rise in, inside a fixed slot. */
function swapText(slot: HTMLElement, text: string, first = false) {
  const old = $$('.set', slot);
  const set = document.createElement('span');
  set.className = 'set';
  set.innerHTML = text.split(' ').map((w, k) => `<span class="w${first ? '' : ' pre'}"><span style="transition-delay:${(0.12 + k * 0.035).toFixed(3)}s">${w}</span></span>`).join(' ');
  slot.append(set);
  for (const o of old) {
    $$('.w', o).forEach((w, i) => { (w.firstElementChild as HTMLElement).style.transitionDelay = `${i * 0.025}s`; w.classList.add('out'); });
    setTimeout(() => o.remove(), 1000);
  }
  if (!first) requestAnimationFrame(() => requestAnimationFrame(() => $$('.w.pre', set).forEach((w) => w.classList.remove('pre'))));
}
// simpler path for names with an italic first letter: build the markup directly
function swapName(slot: HTMLElement, name: string, first = false) {
  const old = $$('.set', slot);
  const set = document.createElement('span');
  set.className = 'set';
  set.innerHTML = `<span class="w${first ? '' : ' pre'}"><span style="transition-delay:.12s">${italicFirst(name)}.</span></span>`;
  slot.append(set);
  for (const o of old) { $$('.w', o).forEach((w) => w.classList.add('out')); setTimeout(() => o.remove(), 1000); }
  if (!first) requestAnimationFrame(() => requestAnimationFrame(() => $$('.w.pre', set).forEach((w) => w.classList.remove('pre'))));
}

// ---------------------------------------------------------------- layout of the pinned sections
const hero = { el: $('.s-hero'), stage: $('.s-hero .stage'), top: 0, pin: 0 };
const coll = { el: $('.s-coll') };
const shopSec = { el: $('.s-shop'), stage: $('.s-shop .stage'), top: 0, pin: 0 };
const grow = $('.grow'), growIn = $('.grow-in'), growImg = $<HTMLImageElement>('.grow-in img');
const growTxt = $$('.grow .rv-l, .grow .rv-f');
let vw = innerWidth, vh = innerHeight;
let wordTop = 0;
const shade = document.createElement('i'); shade.className = 'shade'; hero.stage.append(shade);

type Mover = { el: HTMLElement; kind: 'card'; k: number; img: HTMLElement; top: number; h: number };
const movers: Mover[] = $$('.panels .card').map((el, k) => ({ el, kind: 'card' as const, k, img: $('img', el), top: 0, h: 0 }));

// the atelier paragraph: each word darkens as the scroll reaches it
const para = $('.w-para');
para.innerHTML = para.textContent!.trim().split(/\s+/).map((w) => `<span class="fw">${w}</span>`).join(' ');
const paraWords = $$('.fw', para);
let paraTop = 0, paraH = 1, wordsLit = -1;

function layout() {
  vw = innerWidth; vh = innerHeight;
  hero.pin = vh * (lite ? 3.2 : 3.8);
  hero.el.style.height = `${vh + hero.pin + vh}px`;
  coll.el.style.marginTop = `${-vh}px`;
  shopSec.pin = vh * 0.9 * 3;
  shopSec.el.style.height = `${vh + shopSec.pin}px`;
  hero.top = hero.el.offsetTop;
  shopSec.top = shopSec.el.offsetTop;
  wordTop = $('.s-word').offsetTop;
  // page positions of the things that move with the scroll, measured once
  const sy = lenis ? lenis.animatedScroll : scrollY;
  for (const m of movers) { m.el.style.translate = ''; const r = m.el.getBoundingClientRect(); m.top = r.top + sy; m.h = r.height; }
  const pr = para.getBoundingClientRect(); paraTop = pr.top + sy; paraH = pr.height;
  const hc = $<HTMLCanvasElement>('.gl-hero');
  heroGL?.resize(hc.clientWidth, hc.clientHeight);
  const sc = $<HTMLCanvasElement>('.gl-shop');
  shopGL?.resize(sc.clientWidth, sc.clientHeight);
}

// ---------------------------------------------------------------- WebGL
let heroGL: ReturnType<typeof createHero> | null = null;
let shopGL: ReturnType<typeof createShop> | null = null;
try {
  heroGL = createHero($<HTMLCanvasElement>('.gl-hero'), { lite, src, paper: '#ece7e0' });
  shopGL = createShop($<HTMLCanvasElement>('.gl-shop'), { lite });
} catch (e) { console.warn('[sillage] WebGL unavailable', e); }

// ---------------------------------------------------------------- hero: scent list
const scentBtns = $$<HTMLButtonElement>('.scents button');
scentBtns.forEach((b, i) => (b.style.setProperty('--d', `${0.35 + i * 0.06}s`)));
let hoverScent: number | null = null, lastScrollScent = 0;
if (!touch) scentBtns.forEach((b, i) => b.addEventListener('mouseenter', () => (hoverScent = i)));
scentBtns.forEach((b, i) => b.addEventListener('click', () => {
  // jump the scroll to the point where this scent rests
  go(hero.top + hero.pin * (0.03 + (i / 3) * 0.47));
}));

// ---------------------------------------------------------------- shop: photo plates and words
const plates = $$('.plate');
const plateImgs = plates.map((p) => $<HTMLImageElement>('img', p));
const nameSlot = $('.d-name .swap'), priceSlot = $('.price .swap'), notesSlot = $('.d-notes .swap'), descSlot = $('.d-desc .swap');
const countSlot = $('.count .swap'), capSlot = $('.cap');
const CAPTIONS = ['On grey limestone, after rain', 'On wet basalt, with vetiver', 'On travertine, in late sun', 'On a limewashed ledge, at noon'];
const dots = $$<HTMLButtonElement>('.names button');
const addBtn = $('.add');
let shopIdx = -1;
function setShop(i: number, first = false) {
  if (i === shopIdx) return;
  shopIdx = i;
  const s = SCENT[i];
  swapName(nameSlot, s.name, first);
  swapText(priceSlot, euro(s.price), first);
  swapText(notesSlot, s.notes, first);
  swapText(descSlot, s.desc, first);
  swapText(countSlot, `0${i + 1}`, first);
  swapText(capSlot, CAPTIONS[i], first);
  dots.forEach((d, k) => { d.classList.toggle('on', k === i); d.setAttribute('aria-current', String(k === i)); });
  addBtn.classList.remove('done');
}
setShop(0, true);
const shopAt = (i: number) => shopSec.top + shopSec.pin * (i / 3);
dots.forEach((d, i) => d.addEventListener('click', () => go(shopAt(i))));
$$('.card').forEach((c) => c.addEventListener('click', (e) => { e.preventDefault(); go(shopAt(Number(c.dataset.scent))); }));

// ---------------------------------------------------------------- bag
const bag = $('.bag'), bagList = $('.bag-list'), count = $('[data-count]'), sum = $('[data-sum]');
const cart = new Map<number, number>();
try { const saved = JSON.parse(localStorage.getItem('sillage-bag') ?? '[]') as [number, number][]; saved.forEach(([k, q]) => cart.set(k, q)); } catch { /* private mode */ }
function renderBag() {
  bagList.innerHTML = '';
  let n = 0, total = 0;
  for (const [k, q] of cart) {
    n += q; total += q * SCENT[k].price;
    const li = document.createElement('li');
    li.innerHTML = `<img src="${src(['p-brume', 'p-racine', 'p-ambre', 'p-figuier'][k])}" alt=""><div><div class="t">${italicFirst(SCENT[k].name)}.</div><div class="s">Eau de parfum · 50 ml</div><div class="q"><button type="button" data-k="${k}" data-d="-1" aria-label="One less">−</button><span>${q}</span><button type="button" data-k="${k}" data-d="1" aria-label="One more">+</button></div></div><div class="pr">${euro(q * SCENT[k].price)}</div>`;
    bagList.append(li);
  }
  count.textContent = String(n);
  sum.textContent = euro(total);
  bag.classList.toggle('empty', n === 0);
  try { localStorage.setItem('sillage-bag', JSON.stringify([...cart])); } catch { /* private mode */ }
}
bagList.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button'); if (!b) return;
  const k = Number(b.dataset.k), q = (cart.get(k) ?? 0) + Number(b.dataset.d);
  if (q <= 0) cart.delete(k); else cart.set(k, q);
  renderBag();
});
function openBag(on: boolean) {
  bag.classList.toggle('open', on); bag.setAttribute('aria-hidden', String(!on));
  if (on) lenis?.stop(); else lenis?.start();
}
$('.bag-btn').addEventListener('click', () => openBag(true));
$$('[data-close]', bag).forEach((b) => b.addEventListener('click', () => openBag(false)));
addEventListener('keydown', (e) => { if (e.key === 'Escape') openBag(false); });
addBtn.addEventListener('click', (e) => {
  const k = shopIdx;
  cart.set(k, (cart.get(k) ?? 0) + 1);
  renderBag();
  (e.currentTarget as HTMLElement).classList.add('done');
  count.classList.remove('bump'); void count.offsetWidth; count.classList.add('bump');
  setTimeout(() => openBag(true), 280);
});
renderBag();

// ---------------------------------------------------------------- scrolling
const lenis = touch || still ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, anchors: false });
lenis?.stop();
const go = (y: number) => { if (lenis) lenis.scrollTo(y, { duration: 1.8, force: true }); else scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' }); };
const targets: Record<string, () => number> = {
  top: () => 0, scents: () => coll.el.offsetTop, shop: () => shopSec.top, maison: () => wordTop, journal: () => $('.foot').offsetTop,
};
$$('[data-go]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(targets[a.dataset.go!]?.() ?? 0); }));

addEventListener('pointermove', (e) => {
  const x = (e.clientX / vw) * 2 - 1, y = (e.clientY / vh) * 2 - 1;
  heroGL?.pointer(x, y);
  shopGL?.pointer(x, y);
}, { passive: true });

const bar = $('.bar');
let lastT = performance.now(), lastY = 0, barHidden = false;
const heroTitle = $('.hero-title'), heroBits = $$('.hero-intro'), scentList = $('.scents');
const barLine = $('.bar-line');
let introAt = Infinity;

function tick(now: number) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  lenis?.raf(now);
  const y = lenis ? lenis.animatedScroll : scrollY;
  const t = now / 1000;

  // ---- hero
  const p = clamp((y - hero.top) / hero.pin);
  const cover = clamp((y - hero.top - hero.pin) / vh);
  const f = clamp(span(p, 0.03, 0.5), 0, 1) * 3;
  // rest on each scent: the orbit turns between them, then holds
  const fi = Math.floor(f), fr = f - fi;
  const fRest = Math.min(3, fi + smooth(span(fr, 0.25, 0.75)));
  const scrollScent = Math.round(f);
  if (scrollScent !== lastScrollScent) { lastScrollScent = scrollScent; hoverScent = null; }
  const want = hoverScent ?? scrollScent;
  // after the scents: the tiles slide off along the trail, then the trail itself opens
  // into a band holding the photograph, widening until it is the whole screen
  const burst = span(p, 0.55, 0.66);
  const g = span(p, 0.6, 0.93);

  if (heroGL && cover < 1 && g < 1 && now > introAt - 200) heroGL.frame(t, dt, hoverScent ?? fRest, burst, want);
  const showing = heroGL ? heroGL.shown : want;
  scentBtns.forEach((b, i) => b.classList.toggle('on', i === showing));
  scentList.style.setProperty('--k', String(showing));

  // hero words step aside as the tiles leave
  const leave = span(p, 0.55, 0.66);
  if (leave > 0 || heroTitle.style.opacity) {
    const o = leave > 0 ? String(1 - leave) : '';
    heroTitle.style.translate = leave > 0 ? `0 ${(leave * 40).toFixed(1)}px` : '';
    heroTitle.style.opacity = o; scentList.style.opacity = o;
    for (const el of heroBits) el.style.opacity = o;
  }

  if (g > 0 && heroGL) {
    grow.classList.add('live');
    const e = inOut(g);
    if (g < 1) {
      // a band along the trail, a hair wide at first, opening above and below the line
      const half = mix(0.6, vh * 1.25, e);
      const pts = heroGL.trail;
      const top: string[] = [], bot: string[] = [];
      pts.forEach((q, i) => {
        const x = i === 0 ? Math.min(q.x, -40) : i === pts.length - 1 ? Math.max(q.x, vw + 40) : q.x;
        top.push(`${x.toFixed(1)}px ${(q.y - half).toFixed(1)}px`);
        bot.unshift(`${x.toFixed(1)}px ${(q.y + half).toFixed(1)}px`);
      });
      grow.style.clipPath = `polygon(${top.concat(bot).join(',')})`;
    } else grow.style.clipPath = 'none';
    growImg.style.transformOrigin = '50% 50%';
    growImg.style.transform = `scale(${mix(1.14, 1.0, e).toFixed(4)})`;
    growIn.style.setProperty('--tint', e.toFixed(3));
    grow.classList.toggle('full', g >= 1);
  } else grow.classList.remove('live');
  const plateOn = g > 0.97 && cover < 0.6;
  for (const el of growTxt) el.classList.toggle('in', plateOn);
  // the old plate drifts up and darkens while the next one rises over it
  hero.stage.style.transform = cover > 0 ? `translate3d(0, ${(-cover * vh * 0.35).toFixed(1)}px, 0)` : '';
  shade.style.opacity = (cover * 0.55).toFixed(3);

  // ---- shop
  const sp = clamp((y - shopSec.top) / shopSec.pin);
  const sf = sp * 3, si = Math.floor(sf), sfr = sf - si;
  const fShop = Math.min(3, si + smooth(span(sfr, 0.2, 0.8)));
  const inShop = y > shopSec.top - vh && y < shopSec.top + shopSec.pin + vh;
  if (shopGL && inShop) shopGL.frame(dt, fShop);
  if (inShop) {
    plates.forEach((pl, i) => {
      const a = i === 0 ? 1 : clamp(fShop - (i - 1));
      const next = i < 3 ? clamp(fShop - i) : 0;
      pl.style.clipPath = a >= 1 ? '' : `inset(${((1 - a) * 100).toFixed(2)}% 0 0 0)`;
      pl.style.visibility = a <= 0 ? 'hidden' : 'visible';
      plateImgs[i].style.transform = `translate3d(0, ${((1 - a) * 16 - next * 8).toFixed(2)}%, 0) scale(${(1.06 - a * 0.06 + next * 0.02).toFixed(4)})`;
    });
    setShop(Math.round(fShop));
    barLine.style.setProperty('--p', ((fShop + 1) / 4).toFixed(4));
  }

  // ---- header: light over the photograph and the dark studio, out of the way while scrolling down
  const overPhoto = g > 0.8 && cover < 0.92;
  const overStudio = y > shopSec.top - 40 && y < shopSec.top + shopSec.pin + vh - 60;
  bar.classList.toggle('light', overPhoto || overStudio);
  const down = y > lastY + 0.5, up = y < lastY - 0.5;
  if (y > hero.top + hero.pin + vh * 1.4 && down && !barHidden) { barHidden = true; bar.classList.add('hide'); }
  if ((up || y < hero.top + hero.pin + vh) && barHidden) { barHidden = false; bar.classList.remove('hide'); }
  lastY = y;

  // ---- the atelier: pictures drift inside their frames, the paragraph darkens word by word
  const wp = clamp((y + vh - wordTop) / (vh * 2.4));
  storyImg.style.transform = `translate3d(0, ${(-wp * 14).toFixed(2)}%, 0)`;
  smokeImg.style.transform = `translate3d(0, ${(-14 + wp * 14).toFixed(2)}%, 0)`;
  const lit = Math.round(clamp((y + vh * 0.62 - paraTop) / Math.max(paraH, vh * 0.55)) * paraWords.length);
  if (lit !== wordsLit) { wordsLit = lit; paraWords.forEach((w, i) => w.classList.toggle('on', i < lit)); }

  // ---- the panels arrive one after another and settle in line
  if (!still) for (const m of movers) {
    const rel = m.top - y;
    if (rel > vh * 1.3 || rel + m.h < -vh * 0.3) continue;
    const lag = clamp((rel - vh * 0.2) / vh) * (30 + m.k * 55);
    m.el.style.translate = `0 ${lag.toFixed(1)}px`;
    const c = clamp((rel + m.h / 2 - vh / 2) / vh, -1, 1);
    m.img.style.translate = `0 ${(c * 5).toFixed(2)}%`;
  }
}
const storyImg = $<HTMLImageElement>('.w-pic img'), smokeImg = $<HTMLImageElement>('.w-pic2 img');

// ---------------------------------------------------------------- start
addEventListener('resize', () => { layout(); lenis?.resize(); });
(async () => {
  await Promise.race([
    Promise.all([
      document.fonts.load('400 40px "Instrument Serif"'), document.fonts.load('italic 400 40px "Instrument Serif"'),
      document.fonts.load('500 40px "Instrument Sans Variable"'),
    ]),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  layout();
  heroGL?.warm(); shopGL?.warm();
  // a few frames rendered under the curtain so every shader is compiled before anyone sees it
  requestAnimationFrame(tick);
  await new Promise((r) => setTimeout(r, 120));
  document.body.classList.remove('locked');
  introAt = performance.now();
  $('.gl-hero').classList.add('on');
  setTimeout(() => {
    heroTitle.classList.add('in');
    scentList.classList.add('in');
    heroBits.forEach((el) => el.classList.add('in'));
  }, still ? 0 : 280);
  lenis?.start();
})();

// Dev only: jump without easing, for checking stills of the scroll.
if (import.meta.env.DEV) Object.assign(window, {
  __go: (y: number) => { if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y); },
  __pos: () => ({ hero: hero.top, heroPin: hero.pin, shop: shopSec.top, shopPin: shopSec.pin, word: wordTop, vh }),
});
// Dev only: GPU cost of one frame of each scene (a pixel read waits for the GPU).
if (import.meta.env.DEV) Object.assign(window, {
  __bench: (n = 40) => {
    const read = (c: HTMLCanvasElement) => { const g = (c.getContext('webgl2') as WebGL2RenderingContext); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); };
    const time = (fn: () => void, c: HTMLCanvasElement) => { fn(); read(c); const t0 = performance.now(); for (let i = 0; i < n; i++) { fn(); read(c); } return +((performance.now() - t0) / n).toFixed(2); };
    return {
      hero: heroGL ? time(() => heroGL!.frame(performance.now() / 1000, 1 / 60, 0, 0, 0), $('.gl-hero')) : null,
      shop: shopGL ? time(() => shopGL!.frame(1 / 60, 1), $('.gl-shop')) : null,
    };
  },
});
