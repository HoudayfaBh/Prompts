// The library's top band: the painted pond, alive. A looping video made from
// the pond still (Seedance 2.5, start frame only, upscaled, its last 1.5 s
// blended into its start so it loops without a seam; phones get a crop of
// the part they show; sources in art/banners/water/video).
// The band is in the page (index.html) so it paints with the words: a tiny
// blurred pond, the still, and the video, which starts on the still's frame.
// Here the video fades in as it starts, and the water eases from slow to its
// own pace, so the picture comes alive rather than switching on. It pauses
// off screen; with reduced motion the still stays.
import { reducedMotion } from './ui';

export function createPond(el: HTMLElement) {
  const v = el.querySelector<HTMLVideoElement>('.band-video');
  if (!v) return;
  if (reducedMotion()) { v.pause(); v.remove(); return; }
  v.muted = true;

  // Ease the playback rate up from slow over the first moments.
  const wake = () => {
    el.classList.add('band-on');
    const t0 = performance.now();
    v.playbackRate = 0.25;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 1800);
      const e = k * k * (3 - 2 * k);
      const r = Math.round((0.25 + 0.75 * e) * 20) / 20;
      if (r !== v.playbackRate) v.playbackRate = r;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  if (!v.paused && v.readyState >= 3) wake();
  else v.addEventListener('playing', wake, { once: true });

  new IntersectionObserver(([en]) => {
    if (en.isIntersecting) v.play().catch(() => {});
    else v.pause();
  }).observe(el);
}
