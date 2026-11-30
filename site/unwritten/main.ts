import '@fontsource-variable/bodoni-moda';
import '@fontsource-variable/bodoni-moda/wght-italic.css';
import '@fontsource-variable/anybody/standard.css';
import '@fontsource/unifrakturmaguntia';
import '@fontsource/monsieur-la-doulaise';
import '@fontsource/six-caps';
import '@fontsource/league-gothic';
import '@fontsource/jacques-francois-shadow';
import '@fontsource/gfs-didot/400.css';
import '@fontsource/old-standard-tt/400.css';
import '@fontsource/old-standard-tt/400-italic.css';
import './style.css';
import { HANDS, SPREADS, THOUGHTS, type Name } from './cast';
import { Sound } from './sound';
import { Stage } from './stage';

const $ = <E extends Element = HTMLElement>(s: string) => document.querySelector<E & HTMLElement>(s)!;
const body = document.body, params = new URLSearchParams(location.search), sound = new Sound(), KEEP = 'unwritten:hand';
const stage = new Stage($<HTMLCanvasElement>('#stage') as unknown as HTMLCanvasElement); if (params.has('debug')) (window as any).stage = stage;
let kept = ''; try { kept = localStorage.getItem(KEEP) ?? ''; } catch { /* private window */ }

function boot() {
  const { hero, theatre } = stage, arc = $('.hold .arc'), thought = $('.thought'), said = $('.thought span'), room = $('.room'), input = $<HTMLInputElement>('#own'), canvas = stage.canvas;
  // ---- the five hands
  const list = $('.hands'); let pinned: number | null = null; HANDS.forEach((h, i) => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.innerHTML = `<b>${h.siglum}</b><span>${h.name}<i> ${h.says}</i></span>`; li.append(b); list.append(li); b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') stage.hand(i); }); b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') stage.hand(pinned); }); b.addEventListener('click', () => { pinned = pinned === i ? null : i; stage.hand(pinned ?? (b.matches(':hover') ? i : null)); list.querySelectorAll('button').forEach((x, k) => x.setAttribute('aria-pressed', String(pinned === k))); }); });
  const yours = () => { $('.hands li:last-child i').textContent = kept ? ` wrote “${kept}”` : ` ${HANDS[4].says}`; if (kept) $('.q.r p').textContent = 'This is the book he never wrote. Part of it is in your hand.'; };
  const adopt = () => { if (!kept) return; theatre.portrait(stage.you, kept); hero.redraw(); yours(); }; if (kept) adopt();

  // ---- the notes in the margin: a box round one scrap of each hand, and whose it is
  const svg = $('.notes'), NS = 'http://www.w3.org/2000/svg', el = (n: string, p: Element, c = '') => { const e = document.createElementNS(NS, n); if (c) e.setAttribute('class', c); p.append(e); return e; };
  const label = ['Plato, in oil', 'Xenophon, line for line', 'Aristophanes, for laughs', 'Aristotle, by measurement', 'lacuna'], notes = [0, 1, 2, 3, 4].map((m) => { const g = el('g', svg) as SVGGElement; return { m, g, box: el('rect', g), path: el('path', g), dot: el('circle', g), slip: el('rect', g, 'bg'), text: el('text', g), p: hero.witness(m) }; }); notes.forEach((n) => { n.text.textContent = label[n.m]; n.dot.setAttribute('r', '2.6'); });
  const annotate = () => { if (body.dataset.mode !== 'loose' || stage.aspect < 0.95) return; const f = hero.solo === null ? Math.max(0, 1 - stage.p * 9) : 0; svg.style.opacity = f < 1 ? String(f) : ''; if (f <= 0) { svg.style.opacity = '0'; return; } for (const n of notes) { if (!n.p) continue; const g = n.p.mesh.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox!, o = n.p.g.position, s = n.p.g.scale.x, [x0, y0] = stage.project(o.clone().add(b.min.clone().multiplyScalar(s))), [x1, y1] = stage.project(o.clone().add(b.max.clone().multiplyScalar(s))), x = Math.min(x0, x1) - 3, y = Math.min(y0, y1) - 3, w = Math.abs(x1 - x0) + 6, h = Math.abs(y1 - y0) + 6; n.box.setAttribute('x', x.toFixed(1)); n.box.setAttribute('y', y.toFixed(1)); n.box.setAttribute('width', w.toFixed(1)); n.box.setAttribute('height', h.toFixed(1)); const len = (n.text as SVGTextElement).getComputedTextLength(), u = innerHeight / 1000, hd = hero.head, spot = [[2.62, 3.23], [-4.48, 2.95], [2.38, 0.40], [-4.48, 4.6], [2.64, 1.80]][n.m], [sx, sy] = stage.project(o.clone().set(hd.x + spot[0] * hero.S, hd.y + spot[1] * hero.S, 0)), tx = Math.max(26, sx), ty = sy, right = tx > x; n.text.setAttribute('x', String(tx)); n.text.setAttribute('y', String(ty)); n.slip.setAttribute('x', String(tx - 9)); n.slip.setAttribute('y', String(ty - 19)); n.slip.setAttribute('width', String(len + 18)); n.slip.setAttribute('height', '28'); const ex = right ? x + w : x, ey = y + h * 0.5, ax = right ? tx - 10 : tx + len + 10, kx = right ? Math.max(ex + 10 * u, ax - 46 * u) : Math.min(ex - 10 * u, ax + 46 * u); n.path.setAttribute('d', `M${ex} ${ey}L${kx} ${ty - 5}L${ax} ${ty - 5}`); n.dot.setAttribute('cx', String(ex)); n.dot.setAttribute('cy', String(ey)); } };

  // ---- the book
  const ol = $('nav ol'); SPREADS.forEach((s) => { const li = document.createElement('li'); li.textContent = s.no; ol.append(li); });
  const tell = () => { const s = stage.spread, t = s === 2 ? (theatre.rivers > 1 ? `You have stepped into ${theatre.rivers - 1} ${theatre.rivers === 2 ? 'river' : 'different rivers'}.`.replace(' 1 ', ' one ') : '') : s === 3 ? (theatre.halves ? `${theatre.left} still to go.`.replace(/^less/, 'Less') : '22 metres to go.') : s === 4 && theatre.done ? 'He said that, then. You are the fifth hand.' : ''; $('.tell').textContent = t; $('.hint').toggleAttribute('hidden', s === 4 && theatre.done); $('.own').toggleAttribute('hidden', s === 4 && theatre.done); room.classList.toggle('turning', stage.mode !== 'open' || stage.busy && stage.mode === 'open'); $('.prev').toggleAttribute('hidden', s <= 1); $('.next').toggleAttribute('hidden', s >= 4); $('.shut').classList.toggle('last', s === 4 && theatre.done); };
  stage.on = {
    mode(m) { body.dataset.mode = m; room.toggleAttribute('inert', m !== 'open'); $('.poster').toggleAttribute('inert', m !== 'loose' && m !== 'whole'); if (m === 'loose') { pinned = null; stage.hand(null); } if (m === 'closing' && theatre.own.trim().length > 1) { kept = theatre.own.trim(); try { localStorage.setItem(KEEP, kept); } catch { /* private window */ } setTimeout(adopt, 1200); } tell(); },
    spread(s) { body.dataset.spread = String(s); document.documentElement.style.setProperty('--bg', s ? SPREADS[s - 1].flood : '#efa094'); tell(); setTimeout(() => { if (!s) return; const d = SPREADS[s - 1]; $('.no').textContent = d.no; $('.say').textContent = d.text; $('.src').textContent = d.source; $('.hint').textContent = d.hint; ol.querySelectorAll('li').forEach((li, i) => i === s - 1 ? li.setAttribute('aria-current', 'page') : li.removeAttribute('aria-current')); if (s === 4) input.value = ''; tell(); }, 520); },
    thought(n, x, y) { thought.classList.toggle('on', !!n); if (!n) return; const t = THOUGHTS[n as Name] ?? ''; if (said.textContent !== t) said.textContent = t; thought.style.transform = `translate(${Math.min(innerWidth - 170, Math.max(170, x))}px, ${Math.max(86, y)}px)`; },
    seat(k, v, x) { sound.seat(k === 'leaf' ? 10 : k === 'letter' ? 8 : 1, x, v); }, whole() { sound.whole(); }, flip(x) { sound.letter(x); },
    sound(k, v) { if (k === 'open') sound.open(); if (k === 'turn') sound.turn(); if (k === 'pen') sound.letter(0); if (k === 'step') sound.step(theatre.rivers); if (k === 'half') sound.half(v ?? 0); if (k === 'whole') sound.whole(); },
    state: tell, flood() {},
  };
  // ---- pressing and holding, anywhere
  canvas.addEventListener('pointerdown', (e) => { if (e.button) return; stage.point(e.clientX, e.clientY); canvas.setPointerCapture(e.pointerId); if (stage.mode === 'open') { stage.press(); input.blur(); } else stage.holding = stage.mode === 'loose'; });
  canvas.addEventListener('pointermove', (e) => stage.point(e.clientX, e.clientY)); const up = (e: PointerEvent) => { stage.holding = false; if (e.pointerType === 'touch') stage.out(); }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); document.addEventListener('pointerleave', () => stage.out()); addEventListener('blur', () => { stage.holding = false; }); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  const hold = $('.hold'); hold.addEventListener('pointerdown', (e) => { e.preventDefault(); hold.setPointerCapture(e.pointerId); stage.holding = true; }); for (const ev of ['pointerup', 'pointercancel']) hold.addEventListener(ev, () => { stage.holding = false; });
  let pull = 0, rest = 0; addEventListener('wheel', (e) => { e.preventDefault(); const now = performance.now(); if (now - rest < 900) return; if (stage.mode === 'loose') { stage.lastInput = stage.time; stage.nudge(e.deltaY); return; } pull = Math.sign(e.deltaY) === Math.sign(pull) ? pull + e.deltaY : e.deltaY; if (Math.abs(pull) < 320) return; const d = Math.sign(pull); pull = 0; rest = now; if (stage.mode === 'whole') d > 0 ? stage.open() : stage.scatter(); else if (stage.mode === 'open' && !stage.busy) d > 0 ? stage.next() : stage.spread > 1 ? stage.prev() : stage.close(); }, { passive: false });
  addEventListener('keydown', (e) => { if (e.target === input) { if (e.key === 'Escape') input.blur(); return; } const bare = e.target === body || e.target === hold; if ((e.key === ' ' || e.key === 'Enter') && stage.mode === 'loose' && bare) { e.preventDefault(); stage.holding = true; } if (e.key === 'ArrowDown' && stage.mode === 'loose') stage.nudge(140); if (e.key === 'ArrowRight' && stage.mode === 'open') stage.next(); if (e.key === 'ArrowLeft' && stage.mode === 'open') stage.prev(); if (e.key === 'Escape') stage.mode === 'open' ? stage.close() : stage.scatter(); if (stage.spread === 4 && stage.mode === 'open' && !theatre.done && e.key.length === 1 && !e.metaKey && !e.ctrlKey) input.focus(); else if (e.key === ' ' && stage.mode === 'open' && bare) stage.press(); });
  addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stage.holding = false; });
  $('.open').addEventListener('click', () => stage.open()); $('.loose').addEventListener('click', () => stage.scatter()); $('.next').addEventListener('click', () => stage.next()); $('.prev').addEventListener('click', () => stage.prev()); $('.shut').addEventListener('click', () => stage.close()); $('.mark').addEventListener('click', () => stage.close());
  input.addEventListener('input', () => theatre.say(input.value.replace(/'/g, '’'))); $('.own').addEventListener('submit', (e) => { e.preventDefault(); theatre.finish(); input.blur(); });
  const snd = $('.sound'); snd.addEventListener('click', async () => { await sound.toggle(); snd.textContent = sound.on ? 'Sound on' : 'Sound off'; snd.setAttribute('aria-pressed', String(sound.on)); });
  addEventListener('resize', () => stage.resize());

  const step = (dt: number) => { stage.frame(dt); arc.style.strokeDasharray = `${(stage.p * 100).toFixed(1)} 100`; body.classList.toggle('gathering', stage.p > 0.03 && stage.mode === 'loose'); annotate(); };
  if (params.has('manual')) { (window as any).step = step; (window as any).begin = () => { stage.started = true; body.classList.remove('is-loading'); body.classList.add('ready'); }; return; }
  let last = performance.now(); const tick = (n: number) => { const dt = Math.min(0.05, (n - last) / 1000); last = n; step(dt); requestAnimationFrame(tick); }; requestAnimationFrame((n) => { last = n; tick(n); }); body.classList.remove('is-loading'); setTimeout(() => { stage.started = true; }, 250); setTimeout(() => body.classList.add('ready'), stage.reduced ? 700 : 3300);
}
stage.load((k) => document.documentElement.style.setProperty('--k', String(Math.round(k * 100)))).then(boot, (err) => { console.error(err); body.classList.remove('is-loading'); const p = document.createElement('p'); p.className = 'plain'; p.textContent = 'The book could not be opened here. It needs WebGL 2 and all of its pictures; try reloading.'; body.append(p); });
