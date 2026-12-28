import Lenis from 'lenis';
import { Mobile } from './mobile';
import { Fan, type BladeSrc } from './fan';

// another session editing its own hero must not reload this page (shared dev server)
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', (p: { path?: string; triggeredBy?: string }) => {
  const mine = p.triggeredBy ? /[\\/](site[\\/]velo|public[\\/]velo)[\\/]/.test(p.triggeredBy) : !p.path || p.path === '*' || p.path.includes('/velo/');
  if (!mine) return new Promise<void>(() => {});
});

const base = `${import.meta.env.BASE_URL.replace(/^\.\//, '../')}velo/`;
const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.max(innerWidth, innerHeight) < 1000 || phone;
const url = (n: string) => `${base}${n}${small ? '-s' : ''}.webp`;
const dpr = Math.min(devicePixelRatio || 1, phone ? 1.6 : 2);

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const sm = (t: number) => t * t * (3 - 2 * t);
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---------- the brand, read from the stylesheet so one place re-skins canvases and page alike ----------
const css = getComputedStyle(document.documentElement);
const v = (n: string) => css.getPropertyValue(n).trim();
const B = { cream: v('--cream'), paper: v('--paper'), shell: v('--shell'), blush: v('--blush'), rose: v('--rose'), wine: v('--wine'), ink: v('--ink') };

const cache = new Map<string, Promise<HTMLImageElement>>();
const pic = (n: string, full = false) => {
  const key = n + (full ? '!' : '');
  if (!cache.has(key)) cache.set(key, new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.decoding = 'async';
    i.onload = () => i.decode().then(() => res(i), () => res(i));
    i.onerror = rej;
    i.src = full ? `${base}${n}.webp` : url(n);
  }));
  return cache.get(key)!;
};
for (const img of $$<HTMLImageElement>('img[data-src]')) { img.decoding = 'async'; img.src = url(img.dataset.src!); }

/** a piecewise timeline with holds: stops at values, eased moves between */
const timeline = (keys: [number, number][]) => (u: number) => {
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [u1, v1] = keys[i], [u0, v0] = keys[i - 1];
    if (u <= u1) return v0 + (v1 - v0) * io(seg(u, u0, u1));
  }
  return keys[keys.length - 1][1];
};

// ---------- smooth scroll ----------
const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: !still });

// ---------- sections ----------
const hero = $('.hero');
const fanSec = $('.fan'), fanPin = $('.pin', fanSec);
const workSec = $('.work'), workPin = $('.pin', workSec);
const apSec = $('.approach'), apPin = $('.pin', apSec);
const contact = $('.contact');
const nav = $('.nav');

let W = innerWidth, H = innerHeight;
const off = { hero: 0, fan: 0, work: 0, ap: 0, contact: 0, heroH: 0 };
const top = (el: HTMLElement) => { let y = 0; for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop; return y; };

// ---------- 1 · hero mobile ----------
const mobile = new Mobile($<HTMLCanvasElement>('.mobile'), B, (n) => pic(n), { dpr, phone });

// ---------- 2 · fan ----------
const srcs: BladeSrc[] = $$('.blade').map((el) => {
  const kind = el.classList.contains('cover') ? 'cover' : el.classList.contains('cap') ? 'cap' : 'tint';
  return {
    kind,
    color: getComputedStyle(el).getPropertyValue('--c').trim() || undefined,
    num: kind === 'cover' ? '01 — 04' : el.querySelector('b')?.textContent ?? '',
    title: el.querySelector('h3')?.textContent ?? '',
    items: $$('li', el).map((li) => li.textContent ?? ''),
    name: kind === 'cover' ? 'Services' : el.dataset.name,
    imgName: el.querySelector<HTMLImageElement>('img')?.dataset.src,
  } as BladeSrc & { imgName?: string };
});
let fan: Fan | null = null;
const fanCanvas = document.createElement('canvas');
fanPin.prepend(fanCanvas);
const arc = $('.arc', fanPin);
const words: { el: HTMLElement; i: number }[] = [];
const descs = $$('.fan-desc .d'), idx = $$('.fan-index li');
const FAN_STOPS = [1, 3, 5, 7];
const fanS = timeline([[0, 0], [0.06, 0], [0.2, 1], [0.3, 1], [0.44, 3], [0.54, 3], [0.68, 5], [0.78, 5], [0.92, 7], [1, 7]]);
const FAN_U: Record<number, number> = { 1: 0.25, 3: 0.49, 5: 0.73, 7: 0.96 };

