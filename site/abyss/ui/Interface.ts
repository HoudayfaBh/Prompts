import { gsap } from 'gsap';

/**
 * Fixed HTML/CSS layer above the canvas: loader, staged reveal, the explore
 * button (hover, touch press-and-hold, keyboard hold) and the sound toggle.
 * It never moves with the scene.
 */
export class Interface {
  private readonly loader = document.getElementById('loader')!;
  private readonly explore = document.getElementById('explore') as HTMLButtonElement;
  private readonly ring = document.getElementById('explore-progress') as unknown as SVGCircleElement;
  private readonly sound = document.getElementById('sound') as HTMLButtonElement;
  private readonly soundLabel = document.getElementById('sound-label')!;
  private hovering = false;
  private lastProgress = -1;

  constructor(private readonly reducedMotion: boolean) {
    this.splitHeadline();
    document
      .querySelectorAll<HTMLElement>('.wordmark, .nav > *, .lede, .explore, .corner')
      .forEach((el) => el.setAttribute('data-reveal', ''));
  }

  private splitHeadline() {
    const h = document.getElementById('headline')!;
    const text = (h.textContent ?? '').trim();
    h.setAttribute('aria-label', text);
    h.innerHTML = text
      .split(/\s+/)
      .map((w) => `<span class="w" aria-hidden="true">${[...w].map((ch) => `<span class="ch">${ch}</span>`).join('')}</span>`)
      .join(' ');
  }

  /** Fade the loader out and stage the interface in. */
  reveal() {
    const rm = this.reducedMotion;
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.to(this.loader, {
      opacity: 0,
      duration: rm ? 0.6 : 1.2,
      ease: 'power2.inOut',
      onComplete: () => {
        this.loader.style.display = 'none';
      },
    });
    document.getElementById('ui')!.classList.add('is-ready');

    const chars = document.querySelectorAll<HTMLElement>('.headline .ch');
    if (rm) {
      gsap.set(chars, { opacity: 0 });
      tl.to(chars, { opacity: 1, duration: 1.4, ease: 'power1.out' }, 0.4);
      tl.to('[data-reveal]', { opacity: 1, duration: 1.2, stagger: 0.05, ease: 'power1.out' }, 0.6);
      return;
    }
    tl.fromTo(
      chars,
      { yPercent: 105, opacity: 0, filter: 'blur(10px)' },
      { yPercent: 0, opacity: 1, filter: 'blur(0px)', duration: 2.0, stagger: 0.055, ease: 'expo.out' },
      1.0,
    )
      .to('.wordmark, .nav > *', { opacity: 1, duration: 1.4, stagger: 0.07, ease: 'power2.out' }, 1.3)
      .from('.wordmark, .nav > *', { y: -10, duration: 1.6, stagger: 0.07 }, 1.3)
      .to('.lede', { opacity: 1, duration: 1.6, ease: 'power2.out' }, 1.75)
      .from('.lede', { y: 12, filter: 'blur(6px)', duration: 1.8 }, 1.75)
      .to('.explore', { opacity: 1, duration: 1.4, ease: 'power2.out' }, 2.05)
      .from('.explore', { scale: 0.7, duration: 1.8, ease: 'elastic.out(1, 0.7)' }, 2.05)
      .to('.corner', { opacity: 1, duration: 1.6, ease: 'power2.out' }, 2.35);
  }

  /** Reveal immediately without the WebGL scene (fallback path). */
  revealStatic() {
    document.getElementById('ui')!.classList.add('is-ready');
    gsap.set('[data-reveal]', { opacity: 1 });
    gsap.to(this.loader, { opacity: 0, duration: 0.6, onComplete: () => (this.loader.style.display = 'none') });
  }

  bindExplore(onHover: (active: boolean) => void) {
    const set = (v: boolean) => {
      if (v === this.hovering) return;
      this.hovering = v;
      this.explore.classList.toggle('is-active', v);
      document.documentElement.classList.toggle('is-transforming', v);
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
      const qx = gsap.quickTo(btn, 'x', { duration: 0.9, ease: 'power3.out' });
      const qy = gsap.quickTo(btn, 'y', { duration: 0.9, ease: 'power3.out' });
      window.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2 - (gsap.getProperty(btn, 'x') as number));
        const dy = e.clientY - (r.top + r.height / 2 - (gsap.getProperty(btn, 'y') as number));
        const dist = Math.hypot(dx, dy);
        const reach = 120;
        const k = dist < reach ? (1 - dist / reach) * 0.32 : 0;
        qx(dx * k);
        qy(dy * k);
      });
    }
  }

  /** The colour of the water the camera is in tints a few small accents. */
  setAccent(hex: string) {
    document.documentElement.style.setProperty('--accent', hex);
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
      this.sound.classList.toggle('is-on', on);
      this.soundLabel.textContent = on ? 'Sound on' : 'Sound off';
    });
  }
}
