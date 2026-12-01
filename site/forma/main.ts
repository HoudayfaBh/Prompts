import './style.css';
import Lenis from 'lenis';
import { collections, dishes, euro, line, pieces, sizes, type Line } from './content';
import { Plate, type Pose } from './plate';
import { add, rowOf, shop } from './shop';
import { $, $$, asset, clamp, damp, lerp, load, ramp, still, touch } from './util';
import { Garden } from './garden';
import { Mural } from './mural';
import { Run } from './run';
import { Wall } from './wall';
import { Wheel, pigments } from './wheel';

const root = document.documentElement;
history.scrollRestoration = 'manual';
const stage = $('.stage'), pin = $('.pin'), end = $('.end'), bar = $('.bar');
$$<HTMLImageElement>('img[data-src]').forEach((i) => { i.src = asset((touch && innerWidth < 900 && i.dataset.src === 'table.webp') ? 'table-s.webp' : i.dataset.src!); });

const wheel = new Wheel();
const plate = new Plate($<HTMLCanvasElement>('#plate'), wheel.canvas);
const heroWall = new Wall($<HTMLCanvasElement>('.hero .wall'), { cell: innerWidth < 700 ? 56 : 92 });
const endWall = new Wall($<HTMLCanvasElement>('.end .wall'), { cell: innerWidth < 700 ? 62 : 112, dark: true });

/* ---------- The score. Every number is in screens scrolled since the stage was pinned. ---------- */
const S = { run: 0, runEnd: 2.15, caught: 2.75, out: 7.5, centre: 8.15, index: 8.1, indexEnd: 9.6, flip: 9.65, flipped: 10.4, underEnd: 11.4, back: 11.5, blank: 12.3, end: 13.6 };
/** When the mural turns: into the first world, then from each to the next, then out. */
const turns: [number, number][] = [[2.02, 2.72], [3.3, 3.9], [4.35, 4.95], [5.4, 6.0], [6.45, 7.05], [7.5, 8.12]];
stage.style.height = `${(S.end + 1) * 100}svh`;

let W = 1, H = 1, stageTop = 0, tall = false, sc = 0, T = -1;
let chosen: Line = 'falena', size = sizes[1];

/* ---------- The first three acts ---------- */
const run = new Run($('.words')), mural = new Mural($<HTMLCanvasElement>('.mural'), collections.map((c) => c.color));
const garden = new Garden($<HTMLCanvasElement>('.hero .stems'), plate, $('.buds'), (l) => `<b>${line(l).name}</b> ${line(l).pigment}, from ${euro(48)}`, (l, i) => travel('#choose', { line: l, bud: i }));
const worldsEl = $('.worlds');
const worlds = collections.map((c, n) => {
  const a = document.createElement('article'); a.className = 'world'; a.style.setProperty('--wc', ['#14205e', '#1a2466', '#fff', '#fff', '#f1e4f7'][n]); a.style.setProperty('--wb', ['#14205e', '#1a2466', '#fff', '#fff', '#f1e4f7'][n]); a.style.setProperty('--wt', ['#fff', '#fff', '#7a1006', '#0f3a1f', '#34122f'][n]);
  a.innerHTML = `<p class="aside">${c.creature}</p><h2 class="display" aria-label="${c.name}">${[...c.name].map((ch, i) => `<b aria-hidden="true" style="transition-delay:${i * 28}ms">${ch}</b>`).join('')}</h2><p class="tale">${c.text}</p><p class="from"><span>${c.pigment}</span><span>from ${euro(48)}</span></p><button type="button">Choose this plate</button>`;
  $('button', a).onclick = () => travel('#choose', { line: c.id }); worldsEl.append(a); a.inert = true; return { a, on: false };
});
const stepsEl = document.createElement('p'); stepsEl.className = 'steps'; stepsEl.innerHTML = collections.map((c, i) => `<button type="button" aria-label="${c.name}" style="--c:${c.color}" data-w="${i + 1}"></button>`).join(''); worldsEl.append(stepsEl);
stepsEl.addEventListener('click', (e) => { const n = (e.target as HTMLElement).dataset.w; if (n) go(stageTop + (turns[+n - 1][1] + 0.2) * H); });
/** 0 nothing, 1 to 5 the worlds, 6 the ground that follows. */
const worldAt = (t: number) => turns.reduce((p, [a, b]) => p + clamp((t - a) / (b - a)), 0);

