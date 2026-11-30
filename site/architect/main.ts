import '@fontsource-variable/cormorant/wght.css';
import '@fontsource-variable/cormorant/wght-italic.css';
import '@fontsource/geist-mono/400.css';
import './style.css';
import { Plate } from './plate';
import { Sound } from './sound';
import { Stage } from './stage';

const $ = <T extends Element>(s: string) => document.querySelector<T>(s)!;
const body = document.body, root = document.documentElement, query = new URLSearchParams(location.search), sound = new Sound();

function fail() {
  body.classList.remove('is-loading'); $('#stage').remove();
  const p = document.createElement('p'); p.className = 'plain'; p.textContent = 'This piece is drawn live and needs WebGL 2. Please try another browser.'; body.append(p);
}

/** The headline is set letter by letter, each with its own small error, which the work corrects. */
function letters() {
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  let n = 0;
  for (const line of document.querySelectorAll<HTMLElement>('.set .l, h2 .l')) {
    if (line.closest('h2') && !line.classList.contains('it')) n = 0;
    const text = line.textContent!; line.textContent = '';
    for (const word of text.split(' ')) {
      const w = document.createElement('span'); w.style.whiteSpace = 'nowrap';
      for (const ch of word) { const b = document.createElement('b'); b.textContent = ch; b.style.cssText = `--x:${(rnd() * 0.17).toFixed(3)};--y:${(rnd() * 0.30).toFixed(3)};--r:${(rnd() * 15).toFixed(1)};--o:${(0.25 + (rnd() + 0.5) * 0.45).toFixed(2)};--n:${n++}`; w.append(b); }
      line.append(w, ' ');
    }
  }
}

