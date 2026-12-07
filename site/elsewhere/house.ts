// ELSEWHERE — the house: an oval stair hall entered through a vaulted vestibule.
// Everything is in metres; y is up, the hall is centred on the origin, the vestibule runs along +z.
import * as THREE from 'three';
import { PRINTS, aspectOf } from './data';

const D = Math.PI / 180;
export const A = 8.6, B = 6.8;     // oval hall, semi-axes along x and z
export const WH = 15.8;            // top of the wall (cornice)
export const LY = 17.5;            // foot of the lantern
export const LK = 0.42;            // lantern size, as a fraction of the oval
export const T0 = 112 * D;         // foot of the stair (angle round the oval)
export const T1 = 562 * D;         // head of the stair, a turn and a quarter on
export const HT = 12.0;            // height of the upper landing
export const NT = 80;              // treads
export const RISE = HT / NT, DT = (T1 - T0) / NT;
export const SW = 2.0;             // width of the stair, from the wall to the outside of the parapet
export const PW = 0.2;             // parapet thickness
export const VW = 2.0, VS = 4.05;  // vestibule half-width and spring of its vault
export const VZ1 = 13.4;           // outer end of the vestibule
export const TL = T1 + 38 * D;     // end of the upper landing
export const EYE = 1.62;
export const URNS: number[] = [];   // degrees round the oval for plinths with urns; none: the photographs paint them better

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** A point on the oval wall, moved d metres inwards along its normal. */
export function wallAt(t: number, d = 0): [number, number] {
  const c = Math.cos(t), s = Math.sin(t);
  const nx = B * c, nz = A * s, l = Math.hypot(nx, nz);
  return [A * c - (d * nx) / l, B * s - (d * nz) / l];
}
export function normalAt(t: number): [number, number] { // outward
  const nx = B * Math.cos(t), nz = A * Math.sin(t), l = Math.hypot(nx, nz);
  return [nx / l, nz / l];
}
export function tangentAt(t: number): [number, number] { // direction of climbing
  const tx = -A * Math.sin(t), tz = B * Math.cos(t), l = Math.hypot(tx, tz);
  return [tx / l, tz / l];
}
/** The pitch line: through the middle of each tread; flat on the landing. */
export const pitch = (t: number) => (t <= T0 ? 0 : t >= T1 ? HT : RISE * ((t - T0) / DT + 0.5) * clamp((t - T0) / (DT * 0.5)));
export const zOval = (x: number) => B * Math.sqrt(Math.max(0, 1 - (x * x) / (A * A)));
export const archTop = (x: number) => VS + Math.sqrt(Math.max(0, VW * VW - x * x));

// ---------------------------------------------------------------- slots
export type Slot = { k: number; print: number; t: number; c: THREE.Vector3; n: THREE.Vector3; r: THREE.Vector3; hw: number; hh: number; iw: number; ih: number };
export const FR = 0.085;   // frame moulding width
export const MATW = 0.0;   // no mount: paintings sit straight in the frame

/** Arc length along the wall, as a table, for spacing the pictures. */
const wallLen = (() => {
  const n = 4000, a = T0, b = TL;
  const s = new Float64Array(n + 1);
  let p = wallAt(a);
  for (let i = 1; i <= n; i++) { const q = wallAt(a + ((b - a) * i) / n); s[i] = s[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; }
  return { a, b, n, s, total: s[n], tOf(L: number) { let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; (s[m] < L ? (lo = m) : (hi = m)); } return a + ((b - a) * lo) / n; } };
})();

export const SLOTS: Slot[] = (() => {
  const out: Slot[] = [];
  const n = PRINTS.length;
  const start = 8.8, end = wallLen.total - 4.6;   // the first picture is the one beside you where the page opens
  // salon rhythm: a large picture, then two smaller ones
  const big = (i: number) => i % 3 === 0;
  for (let i = 0; i < n; i++) {
    const L = start + ((end - start) * i) / (n - 1);
    const t = wallLen.tOf(L);
    const a = aspectOf(i);
    const long = big(i) ? 1.55 : 1.12;
    const iw = a >= 1 ? long : long * a, ih = a >= 1 ? long / a : long;
    const hw = iw / 2 + FR, hh = ih / 2 + FR;
    const [x, z] = wallAt(t, 0.04);
    const [nx, nz] = normalAt(t);
    const [tx, tz] = tangentAt(t);
    const y = pitch(t) + 1.62 + (big(i) ? 0.12 : 0);
    out.push({ k: i, print: i, t, c: new THREE.Vector3(x, y, z), n: new THREE.Vector3(-nx, 0, -nz), r: new THREE.Vector3(tx, 0, tz), hw, hh, iw, ih });
  }
  return out;
})();

