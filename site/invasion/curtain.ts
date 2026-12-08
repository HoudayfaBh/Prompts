// The kudzu curtain: vines run out of the pinned kudzu, leaves open along them until the whole
// screen is leaves, then the leaves let go and fall away to show the forest plate underneath.
import { rng, Surface } from './roots';

type Leaf = { x: number; y: number; r: number; s: number; t: number; i: number; d: number; spin: number; drift: number };
type Vine = { pts: number[]; t0: number; t1: number; w: number };

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const back = (k: number) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

export class Curtain {
  private s: Surface;
  private leaves: Leaf[] = [];
  private vines: Vine[] = [];
  private cells: HTMLCanvasElement[] = [];
  private last = '';
  constructor(el: HTMLCanvasElement, atlas: HTMLImageElement, private phone: boolean) {
    this.s = new Surface(el, phone ? 1.5 : 2);
    // cut the atlas into six leaf sprites once
    // six leaves, then the same six in shade, so the cover has depth
    for (let i = 0; i < 12; i++) {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const x = c.getContext('2d')!;
      x.drawImage(atlas, (i % 3) * 256, Math.floor((i % 6) / 3) * 256, 256, 256, 0, 0, 256, 256);
      if (i >= 6) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(22, 19, 15, 0.42)'; x.fillRect(0, 0, 256, 256); }
      this.cells.push(c);
    }
  }

  /** origin: where the vines come out (the kudzu specimen), in CSS px. */
  build(ox: number, oy: number) {
    this.s.fit();
    const W = this.s.w, H = this.s.h, r = rng(4242);
    this.leaves = []; this.vines = [];
    const samples: number[] = [];   // x, y, t of every vine point
    const n = this.phone ? 5 : 7;
    for (let v = 0; v < n; v++) {
      const pts: number[] = [];
      let x = ox + (r() - 0.5) * 60, y = oy + (r() - 0.5) * 60;
      let ang = Math.PI * (0.62 + (v / (n - 1)) * 0.62) + (r() - 0.5) * 0.3;   // fan out left and down
      const t0 = v * 0.035 + r() * 0.04, len = Math.hypot(W, H) * (0.75 + r() * 0.45), step = 9;
      let t = t0; const speed = len / (0.5 + r() * 0.12);
      const ph = r() * 6.28, wob = 0.05 + r() * 0.05;
      for (let d = 0; d < len; d += step) {
        ang += Math.sin(d * 0.012 + ph) * wob;
        x += Math.cos(ang) * step; y += Math.sin(ang) * step;
        t += step / speed;
        pts.push(x, y, t); samples.push(x, y, t);
      }
      this.vines.push({ pts, t0, t1: t, w: 3.2 + r() * 2.4 });
      // leaves along the vine, alternating sides
      for (let k = 6; k < pts.length / 3; k += 4 + Math.floor(r() * 3)) {
        const i = k * 3, a = Math.atan2(pts[i + 1] - pts[i - 2], pts[i] - pts[i - 3]);
        const side = (k & 1) ? 1 : -1;
        this.leaves.push({ x: pts[i] + Math.cos(a + side * 1.57) * 18, y: pts[i + 1] + Math.sin(a + side * 1.57) * 18, r: a + side * (1.1 + r() * 0.5), s: (this.phone ? 62 : 78) + r() * 46, t: pts[i + 2] + 0.02, i: Math.floor(r() * 6), d: 0, spin: 0, drift: 0 });
      }
    }
    // the cover: a jittered grid, each leaf opening when the nearest vine has passed near it
    const cell = this.phone ? 74 : 96, size = cell * 1.9;
    for (let gy = -0.5; gy < H / cell + 1; gy++) for (let gx = -0.5; gx < W / cell + 1; gx++) {
      const x = (gx + r() * 0.8) * cell, y = (gy + r() * 0.8) * cell;
      let best = 9;
      for (let j = 0; j < samples.length; j += 6) {
        const d = Math.hypot(samples[j] - x, samples[j + 1] - y);
        const tt = samples[j + 2] + d / 1700;
        if (tt < best) best = tt;
      }
      this.leaves.push({ x, y, r: r() * 6.28, s: size * (0.85 + r() * 0.35), t: best, i: Math.floor(r() * 6) + (r() < 0.45 ? 6 : 0), d: 0, spin: 0, drift: 0 });
    }
    // normalise time so the last leaf is open at 1
    let tm = 0; for (const l of this.leaves) tm = Math.max(tm, l.t);
    const k = 0.97 / tm;
    for (const l of this.leaves) {
      l.t *= k;
      l.d = clamp(0.08 + (l.y / H) * -0.05 + r() * 0.55, 0, 0.62);   // when it lets go
      l.spin = (r() - 0.5) * 7; l.drift = (r() - 0.5) * 260;
    }
    for (const v of this.vines) { v.t0 *= k; v.t1 *= k; for (let i = 2; i < v.pts.length; i += 3) v.pts[i] *= k; }
    this.leaves.sort((a, b) => a.t - b.t);
    this.last = '';
  }

