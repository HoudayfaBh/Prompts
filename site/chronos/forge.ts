import * as THREE from 'three';
import { TAU, clamp } from './util';

/**
 * Everything in the watch is made here from flat outlines and turned sections, in millimetres.
 * Each vertex carries a `zone`, so that one shader can finish a part the way a workshop would:
 * 0 the top face, 1 the bevel, 2 the flank, 3 the underside.
 */
export type P = [number, number];
export type Loop = P[];
const { PI, cos, sin, hypot, atan2, sqrt, abs, max, min } = Math;

const area = (l: Loop) => { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const ccw = (l: Loop) => (area(l) < 0 ? [...l].reverse() : l);
const cw = (l: Loop) => (area(l) > 0 ? [...l].reverse() : l);
const clean = (l: Loop) => l.filter((p, i) => { const q = l[(i + l.length - 1) % l.length]; return hypot(p[0] - q[0], p[1] - q[1]) > 1e-5; });

class Mesh {
  p: number[] = []; n: number[] = []; z: number[] = []; i: number[] = [];
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, zone: number) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.z.push(zone); return this.p.length / 3 - 1; }
  quad(a: number, b: number, c: number, d: number) { this.i.push(a, b, c, a, c, d); }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('zone', new THREE.Float32BufferAttribute(this.z, 1)); g.setIndex(this.i); return g;
  }
}

/** Puts several pieces into one. */
export function weld(...gs: THREE.BufferGeometry[]) {
  const m = new Mesh();
  for (const g of gs) {
    const o = m.p.length / 3, p = g.getAttribute('position').array, n = g.getAttribute('normal').array, z = g.getAttribute('zone').array;
    for (let k = 0; k < p.length; k++) { m.p.push(p[k]); m.n.push(n[k]); }
    for (let k = 0; k < z.length; k++) m.z.push(z[k]);
    for (const k of g.index!.array) m.i.push(k + o);
  }
  return m.done();
}
export const moved = (g: THREE.BufferGeometry, x: number, y: number, z = 0, spin = 0) => { if (spin) g.rotateZ(spin); g.translate(x, y, z); return g; };

