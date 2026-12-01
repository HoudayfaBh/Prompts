import * as THREE from 'three';
import Lenis from 'lenis';
import { GHOSTS, M3, blur, byId, calibre, mat, parts, shapes } from './calibre';
import { Clock } from './clock';
import { bought } from './content';
import { dialU, temper, temperName } from './dial';
import { U, tone } from './metal';
import { LINE, Poses, between, place, type Pose } from './poses';
import { Stage } from './stage';
import { Tests } from './tests';
import { Track, bend, mix, ringAt, type Bend } from './track';
import { ARBOR_A, ARBOR_B, ARBOR_C, ARBOR_E, ARBOR_F, ARBOR_P, ARBOR_T, drawn } from './train';
import { $, $$, Spring, TAU, asset, clamp, damp, lerp, part, ramp, smoother, still, touch, zoom } from './util';
import { Bird } from './bird';
import { Hero } from './hero';
import { Shop } from './shop';
import { Sound } from './sound';
import { glassU, handLook, watch, dial } from './watch';

const root = document.documentElement, q = new URLSearchParams(location.search);
history.scrollRestoration = 'manual';
const stageEl = $('.stage'), pin = $('.pin'), night = $('.night'), bar = $('.bar');

/* ---------- The score. Every number is in screens scrolled. ---------- */
export const S = {
  hero: 0.45, whole: 1.5, rays: 2.0, rayEnd: 2.55, fly: 2.7, flown: 3.6, dark: 3.9, darkEnd: 5.5, jewel: 5.62, back: 6.6, lamp: 6.75, lampEnd: 7.7, knoll: 8.7, knollEnd: 9.5,
  gather: 10.2, gatherEnd: 10.75, barrel: 11.3, barrelEnd: 12.0, centre: 12.55, centreEnd: 12.9, third: 13.4, thirdEnd: 13.75, fourth: 14.25, fourthEnd: 14.6, escape: 15.15, escapeEnd: 16.5, balance: 17.1, balanceEnd: 18.0,
  disc: 18.9, cut: 19.1, cutEnd: 20.0, heat: 20.3, heatEnd: 21.5, close: 21.8, closed: 22.9, choose: 22.9, end: 24.2,
};
stageEl.style.height = `${(S.end + 1) * 100}svh`;

const stations = [
  { id: 'barrel', k: 0, r: 6.6, deg: '0.014', h: 'The barrel', p: 'Fifty-five centimetres of spring, coiled in a drum. This is how far the drum turns in one second. You would need until lunch to see it move.', extra: '<p class="hold">Press and hold to wind it</p><p class="read"><b data-reserve>31</b> hours in hand</p>' },
  { id: 'centre', k: 1, r: 4.35, deg: '0.1', h: 'The centre wheel', p: 'Once round in an hour, so the minute hand is fixed to it. Seven times as fast as the barrel, and seven times weaker.' },
  { id: 'third', k: 2, r: 3.7, deg: '0.8', h: 'The third wheel', p: 'It shows nothing. It is here because sixty is too big a step to take at once, so it is taken as eight and then seven and a half.' },
  { id: 'fourth', k: 3, r: 3.1, deg: '6', h: 'The fourth wheel', p: 'Once round in a minute. The seconds hand sits on the end of its arbor, and this is the first place you can see a second happen.' },
  { id: 'escape', k: 4, r: 2.45, deg: '60', h: 'The escape wheel', p: 'Fifteen teeth, let through one at a time, five times a second. This is one of those, four hundred times slower.', extra: '<ol class="phase"><li><b>Locked</b><span>A tooth rests on the ruby.</span></li><li><b>Unlocking</b><span>The balance returns and frees it.</span></li><li><b>Impulse</b><span>The tooth pushes the lever aside.</span></li><li><b>Drop</b><span>It falls free, and the next one lands.</span></li></ol>' },
  { id: 'balance', k: 6, r: 5.35, deg: '2,800', h: 'The balance', p: 'Nearly eight turns in a second, there and back, on pivots a tenth of a millimetre thick. A hundred and ninety-six thousand times faster than where it began.', extra: '<p class="hold">Press and hold to stop it</p>' },
];
$('.stations').innerHTML = stations.map((s) => `<section class="station" data-st="${s.id}" style="--n:${[0, 26, 25, 19, 16, 15.5][s.deg.replace(/[.,]/g, '').length + (/[.,]/.test(s.deg) ? 1 : 0)] ?? 15.5}"><p class="deg display" aria-label="${s.deg} degrees">${s.deg}<sup aria-hidden="true">°</sup></p><div class="say"><h2 class="display">${s.h}</h2><p>${s.p}</p>${s.extra ?? ''}</div></section>`).join('');