/* ---------- Choosing ---------- */
const ring = $('.ring'); const N = touch ? 60 : dishes.length; const spokes = dishes.slice(0, N).map((d, i) => { const s = document.createElement('span'); s.textContent = d.trim(); ring.append(s); return { s, a: (i / N) * Math.PI * 2 - Math.PI / 2, out: 0, shown: 0 }; });
const indexEl = $('.index'), who = $('.who'), pick = $('.pick'), sizesEl = $('.buy .sizes');
for (const c of collections) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.l = c.id; b.setAttribute('aria-label', `${c.name}, ${c.pigment}`); b.innerHTML = `<span><b>${c.name}</b><small>${c.pigment}</small></span><img src="${asset(`disc-${c.id}.webp`)}" alt="" width="52" height="52">`; b.onclick = () => choose(c.id); pick.append(b); }
for (const s of sizes) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.textContent = s.name; b.onclick = () => { size = s; tell(); }; sizesEl.append(b); }
function tell() {
  const c = line(chosen); root.style.setProperty('--tint', c.ink);
  $('[data-creature]').textContent = c.creature; $('[data-name]').textContent = c.name; $('[data-text]').textContent = c.text;
  $('[data-price]').textContent = euro(size.price); $('[data-cm]').textContent = String(size.cm); for (const b of pick.children) b.setAttribute('aria-checked', String((b as HTMLElement).dataset.l === chosen));
  sizes.forEach((s, i) => sizesEl.children[i].setAttribute('aria-checked', String(s === size)));
}
let swapTimer = 0;
function choose(l: Line, quiet = false) {
  if (l === chosen) return; chosen = l; if (quiet) { tell(); catalogue.refresh(); return; } plate.flick += 3.2; who.classList.add('swap'); clearTimeout(swapTimer);
  swapTimer = window.setTimeout(() => { tell(); who.classList.remove('swap'); }, 260);
  for (const b of pick.children) b.setAttribute('aria-checked', String((b as HTMLElement).dataset.l === l));
  catalogue.refresh();
}
// Arrow keys move through any group of radios.
$$('[role=radiogroup]').forEach((g) => g.addEventListener('keydown', (e) => { const d = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[(e as KeyboardEvent).key]; if (!d) return; e.preventDefault(); const b = [...g.children] as HTMLElement[], i = b.indexOf(document.activeElement as HTMLElement), n = b[(i + d + b.length) % b.length]; n.focus(); n.click(); }));
$('[data-add]').onclick = () => { const p = pieces.find((x) => x.plate && x.line === chosen)!, q = plate.pose; add(rowOf(p, size), new DOMRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 2)); };

