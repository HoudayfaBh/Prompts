import * as THREE from 'three';
import { DEPTH_FRAG, EYE_FRAG, EYE_VERT, FACE_FRAG, FACE_VERT, PULL } from './glsl';
import rig from './rig.json';

/** order matches the hands: left thumb..pinky, right thumb..pinky */
const ORDER = ['jaw', 'mouth', 'cheek', 'browOut', 'browIn'] as const;
const A = rig.anchors as unknown as Record<string, { p: number[]; n: number[] }>;
const d = new THREE.Vector3(), o = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();

export class Face {
  readonly group = new THREE.Group();
  readonly anchors: THREE.Vector3[] = [];
  readonly normals: THREE.Vector3[] = [];
  readonly pulls = Array.from({ length: 10 }, () => new THREE.Vector3());
  readonly pullVel = Array.from({ length: 10 }, () => new THREE.Vector3());
  readonly target = Array.from({ length: 10 }, () => new THREE.Vector3());
  readonly knots: THREE.Object3D[] = [];
  readonly uniforms: Record<string, THREE.IUniform>;
  readonly meshes: THREE.Mesh[] = [];
  private eyes: THREE.Mesh[] = [];
  readonly eyeUniforms: Record<string, THREE.IUniform>[] = [];
  // rigid body on a soft spring
  readonly pos = new THREE.Vector3(); readonly vel = new THREE.Vector3(); readonly posT = new THREE.Vector3();
  readonly rot = new THREE.Vector3(); readonly rotV = new THREE.Vector3(); readonly rotT = new THREE.Vector3();
  open = 0; openV = 0; openT = 0;
  readonly gaze = new THREE.Vector3(0, 0, 1);

  constructor(geo: THREE.BufferGeometry, shared: Record<string, THREE.IUniform>, threadMesh: THREE.Material) {
    for (const s of ['L', 'R']) for (const k of ORDER) { const a = A[k + s]; this.anchors.push(new THREE.Vector3().fromArray(a.p)); this.normals.push(new THREE.Vector3().fromArray(a.n).normalize()); }
    this.uniforms = { ...shared, uAnchor: { value: this.anchors }, uAnchorN: { value: this.normals }, uPull: { value: this.pulls }, uOpen: { value: 0 }, uBreath: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ vertexShader: FACE_VERT, fragmentShader: FACE_FRAG, uniforms: this.uniforms, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false;
    m.userData.depth = new THREE.ShaderMaterial({ vertexShader: `${PULL}\nvoid main(){ vec3 n = normalize(normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(pulled(position + open * uOpen, n), 1.0); }`, fragmentShader: DEPTH_FRAG, uniforms: this.uniforms, side: THREE.DoubleSide });
    this.group.add(m); this.meshes.push(m);
    const R = rig.eyes.R;
    for (const ey of rig.eyes.eyes) {
      const u = { ...shared, uGaze: { value: new THREE.Vector3(0, 0, 1) }, uOpen: this.uniforms.uOpen, uGlow: { value: 0 } };
      const s = new THREE.Mesh(new THREE.SphereGeometry(R - 0.0035, 64, 48), new THREE.ShaderMaterial({ vertexShader: EYE_VERT, fragmentShader: EYE_FRAG, uniforms: u }));
      s.position.fromArray(ey.c); s.visible = false; this.group.add(s); this.eyes.push(s); this.eyeUniforms.push(u);
    }
    // a knot at every stitch
    const kg = new THREE.TorusKnotGeometry(0.0052, 0.0027, 72, 8, 2, 3);
    const uv = kg.getAttribute('uv'), uvw = new Float32Array(uv.count * 2), dim = new Float32Array(uv.count).fill(0.95);
    for (let i = 0; i < uv.count; i++) { uvw[i * 2] = uv.getX(i) * 0.12; uvw[i * 2 + 1] = uv.getY(i); }
    kg.setAttribute('uvw', new THREE.BufferAttribute(uvw, 2)); kg.setAttribute('dim', new THREE.BufferAttribute(dim, 1));
    this.anchors.forEach((_, i) => { const k = new THREE.Mesh(kg, threadMesh); k.frustumCulled = false; k.rotation.set(i * 1.3, i * 2.1, i * 0.7); this.group.add(k); this.knots.push(k); });
  }

  /** skin position of stitch i in face space, matching the shader */
  skin(i: number, out: THREE.Vector3) {
    out.copy(this.anchors[i]);
    for (let j = 0; j < 10; j++) {
      const l2 = d.copy(this.anchors[i]).sub(this.anchors[j]).lengthSq(), l = Math.sqrt(l2 + 0.00006);
      out.addScaledVector(this.pulls[j], 0.5 * Math.exp(-l2 / 0.0145) + 0.62 * Math.exp(-l / 0.030));
    }
    return out;
  }

  step(dt: number, stiff: number) {
    const h = Math.min(dt, 1 / 30) / 2;
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < 10; i++) {
        o.copy(this.target[i]).sub(this.pulls[i]).multiplyScalar(stiff).addScaledVector(this.pullVel[i], -7.5);
        this.pullVel[i].addScaledVector(o, h); this.pulls[i].addScaledVector(this.pullVel[i], h);
      }
      o.copy(this.posT).sub(this.pos).multiplyScalar(26).addScaledVector(this.vel, -5.2); this.vel.addScaledVector(o, h); this.pos.addScaledVector(this.vel, h);
      o.copy(this.rotT).sub(this.rot).multiplyScalar(24).addScaledVector(this.rotV, -4.8); this.rotV.addScaledVector(o, h); this.rot.addScaledVector(this.rotV, h);
      const a = (this.openT - this.open) * 60 - this.openV * 13; this.openV += a * h; this.open += this.openV * h;
    }
    this.uniforms.uOpen.value = THREE.MathUtils.clamp(this.open, 0, 1.06);
    this.group.position.copy(this.pos); this.group.rotation.set(this.rot.x, this.rot.y, this.rot.z);
    this.eyes.forEach((x, i) => {
      x.visible = this.open > 0.02;
      q.copy(this.group.quaternion).invert(); d.copy(this.gaze).sub(o.copy(x.position).applyMatrix4(this.group.matrixWorld)).normalize().applyQuaternion(q);
      e.set(0, 0, 0); d.x = THREE.MathUtils.clamp(d.x, -0.30, 0.30); d.y = THREE.MathUtils.clamp(d.y - 0.29, -0.44, -0.10); d.z = 1; d.normalize();
      (this.eyeUniforms[i].uGaze.value as THREE.Vector3).lerp(d, 1 - Math.exp(-dt * 11));
    });
    this.knots.forEach((k, i) => { this.skin(i, k.position); k.position.addScaledVector(this.normals[i], 0.003); });
  }
}
