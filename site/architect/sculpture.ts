import * as THREE from 'three';
import { DEPTH_FRAG, DEPTH_VERT, MAXPL, PIECE_FRAG, PIECE_VERT } from './glsl';

/** Radius of the finished sphere, in screen half-heights. */
export const R = 0.26;
export const MARBLE = 0, CHROME = 1, STONE = 2;
/** The sphere is laid down in beds across this axis: marble below, a seam of travertine, chrome above. */
export const AXIS = new THREE.Vector3(0.42, 0.86, 0.30).normalize();
const BED = [0.02 * R, 0.235 * R, 0.70 * R];
const COUNT = { [MARBLE]: 10, [STONE]: 4, [CHROME]: 5 };
const BEVEL = 0.0052;

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- cutting ---------- */

export interface Plane { n: THREE.Vector3; d: number; id: number; side: -1 | 1 }
/** One cut of the nineteen, in the order they were made. */
export interface Cut { n: THREE.Vector3; d: number }
/** A convex solid as loose triangles. tag: -1 on the sphere, else the index of the plane that made the face. */
interface Solid { p: number[]; tag: number[]; planes: Plane[]; mat: number; key?: boolean }

function ball(level: number, r: number): Solid {
  const t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((a) => new THREE.Vector3(...a).normalize());
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map((i) => i.map((k) => v[k]));
  const mid = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Vector3().addVectors(a, b).normalize();
  for (let l = 0; l < level; l++) f = f.flatMap(([a, b, c]) => { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
  const p: number[] = [];
  for (const tri of f) for (const q of tri) p.push(q.x * r, q.y * r, q.z * r);
  return { p, tag: f.map(() => -1), planes: [], mat: 0 };
}

/** Both halves, capped. The first is the side the normal points away from. */
function cut(s: Solid, n: THREE.Vector3, d: number): [Solid, Solid] | null {
  const A: Solid = { p: [], tag: [], planes: [...s.planes, { n: n.clone(), d, id: -1, side: -1 }], mat: s.mat }, B: Solid = { p: [], tag: [], planes: [...s.planes, { n: n.clone().negate(), d: -d, id: -1, side: 1 }], mat: s.mat };
  const P = s.p, ring: number[][] = [], sd = [0, 0, 0], EPS = 1e-7;
  const fan = (to: Solid, poly: number[][], tag: number) => { for (let i = 1; i + 1 < poly.length; i++) { to.p.push(...poly[0], ...poly[i], ...poly[i + 1]); to.tag.push(tag); } };
  for (let t = 0; t < s.tag.length; t++) {
    const o = t * 9, pt = [0, 1, 2].map((k) => [P[o + k * 3], P[o + k * 3 + 1], P[o + k * 3 + 2]]);
    for (let k = 0; k < 3; k++) { sd[k] = n.x * pt[k][0] + n.y * pt[k][1] + n.z * pt[k][2] - d; if (Math.abs(sd[k]) < EPS) { sd[k] = 0; ring.push(pt[k]); } }
    const neg = sd[0] < 0 || sd[1] < 0 || sd[2] < 0, pos = sd[0] > 0 || sd[1] > 0 || sd[2] > 0;
    if (!pos) { fan(A, pt, s.tag[t]); continue; }
    if (!neg) { fan(B, pt, s.tag[t]); continue; }
    const pa: number[][] = [], pb: number[][] = [];
    for (let k = 0; k < 3; k++) {
      const j = (k + 1) % 3;
      if (sd[k] <= 0) pa.push(pt[k]); if (sd[k] >= 0) pb.push(pt[k]);
      if (sd[k] * sd[j] < 0) { const u = sd[k] / (sd[k] - sd[j]), I = [0, 1, 2].map((c) => pt[k][c] + (pt[j][c] - pt[k][c]) * u); pa.push(I); pb.push(I); ring.push(I); }
    }
    fan(A, pa, s.tag[t]); fan(B, pb, s.tag[t]);
  }
  if (!A.tag.length || !B.tag.length || ring.length < 3) return null;
  // the cross-section of a convex solid is convex: sort its rim by angle and fan it from the middle
  const t1 = new THREE.Vector3(1, 0, 0); if (Math.abs(n.x) > 0.8) t1.set(0, 1, 0); t1.addScaledVector(n, -t1.dot(n)).normalize(); const t2 = new THREE.Vector3().crossVectors(n, t1);
  const c = [0, 0, 0]; for (const q of ring) for (let k = 0; k < 3; k++) c[k] += q[k] / ring.length;
  const seen = new Set<string>(), rim: { a: number; q: number[] }[] = [];
  for (const q of ring) { const key = q.map((x) => Math.round(x * 2e6)).join(); if (seen.has(key)) continue; seen.add(key); const x = q[0] - c[0], y = q[1] - c[1], z = q[2] - c[2]; rim.push({ a: Math.atan2(x * t2.x + y * t2.y + z * t2.z, x * t1.x + y * t1.y + z * t1.z), q }); }
  if (rim.length < 3) return null; rim.sort((x, y) => x.a - y.a);
  for (let i = 0; i < rim.length; i++) { const q0 = rim[i].q, q1 = rim[(i + 1) % rim.length].q; A.p.push(...c, ...q0, ...q1); A.tag.push(A.planes.length - 1); B.p.push(...c, ...q1, ...q0); B.tag.push(B.planes.length - 1); }
  return [A, B];
}

function measure(s: Solid) {
  let vol = 0; const c = new THREE.Vector3(), p = s.p;
  for (let o = 0; o < p.length; o += 9) {
    const v = (p[o] * (p[o + 4] * p[o + 8] - p[o + 5] * p[o + 7]) - p[o + 1] * (p[o + 3] * p[o + 8] - p[o + 5] * p[o + 6]) + p[o + 2] * (p[o + 3] * p[o + 7] - p[o + 4] * p[o + 6])) / 6;
    vol += v; c.x += v * (p[o] + p[o + 3] + p[o + 6]) / 4; c.y += v * (p[o + 1] + p[o + 4] + p[o + 7]) / 4; c.z += v * (p[o + 2] + p[o + 5] + p[o + 8]) / 4;
  }
  return { vol, c: c.divideScalar(vol) };
}

/** a cut that was kept goes in the book */
function keep(book: Cut[], r: [Solid, Solid]) { const a = r[0].planes[r[0].planes.length - 1], b = r[1].planes[r[1].planes.length - 1]; a.id = b.id = book.length; book.push({ n: a.n, d: a.d }); return r; }

/** Keep halving the largest solid until there are enough. `across` picks the direction of each cut. */
function shatter(book: Cut[], list: Solid[], count: number, rnd: () => number, across: (c: THREE.Vector3) => THREE.Vector3) {
  while (list.length < count) {
    list.sort((a, b) => measure(b).vol - measure(a).vol);
    const s = list[0], m = measure(s), size = Math.cbrt(m.vol); let best: [Solid, Solid] | null = null, bestK = 0;
    for (let i = 0; i < 40 && bestK < 0.5; i++) {
      const n = across(m.c), r = cut(s, n, n.dot(m.c) + (rnd() - 0.5) * size * 0.34); if (!r) continue;
      const a = measure(r[0]).vol, b = measure(r[1]).vol, k = Math.min(a, b) / Math.max(a, b); if (k > bestK) { bestK = k; best = r; }
    }
    if (!best) break; list.splice(0, 1, ...keep(book, best));
  }
  return list;
}

function build(seed: number) {
  const book: Cut[] = [], rnd = rng(seed), any = () => new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
  const [marble, rest] = keep(book, cut(ball(5, R), AXIS, BED[0])!), [seam, upper] = keep(book, cut(rest, AXIS, BED[1])!), [body, cap] = keep(book, cut(upper, AXIS, BED[2])!);
  seam.mat = STONE; body.mat = cap.mat = CHROME; cap.key = true;
  // marble breaks any way it likes; the seam and the chrome are sliced through the axis, like an orange
  const slice = () => { const n = any(); return n.addScaledVector(AXIS, -n.dot(AXIS) * (0.80 + 0.2 * rnd())).normalize(); };
  return { book, solids: [...shatter(book, [marble], COUNT[MARBLE], rnd, any), ...shatter(book, [seam], COUNT[STONE], rnd, slice), ...shatter(book, [body], COUNT[CHROME], rnd, slice), cap] };
}

/* ---------- a piece ---------- */

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4(), ID = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);

export class Piece {
  readonly mesh: THREE.Mesh; readonly mat: THREE.ShaderMaterial; readonly depth: THREE.ShaderMaterial;
  readonly planes: Plane[]; readonly c: THREE.Vector3; readonly vol: number; readonly kind: number; readonly key: boolean;
  /** the way out: a direction that leaves every neighbour behind */
  readonly u = new THREE.Vector3(); readonly far = new THREE.Vector3(); readonly q0 = new THREE.Quaternion(); readonly axis = new THREE.Vector3();
  readonly pos = new THREE.Vector3(); readonly quat = new THREE.Quaternion(); readonly push = new THREE.Vector3(); readonly pushV = new THREE.Vector3();
  /** every cut in its ancestry, and which side of it this piece fell */
  readonly lineage: { id: number; side: -1 | 1 }[];
  /** where the drawing has moved it (sculpture space), and how strongly it is drawn */
  readonly off = new THREE.Vector3(); readonly offV = new THREE.Vector3(); vis = 1; order = 0;
  /** neighbours across each plane */
  across: number[][] = []; like: number[] = [];
  a = 0; v = 0; at = 0; span = 0.16; k = 80; seat = 0; slide = 0.3 * R; ph = [0, 0, 0, 0]; spin = 0; home = false; turn = 0;
  private info: THREE.Vector3[];

  constructor(s: Solid, shared: Record<string, THREE.IUniform>, rnd: () => number) {
    // drop the planes that no longer bound this solid
    const used = [...new Set(s.tag.filter((t) => t >= 0))].sort((a, b) => a - b), map = new Map(used.map((t, i) => [t, i]));
    this.lineage = s.planes.map((p) => ({ id: p.id, side: p.side }));
    this.planes = used.map((t) => s.planes[t]); if (this.planes.length > MAXPL) throw new Error('too many cuts');
    const m = measure(s); this.c = m.c; this.vol = m.vol; this.kind = s.mat; this.key = !!s.key;
    const g = new THREE.BufferGeometry(), cutA = new Float32Array(s.tag.length * 3);
    s.tag.forEach((t, i) => cutA.fill(t < 0 ? 0 : map.get(t)! + 1, i * 3, i * 3 + 3));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.p), 3)); g.setAttribute('cut', new THREE.BufferAttribute(cutA, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R);
    this.info = Array.from({ length: MAXPL }, () => new THREE.Vector3(1, 0, 0));
    const pl = Array.from({ length: MAXPL }, (_, i) => (this.planes[i] ? new THREE.Vector4(this.planes[i].n.x, this.planes[i].n.y, this.planes[i].n.z, this.planes[i].d) : new THREE.Vector4(0, 1, 0, 9)));
    this.mat = new THREE.ShaderMaterial({ vertexShader: PIECE_VERT, fragmentShader: PIECE_FRAG, defines: { MAT: s.mat }, uniforms: { ...shared, uPl: { value: pl }, uPlI: { value: this.info }, uPlN: { value: this.planes.length }, uSeat: { value: 0 } } });
    this.depth = new THREE.ShaderMaterial({ vertexShader: DEPTH_VERT, fragmentShader: DEPTH_FRAG });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false;
    // the way out
    const u = this.u.copy(this.c).normalize(); if (this.key) u.copy(AXIS);
    for (let it = 0; it < 60; it++) for (const p of this.planes) { const k = p.n.dot(u) + 0.04; if (k > 0) u.addScaledVector(p.n, -k).normalize(); }
    // where it waits when the work is apart
    // an exploded drawing: every piece straight out from the middle, so no two can meet, then a little disorder
    const side = _v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
    this.far.copy(this.c).multiplyScalar(1.75 + 1.0 * rnd()).addScaledVector(side, R * 0.16);
    this.far.z *= 0.8;
    this.axis.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); this.q0.setFromAxisAngle(this.axis, (0.45 + 1.05 * rnd()) * (rnd() < 0.5 ? -1 : 1));
    this.spin = (0.05 + 0.10 * rnd()) * (rnd() < 0.5 ? -1 : 1); this.ph = [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3, 0.5 + rnd()];
    this.slide = R * (0.26 + 0.16 * rnd()); this.k = 62 + 46 * rnd();
  }

  /** a: 0 adrift, 1 home. carry: for the keystone, where the chrome hand is holding it (sculpture space). */
  move(t: number, carry: THREE.Vector3 | null, carryK: number) {
    const a = this.a, s0 = ss(0, 0.70, a), x = clamp((a - 0.46) / 0.54), w = this.ph[3];
    // adrift: a slow bob and a slower tumble
    _v.set(Math.sin(t * 0.31 * w + this.ph[0]), Math.sin(t * 0.27 * w + this.ph[1]), Math.sin(t * 0.23 * w + this.ph[2])).multiplyScalar(R * 0.055).add(this.far).add(this.push);
    _q.setFromAxisAngle(this.axis, t * this.spin + Math.sin(t * 0.21 + this.ph[1]) * 0.3).multiply(this.q0);
    if (carry && carryK > 0) { _v.lerp(carry, carryK); _q.slerp(_q2.setFromAxisAngle(this.axis, 0.22 * Math.sin(t * 0.5)), carryK * 0.85); }
    // lined up on its way in, then the last stretch straight home, gathering speed like a magnet
    _v2.copy(this.u).multiplyScalar(this.slide * (1 - Math.pow(x, 1.9)));
    this.pos.lerpVectors(_v, _v2, s0);
    this.quat.slerpQuaternions(_q, ID, ss(0, 0.60, a));
    this.turn = 2 * Math.acos(Math.min(1, Math.abs(this.quat.w)));
  }
  place(group: THREE.Matrix4) {
    this.mesh.matrix.multiplyMatrices(group, _m.compose(this.pos, this.quat, ONE)); this.mesh.matrixWorld.copy(this.mesh.matrix);
    this.mat.uniforms.uSeat.value = this.seat;
  }
  /** how open each joint is */
  joints(all: Piece[]) {
    for (let k = 0; k < this.planes.length; k++) {
      let open = 9; for (const j of this.across[k]) { const o = all[j]; open = Math.min(open, _v.subVectors(this.pos, o.pos).length() + (this.turn + o.turn) * R * 0.5); }
      this.info[k].set(open > 8 ? 1 : open, this.like[k], 0);
    }
  }
}

