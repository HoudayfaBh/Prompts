// The quay: paper streamers thrown from the crowd to the ship's rail, and the confetti that goes with them.
// Each streamer is a verlet rope in screen pixels. Point 0 is held in a hand on the quay, the last point is caught on the rail.
// When the ship pulls away the rope stretches until it snaps in two: one half hangs from the hand, the other trails from the ship.

export type Anchor = { on: 'ship' | 'crowd'; u: number; v: number };
export type Place = (a: Anchor) => [number, number];

const N = 26;
const colours = [[.93, .77, .38], [.86, .38, .3], [.96, .93, .84], [.45, .69, .6], [.94, .62, .62], [.62, .82, .85], [.96, .72, .35], [.7, .2, .25]];

type Rope = {
  p: Float32Array; q: Float32Array; n: number;
  hand?: Anchor; rail?: Anchor;
  seg: number; col: number[]; phase: number;
  fly?: { t: number; dur: number; to: Anchor; dist: number };
  shipScale0?: number;
};
type Flake = { x: number; y: number; vx: number; vy: number; a: number; spin: number; s: number; col: number[]; life: number; ph: number };

export class Quay {
  ropes: Rope[] = [];
  flakes: Flake[] = [];
  private buf = new Float32Array(6 * 6 * 60 * N + 6 * 6 * 900);
  private t = 0;

  clear() { this.ropes.length = 0; this.flakes.length = 0; }

  /** A streamer thrown from a hand on the quay toward a point on the rail. */
  throw(hand: Anchor, to: Anchor, place: Place, unit: number) {
    const [hx, hy] = place(hand), [tx, ty] = place(to);
    const p = new Float32Array(N * 2), q = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { p[i * 2] = q[i * 2] = hx; p[i * 2 + 1] = q[i * 2 + 1] = hy; }
    const dist = Math.hypot(tx - hx, ty - hy);
    this.ropes.push({ p, q, n: N, hand, seg: 0, col: colours[Math.floor(Math.random() * colours.length)], phase: Math.random() * 6, fly: { t: 0, dur: .55 + Math.random() * .2, to, dist } });
    if (this.ropes.length > 70) this.ropes.shift();
    this.burst(hx, hy - 10 * unit, 14, unit);
  }

