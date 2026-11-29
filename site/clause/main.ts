import '@fontsource/inter-tight/400.css';
import '@fontsource/inter-tight/500.css';
import '@fontsource/inter-tight/600.css';
import '@fontsource/jetbrains-mono/400.css';
import './style.css';
import type { Quality } from './config';
import { Interface } from './ui/Interface';

document.documentElement.classList.add('css-ready');
// Show the loader's type only once its face is ready (no fallback-font swap).
Promise.race([document.fonts.load('500 40px "Inter Tight"'), new Promise((r) => setTimeout(r, 900))])
  .catch(() => undefined)
  .then(() => document.documentElement.classList.add('fonts-ready'));

function hasWebGL2() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

function pickQuality(): Quality {
  const q = new URLSearchParams(location.search).get('quality');
  if (q === 'low' || q === 'medium' || q === 'high') return q;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const cores = navigator.hardwareConcurrency || 4;
  if (coarse && small) return cores >= 6 ? 'medium' : 'low';
  return 'high';
}

async function boot() {
  const html = document.documentElement;
  if (!hasWebGL2()) {
    html.classList.add('no-webgl');
    return;
  }
  const ui = new Interface();
  ui.setProgress(0.02);

  // three.js only downloads when WebGL2 is available.
  const { Experience } = await import('./webgl/Experience');
  let exp: InstanceType<typeof Experience>;
  try {
    exp = new Experience(document.getElementById('gl')!, pickQuality(), {
      onView: (v, c) => ui.onView(v, c),
      onFocus: (p, i) => ui.onFocus(p, i),
      onInspect: (p, i, n) => ui.onInspect(p, i, n),
      onFrame: () => ui.onFrame(),
    });
  } catch (err) {
    console.error(err);
    html.classList.add('no-webgl');
    return;
  }

  // Ghost type is drawn into canvases, so the face must be ready first.
  await Promise.all([document.fonts.load('500 200px "Inter Tight"'), document.fonts.ready]).catch(() => undefined);
  await exp.init((p) => ui.setProgress(p));
  ui.bind(exp);
  // The canvas starts fully faded to the loader colour, so the loader can
  // dissolve into it seamlessly; nothing of the hero is visible until reveal.
  exp.prepareReveal();
  exp.start();
  await ui.hideLoader(() => {
    exp.reveal();
    ui.revealIntro();
  });

  if (new URLSearchParams(location.search).has('debug')) exp.debug();
  (window as unknown as { clause: unknown }).clause = exp;
}

boot();