async function start() {
  letters();
  const stage = new Stage($<HTMLCanvasElement>('#stage')), loader = $<HTMLElement>('.loader');
  await Promise.all([stage.load((k) => loader.style.setProperty('--load', String(k))), document.fonts.load('300 80px "Cormorant Variable"'), document.fonts.load('italic 300 80px "Cormorant Variable"')]);
  body.classList.remove('is-loading'); body.classList.add('live'); $('.count i').textContent = String(stage.work.count);

  const count = $<HTMLElement>('.count b'), cursor = $<HTMLElement>('.cursor'), hold = $<HTMLButtonElement>('.hold');
  let shown = -1, state = 'apart', kShown = -1;
  stage.on.progress = (p, done) => {
    const s = stage.work.whole ? 'whole' : p > 0.04 ? 'work' : 'apart'; if (s !== state) body.dataset.state = state = s;
    if (done !== shown) { shown = done; count.textContent = String(done).padStart(2, '0'); }
    sound.frame(p);
    const k = Math.round(p * 250) / 250; if (k !== kShown) { kShown = k; const e = k * k * (3 - 2 * k); root.style.setProperty('--p', String(k)); root.style.setProperty('--k', (1 - e).toFixed(3)); }
  };
  stage.on.whole = (w) => { $('.sr').textContent = w ? 'Every part in its place. The sphere is whole.' : 'Every part in its place.'; if (w) sound.whole(); };
  stage.on.seat = (kind, speed, pan) => sound.seat(kind, speed, pan, stage.work.done, stage.work.count);
  stage.on.leave = () => sound.part(0);
  const sb = $<HTMLButtonElement>('.sound');
  sb.addEventListener('click', async () => { await sound.toggle(); sb.setAttribute('aria-pressed', String(sound.on)); sb.querySelector('span')!.textContent = sound.on ? 'Sound on' : 'Sound off'; });

  // ---- the second room
  const { study } = stage, plate = new Plate(stage), sheet = $<HTMLElement>('#sheet'), main = $<HTMLElement>('main'), ways = [...document.querySelectorAll<HTMLButtonElement>('.ways button')];
  plate.resize(innerWidth, innerHeight); body.dataset.room = 'hands'; body.dataset.view = 'none';
  const view = (i: number) => { body.dataset.view = String(i); ways.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); };
  study.on.mode = (m) => {
    body.dataset.mode = m; const there = m !== 'off'; body.dataset.room = there ? 'sheet' : 'hands'; sheet.inert = m === 'off' || m === 'closing'; main.inert = there;
    if (m === 'opening') { sound.expose(); body.dataset.view = 'none'; setTimeout(() => { if (study.active && study.mode !== 'closing') view(study.at); }, stage.reduced ? 400 : 3050); }
    if (m === 'closing') { sound.part(0); body.dataset.view = 'none'; } if (m === 'on' && keyed) ways[0].focus();
    if (m === 'off') { keyed = false; stage.leave(); stage.idleReset(); if (over) stage.move(at.x, at.y); }
  };
  study.on.state = (i) => { if (study.mode === 'on') { view(i); sound.turn(i); } };
  study.on.focus = (i) => { body.classList.toggle('out', i >= 0); if (i >= 0) { plate.card(i); sound.lift(stage.work.pieces[i].kind, stage.work.pieces[i].order); } };
  const hoverName = study.on.hover, cutName = study.on.cut;
  study.on.hover = (i) => { hoverName(i); if (i >= 0) sound.graze(stage.work.pieces[i].kind, stage.work.pieces[i].order); };
  study.on.cut = (i) => { cutName(i); if (i >= 0) sound.slice(i); };
  ways.forEach((b, i) => b.addEventListener('click', () => study.go(i)));
  $('#sheet .return').addEventListener('click', () => study.close()); $('#sheet .put').addEventListener('click', () => study.unfocus());
  let keyed = false, over = false; const at = { x: 0, y: 0 }, drawB = $<HTMLButtonElement>('.draw');
  drawB.addEventListener('click', () => { if (stage.strike(true)) keyed = true; else { stage.hold = true; stage.touched = true; const wait = setInterval(() => { if (stage.work.whole) { clearInterval(wait); if (stage.strike(true)) keyed = true; } }, 200); setTimeout(() => clearInterval(wait), 8000); } });
  addEventListener('wheel', (e) => study.wheel(e.deltaMode ? e.deltaY * 30 : e.deltaY), { passive: true });

  const ui = (e: Event) => (e.target as Element).closest?.('a, button');
  let downAt = { x: 0, y: 0 }, rz = 0;
  addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { stage.resize(); plate.resize(innerWidth, innerHeight); }); });
  addEventListener('pointermove', (e) => {
    at.x = e.clientX; at.y = e.clientY; over = e.pointerType === 'mouse'; study.onUI = !!ui(e); study.move(e.clientX, e.clientY, e.pointerType !== 'mouse'); body.classList.toggle('turning', study.dragging && study.active);
    stage.move(e.clientX, e.clientY); if (hold.getAttribute('aria-pressed') === 'true' && e.pointerType === 'mouse') release();
    if (e.pointerType === 'mouse') { body.classList.add('seen'); cursor.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)`; cursor.classList.toggle('on-link', !!ui(e)); }
  }, { passive: true });
  addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; stage.move(e.clientX, e.clientY); if (study.active && !ui(e)) { study.onUI = false; study.press(e.clientX, e.clientY, e.pointerType !== 'mouse'); } });
  addEventListener('pointerup', (e) => {
    body.classList.remove('turning'); if (study.active) { study.release(); if (e.pointerType !== 'mouse') stage.leave(); return; }
    if (e.pointerType !== 'mouse') { if (!ui(e) && !stage.strike()) stage.leave(); return; }
    if (!ui(e) && e.button === 0 && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 10) stage.strike();
  });
  addEventListener('pointercancel', () => { stage.leave(); study.leave(); });
  root.addEventListener('pointerleave', () => { over = false; stage.leave(); study.leave(); body.classList.remove('seen'); });
  addEventListener('blur', () => { stage.leave(); study.leave(); });
  // without a pointer: one button holds the work together, and lets it go
  const release = () => { stage.hold = false; hold.setAttribute('aria-pressed', 'false'); hold.textContent = 'Assemble the sphere'; };
  hold.addEventListener('click', () => { if (stage.hold) return release(); stage.hold = true; stage.touched = true; hold.setAttribute('aria-pressed', 'true'); hold.textContent = 'Let it fall apart'; });
  addEventListener('keydown', (e) => {
    if (!study.active) { if (e.key === 'Escape') release(); return; }
    if (e.key === 'Escape') { if (study.focus >= 0) study.unfocus(); else study.close(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') study.go(study.at + 1); else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') study.go(study.at - 1);
  });
  stage.onFrame = (dt) => { plate.frame(dt); if (study.active) root.style.setProperty('--s', Math.min(2, Math.max(0, study.s01)).toFixed(3)); };

  if (query.has('debug') || query.has('manual')) Object.assign(window, { stage });
  if (!query.has('manual')) {
    let last = performance.now();
    const loop = (n: number) => { const dt = Math.min(0.05, Math.max(0.001, (n - last) / 1000)); last = n; if (!document.hidden) stage.frame(dt); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  setTimeout(() => stage.start(), 200);
}

start().catch((e) => { console.error(e); fail(); });
