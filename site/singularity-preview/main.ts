import '../singularity/style.css';
import './style.css';
import Lenis from 'lenis';
import { Stage } from '../singularity/stage';
import { Tex } from '../singularity/gl';
import { $, $$, asset, clamp, damp, hump, lerp, lite, load, part, query, ramp, Spring, still, touch, zoom } from '../singularity/util';
import { Sound } from '../singularity/sound';
import { HERO } from './hero';

/**
 * SINGULARITY in three scenes: the page of equations in the dark, the way through, and the one who is already there.
 * The last two are the full site's own scenes, played from its score; `full(s)` maps this page's screens onto it, with the
 * throat a little more than half as long.
 */
const root = document.documentElement;
let stage: Stage | null = null; try { if (!query.has('plain')) { stage = new Stage($<HTMLCanvasElement>('#gl')); stage.add('hero', HERO); } } catch (e) { console.error(e); }
const lenis = touch || still || !stage ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.85, anchors: false });
const sound = new Sound();
let paper: Tex | null = null;

const seen = new WeakMap<Element, Record<string, string>>();
const css = (el: HTMLElement, p: string, v: string | number) => { const s = String(v); let o = seen.get(el); if (!o) seen.set(el, o = {}); if (o[p] !== s) { o[p] = s; el.style.setProperty(p, s); } };
const fade = (el: HTMLElement, a: number) => { a = Math.round(clamp(a) * 100) / 100; css(el, 'opacity', a); css(el, 'visibility', a < 0.01 ? 'hidden' : 'visible'); };
const say = (el: HTMLElement, a: number, b: number, c: number, d: number, s: number, dy = 26) => { const o = hump(a, b, c, d, s); fade(el, o); if (o > 0) css(el, 'transform', `translate3d(0,${((1 - ramp(a, b, s)) * dy - ramp(c, d, s) * dy).toFixed(1)}px,0)`); };
const E = Object.fromEntries(['title', 'deck', 'e1', 'e2', 'f1h', 'f2'].map((k) => [k, $(`.x.${k}`)])) as Record<string, HTMLElement>;
const bar = $('.bar'), dot = $('.rule i');

/* ---------- the hand */
const hand = { x: innerWidth * 0.6, y: innerHeight * 0.45, moved: false, down: false }; const H = { x: new Spring(hand.x), y: new Spring(hand.y) }, lamp = new Spring(), incl = new Spring(0.2), roll = new Spring(0), steer = { x: new Spring(), y: new Spring() }, lean = new Spring();
let brushAt: [number, number] | null = null, figBox = { x: 0, y: 0, w: 1, h: 1, on: false };
addEventListener('pointermove', (e) => { hand.x = e.clientX; hand.y = e.clientY; hand.moved = true; if (e.pointerType !== 'touch' || hand.down) paint(e.clientX, e.clientY); }, { passive: true });
addEventListener('pointerdown', (e) => { hand.down = true; hand.x = e.clientX; hand.y = e.clientY; hand.moved = true; paint(e.clientX, e.clientY, 1); }, { passive: true });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { hand.down = false; brushAt = null; }, { passive: true });
function paint(x: number, y: number, press = 0) {
  if (!stage || !figBox.on) { brushAt = null; return; } const u = (x - figBox.x) / figBox.w + 0.5, v = (y - figBox.y) / figBox.h + 0.5; if (u < -0.1 || u > 1.1 || v < -0.05 || v > 1.05) { brushAt = null; return; }
  const [pu, pv] = brushAt ?? [u, v], n = Math.min(10, 1 + Math.floor(Math.hypot((u - pu) * 144, (v - pv) * 192) / 6)); for (let i = 1; i <= n; i++) stage.brush(lerp(pu, u, i / n), lerp(pv, v, i / n), press ? 34 : 16, press ? 0.9 : 0.5); brushAt = [u, v];
}

/* ---------- the score, in this page's screens */
const LEN0 = 7.55; let vh = innerHeight, vw = innerWidth, LEN = LEN0;
const measure = () => { vh = stage?.h || innerHeight; vw = innerWidth; LEN = (root.scrollHeight - innerHeight) / innerHeight; fit(); };
const toS = (y: number) => y / innerHeight / LEN * LEN0, toY = (s: number) => s / LEN0 * LEN * innerHeight;
/** This page's screens on the full site's score: the dark until 1.5, the throat (12.1 to 16.95 there) by 4.6, then the other side as it was. */
const full = (s: number) => s < 1.5 ? 10.6 + s : s < 4.6 ? 12.1 + (s - 1.5) * (4.85 / 3.1) : 16.95 + (s - 4.6);
const Z_END = 46, along = (s0: number) => { const a = part(12.35, 16.75, s0); return Z_END * (0.12 * a + 0.88 * a * a * (1.5 - 0.5 * a)); };
let drift = 0, vel = 0, dopp = 0, lastS = 0, shown = '', born = -1;

/** The title is as wide as the page allows. */
function fit() { const t = E.title; t.style.fontSize = '100px'; const w = t.offsetWidth; const m = Math.min(44, Math.max(20, vw * 0.026)); t.style.fontSize = `${(100 * (vw - m * 2) / w).toFixed(2)}px`; }

