import gsap from 'gsap';
import type { Vector3 } from 'three';
import type { Experience, View } from '../webgl/Experience';
import { CATALOG, CATEGORY_LABEL, type CategoryKey, type Product } from '../data/catalog';

const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector(s) as T;
const pad = (n: number) => String(n).padStart(2, '0');
const price = (n: number) => `€ ${n}`;

/**
 * Everything DOM: loader, intro typography, labels that track the 3D frames,
 * the segmented collection switch and the inspect panel. The WebGL side calls
 * in through `onView / onFocus / onInspect / onFrame`.
 */
export class Interface {
  private exp!: Experience;
  private html = document.documentElement;
  private progress = { v: 0 };
  private ticks: HTMLButtonElement[] = [];
  private chip = $('.chip');
  private tags = $('.tags');
  private stairs = $('.stairs');
  private panel = $('.panel');
  private cartCount = 0;
  private view: View = 'loading';
  private current: Product | null = null;
  private v3!: Vector3;
  private scr = { x: 0, y: 0, visible: false };
  private tagsWorld!: Vector3;
  private stairsWorld!: Vector3;
  private chipShown = false;

  constructor() {
    // Initial (pre-reveal) state, applied while the loader still covers the page,
    // so the reveal animation is the first and only time this UI appears.
    gsap.set('.hdr > *', { opacity: 0, y: -12 });
    gsap.set('.intro-title .line > span', { yPercent: 110 });
    gsap.set(['.intro-sub span', '.intro-count span', '.explore', '.intro-arrow'], { opacity: 0, y: 10 });
    gsap.set(['.tags', '.stairs'], { opacity: 0 });
  }