// ---------------------------------------------------------------- geometry
type Part = 'wall' | 'floor' | 'tread' | 'riser' | 'soffit' | 'parapet' | 'cap' | 'ceiling' | 'lantern' | 'sky' | 'vfloor' | 'vwall' | 'vault' | 'door' | 'band' | 'cornice' | 'plinth' | 'urn' | 'portal';
class Builder {
  pos: number[] = []; nor: number[] = []; idx: number[] = []; uv: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], n?: number[], uv?: number[][]) { // a b c d anticlockwise seen from the front
    const i = this.pos.length / 3;
    const nn = n ?? (() => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(x[0], x[1], x[2]) || 1; return [x[0] / l, x[1] / l, x[2] / l]; })();
    for (const p of [a, b, c, d]) { this.pos.push(p[0], p[1], p[2]); this.nor.push(nn[0], nn[1], nn[2]); }
    for (let j = 0; j < 4; j++) this.uv.push(uv ? uv[j][0] : 0, uv ? uv[j][1] : 0);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** A strip between two polylines (same length); front is to the left walking along `a` with `b` above. */
  strip(a: number[][], b: number[][]) { for (let i = 0; i < a.length - 1; i++) this.quad(a[i], a[i + 1], b[i + 1], b[i]); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}

const P3 = (t: number, d: number, y: number) => { const [x, z] = wallAt(t, d); return [x, y, z]; };