export type Cut = { top?: number; bottom?: number; crease?: number };
/** A plate cut to an outline, with polished bevels. */
export function plate(outer: Loop, holes: Loop[], z0: number, z1: number, { top = 0.08, bottom = 0.03, crease = 32 }: Cut = {}) {
  const m = new Mesh(), fold = cos((crease * PI) / 180);
  const loops = [ccw(clean(outer)), ...holes.map((h) => cw(clean(h)))];
  const inset = (l: Loop, b: number): Loop => {
    const N = l.length, q: Loop = l.map((_, i) => {
      const a = l[(i + N - 1) % N], p = l[i], c = l[(i + 1) % N];
      let ux = p[1] - a[1], uy = a[0] - p[0], vx = c[1] - p[1], vy = p[0] - c[0];
      const lu = hypot(ux, uy) || 1, lv = hypot(vx, vy) || 1; ux /= lu; uy /= lu; vx /= lv; vy /= lv;
      const d = 1 + ux * vx + uy * vy, s = min(1 / max(d, 0.2), 1.6);
      return [p[0] - (ux + vx) * s * b, p[1] - (uy + vy) * s * b];
    });
    if (!b) return q;
    // At sharp corners neighbouring points cross. Any that came out too close to the outline are gathered where the good sides meet.
    const bad = new Uint8Array(N), cand = new Set<number>();
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; if ((q[j][0] - q[i][0]) * (l[j][0] - l[i][0]) + (q[j][1] - q[i][1]) * (l[j][1] - l[i][1]) <= 0) for (let k = -7; k <= 8; k++) cand.add((((i + k) % N) + N) % N); }
    for (const i of cand) for (let k = -40; k < 40; k++) {
      const p0 = l[(((i + k) % N) + N) % N], p1 = l[(((i + k + 1) % N) + N) % N], dx = p1[0] - p0[0], dy = p1[1] - p0[1], t = clamp(((q[i][0] - p0[0]) * dx + (q[i][1] - p0[1]) * dy) / (dx * dx + dy * dy || 1));
      if (hypot(q[i][0] - p0[0] - dx * t, q[i][1] - p0[1] - dy * t) < b * 0.97) { bad[i] = 1; break; }
    }
    const good = bad.indexOf(0); if (good < 0) return q;
    for (let k = 1; k < N; k++) {
      const s = (good + k) % N; if (!bad[s]) continue; let n = 0; while (bad[(s + n + 1) % N]) n++;
      const t = (s + n) % N, a0 = (s + N - 1) % N, b1 = (t + 1) % N, line = (i: number, j: number) => { const dx = l[j][0] - l[i][0], dy = l[j][1] - l[i][1], d = hypot(dx, dy) || 1; return [l[i][0] - (dy / d) * b, l[i][1] + (dx / d) * b, dx / d, dy / d]; };
      const u = line((a0 + N - 1) % N, a0), v = line(b1, (b1 + 1) % N), c = u[2] * v[3] - u[3] * v[2]; let x: P = [(q[a0][0] + q[b1][0]) / 2, (q[a0][1] + q[b1][1]) / 2];
      if (abs(c) > 0.05) { const w = ((v[0] - u[0]) * v[3] - (v[1] - u[1]) * v[2]) / c, y: P = [u[0] + u[2] * w, u[1] + u[3] * w]; if (hypot(y[0] - x[0], y[1] - x[1]) < b * 1.5) x = y; }
      for (let m = 0; m <= n; m++) q[(s + m) % N] = x;
      k += n;
    }
    return q;
  };
  // From the underside round the flank to the top: how far in, how high, and which way it faces.
  const rows: [number, number, number, number, number][] = [];
  if (bottom > 0) rows.push([bottom, z0, 0.4, -0.92, 1], [0, z0 + bottom, 0.92, -0.4, 1]);
  rows.push([0, z0 + bottom, 1, 0, 2], [0, z1 - top, 1, 0, 2]);
  if (top > 0) rows.push([0, z1 - top, 0.92, 0.4, 1], [top, z1, 0.4, 0.92, 1]);
  const topIn = loops.map((l) => inset(l, top)), botIn = loops.map((l) => inset(l, bottom));
  loops.forEach((l, k) => {
    const N = l.length, levels = new Map<number, Loop>([[0, l], [top, topIn[k]], [bottom, botIn[k]]]);
    const nrm = l.map((p, i) => { const q = l[(i + 1) % N], dx = q[0] - p[0], dy = q[1] - p[1], d = hypot(dx, dy) || 1; return [dy / d, -dx / d] as P; });
    const at = (i: number, e: number): P => { const a = nrm[(i + N - 1) % N], b = nrm[i % N]; if (a[0] * b[0] + a[1] * b[1] < fold) return nrm[e % N]; const x = a[0] + b[0], y = a[1] + b[1], d = hypot(x, y) || 1; return [x / d, y / d]; };
    for (let e = 0; e < N; e++) {
      const n0 = at(e, e), n1 = at((e + 1) % N, e);
      for (let r = 0; r < rows.length; r += 2) {
        const [ia, za, ra, ua, zone] = rows[r], [ib, zb, rb, ub] = rows[r + 1];
        const A = levels.get(ia)!, B = levels.get(ib)!, f = (e + 1) % N;
        m.quad(m.v(A[e][0], A[e][1], za, n0[0] * ra, n0[1] * ra, ua, zone), m.v(A[f][0], A[f][1], za, n1[0] * ra, n1[1] * ra, ua, zone),
          m.v(B[f][0], B[f][1], zb, n1[0] * rb, n1[1] * rb, ub, zone), m.v(B[e][0], B[e][1], zb, n0[0] * rb, n0[1] * rb, ub, zone));
      }
    }
  });
  const cap = (ls: Loop[], z: number, up: boolean) => {
    const v2 = ls.map((l) => l.map((p) => new THREE.Vector2(p[0], p[1]))), tris = THREE.ShapeUtils.triangulateShape(v2[0], v2.slice(1));
    const first = m.p.length / 3; for (const l of ls) for (const p of l) m.v(p[0], p[1], z, 0, 0, up ? 1 : -1, up ? 0 : 3);
    for (const [a, b, c] of tris) if (up) m.i.push(first + a, first + b, first + c); else m.i.push(first + a, first + c, first + b);
  };
  cap(topIn, z1, true); cap(botIn, z0, false);
  return m.done();
}

