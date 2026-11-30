import * as THREE from 'three';
import rig from './rig.json';

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
export type Finger = (typeof FINGERS)[number];
type V3 = [number, number, number];
/** A skeleton, as the scripts in art/ write it. */
export interface Bones { names: string[]; joints: Record<string, V3>; axis: Record<string, V3>; parent: Record<string, string | null>; tips: Record<Finger, V3> }
export const MARBLE_BONES = rig as unknown as Bones;

/** Joint angles in radians. flex: positive curls toward the palm. */
export interface Pose { flex: Record<Finger, V3>; spread: Record<Finger, number>; wrist: V3; oppose: number }
const P = (th: V3, ix: V3, mi: V3, ri: V3, pi: V3, sp: [number, number, number, number, number], wrist: V3, oppose = 0): Pose =>
  ({ flex: { thumb: th, index: ix, middle: mi, ring: ri, pinky: pi }, spread: { thumb: sp[0], index: sp[1], middle: sp[2], ring: sp[3], pinky: sp[4] }, wrist, oppose });

export const POSES = {
  /** hanging in the dark, waiting: each finger a little more curled than the last */
  rest: P([0.04, 0.10, 0.14], [0.03, 0.20, 0.13], [0.16, 0.36, 0.22], [0.30, 0.48, 0.28], [0.36, 0.54, 0.32], [0, -0.05, -0.02, 0.03, 0.09], [-0.10, 0, 0]),
  /** marble: an open hand turned up under the work, offering it */
  cradle: P([0.00, 0.10, 0.14], [0.10, 0.26, 0.20], [0.14, 0.32, 0.24], [0.18, 0.36, 0.26], [0.16, 0.36, 0.26], [0.16, -0.12, -0.03, 0.06, 0.17], [0.0, 0, 0], 0.0),
  /** chrome: thumb, fore and middle finger closed on something small, the other two opening away from it */
  pinch: P([1.0, 0.40, 0.25], [0.55, 0.75, 0.45], [0.49, 0.69, 0.43], [0.40, 0.54, 0.36], [0.30, 0.44, 0.30], [0, 0.02, 0, 0.05, 0.13], [0, 0, 0], 0.4),
  /** chrome: let go, fingers opening off the finished thing */
  open: P([-0.04, 0.06, 0.08], [0.10, 0.24, 0.16], [0.16, 0.30, 0.20], [0.20, 0.36, 0.24], [0.18, 0.38, 0.26], [0.04, -0.10, -0.03, 0.06, 0.16], [-0.06, 0, 0]),
};
export const clonePose = (p: Pose): Pose => ({ flex: Object.fromEntries(FINGERS.map((f) => [f, [...p.flex[f]]])) as Pose['flex'], spread: { ...p.spread }, wrist: [...p.wrist], oppose: p.oppose });
/** Blend, with each finger free to run ahead or behind. */
export function mix(out: Pose, a: Pose, b: Pose, t: number, lag?: (f: number) => number) {
  FINGERS.forEach((f, i) => { const k = lag ? lag(i) : t; for (let j = 0; j < 3; j++) out.flex[f][j] = a.flex[f][j] + (b.flex[f][j] - a.flex[f][j]) * k; out.spread[f] = a.spread[f] + (b.spread[f] - a.spread[f]) * k; });
  for (let j = 0; j < 3; j++) out.wrist[j] = a.wrist[j] + (b.wrist[j] - a.wrist[j]) * t; out.oppose = a.oppose + (b.oppose - a.oppose) * t;
  return out;
}

/** Quantised mesh, as written by art/surface/8_export.py. */
export async function loadHand(url: string, h: { count: number; tri: number; lo: number[]; hi: number[] }) {
  const b = await (await fetch(url)).arrayBuffer(), n = h.count; let o = 0;
  const q = new Uint16Array(b, o, n * 4); o += n * 8; const uv = new Uint16Array(b, o, n * 2); o += n * 4;
  const nr = new Int8Array(b, o, n * 4); o += n * 4; const bi = new Uint8Array(b, o, n * 4); o += n * 4; const bw = new Uint8Array(b, o, n * 4); o += n * 4;
  const idx = new Uint16Array(b, o, h.tri), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = h.lo[k] + (q[i * 4 + k] / 65535) * (h.hi[k] - h.lo[k]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true));
  g.setAttribute('bone', new THREE.BufferAttribute(bi, 4)); g.setAttribute('weight', new THREE.BufferAttribute(bw, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 99);
  return g;
}