export interface Seat { piece: Piece; speed: number; world: THREE.Vector3; dir: THREE.Vector3 }

/** The work: nineteen pieces of one sphere, and where each of them is. */
export class Sculpture {
  readonly pieces: Piece[]; readonly cuts: Cut[]; readonly group = new THREE.Matrix4(); readonly inv = new THREE.Matrix4(); readonly centre = new THREE.Vector3(0, 0.03, 0);
  readonly key: Piece; readonly rot = new THREE.Quaternion(); scale = 1; yaw = 0.4; heal = 0; pulse = 0; whole = false; done = 0; count = 0;
  readonly jolt = new THREE.Vector3(); private joltV = new THREE.Vector3(); private wholeT = 0;
  /** while it is being studied: an orientation (by k), a size and a place of its own */
  readonly study = { k: 0, q: new THREE.Quaternion(), scale: 1, shift: new THREE.Vector3() };
  onSeat: (s: Seat) => void = () => {}; onLeave: (p: Piece) => void = () => {}; onWhole: (w: boolean) => void = () => {};
  readonly shared: Record<string, THREE.IUniform>;

  constructor(shared: Record<string, THREE.IUniform>) {
    this.shared = { ...shared, uR: { value: R }, uHeal: { value: 0 }, uPulse: { value: 0 }, uBevel: { value: BEVEL }, uCentre: { value: this.centre }, uAxis: { value: AXIS.clone() }, uGrain: { value: 3.9 }, uWarm: { value: new THREE.Vector3(1.0, 0.60, 0.30) }, uBend: { value: 1 }, uS: { value: R }, uHub: { value: new THREE.Vector3() } };
    const rnd = rng(7), { book, solids } = build(23); this.cuts = book;
    this.pieces = solids.map((s) => new Piece(s, this.shared, rnd)); const P = this.pieces;
    // who touches whom: a point of my face that lies inside you
    P.forEach((a, i) => {
      const pos = a.mesh.geometry.getAttribute('position'), tag = a.mesh.geometry.getAttribute('cut');
      a.across = a.planes.map(() => []);
      for (let t = 0; t < pos.count; t += 3) {
        const k = tag.getX(t) - 1; if (k < 0) continue;
        _v.set(0, 0, 0); for (let c = 0; c < 3; c++) _v.add(_v2.fromBufferAttribute(pos, t + c)); _v.multiplyScalar(1 / 3).addScaledVector(a.planes[k].n, 1e-4);
        P.forEach((b, j) => { if (j === i || a.across[k].includes(j)) return; if (b.planes.every((p) => p.n.dot(_v) <= p.d + 1e-6)) a.across[k].push(j); });
      }
      a.like = a.across.map((l) => (l.length && l.every((j) => P[j].kind === a.kind) ? 1 : 0));
    });
    // order of work: from the bottom up, the keystone last
    this.key = P.find((p) => p.key)!;
    const rest = P.filter((p) => !p.key).sort((a, b) => (a.c.dot(AXIS) + (rnd() - 0.5) * R * 0.5) - (b.c.dot(AXIS) + (rnd() - 0.5) * R * 0.5));
    rest.forEach((p, i) => { p.at = 0.07 + 0.60 * (i / (rest.length - 1)); p.span = 0.17; });
    this.key.at = 0.79; this.key.span = 0.16; this.key.slide = R * 0.5; this.key.far.copy(AXIS).multiplyScalar(R * 1.55).add(_v.set(R * 0.5, R * 0.1, R * 0.3));
    this.count = P.length; [...P].sort((a, b) => a.at - b.at).forEach((p, i) => (p.order = i + 1));
  }