/* ---------- Building it. ---------- */
let W = 1, H = 1, tall = false, T = -1, time = 0, chosen = 304;
const clock = new Clock(), poses = new Poses(clock);
const gl = $<HTMLCanvasElement>('#gl'), st = new Stage(gl), track = new Track($<HTMLCanvasElement>('.track'));
await Promise.race([Promise.all([document.fonts.load('300 40px "Imbue Variable"'), document.fonts.load('500 40px "Host Grotesk Variable"')]), new Promise((r) => setTimeout(r, 2500))]);
calibre(); watch(); for (const p of parts) st.scene.add(p.group); st.scene.add(blur.arms, blur.weights);
/** The hole of the centre jewel. It is cut out of the canvas, so that the night behind it is the same night. */
const pupil = M3(new THREE.CircleGeometry(0.2, 160), new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float a; void main() { gl_FragColor = vec4(0., 0., 0., a); }', uniforms: { a: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor })); pupil.renderOrder = 9; st.scene.add(pupil);
$$('[data-total]').forEach((e) => { e.textContent = String(parts.length); }); $$('[data-made]').forEach((e) => { e.textContent = String(parts.filter((p) => !bought(p.id)).length); });
$$<HTMLImageElement>('img[data-src]').forEach((i) => { i.src = asset(touch && i.dataset.src === 'worn.webp' ? 'worn-s.webp' : i.dataset.src!); });
const order = new Map(parts.map((p, i) => [p.id, i]));
const bird = new Bird($<HTMLCanvasElement>('.bird canvas')), birdBox = $('.bird'), stamp = $('.stamp b');
const shop = new Shop(poses), sound = new Sound(); shop.onHeat = (t) => { chosen = t; }; shop.warm(304);
clock.beat((n) => { if (clock.scrub === null) sound.beat(n); const l = $('.listen'); l.classList.add('hit'); setTimeout(() => l.classList.remove('hit'), 70); });
$('.listen').addEventListener('click', (ev) => { (ev.currentTarget as Element).setAttribute('aria-pressed', String(sound.toggle())); });
const main = mat.main.uniforms, hair = mat.hair.uniforms;

/* ---------- Pointer. ---------- */
const ptrX = new Spring(0.5), ptrY = new Spring(0.5), ptr = { x: 0.5, y: 0.5, sx: 0.5, sy: 0.5, in: false, down: false, moved: 0 };
addEventListener('pointermove', (e) => { ptr.x = e.clientX / innerWidth; ptr.y = e.clientY / innerHeight; if (e.pointerType !== 'touch' || ptr.down) ptr.in = true; ptr.moved = performance.now(); }, { passive: true });
document.addEventListener('pointerleave', () => { ptr.in = false; });
pin.addEventListener('pointerdown', (e) => { ptr.x = e.clientX / innerWidth; ptr.y = e.clientY / innerHeight; ptr.down = true; if (!(e.target as Element).closest('button, a, input')) { const s = T; if ((s > S.balance - 0.25 && s < S.balanceEnd + 0.25) || (s > S.barrel - 0.25 && s < S.barrelEnd + 0.2)) root.classList.add('holding'); } });
const up = () => { ptr.down = false; root.classList.remove('holding'); if (touch) ptr.in = false; }; addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up);

