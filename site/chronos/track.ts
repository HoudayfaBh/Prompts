import { TAU, clamp, lerp, part } from './util';

/**
 * Sixty ticks. They are the ruler under the hero, the ring round the watch, the rays that cut the page,
 * the protractor round each wheel and the scale under the dial: always the same line, bent.
 */
export type Bend = { /** its top point, px */ x: number; y: number; /** length of the line */ len: number; /** how far it is closed, 0 a line, 1 a ring */ bend: number; /** tick lengths, inwards and outwards */ inn: number; out: number; a: number; /** how much of a turn is marked, in degrees */ arc: number };
export const bend = (x: number, y: number, len: number, b: number, inn: number, out: number, a = 1, arc = 0): Bend => ({ x, y, len, bend: b, inn, out, a, arc });
/** A ring of radius r round a point. */
export const ringAt = (x: number, y: number, r: number, inn: number, out: number, a = 1, arc = 0) => bend(x, y - r, r * TAU, 1, inn, out, a, arc);
export const mix = (a: Bend, b: Bend, t: number): Bend => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), len: lerp(a.len, b.len, t), bend: lerp(a.bend, b.bend, t), inn: lerp(a.inn, b.inn, t), out: lerp(a.out, b.out, t), a: lerp(a.a, b.a, t), arc: lerp(a.arc, b.arc, t) });

export class Track {
  private g: CanvasRenderingContext2D; w = 1; h = 1; d = 1; ink = '13,23,18'; ruby = '#b3123f';
  constructor(private c: HTMLCanvasElement) { this.g = c.getContext('2d')!; }
  size(w: number, h: number) { this.w = w; this.h = h; this.d = Math.min(devicePixelRatio, 2); this.c.width = w * this.d; this.c.height = h * this.d; }
  /** Where s (−.5 to .5 along the line) falls, and which way is out. */
  at(b: Bend, s: number) { const th = b.bend * TAU; if (th < 1e-3) return { x: b.x + b.len * s, y: b.y, nx: 0, ny: -1 }; const r = b.len / th, a = th * s; return { x: b.x + r * Math.sin(a), y: b.y + r * (1 - Math.cos(a)), nx: Math.sin(a), ny: -Math.cos(a) }; }
  draw(b: Bend, sec: number, o: { mark?: number; quiet?: DOMRect | null } = {}) {
    const { g, d } = this; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, this.w, this.h); if (b.a < 0.004) return; g.lineCap = 'butt';
    for (let i = 0; i < 60; i++) {
      const s = (((i + 30) % 60) - 30) / 60, p = this.at(b, s), big = i % 5 === 0, k = big ? 1 : 0.58, al = b.a * (big ? 0.85 : 0.5); g.strokeStyle = `rgba(${this.ink},${al})`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(p.x - p.nx * b.inn * k, p.y - p.ny * b.inn * k); g.lineTo(p.x + p.nx * b.out * (b.out > 60 ? 1 : k), p.y + p.ny * b.out * (b.out > 60 ? 1 : k)); g.stroke();
    }
    if (o.quiet) { const r = o.quiet; g.save(); g.globalCompositeOperation = 'destination-out'; g.filter = 'blur(26px)'; g.fillStyle = 'rgba(0,0,0,.96)'; g.fillRect(r.left - 22, r.top - 14, r.width + 44, r.height + 28); g.restore(); }
    if (b.arc > 0.0005) { const r = b.len / TAU; g.fillStyle = this.ruby; g.globalAlpha = b.a; if (b.arc >= 1) { g.beginPath(); g.arc(b.x, b.y + r, r + b.out * 0.62, -Math.PI / 2, -Math.PI / 2 + (Math.min(b.arc, 360) / 360) * TAU); g.arc(b.x, b.y + r, r - b.inn, -Math.PI / 2 + (Math.min(b.arc, 360) / 360) * TAU, -Math.PI / 2, true); g.fill(); } else { const t = -Math.PI / 2 + (b.arc / 360) * TAU, w = Math.max(1.4, (b.arc / 360) * TAU * r); g.strokeStyle = this.ruby; g.lineWidth = w; g.beginPath(); g.moveTo(b.x + Math.cos(t) * (r - b.inn), b.y + r + Math.sin(t) * (r - b.inn)); g.lineTo(b.x + Math.cos(t) * (r + b.out), b.y + r + Math.sin(t) * (r + b.out)); g.stroke(); } g.globalAlpha = 1; }
    const m = o.mark ?? 1; if (m > 0.01) { let f = (sec % 60) / 60; if (f > 0.5) f -= 1; const p = this.at(b, f), L = clamp(Math.max(b.inn, b.out), 0, 30); g.strokeStyle = this.ruby; g.globalAlpha = b.a * m; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x - p.nx * (b.inn > 2 ? L : 0), p.y - p.ny * (b.inn > 2 ? L : 0)); g.lineTo(p.x + p.nx * L * 1.5, p.y + p.ny * L * 1.5); g.stroke(); g.globalAlpha = 1; }
  }
}
export { part };
