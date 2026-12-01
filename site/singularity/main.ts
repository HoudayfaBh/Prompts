import './style.css';
import Lenis from 'lenis';
import { Stage, HoleState } from './stage';
import { $, $$, asset, clamp, damp, hump, lerp, lite, part, query, ramp, Spring, still, touch, zoom } from './util';
import { Sound } from './sound';

const root = document.documentElement, small = lite();
let stage: Stage | null = null; try { if (!query.has('plain')) stage = new Stage($<HTMLCanvasElement>('#gl')); } catch (e) { console.error(e); }
const lenis = touch || still || !stage ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.85, anchors: false });
const sound = new Sound();

/* Writes a style only when it changes. */
const seen = new WeakMap<Element, Record<string, string>>();
const css = (el: HTMLElement, p: string, v: string | number) => { const s = String(v); let o = seen.get(el); if (!o) seen.set(el, o = {}); if (o[p] !== s) { o[p] = s; el.style.setProperty(p, s); } };
const fade = (el: HTMLElement, a: number) => { a = Math.round(clamp(a) * 100) / 100; css(el, 'opacity', a); css(el, 'visibility', a < 0.01 ? 'hidden' : 'visible'); };
const text = (el: Element, s: string) => { if (el.textContent !== s) el.textContent = s; };
const E = Object.fromEntries(['deck', 'infinity', 'b1', 'b2', 'world', 'forever', 'ghosts', 'obs', 'seat', 'man', 'tide', 'c1', 'c2', 'c2h', 'c3', 'd0', 'd1', 'd1b', 'd2', 'd3', 'match', 'e1', 'e2', 'f1h', 'f2', 'f3', 'g2', 'h1', 'h2', 'sit'].map((k) => [k, $(`.x.${k}`)])) as Record<string, HTMLElement>;
const red = $('.man .red'), clA = $('.clock.a'), clB = $('.clock.b'), tau = $('[data-tau]'), tt = $('[data-t]'), gap = $('[data-gap]'), bar = $('.bar'), dot = $('.rule i');
const ghosts = Array.from({ length: small ? 4 : 5 }, () => { const i = new Image(); i.src = asset('faller-red.webp'); i.alt = ''; E.ghosts.append(i); return i; });
/** Words that drift a little as they come and go. */
const say = (el: HTMLElement, a: number, b: number, c: number, d: number, s: number, dy = 26) => { const o = hump(a, b, c, d, s); fade(el, o); if (o > 0) css(el, 'transform', `translate3d(0,${((1 - ramp(a, b, s)) * dy - ramp(c, d, s) * dy).toFixed(1)}px,0)`); };

/* ---------- the hand */
const hand = { x: innerWidth * 0.6, y: innerHeight * 0.45, moved: false, down: false }; const H = { x: new Spring(hand.x), y: new Spring(hand.y) }, off = { x: new Spring(), y: new Spring() }, fan = new Spring(0.28), lamp = new Spring(), incl = new Spring(0.2), roll = new Spring(0), steer = { x: new Spring(), y: new Spring() };
let brushAt: [number, number] | null = null;
const onMove = (e: PointerEvent) => { hand.x = e.clientX; hand.y = e.clientY; hand.moved = true; if (e.pointerType !== 'touch' || hand.down) paint(e.clientX, e.clientY); };
addEventListener('pointermove', onMove, { passive: true }); addEventListener('pointerdown', (e) => { hand.down = true; hand.x = e.clientX; hand.y = e.clientY; hand.moved = true; paint(e.clientX, e.clientY, 1); }, { passive: true }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { hand.down = false; brushAt = null; }, { passive: true });
let figBox = { x: 0, y: 0, w: 1, h: 1, on: false };
function paint(x: number, y: number, press = 0) {
  if (!stage || !figBox.on) { brushAt = null; return; } const u = (x - figBox.x) / figBox.w + 0.5, v = (y - figBox.y) / figBox.h + 0.5; if (u < -0.1 || u > 1.1 || v < -0.05 || v > 1.05) { brushAt = null; return; }
  const [pu, pv] = brushAt ?? [u, v], n = Math.min(10, 1 + Math.floor(Math.hypot((u - pu) * 144, (v - pv) * 192) / 6)); for (let i = 1; i <= n; i++) stage.brush(lerp(pu, u, i / n), lerp(pv, v, i / n), press ? 34 : 16, press ? 0.9 : 0.5); brushAt = [u, v];
}

