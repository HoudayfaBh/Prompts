import '@fontsource-variable/ysabeau/wght.css';
import './style.css';
import gsap from 'gsap';
import { Reel } from './film';
import { wordSVG } from './glyphs';
import { setupReserve } from './reserve';
import { Sound } from './sound';
import { DAY, Stage } from './stage';
import { hourAt, splitLines, STOPS, story } from './story';

const $ = <T extends Element>(s: string) => document.querySelector<T>(s)!;
const root = document.documentElement;
const base = `${import.meta.env.BASE_URL}terra/`.replace(/^\.\//, '../');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tall = () => innerWidth / innerHeight < 0.8;

history.scrollRestoration = 'manual';
$('.mark').innerHTML = wordSVG('TERRA');
for (const i of document.querySelectorAll<HTMLImageElement>('img[data-src]')) i.src = base + i.dataset.src;
splitLines();

async function run() {
  const stage = new Stage($<HTMLCanvasElement>('#stage'), base, tall);
  const sound = new Sound();
  let tl = story(tall());
  let target = 0, open = false, flight: gsap.core.Tween | null = null;

  const dialC = $<SVGCircleElement>('.dial circle'), done = $<SVGPathElement>('.dial .done'), time = $('.dial time');
  let shown = '';
  const dial = (min: number) => {
    const t = Math.min(1, Math.max(0, (min - 330) / (1305 - 330))), a = Math.PI * (1 - t);
    dialC.setAttribute('cx', String(42 + 36 * Math.cos(a))); dialC.setAttribute('cy', String(28 - Math.sin(a) * 25.5));
    done.style.strokeDashoffset = String(1 - t);
    const s = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60 / 5) * 5).padStart(2, '0')}`;
    if (s !== shown) time.textContent = shown = s;
  };

  // First light: the clock runs from 05:30 while the page gathers itself.
  const intro = { min: 330 };
  dial(330);
  const spans = (s: string) => document.querySelectorAll(s);
  gsap.set('.hero', { visibility: 'visible' });
  gsap.set(spans('.hero .ln > span'), { yPercent: 115 });
  gsap.set(spans('.facts li > *'), { yPercent: 150 });
  gsap.set(spans('.bar nav a, .sound, .book, .dial'), { y: -44, opacity: 0 });
  gsap.set('#stage', { opacity: 0 });
  await document.fonts.load('400 40px "Ysabeau Variable"');
  await stage.loadFirst();
  document.body.dataset.ready = '';

  const size = innerWidth * Math.min(devicePixelRatio, 2) > 2100 && innerWidth > 900 ? 1440 : 1080;
  const film = async () => {
    if (!Reel.ok() || calm) { await stage.loadRest(); return stage.loadStills(); }
    try {
      for (const [i, c] of ['a', 'b', 'c', 'd'].entries()) {
        await stage.reel.load(i, `${base}${c}-${size}.film`);
        if (i === 0) stage.loadRest();
      }
    } catch (e) { console.warn(e); await stage.loadStills(); await stage.loadRest(); }
  };
  film();

  let playing = true;
  const it = gsap.timeline({ onComplete: () => { playing = false; } });
  it.to('#stage', { opacity: 1, duration: 1.1, ease: 'power1.out' }, 0)
    .to(stage, { dawn: 1, duration: 4.2, ease: 'power1.inOut' }, 0.35)
    .to(stage, { rise: 1, duration: 3.0, ease: 'none' }, 0.5)
    .to(intro, { min: 372, duration: 4, ease: 'power1.inOut' }, 0.3)
    .to(spans('.bar nav a, .dial, .sound, .book'), { y: 0, opacity: 1, duration: 1.1, stagger: 0.07, ease: 'power4.out' }, 1.1)
    .to(spans('.hero .say .ln > span'), { yPercent: 0, duration: 1.4, stagger: 0.12, ease: 'power4.out' }, 1.5)
    .to(spans('.hero .aside .ln > span'), { yPercent: 0, duration: 1.3, stagger: 0.09, ease: 'power4.out' }, 1.9)
    .to(spans('.facts li'), { opacity: 1, duration: 0.01 }, 2)
    .to(spans('.facts b'), { yPercent: 0, duration: 1.2, stagger: 0.13, ease: 'power4.out' }, 2.5)
    .to(spans('.facts span'), { yPercent: 0, duration: 1.2, stagger: 0.13, ease: 'power4.out' }, 2.6);
  if (calm) it.progress(1);

  const read = () => { const m = root.scrollHeight - innerHeight; target = m > 0 ? (scrollY / m) * DAY.end : 0; };
  addEventListener('scroll', () => { read(); if (target > 0.1 && it.progress() < 1) it.timeScale(2.4); }, { passive: true });
  const to = (p: number) => {
    const m = root.scrollHeight - innerHeight, y = (p / DAY.end) * m, o = { y: scrollY };
    flight?.kill();
    if (calm) { scrollTo(0, y); return; }
    flight = gsap.to(o, { y, duration: Math.min(5.5, 1.1 + Math.abs(y - scrollY) / innerHeight * 0.42), ease: 'sine.inOut', onUpdate: () => scrollTo(0, o.y) });
  };
  for (const ev of ['wheel', 'touchstart', 'keydown'] as const) addEventListener(ev, () => flight?.kill(), { passive: true });
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) a.addEventListener('click', (e) => { e.preventDefault(); to(STOPS[a.hash.slice(1)]); });
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.bar nav a')];

  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || calm) return; stage.pointer.tx = e.clientX / innerWidth * 2 - 1; stage.pointer.ty = e.clientY / innerHeight * 2 - 1; });
  $<HTMLButtonElement>('.sound').addEventListener('click', async (e) => { await sound.toggle(); const b = e.currentTarget as HTMLButtonElement ?? $('.sound'); b.setAttribute('aria-pressed', String(sound.on)); b.textContent = sound.on ? 'Sound on' : 'Sound off'; });
  setupReserve(base, (o) => { open = o; root.style.overflow = o ? 'hidden' : ''; });

  let rz = 0, wasTall = tall();
  addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(() => {
    stage.resize(); read();
    tl.invalidate(); if (tall() !== wasTall) { wasTall = tall(); }
    const at = tl.time(); tl.revert(); tl = story(wasTall); tl.time(0); tl.time(at);
  }, 80); });

  // The bar follows the part of the day.
  const where = (p: number) => (p < 1.6 ? '' : p < 4.6 ? 'rooms' : p < 7.5 ? 'passage' : p < 10 ? 'table' : 'night');
  let here = '-', last = performance.now(), prevP = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    stage.p += (target - stage.p) * (1 - Math.exp(-dt * (calm ? 30 : 5.2)));
    if (Math.abs(target - stage.p) < 0.0004) stage.p = target;
    const p = stage.p;
    tl.time(p);
    dial(playing && p < 0.05 ? intro.min : hourAt(p));
    const h = where(p);
    if (h !== here) { here = h; root.classList.toggle('past', p > 0.9); for (const a of links) a.classList.toggle('here', a.hash.slice(1) === h); }
    root.classList.toggle('past', p > 0.9);
    const b = (a: number, c: number) => Math.min(1, Math.max(0, (p - a) / (c - a)));
    sound.mix(1 - b(4.8, 5.8) * 0.75 + b(7.2, 8) * 0.45 - b(9.5, 11) * 0.3, b(4.8, 5.8) * (1 - b(7, 7.8)), b(7.6, 8.6) * (0.5 + 0.5 * b(9.4, 11)), b(9.8, 11.4), Math.abs(p - prevP) / Math.max(dt, 0.001));
    prevP = p;
    if (!open || dt > 0) stage.frame(dt);
    requestAnimationFrame(tick);
  };
  read(); tl.time(0);
  requestAnimationFrame(tick);
  if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { stage, tl: () => tl, go: (p: number) => { scrollTo(0, (p / DAY.end) * (root.scrollHeight - innerHeight)); } });
}
run().catch((e) => { console.error(e); root.classList.add('plain'); });
