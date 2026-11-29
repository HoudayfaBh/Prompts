import * as THREE from 'three';

/** A sheet of heavy paper: two halves joined along a ragged seam that is decided where you press. */
export const NU = 42, NV = 104, FE = 3, RC = NU + FE;
export const HY = 1.42;
const STEP = 1 / 120, OVER = 0.17 * 0.54;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const n1 = (x: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };

export interface Grip { x: number; y: number; rx: number; ry: number; w: number; m: THREE.Matrix4; zBite: number }

export class Sheet {
  readonly N = 2 * NU * NV;
  readonly p = new Float32Array(this.N * 3);
  private q = new Float32Array(this.N * 3);
  readonly rest = new Float32Array(this.N * 2);
  private goal = new Float32Array(this.N * 2);
  private hold = new Float32Array(this.N);
  private inv = new Float32Array(this.N).fill(1);
  private cA!: Int32Array; private cB!: Int32Array; private cL!: Float32Array; private cK!: Float32Array;
  readonly seam = new Float32Array(NV);
  readonly broken = new Uint8Array(NV);
  /** how far apart the two sides are, per row */
  readonly gap = new Float32Array(NV);
  private weld = new Float32Array(NV).fill(1);
  readonly geo: [THREE.BufferGeometry, THREE.BufferGeometry];
  private rp: Float32Array[]; private rn: Float32Array[]; private re: Float32Array[]; private rr: Float32Array[];
  private curl = new Float32Array(NV);
  aspect = 1.6; seed = 1; seamX = 0;
  /** outward slide of the whole halves, tear length up and down from yc */
  slide = [0, 0]; up = 0; down = 0; yc = 0;
  grips: [Grip, Grip];
  pokes: { x: number; y: number; z: number; r: number }[] = [];
  time = 0; private acc = 0; wind = 0; newlyBroken: number[] = [];