/** Turned on a lathe. The section runs from the top, out, and down. */
export function turned(sec: P[], segs = 96, crease = 28) {
  const m = new Mesh(), fold = cos((crease * PI) / 180), S: P[] = sec.slice(0, -1).map((p, i) => { const q = sec[i + 1], d = hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / d, (q[0] - p[0]) / d]; });
  const norm = (i: number, s: number): P => { const a = S[i - 1], b = S[i]; if (!a || !b || a[0] * b[0] + a[1] * b[1] < fold) return S[s]; const x = a[0] + b[0], y = a[1] + b[1], d = hypot(x, y) || 1; return [x / d, y / d]; };
  for (let s = 0; s < S.length; s++) {
    const [nr, nz] = S[s], zone = nz > 0.97 ? 0 : nz < -0.97 ? 3 : abs(nr) > 0.97 ? 2 : 1, a = sec[s], b = sec[s + 1], na = norm(s, s), nb = norm(s + 1, s), o = m.p.length / 3;
    for (let k = 0; k <= segs; k++) { const t = (k / segs) * TAU, c = cos(t), q = sin(t); m.v(a[0] * c, a[0] * q, a[1], na[0] * c, na[0] * q, na[1], zone); m.v(b[0] * c, b[0] * q, b[1], nb[0] * c, nb[0] * q, nb[1], zone); }
    for (let k = 0; k < segs; k++) { const i = o + k * 2; m.quad(i, i + 1, i + 3, i + 2); }
  }
  return m.done();
}
/** A hand with a spine: two facets that meet along it. Profile: how far up, how wide either side. */
export function facet(prof: P[], z0: number, edge: number, z1: number) {
  const m = new Mesh(), tri3 = (a: number[], b: number[], c: number[], zone: number) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(n[0], n[1], n[2]); if (l < 1e-9) return; const o = [a, b, c].map((p) => m.v(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, zone)); m.i.push(o[0], o[1], o[2]); };
  const quad = (a: number[], b: number[], c: number[], d: number[], z: number) => { tri3(a, b, c, z); tri3(a, c, d, z); };
  for (let i = 0; i < prof.length - 1; i++) {
    const [y0, w0] = prof[i], [y1, w1] = prof[i + 1];
    quad([0, y0, z1], [w0, y0, edge], [w1, y1, edge], [0, y1, z1], 1); quad([0, y0, z1], [0, y1, z1], [-w1, y1, edge], [-w0, y0, edge], 1);
    quad([w0, y0, z0], [w1, y1, z0], [w1, y1, edge], [w0, y0, edge], 2); quad([-w0, y0, z0], [-w0, y0, edge], [-w1, y1, edge], [-w1, y1, z0], 2);
    quad([w0, y0, z0], [-w0, y0, z0], [-w1, y1, z0], [w1, y1, z0], 3);
  }
  return m.done();
}
/** A plain turned disc or collar with softened edges. */
export const drum = (r: number, z0: number, z1: number, b = 0.06, bore = 0, segs = 72) => turned(bore
  ? [[bore + b * 0.6, z1], [r - b, z1], [r, z1 - b], [r, z0 + b], [r - b, z0], [bore + b * 0.6, z0], [bore, z0 + b * 0.6], [bore, z1 - b * 0.6], [bore + b * 0.6, z1]]
  : [[0, z1], [r - b, z1], [r, z1 - b], [r, z0 + b], [r - b, z0], [0, z0]], segs);

