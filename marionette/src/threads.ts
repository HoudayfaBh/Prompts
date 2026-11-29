import * as THREE from 'three';
import rig from './rig.json';
import { THREAD_FRAG, THREAD_VERT } from './glsl';

const RELIEF = (rig as unknown as { relief: { w: number; h: number; z: number[] } }).relief;
const N = 34, SIDES = 6, RING = SIDES + 1;
const STRAND_N = 14;
const a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), bi = new THREE.Vector3(), p = new THREE.Vector3();

export interface Thread {
  tip: THREE.Vector3; anchor: THREE.Vector3;
  pos: Float32Array; prev: Float32Array;
  rest: number;          // slack length
  cut: number;           // link index that is broken, -1 when whole
  heal: number;          // 0..1 while being retied
  cutAt: number;
  amp: number; phase: number; wdir: THREE.Vector3; mode: number; // pluck
  grow: number;          // intro draw-on 0..1
  hot: number;           // hover
}

/** Verlet strings, drawn as real tubes in one batch. */
export class Threads {
  readonly list: Thread[] = [];
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  readonly strands: { from: THREE.Vector3; to: THREE.Vector3; amp: number; phase: number; grow: number }[] = [];
  private geo = new THREE.BufferGeometry();
  private P: THREE.BufferAttribute; private Nn: THREE.BufferAttribute; private U: THREE.BufferAttribute; private D: THREE.BufferAttribute;
  private acc = 0;
  radius = 0.0031;
  faceMat: THREE.Matrix4 | null = null; faceInv: THREE.Matrix4 | null = null;

