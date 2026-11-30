import '@fontsource/young-serif/400.css';
import '@fontsource/im-fell-double-pica/400.css';
import '@fontsource/im-fell-double-pica/400-italic.css';
import '@fontsource/im-fell-double-pica-sc/400.css';
import './style.css';
import { GL } from './gl';
import { Cam, Stage } from './stage';
import { FATHOMS, PLATES, SLIPS } from './story';
import { POINTS, clamp, damp, es, span } from './util';
import { AT, Voyage } from './voyage';

const $ = <E extends Element = HTMLElement>(s: string) => document.querySelector<E & HTMLElement>(s)!;
const body = document.body, q = new URLSearchParams(location.search), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function start() {
  const st = new Stage($<HTMLCanvasElement>('#stage') as unknown as HTMLCanvasElement), v = new Voyage(st); v.reduced = reduced; st.resize();
  const run = $('#run'); let width = 0, vh = innerHeight; const size = () => { if (innerWidth !== width || Math.abs(innerHeight - vh) > 160) { const s = scrollY / vh; vh = innerHeight; width = innerWidth; run.style.height = `${(AT.end + 1) * vh}px`; if (s > 0.01) scrollTo(0, s * vh); } st.resize(); }; run.style.height = `${(AT.end + 1) * vh}px`; width = innerWidth; addEventListener('resize', size);
  history.scrollRestoration = 'manual';

  // ---- words
  const slips = SLIPS.map((d) => { const p = document.createElement('p'); p.textContent = d.t; p.style.width = `min(${d.w}em, 76vw)`; $('.slips').append(p); return { ...d, p, on: false }; });
  const faths = FATHOMS.map(([t, at, x]) => { const e = document.createElement('span'); e.textContent = t; $('.fathoms').append(e); return { e, at, x }; });
  const go = (s: number) => scrollTo({ top: s * vh, behavior: 'auto' }); const plates = PLATES.map(([t, at]) => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<span>${t}</span>`; b.addEventListener('click', () => { cur = at < s ? Math.min(s, at + 0.6) : Math.max(s, at - 0.6); s = cur; go(at); }); li.append(b); $('.plates ol').append(li); return { b, at }; });
  const head = $('[data-k=heading]'), lat = $('[data-k=lat]'), pos = $('.pos'), ring = $('.ring'), ringT = $('.ring span'), end = $('.end'), after = $('.after'), idle = $('.idle');
  $('.mark').addEventListener('click', (e) => { e.preventDefault(); cur = s = Math.min(s, 1); go(0); }); $('.sail').addEventListener('click', () => { v.redraw(); v.sighted0 = false; v.helm = 0; v.intro = 0; cur = s = 0; go(0); }); $('.again').addEventListener('click', () => { v.redraw(); cur = s = AT.draw; go(AT.draw); }); $('.auto').addEventListener('click', () => { cueAuto = true; });
  let cueAuto = false;

  // ---- the hand
  const at = (e: PointerEvent) => { v.ptr = [e.clientX * st.dpr, e.clientY * st.dpr]; v.here = true; };
  addEventListener('pointermove', (e) => { at(e); if (v.hold && e.pointerType === 'mouse' && !(e.buttons & 1)) v.release(); }, { passive: true }); addEventListener('pointerdown', (e) => { if (e.button || (e.target as Element).closest('button, a')) return; at(e); if (e.target === st.canvas || e.target === document.documentElement || e.target === body) { v.press(); if (v.canDraw || v.drawing) e.preventDefault(); } }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { v.release(); if ((e as PointerEvent).pointerType === 'touch') v.here = false; }); addEventListener('blur', () => v.release()); document.addEventListener('pointerleave', () => { v.here = false; });
  $('#stage').addEventListener('contextmenu', (e) => e.preventDefault());

  // ---- the chart, to keep
  $('.keep').addEventListener('click', async () => {
    const W = 2880, H = 1860, gl: GL = st.gl, g = gl.g, keep = { W: st.W, H: st.H, U: st.U, dpr: st.dpr, aspect: st.aspect }, A = (st as any).A, B = (st as any).B, out = gl.target(W, H); Object.assign(st, { W, H, U: H / 1000, dpr: 2, aspect: W / H }); (st as any).A = gl.target(W, H); (st as any).B = gl.target(8, 8);
    st.print(() => v.map(new Cam(16, 10, Math.min(W / 33, H / 21), 0, W / 2, H / 2, H), 1, true), null, 0, 0, [0, 0], 0, 0, 0, out); const px = new Uint8ClampedArray(W * H * 4); g.bindFramebuffer(g.FRAMEBUFFER, out.f); g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, px);
    gl.drop((st as any).A); gl.drop((st as any).B); gl.drop(out); Object.assign(st, keep); (st as any).A = A; (st as any).B = B;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!, im = x.createImageData(W, H), row = W * 4; for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * row, (H - y) * row), y * row); x.putImageData(im, 0, 0);
    c.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'cartographia.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
  });

  let s = 0, cur = 0, prev = 0, slow = 0, frames = 0, spent = 0, wasAway = false;
  const tone = (s: number): string => (s < AT.tilt + 0.55 ? 'p' : s < AT.deep + 0.1 ? 'i' : s < AT.dawn + 0.4 ? 'p' : s < 30 ? 'i' : 'p'); let lastTone = '';
  const set = (e: HTMLElement, on: boolean) => { e.style.visibility = on ? 'visible' : 'hidden'; };
  const words = () => {
    const W = innerWidth, H = innerHeight, tall = st.aspect < 0.8;
    for (const p of slips) { const live = s > p.a - 0.12 && s < p.b + 0.12 && !(p.id === 'draw' && (v.drawing || st.island.closed)); if (live !== p.on) { p.on = live; set(p.p, live); } if (!live) continue; const k = span(s, p.a - 0.1, p.b + 0.1), d = p.drift ?? 0.3, inn = es(s, p.a - 0.1, p.a + 0.1), ou = es(s, p.b - 0.08, p.b + 0.1), x = tall && p.tall ? p.tall[0] : p.x, y = tall && p.tall ? p.tall[1] : p.y, w = p.p.offsetWidth, h = p.p.offsetHeight; p.p.style.transform = `translate(${Math.min(x * W, W - w - 34).toFixed(1)}px, ${(Math.min(y * H, H - h - 40) + (0.5 - k) * d * H).toFixed(1)}px)`; p.p.style.clipPath = `inset(-8px ${((1 - inn) * 104 - 4).toFixed(1)}% -8px ${(ou * 104 - 4).toFixed(1)}%)`; }
    for (const f of faths) { const y = (f.at - s) * 1.15 + 0.5, live = y > -0.5 && y < 1.4; set(f.e, live); if (live) f.e.style.transform = `translate(${f.x * W}px, ${y * H}px) translateY(-50%)`; }
    const hk = es(s, AT.course + 0.1, AT.course + 0.4) * (1 - es(s, AT.tilt + 0.1, AT.tilt + 0.4)); set(head, hk > 0); if (hk > 0) { const t = POINTS[v.heading]; if (head.textContent !== t) head.textContent = t; head.style.clipPath = `inset(0 0 ${((1 - hk) * 100).toFixed(1)}% 0)`; head.style.transform = `translateY(${((1 - hk) * 40).toFixed(1)}px)`; }
    const lk = es(s, AT.night + 0.9, AT.night + 1.2) * (1 - es(s, AT.dawn - 0.1, AT.dawn + 0.15)); set(lat, lk > 0); if (lk > 0) { const l = v.lat, a = Math.abs(l), t = `${Math.floor(a)}°${String(Math.floor((a % 1) * 60)).padStart(2, '0')}′`; if (lat.textContent !== t) lat.textContent = t; lat.style.color = v.sighted0 ? '#f0b23c' : ''; lat.style.clipPath = `inset(0 0 ${((1 - lk) * 100).toFixed(1)}% 0)`; }
    const la = 12 + s * 1.07 + Math.sin(s * 1.3) * 2, lo = 8 + s * 2.6, f = (n: number) => `${Math.floor(n)}° ${String(Math.floor((n % 1) * 60)).padStart(2, '0')}′`; const t = `${f(la)} N, ${f(lo)} W`; if (pos.textContent !== t) pos.textContent = t;
    document.documentElement.style.setProperty('--p', (s / AT.end).toFixed(4)); const tn = tone(s); if (tn !== lastTone) { lastTone = tn; document.documentElement.style.setProperty('--fg', tn === 'p' ? 'var(--paper)' : 'var(--ink)'); }
    const away = s > 0.15; if (away !== wasAway) { wasAway = away; } body.classList.toggle('away', away); body.classList.toggle('chart', s > AT.map + 0.1); body.classList.toggle('drawing', v.canDraw); body.classList.toggle('pointing', (s > AT.course && s < AT.tilt) || (s > AT.night + 1 && s < AT.dawn));
    let best = 0; plates.forEach((p, i) => { if (s > p.at - 0.9) best = i; }); plates.forEach((p, i) => (i === best ? p.b.setAttribute('aria-current', 'true') : p.b.removeAttribute('aria-current')));
    // the ring that asks to be held
    const storm = s > AT.storm + 0.15 && s < AT.night - 0.75, draw = v.canDraw && !v.drawing && v.auto === 0, small = v.small && st.t - v.small < 3; const on = (storm || draw) && (v.here || tall); ring.classList.toggle('on', on); ring.classList.toggle('down', v.hold); if (on) { ring.style.setProperty('--k', storm ? clamp(v.helm / 4).toFixed(3) : '0'); const tx = storm ? (v.helm >= 4 ? 'Steady' : 'Hold the helm') : small ? 'That is a rock' : 'Hold and draw'; if (ringT.textContent !== tx) ringT.textContent = tx; const x = v.here ? v.ptr[0] / st.dpr : W * 0.5, y = v.here ? v.ptr[1] / st.dpr : H * 0.8; ring.style.transform = `translate(${x + (draw ? -66 : 0)}px, ${y + (draw ? -56 : 0)}px)`; }
    end.classList.toggle('on', s > AT.map + 1); after.classList.toggle('on', st.island.closed && v.own && s > AT.draw && s < AT.map - 0.05 && v.grown > 0.6); idle.classList.toggle('on', v.canDraw && !v.drawing && v.auto === 0 && s > AT.draw - 0.1);
  };
  const step = (dt: number) => {
    st.dt = dt; st.t += reduced ? dt * 0.15 : dt; const want = scrollY / vh; prev = s; cur = reduced ? want : damp(cur, want, 7.5, dt); if (Math.abs(cur - want) < 0.0004) cur = want; s = cur; v.s = s; v.v = dt ? (s - prev) / dt : 0;
    if (cueAuto && v.canDraw) { const n = Math.min(AT.map - 0.3, scrollY / vh + dt * 0.5); scrollTo(0, n * vh); if (n >= AT.map - 0.31) cueAuto = false; } else cueAuto = false;
    v.update(dt); const e = v.pupil(); let a = v.one, b: (() => void) | null = null, mode = 0, k = 0, rad = 0, c: [number, number] = [0, 0];
    if (s >= AT.sheet + 0.6) a = v.four; else if (s > AT.sheet) { a = v.three; b = v.four; mode = 3; k = es(s, AT.sheet, AT.sheet + 0.6); } else if (s >= AT.dawn + 0.75) a = v.three; else if (s > AT.dawn) { a = v.two; b = v.three; mode = 2; k = span(s, AT.dawn, AT.dawn + 0.75); } else if (s >= AT.storm) a = v.two; else if (e) { b = v.two; mode = 1; rad = e.r; c = [e.x, e.y]; }
    st.print(a, b, mode, k, c, rad, clamp(v.v * 2.2, -7, 7) * st.dpr, v.flash); words();
    // keep it at speed on slow machines
    frames++; spent += dt; if (frames === 90) { if (spent / 90 > 0.026 && st.cap > 1 && ++slow > 1) { st.cap = Math.max(1, st.cap - 0.25); st.resize(); slow = 0; } frames = 0; spent = 0; }
  };
  st.load((k) => document.documentElement.style.setProperty('--k', String(Math.round(k * 100)))).then(() => {
    v.make(); v.onClose = () => {}; const s0 = Number(q.get('s') ?? 0); scrollTo(0, s0 * vh); cur = s = s0; if (s0 > 0.4) v.intro = 1;
    if (q.has('debug') || q.has('manual')) Object.assign(window, { voyage: v, stage: st, jump: (x: number) => { scrollTo(0, x * vh); cur = x; }, step, AT });
    body.classList.remove('is-loading'); setTimeout(() => body.classList.add('ready'), reduced ? 300 : 2600); if (q.has('manual')) return; let last = performance.now(); const tick = (n: number) => { const dt = Math.min(0.05, (n - last) / 1000); last = n; step(dt); requestAnimationFrame(tick); }; requestAnimationFrame((n) => { last = n; tick(n); });
  }).catch(fail);
}
function fail(err: unknown) { console.error(err); body.classList.remove('is-loading'); const p = document.createElement('p'); p.className = 'plain'; p.textContent = 'The chart could not be opened here. It needs WebGL 2; try reloading, or another browser.'; body.append(p); }
try { start(); } catch (e) { fail(e); }
