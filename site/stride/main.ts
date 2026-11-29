import '@fontsource-variable/anybody/wdth.css';
import '@fontsource-variable/anybody/wdth-italic.css';
import '@fontsource-variable/instrument-sans/wght.css';
import './style.css';
import gsap from 'gsap';
import { LAYERS } from './data';
import { Sound } from './sound';
import { Stage } from './stage';
import { Bag, build, gait, rise, split, wireUp } from './ui';

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];
const root = document.documentElement, base = `${import.meta.env.BASE_URL}stride/`.replace(/^\.\//, '../');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, query = new URLSearchParams(location.search);
const LOW = 412, HIGH = 2482;
history.scrollRestoration = 'manual';

const wins = build();
async function run() {
  await Promise.all([document.fonts.load('800 40px "Anybody Variable"'), document.fonts.load('italic 800 40px "Anybody Variable"'), document.fonts.load('400 16px "Instrument Sans Variable"')]);
  gait(); rise();
  const stage = new Stage($<HTMLCanvasElement>('#stage')), sound = new Sound(); stage.calm = calm;
  const trace = $<SVGPathElement>('#veil path'); trace.style.strokeDashoffset = '1';
  await stage.load_(base, wins, (n) => { trace.style.strokeDashoffset = String(1 - n); });
  let open = false; const bag = new Bag((o) => { open = o; root.style.overflow = o ? 'hidden' : ''; }); wireUp(stage, bag, sound);

  // intro
  gsap.set('.hero [data-in], .bar > *, .climb', { opacity: 0, y: 14 });
  const it = gsap.timeline(); it.to('#veil', { opacity: 0, duration: 0.5, ease: 'power2.out', onComplete: () => $('#veil').remove() }).to(stage, { intro: 1, duration: 2.6, ease: 'power2.out' }, 0.1).to('.bar > *, .climb', { opacity: 1, y: 0, duration: 0.9, stagger: 0.06, ease: 'power3.out' }, 0.7).to('.hero [data-in]', { opacity: 1, y: 0, duration: 1, stagger: 0.1, ease: 'power3.out' }, 1.0).call(() => { if (!calm && stage.scroll < 40) stage.strikeAt(0.8); }, [], 1.75);
  if (calm) it.progress(1);

  // scroll
  let target = scrollY, flight: gsap.core.Tween | null = null; stage.scroll = target;
  addEventListener('scroll', () => { target = scrollY; }, { passive: true });
  const to = (sel: string) => { const el = $(sel); let y = el.getBoundingClientRect().top + scrollY; if (sel === '#layers') y += innerHeight * 0.62; const o = { y: scrollY }; flight?.kill(); if (calm) { scrollTo(0, y); return; } flight = gsap.to(o, { y, duration: Math.min(2.6, 0.8 + Math.abs(y - o.y) / innerHeight * 0.28), ease: 'power3.inOut', onUpdate: () => scrollTo(0, o.y) }); };
  for (const ev of ['wheel', 'touchstart', 'keydown'] as const) addEventListener(ev, () => flight?.kill(), { passive: true });
  for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) a.addEventListener('click', (e) => { e.preventDefault(); to(a.hash); history.replaceState(null, '', a.hash === '#top' ? location.pathname + location.search : a.hash); });
  for (const b of $$('[data-to]')) b.addEventListener('click', () => to(b.dataset.to!));

  if (['#build', '#shoes', '#layers', '#ask'].includes(location.hash)) to(location.hash);

  // lamp, hold, turn
  let dragX = 0, down = false; const P = stage.pointer;
  const set = (e: PointerEvent) => { P.x = e.clientX; P.y = e.clientY; P.in = 1; P.moved = true; };
  addEventListener('pointermove', (e) => { set(e); if (down) { const d = (e.clientX - dragX) / innerWidth; dragX = e.clientX; stage.spin += d * 4.2; stage.spinV = stage.spinV * 0.6 + d * 4.2 * 24; } }, { passive: true });
  document.addEventListener('pointerleave', () => { P.in = 0; });
  const busy = (e: Event) => !!(e.target as Element).closest('a,button,input,select,details,dialog,.card,summary');
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; set(e); if (busy(e) || open) return; if (e.pointerType !== 'mouse') stage.frame(0); if (stage.onShoe) { down = stage.hold = true; dragX = e.clientX; root.classList.add('holding'); if (e.pointerType === 'mouse') e.preventDefault(); } });
  const up = () => { down = stage.hold = false; root.classList.remove('holding'); }; addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up);
  const say = $('.hold span'), rest = say.innerHTML; let sayT = 0;
  stage.onStrike = (f) => { sound.strike(f); if (stage.energy > 0.1) { say.innerHTML = `${Math.round(71 + 16 * stage.energy)}% of it<br>came back`; clearTimeout(sayT); sayT = window.setTimeout(() => { say.innerHTML = rest; }, 2200); } };
  addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body && stage.scroll < innerHeight * 0.4 && !open) { e.preventDefault(); stage.hold = true; } }); addEventListener('keyup', (e) => { if (e.code === 'Space') up(); });

  $('.sound').addEventListener('click', async () => { await sound.toggle(); const b = $('.sound'); b.setAttribute('aria-pressed', String(sound.on)); b.textContent = sound.on ? 'Sound on' : 'Sound off'; split(b); });
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(() => stage.resize(), 60); }); new ResizeObserver(() => stage.resize()).observe($('main'));

  const alt = $('.climb b'), bar = $('.climb i'), notes = $$('.notes li'), cells = $$('.scale i'), num = $('.sum b'), ring = $<SVGCircleElement>('.hold .p'), wire = $<SVGSVGElement>('#wire'), path = $<SVGPathElement>('#wire path'), dot = $<SVGCircleElement>('#wire circle'), links = $$<HTMLAnchorElement>('.bar nav a');
  let step = -2, wk = 0, shownAlt = '', grams = 218, here = '', last = performance.now(), slow = 0, frames = 0; const at = { x: 0, y: 0 };
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; const before = stage.scroll;
    stage.scroll += (target - stage.scroll) * (calm ? 1 : 1 - Math.exp(-dt * 11)); if (Math.abs(target - stage.scroll) < 0.3) stage.scroll = target;
    if (!document.hidden) stage.frame(dt);
    const k = Math.min(1, stage.scroll / Math.max(1, root.scrollHeight - innerHeight)), m = Math.round(LOW + (HIGH - LOW) * (1 - Math.pow(1 - k, 1.25))).toLocaleString('en').replace(',', ' '); if (m !== shownAlt) alt.textContent = shownAlt = m; bar.style.setProperty('--k', String(k)); ($('.climb')).style.setProperty('--k', String(k));
    ring.style.strokeDashoffset = String(1 - stage.load); root.classList.toggle('on-shoe', stage.onShoe && !open); root.classList.toggle('dawn', stage.dawn > 0.5); sound.climb(k, Math.abs(stage.scroll - before) / Math.max(dt, 0.004) / innerHeight);
    if (stage.step !== step) { if (stage.step >= 0 && step >= 0) sound.tap(); step = stage.step; notes.forEach((n, i) => n.classList.toggle('on', i === step)); cells.forEach((c, i) => c.classList.toggle('on', i === step)); }
    const want = step >= 0 ? LAYERS.slice(0, step + 1).reduce((a, l) => a + l.grams, 0) : 218; grams += (want - grams) * (1 - Math.exp(-dt * 7)); const gs = String(Math.round(grams)); if (num.textContent !== gs) num.textContent = gs;
    // the wire from words to the thing they name
    const src = stage.wire && (step >= 0 ? notes[step] : $('.details [aria-pressed="true"]')), narrow = innerWidth < 900; wk += ((src && !narrow ? 1 : 0) - wk) * (1 - Math.exp(-dt * 9));
    if (src && stage.wire) { if (step >= 0 && !narrow) { const pin = $('.layers .pin').getBoundingClientRect(), y = Math.max(90, Math.min(pin.height - 150, stage.wire.y - pin.top - 34)); for (const n of notes) n.style.setProperty('--y', `${y.toFixed(1)}px`); } const r = src.getBoundingClientRect(), tx = r.left, ty = r.top + (step >= 0 ? 12 : 24); at.x += (stage.wire.x - at.x) * (1 - Math.exp(-dt * 14)); at.y += (stage.wire.y - at.y) * (1 - Math.exp(-dt * 14)); const ex = Math.max(at.x + 24, tx - 52); path.setAttribute('d', `M${at.x} ${at.y}L${ex} ${ty}H${tx - 10}`); dot.setAttribute('cx', String(at.x)); dot.setAttribute('cy', String(at.y)); }
    wire.style.opacity = wk.toFixed(3);
    const y = stage.scroll + innerHeight * 0.4, b = stage.box, h = y > b.ask.top ? '#ask' : y > b.layers.top ? '#layers' : y > b.shoes.top ? '#shoes' : y > b.build.top ? '#build' : ''; if (h !== here) { here = h; links.forEach((a) => a.classList.toggle('here', a.hash === h)); }
    if (dt > 0.03 && !document.hidden && stage.intro >= 1) slow++; if (++frames > 90) { if (slow > 45 && !query.has('debug')) stage.relax(); slow = frames = 0; }
    requestAnimationFrame(tick);
  };
  if (query.has('debug')) Object.assign(window, { stage, jump: (y: number) => { scrollTo(0, y); target = y; stage.scroll = y; }, lamp: (x: number, y: number) => { P.x = x; P.y = y; P.in = 1; P.moved = true; } });
  document.body.dataset.ready = ''; requestAnimationFrame(tick);
}
run().catch((e) => { console.error(e); root.classList.add('plain'); document.querySelector('#veil')?.remove(); });