export function buildHouse() {
  const parts: Record<Part, Builder> = {} as never;
  const P = (k: Part) => (parts[k] ??= new Builder());

  // -- the oval wall, with the vestibule arch cut out of it
  const ta = Math.acos(VW / A), tb = Math.PI - ta;
  {
    const w = P('wall');
    const ring = (t0: number, t1: number, n: number, bottom: (t: number) => number) => {
      const lo: number[][] = [], hi: number[][] = [];
      for (let i = 0; i <= n; i++) { const t = t0 + ((t1 - t0) * i) / n; lo.push(P3(t, 0, bottom(t))); hi.push(P3(t, 0, WH)); }
      // inside faces the centre: walk clockwise seen from inside -> reverse
      for (let i = 0; i < n; i++) w.quad(lo[i + 1], lo[i], hi[i], hi[i + 1]);
    };
    ring(tb, ta + 2 * Math.PI, 420, () => 0);
    ring(ta, tb, 64, (t) => archTop(A * Math.cos(t)));
  }
  // -- floor of the hall
  {
    const f = P('floor'), n = 160;
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * 2 * Math.PI, t1 = ((i + 1) / n) * 2 * Math.PI;
      const a = P3(t0, 0, 0), b = P3(t1, 0, 0);
      f.quad([0, 0, 0], [0, 0, 0], b, a, [0, 1, 0]);
    }
  }
  // -- coved ceiling and the lantern
  {
    const c = P('ceiling'), n = 200, m = 14;
    const ringAt = (u: number) => { const ph = (u * Math.PI) / 2; const k = LK + (1 - LK) * Math.cos(ph); return { k, y: WH + (LY - WH) * Math.sin(ph) }; };
    for (let j = 0; j < m; j++) {
      const r0 = ringAt(j / m), r1 = ringAt((j + 1) / m);
      for (let i = 0; i < n; i++) {
        const t0 = (i / n) * 2 * Math.PI, t1 = ((i + 1) / n) * 2 * Math.PI;
        const p = (t: number, r: { k: number; y: number }) => [A * r.k * Math.cos(t), r.y, B * r.k * Math.sin(t)];
        c.quad(p(t1, r0), p(t0, r0), p(t0, r1), p(t1, r1), undefined, [[(i + 1) / n, j / m], [i / n, j / m], [i / n, (j + 1) / m], [(i + 1) / n, (j + 1) / m]]);
      }
    }
    const l = P('lantern'), s = P('sky');
    const LH = 1.25;
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * 2 * Math.PI, t1 = ((i + 1) / n) * 2 * Math.PI;
      const p = (t: number, y: number) => [A * LK * Math.cos(t), y, B * LK * Math.sin(t)];
      l.quad(p(t1, LY), p(t0, LY), p(t0, LY + LH), p(t1, LY + LH));
      s.quad([0, LY + LH + 0.35, 0], [0, LY + LH + 0.35, 0], p(t0, LY + LH), p(t1, LY + LH), [0, -1, 0]);
    }
  }
  // -- the stair: treads, risers, a smooth soffit, a solid parapet with a moulded cap
  {
    const tr = P('tread'), ri = P('riser');
    const sub = 4, dIn = SW - PW;
    for (let k = 0; k < NT; k++) {
      const ta0 = T0 + k * DT, y0 = k * RISE, y1 = (k + 1) * RISE;
      // riser at the front of the tread (faces down the stair)
      const r0: number[][] = [], r1: number[][] = [];
      for (let j = 0; j <= 4; j++) { const d = (dIn * j) / 4; r0.push(P3(ta0, d, y0 - (k ? 0.02 : 0))); r1.push(P3(ta0, d, y1)); }
      ri.strip(r0, r1);
      // tread top
      for (let j = 0; j < sub; j++) {
        const t0 = ta0 + (DT * j) / sub, t1 = ta0 + (DT * (j + 1)) / sub;
        tr.quad(P3(t0, 0, y1), P3(t1, 0, y1), P3(t1, dIn, y1), P3(t0, dIn, y1), [0, 1, 0]);
      }
    }
    // the upper landing
    for (let j = 0; j < 40; j++) {
      const t0 = T1 + ((TL - T1) * j) / 40, t1 = T1 + ((TL - T1) * (j + 1)) / 40;
      tr.quad(P3(t0, 0, HT), P3(t1, 0, HT), P3(t1, dIn, HT), P3(t0, dIn, HT), [0, 1, 0]);
    }
    const so = P('soffit'), pa = P('parapet'), cap = P('cap');
    const n = 900, TH = 0.46, CAPH = 0.95;
    const yS = (t: number) => Math.max(0, pitch(t) - TH - 0.06 * Math.max(0, 1 - (t - T0) / (DT * 3)));
    for (let i = 0; i < n; i++) {
      const t0 = T0 + ((TL - T0) * i) / n, t1 = T0 + ((TL - T0) * (i + 1)) / n;
      // soffit: faces down
      const ua = ((t0 - T0) / (2 * Math.PI)) * 32, ub = ((t1 - T0) / (2 * Math.PI)) * 32;
      so.quad(P3(t1, 0, yS(t1)), P3(t0, 0, yS(t0)), P3(t0, SW, yS(t0)), P3(t1, SW, yS(t1)), undefined, [[ub, 0], [ua, 0], [ua, 1], [ub, 1]]);
      // parapet, void side (faces the centre)
      const top0 = pitch(t0) + CAPH, top1 = pitch(t1) + CAPH;
      pa.quad(P3(t0, SW, yS(t0)), P3(t1, SW, yS(t1)), P3(t1, SW, top1), P3(t0, SW, top0));
      // parapet, stair side (faces the wall)
      pa.quad(P3(t1, dIn, pitch(t1) - 0.12), P3(t0, dIn, pitch(t0) - 0.12), P3(t0, dIn, top0), P3(t1, dIn, top1));
      // cap: a rounded rail, a little wider than the parapet
      const prof = [[-0.04, 0], [-0.045, 0.05], [-0.025, 0.09], [0.1, 0.11], [0.225, 0.09], [0.245, 0.05], [0.24, 0]];
      for (let j = 0; j < prof.length - 1; j++) {
        const [a0, b0] = prof[j], [a1, b1] = prof[j + 1];
        cap.quad(P3(t1, dIn + a0, top1 + b0), P3(t0, dIn + a0, top0 + b0), P3(t0, dIn + a1, top0 + b1), P3(t1, dIn + a1, top1 + b1));
      }
    }
    // the parapet returns into the wall at the end of the landing, and ends in a block at the foot
    pa.quad(P3(TL, 0, HT - TH), P3(TL, SW, HT - TH), P3(TL, SW, HT + CAPH), P3(TL, 0, HT + CAPH));
    pa.quad(P3(T0, SW, 0), P3(T0, dIn, 0), P3(T0, dIn, CAPH + 0.1), P3(T0, SW, CAPH + 0.1));
  }
  // -- a carved string course following the stair along the wall
  {
    const b = P('band'), n = 900, BD = 0.07, B0 = -0.16, B1 = 0.34;
    for (let i = 0; i < n; i++) {
      const t0 = T0 - 2 * D + ((TL + 2 * D - T0) * i) / n, t1 = T0 - 2 * D + ((TL + 2 * D - T0) * (i + 1)) / n;
      const y0 = Math.max(0, pitch(t0)), y1 = Math.max(0, pitch(t1));
      b.quad(P3(t1, BD, y1 + B0), P3(t0, BD, y0 + B0), P3(t0, BD, y0 + B1), P3(t1, BD, y1 + B1));
      b.quad(P3(t1, 0, y1 + B1), P3(t0, 0, y0 + B1), P3(t0, BD, y0 + B1), P3(t1, BD, y1 + B1));
    }
  }
  // -- the cornice under the dome
  {
    const c = P('cornice'), n = 300;
    const prof = [[0, -0.62], [0.05, -0.62], [0.05, -0.42], [0.12, -0.36], [0.12, -0.3], [0.26, -0.16], [0.34, -0.06], [0.34, 0.02], [0, 0.02]];
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * 2 * Math.PI, t1 = ((i + 1) / n) * 2 * Math.PI;
      for (let j = 0; j < prof.length - 1; j++) {
        const [d0, h0] = prof[j], [d1, h1] = prof[j + 1];
        c.quad(P3(t1, d0, WH + h0), P3(t0, d0, WH + h0), P3(t0, d1, WH + h1), P3(t1, d1, WH + h1));
      }
    }
  }
  // -- plinths with stone urns on the ground floor, under the high part of the stair
  const box = (b: Builder, t: number, d0: number, d1: number, w: number, y0: number, y1: number) => {
    const [tx, tz] = tangentAt(t);
    const at = (d: number, s: number, y: number) => { const [x, z] = wallAt(t, d); return [x + tx * s, y, z + tz * s]; };
    b.quad(at(d1, w, y0), at(d1, -w, y0), at(d1, -w, y1), at(d1, w, y1));
    b.quad(at(d0, -w, y0), at(d1, -w, y0), at(d1, -w, y1), at(d0, -w, y1));
    b.quad(at(d1, w, y0), at(d0, w, y0), at(d0, w, y1), at(d1, w, y1));
    b.quad(at(d1, -w, y1), at(d1, w, y1), at(d0, w, y1), at(d0, -w, y1));
  };
  for (const deg of URNS) {
    const t = deg * D;
    box(P('plinth'), t, 0, 0.78, 0.36, 0, 0.12);
    box(P('plinth'), t, 0, 0.72, 0.3, 0.12, 1.02);
    box(P('plinth'), t, 0, 0.78, 0.36, 1.02, 1.1);
  }
  // -- a doorway at the end of the upper landing
  {
    const t = TL - 13 * D;
    box(P('portal'), t, 0, 0.16, 1.1, HT, HT + 2.65);
    box(P('portal'), t, 0, 0.3, 1.3, HT + 2.65, HT + 2.95);
  }
  // -- the vestibule: floor, walls, barrel vault, its doors folded back
  {
    const f = P('vfloor'), w = P('vwall'), v = P('vault'), dr = P('door');
    const n = 40;
    for (let i = 0; i < n; i++) {
      const x0 = -VW + (2 * VW * i) / n, x1 = -VW + (2 * VW * (i + 1)) / n;
      f.quad([x0, 0, VZ1], [x1, 0, VZ1], [x1, 0, zOval(x1)], [x0, 0, zOval(x0)], [0, 1, 0]);
    }
    const zl = zOval(VW);
    w.quad([-VW, 0, zl], [-VW, 0, VZ1], [-VW, VS, VZ1], [-VW, VS, zl], [1, 0, 0]);
    w.quad([VW, 0, VZ1], [VW, 0, zl], [VW, VS, zl], [VW, VS, VZ1], [-1, 0, 0]);
    w.quad([VW, 0, VZ1], [-VW, 0, VZ1], [-VW, VS + VW, VZ1], [VW, VS + VW, VZ1], [0, 0, -1]);
    const m = 48;
    for (let i = 0; i < m; i++) {
      const a0 = Math.PI - (Math.PI * i) / m, a1 = Math.PI - (Math.PI * (i + 1)) / m;
      const p = (a: number, z: number | null) => { const x = VW * Math.cos(a), y = VS + VW * Math.sin(a); return [x, y, z ?? zOval(x)]; };
      const nn = (a: number) => [-Math.cos(a), -Math.sin(a), 0];
      const q = [p(a0, null), p(a1, null), p(a1, VZ1), p(a0, VZ1)];
      const c = nn((a0 + a1) / 2);
      v.quad(q[1], q[0], q[3], q[2], c);
    }
    // two tall doors standing open against the walls, just inside the arch
    const DT2 = 0.09, DH = VS + 0.9, z0 = zl + 0.35, z1 = z0 + VW - 0.05;
    for (const s of [-1, 1]) {
      const x = s * (VW - DT2);
      dr.quad(s < 0 ? [x, 0, z0] : [x, 0, z1], s < 0 ? [x, 0, z1] : [x, 0, z0], s < 0 ? [x, DH, z1] : [x, DH, z0], s < 0 ? [x, DH, z0] : [x, DH, z1], [-s, 0, 0]);
      dr.quad(s < 0 ? [x, 0, z0] : [x, 0, z0], [s * VW, 0, z0], [s * VW, DH, z0], [x, DH, z0], [0, 0, -1]);
      dr.quad([x, DH, z0], [s * VW, DH, z0], [s * VW, DH, z1], [x, DH, z1], [0, 1, 0]);
    }
  }
  const out: Partial<Record<Part, THREE.BufferGeometry>> = {};
  for (const k of Object.keys(parts) as Part[]) out[k] = parts[k].geometry();
  // urns: turned stone, one lathe each
  const urnPts = [[0, 0], [0.17, 0], [0.17, 0.05], [0.1, 0.1], [0.09, 0.2], [0.2, 0.3], [0.31, 0.48], [0.32, 0.62], [0.26, 0.74], [0.2, 0.8], [0.24, 0.84], [0.24, 0.88], [0.12, 0.9], [0.05, 0.98], [0, 1.0]].map(([x, y]) => new THREE.Vector2(x, y));
  const urns = URNS.map((deg) => {
    const g = new THREE.LatheGeometry(urnPts, 40);
    const [x, z] = wallAt(deg * D, 0.39);
    g.translate(x, 1.1, z);
    return g.toNonIndexed();
  });
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const arrs = urns.map((g) => g.getAttribute(name).array as Float32Array);
    const all = new Float32Array(arrs.reduce((n, a) => n + a.length, 0)); let o = 0;
    for (const a of arrs) { all.set(a, o); o += a.length; }
    merged.setAttribute(name, new THREE.BufferAttribute(all, name === 'uv' ? 2 : 3));
  }
  if (URNS.length) out.urn = merged;
  return out as Record<Part, THREE.BufferGeometry>;
}