/** The chrome hand: a smooth sculpt with no maps. Normals at full precision (a mirror shows every step), occlusion in their fourth place. Written by art/architect/4_hand.py. */
export async function loadSmooth(url: string, h: { count: number; tri: number; lo: number[]; hi: number[] }) {
  const b = await (await fetch(url)).arrayBuffer(), n = h.count; let o = 0;
  const q = new Uint16Array(b, o, n * 4); o += n * 8; const nr = new Int16Array(b, o, n * 4); o += n * 8;
  const bi = new Uint8Array(b, o, n * 4); o += n * 4; const bw = new Uint8Array(b, o, n * 4); o += n * 4;
  const idx = new Uint16Array(b, o, h.tri), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = h.lo[k] + (q[i * 4 + k] / 65535) * (h.hi[k] - h.lo[k]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('nrm', new THREE.BufferAttribute(nr, 4, true));
  g.setAttribute('bone', new THREE.BufferAttribute(bi, 4)); g.setAttribute('weight', new THREE.BufferAttribute(bw, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 99);
  return g;
}

const Zax = new THREE.Vector3(0, 0, 1), Yax = new THREE.Vector3(0, 1, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(), m1 = new THREE.Matrix4(), v1 = new THREE.Vector3();

/** Seventeen joints, solved forward. The mesh is skinned to `bones` on the GPU. */
export class Rig {
  readonly bones: THREE.Matrix4[]; readonly pose = clonePose(POSES.rest);
  private names: string[]; private head: THREE.Vector3[]; private par: number[]; private axis: THREE.Vector3[]; private tip: THREE.Vector3[]; private last: number[];
  constructor(d: Bones = MARBLE_BONES) {
    const N = (this.names = d.names);
    this.bones = N.map(() => new THREE.Matrix4()); this.head = N.map((n) => new THREE.Vector3(...d.joints[n])); this.par = N.map((n) => (d.parent[n] ? N.indexOf(d.parent[n]!) : -1));
    this.axis = N.map((n) => (d.axis[n] ? new THREE.Vector3(...d.axis[n]) : Yax)); this.tip = FINGERS.map((f) => new THREE.Vector3(...d.tips[f])); this.last = FINGERS.map((f) => N.indexOf(`${f}2`));
  }

  solve() {
    this.names.forEach((n, i) => {
      const M = this.bones[i], h = this.head[i];
      if (n === 'forearm') { M.identity(); return; }
      if (n === 'hand') q1.setFromEuler(e1.set(...this.pose.wrist));
      else {
        const f = n.slice(0, -1) as Finger, k = +n.slice(-1);
        q1.setFromAxisAngle(this.axis[i], this.pose.flex[f][k]);
        if (k === 0) { q1.premultiply(q2.setFromAxisAngle(Zax, this.pose.spread[f])); if (f === 'thumb') q1.premultiply(q2.setFromAxisAngle(Yax, this.pose.oppose)); }
      }
      m1.makeRotationFromQuaternion(q1); v1.copy(h).applyMatrix4(m1); m1.setPosition(h.x - v1.x, h.y - v1.y, h.z - v1.z);
      M.multiplyMatrices(this.bones[this.par[i]], m1);
    });
  }
  /** fingertip, in hand space */
  tipOf(f: number, out: THREE.Vector3) { return out.copy(this.tip[f]).applyMatrix4(this.bones[this.last[f]]); }
  /** a point given in the rest pose, carried by the palm */
  palm(x: number, y: number, z: number, out: THREE.Vector3) { return out.set(x, y, z).applyMatrix4(this.bones[1]); }
}