  /** A handful of confetti from a point. */
  burst(x: number, y: number, n: number, unit: number, up = 1) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - .5) * 1.8;
      const v = (180 + Math.random() * 340) * unit * up;
      this.flakes.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: Math.random() * 6, spin: (Math.random() - .5) * 14, s: (4 + Math.random() * 4) * unit, col: colours[Math.floor(Math.random() * colours.length)], life: 4 + Math.random() * 2, ph: Math.random() * 6 });
    }
    if (this.flakes.length > 850) this.flakes.splice(0, this.flakes.length - 850);
  }

  /** Confetti falling from above the screen (the finale). */
  rain(W: number, n: number, unit: number) {
    for (let i = 0; i < n; i++) this.flakes.push({ x: Math.random() * W, y: -20 * unit, vx: (Math.random() - .5) * 40 * unit, vy: 60 * unit, a: Math.random() * 6, spin: (Math.random() - .5) * 10, s: (4 + Math.random() * 5) * unit, col: colours[Math.floor(Math.random() * colours.length)], life: 9, ph: Math.random() * 6 });
    if (this.flakes.length > 850) this.flakes.splice(0, this.flakes.length - 850);
  }

  /** shipScale: how big the ship is now (1 at the quay); water(x): the sea's surface under the ship at x; drift: how fast the ship is going. */
  step(dt: number, place: Place, unit: number, shipScale: number, water: number, drift: number) {
    if (dt <= 0) return;
    this.t += dt;
    const g = 1500 * unit, d2 = dt * dt;
    const born: Rope[] = [];
    for (const r of this.ropes) {
      const { p, q, n } = r;
      // flight: the end unrolls along an arc to the rail
      let endPin: [number, number] | null = null;
      if (r.fly) {
        r.fly.t += dt;
        const e = Math.min(1, r.fly.t / r.fly.dur), s = 1 - (1 - e) * (1 - e);
        const [hx, hy] = place(r.hand!), [tx, ty] = place(r.fly.to);
        endPin = [hx + (tx - hx) * s, hy + (ty - hy) * s - Math.sin(Math.PI * s) * r.fly.dist * .32];
        r.seg = r.fly.dist * 1.1 / (n - 1) * Math.min(1, s * 1.15 + .05);
        if (e >= 1) { r.rail = r.fly.to; r.fly = undefined; }
      }
      const scale = r.shipScale0 ? shipScale / r.shipScale0 : 1;
      const seg = r.seg * (r.hand ? 1 : scale);
      const wind = r.hand ? 0 : drift * 900 * unit;
      // verlet
      for (let i = 0; i < n; i++) {
        const x = p[i * 2], y = p[i * 2 + 1];
        const vx = (x - q[i * 2]) * .985, vy = (y - q[i * 2 + 1]) * .985;
        q[i * 2] = x; q[i * 2 + 1] = y;
        const flutter = Math.sin(this.t * 3.1 + i * .7 + r.phase) * 120 * unit;
        p[i * 2] = x + vx + (wind + flutter * .3) * d2 * scale;
        p[i * 2 + 1] = y + vy + g * d2 * Math.max(scale, .2);
      }
      const pin = () => {
        if (r.hand) { const [x, y] = place(r.hand); p[0] = x; p[1] = y; }
        const end = endPin ?? (r.rail ? place(r.rail) : null);
        if (end) { p[(n - 1) * 2] = end[0]; p[(n - 1) * 2 + 1] = end[1]; }
      };
      for (let it = 0; it < 10; it++) {
        pin();
        for (let i = 0; i < n - 1; i++) {
          const ax = p[i * 2], ay = p[i * 2 + 1], bx = p[i * 2 + 2], by = p[i * 2 + 3];
          const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1e-6;
          if (l < seg) continue;            // paper does not push, it only pulls
          const k = (l - seg) / l * .5;
          p[i * 2] += dx * k; p[i * 2 + 1] += dy * k; p[i * 2 + 2] -= dx * k; p[i * 2 + 3] -= dy * k;
        }
      }
      pin();
      // streamers that trail from the ship float on the sea
      if (!r.hand) for (let i = 0; i < n; i++) if (p[i * 2 + 1] > water) { p[i * 2 + 1] = water; q[i * 2 + 1] = water; q[i * 2] = p[i * 2] - (p[i * 2] - q[i * 2]) * .3; }
      // a streamer caught on both ends snaps once the ship has pulled it too far
      if (r.hand && r.rail && !r.fly) {
        const len = Math.hypot(p[(n - 1) * 2] - p[0], p[(n - 1) * 2 + 1] - p[1]);
        // stretched too far, or simply left behind once the ship is small (on a tall screen it goes up more than away)
        if (len > r.seg * (n - 1) * (1.12 + (r.phase % 1) * .25) || (shipScale < .5 && Math.random() < dt * 2.5)) {
          const k = Math.floor(n * (.35 + Math.random() * .3));
          const a = { p: p.slice(0, (k + 1) * 2), q: q.slice(0, (k + 1) * 2), n: k + 1, hand: r.hand, seg: r.seg, col: r.col, phase: r.phase };
          const b = { p: p.slice(k * 2), q: q.slice(k * 2), n: n - k, rail: r.rail, seg: r.seg, col: r.col, phase: r.phase + k * .55, shipScale0: shipScale };
          r.n = 0; born.push(a, b);
          this.burst(p[k * 2], p[k * 2 + 1], 3, unit, .4);
        }
      }
    }
    this.ropes = this.ropes.filter((r) => r.n > 0).concat(born);
    // confetti: drag, flutter, and gone when old
    for (const f of this.flakes) {
      f.vx *= Math.exp(-dt * 1.6); f.vy = f.vy * Math.exp(-dt * 2.2) + 260 * unit * dt;
      f.x += (f.vx + Math.sin(this.t * 2.3 + f.ph) * 40 * unit) * dt; f.y += f.vy * dt; f.a += f.spin * dt; f.life -= dt;
    }
    this.flakes = this.flakes.filter((f) => f.life > 0);
  }

  /** Triangles for every ribbon and flake; returns the vertex count. */
  build(unit: number, shipScale: number, alpha: number): [Float32Array, number] {
    const b = this.buf; let k = 0;
    const put = (x: number, y: number, c: number[], s: number, a: number) => { b[k++] = x; b[k++] = y; b[k++] = c[0] * s; b[k++] = c[1] * s; b[k++] = c[2] * s; b[k++] = a; };
    for (const r of this.ropes) {
      const { p, n } = r;
      const w = 6.2 * unit * (r.shipScale0 ? Math.max(.25, shipScale / r.shipScale0) : 1);
      let lx = 0, ly = 0, lr = 0, ls = 0, rx = 0, ry = 0;
      for (let i = 0; i < n; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
        let tx = p[i1 * 2] - p[i0 * 2], ty = p[i1 * 2 + 1] - p[i0 * 2 + 1];
        const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        const twist = Math.cos(i * .62 + r.phase);
        const hw = w * (.3 + .7 * Math.abs(twist)), shade = .62 + .38 * Math.abs(twist) + (twist > 0 ? .05 : -.05);
        const ax = p[i * 2] - ty * hw, ay = p[i * 2 + 1] + tx * hw, cx = p[i * 2] + ty * hw, cy = p[i * 2 + 1] - tx * hw;
        if (i > 0 && k < b.length - 72) {
          put(lx, ly, r.col, ls, alpha); put(rx, ry, r.col, ls, alpha); put(ax, ay, r.col, shade, alpha);
          put(rx, ry, r.col, ls, alpha); put(cx, cy, r.col, shade, alpha); put(ax, ay, r.col, shade, alpha);
        }
        lx = ax; ly = ay; rx = cx; ry = cy; ls = shade; lr = hw;
      }
      void lr;
    }
    for (const f of this.flakes) {
      if (k >= b.length - 72) break;
      const fade = Math.min(1, f.life * .8) * alpha;
      const c = Math.cos(f.a), s = Math.sin(f.a), flip = Math.cos(f.a * 1.7 + f.ph);
      const hx = f.s * .5, hy = f.s * .32 * Math.abs(flip) + .5;
      const pts = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => [f.x + x * c - y * s, f.y + x * s + y * c]);
      const sh = .7 + .3 * Math.abs(flip);
      put(pts[0][0], pts[0][1], f.col, sh, fade); put(pts[1][0], pts[1][1], f.col, sh, fade); put(pts[2][0], pts[2][1], f.col, sh, fade);
      put(pts[0][0], pts[0][1], f.col, sh, fade); put(pts[2][0], pts[2][1], f.col, sh, fade); put(pts[3][0], pts[3][1], f.col, sh, fade);
    }
    return [b, k / 6];
  }
}