/* ---------- Scroll. ---------- */
const lenis = touch || still ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
const scrollTo = (y: number, now = false) => { if (lenis) lenis.scrollTo(y, { immediate: now, duration: 1.8, force: true }); else window.scrollTo({ top: y, behavior: now || still ? 'auto' : 'smooth' }); };
const jump: Record<string, number> = { top: 0, second: S.rays + 0.2, parts: S.knoll + 0.3, force: S.gather + 0.3, dial: S.cut, watches: S.choose + 0.5 };
/** Far away is reached through the dark, not through everything between. */
export function go(id: string, push = true) {
  const t = jump[id], y = t !== undefined ? stageEl.offsetTop + t * H : $(`#${id}`) ? $(`#${id}`).getBoundingClientRect().top + scrollY : 0; if (push) history.pushState(null, '', `#${id}`);
  if (Math.abs(y - scrollY) < H * 1.6) return scrollTo(y); root.classList.add('travelling'); setTimeout(() => { scrollTo(y, true); window.scrollTo(0, y); setTimeout(() => root.classList.remove('travelling'), 180); }, 420);
}
document.addEventListener('click', (e) => { const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]'); if (!a) return; e.preventDefault(); go(a.hash.slice(1) || 'top'); });
addEventListener('popstate', () => go(location.hash.slice(1) || 'top', false));

// The bag holds the page still. Controls that take the focus bring themselves into view.
const bagBox = $<HTMLDialogElement>('.drawer'); new MutationObserver(() => { if (bagBox.open) lenis?.stop(); else lenis?.start(); }).observe(bagBox, { attributes: true, attributeFilter: ['open'] });
$('[data-s=choose]').addEventListener('focusin', () => { if (Math.abs(T - jump.watches) > 1.2 && !root.classList.contains('travelling')) go('watches', false); });
$<HTMLFormElement>('.letter').addEventListener('submit', (ev) => { ev.preventDefault(); const i = $<HTMLInputElement>('#mail'), ok = i.value.trim() && i.checkValidity(); $('.reply').textContent = ok ? 'Thank you. This is a concept, so nothing was sent.' : 'That does not look like an address yet.'; if (ok) i.value = ''; });

/* ---------- Where the camera stands. ---------- */
type V = [x: number, y: number, h: number, z: number];
let keys: [number, V][] = []; const DY = poses.dy;
function plan() {
  const a = W / H, fit = (mm: number) => Math.max(1, mm / a); // the height that shows so many millimetres across
  const dy = (h: number) => (tall ? -h * 0.17 : 0), col = (k: number, r: number, f: number): V => { const h = tall ? Math.max((r * 2) / 0.4, fit(r * 2.5)) : Math.max((r * 2) / f, fit(r * 2 / 0.37)); const p = drawn.at[k]; return [p[0], p[1] + dy(h), h, 4.5]; };
  const whole = Math.max(62, fit(54)), corner = Math.max(236, fit(236)), back: V = tall ? [-1.6, -fit(38) * 0.15, fit(38), 11] : [-9.6, 0, 33.6, 11], over = tall ? 60 : 52, kn = poses.knollSize, discH = tall ? Math.max(86, fit(44)) : 52;
  const hero: V = tall ? [17, 18, Math.max(196, fit(84)), 34] : [0, 2.6, Math.max(84 * Math.max(1, 790 / H), fit(137)), 34], ch: V = tall ? [0, DY - Math.max(120, fit(57)) * 0.135, Math.max(120, fit(57)), 14] : [0, DY - 1.5, Math.max(72, fit(116)), 14];
  keys = [
    [0, hero], [S.hero, hero], [S.whole, [0, tall ? whole * 0.02 : 0, whole, 14]], [S.rayEnd, [0, tall ? whole * 0.02 : 0, whole, 14]], [S.flown, [whole * a * (tall ? 1.5 : 1.0), 0, whole, 14]], [S.dark, [corner * a * (tall ? 0.36 : 0.43), corner * (tall ? 0.36 : 0.365), corner, 14]], [S.darkEnd, [corner * a * (tall ? 0.36 : 0.43), corner * (tall ? 0.36 : 0.365), corner, 14]],
    [S.jewel, [0, 0, Math.min(0.17, 0.36 / Math.sqrt(1 + a * a)), 11.2]], [S.back, back], [S.lampEnd, back], [S.knoll, [0, 0, kn.h, 0]], [S.knollEnd, [0, 0, kn.h, 0]],
    [S.gather, [tall ? over * a * 0.26 : 0, tall ? 2 : 3.0, over, 4]], [S.gatherEnd, [tall ? over * a * 0.26 : 0, tall ? 2 : 3.0, over, 4]], ...(['barrel', 'centre', 'third', 'fourth', 'escape', 'balance'] as const).flatMap((id): [number, V][] => { const s = stations.find((x) => x.id === id)!; const v = id === 'escape' ? ((): V => { const h = tall ? 15 : Math.max(10.2, fit(20)); return [drawn.at[4][0], (drawn.at[4][1] + drawn.at[6][1]) / 2 + 0.1 + dy(h), h, 3.9]; })() : col(s.k, s.r, 0.74); return [[S[id], v], [S[`${id}End`], v]]; }),
    [S.disc, [0, DY + (tall ? -discH * 0.17 : 0), discH, 2]], [S.heatEnd, [0, DY + (tall ? -discH * 0.17 : 0), discH, 2]], [S.close + 0.1, [0, DY + (tall ? -discH * 0.17 : 0), discH, 2]], [S.closed, ch], [S.end + 1, ch],
  ];
}
function viewAt(t: number) {
  let i = 0; while (i < keys.length - 2 && keys[i + 1][0] <= t) i++; const [ta, a] = keys[i], [tb, b] = keys[i + 1], u = smoother(part(ta, tb, t)), v = st.view;
  const ratio = Math.abs(Math.log(b[2] / a[2])), h = zoom(a[2], b[2], u), w = ratio > 0.12 ? (h - a[2]) / (b[2] - a[2]) : u; v.x = lerp(a[0], b[0], w); v.y = lerp(a[1], b[1], w); v.h = h; v.z = lerp(a[3], b[3], w);
}

/* ---------- Where the parts are. ---------- */
const front0 = poses.front(0, 0, 14), back0 = poses.back(0, 0, 8), knoll = poses.knoll, column = poses.column, solo = poses.disc(0), wings = poses.wings, worn: Pose = (p, o) => poses.front(0, DY, 14, strapIn)(p, o);
let strapIn = 0; const A = place(), B = place(), O = place();
const byLayer = (p: (typeof parts)[number]) => { const i = LINE.indexOf(p.layer); return i < 0 ? 1 : Math.abs(i - 5.5) / 5.5; };
const byIndex = (p: (typeof parts)[number]) => ((order.get(p.id)! * 37) % parts.length) / parts.length, byRow = (p: (typeof parts)[number]) => { const s = poses.slots.get(p.id); return s ? clamp(0.5 + s[0] / 240 - s[1] / 500) : 0; };
type Seg = { a: number; b: number; from: Pose; to: Pose; delay: (p: (typeof parts)[number]) => number; spread: number; lift: number };
const segs: Seg[] = [
  { a: S.hero, b: S.whole, from: poses.laid, to: front0, delay: byLayer, spread: 0.5, lift: 0 },
  { a: S.darkEnd, b: S.jewel, from: back0, to: back0, delay: () => 0, spread: 0, lift: 0 },
  { a: S.lampEnd, b: S.knoll, from: back0, to: knoll, delay: (p) => clamp(0.75 - p.at.z * 0.09 + byIndex(p) * 0.3), spread: 1.1, lift: 15 },
  { a: S.knollEnd, b: S.gather, from: knoll, to: column, delay: byRow, spread: 0.7, lift: 12 },
  // The train stays where it is. The camera goes on down the bench to the next thing on it.
  { a: S.disc, b: S.disc + 0.1, from: solo, to: solo, delay: () => 0, spread: 0, lift: 0 },
  { a: S.close, b: S.closed, from: wings, to: worn, delay: (p) => (p.id === 'dial' || p.id.startsWith('foot') ? 0 : p.layer === 'dial' ? 0.12 : p.layer === 'case' ? 0.2 : p.id === 'hand-h' ? 0.4 : p.layer === 'hands' ? 0.5 : p.layer === 'bezel' ? 0.75 : 1), spread: 0.9, lift: 5 },
];
function posing(t: number) {
  let s = segs[0]; for (const x of segs) if (t >= x.a) s = x; const u = part(s.a, s.b, t);
  for (const p of parts) { between(p, s.from, s.to, u, s.delay(p), s.spread, s.lift, A, B, O); const g = p.group; g.visible = O.v && O.s > 0.01; if (!g.visible) continue; g.position.copy(O.p); g.quaternion.copy(O.q); g.scale.setScalar(O.s); }
}

/* ---------- The bent line. ---------- */
function bends(t: number): { b: Bend; mark: number } {
  const px = st.px, line = bend(W / 2, H - 13, W - (tall ? 24 : 40), 0, 0, 11), c = st.toScreen(new THREE.Vector3(0, 0, 14)), ring = ringAt(c.x, c.y, 21.6 * px, 0, 14), rays = ringAt(c.x, c.y, 21.6 * px, 0, Math.hypot(W, H) * 1.1 + Math.max(0, -c.x) * 1.4, 0.75), off = (x: Bend) => ({ ...x, a: 0 });
  const wheel = (k: number, r: number, arc: number) => { const p = drawn.at[k], s = st.toScreen(new THREE.Vector3(p[0], p[1], 4.5)); return ringAt(s.x, s.y, r * px * 1.07, 0, 15, 1, arc); };
  const list: [number, Bend][] = [[S.hero, line], [S.whole, ring], [S.rays - 0.15, ring], [S.rayEnd, rays], [S.flown, rays], [S.dark - 0.02, off(rays)], [S.dark, off(line)], [S.dark + 0.2, line], [S.darkEnd - 0.2, line], [S.darkEnd, off(line)], [S.knoll - 0.2, off(line)], [S.knoll + 0.1, line], [S.knollEnd, line], [S.gather, line], [S.gatherEnd, line]];
  const arcs: Record<string, number> = { barrel: 0.0143, centre: 0.1, third: 0.8, fourth: 6, escape: 60, balance: 0 }; for (const s of stations) { const w = wheel(s.k, s.r, arcs[s.id]); list.push([S[s.id as 'barrel'], w], [S[`${s.id}End` as 'barrelEnd'], w]); }
  const d = st.toScreen(new THREE.Vector3(0, DY, 2)), disc = ringAt(d.x, d.y, 18.1 * px, 0, 13), scale = bend(W / 2, H - 13, W - (tall ? 24 : 40), 0, 0, 0, 0); list.push([S.disc, disc], [S.heatEnd, disc], [S.close, disc], [S.closed, scale], [S.end + 2, scale]);
  let i = 0; while (i < list.length - 2 && list[i + 1][0] <= t) i++; const [ta, a] = list[i], [tb, b] = list[i + 1];
  return { b: mix(a, b, smoother(part(ta, tb, t))), mark: 1 - ramp(S.rays - 0.1, S.rays + 0.2, t) + ramp(S.dark, S.dark + 0.2, t) * (1 - ramp(S.darkEnd - 0.2, S.darkEnd, t)) + ramp(S.knoll, S.knoll + 0.2, t) * (1 - ramp(S.gatherEnd, S.barrel, t)) + ramp(S.disc, S.cut, t) };
}

/* ---------- What is on. ---------- */
const scenes: [Element, number, number][] = [
  [$('[data-s=hero]'), -1, S.hero + 0.22], [$('.cut.one'), S.rays - 0.15, S.fly + 0.1], [$('.cut.two'), S.fly + 0.42, S.flown + 0.02], [$('[data-s=inside]'), S.dark - 0.06, S.darkEnd - 0.18], [$('[data-s=movement]'), S.back - 0.06, S.lampEnd + 0.1], [$('[data-s=parts]'), S.knoll - 0.14, S.knollEnd + 0.1], [$('[data-s=force]'), S.gather - 0.12, S.gatherEnd + 0.15],
  ...stations.map((s): [Element, number, number] => [$(`[data-st=${s.id}]`), S[s.id as 'barrel'] - 0.14, S[`${s.id}End` as 'barrelEnd'] + 0.12]),
  [$('.cutting'), S.cut - 0.25, S.cutEnd + 0.1], [$('.heating'), S.cutEnd + 0.25, S.heatEnd + 0.25], [$('.hue'), S.heat + 0.1, S.heatEnd + 0.25], [$('.degrees'), S.cutEnd + 0.25, S.heatEnd + 0.25], [$('[data-s=choose]'), S.choose - 0.12, 99],
];
const nav = $$<HTMLAnchorElement>('.bar nav a'), dark = (t: number) => t > S.dark - 0.18 && t < S.jewel + 0.55;

/* ---------- Pointing at things. ---------- */
const note = $('.note'), nameEl = $('.name'), hero1 = $$('[data-s=hero] h1 b'), h1 = $('[data-s=hero] h1'); let heroOut = 0;
let lifted: string | null = null; const lift = new Map<string, number>(), hero = new Hero(st, poses, root);
const D2 = (x: number, y: number, p: readonly number[]) => Math.hypot(x - p[0], y - p[1]);
const K = [ARBOR_A[0] - Math.sqrt(8.2 ** 2 - ARBOR_A[1] ** 2), 0];
function finishAt(x: number, y: number): [string, string] | null {
  if (Math.hypot(x, y) > 14.9) return null;
  for (const p of [ARBOR_C, ARBOR_T, ARBOR_F, ARBOR_E, ARBOR_P, ARBOR_B]) if (D2(x, y, p) < 1.05) return ['Ruby', 'Grown, sliced and drilled. Set in gold because it can be replaced without touching the bridge.'];
  if (D2(x, y, ARBOR_A) < 1.15) return ['Blued steel', 'Heated on brass filings until it is the right blue. Two in five go back.'];
  if (D2(x, y, ARBOR_A) < 5.2 || D2(x, y, K) < 3.4) return ['Snailing', 'A spiral, ground with a turning copper lap. It seems to rotate when the light does.'];
  const fs = [shapes.cock, shapes.train, shapes.fourth, shapes.escape, shapes.barrel, shapes.pallet]; const d = Math.min(...fs.map((f) => f(x, y)));
  if (d < 0.12 && d > -0.42) return ['Bevel', 'Filed at forty-five degrees, then polished with gentian stalk. Eleven hours for this one movement.']; if (d <= -0.42) return ['Stripes', 'Geneva stripes, drawn with a wooden wheel. Each one covers the mistake before it.'];
  if (D2(x, y, ARBOR_B) < 5.5) return ['Pearls', 'Six hundred and twelve circles, each a third over the last. They hold dust away from the pivots.'];
  if (D2(x, y, ARBOR_A) < 6.9) return ['Circular graining', 'Turned against emery paper, so that the light runs round it like a needle.'];
  return ['Frosting', 'Brushed with wet sand, then gilded. The oldest finish here, and the slowest.'];
}

/* ---------- One frame. ---------- */
const bench = new THREE.Color('#c0cbbb'), ground = new THREE.Color(), want = new THREE.Color(); let heat = 304, wound = 0.42, shownHeat = -1, lampOn = 0, escBase = 0, escIn = false;
export const state = { get t() { return T; }, get heat() { return chosen; }, set heat(v: number) { chosen = v; }, stage: st, clock, poses, S };
const turnM = new THREE.Matrix4(), e = new THREE.Euler();
function frame(dt: number) {
  time += dt; const t = T; if (t > 0.3 || time > 4) void bird.fetch(); clock.held = (ptr.down && t > S.balance - 0.25 && t < S.balanceEnd + 0.25 && root.classList.contains('holding'));
  ptr.sx = ptrX.step(ptr.in ? ptr.x : 0.5, 8, dt); ptr.sy = ptrY.step(ptr.in ? ptr.y : 0.5, 8, dt);
  // The escapement under the glass: the scroll is the clock.
  const inEsc = t > S.escape - 0.12 && t < S.escapeEnd + 0.12; if (inEsc && !escIn) escBase = Math.floor(clock.beats) + 0.5; escIn = inEsc; clock.scrub = inEsc ? escBase + smootherBeat(part(S.escape, S.escapeEnd, t)) : null; clock.step(dt);
  viewAt(t); const inHero = 1 - ramp(S.hero, S.whole, t); poses.line.tall = tall; poses.far = tall ? 1.75 : 1; if (inHero > 0 && !touch) { st.view.x += hero.lean.x * 2.2 * inHero; st.view.y -= hero.lean.y * 1.5 * inHero; } st.look.near = t < S.whole ? 0.25 : 0.5; st.aim();
  if (t < S.whole + 0.1) { hero.step(t, dt, ptr); hero.engrave(t, dt, S.whole); } else { st.engraved.uEng.value = 0; st.look.aperture = 0; st.look.focus = 0; }
  if (t < 1.2 || heroOut < 1.2) { const k = part(0.06, 0.95, t); h1.style.visibility = k >= 1 ? 'hidden' : 'visible'; hero1.forEach((b, n) => { b.style.transform = `translate3d(${(n ? 1 : -1) * k * W * 0.1}px, ${-k * H * 0.5}px, 0)`; }); } heroOut = t;
  const tx = (ptr.sx - 0.5), ty = (ptr.sy - 0.5); poses.tilt.x = tx * (t > S.dark && t < S.darkEnd ? 0 : t > S.back - 0.3 && t < S.knoll ? 0.06 : 0.16); poses.tilt.y = ty * (t > S.back - 0.3 && t < S.knoll ? 0.05 : 0.12); if (t > S.jewel - 0.2 && t < S.back - 0.3) { poses.tilt.x = poses.tilt.y = 0; }
  poses.roll = (1 - smoother(part(S.balanceEnd + 0.15, S.disc + 0.1, t))) * 1.6; poses.lidOff = ramp(S.gatherEnd + 0.05, S.barrel + 0.05, t) * (1 - ramp(S.barrelEnd, S.centre - 0.1, t)); poses.clear = ramp(S.fourthEnd + 0.08, S.escape - 0.02, t) * (1 - ramp(S.escapeEnd, S.balance - 0.05, t));
  if (tall) { let up = 9; const at = [S.barrel, S.centre, S.third, S.fourth, S.escape, S.balance]; if (t > S.gatherEnd && t < S.balance) { up = 1 + (1 - ramp(S.gatherEnd, S.barrel, t)) * 6; for (let i = 0; i < 5; i++) { const end = S[(['barrelEnd', 'centreEnd', 'thirdEnd', 'fourthEnd', 'escapeEnd'] as const)[i]]; up = lerp(up, [2, 3, 4, 6, 6][i], ramp(end, at[i + 1], t)); } if (t > S.barrelEnd) up = Math.min(up, 6); } poses.upto = up; } else poses.upto = 9;
  strapIn = ramp(S.closed - 0.35, S.closed + 0.1, t);
  posing(t);

  // Springs.
  const holdWind = ptr.down && root.classList.contains('holding') && t < S.centre; wound = clamp(wound + dt * (holdWind ? 0.34 : 0)); const turnsIn = lerp(6.2, 13.6, wound); main.uCoil.value.set(1.56, 5.66, turnsIn, clock.drawn.barrel + 0.4); main.uCoilB.value.set(lerp(0.36, 2.1, wound), 0, 0);
  const inCol = t > S.knollEnd + 0.35 && t < S.disc, tr = inCol ? clock.drawn : clock.built, rest = inCol ? -Math.PI / 2 + Math.PI : (50 * Math.PI) / 180 + Math.PI, dphi = tr.balance - rest, Ln = Math.PI * 12.5 * (0.62 + 3.1), N2 = 12.5 + dphi / TAU, r1 = Ln / (Math.PI * N2) - 0.62, stud = inCol ? 0.6 : 0.28; hair.uCoil.value.set(0.62, r1, N2, stud); hair.uCoilB.value.set(1, 3.1 - r1, 0);
  const hp = byId.get('hairspring')!.group; if (t < S.lampEnd || inCol) { const spinless = new THREE.Quaternion(); if (t < S.whole) void spinless; } void hp;
  const reserve = $('[data-reserve]'); if (reserve && t > S.gatherEnd && t < S.centre) { const v = String(Math.round(lerp(0, 72, wound))); if (reserve.textContent !== v) reserve.textContent = v; }

  swing(t, dt); shop.step(dt); sound.near(t < S.hero ? 0.25 : t > S.back && t < S.disc ? 1 : t > S.closed ? 0.15 : 0.4); if (holdWind && Math.floor(time * 13) !== Math.floor((time - dt) * 13) && wound < 1) sound.ratchet();

  // Ground, light, glass.
  const choose = ramp(S.close - 0.2, S.closed, t), c = temper(heat); want.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace); ground.copy(bench); if (choose > 0) { const pale = want.clone().lerp(new THREE.Color('#e9ebe6'), 0.66); ground.lerp(pale, choose); }
  const tint = `#${ground.getHexString()}`; if (root.style.getPropertyValue('--ground') !== tint) root.style.setProperty('--ground', tint); U.uGround.value.copy(ground); st.tint.copy(ground).multiplyScalar(0.02);
  const nightK = ramp(S.dark - 0.3, S.dark, t) * (1 - ramp(S.darkEnd - 0.05, S.jewel + 0.3, t)); U.uBounce.value = lerp(1, 0.12, Math.max(inHero * 0.6, nightK)); if (nightK > 0) U.uGround.value.multiplyScalar(1 - nightK * 0.95);
  e.set(ty * 0.30, inHero * 1.3 + tx * 0.42, 0); turnM.makeRotationFromEuler(e); U.uTurn.value.setFromMatrix4(turnM);
  if (tall && inHero > 0) { e.set(inHero * -1.45 + ty * 0.3, tx * 0.3, 0); turnM.makeRotationFromEuler(e); U.uTurn.value.setFromMatrix4(turnM); }
  const inLamp = ramp(S.lamp - 0.35, S.lamp, t) * (1 - ramp(S.lampEnd, S.lampEnd + 0.25, t)); lampOn = damp(lampOn, inLamp * (ptr.in || touch ? 1 : 0.6), 5, dt);
  const lx = ptr.in ? ptr.sx : 0.66 + 0.12 * Math.sin(time * 0.6), ly = ptr.in ? ptr.sy : 0.5 + 0.18 * Math.cos(time * 0.47), lw = st.toWorld(lx * W, ly * H, 22); U.uLamp.value.set(lw.x, lw.y, 20, lampOn * 11); U.uKey.value = lerp(1, 0.34, lampOn) * lerp(1, 0.75, nightK) * lerp(1, 0.78, inHero);
  U.uFill.value = inHero * 0.07; U.uFront.value = inHero * 0.42; st.look.floor = lerp(0, -30, inHero); st.look.ground = lerp(lerp(0.62, 0.56, choose), 0.15, inHero) * (1 - nightK) * (t > S.jewel - 0.05 && t < S.back ? ramp(7, 10, st.view.h) : 1); if (t > S.jewel - 0.1 && t < S.back) st.look.aperture = touch ? 0 : (1 - ramp(S.back - 0.45, S.back - 0.05, t)) * 0.032; st.look.cast = ramp(2.5, 11, st.view.h); st.look.glow = 0.09 + lampOn * 0.1;
  st.look.ao = (1 - inHero * 0.35) * (t > S.darkEnd && t < S.back ? ramp(2, 9, st.view.h) : 1); glassU.uGlass.value = t > S.darkEnd - 0.02 && t < S.back - 0.1 ? ramp(S.back - 0.5, S.back - 0.1, t) : 1 - ramp(S.lampEnd - 0.1, S.lampEnd + 0.5, t) * (1 - ramp(S.close, S.closed, t)) * 0.4;
  if (t > S.lamp - 0.3 && t < S.lampEnd + 0.1) glassU.uGlass.value = 0.25;
  if (inHero > 0) glassU.uGlass.value = lerp(1, 0.38, inHero);
  pupil.visible = t > S.darkEnd && st.view.h < 2; pupil.position.set(0, 0, 8 + 3.305); (pupil.material as THREE.ShaderMaterial).uniforms.a.value = 1 - ramp(0.5, 1.5, st.view.h);

  // The dial.
  const cut = t > S.balanceEnd - 0.2 && t < S.cutEnd + 0.1 ? ramp(S.cut, S.cutEnd, t) : 1; dialU.uCut.value = cut; dialU.uInk.value = t > S.balanceEnd - 0.2 && t < S.heatEnd ? ramp(S.heatEnd - 0.12, S.heatEnd, t) : 1;
  const warm = t > S.balanceEnd - 0.2 && t < S.heatEnd + 0.02 ? lerp(180, 304, part(S.heat, S.heatEnd - 0.1, t)) : t < S.balanceEnd - 0.2 ? 304 : chosen; heat = t > S.heatEnd + 0.02 || t < S.balanceEnd - 0.2 ? damp(heat, warm, 10, dt) : warm; dialU.uHeat.value = heat; dialU.uFall.value = t > S.heat && t < S.heatEnd ? 34 : 34;
  const pale = clamp((temperL(heat) - 0.30) / 0.14); handLook.value.set(lerp(tone.bright[0], tone.blue[0] * 0.7, pale), lerp(tone.bright[1], tone.blue[1] * 0.7, pale), lerp(tone.bright[2], tone.blue[2] * 0.8, pale)); if (Math.round(heat) !== shownHeat) { shownHeat = Math.round(heat); dial.text(heat); const deg = $('[data-deg]'); deg.textContent = String(t < S.heat + 0.02 ? 20 : Math.round(lerp(20, 304, part(180, 304, heat)))); $('.hue b').textContent = heat < 196 ? 'bare steel' : temperName(heat); }

  // Night. It stays behind the canvas until the hole it is seen through has closed.
  if (t > S.flown - 0.35 && (t < S.jewel || (t < S.back && st.view.h < 7))) { const u = smoother(part(S.flown - 0.3, S.dark - 0.05, t)), y = (H / 2) * (1 - u); night.style.visibility = 'visible'; night.style.clipPath = u >= 1 ? 'none' : `inset(${Math.max(0, y - 1)}px 0)`; } else if (night.style.visibility !== 'hidden') night.style.visibility = 'hidden';
  const glo = t < 1.4 && hero.fade < 1 ? hero.fade.toFixed(3) : t <= S.darkEnd - 0.12 || t >= S.jewel ? '1' : t >= S.darkEnd ? '0' : String(1 - ramp(S.darkEnd - 0.12, S.darkEnd - 0.02, t)); if (gl.style.opacity !== glo) gl.style.opacity = glo;
  const bv = t > S.flown && t < S.darkEnd ? 'visible' : 'hidden'; if (birdBox.style.visibility !== bv) birdBox.style.visibility = bv;
  st.draw();

  // The line.
  const b = bends(t); track.ink = nightK > 0.5 ? '226,234,220' : '13,23,18'; track.draw(b.b, t > S.dark - 0.05 && t < S.darkEnd ? (bird.u * 59.9 + 30) % 60 : clock.seconds, { mark: b.mark, quiet: t > S.rays - 0.2 && t < S.fly + 0.12 ? cutOne.getBoundingClientRect() : t > S.fly + 0.4 && t < S.flown ? cutTwo.getBoundingClientRect() : null }); if (t > S.fly && t < S.dark) wedge(t);
  if (t > S.flown && t < S.jewel) { const k = ramp(S.dark - 0.06, S.dark + 0.25, t) * (1 - ramp(S.darkEnd - 0.2, S.darkEnd - 0.02, t)); bird.step(dt, part(S.dark, S.darkEnd, t), ptr.in ? clamp((ptr.x - 0.05) / 0.9) : null, k); const v = bird.u.toFixed(2); if (stamp.textContent !== v) stamp.textContent = v; }
  pointAt(t, dt);
  const p2 = clock.text(), bs = timeB; for (let i = 0; i < 3; i++) if (bs[i].textContent !== p2[i]) bs[i].textContent = p2[i]; timeEl.classList.toggle('held', clock.held);
  if (inEsc) phases();
}
/** The balance as the eye gets it: sharp where it turns back, a haze where it runs. */
const im = new THREE.Matrix4(), bal = byId.get('balance')!, weights = parts.filter((p) => p.id.startsWith('weight-')); let wasPhase = 0;
function swing(t: number, dt: number) {
  const live = (t < S.whole - 0.4) || (t > S.jewel - 0.1 && t < S.lampEnd + 0.05) || (t > S.gather && t < S.disc && poses.clear < 0.99), on = live && bal.group.visible; blur.arms.visible = blur.weights.visible = on; bal.meshes[1].visible = !on; for (const w of weights) if (on) w.group.visible = false;
  const ph = (clock.scrub !== null && t > S.knollEnd ? clock.scrub : clock.beats), span = clamp(ph - wasPhase, 0, 0.16); wasPhase = ph; if (!on) return; void dt;
  for (const m of [blur.arms, blur.weights]) { m.position.copy(bal.group.position); m.quaternion.copy(bal.group.quaternion); m.scale.copy(bal.group.scale); m.updateMatrixWorld(); }
  const a0 = clock.amp * Math.sin(ph * Math.PI); for (let i = 0; i < GHOSTS; i++) { const b = ph - (span * i) / GHOSTS, a = clock.amp * Math.sin(b * Math.PI); im.makeRotationZ((-(a - a0) * Math.PI) / 180); blur.arms.setMatrixAt(i, im); blur.weights.setMatrixAt(i, im); } blur.arms.instanceMatrix.needsUpdate = blur.weights.instanceMatrix.needsUpdate = true;
}
const cutOne = $('.cut.one'), cutTwo = $('.cut.two');
const timeEl = $('.time'), timeB = $$('.time b'), phaseLi = $$('.phase li');
const temperL = (t: number) => { const c = temper(t - 10); return (c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15) / 255; };
/** The scroll through two beats, slow where something happens. */
function smootherBeat(u: number) { const one = (x: number) => { const r = 0.0296; return x < 0.22 ? lerp(0.5, 1 - r, x / 0.22) - 0.5 : x < 0.9 ? lerp(1 - r, 1 + r, (x - 0.22) / 0.68) - 0.5 : lerp(1 + r, 1.5, (x - 0.9) / 0.1) - 0.5; }; return u < 0.5 ? one(u * 2) : 1 + one(u * 2 - 1); }
function phases() { const b = clock.scrub! , n = Math.round(b), phi = 280 * Math.sin(b * Math.PI) * (n % 2 === 0 ? 1 : -1), x = Math.abs(b - n) < 0.25 ? clamp((phi + 26) / 52) : b > n ? 1 : 0, k = x <= 0 || x >= 1 ? 0 : x < 0.18 ? 1 : x < 0.84 ? 2 : 3; if (k !== phaseWas) { if (k) sound.stage(k); phaseWas = k; } phaseLi.forEach((l, i) => l.classList.toggle('on', i === k)); }
let phaseWas = 0;
/** The minute, opened: its two sides and the sixty cuts between them. */
function wedge(t: number) {
  const g = $<HTMLCanvasElement>('.track').getContext('2d')!, d = Math.min(devicePixelRatio, 2), u = ramp(S.fly + 0.1, S.flown, t), v = ramp(S.fly + 0.5, S.flown - 0.1, t), al = 1 - ramp(S.flown + 0.1, S.dark - 0.04, t); g.setTransform(d, 0, 0, d, 0, 0); if (al <= 0) return; g.lineWidth = 1;
  for (let i = -30; i <= 30; i++) { const y = H / 2 + (i / 30) * lerp(0.02, 0.62, u) * H, big = Math.abs(i) === 30 || i === 0; g.strokeStyle = `rgba(13,23,18,${(big ? 0.75 : 0.34) * v * al})`; g.beginPath(); g.moveTo(lerp(W * 1.1, -10, clamp(v * 1.4 - Math.abs(i) * 0.01)), y); g.lineTo(W, y); g.stroke(); }
  if (t < S.flown) { const r = cutTwo.getBoundingClientRect(); g.save(); g.globalCompositeOperation = 'destination-out'; g.filter = 'blur(26px)'; g.fillStyle = 'rgba(0,0,0,.95)'; g.fillRect(r.left - 24, r.top - 14, r.width + 60, r.height + 28); g.restore(); }
}
const lampNote = { k: '', on: 0 };
function pointAt(t: number, dt: number) {
  const inLamp = t > S.lamp - 0.2 && t < S.lampEnd + 0.06 && ptr.in; const w = inLamp ? st.toWorld(ptr.x * W, ptr.y * H, 11) : null, f = w ? finishAt(w.x, w.y) : null; if (f && f[0] !== lampNote.k) { lampNote.k = f[0]; $('b', note).textContent = f[0]; $('span', note).textContent = f[1]; } note.classList.toggle('on', !!f);
  const inParts = t > S.knoll - 0.08 && t < S.knollEnd + 0.04; let hit: string | null = null; if (inParts && (ptr.in || ptr.down)) { const p = st.toWorld(ptr.x * W, ptr.y * H, 0); let best = 1e9; for (const x of parts) { const s = poses.slots.get(x.id); if (!s) continue; const dx = Math.max(0, Math.abs(p.x - s[0]) - x.box.w / 2), dy = Math.max(0, Math.abs(p.y - s[1]) - x.box.h / 2), dd = Math.hypot(dx, dy) + (dx + dy === 0 ? 0 : 0.5) + x.box.w * x.box.h * 0.0006; if (Math.hypot(dx, dy) < 1.6 && dd < best) { best = dd; hit = x.id; } } }
  if (hit !== lifted) { lifted = hit; if (hit) nameEl.textContent = byId.get(hit)!.name; } nameEl.classList.toggle('on', !!hit); if (hit) nameEl.style.transform = `translate(${clamp(ptr.x * W + 16, 8, W - nameEl.offsetWidth - 8)}px, ${ptr.y * H + 20}px)`;
  for (const x of parts) { const k = damp(lift.get(x.id) ?? 0, x.id === hit ? 1 : 0, x.id === hit ? 16 : 7, dt); if (k > 0.002) { lift.set(x.id, k); if (inParts) { x.group.position.z += k * 7; x.group.rotateX(-k * 0.16); } } else lift.delete(x.id); }
}

