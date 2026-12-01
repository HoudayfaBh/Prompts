import type { Plate } from './plate';

export const pigments = [
  { id: 'cobalt', name: 'Cobalt', color: [27, 42, 134] }, { id: 'antimony', name: 'Antimony', color: [238, 178, 10] }, { id: 'iron', name: 'Iron', color: [196, 32, 14] },
  { id: 'copper', name: 'Copper', color: [32, 106, 58] }, { id: 'manganese', name: 'Manganese', color: [58, 20, 54] },
] as const;

/** Pigment on a blank plate. Everything is drawn in the plate's own space, so a still hand makes a ring. */
export class Wheel {
  readonly canvas = document.createElement('canvas');
  pigment = 0; width = 0.05; down = false; strokes = 0; dirty = false;
  private g: CanvasRenderingContext2D; private last: [number, number] | null = null; private load = 1; private hairs: number[] = [];
  private undoStack: HTMLCanvasElement[] = []; private pool: HTMLCanvasElement[] = [];
  constructor() { this.canvas.width = this.canvas.height = 1024; this.g = this.canvas.getContext('2d')!; this.newHairs(); }
  /** Copies are kept as canvases, so that nothing is ever read back from the GPU. */
  private keep() { let c = this.pool.pop(); if (!c) { c = document.createElement('canvas'); c.width = c.height = 1024; } const g = c.getContext('2d')!; g.clearRect(0, 0, 1024, 1024); g.drawImage(this.canvas, 0, 0); return c; }
  private newHairs() { this.hairs = Array.from({ length: 22 }, () => Math.random()); }
  begin() { this.undoStack.push(this.keep()); if (this.undoStack.length > 6) this.pool.push(this.undoStack.shift()!); this.down = true; this.last = null; this.load = 1; this.strokes++; this.newHairs(); }
  end() { this.down = false; this.last = null; }
  undo() { const d = this.undoStack.pop(); if (d) { this.g.clearRect(0, 0, 1024, 1024); this.g.drawImage(d, 0, 0); this.pool.push(d); this.strokes = Math.max(0, this.strokes - 1); this.dirty = true; } }
  clear() { this.g.clearRect(0, 0, 1024, 1024); this.pool.push(...this.undoStack); this.undoStack = []; this.strokes = 0; this.dirty = true; }
  stroke(p: [number, number], dt: number) {
    const rad = Math.hypot(p[0], p[1]); if (rad > 0.985) { this.last = null; return; }
    const a = this.last; this.last = p; if (!a) return;
    // Follow the arc rather than the chord, so slow frames still make a round band.
    const a0 = Math.atan2(a[1], a[0]), a1 = Math.atan2(p[1], p[0]); const r0 = Math.hypot(a[0], a[1]); let da = a1 - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    const len = Math.hypot(p[0] - a[0], p[1] - a[1]); const arc = rad > 0.08 && r0 > 0.08 && Math.abs(da) < 1.2;
    this.load = Math.max(0.42, this.load - len * 0.018 - dt * 0.01);
    const [r, g, b] = pigments[this.pigment].color, W = this.width * 512, c = this.g;
    const n2 = Math.max(1, Math.ceil((len * 512) / 1.1)); c.save(); c.beginPath(); c.arc(512, 512, 502, 0, 7); c.clip();
    // Stamps one thin row of bristles after another: some loaded, some nearly dry, and pigment pooled at both edges.
    const hw = W / this.hairs.length;
    for (let i = 1; i <= n2; i++) {
      const t = i / n2; let x: number, y: number, an: number;
      if (arc) { const th = a0 + da * t, rr = (r0 + (rad - r0) * t) * 512; x = 512 + Math.cos(th) * rr; y = 512 - Math.sin(th) * rr; an = -th; }
      else { x = 512 + (a[0] + (p[0] - a[0]) * t) * 512; y = 512 - (a[1] + (p[1] - a[1]) * t) * 512; an = Math.atan2(-(p[1] - a[1]), p[0] - a[0]) + Math.PI / 2; }
      c.setTransform(Math.cos(an), Math.sin(an), -Math.sin(an), Math.cos(an), x, y);
      c.fillStyle = `rgba(${r},${g},${b},${0.42 * this.load})`; c.fillRect(-W * 0.48, -1, W * 0.96, 2);
      for (let k = 0; k < this.hairs.length; k++) { const h = this.hairs[k], e = Math.abs((k + 0.5) / this.hairs.length - 0.5) * 2, dark = e > 0.9 ? 0.55 : h > 0.6 ? 0.74 : 1; if (h < 0.22 * (1.5 - this.load)) continue; c.fillStyle = `rgba(${r * dark | 0},${g * dark | 0},${b * dark | 0},${(0.12 + h * 0.3 + (e > 0.9 ? 0.2 : 0)) * this.load})`; c.fillRect(k * hw - W / 2, -0.9, hw * (0.7 + h * 0.6), 1.8); }
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.restore(); this.dirty = true;
  }
  /** Uploads to the plate when something changed. */
  sync(plate: Plate) { if (this.dirty) { plate.paint.needsUpdate = true; this.dirty = false; } }
  /** A small picture of the painted plate, for the bag. */
  snapshot(size = 360) {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!; const s = size / 2;
    g.fillStyle = '#b58a63'; g.beginPath(); g.arc(s, s, s - 1, 0, 7); g.fill(); g.fillStyle = '#f1efe8'; g.beginPath(); g.arc(s, s, s * 0.978, 0, 7); g.fill(); g.drawImage(this.canvas, 0, 0, size, size);
    const l = g.createRadialGradient(s, s, s * 0.58, s, s, s * 0.74); l.addColorStop(0, 'rgba(20,20,50,0)'); l.addColorStop(0.5, 'rgba(20,20,50,.13)'); l.addColorStop(1, 'rgba(20,20,50,0)'); g.fillStyle = l; g.beginPath(); g.arc(s, s, s - 1, 0, 7); g.fill();
    return c.toDataURL('image/webp', 0.85);
  }
}