const buildArc = () => {
  if (!fan) return;
  arc.innerHTML = '';
  words.length = 0;
  const fs = Math.round(clamp(H * 0.066, 30, 70) * (W / H < 0.9 ? 0.8 : 1));
  const R = fan.len + fs * 0.55;
  const meas = document.createElement('canvas').getContext('2d')!;
  meas.font = `${fs}px Gloock`;
  srcs.forEach((s, i) => {
    if (s.kind !== 'cap') return;
    const L = meas.measureText(s.title ?? '').width;
    const beta = (L / 2 + fs) / R;
    const bw2 = Math.ceil(R * Math.sin(beta)) + 4;
    const cy = fs * 1.15 + R;
    const hgt = Math.ceil(fs * 1.2 + R * (1 - Math.cos(beta)) + 8);
    const el = document.createElement('div');
    el.className = 'aw';
    el.style.cssText = `position:absolute;left:${-bw2}px;top:${-cy}px;width:${bw2 * 2}px;height:${hgt}px;transform-origin:${bw2}px ${cy}px;will-change:transform,opacity;opacity:0`;
    const x0 = bw2 - R * Math.sin(beta), y0 = cy - R * Math.cos(beta), x1 = bw2 + R * Math.sin(beta);
    el.innerHTML = `<svg width="${bw2 * 2}" height="${hgt}" viewBox="0 0 ${bw2 * 2} ${hgt}" style="overflow:visible;display:block"><path id="ap${i}" d="M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y0}" fill="none"/><text font-size="${fs}" text-anchor="middle"><textPath href="#ap${i}" startOffset="50%">${s.title}</textPath></text></svg>`;
    arc.append(el);
    words.push({ el, i });
  });
};

// ---------- 3 · work ----------
const prints = $$('.print'), names = $$('.nm'), cur = $('.count .cur'), badge = $('.badge');
const TILT = [-2.4, 4.2, -3.4, 3.2, -4.4];
const OFFX = [0, 34, -38, 26, -30], OFFY = [0, -12, 10, 16, -8];
const DRIFT = [1, -1, 1, -1, 1];
const workC = timeline([[0, 0], [0.08, 0], [0.24, 1], [0.32, 1], [0.48, 2], [0.56, 2], [0.72, 3], [0.8, 3], [0.96, 4], [1, 4]]);
let hovPrint: HTMLElement | null = null;
let bx = 0, by = 0, tbx = 0, tby = 0;
for (const p of prints) {
  p.addEventListener('pointerenter', () => { hovPrint = p; p.classList.add('hov'); badge.classList.add('on'); });
  p.addEventListener('pointerleave', () => { if (hovPrint === p) hovPrint = null; p.classList.remove('hov'); badge.classList.remove('on'); });
  p.addEventListener('pointermove', (e) => {
    const r = p.getBoundingClientRect();
    p.style.setProperty('--ox', `${((e.clientX - r.left) / r.width) * 100}%`);
    p.style.setProperty('--oy', `${((e.clientY - r.top) / r.height) * 100}%`);
  });
}

// ---------- 4 · approach bands ----------
const bandsBox = $('.bands', apPin), bands = $$('.band', apPin);
const apA = timeline([[0, 0], [0.1, 0], [0.24, 1], [0.34, 1], [0.48, 2], [0.58, 2], [0.72, 3], [0.84, 3], [1, 3]]);
let bandsH = 0, bandsTop = 0, rowH = 86;

