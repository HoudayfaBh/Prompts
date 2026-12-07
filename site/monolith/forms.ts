// Every solid in MONOLITH is a prism: an outline swept along an axis. Each flat face (and each run of
// smoothly turning faces) gets its own rectangle in one shared lightmap, so the sky and the sun can be
// baked once and the whole world drawn as a single mesh.
import * as THREE from 'three';

export type V2 = [number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- the site, in metres. You walk towards -z.
export const SUN = V(-0.46, 0.25, -0.85).normalize();            // low, ahead and to the left
export const GATE = { w: 24, h: 97.7, d: 64, slot: 3.2 };        // the proportions of Jost's capital I at weight 700
export const FLOOR = -0.3;                                       // solids start just under the water
export const PAD_TOP = 0.14;                                     // the causeway stands this far out of it

export const WORKS = ['gate', 'gnomon', 'annulus', 'ascent', 'overhang', 'arcade', 'triad'] as const;

/** The line you walk, as plan points (x, z). The causeway is laid along it and the camera follows it. */
const ROUTE: V2[] = [
  [0, 760], [0, 400], [0, 120], [0, 34], [0, -34], [0, -150], [0, -262], [14, -318], [20, -344], [20, -416],
  [24, -452], [34, -500], [34, -575], [22, -618], [3, -650], [3, -716], [-10, -760], [-24, -792], [-14, -842],
  [0, -872], [0, -930], [0, -1000], [0, -1090], [0, -1128],
];
export const route = new THREE.CatmullRomCurve3(ROUTE.map(([x, z]) => V(x, 0, z)), false, 'centripetal', 0.5);
route.arcLengthDivisions = 2400;
export const ROUTE_LEN = route.getLength();
/** Distance along the route at which it crosses a given z (the route never doubles back in z). */
export const routeAtZ = (z: number) => {
  let a = 0, b = 1;
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (route.getPointAt(m).z > z) a = m; else b = m; }
  return ((a + b) / 2) * ROUTE_LEN;
};

// ---------------------------------------------------------------- the builder
type Chart = { w: number; h: number; k: number; x: number; y: number };
export type Region = { start: number; count: number; centre: THREE.Vector3; radius: number };

export class Builder {
  pos: number[] = []; nor: number[] = []; cuv: number[] = []; chartOf: number[] = []; tag: number[] = []; idx: number[] = [];
  charts: Chart[] = [];
  regions: Region[] = [];
  work = 0;        // which work a solid belongs to (0 gate, 1..6, 7 = causeway and stelae)
  finish = 0;      // what it is made of (the list is above build)
  density = 1;     // lightmap texels, relative to the rest
  private open = 0;

  /** Everything added until the next call shares one bake: a patch of the site small enough for a sharp shadow map. */
  region() {
    this.close();
    this.open = this.idx.length;
  }
  close() {
    const start = this.open, count = this.idx.length - start;
    if (!count) return;
    const box = new THREE.Box3();
    for (let i = start; i < start + count; i++) { const v = this.idx[i] * 3; box.expandByPoint(V(this.pos[v], this.pos[v + 1], this.pos[v + 2])); }
    const s = box.getBoundingSphere(new THREE.Sphere());
    this.regions.push({ start, count, centre: s.center, radius: s.radius });
    this.open = this.idx.length;
  }

