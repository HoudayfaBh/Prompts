import '@fontsource-variable/mona-sans/wdth.css';
import '@fontsource/geist-mono/400.css';
import '@fontsource/geist-mono/500.css';
import './style.css';
import gsap from 'gsap';
import { LENSES, PARTS } from './data';
import { Stage } from './stage';

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];
const root = document.documentElement, base = `${import.meta.env.BASE_URL}vista/`.replace(/^\.\//, '../');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, query = new URLSearchParams(location.search);
history.scrollRestoration = 'manual';

// everything that comes from data
$('.calls').innerHTML = PARTS.map((p, i) => `<li class="${p.side}" style="--i:${i}"><h3><b>0${i + 1}</b>${p.title}</h3><p>${p.text}</p></li>`).join('');
$('.wires').innerHTML = PARTS.map(() => '<path/><circle r="4"/>').join('');
$('.trio').innerHTML = LENSES.map((l, i) => `<button type="button" role="radio" aria-checked="${!i}" data-lens="${i}" style="--c:${l.ui}"><b>${l.name}</b><em>${l.light}</em></button>`).join('');
$('.rack').innerHTML = LENSES.map((l, i) => `<button type="button" role="radio" aria-checked="${!i}" data-lens="${i}" style="--a:${l.coat[0]};--b:${l.coat[1]};--c:${l.coat[2]}"><i></i><div><b>${l.name}</b><span>${l.light}</span></div><em>VLT ${l.vlt}%</em></button>`).join('');
for (const h of $$('[data-lines]')) h.innerHTML = h.innerHTML.split(/<br\s*\/?>/).map((l, i) => `<span class="line" style="--i:${i}"><span>${l}</span></span>`).join('');
for (const s of $$('main section')) s.querySelectorAll<HTMLElement>('[data-in]').forEach((e, i) => e.style.setProperty('--i', String(i + 1)));

async function run() {
  await Promise.all([document.fonts.load('420 40px "Mona Sans Variable"'), document.fonts.load('600 20px "Mona Sans Variable"'), document.fonts.load('400 12px "Geist Mono"')]);
  const stage = new Stage($<HTMLCanvasElement>('#stage')); stage.calm = calm; stage.touch = matchMedia('(hover: none)').matches;
  $('#veil').style.setProperty('--k', '0.4');
  await stage.load(base);
  $('#veil').style.setProperty('--k', '1');

  // the storm thins and the goggle is there
  const it = gsap.timeline();
  it.to('#veil', { opacity: 0, duration: 0.9, ease: 'power2.inOut', onComplete: () => $('#veil').remove() }, 0.25).to(stage, { intro: 1, duration: 3.2, ease: 'power2.out' }, 0.3).call(() => { root.classList.add('ready'); $('.hero').classList.add('live'); }, [], 1.1);
  if (calm) it.progress(1);

  // scroll
  let target = scrollY, flight: gsap.core.Tween | null = null; stage.scroll = target;
  addEventListener('scroll', () => { target = scrollY; }, { passive: true });
  const stops: Record<string, () => number> = { '#top': () => 0, '#one': () => stage.box.one.top + innerHeight * 0.3, '#parts': () => stage.box.parts.top + innerHeight * 0.5, '#lenses': () => stage.box.lenses.top + innerHeight * 0.3, '#out': () => root.scrollHeight - innerHeight };
  const to = (hash: string, seconds = 0) => { const y = stops[hash]?.(); if (y === undefined) return; const o = { y: scrollY }; flight?.kill(); if (calm) { scrollTo(0, y); return; } flight = gsap.to(o, { y, duration: seconds || Math.min(3.2, 1 + Math.abs(y - o.y) / innerHeight * 0.34), ease: 'power2.inOut', onUpdate: () => scrollTo(0, o.y) }); };
  // putting the goggle on: a click on the lens flies the whole way in by itself
  const wear = () => { if (stage.fly < 0.3) to('#one', 3.8); };
  $('.hint').addEventListener('click', wear);
  addEventListener('click', (e) => { if ((e.target as Element).closest('a,button,input,form,label')) return; if (stage.onLens) wear(); else if (stage.hot >= 0 && stage.hot !== stage.lens) pick(stage.hot); });
  for (const ev of ['wheel', 'touchstart', 'keydown'] as const) addEventListener(ev, () => flight?.kill(), { passive: true });
  for (const a of $$<HTMLAnchorElement>('a[href^="#"]')) a.addEventListener('click', (e) => { e.preventDefault(); to(a.hash); history.replaceState(null, '', a.hash === '#top' ? location.pathname + location.search : a.hash); });
  if (location.hash in stops && location.hash !== '#top') { const y = stops[location.hash](); scrollTo(0, y); target = stage.scroll = y; }

  // hand
  const P = stage.pointer, set = (e: PointerEvent) => { P.x = e.clientX; P.y = e.clientY; P.in = 1; P.moved = true; P.n++; };
  addEventListener('pointermove', set, { passive: true }); addEventListener('pointerdown', (e) => { set(e); stage.held = true; }, { passive: true });
  const up = () => { stage.held = false; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  document.addEventListener('pointerleave', () => { P.in = 0; });

  // lenses
  const racks = [$$<HTMLButtonElement>('.rack button'), $$<HTMLButtonElement>('.trio button')], names = racks[1], note = $('.note'), which = $('.which');
  function pick(i: number) { for (const r of racks) r.forEach((b, k) => b.setAttribute('aria-checked', String(k === i))); note.textContent = LENSES[i].note; which.textContent = LENSES[i].name; root.style.setProperty('--ui', LENSES[i].ui); stage.setLens(i); }
  for (const r of racks) r.forEach((b, i) => { b.addEventListener('click', () => pick(i)); b.addEventListener('keydown', (e) => { const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const n = (i + d + r.length) % r.length; pick(n); r[n].focus(); }); });
  note.textContent = LENSES[0].note;

  const form = $<HTMLFormElement>('.mail'); form.addEventListener('submit', (e) => { e.preventDefault(); const ok = form.querySelector('input')!.checkValidity(); form.querySelector('p')!.textContent = ok ? 'You are on the list. Nothing was sent: this is a concept.' : 'That address does not look right.'; });

  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(() => stage.resize(), 60); }); new ResizeObserver(() => stage.resize()).observe($('main'));

  const sec = { one: $('.one'), parts: $('.parts'), lenses: $('.lenses'), out: $('.out') }, hero = $('.hero'), say = $('.fly'), links = $$<HTMLAnchorElement>('.bar nav a'), calls = $$('.calls li'), wires = $$<SVGPathElement>('.wires path'), dots = $$<SVGCircleElement>('.wires circle'), pinP = $('.parts .pin'), pinO = $('.out .pin');
  let last = performance.now(), slow = 0, frames = 0, here = '';
  const flag = (el: Element, name: string, on: boolean) => { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); };
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    stage.scroll += (target - stage.scroll) * (calm ? 1 : 1 - Math.exp(-dt * 9)); if (Math.abs(target - stage.scroll) < 0.3) stage.scroll = target;
    if (!document.hidden) stage.frame(dt);
    const s = stage.scroll, h = innerHeight, b = stage.box, f = stage.fly;
    hero.style.setProperty('--f', f.toFixed(4)); say.style.setProperty('--say', (Math.min(1, Math.max(0, (f - 0.2) / 0.12)) * Math.min(1, Math.max(0, (0.56 - f) / 0.1))).toFixed(3));
    flag(root, 'dark', stage.dark); flag(root, 'seeing', stage.seeing > 0.5); flag(root, 'can-go', stage.onLens); flag(root, 'can-pick', stage.hot >= 0 && stage.hot !== stage.lens);
    const within = (x: { top: number; h: number }, a: number, z = 0.14) => s > x.top - h * a && s < x.top + x.h - h * (1 + z);
    flag(sec.one, 'live', within(b.one, 0.1)); flag(sec.parts, 'live', within(b.parts, 0.3)); flag(sec.parts, 'apart', stage.lift > 0.6); flag(sec.lenses, 'live', within(b.lenses, 0.3)); flag(sec.out, 'live', stage.finale > 0.7);
    if (stage.finale > 0.01) { const pr = pinO.getBoundingClientRect(); names.forEach((n, i) => { const at = stage.under(i); n.style.transform = `translate(${(at.x - pr.left).toFixed(1)}px, ${(at.y - pr.top).toFixed(1)}px) translateX(-50%)`; }); }
    if (stage.lift > 0.02 && innerWidth > 900) {
      const pr = pinP.getBoundingClientRect();
      PARTS.forEach((p, i) => { const at = stage.project(i), r = calls[i].getBoundingClientRect(), x0 = (p.side === 'l' ? r.right + 14 : r.left - 14) - pr.left, y0 = r.top + 9 - pr.top, x1 = at.x - pr.left, y1 = at.y - pr.top, ex = p.side === 'l' ? Math.min(x0 + 60, x1 - 20) : Math.max(x0 - 60, x1 + 20);
        wires[i].setAttribute('d', `M${x0.toFixed(1)} ${y0.toFixed(1)}H${ex.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`); dots[i].setAttribute('cx', x1.toFixed(1)); dots[i].setAttribute('cy', y1.toFixed(1)); });
    }
    const y = s + h * 0.5, at = y > b.out.top - h * 0.1 ? '#out' : y > b.lenses.top ? '#lenses' : y > b.parts.top ? '#parts' : y > b.one.top ? '#one' : ''; if (at !== here) { here = at; links.forEach((a) => a.classList.toggle('here', a.hash === at)); }
    if (dt > 0.03 && !document.hidden && stage.intro >= 1) slow++; if (++frames > 90) { if (slow > 45 && !query.has('debug')) stage.relax(); slow = frames = 0; }
    requestAnimationFrame(tick);
  };
  if (query.has('debug')) Object.assign(window, { stage, go: (screens: number) => { const y = screens * innerHeight; scrollTo(0, y); target = y; stage.scroll = y; }, hand: (x: number, y: number) => { P.x = x; P.y = y; P.in = 1; P.moved = true; P.n++; }, pick });
  document.body.dataset.ready = ''; requestAnimationFrame(tick);
}
run().catch((e) => { console.error(e); root.classList.add('plain', 'ready'); $$('main section').forEach((s) => s.classList.add('live')); document.querySelector('#veil')?.remove(); });