// ---------- 5 · hanging wordmark ----------
const letters = $$('.lt').map((el, i) => ({ el, a: 0, v: 0, drop: 1, dv: 0, delay: i * 0.11 }));
let contactIn = false, contactT = 0;

// ---------- layout ----------
const layout = () => {
  // the picture is as tall as the screen with the phone's address bar hidden: draw it for its own height
  W = innerWidth; H = fanPin.clientHeight;
  off.hero = top(hero); off.heroH = hero.offsetHeight;
  off.fan = top(fanSec); off.work = top(workSec); off.ap = top(apSec); off.contact = top(contact);
  mobile.resize(hero.clientWidth, hero.clientHeight);
  if (fan) { fan.resize(W, H); buildArc(); }
  rowH = W < 760 ? 62 : Math.round(clamp(H * 0.095, 64, 92));
  bandsH = bandsBox.clientHeight;
  bandsTop = bandsBox.offsetTop;
  for (const b of bands) { b.style.height = `${bandsH + bandsTop + 40}px`; b.style.setProperty('--rowh', `${rowH}px`); }
};
let lay = 0;
new ResizeObserver(() => { cancelAnimationFrame(lay); lay = requestAnimationFrame(layout); }).observe(document.body);
addEventListener('resize', () => { cancelAnimationFrame(lay); lay = requestAnimationFrame(layout); });

// ---------- pointer ----------
let mx = -1, my = -1;
addEventListener('pointermove', (e) => {
  mx = e.clientX; my = e.clientY;
  const hy = my + scrollY - off.hero;
  if (hy < off.heroH) mobile.pointer(mx, hy, performance.now() / 1000);
  if (fan && scrollY > off.fan - H && scrollY < off.work + H) fan.pointer(mx, my);
  tbx = mx; tby = my;
}, { passive: true });
fanCanvas.addEventListener('pointerleave', () => fan?.leave());
const goFan = (k: number) => lenis.scrollTo(off.fan + FAN_U[k] * H * 4.2, { duration: 1.6 });
fanCanvas.addEventListener('click', () => {
  if (!fan || fan.hovered < 0) return;
  const i = fan.hovered;
  const k = FAN_STOPS.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) || (Math.abs(b - i) === Math.abs(a - i) && b > i) ? b : a), 1);
  goFan(srcs[i].kind === 'cover' ? 1 : k);
});
idx.forEach((li) => li.querySelector('button')!.addEventListener('click', () => goFan(+li.dataset.k!)));
for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) a.addEventListener('click', (e) => {
  const id = a.getAttribute('href')!;
  const el = id === '#top' ? document.body : $(id);
  if (!el) return;
  e.preventDefault();
  const y = id === '#top' ? 0 : id === '#services' ? off.fan + FAN_U[1] * H * 4.2 : id === '#work' ? off.work : id === '#approach' ? off.ap : off.contact;
  lenis.scrollTo(y, { duration: 2.2 });
});

// ---------- the frame ----------
let last = performance.now(), lastY = scrollY, fanK = -1, workK = -1;
const setOn = (list: HTMLElement[], k: number, attr = 'k') => {
  for (const el of list) {
    const m = +(el.dataset[attr] ?? -1) === k;
    if (m) { el.classList.remove('off'); el.classList.add('on'); }
    else if (el.classList.contains('on')) { el.classList.remove('on'); el.classList.add('off'); }
  }
};