/* ---------- the clocks, for a fall from rest into a hole of 6.5 billion suns */
const UNIT = 17.79, T = (x: number) => -((2 / 3) * x ** 1.5 + 2 * Math.sqrt(x) + Math.log((Math.sqrt(x) - 1) / (Math.sqrt(x) + 1)));
const span = (h: number) => { const n = (v: number) => Math.round(v).toLocaleString('en-GB').replace(/,/g, ' '); if (h > 8766e6) return 'still counting'; if (h > 8766 * 2) return `${n(h / 8766)} years`; if (h > 24 * 99) return `${n(h / 24)} days`; const d = Math.floor(h / 24); return `${d} d ${String(Math.floor(h % 24)).padStart(2, '0')} h`; };

/* ---------- the score. Everything is a function of s, in screens scrolled. */
let vh = innerHeight, vw = innerWidth, LEN = 25.5; const measure = () => { vh = stage?.h || innerHeight; vw = innerWidth; LEN = (root.scrollHeight - innerHeight) / innerHeight; };
/** The score is written for 25.5 screens; a shorter track plays the same score faster. */
const toS = (y: number) => y / innerHeight / LEN * 25.5, toY = (s: number) => s / 25.5 * LEN * innerHeight;
const hs: HoleState = { c: [0, 0], view: 10, incl: 0.15, roll: -0.3, pull: 0, title: 1, gain: 1.45, lens: 5, star: 0.8, fade: 1 };
let scene = '', shown = '', drift = 0, vel = 0, dopp = 0, lastS = 0, mothT = 0;
const Z_END = 46;
/** How far along the throat: slow at the mouth, then a long even run, then out into the light. */
const along = (s: number) => { const a = part(12.35, 16.75, s); return Z_END * (0.12 * a + 0.88 * a * a * (1.5 - 0.5 * a)); };