  constructor(count: number, strands: number, shared: Record<string, THREE.IUniform>) {
    for (let i = 0; i < count; i++) this.list.push({
      tip: new THREE.Vector3(), anchor: new THREE.Vector3(), pos: new Float32Array(N * 3), prev: new Float32Array(N * 3),
      rest: 1, cut: -1, heal: 0, cutAt: 0, amp: 0, phase: 0, wdir: new THREE.Vector3(1, 0, 0), mode: 1, grow: 0, hot: 0,
    });
    for (let i = 0; i < strands; i++) this.strands.push({ from: new THREE.Vector3(), to: new THREE.Vector3(), amp: 0, phase: i, grow: 0 });
    const links = count * (N - 1) + strands * (STRAND_N - 1), verts = links * 2 * RING;
    this.P = new THREE.BufferAttribute(new Float32Array(verts * 3), 3); this.Nn = new THREE.BufferAttribute(new Float32Array(verts * 3), 3);
    this.U = new THREE.BufferAttribute(new Float32Array(verts * 2), 2); this.D = new THREE.BufferAttribute(new Float32Array(verts), 1);
    for (const x of [this.P, this.Nn, this.U, this.D]) x.setUsage(THREE.DynamicDrawUsage);
    const idx: number[] = [];
    for (let l = 0; l < links; l++) for (let s = 0; s < SIDES; s++) { const o = l * 2 * RING + s; idx.push(o, o + RING, o + 1, o + 1, o + RING, o + RING + 1); }
    this.geo.setIndex(idx); this.geo.setAttribute('position', this.P); this.geo.setAttribute('normal', this.Nn); this.geo.setAttribute('uvw', this.U); this.geo.setAttribute('dim', this.D);
    this.material = new THREE.ShaderMaterial({ vertexShader: THREAD_VERT, fragmentShader: THREAD_FRAG, uniforms: shared, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(this.geo, this.material); this.mesh.frustumCulled = false;
  }

  reset() {
    for (const s of this.list) for (let i = 0; i < N; i++) {
      p.lerpVectors(s.tip, s.anchor, i / (N - 1)); p.toArray(s.pos, i * 3); p.toArray(s.prev, i * 3);
    }
  }

  pluck(i: number, amp: number, dir: THREE.Vector3, s: number) {
    const th = this.list[i]; if (th.cut >= 0) return;
    th.amp = Math.min(0.05, th.amp * 0.4 + amp); th.phase = 0; th.wdir.copy(dir); th.mode = s > 0.35 && s < 0.65 ? 1 : 2;
  }

  sever(i: number, s: number, now: number, kick: THREE.Vector3) {
    const th = this.list[i]; if (th.cut >= 0) return false;
    th.cut = Math.max(3, Math.min(N - 5, Math.round(s * (N - 1)))); th.heal = 0; th.cutAt = now; th.amp = 0;
    // recoil: both ends whip away from the break
    for (let k = 1; k < N - 1; k++) {
      const up = k <= th.cut, d = Math.abs(k - th.cut) / N, f = Math.exp(-d * 5) * 0.030;
      const ex = up ? th.tip : th.anchor; p.fromArray(th.pos, k * 3); t.copy(ex).sub(p).normalize();
      for (let c = 0; c < 3; c++) th.prev[k * 3 + c] -= t.getComponent(c) * f + kick.getComponent(c) * f * (up ? 1 : -0.7) * (0.5 + Math.random() * 0.5);
    }
    return true;
  }

  step(dt: number) {
    this.acc = Math.min(this.acc + dt, 0.05);
    const h = 1 / 120;
    while (this.acc >= h) { this.acc -= h; this.sub(h); }
    for (const s of this.list) { s.amp *= Math.exp(-dt * 2.6); s.phase += dt; }
    for (const s of this.strands) { s.amp *= Math.exp(-dt * 2.2); s.phase += dt; }
  }

  private sub(h: number) {
    for (const th of this.list) {
      const { pos, prev } = th, whole = th.cut < 0;
      const g = 1.9 * h * h, damp = whole ? 0.955 : 0.986;
      const dist = th.tip.distanceTo(th.anchor), L = whole ? Math.max(th.rest, dist * 1.0005) : th.rest * 0.97, seg = L / (N - 1);
      for (let k = 1; k < N - 1; k++) {
        const o = k * 3;
        for (let c = 0; c < 3; c++) { const x = pos[o + c], v = (x - prev[o + c]) * damp; prev[o + c] = x; pos[o + c] = x + v - (c === 1 ? g : 0); }
      }
      // a string under tension is a straight line
      const taut = whole ? Math.min(1, Math.max(0, (dist / th.rest - 0.985) / 0.02)) * 0.42 : 0;
      if (!whole) for (let k = 1; k < N - 1; k++) if (k !== th.cut && k !== th.cut + 1) { const o = k * 3; for (let c = 0; c < 3; c++) pos[o + c] += ((pos[o + c - 3] + pos[o + c + 3]) * 0.5 - pos[o + c]) * 0.28; }
      const heal = th.heal * th.heal;
      for (let it = 0; it < 22; it++) {
        pos[0] = th.tip.x; pos[1] = th.tip.y; pos[2] = th.tip.z;
        const e = (N - 1) * 3; pos[e] = th.anchor.x; pos[e + 1] = th.anchor.y; pos[e + 2] = th.anchor.z;
        for (let k = 0; k < N - 1; k++) {
          if (k === th.cut) continue;
          const i = k * 3, j = i + 3, dx = pos[j] - pos[i], dy = pos[j + 1] - pos[i + 1], dz = pos[j + 2] - pos[i + 2];
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, wi = k === 0 ? 0 : 1, wj = k + 1 === N - 1 ? 0 : 1;
          const f = (d - seg) / d / (wi + wj || 1);
          pos[i] += dx * f * wi; pos[i + 1] += dy * f * wi; pos[i + 2] += dz * f * wi;
          pos[j] -= dx * f * wj; pos[j + 1] -= dy * f * wj; pos[j + 2] -= dz * f * wj;
        }
      }
      if (taut > 0) for (let k = 1; k < N - 1; k++) { const o = k * 3, s = k / (N - 1); for (let c = 0; c < 3; c++) pos[o + c] += (th.tip.getComponent(c) * (1 - s) + th.anchor.getComponent(c) * s - pos[o + c]) * taut; }
      if (this.faceInv && th.grow >= 1) for (let k = 1; k < N - 2; k++) { // the mask is solid
        const o = k * 3; p.set(pos[o], pos[o + 1], pos[o + 2]).applyMatrix4(this.faceInv);
        if (p.z < -0.3) continue;
        const gx = (p.x + 0.32) / 0.64 * RELIEF.w - 0.5, gy = (p.y + 0.5) * RELIEF.h - 0.5, ix = Math.floor(gx), iy = Math.floor(gy);
        if (ix < 0 || iy < 0 || ix >= RELIEF.w - 1 || iy >= RELIEF.h - 1) continue;
        const r0 = RELIEF.z[iy * RELIEF.w + ix], r1 = RELIEF.z[iy * RELIEF.w + ix + 1], r2 = RELIEF.z[(iy + 1) * RELIEF.w + ix], r3 = RELIEF.z[(iy + 1) * RELIEF.w + ix + 1];
        if (Math.min(r0, r1, r2, r3) < -5000) continue;
        const fx = gx - ix, fy = gy - iy, zs = ((r0 * (1 - fx) + r1 * fx) * (1 - fy) + (r2 * (1 - fx) + r3 * fx) * fy) / 1000 + 0.007;
        if (p.z < zs) { p.z = zs; p.applyMatrix4(this.faceMat!); pos[o] = p.x; pos[o + 1] = p.y; pos[o + 2] = p.z; }
      }
      if (heal > 0 && !whole) for (let k = 1; k < N - 1; k++) { // find the line again
        const o = k * 3, w = heal * 0.16, s = k / (N - 1);
        for (let c = 0; c < 3; c++) pos[o + c] += (th.tip.getComponent(c) * (1 - s) + th.anchor.getComponent(c) * s - pos[o + c]) * w;
      }
    }
  }

  /** gap between the loose ends, world units */
  gap(i: number) {
    const th = this.list[i]; if (th.cut < 0) return 0;
    a.fromArray(th.pos, th.cut * 3); b.fromArray(th.pos, th.cut * 3 + 3); return a.distanceTo(b);
  }

  draw(cam: THREE.Vector3) {
    let l = 0;
    const P = this.P.array as Float32Array, NN = this.Nn.array as Float32Array, U = this.U.array as Float32Array, D = this.D.array as Float32Array;
    const tube = (count: number, get: (k: number, o: THREE.Vector3) => THREE.Vector3, skip: number, rad: number, dim: number, upto: number) => {
      let along = 0;
      for (let k = 0; k < count - 1; k++, l++) {
        get(k, a); get(k + 1, b);
        const hidden = k === skip || k / (count - 1) >= upto;
        const frac = Math.min(1, (upto - k / (count - 1)) * (count - 1)); if (!hidden && frac < 1) b.lerpVectors(a, b, frac);
        const ln = a.distanceTo(b);
        for (let e = 0; e < 2; e++) {
          const q = e ? b : a, kk = k + e;
          get(Math.min(kk + 1, count - 1), t); get(Math.max(kk - 1, 0), p); t.sub(p).normalize();
          n.copy(cam).sub(q).normalize(); bi.crossVectors(t, n).normalize(); n.crossVectors(bi, t).normalize();
          // loose ends fray to a point
          const taper = skip >= 0 ? Math.min(1, 0.35 + Math.abs(kk - (kk <= skip ? skip : skip + 1)) * 0.65) : 1;
          const r = hidden ? 0 : rad * taper;
          for (let s = 0; s < RING; s++) {
            const th = (s / SIDES) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th), o = (l * 2 + e) * RING + s;
            const nx = bi.x * cs + n.x * sn, ny = bi.y * cs + n.y * sn, nz = bi.z * cs + n.z * sn;
            P[o * 3] = q.x + nx * r; P[o * 3 + 1] = q.y + ny * r; P[o * 3 + 2] = q.z + nz * r;
            NN[o * 3] = nx; NN[o * 3 + 1] = ny; NN[o * 3 + 2] = nz;
            U[o * 2] = along + (e ? ln : 0); U[o * 2 + 1] = s / SIDES; D[o] = dim;
          }
        }
        along += ln;
      }
    };
    for (const th of this.list) {
      const w = Math.cos(th.phase * 46) * th.amp;
      const get = (k: number, o: THREE.Vector3) => {
        o.fromArray(th.pos, k * 3);
        const s = k / (N - 1); return th.amp > 1e-4 && th.cut < 0 ? o.addScaledVector(th.wdir, w * Math.sin(Math.PI * s * th.mode)) : o;
      };
      tube(N, get, th.cut, this.radius * (1 + th.hot * 0.35), 1 + th.hot * 0.9 + Math.min(th.amp * 18, 0.7), th.grow);
    }
    for (const s of this.strands) {
      const w = Math.cos(s.phase * 30) * s.amp;
      tube(STRAND_N, (k, o) => { const u = k / (STRAND_N - 1); o.lerpVectors(s.to, s.from, u); o.x += Math.sin(u * Math.PI) * w; o.y -= Math.sin(u * Math.PI) * 0.004; return o; }, -1, this.radius * 0.52, 0.55, s.grow);
    }
    for (const x of [this.P, this.Nn, this.U, this.D]) x.needsUpdate = true;
  }
}