  constructor() {
    const g = (): Grip => ({ x: 0, y: 0, rx: 0.26, ry: 0.34, w: 0, m: new THREE.Matrix4(), zBite: 0 });
    this.grips = [g(), g()];
    this.rp = []; this.rn = []; this.re = []; this.rr = [];
    this.geo = [0, 1].map((s) => {
      const geo = new THREE.BufferGeometry(), n = RC * NV;
      this.rp.push(new Float32Array(n * 3)); this.rn.push(new Float32Array(n * 3)); this.re.push(new Float32Array(n * 2)); this.rr.push(new Float32Array(n * 2));
      const dyn = (a: Float32Array, k: number) => { const b = new THREE.BufferAttribute(a, k); b.setUsage(THREE.DynamicDrawUsage); return b; };
      geo.setAttribute('position', dyn(this.rp[s], 3)); geo.setAttribute('normal', dyn(this.rn[s], 3));
      geo.setAttribute('edge', dyn(this.re[s], 2)); geo.setAttribute('rest', dyn(this.rr[s], 2));
      const idx: number[] = [];
      for (let j = 0; j < NV - 1; j++) for (let c = 0; c < RC - 1; c++) {
        const a = j * RC + c, b = a + 1, d = a + RC, e = d + 1;
        if (s) idx.push(a, b, d, b, e, d); else idx.push(a, d, b, b, d, e);
      }
      geo.setIndex(idx); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 99);
      return geo;
    }) as [THREE.BufferGeometry, THREE.BufferGeometry];
    this.topology();
  }

  id(s: number, j: number, c: number) { return (s * NV + j) * NU + c; }
  rowY(j: number) { return -HY + (2 * HY * j) / (NV - 1); }

  private topology() {
    const A: number[] = [], B: number[] = [], K: number[] = [];
    const add = (a: number, b: number, k: number) => { A.push(a); B.push(b); K.push(k); };
    for (let s = 0; s < 2; s++) for (let j = 0; j < NV; j++) for (let c = 0; c < NU; c++) {
      const i = this.id(s, j, c);
      if (c < NU - 1) add(i, i + 1, 0.92);
      if (j < NV - 1) add(i, i + NU, 0.92);
      if (c < NU - 1 && j < NV - 1) { add(i, i + NU + 1, 0.55); add(i + 1, i + NU, 0.55); }
      if (c < NU - 3) add(i, i + 3, 0.13);
      if (j < NV - 4) add(i, i + 4 * NU, 0.12);
    }
    this.cA = Int32Array.from(A); this.cB = Int32Array.from(B); this.cK = Float32Array.from(K); this.cL = new Float32Array(A.length);
  }

  seamAt(y: number) { const f = clamp((y + HY) / (2 * HY), 0, 1) * (NV - 1), j = Math.min(NV - 2, Math.floor(f)); return this.seam[j] + (this.seam[j + 1] - this.seam[j]) * (f - j); }

  /** Decide where the paper will give way. Only while whole, when nobody can see the mesh move. */
  layout(aspect: number, x: number, y: number) {
    this.aspect = aspect; this.seamX = x; this.yc = y; this.seed = hash(x * 91.7 + y * 37.3 + performance.now() * 0.001) * 100;
    const X = aspect * 1.16 + 0.22, sd = this.seed;
    for (let j = 0; j < NV; j++) {
      const v = this.rowY(j), off = v - y, far = ss(0.0, 0.5, Math.abs(off));
      const wander = (n1(v * 1.15 + sd) - 0.5) * 0.46 + (n1(v * 3.3 + sd * 2) - 0.5) * 0.17, tooth = (n1(v * 11 + sd * 3) - 0.5) * 0.05 + (n1(v * 24 + sd * 5) - 0.5) * 0.022;
      const at0 = (n1(y * 1.15 + sd) - 0.5) * 0.46 + (n1(y * 3.3 + sd * 2) - 0.5) * 0.17;
      this.seam[j] = x + (wander - at0) * (0.25 + 0.75 * far) + tooth;
    }
    for (let s = 0; s < 2; s++) for (let j = 0; j < NV; j++) for (let c = 0; c < NU; c++) {
      const t = Math.pow(c / (NU - 1), 1.55), i = this.id(s, j, c), xo = s ? X : -X;
      const blend = 1 - Math.pow(1 - t, 3), sx = this.seam[j], smooth = sx;
      const px = smooth + (xo - x) * t + (x - sx) * blend * t;
      this.rest[i * 2] = c === NU - 1 ? xo : px; this.rest[i * 2 + 1] = this.rowY(j);
      this.p[i * 3] = this.q[i * 3] = this.rest[i * 2]; this.p[i * 3 + 1] = this.q[i * 3 + 1] = this.rest[i * 2 + 1]; this.p[i * 3 + 2] = this.q[i * 3 + 2] = 0;
      const edgeY = ss(HY - 0.18, HY, Math.abs(this.rowY(j)));
      this.hold[i] = 0.006 + 0.30 * ss(0.72, 1, t) + 0.10 * edgeY * ss(0.12, 0.6, t);
      this.inv[i] = c === NU - 1 ? 0 : 1;
    }
    for (let k = 0; k < this.cA.length; k++) { const a = this.cA[k] * 2, b = this.cB[k] * 2; this.cL[k] = Math.hypot(this.rest[a] - this.rest[b], this.rest[a + 1] - this.rest[b + 1]); }
    this.broken.fill(0); this.gap.fill(0); this.weld.fill(1); this.curl.fill(0);
    this.slide = [0, 0]; this.up = this.down = 0;
    this.emit();
  }

  /** Put both halves aside at once. */
  shift(d: number) { for (let i = 0; i < this.N; i++) { const x = this.rest[i * 2] + (i < this.N / 2 ? -d : d); this.p[i * 3] = this.q[i * 3] = x; } this.broken.fill(1); this.weld.fill(0); this.emit(); }

  /** Remember which paper the hand has hold of. */
  take(s: number, x: number, y: number, rx: number, ry: number) { const g = this.grips[s]; g.x = x; g.y = y; g.rx = rx; g.ry = ry; }

  private calm = 0;
  update(dt: number) {
    this.newlyBroken.length = 0;
    // asleep while flat and untouched
    const quiet = !this.pokes.length && this.up + this.down < 0.001 && this.grips[0].w + this.grips[1].w < 0.01 && Math.abs(this.slide[0]) < 0.0005;
    this.calm = quiet ? this.calm + dt : 0; if (this.calm > 1.6) { if (this.calm < 1.7) this.calm = 9; else return; }
    this.acc = Math.min(this.acc + dt, STEP * 4);
    while (this.acc >= STEP) { this.acc -= STEP; this.time += STEP; this.step(); }
    this.emit();
  }

  private step() {
    const { p, q, rest, N, inv, hold, goal } = this, t = this.time;
    const open0 = Math.min(1, (Math.abs(this.slide[0]) + Math.abs(this.slide[1])) * 1.2);
    // tear front
    for (let j = 0; j < NV; j++) {
      const off = this.rowY(j) - this.yc, b = off < this.up && off > -this.down && this.up + this.down > 0.001 ? 1 : 0;
      if (b && !this.broken[j]) this.newlyBroken.push(j);
      this.broken[j] = b;
      this.weld[j] = b ? 0 : Math.min(1, this.weld[j] + 0.03);
    }
    for (let s = 0; s < 2; s++) {
      const sl = this.slide[s], g = this.grips[s];
      for (let j = 0; j < NV; j++) {
        // an unbroken row cannot slide near the seam
        const row = this.broken[j] ? 1 : 0.0;
        for (let c = 0; c < NU; c++) {
          const i = this.id(s, j, c), tt = Math.pow(c / (NU - 1), 1.55);
          const k = row ? 0.86 + 0.14 * tt : ss(0, 0.8, tt);
          goal[i * 2] = rest[i * 2] + sl * k; goal[i * 2 + 1] = rest[i * 2 + 1];
        }
      }
      void g;
    }
    const damp = 0.972;
    for (let i = 0; i < N; i++) {
      const a = i * 3; let x = p[a], y = p[a + 1], z = p[a + 2];
      let vx = (x - q[a]) * damp, vy = (y - q[a + 1]) * damp, vz = (z - q[a + 2]) * damp;
      const v2 = vx * vx + vy * vy + vz * vz; if (v2 > 0.0036) { const r = 0.06 / Math.sqrt(v2); vx *= r; vy *= r; vz *= r; }
      q[a] = x; q[a + 1] = y; q[a + 2] = z;
      const gx = goal[i * 2], gy = goal[i * 2 + 1], h = hold[i];
      const w = open0 * (Math.sin(x * 4.1 + t * 2.3 + y * 1.7) + Math.sin(y * 5.3 - t * 3.1 + x * 2.2)) * 0.000045 + this.wind * 0.00009 * Math.sin(t * 5 + y * 3 + x);
      x += vx + (gx - x) * h * 0.55; y += vy + (gy - y) * h * 0.55; z += vz + w + (0 - z) * (h * 0.9 + 0.004);
      p[a] = x; p[a + 1] = y; p[a + 2] = z;
      if (inv[i] === 0) { p[a] = gx; p[a + 1] = gy; p[a + 2] = 0; }
    }
    const { cA, cB, cL, cK } = this, M = cA.length;
    for (let it = 0; it < 3; it++) {
      for (let k = 0; k < M; k++) {
        const a = cA[k] * 3, b = cB[k] * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, wa = inv[cA[k]], wb = inv[cB[k]], w = wa + wb; if (!w) continue;
        const e = ((l - cL[k]) / l) * cK[k] / w;
        p[a] += dx * e * wa; p[a + 1] += dy * e * wa; p[a + 2] += dz * e * wa; p[b] -= dx * e * wb; p[b + 1] -= dy * e * wb; p[b + 2] -= dz * e * wb;
      }
      // the seam
      for (let j = 0; j < NV; j++) {
        const wl = this.weld[j]; if (wl <= 0) continue;
        const a = this.id(0, j, 0) * 3, b = this.id(1, j, 0) * 3, k = 0.5 * wl;
        for (let d = 0; d < 3; d++) { const e = (p[b + d] - p[a + d]) * k; p[a + d] += e; p[b + d] -= e; }
      }
      this.attach();
    }
    for (const o of this.pokes) this.poke(o);
  }

  private attach() {
    const { p, rest } = this;
    for (let s = 0; s < 2; s++) {
      const g = this.grips[s]; if (g.w < 0.001) continue;
      const e = g.m.elements, j0 = Math.max(0, Math.floor(((g.y - g.ry + HY) / (2 * HY)) * (NV - 1))), j1 = Math.min(NV - 1, Math.ceil(((g.y + g.ry + HY) / (2 * HY)) * (NV - 1)));
      for (let j = j0; j <= j1; j++) for (let c = 0; c < NU * 0.62; c++) {
        const i = this.id(s, j, c), dx = (rest[i * 2] - this.seam[j]) / g.rx, dy = (rest[i * 2 + 1] - g.y) / g.ry, r = dx * dx + dy * dy;
        if (r >= 1) continue;
        const w = (1 - r) * (1 - r) * g.w * 0.65, lx = rest[i * 2] - g.x, ly = rest[i * 2 + 1] - g.y;
        const tx = e[0] * lx + e[4] * ly + e[12], ty = e[1] * lx + e[5] * ly + e[13], tz = e[2] * lx + e[6] * ly + e[14], a = i * 3;
        p[a] += (tx - p[a]) * w; p[a + 1] += (ty - p[a + 1]) * w; p[a + 2] += (tz - p[a + 2]) * w;
      }
    }
  }

  /** A fingertip pressing into the paper. */
  private poke(o: { x: number; y: number; z: number; r: number }) {
    const { p } = this, j0 = Math.max(0, Math.floor(((o.y - 0.3 + HY) / (2 * HY)) * (NV - 1))), j1 = Math.min(NV - 1, Math.ceil(((o.y + 0.3 + HY) / (2 * HY)) * (NV - 1)));
    for (let s = 0; s < 2; s++) for (let j = j0; j <= j1; j++) for (let c = 0; c < NU; c++) {
      const a = this.id(s, j, c) * 3, dx = p[a] - o.x, dy = p[a + 1] - o.y, d2 = dx * dx + dy * dy;
      if (d2 > o.r * o.r) continue;
      const floor = o.z - Math.sqrt(o.r * o.r - d2) - 0.004; if (p[a + 2] > floor) p[a + 2] += (floor - p[a + 2]) * 0.6;
    }
  }

  /** Build what is drawn: the simulated sheet, rolled back along the torn edge, with a feathered lip. */
  private emit() {
    const { p, rest } = this;
    for (let j = 0; j < NV; j++) {
      const a = this.id(0, j, 0) * 3, b = this.id(1, j, 0) * 3;
      this.gap[j] = this.weld[j] > 0.98 ? 0 : Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]);
    }
    for (let j = 0; j < NV; j++) this.curl[j] += (ss(0.02, 0.7, this.gap[j]) - this.curl[j]) * 0.2;
    const D = 11;
    for (let s = 0; s < 2; s++) {
      const P = this.rp[s], E = this.re[s], R = this.rr[s], g = this.grips[s];
      for (let j = 0; j < NV; j++) {
        const off = j * RC, y = this.rowY(j);
        for (let c = 0; c < NU; c++) {
          const i = this.id(s, j, c), o = (off + c + FE);
          P[o * 3] = p[i * 3]; P[o * 3 + 1] = p[i * 3 + 1]; P[o * 3 + 2] = p[i * 3 + 2];
          R[o * 2] = rest[i * 2]; R[o * 2 + 1] = rest[i * 2 + 1];
          E[o * 2] = -(s ? 1 : -1) * (rest[i * 2] - this.seam[j]); E[o * 2 + 1] = this.gap[j];
        }
        // roll
        const near = ss(1.25, 0.65, Math.abs(y - g.y) / g.ry) * g.w;
        const k = this.curl[j] * (1 - 0.93 * near) * (0.55 + 0.75 * n1(y * 2.6 + this.seed * 7 + s * 31)) * 2.5;
        let th = 0, ox = P[(off + FE + D) * 3], oy = P[(off + FE + D) * 3 + 1], oz = P[(off + FE + D) * 3 + 2], px = ox, py = oy, pz = oz;
        for (let c = D - 1; c >= 0 && k > 0.002; c--) {
          const o = (off + FE + c) * 3, dx = P[o] - ox, dy = P[o + 1] - oy, dz = P[o + 2] - oz; ox = P[o]; oy = P[o + 1]; oz = P[o + 2];
          th += k * 0.17 * (1 - c / D + 0.25);
          const cs = Math.cos(th), sn = Math.sin(th) * (s ? -1 : 1);
          // about the vertical axis, toward the viewer
          const nx = dx * cs + dz * -sn * 1, nz = dz * cs + dx * sn;
          px += nx; py += dy; pz += nz; P[o] = px; P[o + 1] = py; P[o + 2] = pz;
        }
        // feathered lip, continuing the direction of the last strip of paper
        const o0 = (off + FE) * 3, o2 = (off + FE + 2) * 3; let dx = P[o0] - P[o2], dy = P[o0 + 1] - P[o2 + 1], dz = P[o0 + 2] - P[o2 + 2]; const l = Math.hypot(dx, dy, dz) + 1e-6; dx /= l; dy /= l; dz /= l;
        if (this.gap[j] < 0.0001) { dx = s ? -1 : 1; dy = 0; dz = 0; }
        for (let f = 0; f < FE; f++) {
          const d = (OVER * (FE - f)) / FE, o = off + f;
          P[o * 3] = P[o0] + dx * d; P[o * 3 + 1] = P[o0 + 1] + dy * d; P[o * 3 + 2] = P[o0 + 2] + dz * d;
          R[o * 2] = this.seam[j] + (s ? -1 : 1) * d; R[o * 2 + 1] = y; E[o * 2] = d; E[o * 2 + 1] = this.gap[j];
        }
      }
      this.normals(s);
      for (const n of ['position', 'normal', 'edge', 'rest']) (this.geo[s].getAttribute(n) as THREE.BufferAttribute).needsUpdate = true;
    }
    // weld normals along the closed seam
    const A = this.rn[0], B = this.rn[1];
    for (let j = 0; j < NV; j++) if (this.gap[j] < 0.0001) {
      const o = (j * RC + FE) * 3, x = A[o] + B[o], y = A[o + 1] + B[o + 1], z = A[o + 2] + B[o + 2], l = Math.hypot(x, y, z) + 1e-6;
      for (let f = 0; f <= FE; f++) { const k = (j * RC + f) * 3; A[k] = B[k] = x / l; A[k + 1] = B[k + 1] = y / l; A[k + 2] = B[k + 2] = z / l; }
    }
  }

  private normals(s: number) {
    const P = this.rp[s], N = this.rn[s], sg = s ? 1 : -1;
    for (let j = 0; j < NV; j++) for (let c = FE; c < RC; c++) {
      const l = (j * RC + Math.max(FE, c - 1)) * 3, r = (j * RC + Math.min(RC - 1, c + 1)) * 3, d = (Math.max(0, j - 1) * RC + c) * 3, u = (Math.min(NV - 1, j + 1) * RC + c) * 3, o = (j * RC + c) * 3;
      const ax = (P[r] - P[l]) * sg, ay = (P[r + 1] - P[l + 1]) * sg, az = (P[r + 2] - P[l + 2]) * sg, bx = P[u] - P[d], by = P[u + 1] - P[d + 1], bz = P[u + 2] - P[d + 2];
      let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const m = Math.hypot(x, y, z) + 1e-9; x /= m; y /= m; z /= m;
      N[o] = x; N[o + 1] = y; N[o + 2] = z;
    }
    for (let j = 0; j < NV; j++) { const o = (j * RC + FE) * 3; for (let f = 0; f < FE; f++) { const k = (j * RC + f) * 3; N[k] = N[o]; N[k + 1] = N[o + 1]; N[k + 2] = N[o + 2]; } }
  }

  edgePoint(s: number, j: number, out: THREE.Vector3) { const o = (j * RC + FE) * 3, P = this.rp[s]; return out.set(P[o], P[o + 1], P[o + 2]); }
}