function play(s: number, dt: number) {
  const st = stage!, tall = vw < vh; scene = ''; const t = st.time, live = hand.moved && !touch;
  H.x.step(live || hand.down ? hand.x : vw * (0.5 + 0.22 * Math.sin(t * 0.5)), 7, dt); H.y.step(live || hand.down ? hand.y : vh * (0.48 + 0.16 * Math.sin(t * 0.73)), 7, dt); const hx = H.x.x / vw - 0.5, hy = H.y.x / vh - 0.5;

  /* 1. The title, and 2. the one who watches. */
  const rest: [number, number] = [vw * (tall ? 0.5 : 0.53), vh * (tall ? 0.46 : 0.4)], loose = 1 - ramp(0.15, 0.8, s);
  off.x.step(live ? (hand.x - rest[0]) * 0.8 : 0, 3.2, dt); off.y.step(live ? Math.min((hand.y - rest[1]) * 0.8, vh * 0.18) : 0, 3.2, dt);
  if (s < 4.15) {
    const a = ramp(0.2, 1.7, s), z = ramp(3.0, 3.95, s);
    hs.c = [lerp(rest[0] + off.x.x * loose, vw * 0.5 - hx * vw * 0.02, a), lerp(rest[1] + off.y.x * loose, vh * (tall ? 0.4 : 0.44) - hy * vh * 0.02, a)]; hs.view = zoom(zoom(tall ? 21 : 10.5, tall ? 12 : 6.4, a), 0.35, z * z); hs.incl = lerp(0.15, 0.3, a) + (live ? -hy * 0.12 * a : 0); hs.roll = lerp(-0.3, 0.09, a) + (live ? hx * 0.1 * a : 0);
    hs.pull = ramp(0.2, 1.5, s); hs.title = 1 - ramp(1.15, 1.55, s); hs.lens = lerp(5, 3, a); hs.star = lerp(0.8, 0.5, a); hs.fade = 1 - ramp(3.75, 4.1, s); scene = 'hole'; st.hole(hs);
  }
  fade(E.deck, 1 - ramp(0.12, 0.5, s));
  /* The seat of the chair stays on the T, which is bent by the hole, until the letters go. */
  const tb = st.titleBox, mh = tall ? 76 : Math.min(vh * 0.14, 132), k0 = vh / 2 / hs.view, sx = (tb.seat - hs.c[0]) / k0, sy = (tb.y - hs.c[1]) / k0, sr = Math.hypot(sx, sy) || 1; let lo = sr, hiR = sr + 8; for (let i = 0; i < 18; i++) { const b = (lo + hiR) / 2, u = 1 / b, D = hs.lens * (1 - ramp(4.5, 13, b)); if (b - D * Math.tan(Math.min(2 * u + 2.95 * u * u, 1.35)) < sr) lo = b; else hiR = b; } const bent = lo / sr, w0 = 1 - ramp(0.2, 0.75, s);
  const fx = lerp(tb.seat, hs.c[0] + sx * bent * k0, w0), fy = lerp(tb.y, hs.c[1] + sy * bent * k0, w0) + mh * 0.012;
  const up = ramp(0.25, 1.9, s), big = vh * (tall ? 0.56 : 0.72), oh = zoom(mh, big, up), ox = lerp(fx, vw * 0.5, up), oy = lerp(fy, vh * 1.035, up), lean = ramp(3.35, 3.95, s), ow = oh * 620 / 1311;
  const seat = (el: HTMLElement, o: number, x: number, y: number, h: number, rot = 0) => { fade(el, o); if (o > 0) { const w = h * 620 / 1311; css(el, 'transform', `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${rot.toFixed(2)}deg) translate(${(-w / 2).toFixed(2)}px,${(-h).toFixed(2)}px) scale(${(h / vh).toFixed(5)})`); } };
  seat(E.obs, (stage ? 1 : 0) * (1 - ramp(3.93, 4.02, s)), ox + (live ? -hx * 14 * up : 0), oy, oh * (1 + 0.03 * lean), -lean * 2.5); void ow;
  say(E.infinity, 2.0, 2.5, 3.1, 3.55, s, 0); if (s > 1.9 && s < 3.6) css(E.infinity, 'transform', `translate3d(${(-hx * 26).toFixed(1)}px,0,0) scale(${(1.12 - 0.12 * ramp(1.9, 2.7, s) + ramp(3.0, 3.6, s) * 0.5).toFixed(4)})`);
  say(E.b1, 1.5, 1.85, 3.0, 3.3, s); say(E.b2, 2.3, 2.65, 3.1, 3.4, s);

  /* 3. The fall. */
  const q = part(4.1, 7.5, s), x = 1 + 9 * (1 - ramp(0, 1, q) * 0.5 - q * 0.5) ** 2.6 + 1e-6, out = part(6.75, 7.6, s), gone = ramp(8.45, 9.15, s), gapY = zoom(vh * 1.05, vh * 0.17, ramp(0, 1, part(3.9, 7.5, s))), S = Math.min(gapY / Math.max(x - 1, 0.03), vh * 9), lift = gone * vh * 0.82;
  if (s > 3.9 && s < 9.2) { const cy = vh * 0.4 + gapY + S - lift; if (s >= 4.15) { scene = 'fall'; st.fall({ c: [vw / 2, cy], scale: S, red: ramp(5.9, 7.7, s), night: 1 - ramp(4.1, 4.6, s) }); } css(E.tide, 'clip-path', `circle(${(S - 1).toFixed(0)}px at 50% ${cy.toFixed(0)}px)`); }
  fade(E.tide, s > 8.4 && s < 9.3 ? 1 : 0);
  const fallOn = s > 3.8 && s < 9.25;
  if (fallOn) {
    const spin = still ? 0 : Math.sin(t * 0.3) * 3, slow = Math.sqrt(Math.max(0, 1 - 1 / x)), rise = ramp(3.85, 4.9, s), my = lerp(vh * 0.2, 0, rise), ms = lerp(1.5, 1.12, rise) * lerp(1, 0.6, ramp(4.6, 7.6, s)), mr = -8 + spin * slow + q * 26 + (1 - rise) * 16;
    fade(E.man, ramp(3.93, 4.02, s) * (1 - ramp(8.75, 9.1, s))); css(E.man, 'transform', `translate3d(${(lerp(0, vw * 0.02, rise) + (live ? -hx * 18 * slow : 0)).toFixed(1)}px,${my.toFixed(1)}px,0) rotate(${mr.toFixed(2)}deg) scale(${ms.toFixed(4)})`); css(red, 'opacity', ramp(5.9, 7.7, s).toFixed(2));
    /* the chair comes past the camera */
    const ch = ramp(3.95, 5.5, s), co = ramp(3.91, 3.96, s) * (1 - ramp(5.4, 5.6, s)); seat(E.seat, co, vw * (0.5 + (tall ? -0.5 : -0.3) * ch * ch), vh * (1.035 + 0.75 * ch * ch), big * (1.03 + 1.7 * ch * ch), -2.5 - 64 * ch);
    const hl = ramp(4.0, 6.0, s); fade(E.world, hump(4.05, 4.45, 5.5, 5.95, s)); css(E.world, 'transform', `translate3d(${(vw * (tall ? -0.12 : 0.02) + (live ? -hx * 30 : 0)).toFixed(1)}px,${(vh * (-0.02 - 0.5 * hl * hl)).toFixed(1)}px,0) rotate(${(-14 + hl * 16).toFixed(2)}deg) scale(${(1 + hl * 0.12).toFixed(3)})`);
    /* Chronophotograph: light from every moment of the fall is still on its way. */
    fan.step(live ? clamp(hx * 2.4, -1, 1) : 0.6, 4, dt); const go = ramp(6.3, 7.6, s) * (1 - ramp(8.7, 9.05, s)); fade(E.ghosts, go > 0 ? 1 : 0);
    if (go > 0) ghosts.forEach((g, i) => { const n = (i + 1) / ghosts.length, f = fan.x, sg = ms * (1 - n * 0.16), gx = f * n * vw * (tall ? 0.5 : 0.56), gy = -vh * (0.8 * n * (1 - 0.6 * Math.abs(f)) + 0.03 * n); css(g, 'opacity', (go * 0.95 * (1 - n * 0.72) * ramp(n * 0.6, n * 0.6 + 0.4, go)).toFixed(3)); css(g, 'transform', `translate3d(${(vw * 0.02 + gx).toFixed(1)}px,${gy.toFixed(1)}px,0) rotate(${(mr - n * (60 + 70 * f)).toFixed(1)}deg) scale(${sg.toFixed(3)})`); });
    const fv = ramp(7.15, 7.9, s); fade(E.forever, hump(7.1, 7.7, 8.75, 9.0, s) * 0.9); css(E.forever, 'transform', `translate3d(${(-hx * 22).toFixed(1)}px,${(vh * (tall ? 0.3 : 0.13) + (1 - fv) * vh * 0.3).toFixed(1)}px,0)`);
    const tick = ramp(4.75, 5.05, s) * (1 - ramp(7.35, 7.6, s)); fade(clA, tick); fade(clB, tick); text(tau, span((2 / 3) * (10 ** 1.5 - x ** 1.5) * UNIT)); text(tt, span((T(Math.max(x, 1.000002)) - T(10)) * UNIT + (out > 0 ? UNIT * (Math.exp(out * 21) - 1) : 0)));
  } else for (const e of [E.man, E.seat, E.world, E.ghosts, E.forever, clA, clB]) fade(e, 0);
  say(E.c1, 4.15, 4.4, 4.95, 5.2, s); say(E.c2, 5.9, 6.2, 7.4, 7.65, s); say(E.c2h, 6.5, 6.8, 7.5, 7.7, s, 0); say(E.c3, 7.75, 8.0, 8.4, 8.65, s);

  /* 4. Past the line. The only light is the hand. */
  if (s >= 9.15 && s < 12.2) {
    const mw = vh * (tall ? 0.92 : 1.18) * 1300 / 1958, ex = vw - mw * 0.524 + (tall ? vw * 0.34 : 0), ey = vh * 1.04 - vh * (tall ? 0.92 : 1.18) * 0.323; lamp.step(1, 1.2, dt); scene = 'dark'; st.dark({ hand: [H.x.x, H.y.x], ember: [ex, ey], emberA: hump(10.15, 10.5, 11.0, 11.5, s) * (0.85 + 0.15 * Math.sin(t * 7) * Math.sin(t * 2.3)), lamp: lamp.x * ramp(9.2, 9.7, s), hatch: ramp(11.35, 12.1, s), fade: 1 });
  } else lamp.x = s < 9.15 ? 0 : 1;
  say(E.d1, 9.2, 9.5, 10.0, 10.25, s, 0); say(E.d1b, 9.4, 9.7, 10.0, 10.25, s); say(E.d0, 9.25, 9.5, 11.0, 11.2, s, 0); say(E.d2, 10.45, 10.75, 11.2, 11.45, s); fade(E.match, hump(10.1, 10.5, 11.1, 11.5, s)); if (s > 10 && s < 11.6) css(E.match, 'transform', `translate3d(${(hx * -12).toFixed(1)}px,0,0)`);
  const pull = ramp(11.15, 12.0, s); fade(E.d3, hump(10.65, 10.95, 11.75, 12.0, s)); if (s > 10.6 && s < 12.1) css(E.d3, 'transform', `scale(${(1 - 0.1 * pull).toFixed(3)},${zoom(1, 26, pull * pull).toFixed(3)})`);

  /* 6 and 7 are drawn first, because the throat looks out on them. */
  const inF = s > 14.2 && s < 23.75; let sheet = false;
  if (inF) {
    const come = ramp(15.6, 17.4, s), fh = zoom(vh * (tall ? 0.5 : 0.62), vh * (tall ? 0.84 : 1.04), come) * (1 + 0.07 * ramp(17.8, 20.2, s) + 0.5 * ramp(20.3, 21.4, s)), fy = lerp(vh * 0.53, vh * (tall ? 0.46 : 0.58), come) + vh * (0.06 * ramp(20.3, 20.9, s) + 1.7 * ramp(20.6, 21.7, s)), fxx = vw * 0.5 + hx * -10, fa = s < 21.75 ? 1 : 0;
    figBox = { x: fxx, y: fy, w: fh * 0.75, h: fh, on: s > 16.7 && s < 20.5 }; if (figBox.on) st.heal(dt);
    const hcx = fxx - fh * 0.75 * 0.003, hcy = fy - fh * 0.372; incl.step(0.22 + clamp(-hy * 1.1, -0.2, 0.7), 4, dt); roll.step(clamp((H.x.x - hcx) / vw, -0.5, 0.5) * -0.95, 4, dt);
    const which = s < 18.55 ? 'a' : s < 20.45 ? 'b' : 'c'; st.say(which, which === 'a' ? (tall ? [['someone', 0.24, 0.94], ['is already', 0.6, 0.94], ['here', 0.9, 0.7]] : [['someone is', 0.43, 0.97], ['already here', 0.885, 0.97]]) : which === 'b' ? (tall ? [['look', 0.3, 0.9], ['at the', 0.6, 0.8], ['rest', 0.86, 0.9]] : [['look at', 0.55, 0.8], ['the rest', 0.96, 0.9]]) : tall ? [['nothing is', 0.3, 0.92], ['too small', 0.85, 0.94]] : [['nothing is', 0.285, 0.7], ['too small', 0.885, 0.62]]);
    const ty = which === 'a' ? ramp(15.8, 16.6, s) * (1 - ramp(17.7, 18.1, s)) : which === 'b' ? hump(19.0, 19.5, 20.1, 20.4, s) : ramp(20.9, 21.5, s);
    const em = ramp(20.35, 21.5, s), mw = zoom(vh * 0.05, Math.min(vw * (tall ? 1.16 : 0.62), vh * 1.1), em), flutter = still ? 0 : Math.sin(mothT * 9) * 0.75 * (1 - ramp(21.2, 22.1, s)) + Math.sin(mothT * 1.1) * 0.05; mothT += dt; const mc: [number, number] = [lerp(fxx, vw * 0.5, em) + Math.sin(em * 9) * 26 * (1 - em), lerp(fy - fh * 0.11, vh * 0.5, em)];
    if (em > 0.4) st.marks.update(still ? 0 : dt); const ls = mw * 0.0215;
    if (s > 14.6) { st.sheet({ x: fxx, y: fy, h: fh, type: ty, halo: 0.95 * ramp(15.8, 17, s) * (1 - ramp(20.5, 21.2, s)), all: ramp(18.45, 19.6, s) * 0.95, alpha: fa, bend: 1 - ramp(20.5, 21.0, s), hx: hcx, hy: hcy }, em > 0.001 ? { c: [mc[0], mc[1] + mw * 0.02], scale: ls, draw: ramp(21.0, 22.3, s) * 1.02, line: 0.85 * ramp(21.0, 21.4, s), trails: ramp(21.7, 22.1, s), mothW: mw, mothC: mc, mothA: ramp(20.35, 20.5, s), flap: 0.12 + Math.abs(flutter) * 1.2, tilt: Math.sin(em * 7) * 0.14 * (1 - em), fold: 0.12 } : null, incl.x, roll.x); sheet = true; }
    const gapV = Math.abs(st.marks.starts[0] - st.marks.starts[1]); text(gap, gapV.toFixed(6));
  } else figBox.on = false;

  /* 5. Through. */
  if (s >= 12.2 && s < 16.95) {
    const open = zoom(0.02, 2.6, ramp(12.15, 13.3, s)) * ramp(12.12, 12.4, s), amt = ramp(12.3, 13.2, s) * (1 - ramp(16.0, 16.7, s)); drift += still ? 0 : dt * (0.55 + Math.abs(vel) * 0.35) * amt;
    steer.x.step(live ? hx : 0, 2.6, dt); steer.y.step(live ? -hy : 0, 2.6, dt); const z = along(s); scene = 'tunnel'; st.tunnel({ z, end: Z_END, drift, open, vel: clamp(0.25 * amt + vel * 0.4, -1, 1), fov: lerp(0.95, 1.15, amt) + Math.min(Math.abs(vel) * 0.09, 0.2), roll: amt * (Math.sin(z * 0.16 + drift * 0.12) * 0.5) - steer.x.x * 0.5, veil: 1, steer: [steer.x.x * amt, steer.y.x * amt] });
  }
  say(E.e1, 12.2, 12.45, 12.9, 13.05, s); say(E.e2, 12.5, 12.7, 12.95, 13.1, s); sound.wind(s > 12.2 && s < 16.9 ? hump(12.3, 13, 15.9, 16.8, s) * (0.45 + Math.min(Math.abs(vel), 1) * 0.55) : 0);

  if (s >= 16.95 && s < 22.6 && sheet) { scene = 'sheet'; st.showSheet(); }
  say(E.f1h, 17.95, 18.2, 18.9, 19.1, s, 0); say(E.f2, 18.0, 18.3, 18.95, 19.2, s); say(E.f3, 19.2, 19.45, 20.1, 20.4, s); say(E.g2, 21.75, 22.0, 22.4, 22.65, s);

  /* 8. The page is torn along the body of the moth. The chair is yours. */
  if (s >= 22.6) {
    const p = part(22.6, 25.5, s), tear = part(22.65, 23.75, s); lx.step(live ? hx : 0, 2, dt); ly.step(live ? hy : 0, 2, dt); const h = lerp(tall ? 0.2 : 0.3, tall ? 0.25 : 0.39, ramp(0.1, 1, p));
    scene = 'trails'; st.trails({ pole: [lx.x * 0.06, lerp(0.5, 0.6, p) - ly.x * 0.04], hor: 0.36, open: (0.55 + 0.45 * ramp(22.6, 23.4, s)) * (1 - leave), chairH: h, chairY: 0.285, gone: ramp(24.1, 24.75, s), tear: tear < 1 && sheet ? tear : -1 });
  }
  say(E.h1, 23.45, 23.7, 24.05, 24.3, s); fade(E.h2, ramp(24.55, 24.85, s) * (1 - leave * 3)); fade(E.sit, ramp(25.0, 25.25, s) * (1 - leave * 3)); E.sit.style.pointerEvents = s > 25.1 && !leave ? 'auto' : 'none';
  if (!scene && shown) st.black(); shown = scene;
}
const lx = new Spring(), ly = new Spring(); let leave = 0;

