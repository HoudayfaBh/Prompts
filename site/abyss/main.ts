import '@fontsource/antonio/400.css';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import './style.css';

import { Interface } from './ui/Interface';
import { AmbientAudio } from './core/audio';
import { detectQuality, prefersReducedMotion, webglAvailable } from './core/quality';

async function boot() {
  const reduced = prefersReducedMotion();
  const ui = new Interface(reduced);
  const audio = new AmbientAudio();
  ui.bindSound(() => audio.toggle());

  const fonts = document.fonts?.ready ?? Promise.resolve();
  let fellBack = false;

  const fallback = (reason: unknown) => {
    if (fellBack) return;
    fellBack = true;
    if (reason) console.warn('[ABYSS] falling back to the static backdrop:', reason);
    document.documentElement.classList.add('no-webgl');
    ui.bindExplore((on) => audio.setTransform(on ? 1 : 0));
    fonts.then(() => ui.revealStatic());
  };

  if (!webglAvailable()) {
    fallback('WebGL2 is not available');
    return;
  }

  try {
    // The scene module is split out so the fallback path never downloads three.js.
    const { Experience } = await import('./webgl/Experience');
    const canvas = document.getElementById('scene') as HTMLCanvasElement;
    const quality = detectQuality();
    const experience = new Experience({
      canvas,
      quality,
      reducedMotion: reduced,
      onProgress: (p) => {
        ui.setProgress(p);
        audio.setTransform(p);
      },
      onZoneColor: (hex) => ui.setAccent(hex),
      onContextLost: () => fallback('WebGL context lost'),
    });
    ui.bindExplore((on) => experience.setHover(on));

    await Promise.all([experience.init(), fonts]);
    experience.start();
    ui.reveal();

    const params = new URLSearchParams(location.search);
    if (params.has('debug')) experience.enableDebug();
    if (import.meta.env.DEV || params.has('debug')) {
      Object.assign(window, { __abyss: experience });
      console.info(`[ABYSS] quality tier: ${quality.tier} · ${experience.jellyfish.count} organisms`);
    }
  } catch (err) {
    fallback(err);
  }
}

boot();
