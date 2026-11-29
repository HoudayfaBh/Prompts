import '@fontsource/sorts-mill-goudy/400.css';
import '@fontsource/sorts-mill-goudy/400-italic.css';
import './style.css';
import { Sound } from './sound';
import { Stage, type State } from './stage';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const root = document.documentElement, canvas = $<HTMLCanvasElement>('#stage');
const sound = new Sound();

async function run() {
  const stage = new Stage(canvas, sound);
  await Promise.all([stage.load(() => {}), document.fonts.load('80px "Sorts Mill Goudy"'), document.fonts.load('italic 80px "Sorts Mill Goudy"')]);
  stage.reprint();
  root.classList.add('ready');
  const state = (s: State) => { root.dataset.state = s; $('#under').toggleAttribute('inert', s !== 'open'); $('#page').toggleAttribute('inert', s === 'open' || s === 'opening'); };
  stage.onState = state; state('rest');

  const ui = (e: Event) => (e.target as HTMLElement).closest('button, a');
  addEventListener('pointerdown', (e) => { if (e.button || ui(e)) return; try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic */ } root.classList.add('holding'); stage.press(e.clientX, e.clientY); });
  addEventListener('pointermove', (e) => { stage.hover = 1; stage.move(e.clientX, e.clientY); });
  const up = () => { root.classList.remove('holding'); stage.release(); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up);
  addEventListener('keydown', (e) => { if (ui(e) && (e.key === 'Enter' || e.key === ' ')) return; if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') { if (stage.state === 'rest') { e.preventDefault(); stage.open(); } } if (e.key === 'Escape') stage.close(); });
  $('#open').addEventListener('click', () => stage.open()); $('#close').addEventListener('click', () => stage.close());
  for (const b of document.querySelectorAll<HTMLButtonElement>('.sound')) b.addEventListener('click', async () => { await sound.toggle(); for (const o of document.querySelectorAll<HTMLButtonElement>('.sound')) { o.setAttribute('aria-pressed', String(sound.on)); o.querySelector('span')!.textContent = sound.on ? 'Sound on' : 'Sound off'; } stage.reprint(); });
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(() => stage.resize(), 60); });

  let last = performance.now(); const manual = new URLSearchParams(location.search).has('manual');
  if (manual) Object.assign(window, { stage }); // ?manual: a script drives the clock
  else {
    const loop = (n: number) => { const dt = Math.min(0.05, Math.max(0.001, (n - last) / 1000)); last = n; stage.frame(dt); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  setTimeout(() => stage.start(), 250);
}
run().catch((e) => { console.error(e); root.classList.add('plain'); });
