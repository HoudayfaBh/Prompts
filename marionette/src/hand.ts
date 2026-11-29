import * as THREE from 'three';
import { HAND_FRAG, HAND_VERT } from './glsl';
import rig from './rig.json';

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
export type Finger = (typeof FINGERS)[number];
type V3 = [number, number, number];
const J = rig.hand.joints as unknown as Record<string, V3>;
const TIPS = rig.hand.tips as unknown as Record<Finger, V3>;
const v = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);
const Z = new THREE.Vector3(0, 0, 1);
const tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpE = new THREE.Euler();

interface Joint { group: THREE.Group; ball: THREE.Group; axis: THREE.Vector3 }

/** Plain float geometry, whatever the compressed file stored. */
export function unpack(mesh: THREE.Mesh): THREE.BufferGeometry {
  mesh.updateWorldMatrix(true, false);
  const g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(mesh.geometry.attributes)) {
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name.replace(/^_/, ''), new THREE.BufferAttribute(out, a.itemSize));
  }
  g.setIndex(mesh.geometry.index!.clone());
  const n = g.getAttribute('normal'), keep = n.clone();
  g.applyMatrix4(mesh.matrixWorld);
  g.setAttribute('normal', keep); // quantisation only scales uniformly
  return g;
}

export class Hand {
  readonly root = new THREE.Group();
  readonly forearm = new THREE.Group();
  readonly joints: Record<string, Joint> = {};
  readonly tips: THREE.Object3D[] = [];
  readonly hooks: THREE.Object3D[] = [];
  readonly meshes: THREE.Mesh[] = [];
  readonly material: THREE.ShaderMaterial;
  /** joint angles, radians: [finger][joint], positive curls toward the palm */
  readonly flex = FINGERS.map(() => [0, 0, 0]);
  readonly spread = [0, 0, 0, 0, 0];
  thumbOppose = 0;
  readonly wristBend = new THREE.Euler();

  constructor(parts: Map<string, THREE.BufferGeometry>, readonly side: -1 | 1, shared: Record<string, THREE.IUniform>, coilMat: THREE.Material, depthMat: THREE.Material) {
    this.material = new THREE.ShaderMaterial({ vertexShader: HAND_VERT, fragmentShader: HAND_FRAG, uniforms: { ...shared, uFade: { value: 1 } }, side: THREE.DoubleSide });
    const wrist = v(J.wrist);
    const add = (parent: THREE.Object3D, name: string, rest: THREE.Vector3) => {
      const m = new THREE.Mesh(parts.get(name)!, this.material);
      m.position.copy(rest).negate(); m.frustumCulled = false; m.userData.depth = depthMat;
      parent.add(m); this.meshes.push(m);
      return m;
    };
    this.root.scale.x = side === -1 ? 1 : -1;
    add(this.root, 'palm', wrist);
    add(this.forearm, 'forearm', wrist);
    add(this.root, 'ball_wrist', wrist);
    this.root.add(this.forearm);
    FINGERS.forEach((f) => {
      const n = f === 'thumb' ? 2 : 3;
      let parent: THREE.Object3D = this.root, rest = wrist;
      for (let i = 0; i < n; i++) {
        const key = `${f}${i}`, c = v(J[key]);
        const next = i + 1 < n ? v(J[`${f}${i + 1}`]) : v(TIPS[f]);
        const dir = next.clone().sub(c).normalize();
        const axis = new THREE.Vector3().crossVectors(dir, Z).normalize().negate();
        const group = new THREE.Group(), ball = new THREE.Group();
        group.position.copy(c).sub(rest); ball.position.copy(group.position);
        parent.add(group, ball);
        add(group, key, c); add(ball, `ball_${key}`, c);
        this.joints[key] = { group, ball, axis };
        if (i === n - 1) this.wind(group, parts.get(key)!, c, v(TIPS[f]), coilMat);
        if (i === 0 && f !== 'thumb') this.hook(this.root, c.clone().sub(wrist).add(new THREE.Vector3(0, 0, 0.03)));
        if (i === 1 && (f === 'index' || f === 'ring')) this.hook(group, new THREE.Vector3(0, 0, 0.024));
        parent = group; rest = c;
      }
    });
    this.hook(this.root, new THREE.Vector3(0, 0, 0.044));
    this.hook(this.forearm, new THREE.Vector3(0, -0.26, 0.05));
  }

