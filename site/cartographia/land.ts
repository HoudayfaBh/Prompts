import type { GL } from './gl';
import { clamp, rng, type V2 } from './util';

/** The sheet, in map units. North is up. */
export const SHEET: V2 = [32, 20];
export const R1 = [2.2, 9.6, 15.4, 8.6] as const;   // where the title stands
export const R2 = [17.4, 1.2, 13.6, 9.4] as const;  // the blank
export const ROSE: V2 = [13.6, 6.4];
export interface Mark { x: number; y: number; h: number; k: number; t: number }

// exact distance transform, after Felzenszwalb and Huttenlocher
function edt1(f: Float64Array, d: Float64Array, v: Int32Array, z: Float64Array, n: number) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; }
  k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) * (q - r) + f[r]; }
}
function edt(g: Float64Array, w: number, h: number) {
  const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt1(f, d, v, z, h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; edt1(f, d, v, z, w); for (let x = 0; x < w; x++) g[y * w + x] = d[x]; }
}
/** Signed distance to the filled shape, in map units: sea positive, land negative. */
export function field(c: CanvasRenderingContext2D, unit: number) {
  const { width: w, height: h } = c.canvas, a = c.getImageData(0, 0, w, h).data, o = new Float64Array(w * h), i = new Float64Array(w * h), f = new Float32Array(w * h);
  for (let k = 0; k < w * h; k++) { const v = a[k * 4 + 3] / 255; o[k] = v >= 1 ? 0 : v <= 0 ? 1e12 : Math.max(0, 0.5 - v) ** 2; i[k] = v >= 1 ? 1e12 : v <= 0 ? 0 : Math.max(0, v - 0.5) ** 2; }
  edt(o, w, h); edt(i, w, h); for (let k = 0; k < w * h; k++) f[k] = (Math.sqrt(Math.min(o[k], 1e9)) - Math.sqrt(Math.min(i[k], 1e9))) * unit; return f;
}

const PLACES: [string, number, number, number, number][] = [ // text, x, y (map units), size, turn
  ['The Doubtful Narrows', 6.4, 13.1, 0.33, 0.0], ['Bay of Second Thoughts', 11.7, 13.1, 0.33, 0.0],
  ['Not seen since', 2.6, 9.66, 0.28, 0], ['Here the pilot slept', 8.2, 9.66, 0.28, 0], ['Rumoured shoals', 14.3, 9.66, 0.28, 0],
];

export class Title {
  sdf!: WebGLTexture; names!: WebGLTexture; marks: Mark[] = []; private f!: Float32Array; private w = 1024; private h = 572;
  constructor(gl: GL) {
    const { w, h } = this, e = document.createElement('canvas'); e.width = w; e.height = h; const c = e.getContext('2d', { willReadFrequently: true })!, U = w / R1[2];
    const line = (t: string, width: number, base: number) => { (c as any).letterSpacing = '5px'; c.font = `200px "Young Serif"`; const m = c.measureText(t), size = (200 * width) / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft); c.font = `${size}px "Young Serif"`; const n = c.measureText(t); c.fillText(t, (w - n.actualBoundingBoxRight + n.actualBoundingBoxLeft) / 2, base); };
    line('CARTO', w * 0.95, h * 0.515); line('GRAPHIA', w * 0.95, h * 0.958); 
    this.f = field(c, 1 / U); for (let i = 0; i < this.f.length; i++) this.f[i] -= 0.045; this.sdf = gl.field(this.f, w, h);
    // place names, lettered straight on the plate
    const n = document.createElement('canvas'); n.width = 3072; n.height = Math.round(3072 * R1[3] / R1[2]); const t = n.getContext('2d', { willReadFrequently: true })!, K = n.width / R1[2]; t.textAlign = 'left';
    for (const [s, x, y, z, r] of PLACES) { t.save(); t.translate((x - R1[0]) * K, (R1[1] + R1[3] - y) * K); t.rotate(r); t.font = `italic ${z * K}px "IM Fell Double Pica"`; (t as any).letterSpacing = `${z * K * 0.04}px`; t.fillText(s, 0, 0); t.restore(); }
    const d = t.getImageData(0, 0, n.width, n.height).data, b = new Uint8Array(n.width * n.height * 2); for (let i = 0; i < n.width * n.height; i++) b[i * 2] = d[i * 4 + 3];
    this.names = gl.bytes(b, n.width, n.height);
    // hills, woods and towns wherever a letter is wide enough to hold them
    this.marks = scatter((x, y) => this.at(x, y), R1, 11, 0.62, 0.09, (dep, r) => dep > 0.17 || r < 0.5 ? [0.2 + ((r * 37) % 1) * 0.1, [0, 1, 2, 3, 7, 8, 5, 0, 1][Math.floor(r * 91) % 9]] : r < 0.86 ? [0.25 + r * 0.06, 10 + Math.floor(r * 61) % 5] : [0.27, [15, 16, 18][Math.floor(r * 50) % 3]], 1);
  }
  at(x: number, y: number) { const { w, h } = this, i = clamp(Math.floor(((x - R1[0]) / R1[2]) * w), 0, w - 1), j = clamp(Math.floor((1 - (y - R1[1]) / R1[3]) * h), 0, h - 1); return this.f[j * w + i]; }
}

