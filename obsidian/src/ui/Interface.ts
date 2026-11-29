import { gsap } from 'gsap';

/**
 * Fixed HTML/CSS layer above the canvas: loader, staged reveal, the explore
 * button (hover / press-and-hold / keyboard hold) and the sound toggle.
 */
export class Interface {
  private readonly loader = document.getElementById('loader')!;
  private readonly explore = document.getElementById('explore') as HTMLButtonElement;
  private readonly ring = document.getElementById('explore-progress') as unknown as SVGCircleElement;
  private readonly sound = document.getElementById('sound') as HTMLButtonElement;
  private hovering = false;
  private lastProgress = -1;

  constructor(private readonly reducedMotion: boolean) {
    this.splitHeadline();
    document
      .querySelectorAll<HTMLElement>('.wordmark, .nav > *, .lede__line, .explore, .corner')
      .forEach((el) => el.setAttribute('data-reveal', ''));
  }

  private splitHeadline() {
    const h = document.getElementById('headline')!;
    const words = (h.textContent ?? '').trim().split(/\s+/);
    h.setAttribute('aria-label', words.join(' '));
    h.innerHTML = words.map((w) => `<span class="w" aria-hidden="true"><span>${w}</span></span>`).join(' ');
  }

  /** Fade the loader out and stage the interface in. */
  reveal() {
    const rm = this.reducedMotion;
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.to(this.loader, {
      opacity: 0,
      duration: rm ? 0.6 : 1.1,
      ease: 'power2.inOut',
      onComplete: () => {
        this.loader.classList.add('is-done');
        this.loader.style.display = 'none';
      },
    });

    const words = document.querySelectorAll<HTMLElement>('.headline .w > span');
    if (rm) {
      tl.to('[data-reveal]', { opacity: 1, duration: 1.2, stagger: 0.05, ease: 'power1.out' }, 0.5);
      return;
    }
    tl.from(words, { yPercent: 110, rotate: 2, duration: 1.6, stagger: 0.1 }, 0.9)
      .to('.wordmark, .nav > *', { opacity: 1, duration: 1.2, stagger: 0.07, ease: 'power2.out' }, 1.1)
      .from('.wordmark, .nav > *', { y: -12, duration: 1.4, stagger: 0.07 }, 1.1)
      .to('.lede__line', { opacity: 1, duration: 1.4, stagger: 0.12, ease: 'power2.out' }, 1.5)
      .from('.lede__line', { y: 14, duration: 1.6, stagger: 0.12 }, 1.5)
      .to('.explore', { opacity: 1, duration: 1.2, ease: 'power2.out' }, 1.85)
      .from('.explore', { scale: 0.6, duration: 1.6, ease: 'elastic.out(1, 0.6)' }, 1.85)
      .to('.corner', { opacity: 1, duration: 1.4, ease: 'power2.out' }, 2.1);
  }

  /** Reveal immediately without the WebGL scene (fallback path). */
  revealStatic() {
    gsap.set('[data-reveal]', { opacity: 1 });
    gsap.to(this.loader, { opacity: 0, duration: 0.6, onComplete: () => (this.loader.style.display = 'none') });
  }

  bindExplore(onHover: (active: boolean) => void) {
    const set = (v: boolean) => {
      if (v === this.hovering) return;
      this.hovering = v;
      this.explore.classList.toggle('is-active', v);
      onHover(v);
    };
    const btn = this.explore;
    // pointerenter/leave covers mouse hover and touch press-and-hold
    btn.addEventListener('pointerenter', () => set(true));
    btn.addEventListener('pointerleave', () => set(false));
    btn.addEventListener('pointercancel', () => set(false));
    btn.addEventListener('pointerup', (e) => e.pointerType !== 'mouse' && set(false));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    // keyboard: hold Enter / Space
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        set(true);
      }
    });
    btn.addEventListener('keyup', (e) => (e.key === 'Enter' || e.key === ' ') && set(false));
    btn.addEventListener('blur', () => set(false));

    // magnetic pull towards the cursor
    if (!this.reducedMotion && matchMedia('(hover: hover)').matches) {
      const qx = gsap.quickTo(btn, 'x', { duration: 0.8, ease: 'power3.out' });
      const qy = gsap.quickTo(btn, 'y', { duration: 0.8, ease: 'power3.out' });
      window.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        const reach = 110;
        const k = dist < reach ? (1 - dist / reach) * 0.35 : 0;
        qx(dx * k);
        qy(dy * k);
      });
    }
  }

  /** Mirror the transformation progress on the button ring. */
  setProgress(p: number) {
    if (Math.abs(p - this.lastProgress) < 0.002) return;
    this.lastProgress = p;
    this.ring.style.strokeDashoffset = String(1 - p);
  }

  bindSound(toggle: () => Promise<boolean>) {
    this.sound.addEventListener('click', async () => {
      const on = await toggle();
      this.sound.setAttribute('aria-pressed', String(on));
    });
  }
}