/* ---------- what can be pressed */
addEventListener('click', (e) => { if (!stage || (e.target as Element).closest('button,a,dialog')) return; const s = toS(scrollY); if (s > 21.5 && s < 22.65) { const mw = Math.min(vw * (vw < vh ? 1.16 : 0.62), vh * 1.1); stage.marks.begin(stage.marks.pick(e.clientX, -e.clientY, [vw * 0.5, -(vh * 0.5 + mw * 0.02)], mw * 0.0215)); sound.press(); } });
const jump = (y: number) => { lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y); };
/** Sitting down is the beginning again. */
E.sit.addEventListener('click', () => { if (leave) return; const t0 = performance.now(); lenis?.stop(); sound.press(); const f = (t: number) => { leave = clamp((t - t0) / 1500); if (leave < 1) return void requestAnimationFrame(f); const v = $('.veil'); v.style.transition = 'none'; v.style.opacity = '1'; jump(0); lenis?.start(); hand.moved = false; requestAnimationFrame(() => requestAnimationFrame(() => { leave = 0; v.style.transition = ''; v.style.opacity = ''; })); }; requestAnimationFrame(f); });
$('.mark').addEventListener('click', (e) => { e.preventDefault(); const v = $('.veil'); v.style.transitionDuration = '.4s'; v.style.opacity = '1'; setTimeout(() => { jump(0); setTimeout(() => { v.style.transitionDuration = ''; v.style.opacity = ''; }, 60); }, 420); });
const dlg = $<HTMLDialogElement>('.notes'); $('.open').addEventListener('click', () => { dlg.showModal(); lenis?.stop(); }); $('.shut').addEventListener('click', () => dlg.close()); dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); dlg.addEventListener('close', () => lenis?.start());
$('.sound').addEventListener('click', (e) => { const on = sound.toggle(); (e.currentTarget as Element).setAttribute('aria-pressed', String(on)); });