export const ring = (r: number, n = 96, cx = 0, cy = 0): Loop => Array.from({ length: n }, (_, i) => [cx + r * cos((i / n) * TAU), cy + r * sin((i / n) * TAU)]);

/** Teeth as watch wheels have them: straight flanks below the pitch circle, an ogive above it. */
export function teeth(N: number, m: number, { head = 1.2, foot = 1.45, thick = 0.46, k = 6 } = {}): Loop {
  const r = (N * m) / 2, p = TAU / N, h = (p * thick) / 2, ra = r + m * head * 0.92, rf = r - m * foot, l: Loop = [];
  const put = (a: number, rad: number) => l.push([rad * cos(a), rad * sin(a)]);
  for (let i = 0; i < N; i++) {
    const a = i * p, g = h * 0.94, w = p / 2 - g; // half the gap at its root
    // The root is a small arc, the flank a straight line, the head an ogive.
    put(a - p / 2, rf); for (const [u, v] of [[0.42, 0.04], [0.72, 0.13], [0.92, 0.28], [1, 0.48]] as P[]) put(a - p / 2 + w * u, rf + m * v * 0.9);
    for (let j = 0; j <= k; j++) { const u = sin(((j / k) * PI) / 2); put(a - h * (1 - u * u) ** 0.62, r + (ra - r) * u); }
    for (let j = k - 1; j >= 0; j--) { const u = sin(((j / k) * PI) / 2); put(a + h * (1 - u * u) ** 0.62, r + (ra - r) * u); }
    for (const [u, v] of [[1, 0.48], [0.92, 0.28], [0.72, 0.13], [0.42, 0.04]] as P[]) put(a + p / 2 - w * u, rf + m * v * 0.9);
  }
  return l;
}
/** Saw teeth, for the ratchet. */
export function saw(N: number, r: number, d: number): Loop {
  const l: Loop = [], p = TAU / N; for (let i = 0; i < N; i++) { const a = i * p; for (const [u, q] of [[0, 1], [0.06, 1], [0.62, 0.42], [0.82, 0.08], [0.93, 0.02]] as P[]) l.push([(r - d * (1 - q)) * cos(a + u * p), (r - d * (1 - q)) * sin(a + u * p)]); } return l;
}

/** Rounds the corners of a polygon. */
export function soften(l: Loop, r: number, n = 5, over = 22): Loop {
  const out: Loop = [], N = l.length;
  for (let i = 0; i < N; i++) {
    const a = l[(i + N - 1) % N], p = l[i], c = l[(i + 1) % N]; let ux = a[0] - p[0], uy = a[1] - p[1], vx = c[0] - p[0], vy = c[1] - p[1]; const lu = hypot(ux, uy), lv = hypot(vx, vy); ux /= lu; uy /= lu; vx /= lv; vy /= lv;
    const turn = Math.acos(clamp(ux * vx + uy * vy, -1, 1)); if (((PI - turn) * 180) / PI < over) { out.push(p); continue; }
    const t = min(r / Math.tan(turn / 2), lu * 0.46, lv * 0.46), q: P = [p[0] + ux * t, p[1] + uy * t], s: P = [p[0] + vx * t, p[1] + vy * t];
    for (let k = 0; k <= n; k++) { const u = k / n, w = 1 - u; out.push([w * w * q[0] + 2 * w * u * p[0] + u * u * s[0], w * w * q[1] + 2 * w * u * p[1] + u * u * s[1]]); }
  }
  return out;
}
/** The windows between the arms of a wheel. */
export function windows(n: number, r0: number, r1: number, w0: number, w1 = w0, fillet = 0.12, twist = 0): Loop[] {
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * TAU, b = ((k + 1) / n) * TAU, l: Loop = [], i0 = Math.asin(min(0.99, w0 / 2 / r0)), i1 = Math.asin(min(0.99, w1 / 2 / r1)), M = 22;
    const A0 = a + i0, B0 = b - i0, A1 = a + i1 + twist, B1 = b - i1 + twist;
    for (let j = 0; j <= 10; j++) { const t = A0 + ((B0 - A0) * j) / 10; l.push([r0 * cos(t), r0 * sin(t)]); }
    for (let j = 0; j <= M; j++) { const t = B1 + ((A1 - B1) * j) / M; l.push([r1 * cos(t), r1 * sin(t)]); }
    return soften(l, fillet, 5, 30);
  });
}

