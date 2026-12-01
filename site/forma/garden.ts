import type { Plate, Extra, Pose } from './plate';
import type { Line } from './content';
import { asset, clamp, damp, load, ramp, still, touch } from './util';

/** The hero: five plates growing on painted stems, which give way to the hand and swing back. */

// Where each stem's line runs through its picture, at the tip and at the foot.
const art = [{ tip: 0.521, foot: 0.506, w: 520 / 2240 }, { tip: 0.533, foot: 0.500, w: 620 / 2240 }, { tip: 0.489, foot: 0.477, w: 600 / 2240 }];
type Spec = { line: Line; x: number; y: number; r: number; stem: number; tx: number; ty: number };
const wide: Spec[] = [
  { line: 'saltimbanco', x: 0.500, y: 0.640, r: 0.093, stem: 1, tx: 0.08, ty: -0.08 },
  { line: 'falena', x: 0.200, y: 0.560, r: 0.062, stem: 2, tx: 0.06, ty: 0.26 },
  { line: 'limonaia', x: 0.338, y: 0.765, r: 0.066, stem: 0, tx: 0.16, ty: 0.18 },
  { line: 'lepre', x: 0.662, y: 0.780, r: 0.060, stem: 2, tx: 0.18, ty: -0.20 },
  { line: 'aragosta', x: 0.800, y: 0.585, r: 0.070, stem: 0, tx: 0.10, ty: -0.20 },
];
const high: Spec[] = [
  { line: 'saltimbanco', x: 0.50, y: 0.620, r: 0.215, stem: 1, tx: 0.10, ty: -0.08 },
  { line: 'falena', x: 0.185, y: 0.475, r: 0.125, stem: 2, tx: -0.10, ty: 0.30 },
  { line: 'limonaia', x: 0.200, y: 0.775, r: 0.155, stem: 0, tx: 0.16, ty: 0.22 },
  { line: 'lepre', x: 0.800, y: 0.815, r: 0.140, stem: 2, tx: 0.18, ty: -0.24 },
  { line: 'aragosta', x: 0.815, y: 0.490, r: 0.135, stem: 0, tx: -0.08, ty: -0.30 },
];
type Bud = { s: Spec; x: number; y: number; r: number; L: number; dx: number; v: number; phase: number; spin: number; px: number; py: number; extra: Extra | null; link: HTMLAnchorElement; hot: number };