/* ---------- the clock */
let prevT = 0, late = 0, warm = 0; const manual = query.has('manual');
function tick(t: number) {
  if (!manual) requestAnimationFrame(tick); const dt = Math.min((t - prevT) / 1000 || 0.016, 0.05); prevT = t; lenis?.raf(t); run(dt);
  if (document.hasFocus() && ++warm > 90) { late = dt > 0.024 ? late + 1 : Math.max(0, late - 0.5); if (late > 40) { stage?.coarser(); late = 0; warm = 0; } }
}
function run(dt: number) {
  const s = toS(scrollY); vel = damp(vel, (s - lastS) / Math.max(dt, 0.004), 8, dt); if (Math.abs(s - lastS) > 1) vel = 0; lastS = s; if (stage && !still) stage.time += dt;
  dopp = damp(dopp, clamp(vel / 2, -1, 1), 6, dt); css(dot, 'transform', `translate3d(0,${(s / 25.5 * vh * 0.6).toFixed(1)}px,0) scale(1,${(1 + Math.abs(dopp) * 3).toFixed(2)})`); css(dot, 'background-color', dopp > 0.04 ? `color-mix(in oklab,var(--teal) ${Math.round(dopp * 100)}%,#fff)` : dopp < -0.04 ? `color-mix(in oklab,var(--coral) ${Math.round(-dopp * 100)}%,#fff)` : '#fff');
  if (s < 0.2 || vel < -0.15) bar.classList.remove('away'); else if (vel > 0.15) bar.classList.add('away');
  if (stage) play(s, dt);
}
let rs = 0; addEventListener('resize', () => { clearTimeout(rs); rs = window.setTimeout(() => { if (touch && innerWidth === vw) return; stage?.resize(); measure(); }, 120); });
const plain = () => root.classList.add('plain', 'on');
(async () => {
  if (!stage) return plain(); stage.c.canvas.addEventListener('webglcontextlost', () => location.reload()); history.scrollRestoration = 'manual';
  await stage.load(() => measure()); await document.fonts.ready; stage.resize(); measure(); const a = query.get('at'); if (a) scrollTo(0, toY(+a)); else scrollTo(0, 0); lastS = toS(scrollY);
  await Promise.all($$<HTMLImageElement>('main img').map((i) => i.decode().catch(() => {})));
  /* Run every program once, so that nothing is compiled while it is being watched. */
  const st = stage; st.fall({ c: [0, 0], scale: 100, red: 0, night: 0 }); st.dark({ hand: [0, 0], ember: [0, 0], emberA: 0, lamp: 1, hatch: 0, fade: 1 }); st.say('a', [['a', 0.5, 0.2]]); st.sheet({ x: vw / 2, y: vh / 2, h: vh, type: 1, halo: 1, all: 1, alpha: 1, bend: 1, hx: 0, hy: 0 }, { c: [vw / 2, vh / 2], scale: 5, draw: 1, line: 1, trails: 1, mothW: 100, mothC: [50, 50], mothA: 1, flap: 0, tilt: 0, fold: 0 }, 0.2, 0); st.tunnel({ z: 0, end: 40, drift: 0, open: 2, vel: 0, fov: 1, roll: 0, veil: 1, steer: [0, 0] }); st.trails({ pole: [0, .5], hor: .36, open: 1, chairH: .3, chairY: .28, gone: 0, tear: .4 }); st.c.gl.finish(); st.say('');
  if (query.has('debug')) Object.assign(window, { stage, lenis, hs, jumpTo: (v: number) => { jump(toY(v)); }, toS, step: (d = 0.016, n = 1) => { while (n--) run(d); } });
  run(0.016); root.classList.add('on'); if (!manual) requestAnimationFrame(tick);
})().catch((e) => { console.error(e); plain(); });
