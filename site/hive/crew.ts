import glyphs from './glyphs.json';

const G = glyphs as Record<string, string[]>;
const DIRS = 24, STEPS = 4, N = 13;

/** A small ant, drawn once for every heading and step of its walk. */
function sheet(color: string, N_: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = N_ * DIRS; c.height = N_ * STEPS;
  const g = c.getContext('2d')!; g.fillStyle = color;
  const k = N_ / 13;
  for (let d = 0; d < DIRS; d++) for (let s = 0; s < STEPS; s++) {
    const a = (d / DIRS) * Math.PI * 2, cos = Math.cos(a), sin = Math.sin(a), ox = d * N_ + N_ / 2, oy = s * N_ + N_ / 2;
    const put = (x: number, y: number) => g.fillRect(Math.floor(ox + (x * cos - y * sin) * k), Math.floor(oy + (x * sin + y * cos) * k), 1, 1);
    const line = (x0: number, y0: number, x1: number, y1: number) => { for (let i = 0; i <= 8; i++) put(x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8); };
    const blob = (x: number, y: number, r: number) => { for (let i = -r; i <= r; i += 0.5) for (let j = -r; j <= r; j += 0.5) if (i * i + j * j <= r * r) put(x + i, y + j); };
    const sw = Math.sin((s / STEPS) * Math.PI * 2) * 1.3;
    blob(-3.4, 0, 1.7); blob(-0.4, 0, 0.8); blob(1.1, 0, 0.8); blob(3.3, 0, 1.25);
    line(-2, 0, 2, 0);
    for (const side of [-1, 1]) {
      const p = side * sw;
      line(1.4, side * 0.6, 2.6 + p, side * 4); line(0.4, side * 0.6, 0.3 - p, side * 4.6); line(-0.6, side * 0.6, -2.4 + p, side * 4);
      line(4, side * 0.6, 5.9, side * (1.9 + sw * 0.25));
    }
  }
  return c;
}
const sheets = new Map<string, HTMLCanvasElement>();
export function ant(g: CanvasRenderingContext2D, color: string, x: number, y: number, dir: number, step: number, u: number, size = N) {
  const key = color + size;
  let s = sheets.get(key); if (!s) sheets.set(key, s = sheet(color, size));
  const d = ((Math.round((dir / (Math.PI * 2)) * DIRS) % DIRS) + DIRS) % DIRS, f = ((Math.floor(step) % STEPS) + STEPS) % STEPS;
  const px = size * u;
  g.drawImage(s, d * size, f * size, size, size, Math.round((x - px / 2) / u) * u, Math.round((y - px / 2) / u) * u, px, px);
}

const row0 = (rows: string[]) => rows[0].length;
interface Block { x: number; y: number; w: number; h: number; p: number; at: number; from: [number, number]; dur: number; wob: number; acc: boolean; whole?: [number, number, number][] }
interface Job { el: HTMLElement; blocks: Block[]; t0: number; end: number; color: string; acc: string; w: number; drop?: () => void }

