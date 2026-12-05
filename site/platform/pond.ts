// The library's top band: the painted pond, alive.
// A looping video made from the pond still (Seedance 2.5, start frame only,
// upscaled to 2K, its last 1.5 s blended into its start so it loops without
// a seam; sources in art/banners/water/video). Nothing is drawn over it.
// It plays muted, pauses off screen, and with reduced motion shows the still
// (the loop's first frame, also shown while the video loads).
import { root } from './catalog';
import { reducedMotion } from './ui';

export function createPond(el: HTMLElement): boolean {
  el.style.setProperty('--pond', `url(${root}banners/pond-poster.webp)`);
  if (reducedMotion()) return true;
  const v = document.createElement('video');
  v.className = 'band-video';
  v.muted = true;
  v.loop = true;
  v.playsInline = true;
  v.autoplay = true;
  v.preload = 'auto';
  v.setAttribute('aria-hidden', 'true');
  v.disablePictureInPicture = true;
  // Phones and small windows get the lighter file.
  const small = Math.max(screen.width, screen.height) * Math.min(devicePixelRatio || 1, 2) < 2200 || el.clientWidth < 761;
  v.src = `${root}banners/${small ? 'pond-loop-1600.mp4' : 'pond-loop.mp4'}`;
  v.addEventListener('playing', () => el.classList.add('band-on'), { once: true });
  el.prepend(v);
  new IntersectionObserver(([en]) => {
    if (en.isIntersecting) v.play().catch(() => {});
    else v.pause();
  }).observe(el);
  return true;
}