  bind(exp: Experience) {
    this.exp = exp;
    this.v3 = exp.vec();
    this.tagsWorld = exp.vec(-0.35, 2.3, 0.6);
    this.stairsWorld = exp.vec(-2.1, 1.28, 0.9);
    const ticksEl = $('.ticks');
    for (let i = 0; i < exp.slotCount; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tick';
      b.textContent = pad(i + 1);
      b.addEventListener('mouseenter', () => exp.focusIndex(i));
      b.addEventListener('focus', () => exp.focusIndex(i));
      b.addEventListener('click', () => exp.inspect(i));
      ticksEl.appendChild(b);
      this.ticks.push(b);
    }
    this.labelTicks();

    const explore = () => exp.explore();
    $('.explore').addEventListener('click', explore);
    $('.intro-arrow').addEventListener('click', explore);
    $('.back').addEventListener('click', () => exp.back());
    $('.logo').addEventListener('click', (e) => {
      e.preventDefault();
      if (this.view !== 'intro') exp.goIntro();
    });
    document.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) =>
      b.addEventListener('click', () => {
        const c = b.dataset.cat as CategoryKey | 'index';
        if (c === 'index') exp.goOverview();
        else exp.goCollection(c);
      }),
    );
    $('.p-close').addEventListener('click', () => exp.closeInspect());
    $('.p-prev').addEventListener('click', () => exp.step(-1));
    $('.p-next').addEventListener('click', () => exp.step(1));
    $('.p-add').addEventListener('click', () => this.addToCart());

    window.addEventListener('keydown', (e) => {
      if (this.view === 'intro' && (e.key === 'Enter' || e.key === 'ArrowDown') && document.activeElement === document.body) {
        exp.explore();
      } else if (this.view === 'inspect') {
        if (e.key === 'ArrowRight') exp.step(1);
        if (e.key === 'ArrowLeft') exp.step(-1);
      } else if (this.view === 'overview' || this.view === 'collection') {
        const h = exp.hovered;
        if (e.key === 'ArrowRight') exp.focusIndex(h < 0 ? 0 : h + 1);
        if (e.key === 'ArrowLeft') exp.focusIndex(h < 0 ? exp.slotCount - 1 : h - 1);
        if (e.key === 'Enter' && h >= 0 && !(document.activeElement instanceof HTMLButtonElement)) exp.inspect(h);
      }
      if (e.key === 'Escape') exp.back();
    });
  }

  private labelTicks() {
    if (!this.exp) return;
    this.ticks.forEach((b, i) => b.setAttribute('aria-label', `Inspect ${this.exp.slotProduct(i).name}`));
  }

  // ---------------------------------------------------------------- loader

  setProgress(p: number) {
    gsap.to(this.progress, {
      v: p,
      duration: 0.5,
      ease: 'power2.out',
      onUpdate: () => {
        $('.loader-count').textContent = String(Math.round(this.progress.v * 100)).padStart(3, '0');
        ($('.loader-bar i') as HTMLElement).style.transform = `scaleX(${this.progress.v})`;
      },
    });
  }

  /** Fade the loader out; `onReveal` fires as soon as its type is gone so the
   *  scene (which starts in the loader's exact colour) crossfades in underneath. */
  hideLoader(onReveal: () => void) {
    return new Promise<void>((resolve) => {
      gsap.timeline({ onComplete: resolve })
        .to(this.progress, { v: 1, duration: 0.3 })
        .to('.loader > *', { opacity: 0, y: -10, duration: 0.5, stagger: 0.05, ease: 'power2.in' })
        .add(onReveal)
        .to('.loader', { opacity: 0, duration: 0.8, ease: 'power1.inOut' }, '-=0.1')
        .set('.loader', { display: 'none' });
    });
  }

  // ---------------------------------------------------------------- intro

  private introIn(first: boolean) {
    const d = first ? 0.9 : 0.5;
    gsap.killTweensOf(['.intro-title .line > span', '.intro-sub span', '.intro-count span', '.hdr > *', '.explore', '.intro-arrow', '.tags', '.stairs']);
    const tl = gsap.timeline({ delay: first ? 0.5 : 0.7 });
    if (first) tl.to('.hdr > *', { opacity: 1, y: 0, duration: 1, stagger: 0.08, ease: 'power3.out' }, 0);
    tl.fromTo('.intro-title .line > span', { yPercent: 110, opacity: 1, filter: 'blur(0px)' }, { yPercent: 0, duration: 1.3, stagger: 0.1, ease: 'expo.out' }, 0.1)
      .fromTo(['.intro-sub span', '.intro-count span'], { opacity: 0, y: 10, filter: 'blur(0px)' }, { opacity: 1, y: 0, duration: 1, stagger: 0.06, ease: 'power3.out' }, 0.45)
      .fromTo(['.explore', '.intro-arrow'], { opacity: 0, y: 12, filter: 'blur(0px)' }, { opacity: 1, y: 0, duration: 1, stagger: 0.08, ease: 'power3.out' }, 0.7)
      .fromTo(['.tags', '.stairs'], { opacity: 0, filter: 'blur(10px)' }, { opacity: 1, filter: 'blur(0px)', duration: 1.4, stagger: 0.15, ease: 'power2.out' }, d);
  }

  private introOut() {
    gsap.killTweensOf(['.intro-title .line > span', '.intro-sub span', '.intro-count span', '.explore', '.intro-arrow', '.tags', '.stairs']);
    // Echo of the reference: type dissolves into blur as the camera pulls focus.
    gsap.to(['.intro-title .line > span', '.intro-sub span', '.intro-count span', '.explore', '.intro-arrow', '.tags', '.stairs'], {
      opacity: 0, filter: 'blur(14px)', duration: 0.8, stagger: 0.025, ease: 'power2.in',
    });
  }

  revealIntro() {
    this.introIn(true);
  }

  // ---------------------------------------------------------------- views

  onView(view: View, cat: CategoryKey) {
    const prev = this.view;
    this.view = view;
    const browse = view === 'overview' || view === 'collection';
    this.html.classList.toggle('is-intro', view === 'intro');
    this.html.classList.toggle('is-browse', browse);
    this.html.classList.toggle('is-inspect', view === 'inspect');
    this.html.classList.toggle('show-ticks', browse);
    this.html.classList.toggle('has-back', view !== 'intro' && view !== 'loading');

    if (prev === 'intro' && view !== 'intro') this.introOut();
    if (view === 'intro' && prev !== 'loading' && prev !== 'intro') this.introIn(false);

    if (browse) {
      const active = view === 'overview' ? 'index' : cat;
      document.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.cat === active);
        b.setAttribute('aria-pressed', String(b.dataset.cat === active));
      });
      $('.meta-cat').textContent = `${CATEGORY_LABEL[cat]} — ${CATALOG[cat].length} frames`;
      setTimeout(() => this.labelTicks(), 900);
    }

    if (prev === 'inspect' && view !== 'inspect') this.panelOut();
    this.panel.setAttribute('aria-hidden', String(view !== 'inspect'));
  }

  onFocus(product: Product | null, index: number) {
    this.html.classList.toggle('is-hovering', !!product);
    this.ticks.forEach((t, i) => t.classList.toggle('is-hidden', i === index));
    if (!product || this.view === 'inspect') {
      this.chip.classList.remove('on');
      this.chipShown = false;
      return;
    }
    $('.chip-name', this.chip).textContent = product.name;
    $('.chip-ref', this.chip).textContent = product.ref;
    $('.chip-price', this.chip).textContent = price(product.price);
    this.chip.classList.remove('on');
    void this.chip.offsetWidth;
    this.chip.classList.add('on');
    this.chipShown = true;
  }

  onInspect(p: Product, index: number, total: number) {
    this.chip.classList.remove('on');
    this.chipShown = false;
    const first = this.current === null || !this.html.classList.contains('is-inspect') || gsap.getProperty('.p-name', 'opacity') === 0;
    const fill = () => {
      this.current = p;
      $('.p-index').textContent = `${pad(index + 1)} / ${pad(total)}`;
      $('.p-ref').textContent = p.ref;
      $('.p-name').textContent = p.name;
      $('.p-line').textContent = p.line;
      $('.p-frame').textContent = p.frameLabel;
      $('.p-lens').textContent = p.lensLabel;
      $('.p-size').textContent = p.size;
      $('.p-weight').textContent = p.weight;
      $('.p-price').textContent = price(p.price);
      ($('.p-swatch') as HTMLElement).style.background = p.swatch;
      const add = $('.p-add');
      add.textContent = 'Add to cart';
      add.classList.remove('done');
    };
    const items = this.panel.children;
    gsap.killTweensOf(items);
    if (first) {
      fill();
      gsap.fromTo(items, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.9, stagger: 0.06, ease: 'power3.out', delay: 0.55 });
    } else {
      // swapping between frames: only the product block flips
      const swap = ['.p-ref', '.p-name', '.p-line', '.p-specs', '.p-buy'];
      gsap.to(swap, {
        opacity: 0, y: -8, duration: 0.28, stagger: 0.02, ease: 'power2.in',
        onComplete: () => {
          fill();
          gsap.fromTo(swap, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.05, ease: 'power3.out', delay: 0.25 });
        },
      });
      $('.p-index').textContent = `${pad(index + 1)} / ${pad(total)}`;
    }
  }

  private panelOut() {
    gsap.killTweensOf(this.panel.children);
    gsap.to(this.panel.children, { opacity: 0, y: 10, duration: 0.4, stagger: 0.02, ease: 'power2.in' });
    this.current = null;
  }

  private addToCart() {
    this.cartCount++;
    $('.cart-n').textContent = String(this.cartCount);
    const cart = $('.cart');
    cart.classList.remove('bump');
    void cart.offsetWidth;
    cart.classList.add('bump');
    const add = $('.p-add');
    add.textContent = 'Added ✓';
    add.classList.add('done');
  }

  // ---------------------------------------------------------------- per frame

  onFrame() {
    const exp = this.exp;
    const s = this.scr;
    if (this.html.classList.contains('show-ticks')) {
      for (let i = 0; i < this.ticks.length; i++) {
        exp.project(exp.labelPoint(i, this.v3), s);
        this.ticks[i].style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) translateX(-50%)`;
        this.ticks[i].style.visibility = s.visible ? '' : 'hidden';
      }
    }
    const f = exp.focusIndexValue;
    if (this.chipShown && f >= 0) {
      exp.project(exp.labelPoint(f, this.v3), s);
      this.chip.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) translateX(-50%)`;
    }
    if (this.view === 'intro' || this.view === 'overview') {
      exp.project(this.tagsWorld, s);
      this.tags.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`;
      exp.project(this.stairsWorld, s);
      this.stairs.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`;
    }
  }
}