function play(s: number, dt: number) {
  const st = stage!, tall = vw < vh, t = st.time, live = hand.moved && !touch, s0 = full(s); let scene = '';
  H.x.step(live || hand.down ? hand.x : vw * (0.5 + 0.24 * Math.sin(t * 0.43)), 7, dt); H.y.step(live || hand.down ? hand.y : vh * (0.44 + 0.14 * Math.sin(t * 0.61)), 7, dt); const hx = H.x.x / vw - 0.5, hy = H.y.x / vh - 0.5;

  /* 1. The page of equations, in the dark. The hand is the light. */
  if (s0 < 12.2 && paper) {
    if (born < 0) born = t; lamp.step(1, 1.4, dt); lean.step(live ? hx : 0, 2.4, dt);
    const hatch = ramp(0.55, 1.35, s), come = ramp(0, 1.1, s), r = vh * (tall ? 0.3 : 0.37) * zoom(1, 1.18, come), py = vh * lerp(tall ? 0.4 : 0.41, 0.5, ramp(0.15, 1.0, s));
    scene = 'hero'; st.draw('hero', { uHand: st.at(H.x.x, H.y.x), uLamp: lamp.x, uHatch: hatch, uFade: 1, uPaper: st.at(vw * 0.5 + r * 0.2 - lean.x * 16, py), uPaperS: r * st.px, uPaperA: ramp(0, 1.6, t - born), tPaper: paper }, { uGlow: lite() ? 0 : 0.09 * (1 - hatch), uFlat: hatch * hatch, uVig: 1.1 * (1 - hatch) });
  } else lamp.x = s0 < 12.2 ? 0 : 1;
  fade(E.deck, 1 - ramp(0.08, 0.4, s));
  const pull = ramp(0.35, 1.2, s); fade(E.title, 1 - ramp(0.75, 1.2, s)); if (s < 1.3) css(E.title, 'transform', `translate3d(${(-lean.x * 10).toFixed(1)}px,${(-pull * vh * 0.22).toFixed(1)}px,0) scale(${(1 - 0.06 * pull).toFixed(3)},${zoom(1, 22, pull * pull).toFixed(3)})`);

  /* 3. The other side is drawn first, because the throat looks out on it. (The full site's sixth scene.) */
  let sheet = false;
  if (s0 > 14.2) {
    const come = ramp(15.6, 17.4, s0), fh = zoom(vh * (tall ? 0.5 : 0.62), vh * (tall ? 0.84 : 1.04), come) * (1 + 0.07 * ramp(17.8, 20.2, s0)), fy = lerp(vh * 0.53, vh * (tall ? 0.46 : 0.58), come), fxx = vw * 0.5 + hx * -10;
    figBox = { x: fxx, y: fy, w: fh * 0.75, h: fh, on: s0 > 16.7 }; if (figBox.on) st.heal(dt);
    const hcx = fxx - fh * 0.75 * 0.003, hcy = fy - fh * 0.372; incl.step(0.22 + clamp(-hy * 1.1, -0.2, 0.7), 4, dt); roll.step(clamp((H.x.x - hcx) / vw, -0.5, 0.5) * -0.95, 4, dt);
    const which = s0 < 18.55 ? 'a' : 'b'; st.say(which, which === 'a' ? (tall ? [['someone', 0.24, 0.94], ['is already', 0.6, 0.94], ['here', 0.9, 0.7]] : [['someone is', 0.43, 0.97], ['already here', 0.885, 0.97]]) : tall ? [['look', 0.3, 0.9], ['at the', 0.6, 0.8], ['rest', 0.86, 0.9]] : [['look at', 0.55, 0.8], ['the rest', 0.96, 0.9]]);
    const ty = which === 'a' ? ramp(15.8, 16.6, s0) * (1 - ramp(17.7, 18.1, s0)) : ramp(19.0, 19.5, s0);
    if (s0 > 14.6) { st.sheet({ x: fxx, y: fy, h: fh, type: ty, halo: 0.95 * ramp(15.8, 17, s0), all: ramp(18.45, 19.6, s0) * 0.95, alpha: 1, bend: 1, hx: hcx, hy: hcy }, null, incl.x, roll.x); sheet = true; }
  } else figBox.on = false;

  /* 2. Through. (The full site's fifth scene, shortened.) */
  if (s0 >= 12.2 && s0 < 16.95) {
    const open = zoom(0.02, 2.6, ramp(12.15, 13.3, s0)) * ramp(12.12, 12.4, s0), amt = ramp(12.3, 13.2, s0) * (1 - ramp(16.0, 16.7, s0)); drift += still ? 0 : dt * (0.55 + Math.abs(vel) * 0.35) * amt;
    steer.x.step(live ? hx : 0, 2.6, dt); steer.y.step(live ? -hy : 0, 2.6, dt); const z = along(s0); scene = 'tunnel';
    st.tunnel({ z, end: Z_END, drift, open, vel: clamp(0.25 * amt + vel * 0.4, -1, 1), fov: lerp(0.95, 1.15, amt) + Math.min(Math.abs(vel) * 0.09, 0.2), roll: amt * (Math.sin(z * 0.16 + drift * 0.12) * 0.5) - steer.x.x * 0.5, veil: 1, steer: [steer.x.x * amt, steer.y.x * amt] });
  }
  say(E.e1, 1.3, 1.55, 2.2, 2.45, s); say(E.e2, 1.5, 1.75, 2.25, 2.5, s); sound.wind(s0 > 12.2 && s0 < 16.9 ? hump(12.3, 13, 15.9, 16.8, s0) * (0.45 + Math.min(Math.abs(vel), 1) * 0.55) : 0);

  if (s0 >= 16.95 && sheet) { scene = 'sheet'; st.showSheet(); }
  say(E.f1h, 17.95, 18.2, 18.9, 19.1, s0, 0); say(E.f2, 18.0, 18.3, 18.95, 19.2, s0);
  if (!scene && shown) st.black(); shown = scene;
}

