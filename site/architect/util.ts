export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** the same, with a softer start and stop */
export const sss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return clamp(t * t * t * (t * (t * 6 - 15) + 10)); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Spring {
  v = 0; constructor(public x = 0, public k = 120, public c = 20) {}
  to(t: number, dt: number) { const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((t - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; }
}
