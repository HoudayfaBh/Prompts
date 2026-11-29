import './style.css';
import { Sound } from './sound';
import { Stage } from './stage';

const $ = <T extends Element>(s: string) => document.querySelector<T>(s)!;
const body = document.body, sound = new Sound();

function fail() {
  body.classList.remove('is-loading'); body.dataset.phase = 'held';
  $('#stage').remove(); const p = document.createElement('p'); p.className = 'nogl'; p.textContent = 'This piece is drawn live and needs WebGL 2. Please try another browser.'; body.append(p);
}

async function start() {
  const loader = $<HTMLElement>('.loader'), stage = new Stage($<HTMLCanvasElement>('#stage'));
  if (import.meta.env.DEV) (window as unknown as { __s: Stage }).__s = stage;
  stage.events = {
    pluck: (i, v) => sound.pluck(i, v),
    snap: (i) => sound.snap(i),
    tie: (i) => sound.pluck(i, 0.35),
    phase: (p) => {
      body.dataset.phase = p;
      $('.sr').textContent = p === 'free' ? 'Nothing moves by itself. Until it does.' : 'Nothing moves by itself.';
      act.setAttribute('aria-label', p === 'free' ? 'Tie the strings back' : 'Cut the strings');
      if (p === 'free') sound.wake();
    },
  };
  const act = $<HTMLButtonElement>('.act');
  await Promise.all([stage.load((p) => loader.style.setProperty('--p', String(p))), document.fonts.ready]);
  body.classList.remove('is-loading');

  let downAt = { x: 0, y: 0, t: 0 }, resize = 0;
  addEventListener('resize', () => { cancelAnimationFrame(resize); resize = requestAnimationFrame(() => stage.resize()); });
  addEventListener('pointermove', (e) => stage.move(e.clientX / innerWidth, e.clientY / innerHeight), { passive: true });
  addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; stage.move(e.clientX / innerWidth, e.clientY / innerHeight); });
  addEventListener('pointerup', (e) => {
    if ((e.target as Element).closest?.('a, button')) return;
    const far = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
    if (e.button === 0 && far < 12 && (e.pointerType !== 'touch' || performance.now() - downAt.t < 350)) stage.strike(e.clientX / innerWidth, e.clientY / innerHeight);
    if (e.pointerType === 'touch') stage.leave();
  });
  document.documentElement.addEventListener('pointerleave', () => stage.leave());
  act.addEventListener('click', () => stage.toggle());

  const sb = $<HTMLButtonElement>('.sound'), path = $<SVGPathElement>('.sound path');
  sb.addEventListener('click', async () => { await sound.toggle(); sb.setAttribute('aria-pressed', String(sound.on)); sb.querySelector('span')!.textContent = sound.on ? 'Sound on' : 'Sound off'; });

  let last = performance.now();
  const loop = (n: number) => {
    const dt = (n - last) / 1000; last = n;
    if (!(window as unknown as { __hold?: boolean }).__hold) {
      stage.tick(dt);
      body.style.cursor = stage.hover >= 0 ? 'pointer' : '';
      const a = sound.on ? 1.6 + stage.energy * 5 : 0; // the sound mark is a string too
      path.setAttribute('d', `M0 6C11 ${6 + Math.sin(n / 90) * a} 11 ${6 + Math.sin(n / 90) * a} 22 6S33 ${6 - Math.sin(n / 90) * a} 44 6`);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

start().catch((e) => { console.error(e); fail(); });