/** Builds headings: each pixel is carried in by one ant, which then walks off again. */
export class Crew {
  readonly g: CanvasRenderingContext2D;
  private jobs: Job[] = [];
  private w = 0; private h = 0; private dirty = false;
  u = 3;
  constructor(private canvas: HTMLCanvasElement) { this.g = canvas.getContext('2d')!; }
  resize(u: number) {
    this.u = u; this.w = innerWidth; this.h = this.canvas.clientHeight || innerHeight;
    const d = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.w * d); this.canvas.height = Math.round(this.h * d);
    this.g.setTransform(d, 0, 0, d, 0, 0); this.g.imageSmoothingEnabled = false;
  }
  /** el's text must already be laid out in Petiole. */
  build(el: HTMLElement, color: string, acc: string, now: number, span = 1500, gentle = false) {
    if (el.dataset.built) return;
    el.dataset.built = 'going';
    const box = el.getBoundingClientRect(), blocks: Block[] = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const text = n.textContent!, parent = n.parentElement!;
      const p = parseFloat(getComputedStyle(parent).fontSize) / 10, isAcc = parent.classList.contains('dot');
      for (let i = 0; i < text.length; i++) {
        const ch = text[i].toUpperCase().replace('’', "'"), rows = G[ch];
        if (!rows) continue;
        range.setStart(n, i); range.setEnd(n, i + 1);
        const r = range.getBoundingClientRect();
        const top = r.top + (r.height - p * 10) / 2;
        if (gentle) { // one ant brings the whole letter
          const whole: [number, number, number][] = [];
          rows.forEach((row, y) => { for (const m of row.matchAll(/#+/g)) whole.push([m.index * p, y * p, m[0].length * p]); });
          blocks.push({ x: r.left - box.left, y: top - box.top, w: row0(rows) * p, h: 10 * p, p, at: 0, from: [0, 0], dur: 0, wob: Math.random() * 6, acc: isAcc, whole });
          continue;
        }
        const used = rows.map((row) => row.split('').map((q) => q !== '#'));
        rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { // one ant, one load: up to four pixels by two
          if (used[y][x]) continue;
          let w = 1; while (w < 4 && x + w < row.length && !used[y][x + w]) w++;
          let h = 1; if (y + 1 < rows.length) { let ok = true; for (let k = 0; k < w; k++) ok &&= !used[y + 1][x + k]; if (ok) h = 2; }
          for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) used[y + j][x + k] = true;
          blocks.push({ x: r.left - box.left + x * p, y: top - box.top + y * p, w: w * p, h: h * p, p, at: 0, from: [0, 0], dur: 0, wob: Math.random() * 6, acc: isAcc });
        } });
      }
    }
    const maxX = Math.max(1, box.width);
    const left = box.left + box.width / 2 < this.w * 0.62;
    const speed = Math.max(0.55, this.w / 2200) * (gentle ? 0.42 : 1);
    for (const b of blocks) {
      const k = left ? b.x / maxX : 1 - b.x / maxX;
      b.at = (k * 0.55 + Math.random() * 0.45) * span * (b.acc ? 1 : 0.9) + (b.acc ? span * 0.5 : 0);
      // they come in along two or three lanes, from the near edge of the screen
      const lane = box.height * Math.random() * 1.1 + (Math.random() - 0.5) * 30;
      b.from = [left ? -box.left - 30 - Math.random() * 60 : this.w - box.left + 30 + Math.random() * 60, lane];
      if (b.whole) { b.at = ((left ? maxX - b.x : b.x) / speed) * 0.9 + (b.y / Math.max(1, box.height)) * 500; b.from = [left ? -box.left - 110 : this.w - box.left + 50, b.y]; }
      b.dur = Math.hypot(b.from[0] - b.x, b.from[1] - b.y) / speed;
    }
    const end = Math.max(...blocks.map((b) => b.at + b.dur), 0);
    this.jobs.push({ el, blocks, t0: now, end, color, acc, w: maxX });
  }
  /** A file of ants along the foot of the first screen, at this height. */
  road: number | null = null;
  private march(now: number, y: number) {
    const { g, u, w } = this, gap = Math.max(86, w / 13), s = Math.max(1, Math.round(u * 0.67));
    const off = (now * 0.05) % gap;
    for (let i = -1; i * gap < w + gap; i++) {
      const id = Math.floor(now * 0.05 / gap) - i, r = Math.abs(Math.sin(id * 91.7) * 437.5) % 1;
      const x = i * gap + off + r * gap * 0.45, yy = y + Math.sin(x * 0.018) * u * 1.6 + (r - 0.5) * u * 3;
      ant(g, '#0b0b0a', x, yy, Math.cos(x * 0.018) * 0.09, now / 70 + r * 4, s);
      if (r < 0.55) { g.fillStyle = r < 0.07 ? '#ff5a00' : '#0b0b0a'; g.fillRect(Math.round(x + u * 4.4), Math.round(yy - u * 1.4), u * 3, u * 3); }
    }
  }
  frame(now: number) {
    const { g, u } = this;
    const road = this.road !== null && this.road < this.h + 40 && this.road > -40;
    if (!this.dirty && !this.jobs.length && !road) return;
    g.clearRect(0, 0, this.w, this.h); this.dirty = this.jobs.length > 0 || road;
    if (road) this.march(now, this.road!);
    for (const j of this.jobs) {
      const r = j.el.getBoundingClientRect(), t = now - j.t0;
      if (r.bottom < -200 || r.top > this.h + 200) { j.end = Math.min(j.end, t); j.el.dataset.built = 'yes'; if (t > 4000) j.t0 = -1e9; continue; }
      const done = t >= j.end;
      if (done) j.el.dataset.built = 'yes';
      let alive = !done;
      if (!done) for (const b of j.blocks) if (t >= b.at + b.dur) {
        g.fillStyle = b.acc ? j.acc : j.color;
        if (b.whole) for (const [x, y, w] of b.whole) g.fillRect(r.left + b.x + x, r.top + b.y + y, w + 0.15, b.p + 0.15);
        else g.fillRect(r.left + b.x, r.top + b.y, b.w + 0.15, b.h + 0.15);
      }
      for (const b of j.blocks) {
        const s = t - b.at; if (s < 0 || s > b.dur * 2) continue;
        alive = true;
        const out = s > b.dur, k = out ? (s - b.dur) / b.dur : s / b.dur;
        const e = out ? k : 1 - k; // 1 at the edge, 0 at the letter
        const way = (q: number): [number, number] => {
          const x = b.x + (b.from[0] - b.x) * q;
          const lane = b.from[1] + Math.sin(x * 0.02 + (out ? 2 : 0)) * 8 + (out ? 10 : 0);
          const m = Math.min(1, q * 2.4), y = b.y + (lane - b.y) * m * m * (3 - 2 * m);
          if (b.whole) return [x, b.y + (out ? b.h * 0.5 : Math.round(Math.sin(q * 26 + b.wob) * 0.8) * u)];
          return [x, y + Math.sin(q * 30 + b.wob) * 1.4];
        };
        const [x, y] = way(e), [x2, y2] = way(Math.max(0, Math.min(1, e + (out ? 0.012 : -0.012))));
        const dir = Math.atan2(y2 - y, x2 - x);
        if (b.whole) { // it pushes from behind
          const s = Math.max(1, Math.round(u * 0.67)), side = b.from[0] < b.x ? -1 : 1;
          if (!out) { g.fillStyle = b.acc ? j.acc : j.color; for (const [lx, ly, lw] of b.whole) g.fillRect(r.left + x + lx, r.top + y + ly, lw + 0.15, b.p + 0.15); }
          const tail = out ? side * 18 : side < 0 ? -18 : b.w + 18;
          ant(g, j.color, r.left + x + tail, r.top + y + (out ? 0 : b.h * 0.5), out ? (side < 0 ? Math.PI : 0) : (side < 0 ? 0 : Math.PI), (now + b.wob * 99) / 95, s);
          continue;
        }
        ant(g, j.color, r.left + x, r.top + y, dir, (now + b.wob * 99) / 45, Math.max(1, Math.round(u * 0.67)));
        if (!out) { g.fillStyle = b.acc ? j.acc : j.color; g.fillRect(Math.round(r.left + x + (Math.cos(dir) < 0 ? -b.w - u * 4 : u * 4)), Math.round(r.top + y - b.h / 2), b.w, b.h); }
      }
      if (!alive) j.t0 = -1e9;
    }
    this.jobs = this.jobs.filter((j) => j.t0 > -1e8);
  }
}