export class Garden {
  buds: Bud[] = []; growing = false; grown = false; private age = 0;
  /** How far the plates are open, 0 to 1. `fly` takes one of them out of the garden and puts it where it is told. */
  open = 1; fly: { i: number; pose: Pose } | null = null;
  private g: CanvasRenderingContext2D; private pics: HTMLImageElement[] = []; private h = 1; private px = 1; private lx = -9999;
  constructor(private el: HTMLCanvasElement, plate: Plate, hold: HTMLElement, label: (l: Line) => string, pick: (l: Line, i: number) => void) {
    this.g = el.getContext('2d')!;
    art.forEach((_, i) => void load(asset(`stem-${i}.webp`)).then((p) => { this.pics[i] = p; }));
    this.buds = wide.map((s, i) => {
      const a = document.createElement('a'); a.className = 'bud'; a.href = '#choose'; a.innerHTML = `<span>${label(s.line)}</span>`; a.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); pick(s.line, i); }); a.addEventListener('pointerenter', () => void plate.load(s.line)); hold.append(a);
      return { s, x: 0, y: 0, r: 1, L: 1, dx: 0, v: 0, phase: i * 1.7, spin: i * 1.3, px: 0, py: 0, extra: i ? plate.extra(s.line, i === 2 || i === 3 ? 0.9 : -0.9) : null, link: a, hot: 0 };
    });
  }
  get ready() { return Promise.all(this.buds.map((b) => b.extra?.ready)); }
  resize(w: number, h: number, tall: boolean) {
    this.h = h; this.px = Math.min(devicePixelRatio, touch ? 1.25 : 1.5); this.el.width = Math.round(w * this.px); this.el.height = Math.round(h * this.px);
    const set = tall ? high : wide, k = tall ? w : Math.min(w, h * 1.72);
    this.buds.forEach((b, i) => { b.s = set[i]; b.x = w / 2 + (b.s.x - 0.5) * (tall ? w : w * 0.96); b.y = b.s.y * h; b.r = b.s.r * k; b.L = h * 1.02 - b.y; b.link.style.width = b.link.style.height = `${b.r * 2}px`; });
  }
  /** The swing a stem gets when its plate is lifted off. */
  kick(i: number, v: number) { this.buds[i].v += v; }
  /** How far up a stem has come, 0 to 1, and how far its plate has opened. */
  private up(i: number) { if (this.grown) return { g: 1, o: 1 }; const t = clamp((this.age - [0.35, 0.72, 0.5, 0.62, 0.86][i]) / 1.9), q = 1 - t; return { g: 1 - q * q * q * q, o: ramp(0.16, 0.92, t) }; }
  /** Where a plate is now, in the hero's own pixels. A young one is small, and turned edge-on like a bud. */
  at(i: number) { const b = this.buds[i], { g, o } = this.up(i), shut = 1 - o; return { x: b.x + b.dx * Math.pow(g, 1.7), y: b.y + b.L * (1 - g) + (b.dx * b.dx) / (2.6 * b.L), r: b.r * (0.16 + 0.84 * o) * ramp(0, 0.12, g), tx: b.s.tx - Math.abs(b.v) / 4200 - shut * 1.42, ty: b.s.ty * o + shut * (i % 2 ? 0.5 : -0.5) + clamp(b.v / 1100 + (b.dx / b.L) * 0.8, -0.7, 0.7), o }; }
  finish() { this.growing = this.grown = true; }
  update(dt: number, t: number, scroll: number, mx: number, my: number, seen: boolean, picked: number) {
    const g = this.g, hero = my + scroll, vx = this.lx < -999 ? 0 : clamp((mx - this.lx) / Math.max(dt, 0.004), -2600, 2600); this.lx = mx;
    if (this.growing && !this.grown) { this.age += dt; if (this.age > 2.9) this.grown = true; }
    const on = scroll < this.h;
    this.buds.forEach((b, i) => {
      const c = this.at(i);
      const young = 1 - this.up(i).o;
      if (seen && !touch && !still && this.grown) {
        // The hand pushes the plate if it touches it, and the stem if it brushes that.
        const dx = c.x - mx, dy = c.y - hero, d = Math.hypot(dx, dy), low = hero > c.y, k = low ? clamp((b.y + b.L - hero) / b.L) : 1, sx = b.x + b.dx * Math.pow(k, 1.7);
        const near = Math.max(1 - d / (c.r * 1.75), low ? 1 - Math.abs(mx - sx) / (c.r * 0.9) : 0); b.hot = damp(b.hot, clamp(near), 8, dt);
        if (near > 0) b.v += (vx * 5.6 * near * (low ? 0.35 + 0.65 * k : 1) + Math.sign(dx || 1) * near * 260) * dt;
      }
      const wind = still ? 0 : (Math.sin(t * 0.9 + b.phase) + Math.sin(t * 0.53 + b.phase * 2.1) * 0.7) * (touch ? 5 : 8) * (b.L / this.h + 0.35);
      b.v += ((wind - b.dx) * 24 - b.v * 2.4) * dt; b.v = clamp(b.v, -1100, 1100); b.dx = clamp(b.dx + b.v * dt, -b.L * 0.62, b.L * 0.62); b.spin -= dt * (0.16 + Math.abs(b.v) / 420 + young * 3.4);
      const n = this.at(i); b.link.style.transform = `translate3d(${(n.x - b.r).toFixed(1)}px,${(n.y - b.r).toFixed(1)}px,0)`;
      if (b.extra && this.fly?.i === i) { b.extra.on = true; b.extra.spin = b.spin; b.extra.pose = this.fly.pose; }
      else if (b.extra) { b.extra.on = on && this.growing && this.open > 0.02; b.extra.spin = b.spin; b.extra.pose = { x: n.x, y: n.y - scroll, r: n.r * (1 + b.hot * 0.06) * this.open, tiltX: n.tx, tiltY: n.ty, flip: 0, shadow: 0.85 * (1 - young * 0.6) }; }
    });
    if (!on || this.pics.filter(Boolean).length < 3) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.el.width, this.el.height); if (!this.growing) return;
    const N = touch ? 16 : 28, order = [1, 4, 2, 3, 0];
    for (const i of order) {
      // A growing stem is the whole stem, drawn small: nothing is cut, it only comes up.
      const b = this.buds[i], a = art[b.s.stem], pic = this.pics[b.s.stem], { g: up } = this.up(i), top = (i === picked ? b.L + 2 : b.L) * up, w = Math.max(a.w * b.L, b.r * 1.5) * (0.22 + 0.78 * up); if (up <= 0.01) continue;
      for (let k = 0; k < N; k++) {
        const t0 = k / N, t1 = (k + 1) / N;
        const o0 = b.dx * Math.pow(t0 * up, 1.7), o1 = b.dx * Math.pow(t1 * up, 1.7), y0 = b.y + b.L - top * t0, y1 = b.y + b.L - top * t1, line = a.foot + (a.tip - a.foot) * ((t0 + t1) / 2), sh = y0 - y1; if (sh <= 0) break;
        // Each slice leans to meet the next one.
        g.setTransform(this.px, 0, (-(o1 - o0) / (top / N)) * this.px, this.px, (b.x + o0 - line * w) * this.px + ((o1 - o0) / (top / N)) * y0 * this.px, 0);
        const ih = pic.naturalHeight / N; g.drawImage(pic, 0, pic.naturalHeight * (1 - t1), pic.naturalWidth, ih, 0, y1 - 0.4, w, sh + 0.8);
      }
    }
  }
}
