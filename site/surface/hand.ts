import * as THREE from 'three';
import rig from './rig.json';

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
export type Finger = (typeof FINGERS)[number];
type V3 = [number, number, number];
const NAMES = rig.names as string[], JOINT = rig.joints as unknown as Record<string, V3>, AXIS = rig.axis as unknown as Record<string, V3>, PARENT = rig.parent as Record<string, string | null>, TIPS = rig.tips as unknown as Record<Finger, V3>;

/** Joint angles in radians. flex: positive curls toward the palm. */
export interface Pose { flex: Record<Finger, V3>; spread: Record<Finger, number>; wrist: V3; oppose: number }
const P = (th: V3, ix: V3, mi: V3, ri: V3, pi: V3, sp: [number, number, number, number, number], wrist: V3, oppose = 0): Pose =>
  ({ flex: { thumb: th, index: ix, middle: mi, ring: ri, pinky: pi }, spread: { thumb: sp[0], index: sp[1], middle: sp[2], ring: sp[3], pinky: sp[4] }, wrist, oppose });

export const POSES = {
  reach: P([0.02, 0.08, 0.12], [-0.08, 0.20, 0.10], [0.10, 0.30, 0.18], [0.24, 0.42, 0.26], [0.24, 0.46, 0.30], [0, -0.05, -0.02, 0.02, 0.08], [-0.16, 0, 0]),
  press: P([0.10, 0.22, 0.15], [0.34, 0.52, 0.22], [0.36, 0.56, 0.24], [0.38, 0.54, 0.24], [0.36, 0.48, 0.22], [0, -0.04, 0, 0.03, 0.08], [0.06, 0, 0]),
  hook: P([0.20, 0.20, 0.25], [0.30, 1.02, 0.62], [0.34, 1.08, 0.66], [0.36, 1.08, 0.64], [0.34, 1.00, 0.60], [0, -0.02, 0, 0.0, 0.0], [-0.06, 0, 0], 0.15),
  strain: P([0.26, 0.30, 0.35], [0.22, 1.22, 0.80], [0.26, 1.28, 0.82], [0.28, 1.26, 0.80], [0.28, 1.18, 0.76], [0, -0.03, 0, 0.0, 0.02], [-0.16, 0, 0], 0.18),
  fling: P([-0.05, 0.05, 0.05], [0.02, 0.30, 0.18], [0.08, 0.38, 0.22], [0.14, 0.46, 0.26], [0.16, 0.44, 0.26], [0, -0.08, -0.02, 0.04, 0.12], [-0.22, 0, 0]),
  rise: P([0.05, 0.10, 0.15], [0.12, 0.22, 0.14], [0.22, 0.34, 0.2], [0.34, 0.46, 0.26], [0.36, 0.52, 0.3], [0, -0.07, -0.02, 0.03, 0.1], [0.18, 0, 0.05]),
  grasp: P([0.2, 0.3, 0.3], [0.5, 0.6, 0.35], [0.6, 0.7, 0.4], [0.66, 0.74, 0.42], [0.62, 0.74, 0.42], [0, -0.03, 0, 0.02, 0.06], [0.28, 0, 0.0]),
};
export const clonePose = (p: Pose): Pose => ({ flex: Object.fromEntries(FINGERS.map((f) => [f, [...p.flex[f]]])) as Pose['flex'], spread: { ...p.spread }, wrist: [...p.wrist], oppose: p.oppose });
/** Blend with each finger free to run ahead or behind. */
export function mix(out: Pose, a: Pose, b: Pose, t: number, lag?: (f: number) => number) {
  FINGERS.forEach((f, i) => { const k = lag ? lag(i) : t; for (let j = 0; j < 3; j++) out.flex[f][j] = a.flex[f][j] + (b.flex[f][j] - a.flex[f][j]) * k; out.spread[f] = a.spread[f] + (b.spread[f] - a.spread[f]) * k; });
  for (let j = 0; j < 3; j++) out.wrist[j] = a.wrist[j] + (b.wrist[j] - a.wrist[j]) * t; out.oppose = a.oppose + (b.oppose - a.oppose) * t;
  return out;
}

/** Quantised mesh written by art/surface/8_export.py. */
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

const Zax = new THREE.Vector3(0, 0, 1), Yax = new THREE.Vector3(0, 1, 0), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(), m1 = new THREE.Matrix4(), v1 = new THREE.Vector3();

export class Rig {
  readonly bones = NAMES.map(() => new THREE.Matrix4());
  readonly pose = clonePose(POSES.reach);
  private head = NAMES.map((n) => new THREE.Vector3(...JOINT[n]));
  private par = NAMES.map((n) => (PARENT[n] ? NAMES.indexOf(PARENT[n]!) : -1));
  private axis = NAMES.map((n) => (AXIS[n] ? new THREE.Vector3(...AXIS[n]) : Yax));
  private tip = FINGERS.map((f) => new THREE.Vector3(...TIPS[f]));

  solve() {
    NAMES.forEach((n, i) => {
      const M = this.bones[i], h = this.head[i];
      if (n === 'forearm') { M.identity(); return; }
      if (n === 'hand') q1.setFromEuler(e1.set(...this.pose.wrist));
      else {
        const f = n.slice(0, -1) as Finger, k = +n.slice(-1);
        q1.setFromAxisAngle(this.axis[i], this.pose.flex[f][k]);
        if (k === 0) { q1.premultiply(new THREE.Quaternion().setFromAxisAngle(Zax, this.pose.spread[f])); if (f === 'thumb') q1.premultiply(new THREE.Quaternion().setFromAxisAngle(Yax, this.pose.oppose)); }
      }
      m1.makeRotationFromQuaternion(q1); v1.copy(h).applyMatrix4(m1); m1.setPosition(h.x - v1.x, h.y - v1.y, h.z - v1.z);
      M.multiplyMatrices(this.bones[this.par[i]], m1);
    });
  }
  /** joint in hand space; k = 3 is the fingertip */
  joint(f: number, k: number, out: THREE.Vector3) {
    if (k === 3) { const i = NAMES.indexOf(`${FINGERS[f]}2`); return out.copy(this.tip[f]).applyMatrix4(this.bones[i]); }
    const i = NAMES.indexOf(`${FINGERS[f]}${k}`); return out.copy(this.head[i]).applyMatrix4(this.bones[i]);
  }
  wristPoint(out: THREE.Vector3) { return out.copy(this.head[1]); }

  /** Freeze the current pose into plain geometry. */
  bake(g: THREE.BufferGeometry) {
    const out = new THREE.BufferGeometry(), P = g.getAttribute('position'), N = g.getAttribute('normal'), B = g.getAttribute('bone'), W = g.getAttribute('weight'), n = P.count;
    const p = new Float32Array(n * 3), q = new Float32Array(n * 3), v = new THREE.Vector3(), t = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      for (const [src, dst, w] of [[P, p, 1], [N, q, 0]] as const) {
        t.set(0, 0, 0);
        for (let k = 0; k < 4; k++) { const wt = W.getComponent(i, k); if (!wt) continue; v.set(src.getX(i), src.getY(i), src.getZ(i)); const M = this.bones[B.getComponent(i, k)]; if (w) v.applyMatrix4(M); else v.transformDirection(M); t.addScaledVector(v, wt); }
        dst[i * 3] = t.x; dst[i * 3 + 1] = t.y; dst[i * 3 + 2] = t.z;
      }
    }
    out.setAttribute('position', new THREE.BufferAttribute(p, 3)); out.setAttribute('normal', new THREE.BufferAttribute(q, 3)); out.setIndex(g.getIndex());
    return out;
  }
}