/** A gilt frame: a moulded ring around the picture, in the slot's own space (x right, y up, z out of the wall). */
export function frameGeometry(iw: number, ih: number) {
  const prof = [[0, 0.0], [0.0, 0.035], [0.018, 0.058], [0.04, 0.066], [0.06, 0.05], [0.072, 0.03], [0.085, 0.025], [0.085, 0.0]]; // [outward from the picture edge, depth]
  const b = new Builder();
  const hw = iw / 2, hh = ih / 2;
  // walk the four sides; each side is a set of quads along the profile, mitred at the corners
  const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  const outs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let s = 0; s < 4; s++) {
    const c0 = corners[s], c1 = corners[(s + 1) % 4], o0 = outs[s], o1 = outs[(s + 1) % 4];
    for (let j = 0; j < prof.length - 1; j++) {
      const [w0, z0] = prof[j], [w1, z1] = prof[j + 1];
      const p = (c: number[], o: number[], w: number, z: number) => [c[0] + o[0] * w, c[1] + o[1] * w, z];
      b.quad(p(c0, o0, w0, z0), p(c1, o1, w0, z0), p(c1, o1, w1, z1), p(c0, o0, w1, z1));
    }
  }
  const g = b.geometry();
  g.computeVertexNormals();
  return g;
}
