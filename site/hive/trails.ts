import { ant } from './crew';

interface Walker { x: number; y: number; a: number; food: boolean; age: number; s: number; free: boolean; look: number }
export interface Box { x: number; y: number; w: number; h: number }

/**
 * A working colony. Every ant knows three things: the scent under its feet, how long since it
 * last saw food or home, and how to turn around. The roads are not drawn, they happen.
 * Most of the colony works unseen, at speed, so that roads form within a scroll. The few that are
 * shown walk slowly among them, smell the same ground and leave the same scent.
 */
export class Trails {
  cols = 1; rows = 1; cell = 6;
  /** 0 wander, 1 mark, 2 strengthen, 3 a road is blocked */
  phase = 0;
  private home!: Float32Array; private food!: Float32Array; private wall!: Uint8Array; bytes!: Uint8Array;
  private ants: Walker[] = []; private unseen: Walker[] = []; private soft!: Float32Array;
  nest = { x: 0, y: 0 }; crumbs: { x: number; y: number }[] = [];
  bar: Box | null = null; private reach = 60;
  private w = 1; private h = 1; private gl = 0; private words: Box[] = [];
  carried = 0;
  constructor(private canvas: HTMLCanvasElement) {}

  resize(w: number, h: number, u: number, words: Box[]) {
    this.w = w; this.h = h; this.gl = u; this.cell = u * 2; this.words = words;
    this.cols = Math.ceil(w / this.cell); this.rows = Math.ceil(h / this.cell);
    const n = this.cols * this.rows;
    this.home = new Float32Array(n); this.food = new Float32Array(n); this.wall = new Uint8Array(n); this.bytes = new Uint8Array(n); this.out = new Uint8Array(n); this.tmp = new Uint8Array(n);
    const d = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = w * d; this.canvas.height = h * d;
    const g = this.canvas.getContext('2d')!; g.setTransform(d, 0, 0, d, 0, 0); g.imageSmoothingEnabled = false;
    const tall = w < 820;
    this.nest = tall ? { x: this.cols * 0.5, y: this.rows * 0.5 } : { x: this.cols * 0.52, y: this.rows * 0.56 };
    this.crumbs = (tall ? [[0.14, 0.4], [0.88, 0.42], [0.8, 0.62]] : [[0.93, 0.24], [0.9, 0.84], [0.5, 0.14]]).map(([x, y]) => ({ x: this.cols * x, y: this.rows * y }));
    const c = this.crumbs[0], mx = this.nest.x + (c.x - this.nest.x) * 0.55, my = this.nest.y + (c.y - this.nest.y) * 0.55;
    this.bar = tall ? { x: (this.cols * 0.22) * this.cell, y: (this.rows * 0.385) * this.cell, w: u * 5, h: h * 0.12 } : { x: (mx - 1) * this.cell, y: (my - 11) * this.cell, w: u * 6, h: this.cell * 24 };
    this.reach = Math.max(...this.crumbs.map((q) => Math.hypot(q.x - this.nest.x, q.y - this.nest.y)));
    this.walls();
    const many = (n: number, free: number): Walker[] => Array.from({ length: n }, () => { const a = Math.random() * 6.283; return { x: this.nest.x, y: this.nest.y, a, food: false, age: Math.random() * 60, s: Math.random() * 4, free: Math.random() < free, look: a }; });
    this.unseen = many(tall ? 220 : Math.min(460, Math.round(w * h / 3000)), 0.14);
    this.ants = many(tall ? 26 : Math.max(44, Math.min(76, Math.round(w * h / 21000))), 0.16);
    this.soft = new Float32Array(n);
  }
  private out = new Uint8Array(1); private tmp = new Uint8Array(1);
  private walls() {
    this.wall.fill(0);
    const mark = (b: Box, pad: number) => {
      const c = this.cell;
      for (let y = Math.max(0, Math.floor((b.y - pad) / c)); y < Math.min(this.rows, (b.y + b.h + pad) / c); y++)
        for (let x = Math.max(0, Math.floor((b.x - pad) / c)); x < Math.min(this.cols, (b.x + b.w + pad) / c); x++) {
          const i = y * this.cols + x; this.wall[i] = 1; this.food[i] = 0; this.home[i] = 0;
        }
    };
    for (const b of this.words) mark(b, this.cell * 2);
    if (this.phase === 3 && this.bar) mark(this.bar, 0);
  }
  setPhase(p: number) {
    if (p === this.phase) return;
    const was = this.phase; this.phase = p;
    if (p === 0) { this.food.fill(0); }
    if (p === 3) { // the wall falls across whichever road is busiest now
      let best = 0.02;
      for (let y = 12; y < this.rows - 8; y++) for (let x = 8; x < this.cols - 8; x++) {
        const d = Math.hypot(x - this.nest.x, y - this.nest.y), f = this.soft[y * this.cols + x];
        if (d < this.reach * 0.26 || d > this.reach * 0.34 || f <= best) continue;
        best = f;
        const c = this.cell, long = c * Math.min(22, this.reach * 0.22), thick = this.gl * 6, flat = Math.abs(y - this.nest.y) > Math.abs(x - this.nest.x);
        this.bar = flat ? { x: x * c - long / 2, y: y * c, w: long, h: thick } : { x: x * c, y: y * c - long / 2, w: thick, h: long };
      }
    }
    if (was === 3 || p === 3) this.walls();
  }
  private smell(f: Float32Array, x: number, y: number) {
    let s = 0; const X = Math.round(x), Y = Math.round(y);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const a = X + i, b = Y + j;
      if (a < 0 || b < 0 || a >= this.cols || b >= this.rows) continue;
      const k = b * this.cols + a;
      if (this.wall[k]) return -1;
      s += f[k];
    }
    return s;
  }
  /** One step of the unseen colony. */
  step() {
    const { home, food, phase } = this, keepF = phase >= 2 ? 0.9965 : 0.992, keepH = 0.994;
    for (let i = 0; i < food.length; i++) { food[i] *= keepF; home[i] *= keepH; }
    this.move(this.unseen, 1, false);
  }
  /** The ants on show, by any fraction of a step. */
  stroll(k: number) { this.move(this.ants, k, true); }
  private move(ants: Walker[], k: number, shown: boolean) {
    const { cols, rows, home, food, wall, phase } = this, shake = Math.sqrt(k) * (shown ? 0.55 : 1);
    for (const a of ants) {
      const f = a.food ? home : food;
      const follow = a.food || (phase > 0 && !a.free); // some always explore
      if (follow) {
        const S = 4.5, A = 0.62;
        const c = this.smell(f, a.x + Math.cos(a.a) * S, a.y + Math.sin(a.a) * S);
        const l = this.smell(f, a.x + Math.cos(a.a - A) * S, a.y + Math.sin(a.a - A) * S);
        const r = this.smell(f, a.x + Math.cos(a.a + A) * S, a.y + Math.sin(a.a + A) * S);
        if (l > c && l >= r) a.a -= 0.28 * k; else if (r > c && r > l) a.a += 0.28 * k;
      }
      a.a += (Math.random() - 0.5) * (follow && phase >= 2 ? 0.42 : 0.5) * shake;
      // an ant that can see what it wants walks straight to it
      const goals = a.food ? [this.nest] : this.crumbs;
      for (const q of goals) {
        const dx = q.x - a.x, dy = q.y - a.y, d = Math.hypot(dx, dy);
        if (d < 11) a.a = Math.atan2(dy, dx);
        if (d < 2.6) {
          if (a.food && shown) this.carried++;
          a.food = !a.food; a.a += Math.PI; a.age = 0;
        }
      }
      if (!a.food && Math.hypot(this.nest.x - a.x, this.nest.y - a.y) < 4) a.age = 0;
      if (a.food && this.crumbs.some((q) => Math.hypot(q.x - a.x, q.y - a.y) < 4)) a.age = 0;
      const v = 0.62 * k, nx = a.x + Math.cos(a.a) * v, ny = a.y + Math.sin(a.a) * v;
      const X = Math.round(nx), Y = Math.round(ny);
      if (X < 1 || Y < 1 || X >= cols - 1 || Y >= rows - 1 || wall[Y * cols + X]) {
        a.a += (Math.random() < 0.5 ? 1 : -1) * (0.7 + Math.random() * 1.2) * (shown ? 0.4 : 1);
        if (wall[Math.round(a.y) * cols + Math.round(a.x)]) { // the wall came down on it
          a.x += (this.nest.x - a.x) * 0.02 * k; a.y += (this.nest.y - a.y) * 0.02 * k;
        }
      } else { a.x = nx; a.y = ny; a.s += v * 1.3; }
      a.age += k;
      // what is drawn turns more slowly than the ant does
      if (shown) a.look += Math.atan2(Math.sin(a.a - a.look), Math.cos(a.a - a.look)) * Math.min(1, 0.16 * k + 0.04);
      if (a.age > 900) { a.age = 500; if (shown) a.a = Math.atan2(this.nest.y - a.y, this.nest.x - a.x); else if (Math.random() < 0.25) { a.x = this.nest.x; a.y = this.nest.y; a.age = 0; a.food = false; } }
      const i = Math.round(a.y) * cols + Math.round(a.x), str = Math.exp(-a.age * 0.0095);
      if (!a.food) home[i] = Math.max(home[i], str);
      else if (phase > 0) food[i] = Math.min(1, Math.max(food[i], str) + (phase >= 2 ? 0.02 : 0));
    }
  }
  paint(ink: string, light: string, show: number, ease = 0.035) {
    const { cols, rows, food, bytes } = this;
    // roads fade up and away, they do not flicker
    const soft = this.soft;
    for (let i = 0; i < bytes.length; i++) { soft[i] += (food[i] - soft[i]) * ease; bytes[i] = Math.min(255, Math.pow(soft[i], 0.7) * 255 * 0.86); }
    // spread the scent a little so that roads read as roads
    const out = this.out, tmp = this.tmp, R = 2;
    for (let y = 0; y < rows; y++) for (let x = R; x < cols - R; x++) { const i = y * cols + x; tmp[i] = Math.max(bytes[i], (bytes[i - 1] + bytes[i + 1]) * 0.46, (bytes[i - 2] + bytes[i + 2]) * 0.4); }
    for (let y = R; y < rows - R; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x; out[i] = Math.max(tmp[i], (tmp[i - cols] + tmp[i + cols]) * 0.46, (tmp[i - 2 * cols] + tmp[i + 2 * cols]) * 0.36); }
    const g = this.canvas.getContext('2d')!, c = this.cell, u = this.gl;
    g.clearRect(0, 0, this.w, this.h);
    if (show <= 0) return out;
    const s = Math.max(1, Math.round(u * 0.55));
    for (const a of this.ants) {
      const x = (a.x + 0.5) * c, y = (a.y + 0.5) * c;
      ant(g, a.food ? light : ink, x, y, a.look, a.s, s, 11);
      if (a.food) { g.fillStyle = light; g.fillRect(Math.round(x + Math.cos(a.look) * s * 6 - u * 0.75), Math.round(y + Math.sin(a.look) * s * 6 - u * 0.75), u * 1.5, u * 1.5); }
    }
    // food: piles of pixels
    g.fillStyle = light;
    this.crumbs.forEach((q, k) => {
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
        const n = Math.sin(i * 12.9 + j * 78.2 + k * 7) * 43758.5; if (Math.hypot(i, j) > 3.2 || n - Math.floor(n) < 0.28) continue;
        g.fillRect(Math.round(q.x * c + i * u * 2.2), Math.round(q.y * c + j * u * 2.2), u * 1.6, u * 1.6);
      }
    });
    // the nest: a ring of spoil around a hole
    const nx = this.nest.x * c, ny = this.nest.y * c;
    g.fillStyle = ink;
    for (let k = 0; k < 64; k++) { const t = k / 64 * 6.283, r = u * (7.5 + ((k * 37) % 5) * 0.9); g.fillRect(Math.round((nx + Math.cos(t) * r) / u) * u, Math.round((ny + Math.sin(t) * r) / u) * u, u * 1.5, u * 1.5); }
    g.fillStyle = '#0b0b0a'; g.beginPath(); g.arc(nx, ny, u * 4.6, 0, 7); g.fill();
    g.strokeStyle = ink; g.lineWidth = u; g.stroke();
    if (this.phase === 3 && this.bar) {
      g.fillStyle = light; const b = this.bar;
      if (b.h > b.w) for (let y = 0; y < b.h; y += u * 3) g.fillRect(Math.round(b.x), Math.round(b.y + y), b.w, u * 2);
      else for (let x = 0; x < b.w; x += u * 3) g.fillRect(Math.round(b.x + x), Math.round(b.y), u * 2, b.h);
    }
    return out;
  }
}