/* ---------- what can be pressed */
const jump = (y: number) => { lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y); };
$('.mark').addEventListener('click', (e) => { e.preventDefault(); const v = $('.veil'); v.style.transitionDuration = '.4s'; v.style.opacity = '1'; setTimeout(() => { jump(0); hand.moved = false; setTimeout(() => { v.style.transitionDuration = ''; v.style.opacity = ''; }, 60); }, 420); });
$('.sound').addEventListener('click', (e) => { const on = sound.toggle(); (e.currentTarget as Element).setAttribute('aria-pressed', String(on)); });

/* ---------- the clock */
let prevT = 0, late = 0, warm = 0; const manual = query.has('manual');
function tick(time: number) {
  if (!manual) requestAnimationFrame(tick); const dt = Math.min((time - prevT) / 1000 || 0.016, 0.05); prevT = time; lenis?.raf(time); run(dt);
  if (document.hasFocus() && ++warm > 90) { late = dt > 0.024 ? late + 1 : Math.max(0, late - 0.5); if (late > 40) { stage?.coarser(); late = 0; warm = 0; } }
}
function run(dt: number) {
  const s = toS(scrollY); vel = damp(vel, (s - lastS) / Math.max(dt, 0.004), 8, dt); if (Math.abs(s - lastS) > 1) vel = 0; lastS = s; if (stage && !still) stage.time += dt;
  dopp = damp(dopp, clamp(vel / 2, -1, 1), 6, dt); css(dot, 'transform', `translate3d(0,${(s / LEN0 * vh * 0.6).toFixed(1)}px,0) scale(1,${(1 + Math.abs(dopp) * 3).toFixed(2)})`); css(dot, 'background-color', dopp > 0.04 ? `color-mix(in oklab,var(--teal) ${Math.round(dopp * 100)}%,#fff)` : dopp < -0.04 ? `color-mix(in oklab,var(--coral) ${Math.round(-dopp * 100)}%,#fff)` : '#fff');
  if (s < 0.2 || vel < -0.15) bar.classList.remove('away'); else if (vel > 0.15) bar.classList.add('away');
  if (stage) play(s, dt);
}
let rs = 0; addEventListener('resize', () => { clearTimeout(rs); rs = window.setTimeout(() => { if (touch && innerWidth === vw) return; stage?.resize(); measure(); }, 120); });
const plain = () => root.classList.add('plain', 'on');
(async () => {
  if (!stage) return plain(); stage.c.canvas.addEventListener('webglcontextlost', () => location.reload()); history.scrollRestoration = 'manual';
  await Promise.all([stage.load(() => measure()), (async () => { paper = stage!.c.texture(await load(asset('paper.webp'))); })(), document.fonts.load('800 100px "Noto Serif Display Variable"', 'SINGULARITY')]);
  await document.fonts.ready; stage.resize(); measure(); const a = query.get('at'); scrollTo(0, a ? toY(+a) : 0); lastS = toS(scrollY);
  /* Run every program once, so that nothing is compiled while it is being watched. */
  const st = stage; st.draw('hero', { uHand: [0, 0], uLamp: 1, uHatch: 0.5, uFade: 1, uPaper: [0, 0], uPaperS: 100, uPaperA: 1, tPaper: paper! }); st.say('a', [['a', 0.5, 0.2]]); st.sheet({ x: vw / 2, y: vh / 2, h: vh, type: 1, halo: 1, all: 1, alpha: 1, bend: 1, hx: 0, hy: 0 }, null, 0.2, 0); st.tunnel({ z: 0, end: 40, drift: 0, open: 2, vel: 0, fov: 1, roll: 0, veil: 1, steer: [0, 0] }); st.showSheet(); st.c.gl.finish(); st.say('');
  if (query.has('debug')) Object.assign(window, { stage, lenis, jumpTo: (v: number) => { jump(toY(v)); }, toS, step: (d = 0.016, n = 1) => { while (n--) run(d); } });
  await Promise.all($$<HTMLImageElement>('main img').map((i) => i.decode().catch(() => {})));
  run(0.016); root.classList.add('on'); if (!manual) requestAnimationFrame(tick);
})().catch((e) => { console.error(e); plain(); });