const frame = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = now / 1000;
  lenis.raf(now);
  const y = scrollY;
  const vel = (y - lastY) / Math.max(dt, 1 / 240); lastY = y;

  // 1 · hero
  const heroVis = y < off.heroH;
  mobile.stir(vel);
  mobile.frame(dt, t, heroVis);

  // 2 · fan
  const fu = (y - off.fan) / (H * 4.2);
  const fanVis = y > off.fan - H && y < off.work + H * 0.02;
  const s = fanS(clamp(fu));
  const sp = sm(clamp(s));
  fanSec.classList.toggle('open', sp > 0.6);
  $('.fan-head', fanPin).classList.toggle('in', s < 0.3 && y > off.fan - H * 0.6);
  if (fan) {
    fan.set(s, sp);
    fan.frame(dt, t, fanVis);
    const rise = (1 - sp) * H * 0.2;
    const rivetY = H + fan.drop + rise;
    arc.style.transform = `translate3d(${W / 2}px, ${rivetY}px, 0)`;
    for (const w of words) {
      // the words ride their own dial: one service per 22°, independent of the blades' spacing
      const ang = (w.i - s) * 11 * sp;
      const o = sm(seg(sp, 0.7, 1)) * (1 - sm(seg(Math.abs(ang), 8, 20)));
      w.el.style.transform = `rotate(${ang.toFixed(3)}deg)`;
      w.el.style.opacity = o.toFixed(3);
    }
  }
  const k = sp > 0.5 ? FAN_STOPS.reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a)) : -1;
  if (k !== fanK) { fanK = k; setOn(descs, k); for (const li of idx) li.classList.toggle('on', +li.dataset.k! === k); }
  // the services stage sinks a little as the work sheet rises over it
  const fe = seg(y, off.work - H, off.work);
  fanPin.style.transform = fe > 0 ? `scale(${(1 - 0.06 * sm(fe)).toFixed(4)})` : '';

  // 3 · work
  const wu = (y - off.work) / (H * 4.4);
  const c = workC(clamp(wu));
  prints.forEach((p, i) => {
    const d = i - c;
    let tf: string;
    if (d > 0) {
      const dd = Math.min(d, 3);
      const e = Math.min(1, d);
      tf = `translate3d(${(OFFX[i] * e).toFixed(2)}px, ${(OFFY[i] * e + dd * 12).toFixed(2)}px, 0) scale(${(1 - dd * 0.04).toFixed(4)}) rotate(${(TILT[i] * e).toFixed(3)}deg)`;
    } else {
      const f = -d;
      tf = `perspective(1600px) translate3d(${(f * W * 0.05 * DRIFT[i]).toFixed(2)}px, ${(-f * H * 1.2).toFixed(2)}px, ${(Math.min(f, 0.5) * 120).toFixed(1)}px) rotateX(${(Math.min(f * 2, 1) * 12).toFixed(2)}deg) rotate(${(f * 7 * DRIFT[i]).toFixed(3)}deg)`;
    }
    p.style.transform = tf;
    p.style.zIndex = String(10 - i);
    p.style.visibility = d < -1.05 ? 'hidden' : '';
  });
  const wk = Math.round(c);
  if (wk !== workK) { workK = wk; setOn(names, wk, 'i'); cur.textContent = String(wk + 1).padStart(2, '0'); }
  bx += (tbx - bx) * Math.min(1, dt * 14); by += (tby - by) * Math.min(1, dt * 14);
  badge.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(1)}px, 0)`;
  const we = seg(y, off.ap - H, off.ap);
  workPin.style.transform = we > 0 ? `scale(${(1 - 0.06 * sm(we)).toFixed(4)})` : '';
  if (we > 0.98 && hovPrint) { hovPrint.classList.remove('hov'); badge.classList.remove('on'); hovPrint = null; }

  // 4 · approach: bands open in turn, the last floods the stage
  const au = (y - off.ap) / (H * 4.6);
  const a = apA(clamp(au));
  const flood = io(seg(au, 0.86, 1));
  const n = bands.length;
  const open = bandsH - (n - 1) * rowH;
  let acc = 0, floodTop = 1e9;
  bands.forEach((b, i) => {
    const w = Math.max(0, 1 - Math.abs(a - i));
    let tp = acc;
    if (i === n - 1) { tp = acc * (1 - flood) - bandsTop * flood; floodTop = bandsTop + tp; }
    b.style.transform = `translate3d(0, ${tp.toFixed(2)}px, 0)`;
    b.style.borderRadius = i === n - 1 && flood > 0 ? `${(28 * (1 - flood)).toFixed(1)}px ${(28 * (1 - flood)).toFixed(1)}px 0 0` : '';
    const h3 = b.querySelector('h3') as HTMLElement;
    h3.style.transform = `scale(${(0.6 + 0.4 * sm(w)).toFixed(4)})`;
    const im = b.querySelector('img') as HTMLElement;
    im.style.transform = `translate3d(0, ${((i - a) * 30).toFixed(1)}px, 0) scale(1.12)`;
    acc += rowH + (open - rowH) * w;
  });

  // nav colour: light on the dark work sheet and on wine
  const dark = (y > off.work - 60 && y < off.ap - 60) || (y >= off.ap && floodTop < 40) || y > off.contact - 60;
  nav.classList.toggle('dark', dark);

  // 5 · hanging letters
  if (!contactIn && y > off.contact - H * 0.7) { contactIn = true; contactT = t; contact.classList.add('in'); }
  if (y > off.contact - H * 1.2) {
    const lr = $('.word', contact).getBoundingClientRect();
    letters.forEach((l, i) => {
      const r = l.el.getBoundingClientRect();
      // brushing a letter swings it on its thread
      if (mx > r.left && mx < r.right && my > lr.top - 40 && my < lr.bottom) l.v += clamp(pvx() / 900, -3, 3) * dt * 9;
      l.v += (-16 * l.a - 2.4 * l.v) * dt;
      l.a = clamp(l.a + l.v * dt, -0.5, 0.5);
      if (contactIn && t - contactT > l.delay) { l.dv += (-70 * l.drop - 10 * l.dv) * dt; l.drop += l.dv * dt; }
      const sway = Math.sin(t * 0.8 + i * 1.3) * 0.012;
      l.el.style.transform = `translate3d(0, ${(-l.drop * 70).toFixed(2)}%, 0) rotate(${(l.a + sway).toFixed(4)}rad)`;
    });
  }

  requestAnimationFrame(frame);
};

// pointer speed for the letters
let pmx = 0, pvxv = 0, pmt = 0;
addEventListener('pointermove', (e) => { const n = performance.now(); const d = Math.max(4, n - pmt); pvxv = ((e.clientX - pmx) / d) * 1000; pmx = e.clientX; pmt = n; }, { passive: true });
const pvx = () => (performance.now() - pmt < 80 ? pvxv : 0);

// ---------- boot ----------
const boot = async () => {
  layout();
  await Promise.all([
    document.fonts.load('40px Gloock'), document.fonts.load('italic 40px "Instrument Serif"'), document.fonts.load('600 20px "Hanken Grotesk Variable"'), document.fonts.load('500 20px "Hanken Grotesk Variable"'),
  ]).catch(() => {});
  const imgs = await Promise.all(srcs.map((s) => ((s as { imgName?: string }).imgName ? pic((s as { imgName?: string }).imgName!, !small) : Promise.resolve(undefined))));
  imgs.forEach((im, i) => { srcs[i].img = im; });
  await mobile.pending;
  fan = new Fan(fanCanvas, B, srcs, { dpr, phone });
  layout();
  // compile both scenes before anything moves
  mobile.frame(0, 0, true);
  fan.set(0, 0); fan.frame(0, 0, true);
  document.body.classList.remove('boot');
  hero.classList.add('in');
  mobile.start();
  requestAnimationFrame(frame);
  // decode every page picture during idle time, so none of them decodes on its first paint mid-scroll
  const queue = $$<HTMLImageElement>('img[data-src]');
  const idle = (cb: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(cb, { timeout: 600 }) : setTimeout(cb, 120));
  const next = () => { const im = queue.shift(); if (im) im.decode().catch(() => {}).finally(() => idle(next)); };
  idle(next);
};
boot();