/* ---------- Outlines from distances: bridges are drawn as smooth unions of fingers and bosses. ---------- */
export type Field = (x: number, y: number) => number;
export const disc = (cx: number, cy: number, r: number): Field => (x, y) => hypot(x - cx, y - cy) - r;
/** A finger: thick at a, thin at b. */
export const finger = (a: P, b: P, ra: number, rb: number): Field => (x, y) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)); return hypot(x - a[0] - dx * t, y - a[1] - dy * t) - (ra + (rb - ra) * (t * t * (3 - 2 * t)));
};
/** A finger that bends through m. */
export const bent = (a: P, m: P, b: P, ra: number, rb: number, n = 14): Field => {
  const pts: P[] = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = 1 - t; return [w * w * a[0] + 2 * w * t * m[0] + t * t * b[0], w * w * a[1] + 2 * w * t * m[1] + t * t * b[1]]; });
  return (x, y) => { let d = 1e9; for (let i = 0; i < n; i++) { const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], t = clamp(((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy)), u = (i + t) / n; d = min(d, hypot(x - p[0] - dx * t, y - p[1] - dy * t) - (ra + (rb - ra) * u)); } return d; };
};
export const blend = (k: number, ...fs: Field[]): Field => (x, y) => fs.reduce((a, f) => { const b = f(x, y), h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, 1e3);
export const both = (...fs: Field[]): Field => (x, y) => max(...fs.map((f) => f(x, y)));
export const less = (a: Field, b: Field, k = 0): Field => (x, y) => { const p = a(x, y), q = -b(x, y); if (!k) return max(p, q); const h = max(k - abs(p - q), 0) / k; return max(p, q) + h * h * k * 0.25; };
export const grow = (f: Field, r: number): Field => (x, y) => f(x, y) - r;
/** A slice of a ring, between two angles in degrees. */
export const band = (r0: number, r1: number, a0: number, a1: number): Field => { const m = (((a0 + a1) / 2) * PI) / 180, h = ((a1 - a0) / 2) * (PI / 180); return (x, y) => { const r = hypot(x, y); let t = atan2(y, x) - m; t = atan2(sin(t), cos(t)); return max(r - r1, r0 - r, (abs(t) - h) * r); }; };

/** Walks the zero line of a field. Returns the outline first, then the holes. */
export function outline(f: Field, x0: number, y0: number, x1: number, y1: number, step = 0.12): Loop[] {
  const nx = Math.ceil((x1 - x0) / step), ny = Math.ceil((y1 - y0) / step), v = new Float32Array((nx + 1) * (ny + 1));
  // Most of the sheet is far from any edge, and a distance says how far. Only the blocks an edge can pass through are measured.
  const B = 8, R = B * step * 0.7072 * 1.3; for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    const c = f(x0 + (bi + B / 2) * step, y0 + (bj + B / 2) * step), far = Math.abs(c) > R, w = c < 0 ? -1 : 1;
    for (let j = bj; j <= Math.min(bj + B, ny); j++) for (let i = bi; i <= Math.min(bi + B, nx); i++) { const k = j * (nx + 1) + i; if (!far) v[k] = f(x0 + i * step, y0 + j * step) || 1e-9; else if (!v[k]) v[k] = w; }
  }
  const next = new Map<number, number>(), pt = new Map<number, P>(), key = (i: number, j: number, d: number) => (j * (nx + 1) + i) * 2 + d;
  const edge = (i: number, j: number, d: number) => {
    const k = key(i, j, d); if (!pt.has(k)) { const a = v[j * (nx + 1) + i], b = d ? v[(j + 1) * (nx + 1) + i] : v[j * (nx + 1) + i + 1], t = a / (a - b); let p: P = [x0 + (i + (d ? 0 : t)) * step, y0 + (j + (d ? t : 0)) * step];
      for (let n = 0; n < 3; n++) { const e = step * 0.05, g = f(p[0], p[1]), gx = (f(p[0] + e, p[1]) - f(p[0] - e, p[1])) / (2 * e), gy = (f(p[0], p[1] + e) - f(p[0], p[1] - e)) / (2 * e), q = gx * gx + gy * gy; if (q < 0.05) break; p = [p[0] - (gx * g) / q * 0.8, p[1] - (gy * g) / q * 0.8]; }
      pt.set(k, p); } return k; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = v[j * (nx + 1) + i] < 0, b = v[j * (nx + 1) + i + 1] < 0, c = v[(j + 1) * (nx + 1) + i + 1] < 0, d = v[(j + 1) * (nx + 1) + i] < 0, s = +a | (+b << 1) | (+c << 2) | (+d << 3);
    if (!s || s === 15) continue;
    const B = () => edge(i, j, 0), R = () => edge(i + 1, j, 1), T = () => edge(i, j + 1, 0), L = () => edge(i, j, 1), go = (p: number, q: number) => next.set(p, q);
    if (s === 1) go(B(), L()); else if (s === 2) go(R(), B()); else if (s === 3) go(R(), L()); else if (s === 4) go(T(), R()); else if (s === 6) go(T(), B()); else if (s === 7) go(T(), L()); else if (s === 8) go(L(), T());
    else if (s === 9) go(B(), T()); else if (s === 11) go(R(), T()); else if (s === 12) go(L(), R()); else if (s === 13) go(B(), R()); else if (s === 14) go(L(), B()); else if (s === 5) { go(B(), L()); go(T(), R()); } else { go(R(), B()); go(L(), T()); }
  }
  const loops: Loop[] = [];
  while (next.size) { const [s] = next.keys(); const l: Loop = []; let k: number | undefined = s; while (k !== undefined && next.has(k)) { l.push(pt.get(k)!); const n: number = next.get(k)!; next.delete(k); k = n; } if (l.length > 8) loops.push(thin(l, step * 0.22)); }
  return loops.sort((a, b) => abs(area(b)) - abs(area(a)));
}
/** Drops points closer together than d. */
const thin = (l: Loop, d: number) => { const o: Loop = []; for (const p of l) { const q = o[o.length - 1]; if (!q || hypot(p[0] - q[0], p[1] - q[1]) > d) o.push(p); } return o; };