const worn_ = $('.worn'), end_ = $('.end');
/* ---------- The foot of the page: how long you stayed, on the tape of a timing machine. ---------- */
const ringC = $<HTMLCanvasElement>('.ring'), ringT = new Track(ringC), tests = new Tests(clock); ringT.ink = '226,234,220'; let ringW = 0, ringH = 0; const face = $('.face'), faceB = $('.face b'), faceS = $('.face span');
const stay = $('[data-stay]'), beatsEl = $('[data-beats]'); let wasStay = '';
function foot(dt: number) {
  tests.step(dt); const s = Math.floor((performance.now() - clock.arrived) / 1000), m = Math.floor(s / 60), r = s % 60, t = [m ? `${m} minute${m > 1 ? 's' : ''}` : '', r || !m ? `${r} second${r === 1 ? '' : 's'}` : ''].filter(Boolean).join(' '); if (t !== wasStay) { wasStay = t; stay.textContent = t; } const b = clock.heard.toLocaleString('en-US'); if (beatsEl.textContent !== b) beatsEl.textContent = b;
  const box = end_.getBoundingClientRect(); if (box.top > innerHeight) return; if (box.width !== ringW || box.height !== ringH) { ringW = box.width; ringH = box.height; ringT.size(ringW, ringH); }
  // The line the page began with comes up, closes, and is a clock.
  const u = smoother(part(innerHeight * 0.9, innerHeight - box.height * 0.96, box.top)), R = tall ? ringW * 0.27 : Math.min(ringH * 0.235, ringW * 0.15), cx = tall ? ringW * 0.5 : ringW - 40 - R * 1.12, cy = tall ? face.offsetTop + face.offsetHeight / 2 : ringH * 0.645; ringT.draw(mix(bend(ringW / 2, ringH - 20, ringW, 0, 0, 11, 0.4), ringAt(cx, cy, R, 0, R * 0.1), u), clock.seconds, { mark: 1 });
  if (!tall) { face.style.left = `${cx}px`; face.style.top = `${cy}px`; } else face.style.left = face.style.top = ''; face.style.opacity = String(ramp(0.8, 1, u)); const c = clock.text(), tx = `${c[0]}:${c[1]}`; if (faceB.textContent !== tx) faceB.textContent = tx; if (faceS.textContent !== c[2]) faceS.textContent = c[2];
}

