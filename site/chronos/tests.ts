import { $, $$, TAU, clamp, damp, touch } from './util';
import type { Clock } from './clock';

/** The timing machine: a strip of paper, a dot for every beat. How it slopes is how fast the watch runs. */
const POS: [string, number, number, string][] = [ // name, seconds a day, amplitude, drawing
  ['Dial up', 0.8, 284, '<circle r="15"/><path d="M0 0V-10M0 0L7 4"/>'], ['Dial down', 1.1, 282, '<circle r="15"/><circle r="5"/>'],
  ['Crown up', -0.6, 266, '<circle r="15"/><path d="M-3-15V-20H3V-15M0 0V-10"/>'], ['Crown left', 1.9, 263, '<circle r="15"/><path d="M-15-3H-20V3H-15M0 0V-10"/>'], ['Crown down', 2.4, 261, '<circle r="15"/><path d="M-3 15V20H3V15M0 0V-10"/>'], ['Crown right', -1.4, 265, '<circle r="15"/><path d="M15-3H20V3H15M0 0V-10"/>'],
];
export class Tests {
  private c = $<HTMLCanvasElement>('.strip'); private g = this.c.getContext('2d')!; private dots: { x: number; y: number; k: number }[] = []; private w = 0; private h = 0; private on = 0; private rate = 0.8; private amp = 284; private y = 0; private last = 0; private root = $('.tests'); private seen = false; private out: HTMLElement[] = [];
  constructor(clock: Clock) {
    $('.tests .row').innerHTML = POS.map(([n, , , d], i) => `<button type="button" role="radio" aria-checked="${!i}" tabindex="${i ? -1 : 0}" data-i="${i}"><svg viewBox="-22 -22 44 44" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true">${d}</svg><span>${n}</span></button>`).join('') + '<dl><dt>Rate</dt><dd></dd><dt>Amplitude</dt><dd></dd></dl>';
    this.out = $$('.tests dd'); const pick = (i: number) => { if (i === this.on) return; this.on = i; $$('.tests .row button').forEach((b, k) => { b.setAttribute('aria-checked', String(k === i)); b.tabIndex = k === i ? 0 : -1; }); };
    $('.tests .row').addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-i]'); if (b) pick(+b.dataset.i!); }); if (!touch) $('.tests .row').addEventListener('pointerover', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-i]'); if (b) pick(+b.dataset.i!); });
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; }).observe(this.root); clock.beat((n) => { if (!this.seen) return; this.y -= this.rate * 0.62; this.dots.push({ x: this.w, y: this.y + (Math.random() - 0.5) * 1.6, k: n % 2 }); this.last = 1; });
  }
  step(dt: number) {
    if (!this.seen) return; const { c, g } = this, w = c.clientWidth, h = c.clientHeight, d = Math.min(devicePixelRatio, 2); if (w !== this.w || h !== this.h) { this.w = w; this.h = h; c.width = w * d; c.height = h * d; this.dots = []; for (let x = 0; x < w; x += 13) this.dots.push({ x, y: ((w - x) / 13) * this.rate * 0.62 + (Math.random() - 0.5) * 1.6, k: Math.round(x / 13) % 2 }); this.y = 0; }
    const [, r, a] = POS[this.on]; this.rate = damp(this.rate, r, 5, dt); this.amp = damp(this.amp, a, 4, dt); this.last = damp(this.last, 0, 9, dt); const s = `${this.rate >= 0 ? '+' : '−'}${Math.abs(this.rate).toFixed(1)} s a day`, t = `${Math.round(this.amp)}°`; if (this.out[0].textContent !== s) this.out[0].textContent = s; if (this.out[1].textContent !== t) this.out[1].textContent = t;
    g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#f4f5f0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#0d17120f'; g.lineWidth = 1; g.beginPath(); for (let i = 1; i < 12; i++) { const y = Math.round((i / 12) * h) + 0.5; g.moveTo(0, y); g.lineTo(w, y); } g.stroke(); for (let x = w; x > 0; x -= 26) { g.fillStyle = '#c0cbbb'; g.beginPath(); g.arc(x - 13 - ((performance.now() / 1000) * 65) % 26, 9, 2.4, 0, TAU); g.arc(x - 13 - ((performance.now() / 1000) * 65) % 26, h - 9, 2.4, 0, TAU); g.fill(); }
    // The pen stays in the middle of the paper: the trace slides under it.
    const mid = h / 2; g.fillStyle = '#17206a'; for (const p of this.dots) { p.x -= dt * 65; const y = mid + (p.y - this.y) * 1.0 + (p.k ? 15 : -15); if (y > 16 && y < h - 16) { g.globalAlpha = clamp(p.x / 120); g.fillRect(p.x - 1.5, y - 1.5, 3, 3); } } g.globalAlpha = 1; while (this.dots.length && this.dots[0].x < -10) this.dots.shift();
    g.fillStyle = `rgba(179,18,63,${0.25 + 0.75 * this.last})`; g.fillRect(w - 3, mid - 34, 3, 68);
  }
}
