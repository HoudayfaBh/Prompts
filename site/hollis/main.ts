import Lenis from 'lenis';

// another session editing its own hero must not reload this page (shared dev server)
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]hollis|public[\\/]hollis)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/hollis/');
  if (!mine) return new Promise<void>(() => {});
});

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}hollis/`;
const phone = matchMedia('(max-width: 760px)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = phone || Math.max(innerWidth, innerHeight) < 1000;

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out = (t: number) => 1 - Math.pow(1 - t, 3);

// ---------- pictures ----------
const loads: Promise<unknown>[] = [];
for (const img of $$<HTMLImageElement>('img[data-src]')) {
  img.decoding = 'async';
  img.src = `${base}${img.dataset.src}${small ? '-s' : ''}.webp`;
  if (img.closest('.hero')) loads.push(img.decode().catch(() => {}));
}

// ---------- the creed is set word by word ----------
const creed = $('.creed-text');
const wrapWords = (node: Node) => {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === 3) {
      const frag = document.createDocumentFragment();
      for (const part of (child.textContent ?? '').split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { frag.append(part); continue; }
        const w = document.createElement('span');
        w.className = 'w';
        w.textContent = part;
        frag.append(w);
      }
      child.replaceWith(frag);
    } else wrapWords(child);
  }
};
wrapWords(creed);
const words = $$('.w', creed);

// ---------- elements ----------
const nav = $('.nav');
const hero = $('.hero'), hCopy = $('.h-copy'), photo = $('.h-photo'), sharp = $('.h-photo .sharp'), soft = $('.h-photo .soft');
const hLoops = $('.h-loops');
const turn1 = $('.h-turn1 [data-lines]'), turn1x = $$('.h-turn1 .label, .h-turn1 .t-small');
const disc = $('.h-disc'), ringSvg = $<SVGSVGElement>('.h-ring'), ring = $<SVGCircleElement>('.h-ring circle');
const turn2 = $('.h-turn2 [data-lines]'), turn2x = $$('.h-turn2 .label, .h-turn2 .t-small');
const cardsBox = $('.cards'), cards = $$('.card');
const pars = $$<HTMLElement>('[data-par]');
const ips = $$<HTMLElement>('[data-ip]').map((el) => { el.style.setProperty('--ip', el.dataset.ip!); return { el, img: $<HTMLImageElement>('img', el), k: parseFloat(el.dataset.ip!) }; });
const method = $('.method'), mPath = $<SVGPathElement>('.m-path path');
const sheet = $('.r-sheet'), roomImg = $('.r-img'), rLoops = $$<SVGGeometryElement>('.r-loops ellipse, .r-loops path');
const foot = $('.foot');

// layout cache, read on resize only
let vw = innerWidth, vh = innerHeight;
const L = { hero: 0, heroH: 0, cards: 0, creed: 0, creedH: 0, method: 0, methodH: 0, room: 0, roomH: 0, foot: 0, pars: [] as { top: number; h: number; k: number }[], ips: [] as { top: number; h: number }[] };
const docTop = (el: Element) => el.getBoundingClientRect().top + scrollY;
const measure = () => {
  vw = innerWidth; vh = innerHeight;
  L.hero = docTop(hero); L.heroH = hero.offsetHeight;
  L.cards = docTop(cardsBox);
  L.creed = docTop(creed); L.creedH = creed.offsetHeight;
  L.method = docTop(method); L.methodH = method.offsetHeight;
  L.room = docTop(sheet); L.roomH = sheet.offsetHeight;
  L.foot = docTop(foot);
  L.pars = pars.map((el) => {
    const t = el.style.transform; el.style.transform = '';
    const r = { top: docTop(el), h: el.offsetHeight, k: parseFloat(el.dataset.par!) };
    el.style.transform = t;
    return r;
  });
  const moved = [...cards, ...pars], keep = moved.map((m) => m.style.transform);
  moved.forEach((m) => (m.style.transform = ''));
  L.ips = ips.map(({ el }) => ({ top: docTop(el), h: el.offsetHeight }));
  moved.forEach((m, i) => (m.style.transform = keep[i]));
  ringSvg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
  ring.setAttribute('cx', String(vw)); ring.setAttribute('cy', String(vh));
};

// ---------- hero pointer: a quiet drift ----------
const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
if (!phone) addEventListener('pointermove', (e) => { ptr.tx = e.clientX / vw - 0.5; ptr.ty = e.clientY / vh - 0.5; }, { passive: true });

let tone = '';
const setTone = (t: string) => { if (t !== tone) { tone = t; nav.dataset.tone = t; } };
const state = new Map<Element, boolean>();
const flag = (el: Element, on: boolean, cls = 'in') => { if (state.get(el) !== on) { state.set(el, on); el.classList.toggle(cls, on); } };
const fadeUp = (els: HTMLElement[], k: number, dist = 18) => { for (const e of els) { e.style.opacity = k.toFixed(3); e.style.transform = `translateY(${((1 - out(k)) * dist).toFixed(1)}px)`; } };

let lastY = -1;
const ipLast: string[] = [];
const frame = (y: number, force = false) => {
  ptr.x += (ptr.tx - ptr.x) * 0.06; ptr.y += (ptr.ty - ptr.y) * 0.06;
  const moving = Math.abs(ptr.tx - ptr.x) + Math.abs(ptr.ty - ptr.y) > 0.0005;
  if (!force && y === lastY && !moving) return;
  lastY = y;

  // 1 · hero, in screens scrolled
  const t = (y - L.hero) / vh;
  if (t < L.heroH / vh) {
    const c = seg(t, 0, 0.6);
    hCopy.style.transform = `translate3d(0, ${-out(c) * 14}vh, 0)`;
    hCopy.style.opacity = String(1 - seg(t, 0.04, 0.4));
    hLoops.style.opacity = String(1 - seg(t, 0.02, 0.35));
    const z = 1 + 0.06 * seg(t, 0, 1.4);
    sharp.style.transform = soft.style.transform = `translate3d(${(ptr.x * -14).toFixed(2)}px, ${(ptr.y * -10).toFixed(2)}px, 0) scale(${z})`;
    const haze = seg(t, 0.06, 0.6);
    soft.style.opacity = String(haze);
    photo.style.setProperty('--tint', (0.16 * haze).toFixed(3));
    flag(turn1, t > 0.4);
    fadeUp(turn1x, seg(t, 0.5, 0.85));
    const diag = Math.hypot(vw, vh);
    const r = io(seg(t, 1.3, 2.1)) * diag * 1.02;
    disc.style.clipPath = `circle(${r.toFixed(1)}px at 100% 100%)`;
    ring.setAttribute('r', Math.max(0, r).toFixed(1));
    ringSvg.style.opacity = String(seg(t, 1.3, 1.36) * (1 - seg(t, 1.9, 2.08)));
    flag(turn2, t > 1.85);
    fadeUp(turn2x, seg(t, 1.92, 2.22));
    setTone(r > Math.hypot(vw * 0.94, vh * 0.92) ? 'dark' : 'light');
  } else setTone('dark');

  // 2 · programme cards rise and grow, one after another
  const cTop = L.cards - y;
  cards.forEach((p, i) => {
    const e = out(clamp(((vh - cTop) / (vh * 0.95)) - (phone ? 0 : i * 0.08)));
    p.style.transform = `translate3d(0, ${((1 - e) * 16).toFixed(2)}vh, 0)`;
    p.style.setProperty('--clip', `${((1 - e) * 56).toFixed(2)}%`);
  });

  // 3 · creed fills as it crosses the screen
  const f = seg(y, L.creed - vh * 0.8, L.creed + L.creedH - vh * 0.38);
  const lit = f * words.length;
  words.forEach((w, i) => flag(w, i < lit, 'on'));

  // 4 · story photographs drift at their own speeds
  L.pars.forEach((p, i) => {
    const mid = p.top + p.h / 2 - y - vh / 2;
    pars[i].style.transform = `translate3d(0, ${(mid * p.k).toFixed(1)}px, 0)`;
  });

  // 4b · inside every frame the picture slides from its lower edge to its upper edge while the frame
  // crosses the screen, so the picture travels slower than the page (as in the reference)
  L.ips.forEach((p, i) => {
    const t = clamp((y + vh - p.top) / (vh + p.h));
    const v = `0 ${(-(1 - t) * p.h * ips[i].k).toFixed(1)}px`;
    if (ipLast[i] !== v) { ipLast[i] = v; ips[i].img.style.translate = v; }
  });

  // 5 · the method line draws as you go down
  const mp = seg(y, L.method - vh * 0.2, L.method + L.methodH - vh * 1.05);
  mPath.style.strokeDashoffset = (1 - mp).toFixed(4);

  // 6 · the dark room rises; its big corner softens; its loops draw in
  const rt = L.room - y;
  const rr = clamp(rt / vh) * Math.min(vw * 0.4, vh * 0.85);
  sheet.style.clipPath = `inset(0 round ${rr.toFixed(1)}px 0 0 0)`;
  roomImg.style.transform = `translate3d(0, ${((rt - (vh - L.roomH) / 2) * -0.1).toFixed(1)}px, 0)`;
  const rd = seg(-rt, -vh * 0.45, vh * 0.35);
  rLoops.forEach((l, i) => { l.style.strokeDashoffset = (1 - io(clamp(rd * 1.15 - i * 0.12))).toFixed(4); });
  const navY = 44;
  if ((rt < navY && rt + L.roomH > navY) || L.foot - y < navY) setTone('light');
};

// ---------- reveals ----------
const reveal = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target); }
}, { rootMargin: '0px 0px -12% 0px' });
for (const el of $$('[data-lines], .rise, .step')) if (!el.closest('.hero')) reveal.observe(el);

// ---------- questions ----------
for (const q of $$('.q')) $('button', q).addEventListener('click', () => {
  const open = !q.classList.contains('open');
  for (const o of $$('.q.open')) o.classList.remove('open');
  q.classList.toggle('open', open);
});

// ---------- run ----------
const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95, smoothWheel: !still });
// #approach lives inside the pinned hero: aim for the moment the disc has closed
$('#approach').removeAttribute('id');
for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) a.addEventListener('click', (e) => {
  const id = a.getAttribute('href')!;
  e.preventDefault();
  if (id === '#approach') return lenis.scrollTo(L.hero + vh * 2.35, { duration: 2.6 });
  if (id === '#top') return lenis.scrollTo(0, { duration: 2.4 });
  const target = $(id);
  if (target) lenis.scrollTo(target, { duration: 2.4 });
});

measure();
addEventListener('resize', () => { measure(); frame(lenis.scroll, true); });
new ResizeObserver(() => { measure(); frame(lenis.scroll, true); }).observe(document.body);
const loop = (time: number) => { lenis.raf(time); frame(lenis.scroll); requestAnimationFrame(loop); };
frame(scrollY, true);
requestAnimationFrame(loop);

// ---------- arrival: the photograph settles, the loops draw, the headline rises ----------
Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 1600))]).then(() => {
  requestAnimationFrame(() => {
    document.body.classList.remove('boot');
    $('.h-title').classList.add('in');
  });
});
