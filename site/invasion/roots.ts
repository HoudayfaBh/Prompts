// Procedural roots, runners and tendrils, drawn into a 2D canvas.
// A network is built once as segments with a birth time; drawing it at time T shows
// everything that has grown by then (the newest segment partly), so scroll can scrub it.

export const rng = (seed: number) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export type Grow = {
  x: number; y: number; ang: number;        // start, heading (radians, 0 = right, +y down)
  len: number;                              // steps
  width: number;                            // px at the base
  step?: number;                            // px per step
  wander?: number;                          // random turn per step
  aim?: number; pull?: number;              // heading it drifts toward, and how hard
  branch?: number;                          // branch chance per step
  spread?: number;                          // branch angle
  depth?: number; maxDepth?: number;
  t0?: number; speed?: number;              // birth time, px per unit time
  ink?: number;                             // palette index
  curl?: number;                            // end with a tendril curl of this many turns
};

export class Network {
  // x0 y0 x1 y1 t0 t1 width ink
  private s: number[] = [];
  private n = 0;
  tMax = 0;
  private r: () => number;
  constructor(seed = 1) { this.r = rng(seed); }

  clear() { this.s.length = 0; this.n = 0; this.tMax = 0; }

  grow(g: Grow) {
    const r = this.r;
    const step = g.step ?? 4, speed = g.speed ?? 400, depth = g.depth ?? 0, maxDepth = g.maxDepth ?? 3;
    let { x, y, ang } = g, t = g.t0 ?? 0;
    const wander = g.wander ?? 0.18, pull = g.pull ?? 0, aim = g.aim ?? ang;
    for (let i = 0; i < g.len; i++) {
      const k = i / g.len;
      ang += (r() - 0.5) * wander * 2;
      if (pull) { let d = aim - ang; d = Math.atan2(Math.sin(d), Math.cos(d)); ang += d * pull; }
      const nx = x + Math.cos(ang) * step, ny = y + Math.sin(ang) * step;
      const dt = step / speed;
      this.push(x, y, nx, ny, t, t + dt, Math.max(0.45, g.width * (1 - 0.82 * k)), g.ink ?? 0);
      x = nx; y = ny; t += dt;
      if (depth < maxDepth && r() < (g.branch ?? 0.03) * (1 - k * 0.5)) {
        const side = r() < 0.5 ? -1 : 1, sp = g.spread ?? 0.8;
        this.grow({ ...g, x, y, ang: ang + side * sp * (0.6 + r() * 0.7), len: Math.floor(g.len * (1 - k) * (0.3 + r() * 0.45)), width: g.width * (1 - 0.82 * k) * 0.62, depth: depth + 1, t0: t, aim: g.aim !== undefined ? g.aim + side * 0.3 : undefined, curl: g.curl ? g.curl * 0.7 : 0 });
      }
    }
    if (g.curl) {   // a tendril tip: a tightening spiral
      const turns = g.curl, n = Math.round(26 * turns), dir = r() < 0.5 ? -1 : 1;
      let rad = step * 2.2;
      for (let i = 0; i < n; i++) {
        ang += dir * (0.32 + i / n * 0.25);
        rad *= 0.985;
        const nx = x + Math.cos(ang) * rad * 0.5, ny = y + Math.sin(ang) * rad * 0.5;
        const dt = rad * 0.5 / speed;
        this.push(x, y, nx, ny, t, t + dt, 0.6, g.ink ?? 0);
        x = nx; y = ny; t += dt;
      }
    }
    return t;
  }

  private push(x0: number, y0: number, x1: number, y1: number, t0: number, t1: number, w: number, ink: number) {
    this.s.push(x0, y0, x1, y1, t0, t1, w, ink); this.n++;
    if (t1 > this.tMax) this.tMax = t1;
  }

  /** Draw everything grown by time T. `inks` are stroke colours by palette index. */
  draw(c: CanvasRenderingContext2D, T: number, inks: string[], scale = 1, alpha = 1) {
    if (T <= 0 || alpha <= 0) return;
    const s = this.s;
    c.lineCap = 'round';
    c.globalAlpha = alpha;
    // bucket by ink and rounded width so each bucket is one path
    for (let ink = 0; ink < inks.length; ink++) {
      c.strokeStyle = inks[ink];
      for (let wb = 0; wb < 12; wb++) {
        let any = false;
        c.beginPath();
        for (let i = 0; i < s.length; i += 8) {
          if (s[i + 7] !== ink) continue;
          const t0 = s[i + 4]; if (t0 >= T) continue;
          const w = s[i + 6];
          const b = Math.min(11, Math.floor(w * 1.5));
          if (b !== wb) continue;
          const t1 = s[i + 5];
          let x1 = s[i + 2], y1 = s[i + 3];
          if (t1 > T) { const k = (T - t0) / (t1 - t0); x1 = s[i] + (x1 - s[i]) * k; y1 = s[i + 1] + (y1 - s[i + 1]) * k; }
          c.moveTo(s[i] * scale, s[i + 1] * scale); c.lineTo(x1 * scale, y1 * scale);
          any = true;
        }
        if (any) { c.lineWidth = Math.max(0.6, (wb + 0.5) / 1.5) * scale; c.stroke(); }
      }
    }
    c.globalAlpha = 1;
  }
}

/** A canvas that follows its CSS box at device resolution. */
export class Surface {
  c: CanvasRenderingContext2D;
  w = 0; h = 0; dpr = 1;
  constructor(public el: HTMLCanvasElement, private maxDpr = 2) { this.c = el.getContext('2d')!; }
  fit() {
    const r = this.el.getBoundingClientRect();
    this.dpr = Math.min(this.maxDpr, devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.el.width = Math.round(r.width * this.dpr); this.el.height = Math.round(r.height * this.dpr);
    this.c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }
  clear() { this.c.setTransform(1, 0, 0, 1, 0, 0); this.c.clearRect(0, 0, this.el.width, this.el.height); this.c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); }
}