export function cutFrom(f: Field, z0: number, z1: number, cut: Cut = {}, box = 15.2, step = 0.12, extra: Loop[] = []) { const [o, ...h] = outline(f, -box, -box, box, box, step); return plate(o, [...h, ...extra], z0, z1, cut); }

/** A screw head with its slot, 0 at the seat. */
export function screw(r: number, h = 0.42, shank = 0, shankR = r * 0.5) {
  const w = r * 0.13, a = Math.asin(w / r), half = (s: number): Loop => { const l: Loop = [], N = 26; for (let i = 0; i <= N; i++) { const t = a + ((PI - 2 * a) * i) / N; l.push([r * cos(t), s * r * sin(t)]); } return l; };
  const parts = [plate(half(1), [], h * 0.45, h, { top: r * 0.13, bottom: 0 }), plate(half(-1), [], h * 0.45, h, { top: r * 0.13, bottom: 0 }), drum(r, 0, h * 0.45, 0.001, 0, 52)];
  if (shank) { const sec: P[] = []; const n = Math.round(shank / 0.14); sec.push([0, 0]); for (let i = 0; i < n; i++) { const z = -(i / n) * shank; sec.push([shankR * 0.86, z], [shankR, z - (shank / n) * 0.5]); } sec.push([shankR * 0.86, -shank], [0, -shank - 0.02]); parts.push(turned(sec, 24)); }
  return weld(...parts);
}
/** A ruby with its oil sink. */
export const ruby = (r: number, hole: number, h = 0.34, n = 72) => turned([[hole, h * 0.42], [hole * 1.6, h * 0.46], [r * 0.36, h * 0.56], [r * 0.5, h * 0.76], [r * 0.6, h * 0.9], [r * 0.68, h * 0.97], [r * 0.76, h], [r * 0.93, h], [r, h * 0.86], [r, 0], [hole, 0], [hole, h * 0.42]], n, 40);
/** The gold setting round it. */
export const chaton = (r: number, bore: number, h = 0.36, n = 72) => turned([[bore, h * 0.78], [bore + (r - bore) * 0.3, h * 0.98], [bore + (r - bore) * 0.42, h], [r - 0.05, h], [r, h - 0.05], [r, 0], [bore, 0], [bore, h * 0.78]], n);