/* ---------- Painting ---------- */
const pots = $('.pots'), brushes = $('.brushes'), brush = $('.brush'), order = $<HTMLButtonElement>('[data-order]'); const widths = [0.02, 0.05, 0.11];
pigments.forEach((p, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', p.name); b.style.setProperty('--c', `rgb(${p.color})`); b.innerHTML = `<i></i>${p.name}`; b.onclick = () => { wheel.pigment = i; tool(); }; pots.append(b); });
widths.forEach((w, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', ['Fine brush', 'Middle brush', 'Wide brush'][i]); b.style.setProperty('--w', `${[2, 6, 14][i]}px`); b.innerHTML = '<i></i>'; b.onclick = () => { wheel.width = w; tool(); }; brushes.append(b); });
function tool() { pigments.forEach((_, i) => pots.children[i].setAttribute('aria-checked', String(i === wheel.pigment))); widths.forEach((w, i) => brushes.children[i].setAttribute('aria-checked', String(w === wheel.width))); brush.style.setProperty('--c', `rgb(${pigments[wheel.pigment].color})`); }
const undoB = $<HTMLButtonElement>('[data-undo]'), clearB = $<HTMLButtonElement>('[data-clear]');
function painted() { const on = wheel.strokes > 0; order.disabled = undoB.disabled = clearB.disabled = !on; }
undoB.onclick = () => { wheel.undo(); painted(); }; clearB.onclick = () => { wheel.clear(); painted(); };
order.onclick = () => { const q = plate.pose; add({ key: `own-${Date.now()}`, name: 'A plate by you', note: 'Dinner, 27 cm, copied by hand', price: 96, img: wheel.snapshot() }, new DOMRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 2)); };
const ptr = { x: innerWidth / 2, y: innerHeight * 0.4, sx: 0, sy: 0, down: false, grab: false, lx: 0, ly: 0, over: false, seen: false };
let painting = false, demo = 0, demoDone = false, used = false;
const ui = 'button, a, input, dialog, .buy, .tray';
addEventListener('pointermove', (e) => {
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.seen = true;
  ptr.over = !(e.target as HTMLElement).closest?.(ui);
  if (ptr.grab) { const p = plate.pose, a0 = Math.atan2(-(ptr.ly - p.y), ptr.lx - p.x), a1 = Math.atan2(-(ptr.y - p.y), ptr.x - p.x); let d = a1 - a0; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; plate.spin += d; plate.flick = lerp(plate.flick, clamp(d * 55, -16, 16), 0.4); }
  ptr.lx = ptr.x; ptr.ly = ptr.y;
}, { passive: true });
addEventListener('pointerdown', (e) => {
  ptr.x = ptr.lx = e.clientX; ptr.y = ptr.ly = e.clientY; if (e.button !== 0 || (e.target as HTMLElement).closest(ui)) return;
  const on = plate.hit(e.clientX, e.clientY) < 1; if (!on) return;
  if (painting) { if (!used) { used = true; if (demo > 0 && !demoDone) { wheel.end(); } demoDone = true; } wheel.begin(); ptr.down = true; painted(); e.preventDefault(); }
  else if (e.pointerType === 'mouse' && T < S.underEnd) { ptr.grab = true; e.preventDefault(); }
});
const lift = () => { if (ptr.down) { wheel.end(); ptr.down = false; } ptr.grab = false; };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift); addEventListener('blur', lift);
// On a phone, a finger on the plate paints; a finger anywhere else scrolls.
pin.addEventListener('touchstart', (e) => { const t = e.touches[0]; if (painting && e.touches.length === 1 && !(e.target as HTMLElement).closest(ui) && plate.hit(t.clientX, t.clientY) < 1) e.preventDefault(); }, { passive: false });

/* ---------- Shop ---------- */
const lenis = touch || still ? null : new Lenis({ lerp: 0.09, wheelMultiplier: 0.95, autoRaf: false });
const catalogue = shop({ live: () => chosen, setLive: (l) => choose(l), lock: (on) => { if (lenis) on ? lenis.stop() : lenis.start(); else root.style.overflow = on ? 'hidden' : ''; } });
function go(y: number) { if (lenis) lenis.scrollTo(y, { duration: 2.1, easing: (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2) }); else scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' }); }
const marks: Record<string, () => number> = { '#top': () => 0, '#collections': () => stageTop + 2.95 * H, '#choose': () => stageTop + 8.8 * H, '#underside': () => stageTop + 10.9 * H, '#wheel': () => stageTop + 12.8 * H, '#shop': () => $('#shop').getBoundingClientRect().top + scrollY - 100, '#table': () => $('#table').getBoundingClientRect().top + scrollY };
document.addEventListener('click', (e) => { const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]'); if (!a || a.classList.contains('bud') || a.classList.contains('skip')) return; const m = marks[a.hash]; if (!m) return; e.preventDefault();
  // Next door is a scroll. Anywhere further is a new page.
  if (Math.abs(m() - scrollY) < innerHeight * 1.15) go(m()); else travel(a.hash); });

/* ---------- Going somewhere: the plate carries you there behind a flood of colour ---------- */
type Trip = { t: number; hash: string; line?: Line; bud: number; color: string; dark: boolean; from: Pose | null; y: number; jumped: boolean; flips: number; focus: boolean };
let trip: Trip | null = null; const veil = $('.veil'), LEAVE = 0.78, ARRIVE = 0.95;
const grounds: Record<string, string> = { '#collections': '#e4eaf6', '#underside': '#e9d3c0' };
type Stop = { t?: number; hash?: string; line?: Line };
function travel(hash: string, o: { line?: Line; bud?: number; y?: number; back?: boolean } = {}) {
  if (trip) return; const to = o.y ?? marks[hash]?.() ?? 0, l = o.line, color = hash === '#choose' ? line(l ?? chosen).ground : grounds[hash] ?? '#1b2a86';
  if (!o.back) { history.replaceState({ t: T, hash: location.hash, line: chosen } satisfies Stop, ''); history.pushState({ t: (to - stageTop) / H, hash, line: l ?? chosen } satisfies Stop, '', hash === '#top' ? location.pathname + location.search : hash === '#choose' ? `#${l ?? chosen}` : hash); }
  if (still) { if (l) choose(l); scrollTo(0, to); return; }
  if (l) void plate.load(l); const i = o.bud ?? -1, b = i > 0 ? garden.buds[i].extra : null, p = b ? b.pose : plate.pose, seen = p.x + p.r > 0 && p.x - p.r < W && p.y + p.r > 0 && p.y - p.r < H && (b || plate.visible);
  trip = { t: 0, hash, line: l, bud: i, color, dark: color === '#1b2a86', from: seen ? { ...p, flip: p.flip % 2 } : null, y: to, jumped: false, flips: i >= 0 ? 0 : hash === '#underside' ? 1 : 2, focus: !!document.activeElement?.matches(':focus-visible') };
  if (i >= 0) garden.kick(i, 260); lenis?.stop(); root.classList.add('travelling'); veil.style.background = color;
}
/** Moves the journey on, and says where the plate is. `live` is where it would be without it. */
function fly(live: Pose | null, dt: number): Pose | null {
  const q = trip!, way = P(W / 2, q.hash === '#choose' ? cy : H * 0.53, q.hash === '#choose' ? (R.index * size.cm) / 27 : Math.min(W, H) * 0.24);
  const a = clamp(q.t / LEAVE), k = ramp(0, 1, clamp(a * 1.02)), start = q.from ?? P(way.x, H + way.r * 1.4, way.r), m = mix(start, way, k);
  m.y -= Math.sin(k * Math.PI) * H * 0.05; m.r *= 1 + Math.sin(k * Math.PI) * 0.12; m.tiltY += Math.sin(k * Math.PI) * (start.x < way.x ? 0.55 : -0.55); m.tiltX += Math.sin(k * Math.PI) * 0.25; m.shadow = 0.8;
  m.flip = lerp(start.flip, q.flips, ramp(0, 1, clamp(q.t / (LEAVE + ARRIVE * 0.5))));
  // The colour comes out from under the plate, then opens from the same place.
  const x = m.x, y = clamp(m.y, 0, H), far = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) + 30;
  if (!q.jumped) { const f = clamp((a - 0.1) / 0.86), e = f * f * (3 - 2 * f); veil.style.mask = veil.style.webkitMask = 'none'; veil.style.clipPath = `circle(${(lerp(m.r * 0.9 * ramp(0, 0.12, a), far, e * e * 0.55 + e * 0.45)).toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`; }
  else if (q.hash === '#choose') veil.style.visibility = 'hidden';
  else { const b = clamp((q.t - LEAVE) / (ARRIVE * 0.86)), e = 1 - (1 - b) ** 3, r = (e * far).toFixed(1); veil.style.clipPath = 'none'; veil.style.mask = veil.style.webkitMask = `radial-gradient(circle at ${(W / 2).toFixed(1)}px ${way.y.toFixed(1)}px, transparent ${r}px, #000 calc(${r}px + 1.5px))`; }
  garden.open = q.jumped ? (sc < H ? 1 - (1 - clamp((q.t - LEAVE - 0.12) / 0.7)) ** 3 : 1) : 1 - ramp(0, 0.42, a);
  if (!q.jumped && q.bud > 0) garden.fly = { i: q.bud, pose: m };
  q.t += dt;
  if (!q.jumped && q.t >= LEAVE) { // Nothing but the colour and the plate can be seen now.
    q.jumped = true; if (q.bud > 0) { plate.spin = garden.buds[q.bud].spin; garden.fly = null; Object.assign(plate.pose, m); }
    if (q.line) { choose(q.line, true); if (q.hash === '#choose') plate.wear(q.line); }
    if (lenis) lenis.scrollTo(q.y, { immediate: true, force: true }); else scrollTo(0, q.y);
    return m;
  }
  if (!q.jumped) return q.bud > 0 ? (live && { ...live, r: live.r * garden.open }) : m;
  const b = ramp(0, 1, clamp((q.t - LEAVE) / ARRIVE));
  if (q.t >= LEAVE + ARRIVE) { trip = null; garden.open = 1; garden.fly = null; root.classList.remove('travelling'); veil.style.cssText = ''; lenis?.start(); if (q.focus && q.hash === '#choose') ($('.pick [aria-checked=true]') as HTMLElement | null)?.focus({ preventScroll: true }); return live; }
  if (!live) return { ...m, r: m.r * (1 - b), flip: m.flip };
  const to = live.flip < 0.01 && q.flips === 2 ? { ...live, flip: 2 } : live; return mix(m, to, b);
}
addEventListener('popstate', (e) => { const s = e.state as Stop | null; if (trip) return; if (s?.t === undefined) return travel('#top', { back: true, y: 0 }); const y = stageTop + s.t * H, l = s.line; if (Math.abs(y - scrollY) < 4) return; travel(s.hash && marks[s.hash] ? s.hash : s.t > S.centre && s.t < S.flip ? '#choose' : '#top', { back: true, y, line: l }); });

/* ---------- Ground: colours spread from wherever the plate is ---------- */
const floods = $$('.ground i'); let groundNow = '', gi = 0;
function ground(c: string, x: number, y: number, now = false) {
  if (c === groundNow) return; const first = !groundNow; groundNow = c;
  const g = $('.ground'), el = floods[gi ^= 1], old = floods[gi ^ 1];
  if (first || still || now) { g.style.background = c; floods.forEach((f) => { f.getAnimations().forEach((a) => a.cancel()); f.style.clipPath = 'circle(0 at 50% 50%)'; }); return; }
  const col = old.style.background; if (col && old.style.clipPath !== 'circle(0px at 50% 50%)') g.style.background = col; old.getAnimations().forEach((a) => a.cancel()); old.style.clipPath = 'circle(0 at 50% 50%)';
  el.style.background = c; const r = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)); el.getAnimations().forEach((a) => a.cancel());
  el.style.clipPath = `circle(${r + 4}px at ${x}px ${y}px)`; el.animate([{ clipPath: `circle(${plate.pose.r * 0.6}px at ${x}px ${y}px)` }, { clipPath: `circle(${r + 4}px at ${x}px ${y}px)` }], { duration: 1250, easing: 'cubic-bezier(.3,.05,.1,1)' });
}