  /** p: how close the hand is, 0..1. */
  update(dt: number, t: number, p: number, carry: THREE.Vector3 | null, carryK: number, calm: boolean) {
    const P = this.pieces, s = ss(0.12, 0.72, p);
    // the work turns slowly while it is apart, and comes round to face you as it closes
    this.yaw += dt * 0.15 * (1 - s) * (calm ? 0.3 : 1);
    const home = Math.round((this.yaw - 0.0) / (Math.PI * 2)) * Math.PI * 2; this.yaw += (home - this.yaw) * (1 - Math.exp(-3.2 * s * dt));
    // a knock travels through the whole thing when a piece lands
    this.joltV.addScaledVector(this.jolt, -420 * dt).multiplyScalar(Math.exp(-16 * dt)); this.jolt.addScaledVector(this.joltV, dt);
    const rot = this.rot.setFromAxisAngle(_v.set(0, 1, 0), this.yaw + Math.sin(t * 0.23) * 0.05 * s).premultiply(_q2.setFromAxisAngle(_v.set(1, 0, 0), Math.sin(t * 0.19 + 1) * 0.03));
    const st = this.study, still = 1 - st.k; if (st.k > 0) rot.slerp(st.q, st.k);
    const size = this.scale + (st.scale - this.scale) * st.k;
    this.group.compose(_v.copy(this.centre).add(this.jolt).setY(this.centre.y + this.jolt.y + Math.sin(t * 0.6) * 0.006 * still).addScaledVector(st.shift, st.k), rot, _v2.setScalar(size));
    (this.shared.uHub.value as THREE.Vector3).setFromMatrixPosition(this.group); this.shared.uS.value = R * size;
    this.inv.copy(this.group).invert();
    if (carry) carry.applyMatrix4(this.inv).sub(this.key.c);
    let done = 0;
    for (const o of P) {
      const target = ss(o.at, o.at + o.span, p), n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n, was = o.a;
      for (let i = 0; i < n; i++) { o.v += ((target - o.a) * o.k - o.v * 2 * Math.sqrt(o.k) * 0.86) * h; o.a += o.v * h; }
      if (o.a >= 1) {
        if (was < 1 && !o.home) { o.home = true; o.seat = 1; const sp = Math.min(1, Math.abs(o.v) * 0.35 + 0.25); this.joltV.addScaledVector(_v.copy(o.u).applyQuaternion(rot), -0.10 * sp * Math.cbrt(o.vol) / R); this.onSeat({ piece: o, speed: sp, world: o.c.clone().applyMatrix4(this.group), dir: o.u.clone().applyQuaternion(rot) }); }
        o.a = 1; o.v = 0;
      } else if (o.a < 0.985 && o.home) { o.home = false; this.onLeave(o); }
      if (o.a < 0) { o.a = 0; o.v = Math.max(0, o.v); }
      o.seat *= Math.exp(-5 * dt);
      o.pushV.addScaledVector(o.push, -38 * dt).multiplyScalar(Math.exp(-5.5 * dt)); o.push.addScaledVector(o.pushV, dt);
      o.move(t, o.key ? carry : null, o.key ? carryK : 0); if (st.k > 0) o.pos.add(o.off); if (o.home) done++;
    }
    for (const o of P) { o.joints(P); o.place(this.group); }
    // whole: every joint between like and like closes without a trace
    const whole = done === P.length; this.done = done;
    if (whole !== this.whole) { this.whole = whole; this.wholeT = 0; this.onWhole(whole); if (whole) this.pulse = 1; }
    this.wholeT += dt; const hk = whole ? (this.wholeT > 0.12 ? 1 : 0) : 0;
    this.heal += (hk - this.heal) * (1 - Math.exp(-(whole ? 3.4 : 22) * dt)); this.pulse *= Math.exp(-1.9 * dt);
    this.shared.uHeal.value = this.heal; this.shared.uPulse.value = this.pulse * (1 - this.heal * 0.0) * ss(0, 0.2, this.wholeT);
  }

  /** the cursor passing through the cloud moves what it passes (x, y in the sculpture's plane) */
  brush(x: number, y: number, vx: number, vy: number, dt: number) {
    for (const o of this.pieces) {
      if (o.a > 0.5) continue;
      _v.copy(o.pos).applyMatrix4(this.group); const dx = _v.x - x, dy = _v.y - y, d2 = dx * dx + dy * dy, r = 0.13, f = Math.exp(-d2 / (r * r)) * (1 - o.a * 2);
      if (f < 0.01) continue; const d = Math.sqrt(d2) + 1e-4;
      o.pushV.add(_v2.set((dx / d) * 2.2 + vx * 0.9, (dy / d) * 2.2 + vy * 0.9, (o.ph[0] - 3) * 0.3).multiplyScalar(f * dt).applyMatrix4(_m.extractRotation(this.inv)));
    }
  }
}