  /** grow 0..1 covers the screen; fall 0..1 drops the leaves. */
  draw(grow: number, fall: number) {
    const key = grow.toFixed(4) + '|' + fall.toFixed(4);
    if (key === this.last) return;
    this.last = key;
    const c = this.s.c, H = this.s.h;
    this.s.clear();
    if (grow <= 0) return;
    // dark wine behind the leaves once the screen is nearly covered, so no gap shows the drawer
    const under = clamp((grow - 0.86) / 0.14) * (1 - clamp(fall / 0.12));
    if (under > 0) { c.globalAlpha = under; c.fillStyle = '#2A0B1A'; c.fillRect(0, 0, this.s.w, H); c.globalAlpha = 1; }
    // vines
    const vineA = 1 - clamp(fall / 0.1);
    if (vineA > 0) {
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (const pass of [0, 1]) {
        for (const v of this.vines) {
          if (grow < v.t0) continue;
          c.beginPath();
          const p = v.pts;
          c.moveTo(p[0], p[1]);
          for (let i = 3; i < p.length; i += 3) { if (p[i + 2] > grow) break; c.lineTo(p[i], p[i + 1]); }
          c.globalAlpha = vineA;
          c.strokeStyle = pass ? '#E2177D' : '#16130F';
          c.lineWidth = pass ? v.w * 0.55 : v.w + 2.2;
          c.stroke();
        }
      }
      c.globalAlpha = 1;
    }
    // leaves
    for (const l of this.leaves) {
      if (grow < l.t) break;
      const open = clamp((grow - l.t) / 0.07);
      let s = l.s * back(open) * 0.5;
      if (s <= 0.5) continue;
      let x = l.x, y = l.y, rot = l.r, a = 1;
      const f = clamp((fall - l.d) / 0.38);
      if (f > 0) {
        const g = f * f;
        y += g * H * 1.25; x += Math.sin(f * 5 + l.spin) * 40 * f + l.drift * g;
        rot += l.spin * f; s *= 1 - 0.25 * f;
        a = 1 - clamp((f - 0.7) / 0.3);
        if (a <= 0) continue;
      }
      c.globalAlpha = a;
      c.setTransform(this.s.dpr * Math.cos(rot), this.s.dpr * Math.sin(rot), -this.s.dpr * Math.sin(rot), this.s.dpr * Math.cos(rot), x * this.s.dpr, y * this.s.dpr);
      c.drawImage(this.cells[l.i], -s, -s, s * 2, s * 2);
    }
    c.globalAlpha = 1;
    c.setTransform(this.s.dpr, 0, 0, this.s.dpr, 0, 0);
  }

  fit() { this.s.fit(); this.last = ''; }
}
