import Lenis from 'lenis';

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}motive/`;
const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.max(innerWidth, innerHeight) < 1000 || phone;
let narrow = innerWidth <= 760;
const pic = (n: string) => `${base}${n}${small ? '-s' : ''}.webp`;

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out = (t: number) => 1 - Math.pow(1 - t, 3);
const inq = (t: number) => t * t * t;

for (const img of $$<HTMLImageElement>('img[data-src]')) img.src = pic(img.dataset.src!);

/** Split text into one span per letter. */
function letters(el: HTMLElement, text: string) {
  el.textContent = '';
  return [...text].map((ch) => {
    const s = document.createElement('span');
    s.textContent = ch;
    el.append(s);
    return s;
  });
}

// ---------- hero ----------
const heroWord = $('.hero-word');
const heroFront = heroWord.cloneNode(true) as HTMLElement;
heroFront.classList.add('front');
heroWord.after(heroFront);
const FRONT = 4; // the V stands in front of the horse's hind legs
for (const [n, w] of [[0, heroWord], [1, heroFront]] as const) {
  letters($('.hw-in', w), 'MOTIVE').forEach((s, i) => {
    s.style.setProperty('--d', `${(0.5 + Math.abs(i - 2.5) * 0.08).toFixed(2)}s`);
    if (n === 1 && i !== FRONT) s.style.visibility = 'hidden';
  });
}
const horse = $('.horse');
const heroCopy = $('.hero-copy');
const halo = $('.halo');

// ---------- practice: billboard slats ----------
const FACES = ['f-identity', 'f-direction', 'f-digital'];
const FACE_AR = 2688 / 1152;
const NS = phone ? 7 : 14;
const wallWrap = $('.wall-wrap');
const wall = $('.wall');
const slatsEl = $('.slats');
type Slat = { el: HTMLElement; prism: HTMLElement; faces: HTMLElement[]; shade: HTMLElement[]; gloss: HTMLElement[]; hover: number; last: string };
const slats: Slat[] = [];
for (let i = 0; i < NS; i++) {
  const el = document.createElement('div');
  el.className = 'slat';
  const prism = document.createElement('div');
  prism.className = 'prism';
  const faces: HTMLElement[] = [], shade: HTMLElement[] = [], gloss: HTMLElement[] = [];
  for (let k = 0; k < 3; k++) {
    const f = document.createElement('div');
    f.className = 'face';
    f.style.backgroundImage = `url(${pic(FACES[k])})`;
    const s = document.createElement('i'), g = document.createElement('b');
    f.append(s, g);
    prism.append(f);
    faces.push(f); shade.push(s); gloss.push(g);
  }
  el.append(prism);
  slatsEl.append(el);
  slats.push({ el, prism, faces, shade, gloss, hover: 0, last: '' });
}
let slatR = 0;
function layoutSlats() {
  const W = wall.clientWidth, H = wall.clientHeight;
  const w = W / NS;
  slatR = w / (2 * Math.sqrt(3)); // inradius of the triangular prism
  let bw = W, bh = W / FACE_AR;
  if (bh < H) { bh = H; bw = H * FACE_AR; }
  const ox = (W - bw) / 2, oy = (H - bh) / 2;
  slats.forEach((s, i) => {
    s.faces.forEach((f, k) => {
      f.style.backgroundSize = `${bw.toFixed(1)}px ${bh.toFixed(1)}px`;
      f.style.backgroundPosition = `${(ox - i * w - 0.5).toFixed(1)}px ${oy.toFixed(1)}px`;
      f.style.transform = `rotateY(${k * 120}deg) translateZ(${slatR.toFixed(2)}px)`;
    });
    s.last = '';
  });
}

// "We make brands / images / experiences": letters that turn with the wall
const words = $$('.roll .w').map((w) => letters(w, w.textContent!.trim()));
const discItems = $$('.disc li');
const discBars = $$('.disc .bar i');

// ---------- work ----------
const projs = $$('.proj').map((el) => ({
  el,
  frame: $('.frame', el),
  l: $('.ttl .l', el),
  r: $('.ttl .r', el),
  meta: $('.meta', el),
  vis: false,
}));
projs.forEach((p, k) => { p.el.style.zIndex = String(20 - k); });
const sun = $('.sun');
const coda = $('.coda');
const codaDot = $('.coda .dot');
const countB = $('.work .count b');
const workCap = $<SVGElement>('.work .cap');
const contactCap = $<SVGElement>('.contact .cap');

// ---------- approach ----------
const manifesto = $('.manifesto');
const wds: HTMLElement[] = [];
{
  const nodes = [...manifesto.childNodes];
  manifesto.textContent = '';
  for (const n of nodes) {
    if (n.nodeType === Node.TEXT_NODE) {
      for (const part of (n.textContent ?? '').split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { manifesto.append(' '); continue; }
        const s = document.createElement('span');
        s.className = 'wd';
        s.textContent = part;
        manifesto.append(s);
        wds.push(s);
      }
    } else {
      const s = document.createElement('span');
      s.className = 'wd';
      s.append(n);
      manifesto.append(s);
      wds.push(s);
    }
  }
}
const verbs = $$('.verb');
const endLetters = letters($('.end-word'), 'MOTIVE');
const nav = $('.nav');

// ---------- layout cache ----------
const L = { vh: 0, vw: 0, practice: 0, practiceH: 0, work: 0, workH: 0, approach: 0, contact: 0, mani: 0, maniH: 0, verbs: [] as number[], end: 0, endH: 0, fw: 0, dotX: 0, dotY: 0, dotR: 0, sunR: 0 };
const top = (el: Element) => el.getBoundingClientRect().top + scrollY;
function measure() {
  L.vh = innerHeight; L.vw = innerWidth;
  narrow = innerWidth <= 760;
  const pr = $('.practice'), wk = $('.work');
  L.practice = top(pr); L.practiceH = pr.offsetHeight;
  L.work = top(wk); L.workH = wk.offsetHeight;
  L.approach = top($('.approach'));
  L.contact = top($('.contact'));
  L.mani = top(manifesto); L.maniH = manifesto.offsetHeight;
  L.verbs = verbs.map(top);
  const ew = $('.end-word');
  L.end = top(ew); L.endH = ew.offsetHeight;
  L.fw = projs[0].frame.offsetWidth;
  // the coda's dot in viewport px (the stage is pinned, so this holds while it shows)
  const prev = coda.style.transform;
  coda.style.transform = 'none';
  const dr = codaDot.getBoundingClientRect(), sr = $('.stage').getBoundingClientRect();
  coda.style.transform = prev;
  L.dotX = dr.left + dr.width / 2 - sr.left;
  L.dotY = dr.top + dr.height / 2 - sr.top;
  L.dotR = dr.width / 2;
  L.sunR = Math.max(Math.hypot(L.dotX, L.dotY), Math.hypot(innerWidth - L.dotX, L.dotY), Math.hypot(L.dotX, innerHeight - L.dotY), Math.hypot(innerWidth - L.dotX, innerHeight - L.dotY)) * 1.02;
  layoutSlats();
  dirty = true;
}

// ---------- pointer ----------
let mx = 0, my = 0, tmx = 0, tmy = 0;
let wallX = -1; // pointer x over the wall, px from its left edge, or -1
addEventListener('pointermove', (e) => {
  tmx = e.clientX / innerWidth - 0.5;
  tmy = e.clientY / innerHeight - 0.5;
  dirty = true;
}, { passive: true });
if (!phone) {
  wallWrap.addEventListener('pointermove', (e) => { wallX = e.clientX - wall.getBoundingClientRect().left; });
  wallWrap.addEventListener('pointerleave', () => { wallX = -1; });
}

// ---------- scroll ----------
const lenis = phone ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, smoothWheel: !still });
if (import.meta.env.DEV) (window as unknown as { __lenis: Lenis | null }).__lenis = lenis;
for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href')!.slice(1);
    const t = id === 'top' ? 0 : id === 'work' ? L.work : id === 'practice' ? L.practice : id === 'approach' ? L.approach : id === 'contact' ? L.contact : null;
    if (t == null) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(t, { duration: 2.2, easing: io });
    else scrollTo({ top: t, behavior: still ? 'auto' : 'smooth' });
  });
}

let dirty = true, lastY = -1;
const fx = (n: number) => n.toFixed(2);

function practice(y: number) {
  const { vh } = L;
  // entering: the wall stands up from a slight tilt
  const e = out(clamp((y - (L.practice - vh)) / vh));
  wall.style.transform = `translate3d(0,${fx((1 - e) * 9)}vh,0) rotateX(${fx((1 - e) * 16)}deg) scale(${fx(0.93 + 0.07 * e)})`;

  // pinned: holds on each face, turns between them
  const u = clamp((y - L.practice) / (L.practiceH - 2 * vh));
  const seg = (a: number, b: number) => clamp((u - a) / (b - a));
  const P = seg(0.14, 0.44) + seg(0.56, 0.86);
  const step = P >= 1 ? 1 : 0;
  const local = P - step;
  const S = 0.6; // stagger span across the wall

  const hoverOn = wallX >= 0;
  const W = wall.clientWidth, w = W / NS;
  let moving = false;
  slats.forEach((s, i) => {
    const target = hoverOn ? 18 * Math.exp(-((((i + 0.5) * w - wallX) / (w * 1.6)) ** 2)) : 0;
    s.hover += (target - s.hover) * 0.12;
    if (Math.abs(target - s.hover) > 0.05) moving = true;
    const pi = io(clamp(local * (1 + S) - S * (i / (NS - 1))));
    const turn = step === 1 && P >= 2 ? 2 : step + pi;
    const ang = -120 * turn - s.hover;
    const key = ang.toFixed(2);
    if (key === s.last) return;
    s.last = key;
    s.prism.style.transform = `translateZ(${fx(-slatR)}px) rotateY(${key}deg)`;
    for (let k = 0; k < 3; k++) {
      let th = (ang + k * 120) % 360;
      if (th > 180) th -= 360;
      if (th < -180) th += 360;
      const r = (th * Math.PI) / 180;
      const c = Math.cos(r);
      s.shade[k].style.opacity = c <= 0 ? '1' : fx((1 - c) * 0.95);
      s.gloss[k].style.opacity = c <= 0 ? '0' : fx(clamp(Math.sin(r) * 2.2) * c);
    }
  });

  // the italic word turns with the wall
  words.forEach((ls, k) => {
    const m = ls.length;
    const enter = k === 0 ? 1 : clamp((P - (k - 1) - 0.12) / 0.7);
    const leave = k === 2 ? 0 : clamp((P - k - 0.12) / 0.7);
    ls.forEach((sp, j) => {
      const st = 0.45 * (j / Math.max(1, m - 1));
      const ee = io(clamp(enter * (1 + 0.45) - st));
      const xe = io(clamp(leave * (1 + 0.45) - st));
      let t: string;
      if (xe > 0) t = `translate3d(0,${fx(-xe * 105)}%,0) rotateX(${fx(xe * 75)}deg)`;
      else t = `translate3d(0,${fx((1 - ee) * 105)}%,0) rotateX(${fx(-(1 - ee) * 75)}deg)`;
      sp.style.transform = t;
    });
  });

  const active = P < 0.5 ? 0 : P < 1.5 ? 1 : 2;
  discItems.forEach((li, k) => li.classList.toggle('on', k === active));
  const zones = [[0, 0.3], [0.3, 0.71], [0.71, 1]];
  discBars.forEach((b, k) => { b.style.transform = `scaleX(${fx(clamp((u - zones[k][0]) / (zones[k][1] - zones[k][0])))})`; });
  return moving;
}

function work(y: number) {
  const { vh, vw } = L;
  const rise = clamp((y - (L.work - vh)) / vh);
  workCap.style.transform = `translateY(-100%) scaleY(${fx(1 - out(rise))})`;

  const q = clamp((y - L.work) / (L.workH - vh));
  const N = projs.length;
  const lin = -0.55 + q * (N - 1 + 0.55 + 1.45);
  const fl = Math.floor(lin), fr = lin - fl;
  const P = fl + fr - (0.78 * Math.sin(2 * Math.PI * fr)) / (2 * Math.PI); // dwell on each picture
  const fw = L.fw;

  projs.forEach((p, k) => {
    const d = k - P;
    const s = Math.pow(3.2, -d);
    const fo = d > 1.25 ? 0 : d > 0.8 ? (1.25 - d) / 0.45 : d < -0.5 ? 0 : d < -0.1 ? 1 - (-0.1 - d) / 0.4 : 1;
    const vis = fo > 0.001;
    if (vis !== p.vis) { p.el.style.visibility = vis ? 'visible' : 'hidden'; p.vis = vis; }
    if (!vis) return;
    p.frame.style.transform = `translate3d(0,0,0) scale(${s.toFixed(4)})`;
    p.frame.style.opacity = fx(fo);
    // the name opens around the picture as it arrives
    const to = d > 0.62 ? 0 : d > 0.22 ? (0.62 - d) / 0.4 : d < -0.45 ? 0 : d < -0.08 ? 1 - (-0.08 - d) / 0.37 : 1;
    if (narrow) {
      // phones: the name stays whole above the picture and rides on its top edge
      const yy = -(fw / 3) * Math.min(s, 1.6) - vw * 0.05;
      p.l.style.transform = p.r.style.transform = `translate3d(0,${fx(yy)}px,0)`;
    } else {
      let gap = (fw / 2) * Math.min(s, 1.6) + vw * 0.018;
      if (d < 0) gap *= 1 + -d * 1.4;
      p.l.style.transform = `translate3d(${fx(-gap)}px,0,0)`;
      p.r.style.transform = `translate3d(${fx(gap)}px,0,0)`;
    }
    p.l.style.opacity = p.r.style.opacity = fx(out(clamp(to)));
    const mo = 1 - clamp((Math.abs(d) - 0.06) / 0.2);
    p.meta.style.opacity = fx(mo);
    p.meta.style.transform = `translate3d(0,${fx((1 - mo) * (d > 0 ? 18 : -18))}px,0)`;
  });
  const idx = clamp(Math.round(P), 0, N - 1);
  countB.textContent = String(idx + 1).padStart(2, '0');

  // a closing line, whose crimson full stop grows until it is the next page
  const e = P - (N - 1);
  const co = clamp((e - 0.42) / 0.2);
  coda.style.opacity = fx(co);
  coda.style.transform = `translate3d(0,${fx((1 - out(co)) * 4)}vh,0)`;
  const st = clamp((e - 0.78) / 0.62);
  const r = inq(st) * L.sunR + (st > 0 ? L.dotR : 0);
  sun.style.clipPath = st > 0 ? `circle(${fx(r)}px at ${fx(L.dotX)}px ${fx(L.dotY)}px)` : 'circle(0 at 50% 50%)';
}

function approach(y: number) {
  const { vh } = L;
  // words light up as they pass the lower third
  const p = clamp((y + vh * 0.78 - L.mani) / (L.maniH + vh * 0.25));
  const lit = Math.round(p * wds.length);
  wds.forEach((w, i) => w.classList.toggle('lit', i < lit));
  verbs.forEach((v, i) => {
    const t = out(clamp((y + vh - L.verbs[i]) / (vh * 0.7) - i * 0.08));
    v.style.transform = `translate3d(0,${fx((1 - t) * 14)}vh,0)`;
    v.style.opacity = fx(clamp(t * 1.4));
  });
  const rise = clamp((y - (L.contact - vh)) / vh);
  contactCap.style.transform = `translateY(-100%) scaleY(${fx(1 - out(rise))})`;
  // the closing wordmark rises letter by letter
  const e = clamp((y + vh - L.end) / (L.endH + vh * 0.05));
  endLetters.forEach((s, i) => {
    const t = out(clamp(e * 1.5 - Math.abs(i - 2.5) * 0.09));
    s.style.transform = `translate3d(0,${fx((1 - t) * 100)}%,0)`;
  });
}

function hero(y: number) {
  const { vh } = L;
  if (y > vh * 1.2) return;
  mx += (tmx - mx) * 0.06;
  my += (tmy - my) * 0.06;
  horse.style.transform = `translate3d(${fx(mx * -22)}px,${fx(y * 0.1 + my * -10)}px,0)`;
  heroWord.style.transform = heroFront.style.transform = `translate3d(${fx(mx * 10)}px,${fx(y * 0.06)}px,0)`;
  heroCopy.style.transform = `translate3d(0,${fx(y * -0.12)}px,0)`;
  halo.style.transform = `translate3d(${fx(mx * -9)}px,${fx(y * 0.16 + my * -5)}px,0)`;
  return Math.abs(tmx - mx) + Math.abs(tmy - my) > 0.0005;
}

let navMode = '';
let navHidden = false;
function frame(t: number) {
  lenis?.raf(t);
  const y = lenis ? lenis.animatedScroll : scrollY;
  const moved = y !== lastY;
  if (moved || dirty) {
    const a = hero(y);
    const b = practice(y);
    work(y);
    approach(y);
    const mode = y >= L.work - 40 && y < L.approach - 40 ? 'dark' : y >= L.approach - 40 && y < L.contact - 40 ? 'red' : '';
    if (mode !== navMode) {
      nav.classList.toggle('dark', mode !== '');
      nav.classList.toggle('red', mode === 'red');
      navMode = mode;
    }
    const hide = y > L.vh * 0.6 && y > lastY + 0.5 ? true : y < lastY - 2 || y < L.vh * 0.6 ? false : navHidden;
    if (hide !== navHidden) { nav.classList.toggle('away', hide); navHidden = hide; }
    dirty = !!(a || b || wallX >= 0);
    lastY = y;
  }
  requestAnimationFrame(frame);
}

// ---------- start ----------
measure();
addEventListener('resize', () => { measure(); });
const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
const horseImg = $<HTMLImageElement>('.horse img');
Promise.race([
  Promise.all([horseImg.decode().catch(() => {}), fonts]),
  new Promise((r) => setTimeout(r, 2200)),
]).then(() => {
  measure();
  requestAnimationFrame(frame);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.body.classList.remove('boot');
    document.body.classList.add('ready');
    setTimeout(() => {
      document.body.classList.add('done');
      // decode the wall faces and the work before they turn into view
      const keep: HTMLImageElement[] = [];
      for (const n of [...FACES, 'w-halden', 'w-ardente', 'w-kiln', 'w-northline']) {
        const im = new Image();
        im.src = pic(n);
        im.decode().catch(() => {});
        keep.push(im);
      }
      (window as unknown as { __keep: HTMLImageElement[] }).__keep = keep;
    }, 1600);
  }));
});
// fonts can shift the layout after the first measure
fonts.then(() => measure());
addEventListener('load', () => measure());

if (import.meta.hot) {
  // other sessions edit files in this repo; don't let their reloads reset this page
  import.meta.hot.on('vite:beforeFullReload', (p: { triggeredBy?: string }) =>
    p.triggeredBy && !p.triggeredBy.includes('/motive/') ? new Promise(() => {}) : undefined);
}