  private chart(w: number, h: number) { this.charts.push({ w, h, k: this.density, x: 0, y: 0 }); return this.charts.length - 1; }
  /** along: metres along the face, measured level (the shader lays joints, boards and streaks out with it). */
  private vert(p: THREE.Vector3, n: THREE.Vector3, cu: number, cv: number, chart: number, along: number) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.cuv.push(cu, cv); this.chartOf.push(chart);
    this.tag.push(this.work, this.finish, along + (chart % 7) * 0.61);
    return this.pos.length / 3 - 1;
  }

  /**
   * Sweep an outline (with holes) from w0 to w1 along W = U x V. Points are (u, v) in the plane through o.
   * crease: faces that turn by more than this many degrees get their own chart and a hard edge.
   */
  extrude(outline: V2[], holes: V2[][], o: THREE.Vector3, U: THREE.Vector3, Vv: THREE.Vector3, w0: number, w1: number, opt: { caps?: [boolean, boolean]; crease?: number } = {}) {
    const W = V().crossVectors(U, Vv);
    const at = (u: number, v: number, w: number) => V().copy(o).addScaledVector(U, u).addScaledVector(Vv, v).addScaledVector(W, w);
    const area = (c: V2[]) => c.reduce((s, p, i) => { const q = c[(i + 1) % c.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
    const out = area(outline) > 0 ? outline : [...outline].reverse();
    const hs = holes.map((h) => (area(h) > 0 ? [...h].reverse() : h));
    const cos = Math.cos(((opt.crease ?? 25) * Math.PI) / 180);
    const caps = opt.caps ?? [false, true], upright = Math.abs(W.y) > 0.9;

    for (const c of [out, ...hs]) {
      const n = c.length;
      const en = c.map((p, i) => { const q = c[(i + 1) % n]; const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l] as V2; });
      const sharp = c.map((_, i) => { const a = en[(i + n - 1) % n], b = en[i]; return a[0] * b[0] + a[1] * b[1] < cos; });
      const first = sharp.indexOf(true);
      const runs: number[][] = [];                      // each run is a list of edge indices
      if (first < 0) runs.push(c.map((_, i) => i));
      else for (let i = 0, run: number[] = []; i < n; i++) {
        const e = (first + i) % n;
        run.push(e);
        if (sharp[(e + 1) % n]) { runs.push(run); run = []; }
      }
      for (const run of runs) {
        const closed = first < 0;
        const len = run.reduce((s, e) => { const p = c[e], q = c[(e + 1) % n]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
        const ch = this.chart(len, w1 - w0);
        let along = 0;
        const col: [number, number][] = [];
        for (let j = 0; j <= run.length; j++) {
          const e = run[Math.min(j, run.length - 1)], vi = j < run.length ? e : (e + 1) % n;
          const a = j === 0 ? (closed ? en[(e + n - 1) % n] : en[e]) : en[run[j - 1]];
          const b = j === run.length ? (closed ? en[run[0]] : en[e]) : en[e];
          const nn = V().addScaledVector(U, a[0] + b[0]).addScaledVector(Vv, a[1] + b[1]).normalize();
          const p = c[vi];
          col.push([this.vert(at(p[0], p[1], w0), nn, along, 0, ch, upright ? along : 0), this.vert(at(p[0], p[1], w1), nn, along, w1 - w0, ch, upright ? along : w1 - w0)]);
          if (j < run.length) { const q = c[(vi + 1) % n]; along += Math.hypot(q[0] - p[0], q[1] - p[1]); }
        }
        for (let j = 0; j < run.length; j++) { const [a, d] = col[j], [b, cc] = col[j + 1]; this.idx.push(a, b, cc, a, cc, d); }
      }
    }

    if (caps[0] || caps[1]) {
      const all = [...out, ...hs.flat()];
      const tris = THREE.ShapeUtils.triangulateShape(out.map((p) => new THREE.Vector2(...p)), hs.map((h) => h.map((p) => new THREE.Vector2(...p))));
      const us = out.map((p) => p[0]), vs = out.map((p) => p[1]);
      const u0 = Math.min(...us), v0 = Math.min(...vs), bw = Math.max(...us) - u0, bh = Math.max(...vs) - v0;
      for (const top of [false, true]) {
        if (!caps[top ? 1 : 0]) continue;
        const ch = this.chart(bw, bh), n = top ? W.clone() : W.clone().negate();
        const ids = all.map((p) => this.vert(at(p[0], p[1], top ? w1 : w0), n, p[0] - u0, p[1] - v0, ch, p[0] - u0));
        for (const [a, b, c] of tris) {
          const A = all[a], B = all[b], C = all[c];
          const ccw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
          if (ccw === top) this.idx.push(ids[a], ids[b], ids[c]); else this.idx.push(ids[a], ids[c], ids[b]);
        }
      }
    }
  }

  /** A plan outline (x, z) raised from y0 to y1. */
  rise(plan: V2[], y0: number, y1: number, opt: { holes?: V2[][]; caps?: [boolean, boolean]; crease?: number } = {}) {
    const flip = (c: V2[]) => c.map(([x, z]) => [x, -z] as V2);
    this.extrude(flip(plan), (opt.holes ?? []).map(flip), V(), V(1, 0, 0), V(0, 0, -1), y0, y1, opt);
  }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, caps: [boolean, boolean] = [false, true]) {
    this.rise([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y0, y1, { caps });
  }

  /**
   * Turn a profile (r, y) about the upright axis through (cx, cz). Each edge of the profile becomes one band,
   * unrolled into its own strip of the lightmap; a band faces to the right of the way the profile is drawn.
   */
  lathe(cx: number, cz: number, prof: V2[], opt: { a0?: number; a1?: number; step?: number; closed?: boolean } = {}) {
    const a0 = opt.a0 ?? 0, a1 = opt.a1 ?? 360, n = Math.max(2, Math.round((a1 - a0) / (opt.step ?? 6)));
    const span = ((a1 - a0) * Math.PI) / 180;
    for (let e = 0; e < prof.length - (opt.closed ? 0 : 1); e++) {
      const p = prof[e], q = prof[(e + 1) % prof.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const nr = (q[1] - p[1]) / len, ny = -(q[0] - p[0]) / len, wide = span * Math.max(p[0], q[0]);
      const ch = this.chart(wide, len);
      let last: [number, number] | null = null;
      for (let j = 0; j <= n; j++) {
        const t = j / n, a = (a0 * Math.PI) / 180 + span * t, c = Math.cos(a), s = Math.sin(a), nn = V(nr * c, ny, nr * s);
        const col: [number, number] = [
          this.vert(V(cx + c * p[0], p[1], cz + s * p[0]), nn, t * wide, 0, ch, span * t * p[0]),
          this.vert(V(cx + c * q[0], q[1], cz + s * q[0]), nn, t * wide, len, ch, span * t * q[0]),
        ];
        if (last) this.idx.push(last[0], last[1], col[1], last[0], col[1], col[0]);
        last = col;
      }
    }
  }

  /** Pack the charts into a square atlas and return the finished geometry. */
  pack(size: number, pad = 2) {
    this.close();
    const fits = (t: number) => {
      const order = this.charts.map((_, i) => i).sort((a, b) => this.charts[b].h * this.charts[b].k - this.charts[a].h * this.charts[a].k);
      let x = 0, y = 0, row = 0;
      for (const i of order) {
        const c = this.charts[i], w = Math.ceil(c.w * c.k * t) + 2 * pad + 1, h = Math.ceil(c.h * c.k * t) + 2 * pad + 1;
        if (w > size) return false;
        if (x + w > size) { x = 0; y += row; row = 0; }
        if (y + h > size) return false;
        c.x = x; c.y = y; x += w; row = Math.max(row, h);
      }
      return true;
    };
    let lo = 0.2, hi = 40;
    for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
    fits(lo);
    const n = this.pos.length / 3, uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const c = this.charts[this.chartOf[i]];
      uv[i * 2] = (c.x + pad + 0.5 + this.cuv[i * 2] * c.k * lo) / size;
      uv[i * 2 + 1] = (c.y + pad + 0.5 + this.cuv[i * 2 + 1] * c.k * lo) / size;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('tag', new THREE.Float32BufferAttribute(this.tag, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return { geometry: g, texels: lo, regions: this.regions, charts: this.charts.length };
  }
}

// ---------------------------------------------------------------- the gate, six buildings and the causeway
// Finishes: 0 board-marked concrete, 1 panel concrete, 2 paving, 3 glass, 4 stone, 5 timber, 6 weathering steel,
// 7 bronze, 8 brick, 9 white concrete, 10 hedge. Glass is always a body of its own, set back behind whatever
// clads it, so that every window has a reveal you can see the side of.
const arc = (cx: number, cz: number, r: number, a0: number, a1: number, step = 2): V2[] => {
  const n = Math.max(2, Math.round(Math.abs(a1 - a0) / step)), out: V2[] = [];
  for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return out;
};
const rect = (u0: number, u1: number, v0: number, v1: number): V2[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

export const GNOMON = { x0: -27, x1: -11, toe: -105, heel: -250, low: 6, h: 72, skin: 0.9 };
export const ANNULUS = { x: 20, z: -380, ro: 36, ri: 24, h: 15, glass: 1.2, door: 9, lintel: 4.8 };
export const STAIR = { x0: 41, z0: -564, z1: -520, run: 7.5, rise: 4.5, storeys: 12 };
export const BAR = { x0: -4, x1: 10, y0: 16, y1: 28, z0: -640, z1: -770, pier: 24 };
export const ARCADE = { x: 56, z0: -906, z1: -894, h: 42, open: 9.6, pier: 5.6, spring: 14, sill: 24, spring2: 30 };
export const DRUMS = [{ x: -21, z: -1045, r: 17, h: 86 }, { x: 21, z: -1045, r: 17, h: 60 }, { x: 36, z: -1088, r: 12, h: 38 }];

export function build(size = 4096) {
  const b = new Builder();
  const hw = GATE.w / 2, hs = GATE.slot / 2, hd = GATE.d / 2;
  const AX = V(0, 0, -1), ACROSS = V(1, 0, 0), UP = V(0, 1, 0);     // a profile drawn in (-z, y) is swept towards +x; one in (x, y) towards +z

  // 0 The gate: two halves of one block, left as it came out of the formwork. A cut along the sun's bearing lets a single blade of light cross the slot.
  b.region(); b.work = 0; b.finish = 0;
  const sx = SUN.x / Math.hypot(SUN.x, SUN.z), sz = SUN.z / Math.hypot(SUN.x, SUN.z);
  const zi = 8, zo = zi + ((hw - hs) / -sx) * sz, half = 0.36 / -sx;             // where the cut meets the inner and outer faces
  b.rise([[-hw, hd], [-hs, hd], [-hs, zi + half], [-hw, zo + half]], FLOOR, GATE.h);
  b.rise([[-hw, zo - half], [-hs, zi - half], [-hs, -hd], [-hw, -hd]], FLOOR, GATE.h);
  b.box(hs, hw, FLOOR, GATE.h, -hd, hd);

  // 1 Gnomon: a wedge of weathering steel that rises away from you. Two skins, a roof between them, and the glass
  // a skin's thickness behind the windows cut through the east one.
  b.region(); b.work = 1;
  const G = GNOMON, uT = -G.toe, uH = -G.heel, slope = (G.h - G.low) / (uH - uT), roof = (u: number) => G.low + (u - uT) * slope;
  const wedge: V2[] = [[uT, FLOOR], [uH, FLOOR], [uH, G.h], [uT, G.low]], win: V2[][] = [];
  for (const [u0, u1] of [[113, 150], [154, 200], [204, 243]]) win.push(rect(u0, u1, 0.6, 4.9));       // the ground floor, open to the water
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (a: number[]) => a[Math.floor(rnd() * a.length)];
  for (let k = 1; k < 14; k++) {                                   // above it, windows of five widths, as many to a floor as the roof leaves room for
    const y0 = 0.6 + 4.6 * k + 0.9, y1 = y0 + 2.6;
    let u = uT + (y1 + 1.6 - G.low) / slope + rnd() * 3;
    while (u < 243) {
      const w = Math.min(pick([1.4, 2.6, 2.6, 4.2, 6.4]), 244.5 - u);
      if (w < 1.2) break;
      win.push(rect(u, u + w, y0, y1));
      u += w + pick([1.3, 1.3, 2.6, 3.9]);
    }
  }
  b.finish = 6;
  b.extrude(wedge, win, V(), AX, UP, G.x1 - G.skin, G.x1, { caps: [false, true] });
  b.extrude(wedge, [], V(), AX, UP, G.x0, G.x0 + G.skin, { caps: [true, false] });
  b.density = 0.6;
  b.extrude([[uT, G.low - 0.8], [uH, G.h - 0.8], [uH, G.h], [uT, G.low]], [], V(), AX, UP, G.x0 + G.skin, G.x1 - G.skin, { caps: [false, false] });
  b.box(G.x0 + G.skin, G.x1 - G.skin, FLOOR, G.h - 0.8, G.heel, G.heel + 1, [false, false]);
  b.finish = 3; b.density = 0.3;                                   // the way in is at the low end, four metres back under the roof
  b.extrude([[uT + 4, FLOOR], [uH - 1, FLOOR], [uH - 1, roof(uH - 1) - 0.8], [uT + 4, roof(uT + 4) - 0.8]], [], V(), AX, UP, G.x0 + G.skin, G.x1 - G.skin, { caps: [false, true] });

  // 2 Annulus: a ring three floors tall around a court, glazed inside and out behind a screen of fins.
  // You walk in under it on one side and out under it on the other.
  b.region(); b.work = 2;
  const A = ANNULUS, go = A.ro - A.glass, gi = A.ri + A.glass, lid = A.h - 0.6;
  b.finish = 3; b.density = 0.35;
  for (const mid of [0, 180]) b.rise([...arc(A.x, A.z, go, mid - 90 + A.door, mid + 90 - A.door), ...arc(A.x, A.z, gi, mid + 90 - A.door, mid - 90 + A.door)], FLOOR, A.lintel);
  b.lathe(A.x, A.z, [[go, A.lintel], [go, lid]]);
  b.lathe(A.x, A.z, [[gi, lid], [gi, A.lintel]]);
  b.finish = 9; b.density = 0.7;
  for (const y of [A.lintel, A.lintel * 2]) b.lathe(A.x, A.z, [[A.ri, y], [A.ro, y], [A.ro, y + 0.4], [A.ri, y + 0.4]], { closed: true });
  b.lathe(A.x, A.z, [[A.ri, lid], [A.ro + 0.6, lid], [A.ro + 0.6, A.h], [A.ri, A.h]], { closed: true });
  b.density = 1;
  for (let i = 0; i < 64; i++) {
    const deg = (i + 0.5) * 5.625, a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), r1 = A.ro + 0.6, t = 0.18;
    const over = Math.abs((deg % 180) - 90) < A.door + 0.6;         // above a way in, a fin stops at the lintel
    b.rise([[A.x + go * c + s * t, A.z + go * s - c * t], [A.x + r1 * c + s * t, A.z + r1 * s - c * t], [A.x + r1 * c - s * t, A.z + r1 * s + c * t], [A.x + go * c - s * t, A.z + go * s + c * t]],
      over ? A.lintel + 0.4 : FLOOR, lid, { caps: [over, false] });
  }

  // 3 Ascent: twelve storeys, each set back from the one below it, so that every floor has a garden on the roof of the last.
  b.region(); b.work = 3;
  const S = STAIR, back = S.x0 + S.storeys * S.run + 0.5, front = (k: number) => S.x0 + k * S.run;
  const glass: V2[] = [[front(0) + 2.5, FLOOR]];
  for (let k = 0; k < S.storeys; k++) glass.push([front(k) + 2.5, (k + 1) * S.rise - 0.3], [k < S.storeys - 1 ? front(k + 1) + 2.5 : back - 1, (k + 1) * S.rise - 0.3]);
  glass.push([back - 1, FLOOR]);
  b.finish = 3; b.density = 0.35;
  b.extrude(glass, [], V(), ACROSS, UP, S.z0 + 1, S.z1 - 1, { caps: [false, true] });
  for (let k = 1; k <= S.storeys; k++) {
    const f = front(k - 1), y = k * S.rise, far = Math.min(back, f + 11);
    b.finish = 4; b.density = 1;                                   // the floor, turned up at its edge to hold the planting
    b.extrude([[f, y - 0.6], [far, y - 0.6], [far, y], [f + 0.5, y], [f + 0.5, y + 0.9], [f, y + 0.9]], [], V(), ACROSS, UP, S.z0 + 1, S.z1 - 1, { caps: [false, false] });
    b.finish = 5; b.density = 0.8;                                 // timber under the part that sails out over the floor below
    b.box(f + 0.4, f + 2.5, y - 0.72, y - 0.6, S.z0 + 1.3, S.z1 - 1.3, [true, false]);
    b.finish = 10; b.density = 0.5;
    b.box(f + 0.5, f + 1.7, y, y + 1.25, S.z0 + 1.4, S.z1 - 1.4, [false, true]);
  }
  const flank: V2[] = [[S.x0, FLOOR], [back, FLOOR], [back, S.storeys * S.rise + 0.9]];
  for (let k = S.storeys - 1; k >= 0; k--) { flank.push([front(k), (k + 1) * S.rise + 0.9]); if (k) flank.push([front(k), k * S.rise + 0.9]); }
  const doors: V2[][] = [rect(back - 5, back - 2.5, 3, 50)];        // the stair, lit from top to bottom
  for (let i = 0; i < 10; i++) doors.push(rect(50 + i * 7.5, 55.5 + i * 7.5, 0.6, 3.9));
  b.finish = 4; b.density = 1;
  b.extrude(flank, doors, V(), ACROSS, UP, S.z1 - 1, S.z1, { caps: [true, true] });
  b.extrude(flank, [], V(), ACROSS, UP, S.z0, S.z0 + 1, { caps: [true, true] });
  b.box(S.x0 - 2.5, front(0) + 3.5, FLOOR, PAD_TOP, S.z0 + 1, S.z1 - 1);

  // 4 Overhang: a gallery in travertine, held out over the water from one pier. Its free end is all glass,
  // one long window runs down each side, and what you walk under is timber.
  b.region(); b.work = 4;
  const B = BAR, uN = -B.z0, uS = -B.z1, pz = B.z1 + B.pier, ribbon = [rect(uN + 18, uS - 30, B.y0 + 3.5, B.y0 + 8.5)];
  const recess: V2[] = [[B.x0 + 2.2, pz + 1.5], [B.x1 - 2.2, pz + 1.5], [B.x1 - 2.2, B.z0 - 3], [B.x0 + 2.2, B.z0 - 3]];
  b.finish = 4; b.density = 1;
  b.extrude(rect(uN, uS, B.y0, B.y1), ribbon, V(), AX, UP, B.x1 - 1, B.x1, { caps: [false, true] });
  b.extrude(rect(uN, uS, B.y0, B.y1), ribbon, V(), AX, UP, B.x0, B.x0 + 1, { caps: [true, false] });
  b.box(B.x0 + 1, B.x1 - 1, B.y1 - 0.8, B.y1, B.z1, B.z0);
  b.rise([[B.x0 + 1, B.z1], [B.x1 - 1, B.z1], [B.x1 - 1, B.z0], [B.x0 + 1, B.z0]], B.y0, B.y0 + 1, { holes: [recess], caps: [true, false] });
  b.finish = 5;
  b.rise(recess, B.y0 + 0.5, B.y0 + 0.6, { caps: [true, false] });
  b.finish = 3; b.density = 0.4;
  b.box(B.x0 + 1, B.x1 - 1, B.y0 + 1, B.y1 - 0.8, B.z1 + 1, B.z0 - 1, [false, false]);
  b.finish = 0; b.density = 1;                                     // the pier: four walls of concrete round a stair hall
  b.extrude(rect(B.x0, B.x1, FLOOR, B.y0), [rect(0, 6.5, 0.3, 9.5)], V(), ACROSS, UP, pz - 1, pz, { caps: [false, true] });
  b.extrude(rect(-pz + 1, uS, FLOOR, B.y0), [rect(-pz + 6, -pz + 8.6, 0.3, 13)], V(), AX, UP, B.x0, B.x0 + 1, { caps: [true, false] });
  b.box(B.x1 - 1, B.x1, FLOOR, B.y0, B.z1, pz - 1, [false, false]);
  b.box(B.x0 + 1, B.x1 - 1, FLOOR, B.y0, B.z1, B.z1 + 1, [false, false]);
  b.finish = 3; b.density = 0.4;
  b.box(B.x0 + 1, B.x1 - 1, FLOOR, B.y0, B.z1 + 1, pz - 1, [false, false]);

  // 5 Arcade: a hall in brick, twelve metres through. The lower arches are open and you walk through the middle one;
  // the upper ones are glazed a little way in from each face.
  b.region(); b.work = 5; b.finish = 8; b.density = 1;
  const R = ARCADE, r = R.open / 2, outline: V2[] = [[-R.x, FLOOR]], holes: V2[][] = [];
  for (let i = 0; i < 7; i++) {
    const cx = -R.x + R.pier + r + i * (R.open + R.pier);
    outline.push([cx - r, FLOOR]);
    for (let a = 180; a >= 0; a -= 5) outline.push([cx + Math.cos((a * Math.PI) / 180) * r, R.spring + Math.sin((a * Math.PI) / 180) * r]);
    outline.push([cx + r, FLOOR]);
    const hole: V2[] = [[cx - r, R.sill], [cx + r, R.sill]];
    for (let a = 0; a <= 180; a += 5) hole.push([cx + Math.cos((a * Math.PI) / 180) * r, R.spring2 + Math.sin((a * Math.PI) / 180) * r]);
    holes.push(hole);
  }
  outline.push([R.x, FLOOR], [R.x, R.h], [-R.x, R.h]);
  b.extrude(outline, holes, V(), ACROSS, UP, R.z0, R.z1, { caps: [true, true] });
  b.finish = 9; b.density = 0.6;
  b.box(-R.x - 0.4, R.x + 0.4, R.h, R.h + 0.5, R.z0 - 0.4, R.z1 + 0.4, [true, true]);
  b.finish = 3; b.density = 0.4;
  b.box(-R.x + 1, R.x - 1, R.sill + 0.02, R.spring2 + r + 0.2, R.z0 + 1.2, R.z1 - 1.2, [false, false]);

  // 6 Triad: three towers, two of them close enough to walk between.
  const [TA, TB, TC] = DRUMS;
  b.region(); b.work = 6;                                          // the tallest: glass, with a ring of white concrete at every floor
  b.finish = 3; b.density = 0.3;
  b.lathe(TA.x, TA.z, [[TA.r - 1.2, FLOOR], [TA.r - 1.2, TA.h]]);
  b.finish = 9; b.density = 0.8;
  for (let y = 4.3; y < TA.h - 1; y += 4.3) b.lathe(TA.x, TA.z, [[TA.r - 1.2, y], [TA.r, y], [TA.r, y + 0.4], [TA.r - 1.2, y + 0.4]]);
  b.lathe(TA.x, TA.z, [[TA.r - 1.2, TA.h - 0.2], [TA.r + 0.3, TA.h - 0.2], [TA.r + 0.3, TA.h + 0.6], [0, TA.h + 0.6]]);
  b.region();                                                      // the second: twenty piers, a slot of glass between each two
  b.finish = 3; b.density = 0.3;
  b.lathe(TB.x, TB.z, [[TB.r - 1.4, FLOOR], [TB.r - 1.4, TB.h - 0.8]]);
  b.finish = 9; b.density = 1;
  for (let k = 0; k < 20; k++) b.rise([...arc(TB.x, TB.z, TB.r, k * 18, k * 18 + 9.6, 3.2), ...arc(TB.x, TB.z, TB.r - 1.7, k * 18 + 9.6, k * 18, 3.2)], FLOOR, TB.h - 0.8);
  b.lathe(TB.x, TB.z, [[TB.r - 1.7, TB.h - 0.8], [TB.r + 0.3, TB.h - 0.8], [TB.r + 0.3, TB.h], [0, TB.h]]);
  b.region();                                                      // the third: eight leaves of weathering steel, and a lantern above them
  b.finish = 3; b.density = 0.3;
  b.lathe(TC.x, TC.z, [[TC.r - 1.1, FLOOR], [TC.r - 1.1, 29.2]]);
  b.lathe(TC.x, TC.z, [[TC.r - 1.6, 30], [TC.r - 1.6, TC.h - 1.1]]);
  b.finish = 6; b.density = 1;
  for (let k = 0; k < 8; k++) b.rise([...arc(TC.x, TC.z, TC.r, k * 45 + 3, k * 45 + 42, 3), ...arc(TC.x, TC.z, TC.r - 1.4, k * 45 + 42, k * 45 + 3, 3)], FLOOR, 29.2);
  b.lathe(TC.x, TC.z, [[TC.r - 1.6, 29.2], [TC.r, 29.2], [TC.r, 30], [TC.r - 1.6, 30]]);
  b.lathe(TC.x, TC.z, [[TC.r - 1.6, TC.h - 1.1], [TC.r + 0.4, TC.h - 1.1], [TC.r + 0.4, TC.h], [0, TC.h]]);

  // 7 The causeway: pads laid along the route, narrower wherever it passes through something.
  b.work = 7; b.finish = 2;
  const within = (z: number, z0: number, z1: number, m: number) => Math.min(1, Math.max(0, 1 - Math.max(z0 - z, z - z1, 0) / m));
  const width = (z: number) => 3.4 - 1.2 * Math.max(within(z, -hd - 2, hd + 2, 16), within(z, A.z - A.ro - 2, A.z + A.ro + 2, 8), within(z, -1064, -1026, 10));
  const PAD = 9, GAP = 0.6, from = routeAtZ(560), to = ROUTE_LEN - 2;
  const count = Math.floor((to - from) / (PAD + GAP));
  for (let i = 0; i < count; i++) {
    if (i % 12 === 0) b.region();
    const d0 = from + i * (PAD + GAP), d1 = d0 + PAD, corners: V2[] = [];
    for (const [d, side] of [[d0, -1], [d1, -1], [d1, 1], [d0, 1]]) {
      const u = d / ROUTE_LEN, p = route.getPointAt(u), t = route.getTangentAt(u), w = width(p.z) / 2;
      corners.push([p.x + -t.z * side * w, p.z + t.x * side * w]);
    }
    b.density = Math.abs(route.getPointAt(d0 / ROUTE_LEN).z) < 44 ? 2.4 : 0.8;      // the blade of light in the gate falls across these
    b.rise(corners, FLOOR, PAD_TOP);
  }
  b.density = 1;

  return b.pack(size);
}

/** Boxes to aim at, per work. */
const box3 = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => new THREE.Box3(V(x0, y0, z0), V(x1, y1, z1));
export const TARGETS: THREE.Box3[][] = [
  [],
  [box3(GNOMON.x0, 0, GNOMON.heel, GNOMON.x1, GNOMON.h, GNOMON.toe)],
  [box3(ANNULUS.x - ANNULUS.ro, 0, ANNULUS.z - ANNULUS.ro, ANNULUS.x + ANNULUS.ro, ANNULUS.h, ANNULUS.z + ANNULUS.ro)],
  [box3(STAIR.x0, 0, STAIR.z0, STAIR.x0 + STAIR.storeys * STAIR.run, STAIR.storeys * STAIR.rise, STAIR.z1)],
  [box3(BAR.x0, BAR.y0, BAR.z1, BAR.x1, BAR.y1, BAR.z0), box3(BAR.x0, 0, BAR.z1, BAR.x1, BAR.y0, BAR.z1 + BAR.pier)],
  [box3(-ARCADE.x, 0, ARCADE.z0, ARCADE.x, ARCADE.h, ARCADE.z1)],
  DRUMS.map((d) => box3(d.x - d.r, 0, d.z - d.r, d.x + d.r, d.h, d.z + d.r)),
];