function scatter(at: (x: number, y: number) => number, R: readonly number[], seed: number, gap: number, edge: number, pick: (depth: number, r: number) => [number, number], spread: number, from?: V2): Mark[] {
  const r = rng(seed), m: Mark[] = [];
  for (let i = 0; i < 9000 && m.length < 170; i++) {
    const x = R[0] + r() * R[2], y = R[1] + r() * R[3], d = -at(x, y) - edge; if (d < 0) continue;
    const [h, k] = pick(d, r()); if (-at(x - h * 0.5, y) < 0.06 || -at(x + h * 0.5, y) < 0.06 || -at(x, y + h * 0.35) < 0.02) continue;
    if (m.some((o) => Math.hypot((o.x - x) * 0.85, o.y - y) < gap * (h + o.h) * 0.95)) continue;
    m.push({ x, y, h, k: Math.min(19, k), t: (from ? Math.hypot(x - from[0], y - from[1]) / 9 : (x - R[0]) / R[2]) * 0.7 * spread + r() * 0.3 });
  }
  return m.sort((a, b) => b.y - a.y);
}

/** The land that was not on the map: whatever line the visitor draws. */
export class Island {
  tex: WebGLTexture; marks: Mark[] = []; path: V2[] = []; closed = false; centre: V2 = [24.2, 5.8]; area = 0; peak: V2 = [24.2, 5.8];
  private w = 408; private h = 282; private c: CanvasRenderingContext2D; private f = new Float32Array(0);
  constructor(private gl: GL) { const e = document.createElement('canvas'); e.width = this.w; e.height = this.h; this.c = e.getContext('2d', { willReadFrequently: true })!; this.f = new Float32Array(this.w * this.h).fill(9); this.tex = gl.field(this.f, this.w, this.h); }
  at(x: number, y: number) { const { w, h } = this, i = Math.floor(((x - R2[0]) / R2[2]) * w), j = Math.floor((1 - (y - R2[1]) / R2[3]) * h); return i < 0 || j < 0 || i >= w || j >= h ? 9 : this.f[j * w + i]; }
  /** Takes the drawn line as a coast. Returns false if there is not enough of it to be land. */
  close(path: V2[]): boolean {
    const { c, w, h } = this, K = w / R2[2]; const xs = path.map((p) => p[0]), ys = path.map((p) => p[1]); if (path.length < 8 || Math.max(...xs) - Math.min(...xs) < 1.1 || Math.max(...ys) - Math.min(...ys) < 0.8) return false;
    const p = smooth(path), X = (q: V2) => (q[0] - R2[0]) * K, Y = (q: V2) => (R2[1] + R2[3] - q[1]) * K;
    c.clearRect(0, 0, w, h); c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(X(q), Y(q)) : c.moveTo(X(q), Y(q)))); c.closePath(); c.fill(); c.lineWidth = 0.34 * K; c.lineJoin = 'round'; c.stroke();
    this.f = field(c, 1 / K); let n = 0, best = 0; this.centre = [0, 0]; for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) if (this.f[k] < 0) { n++; const x = R2[0] + (i / w) * R2[2], y = R2[1] + (1 - j / h) * R2[3]; this.centre[0] += x; this.centre[1] += y; if (this.f[k] < best) { best = this.f[k]; this.peak = [x, y]; } }
    if (!n) return false; this.centre = [this.centre[0] / n, this.centre[1] / n]; this.area = n / K / K; this.gl.field(this.f, w, h, this.tex); this.path = path; this.closed = true;
    const deep = -best; this.marks = scatter((x, y) => this.at(x, y), R2, 5 + Math.round(n), 0.46, 0.14, (d, r) => d > deep * 0.42 ? [0.74 + 0.36 * Math.min(1, d / 1.2) * r + d * 0.12, Math.floor(r * 9.99)] : d > 0.18 ? [0.42 + r * 0.14, 10 + Math.floor(r * 5.2)] : [0.4, [15, 16, 17, 18][Math.floor(r * 40) % 4]], 1, this.peak);
    return true;
  }
  clear() { this.closed = false; this.path = []; this.marks = []; }
}
function smooth(p: V2[]): V2[] { let q = p; for (let k = 0; k < 2; k++) q = q.map((v, i) => { const a = q[(i - 1 + q.length) % q.length], b = q[(i + 1) % q.length]; return [v[0] * 0.5 + (a[0] + b[0]) * 0.25, v[1] * 0.5 + (a[1] + b[1]) * 0.25]; }); return q; }

/** The coast the map draws for anyone who would rather watch. */
export const DEFAULT: V2[] = Array.from({ length: 150 }, (_, i) => { const a = -(i / 150) * Math.PI * 2 + 2.4, r = 1 + 0.22 * Math.sin(a * 2 + 0.6) + 0.16 * Math.sin(a * 3 + 2) + 0.07 * Math.sin(a * 7) + 0.05 * Math.sin(a * 11 + 1); return [24.1 + Math.cos(a) * 3.9 * r, 5.9 + Math.sin(a) * 2.5 * r]; });