/** A ribbon on edge along a path. `u` runs 0..1 along it, so that a shader can wind it. */
export function ribbon(n: number, z0: number, z1: number, thick: number) {
  const u: number[] = [], side: number[] = [], idx: number[] = [], pos: number[] = [], nor: number[] = [], zone: number[] = [];
  const faces: [number, number, number, number, number][] = [[-1, z0, -1, z1, 0], [-1, z1, 1, z1, 1], [1, z1, 1, z0, 2], [1, z0, -1, z0, 3]];
  for (const [s0, za, s1, zb, f] of faces) { const o = u.length; for (let i = 0; i <= n; i++) { for (const [s, z] of [[s0, za], [s1, zb]]) { u.push(i / n); side.push(s * thick * 0.5); pos.push(0, 0, z); nor.push(f === 0 ? -1 : f === 2 ? 1 : 0, 0, f === 1 ? 1 : f === 3 ? -1 : 0); zone.push(f === 1 ? 0 : f === 3 ? 3 : 2); } } for (let i = 0; i < n; i++) { const k = o + i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('zone', new THREE.Float32BufferAttribute(zone, 1));
  g.setAttribute('along', new THREE.Float32BufferAttribute(u, 1)); g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1)); g.setIndex(idx); return g;
}

/** The escape wheel's club teeth, leaning into the direction of travel (counter-clockwise). */
export function clubs(N: number, r: number): Loop {
  const l: Loop = [], p = TAU / N, d = PI / 180, put = (rad: number, a: number) => l.push([rad * cos(a), rad * sin(a)]), r0 = r * 0.73;
  for (let i = 0; i < N; i++) {
    const a = i * p; // the locking corner is at angle a on radius r
    put(r0, a - 10.5 * d); put(r0 * 1.006, a - 8.8 * d); put(r * 0.79, a - 7.4 * d); put(r * 0.86, a - 6.2 * d); put(r * 0.915, a - 5.6 * d); put(r * 0.95, a - 5.3 * d);
    put(r * 0.968, a - 5.0 * d); put(r * 0.995, a - 0.35 * d); put(r, a); put(r * 0.985, a + 0.05 * d); put(r * 0.93, a - 0.8 * d); put(r * 0.87, a - 1.5 * d); put(r * 0.80, a - 1.9 * d); put(r0 * 1.03, a - 1.2 * d); put(r0, a + 1.2 * d);
    put(r0, a + 6 * d);
  }
  return l;
}
export { sqrt as root };
