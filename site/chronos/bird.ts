import { asset, clamp, damp, lerp, load, ramp, touch } from './util';

/** One second of a heron, on one plate. Five exposures stay on it; the sixth goes with the hand. */
export class Bird {
  u = 0; live = 0; private g: CanvasRenderingContext2D; private pics: HTMLImageElement[] = []; private trail: { u: number; a: number }[] = []; private w = 1; private h = 1; private clock = 0; private want = false; private flash = [0, 0, 0, 0, 0]; private lastFive = -1;
  constructor(private c: HTMLCanvasElement) { this.g = c.getContext('2d', { alpha: true })!; }
  async fetch() { if (this.want) return; this.want = true; this.pics = await Promise.all([0, 1, 2, 3, 4].map((i) => load(asset(`bird-${i}.webp`)))); const idle = () => new Promise<void>((ok) => ('requestIdleCallback' in window ? requestIdleCallback(() => ok(), { timeout: 1500 }) : setTimeout(ok, 60))); for (const p of this.pics) { await p.decode().catch(() => undefined); await idle(); this.g.globalAlpha = 0.004; this.g.drawImage(p, 0, 0); this.g.globalAlpha = 1; } }
  size(w: number, h: number) { this.w = w; this.h = h; const d = Math.min(devicePixelRatio, touch ? 1.5 : 1.5); this.c.width = w * d; this.c.height = h * d; this.g.setTransform(d, 0, 0, d, 0, 0); }
  private put(u: number, a: number) {
    if (a < 0.004) return; const { w, h, g } = this, tall = w / h < 0.85, size = tall ? w * 0.56 : Math.min(w * 0.275, h * 0.52), high = size * (897 / 779), tip = tall ? lerp(size * 0.86, w * 1.02, u) : lerp(w * 0.035 + size * 0.9, w * 0.985, u), y = h * (tall ? 0.56 : 0.585) - Math.sin(u * Math.PI) * h * 0.022 - u * h * 0.02;
    const k = clamp(u) * 4, i = Math.min(3, Math.floor(k)), f = k - i, s = f * f * (3 - 2 * f);
    for (const [n, al] of [[i, 1 - s], [i + 1, s]]) if (al > 0.01) { g.globalAlpha = Math.min(1, a * al); g.drawImage(this.pics[n], tip - size, y - high * 0.47, size, high); }
  }
  step(dt: number, t01: number, hand: number | null, shown: number) {
    if (!this.pics.length) return; const { g } = this; g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#0b110e'; g.fillRect(0, 0, this.w, this.h); if (shown <= 0.002) { this.clock = 0; return; }
    g.globalCompositeOperation = 'lighter'; this.clock += dt;
    // Without a hand it flies by itself, in exactly one second, then waits.
    const p = this.clock % 2.6, auto = clamp(p), to = hand ?? auto; this.u = hand === null ? (p > 1 ? lerp(this.u, 1, 0) : auto) : damp(this.u, to, 14, dt); this.live = damp(this.live, hand !== null || p < 1.25 ? 1 : 0, hand !== null ? 8 : 4, dt);
    const five = Math.floor(this.u * 4.999); if (five !== this.lastFive) { this.lastFive = five; if (this.flash[five] !== undefined) this.flash[five] = 1; }
    for (let i = 0; i < 5; i++) { this.flash[i] = damp(this.flash[i], 0, 3.2, dt); const near = Math.exp(-(((this.u - i / 4) / 0.09) ** 2)); this.put(i / 4, shown * (0.13 + 0.16 * ramp(0, 1, t01) + 0.42 * this.flash[i]) * (1 - near * 0.55 * this.live)); }
    const last = this.trail[this.trail.length - 1]; if (!last || Math.abs(last.u - this.u) > 0.034) this.trail.push({ u: this.u, a: 1 }); if (this.trail.length > 16) this.trail.shift();
    for (const x of this.trail) { x.a = damp(x.a, 0, 1.9, dt); if (Math.abs(x.u - this.u) > 0.012) this.put(x.u, shown * x.a * 0.2); }
    this.put(this.u, shown * this.live); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
}