/* ---------- Measuring ---------- */
const textW = (el: Element) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width; };
let R = { act: 1, world: 1, index: 1, under: 1, wheel: 1 }, cy = 0, uy = 0, wy = 0, markR = 1;
function measure() {
  const w0 = W; W = innerWidth; H = pin.clientHeight; if (touch && W === w0 && H === 0) return; tall = W < 821 || W / H < 0.8;
  R.act = tall ? Math.min(W * 0.215, H * 0.115) : Math.min(H * 0.175, W * 0.125); R.world = tall ? Math.min(W * 0.21, H * 0.12) : Math.min(H * 0.285, W * 0.165);
  R.index = tall ? Math.min(W * 0.27, H * 0.145) : Math.min(H * 0.235, W * 0.155); R.under = tall ? Math.min(W * 0.31, H * 0.155) : Math.min(H * 0.3, W * 0.17); R.wheel = tall ? Math.min(W * 0.44, H * 0.24) : Math.min(H * 0.38, W * 0.215);
  cy = H * (tall ? 0.49 : 0.53); uy = H * (tall ? 0.33 : 0.53); wy = H * (tall ? 0.515 : 0.53);
  stageTop = stage.offsetTop;
  run.resize(W, H, tall); mural.resize(W, H, tall); garden.resize(W, H, tall); root.style.setProperty('--panel', `${mural.panel.h}px`);
  const pb = pin.getBoundingClientRect();
  root.style.setProperty('--px', `${W / 2}px`); root.style.setProperty('--py', `${uy}px`); root.style.setProperty('--pr', `${R.under}px`);
  const svg = $('.under svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); const pts: [number, number, string][] = [[0.55, -1, '.n1'], [0.82, 1, '.n2'], [0.556, -1, '.n3'], [0.99, 1, '.n4']]; const pad = parseFloat(getComputedStyle($('.n1')).left) || 40;
  $$<SVGPathElement>('.under path').forEach((p, i) => { const left = i < 2, [f, v] = pts[i], a = v * 0.82, x = W / 2 + (left ? -1 : 1) * Math.cos(a) * R.under * f, y = uy + Math.sin(a) * R.under * f, n = $(pts[i][2]).getBoundingClientRect(), ny = v < 0 ? n.top - pb.top + 15 : n.top - pb.top + 15, nx = left ? pad + textW($(`${pts[i][2]} h3`)) + 16 : n.left - 14, bx = left ? Math.max(pad + n.width + 10, nx + 20) : nx - 26; p.setAttribute('d', `M${nx} ${ny} L${bx} ${ny} L${x} ${y}`); p.setAttribute('pathLength', '1'); });
  // The last word: as wide as the page, with the plate for its O.
  const mark = $('.mark'); mark.style.setProperty('--mark', '100px'); const inner = [...mark.children].reduce((s, c) => Math.max(s, (c as HTMLElement).getBoundingClientRect().right), 0) - mark.firstElementChild!.getBoundingClientRect().left; mark.style.setProperty('--mark', `${(100 * (W - 2 * (tall ? 14 : 34))) / inner}px`); markR = $('.mark i').getBoundingClientRect().width / 2;
  const hw = $('.hero .wall').getBoundingClientRect(), hh = $('.head h1').getBoundingClientRect(), hl = $('.head .lede').getBoundingClientRect(), air = tall ? 0 : 6;
  heroWall.quiet = [Math.min(hh.left, hl.left) - hw.left - air, hh.top - hw.top, Math.max(hh.right, hl.right) - hw.left + air, hl.bottom - hw.top + 2]; heroWall.feather = tall ? 26 : Math.min(54, W * 0.036); heroWall.calm = $('.bar').offsetHeight - (tall ? 10 : 24);
  heroWall.resize(); endWall.resize(); plate.resize();
}

/* ---------- Where the plate is ---------- */
const P = (x: number, y: number, r: number, o: Partial<Pose> = {}): Pose => ({ x, y, r, tiltX: 0, tiltY: 0, flip: 0, shadow: 1, ...o });
const mix = (a: Pose, b: Pose, t: number): Pose => { const o = {} as Pose; for (const k of Object.keys(a) as (keyof Pose)[]) o[k] = lerp(a[k], b[k], t); return o; };
const sole = (): Pose => { const s = mural.soles, r = R.act; return P(s.x, s.y - r * 0.985, r, { shadow: 0.5, tiltX: 0.05 }); };
/** Where the plate rests in each world. */
const place = (n: number): Pose => n < 2 ? sole() : tall ? P(W * 0.74, mural.panel.h - H * 0.01, R.world) : P(W / 2, H * [0, 0, 0.6, 0.56, 0.6, 0.57][n], R.world);
const spot = () => $('.cell.live .spot');

function pose(): Pose | null {
  if (T < 0) { if (!garden.growing) return null; const g = garden.at(0), t = ramp(-0.9, 0, T), a = P(g.x, g.y - sc, g.r, { tiltX: g.tx, tiltY: g.ty, shadow: 0.85 * (0.4 + 0.6 * g.o) }), b = P(run.start.x, run.start.y, run.r, { shadow: 0.45 }); const m = mix(a, b, t); m.y = lerp(a.y, b.y, t * t * (2 - t)) - Math.sin(t * Math.PI) * H * 0.10; m.tiltY += Math.sin(t * Math.PI) * -0.5; return m; }
  if (T < S.runEnd) { const q = run.at(T / S.runEnd); return P(q.x, q.y, run.r, { shadow: 0.45 }); }
  // Off the end of the last shelf, over once, and onto the soles of his feet.
  if (T < S.caught) { const t = clamp((T - S.runEnd) / (S.caught - S.runEnd)), f = run.finish, s = sole(), m = mix(P(f.x, f.y, run.r, { shadow: 0.45 }), s, ramp(0, 1, t)); m.x = lerp(f.x, s.x, ramp(0, 0.9, t)); m.y = lerp(f.y, s.y, ramp(0, 0.92, t)) - Math.sin(clamp(t / 0.92) * Math.PI) * H * 0.16; m.flip = ramp(0.04, 0.9, t) * 2; return m; }
  if (T < S.out) {
    for (let n = 1; n < 5; n++) { const [a, b] = turns[n]; if (T < a) return place(n); if (T < b) { const t = clamp((T - a) / (b - a)), e = ramp(0, 1, t), m = mix(place(n), place(n + 1), e); m.y -= Math.sin(e * Math.PI) * H * (n === 1 ? 0.2 : 0.17); m.x += Math.sin(e * Math.PI) * (tall ? 0 : W * (n % 2 ? -0.02 : 0.03)); m.flip = e * 2; m.r *= 1 + Math.sin(e * Math.PI) * 0.1; return m; } }
    return place(5);
  }
  if (T < S.flip) { const t = ramp(S.out, S.centre, T), m = mix(place(5), P(W / 2, cy, (R.index * size.cm) / 27), t); m.tiltY = Math.sin(t * Math.PI) * 0.5; return m; }
  if (T < S.back) { const t = ramp(S.flip, S.flipped, T); const m = mix(P(W / 2, cy, (R.index * size.cm) / 27), P(W / 2, uy, R.under, { flip: 1 }), t); m.y -= Math.sin(t * Math.PI) * H * 0.04; return m; }
  if (T < S.end + 0.0) { const t = ramp(S.back, S.blank, T); const m = mix(P(W / 2, uy, R.under, { flip: 1 }), P(W / 2, wy, R.wheel, { flip: 2 }), t); m.y -= Math.sin(t * Math.PI) * H * 0.03; return m; }
  const y = wy - (T - S.end) * H; if (y > -R.wheel * 1.6) return P(W / 2, y, R.wheel, { flip: 2 });
  const s = spot(); if (s?.isConnected) { const b = s.getBoundingClientRect(); if (b.bottom > -b.height && b.top < H + b.height * 0.5) { const r = Math.min(b.width, b.height) * (tall ? 0.39 : 0.43), t = ramp(H * 1.05, H * 0.45, b.top + b.height / 2); return P(b.left + b.width / 2, b.top + b.height / 2 + (tall ? 14 : 0), r, { tiltX: lerp(-0.6, 0, t) }); } }
  const e = end.getBoundingClientRect(); if (e.top < H) { const b = $('.mark i').getBoundingClientRect(), r = markR * 0.97, far = root.scrollHeight - H, t = ramp(far - H * 0.62, far - 4, sc); const x1 = b.left + b.width / 2; return P(lerp(-r * 1.5, x1, t), b.top + b.height / 2, r, { shadow: 0.9 }); }
  return null;
}

/* ---------- Frame ---------- */
let last = performance.now(), lastY = 0, vel = 0, prevKey = '', ringSpin = 0, ringShow = 0, hadPose = false, sizeNow = 1, lifted = false, rolled: number | null = null;
const layers = { index: indexEl, under: $('.under'), atelier: $('.atelier') };
const paraMake = $('.making img'), paraTable = $('.table > img');
const navs = $$<HTMLAnchorElement>('.bar nav a');
let barY = 0;

function frame(now: number) {
  const dt = clamp((now - last) / 1000, 0, 0.05), t = now / 1000; last = now; lenis?.raf(now); step(dt, t); requestAnimationFrame(frame);
}
function step(dt: number, t: number) {
  sc = scrollY; T = (sc - stageTop) / H; vel = damp(vel, (sc - lastY) / Math.max(dt, 0.001), 8, dt); const moved = sc - lastY; lastY = sc;
  ptr.sx = damp(ptr.sx, ptr.seen && !touch ? ptr.x / W - 0.5 : 0, 5, dt); ptr.sy = damp(ptr.sy, ptr.seen && !touch ? ptr.y / H - 0.5 : 0, 5, dt);

  const wp = worldAt(T), wn = Math.round(wp);
  garden.update(dt, t, sc, ptr.x, ptr.y, ptr.seen, T > -0.88 ? 0 : -1);
  if ((T > -0.88) !== lifted) { lifted = T > -0.88; if (T < 0.2) garden.kick(0, lifted ? 420 : -160); }

  // The plate.
  const live = pose(), q = trip ? fly(live, dt) : live; plate.visible = !!q; if (trip?.jumped && sc !== scrollY) { sc = scrollY; T = (sc - stageTop) / H; lastY = sc; }
  const want = T < S.out ? collections[clamp(wn, 1, 5) - 1].id : T < S.back - 0.05 ? chosen : T < S.end + 1.2 ? 'blank' : sc > end.offsetTop - H ? 'saltimbanco' : chosen;
  // Changes nobody should see happen while the plate is out of sight, or face down; the rest are poured.
  const hidden = !q || sc > end.offsetTop - H || q.y + q.r < 0 || q.y - q.r > H || q.x + q.r < 0 || (q.flip > 0.5 && q.flip < 1.5);
  if (trip && !trip.jumped) { /* it keeps its face until the colour has covered everything */ }
  else if (want !== plate.face) { if (trip ||  hidden || (want === 'blank') !== (plate.face === 'blank')) plate.wear(want); else plate.pour(want); }
  if (q) {
    const key = T < S.end + 1 ? 'a' : spot()?.isConnected && sc < end.offsetTop - H ? 'c' : 'd';
    sizeNow = damp(sizeNow, size.cm / 27, 7, dt); if (!trip && T > S.centre && T < S.back) { const full = size.cm / 27; q.r *= lerp(1, sizeNow / full, q.flip > 0.5 ? 0 : 1); }
    const snapTilt = !!trip || !garden.grown; const near = clamp(1 - plate.hit(ptr.x, ptr.y) * 0.45), tiltK = touch || trip ? 0 : T < S.runEnd ? 0.12 : T > S.caught && T < S.out ? 0.5 : T > S.index && T < S.indexEnd ? 0.62 : T > S.end ? 0.4 : painting ? 0.0 : 0.26;
    q.tiltY += ptr.sx * tiltK * (0.5 + near * 0.6); q.tiltX += ptr.sy * tiltK * (0.5 + near * 0.6) + (T < S.runEnd || trip ? 0 : clamp(-vel / 9000, -0.22, 0.22)) * (q.flip > 0.05 && q.flip < 1.95 ? 0.3 : 1);
    const snap = key !== prevKey || !hadPose || snapTilt; prevKey = key; const p = plate.pose;
    if (snap) Object.assign(p, q); else { p.x = q.x; p.y = q.y; p.r = q.r; p.flip = q.flip; p.shadow = q.shadow; p.tiltX = damp(p.tiltX, q.tiltX, 7, dt); p.tiltY = damp(p.tiltY, q.tiltY, 7, dt); }
    hadPose = true;
    if (trip) { plate.spinRate = damp(plate.spinRate, -0.5, 4, dt); rolled = null; }
    else if (key === 'd') { plate.spinRate = 0; plate.flick = 0; plate.spin = -(p.x - ($('.mark i').getBoundingClientRect().left + markR)) / p.r; }
    else if (T > 0 && T < S.runEnd) { const d = run.at(T / S.runEnd).rolled; if (rolled !== null) plate.spin -= (d - rolled) / run.r; rolled = d; plate.spinRate = 0; plate.flick = 0; }
    else { plate.spinRate = damp(plate.spinRate, painting ? 2.1 : ptr.grab ? 0 : T > S.runEnd && T < turns[1][0] ? -1.1 : still ? 0 : -0.14, 3, dt); if (T < -0.5 && !garden.grown) plate.spin -= dt * (1 - garden.at(0).o) * 3.4; if (!painting) plate.spin -= moved * (T < 0 ? 0.0016 : 0.0009); }
    if (!(T > 0 && T < S.runEnd)) rolled = null;
  } else hadPose = false;
  if (ptr.grab) plate.spinRate = 0;
  // Over the page, except while it comes out from behind the last card.
  plate.el.style.zIndex = trip ? '16' : T > S.end + 1 && !(sc > end.offsetTop - H) ? '4' : '5';

  // The marble run, then the mural over it.
  const wIn = T > -0.8 && T < turns[0][1]; $('.words').style.visibility = wIn ? 'visible' : 'hidden'; if (wIn) run.print(T / S.runEnd);
  const at = plate.pose; mural.draw(wp, line(chosen).ground, wp < 1 ? { x: mural.soles.x, y: mural.soles.y } : { x: at.x, y: clamp(at.y, 0, H) }, ptr.seen && !touch ? ptr.x : -9999, ptr.y);
  const inWorlds = wp > 0.5 && wp < 5.6; worldsEl.classList.toggle('on', inWorlds);
  worlds.forEach((k, i) => { const o = wp > i + 1 - (i ? 0.3 : 0.08) && wp < i + 1.22; if (o !== k.on) { k.on = o; k.a.classList.toggle('on', o); k.a.inert = !o; } });
  if (inWorlds) { const n = clamp(wn, 1, 5); if (stepsEl.dataset.n !== String(n)) { stepsEl.dataset.n = String(n); [...stepsEl.children].forEach((b, i) => b.toggleAttribute('aria-current', i + 1 === n)); worldsEl.style.setProperty('--wc', worlds[n - 1].a.style.getPropertyValue('--wc')); } }

  // Layers.
  const on = { index: T > S.index && T < S.indexEnd, under: T > S.flipped - 0.2 && T < S.underEnd, atelier: T > S.blank - 0.12 && T < S.end + 0.75 };
  for (const k of ['index', 'under', 'atelier'] as const) if (layers[k].classList.contains('on') !== on[k]) { layers[k].classList.toggle('on', on[k]); layers[k].inert = !on[k]; }
  ringShow = damp(ringShow, on.index ? 1 : 0, on.index ? 2.2 : 7, dt);
  if (ringShow > 0.004) {
    const p = plate.pose; ringSpin += dt * 0.022 - moved * 0.00022; ring.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`;
    const pa = Math.atan2(ptr.y - p.y, ptr.x - p.x), pd = Math.hypot(ptr.x - p.x, ptr.y - p.y), hot = !touch && pd > p.r * 0.85 && pd < p.r * 2.3;
    spokes.forEach((s, i) => { const a = s.a + ringSpin, shown = ramp((i / N) * 0.7, (i / N) * 0.7 + 0.3, ringShow); let d = 9; if (hot) { d = Math.abs(((a - pa + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI); } const lift = Math.exp(-((d / 0.2) ** 2)); s.out = damp(s.out, lift, 10, dt); const rad = p.r * 1.075 + s.out * p.r * 0.3 + (1 - shown) * -26; s.s.style.transform = `rotate(${a.toFixed(4)}rad) translate3d(${rad.toFixed(1)}px,0,0)`; s.s.style.opacity = (shown * (0.78 + s.out * 0.22)).toFixed(3); });
  } else if (ring.style.transform !== 'none') spokes.forEach((s) => { s.s.style.opacity = '0'; });

  // Painting.
  painting = T > S.blank - 0.02 && T < S.end + 0.5; root.classList.toggle('painting', painting && plate.hit(ptr.x, ptr.y) < 1);
  if (painting) {
    if (!used && !demoDone) { // The wheel shows how it is done, once.
      demo += dt; const w = [[0.5, 3.9, 0.9, 0, 0.05], [4.3, 7.6, 0.56, 2, 0.02]]; const s = w.find(([a, b]) => demo > a && demo < b);
      if (s) { const p = plate.pose; wheel.pigment = s[3]; wheel.width = s[4]; if (!wheel.down) { wheel.begin(); painted(); } const a = 0.9; wheel.stroke(plate.local(p.x + Math.cos(a) * p.r * s[2], p.y - Math.sin(a) * p.r * s[2]), dt); if (!ptr.over || touch || plate.hit(ptr.x, ptr.y) > 1) ghost(p.x + Math.cos(a) * p.r * s[2], p.y - Math.sin(a) * p.r * s[2]); }
      else if (wheel.down) { wheel.end(); brush.classList.remove('on'); }
      if (demo > 7.8) { demoDone = true; wheel.pigment = 0; wheel.width = 0.05; tool(); }
    }
    if (ptr.down) wheel.stroke(plate.local(ptr.x, ptr.y), dt);
    const over = plate.hit(ptr.x, ptr.y) < 1 && !touch && ptr.over; if (over) { ghost(ptr.x, ptr.y); brush.dataset.say = used ? '' : 'Press and hold'; } else if (demoDone) brush.classList.remove('on');
    brush.classList.toggle('down', ptr.down); wheel.sync(plate);
  } else { brush.classList.remove('on'); if (wheel.down) { wheel.end(); ptr.down = false; } wheel.sync(plate); }

  // Ground, header, nav.
  const g = T < 2.9 ? '#f8f9f8' : T < S.flip + 0.35 ? line(chosen).ground : T < S.back + 0.4 ? '#e9d3c0' : '#f8f9f8'; ground(g, plate.pose.x, clamp(plate.pose.y, 0, H), !!trip); plate.bounce(g);
  const dark = sc > end.offsetTop - 60; root.classList.toggle('on-dark', (trip && trip.dark && trip.t > 0.5 && trip.t < LEAVE + 0.3) || dark || (wp > 2.7 && wp < 5.75)); root.classList.toggle('on-yellow', wp > 1.6 && wp < 2.7);
  barY = moved > 0.5 && sc > stageTop + (S.end + 0.6) * H ? Math.min(1, barY + moved / 120) : moved < -0.5 || T < S.end ? Math.max(0, barY + moved / 120) : barY; if (T < S.end) barY = 0; bar.classList.toggle('away', (T > -0.92 && T < -0.06) || (tall && wp > 0.3 && wp < 5.7) || barY > 0.8 || dark); bar.classList.toggle('solid', T > S.end + 0.9 && !dark);
  const cur = T < 2.4 ? '' : T < S.out ? '#collections' : T < S.flip + 0.3 ? '#choose' : T < S.back + 0.3 ? '#underside' : T < S.end + 0.6 ? '#wheel' : sc > $('#table').offsetTop - H * 0.5 ? (dark ? '' : '#table') : sc > $('#shop').offsetTop - H * 0.5 ? '#shop' : '';
  for (const a of navs) if ((a.hash === cur) !== a.hasAttribute('aria-current')) a.toggleAttribute('aria-current', a.hash === cur);
  if (!touch) for (const [el, k] of [[paraMake, 0.11], [paraTable, 0.07]] as const) { const b = el.parentElement!.getBoundingClientRect(); if (b.bottom > 0 && b.top < H) { const f = (b.top + b.height / 2 - H / 2) / H; el.style.transform = `translate3d(0,${((-f * k - (el === paraMake ? 0.055 : 0)) * b.height).toFixed(1)}px,0)`; } }

  if (sc < H) heroWall.update(dt);
  if (sc > end.offsetTop - H * 1.2) endWall.update(dt);
  plate.update(dt);
}
function ghost(x: number, y: number) { brush.classList.add('on'); brush.style.transform = `translate3d(${x}px,${y}px,0)`; brush.style.setProperty('--bw', `${Math.max(7, wheel.width * plate.pose.r)}px`); brush.style.setProperty('--c', `rgb(${pigments[wheel.pigment].color})`); }

/* ---------- Begin ---------- */
tell(); tool(); painted(); for (const l of Object.values(layers)) l.inert = true;
let rz = 0; const remeasure = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(measure); };
addEventListener('resize', () => { if (touch && innerWidth === W) return; remeasure(); }); addEventListener('forma:layout', () => { stageTop = stage.offsetTop; lenis?.resize(); });
plate.front = 'saltimbanco';
async function begin() {
  await Promise.race([Promise.all([plate.load('saltimbanco'), document.fonts.load('300 80px Playfair'), document.fonts.load('italic 400 18px Playfair'), load(asset(touch ? 'wall-s.webp' : 'wall.webp')), garden.ready]), new Promise((r) => setTimeout(r, 9000))]);
  plate.wear('saltimbanco'); measure();
  const named = collections.find((c) => `#${c.id}` === location.hash); if (named) { chosen = named.id; tell(); catalogue.refresh(); await plate.load(named.id); }
  const mark = named ? marks['#choose'] : marks[location.hash], params = new URLSearchParams(location.search), at = params.get('at');
  root.classList.add('open'); heroWall.lay(); endWall.lay();
  if (mark || at || still) { garden.finish(); if (mark || at) { const y = at ? stageTop + Number(at) * H : mark(); lenis ? lenis.scrollTo(y, { immediate: true }) : scrollTo(0, y); } }
  else garden.growing = true;
  if (params.has('debug')) Object.assign(window, { forma: { plate, wheel, heroWall, garden, run, mural, step, go, get T() { return T; }, lenis, S } });
  void mural.load();
  last = performance.now(); requestAnimationFrame(frame);
  // The rest of the glazes, once the first one is on.
  setTimeout(() => { for (const l of ['falena', 'limonaia', 'aragosta', 'lepre'] as Line[]) void plate.load(l); }, still ? 0 : 2500);
  document.fonts.ready.then(remeasure);
}
void begin();