  private hook(parent: THREE.Object3D, p: THREE.Vector3) {
    const o = new THREE.Object3D(); o.position.copy(p); parent.add(o); this.hooks.push(o);
  }

  /** Thread wound round the fingertip, following the real cross-section. */
  private wind(group: THREE.Group, g: THREE.BufferGeometry, c: THREE.Vector3, tip: THREE.Vector3, mat: THREE.Material) {
    const d = tip.clone().sub(c), len = d.length(); d.normalize();
    const x = new THREE.Vector3().crossVectors(d, Z).normalize(), y = new THREE.Vector3().crossVectors(x, d).normalize(); // y dorsal
    const pos = g.getAttribute('position') as THREE.BufferAttribute, B = 40, R = 0.00165, pitch = 0.0036, turns = 4, t0 = len * 0.40;
    const prof = (t: number) => {
      const r = new Float32Array(B).fill(0);
      for (let i = 0; i < pos.count; i++) {
        tmpV.fromBufferAttribute(pos, i).sub(c); const s = tmpV.dot(d);
        if (Math.abs(s - t) > 0.0045) continue;
        const px = tmpV.dot(x), py = tmpV.dot(y), k = Math.floor(((Math.atan2(py, px) / (2 * Math.PI) + 1) % 1) * B);
        r[k] = Math.max(r[k], Math.hypot(px, py));
      }
      for (let i = 0; i < B; i++) if (!r[i]) r[i] = Math.max(r[(i + B - 1) % B], r[(i + 1) % B]);
      const o = r.slice(); for (let i = 0; i < B; i++) o[i] = (r[(i + B - 1) % B] + 2 * r[i] + r[(i + 1) % B]) / 4;
      return o;
    };
    const p0 = prof(t0), p1 = prof(t0 + pitch * turns), pts: THREE.Vector3[] = [], S = turns * 44;
    for (let i = 0; i <= S; i++) {
      const a = (i / S) * turns, th = a * Math.PI * 2 - Math.PI / 2, u = ((th / (2 * Math.PI)) % 1 + 1) % 1 * B, k = Math.floor(u), fr = u - k;
      const rr = (arr: Float32Array) => arr[k % B] * (1 - fr) + arr[(k + 1) % B] * fr;
      const r = rr(p0) * (1 - a / turns) + rr(p1) * (a / turns) + R * 0.8;
      pts.push(new THREE.Vector3().addScaledVector(d, t0 + a * pitch).addScaledVector(x, Math.cos(th) * r).addScaledVector(y, Math.sin(th) * r));
    }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), S, R, 7);
    const uv = tube.getAttribute('uv'), uvw = new Float32Array(uv.count * 2), dim = new Float32Array(uv.count).fill(0.9);
    for (let i = 0; i < uv.count; i++) { uvw[i * 2] = uv.getX(i) * turns * 0.12; uvw[i * 2 + 1] = uv.getY(i); }
    tube.setAttribute('uvw', new THREE.BufferAttribute(uvw, 2)); tube.setAttribute('dim', new THREE.BufferAttribute(dim, 1));
    const m = new THREE.Mesh(tube, mat); m.frustumCulled = false; group.add(m);
    const o = new THREE.Object3D(); o.position.copy(pts[pts.length - 1]); group.add(o); this.tips.push(o);
  }

  pose() {
    FINGERS.forEach((f, fi) => {
      const n = f === 'thumb' ? 2 : 3;
      for (let i = 0; i < n; i++) {
        const j = this.joints[`${f}${i}`];
        j.group.quaternion.setFromAxisAngle(j.axis, this.flex[fi][i]);
        if (i === 0) {
          tmpQ.setFromAxisAngle(Z, this.spread[fi]); j.group.quaternion.premultiply(tmpQ);
          if (f === 'thumb') { tmpQ.setFromEuler(tmpE.set(0, this.thumbOppose, 0)); j.group.quaternion.premultiply(tmpQ); }
        }
        j.ball.quaternion.identity().slerp(j.group.quaternion, 0.5);
      }
    });
    this.forearm.quaternion.setFromEuler(this.wristBend);
  }
}