/* ---------- Size and loop. ---------- */
function resize() { W = innerWidth; H = pin.clientHeight || innerHeight; tall = W / H < 0.85; st.size(W, H); track.size(W, H); bird.size(W, H); poses.arrange(W / H); plan(); place_(); const l = $('.lede').getBoundingClientRect(), top = pin.getBoundingClientRect().top; hero.calm = [1 - (h1.offsetTop + h1.offsetHeight * 0.92) / H, 1 - (l.top - top) / H]; }
let pinned = 0, lastY = scrollY; function place_() { if (Math.abs(scrollY - lastY) > 6) { bar.classList.toggle('quiet', scrollY > lastY && scrollY > H * 0.4); lastY = scrollY; } if (ptr.in && ptr.y * H < 56) bar.classList.remove('quiet'); const y = scrollY - stageEl.offsetTop; T = clamp(y / H, 0, S.end + 1); pinned = y / H; }
function marks() {
  for (const [el, a, b] of scenes) el.classList.toggle('on', T >= a && T < b); const d = dark(T) && pinned < S.end + 0.9; root.classList.toggle('on-dark', d || pinned > S.end + 0.96 && footerDark());
  const at = pinned > S.end + 0.9 ? '' : T > S.closed - 0.3 ? 'watches' : T > S.balanceEnd + 0.4 ? 'dial' : T > S.knollEnd + 0.3 ? 'force' : T > S.lampEnd + 0.3 && T < S.knollEnd + 0.3 ? 'parts' : T > S.rays - 0.3 && T < S.jewel ? 'second' : ''; for (const a of nav) { if (a.hash === `#${at}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
  const past = pinned > S.end + 0.94; bar.classList.toggle('solid', past && !footerDark()); bar.classList.toggle('sheet', !past && T > S.whole + 0.2);
}
const footerDark = () => [worn_, end_].some((x) => { const r = x.getBoundingClientRect(); return r.top < 40 && r.bottom > 40; });
const seen = new IntersectionObserver((es) => es.forEach((x) => x.target.classList.toggle('in', x.isIntersecting || x.target.classList.contains('in'))), { threshold: 0.18 }); $$('[data-view]').forEach((x) => seen.observe(x));
let last = performance.now(), count = 0, late = 0, rest = 150; const manual = q.has('manual');
function loop(now: number) {
  requestAnimationFrame(loop); if (manual) return; const dt = Math.min(0.05, (now - last) / 1000), real = now - last; last = now; lenis?.raf(now); place_(); marks(); if (pinned < S.end + 1.02) { frame(dt); adapt(real); } else { clock.step(dt); foot(dt); const p = clock.text(); for (let i = 0; i < 3; i++) if (timeB[i].textContent !== p[i]) timeB[i].textContent = p[i]; }
}
/** If many frames come late, the picture gets a little coarser. It never changes back, so it cannot go to and fro. */
function adapt(ms: number) { if (ms > 90 || document.hidden) { rest = 60; count = late = 0; return; } if (rest-- > 0) return; count++; if (ms > 20.5) late++; if (count >= 48) { if (late > 15) { st.coarser(); rest = 50; } count = late = 0; } }
addEventListener('resize', resize); resize();
const at0 = q.get('at'); if (at0) { scrollTo(stageEl.offsetTop + +at0 * H, true); window.scrollTo(0, stageEl.offsetTop + +at0 * H); } else if (location.hash.length > 1) go(location.hash.slice(1), false);
place_(); marks(); clock.step(0.016); await Promise.race([st.warm().then(() => dial.prepare(st.r)), new Promise((r) => setTimeout(r, 5000))]); frame(0.016); requestAnimationFrame((n) => { last = n; root.classList.add('open'); loop(n); });
if (q.has('debug')) Object.assign(window, { chronos: { ...state, st, clock, poses, S, parts, U, shop, hero, THREE, step: (dt = 0.016) => { place_(); marks(); if (pinned < S.end + 1.02) frame(dt); else { clock.step(dt); foot(dt); } }, set: (t: number) => { window.scrollTo(0, stageEl.offsetTop + t * H); place_(); }, ptr, wind: (v: number) => { wound = v; }, get T() { return T; }, warm: (v: number) => { chosen = v; } } });
