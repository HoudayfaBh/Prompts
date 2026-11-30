import * as THREE from 'three';
import { DISC_FRAG, DISC_VERT, ENGRAVE_FRAG, ENGRAVE_VERT, FACE_FRAG, FACE_VERT, LINE_FRAG, LINE_VERT } from './ink';
import { AXIS, R, type Piece, type Sculpture } from './sculpture';

const HOME = 20, WORLD = 21, NM = 22, RIM = 240;
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), q = new THREE.Quaternion();
const frame = (n: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { a.set(1, 0, 0); if (Math.abs(n.x) > 0.8) a.set(0, 1, 0); a.addScaledVector(n, -a.dot(n)).normalize(); b.crossVectors(n, a); };

/** A straight edge inside the sphere, for measuring. */
export interface Edge { a: THREE.Vector3; b: THREE.Vector3; mm: number }
type Seg = [ax: number, ay: number, az: number, bx: number, by: number, bz: number, ma: number, mb: number, s0: number, s1: number, len: number, seed: number, kind: number, who: number];

/** The same world as the hero's, drawn. No model of its own: every line is worked out from the planes that cut the sphere. */
export class Drawing {
  readonly scene = new THREE.Scene(); readonly target: THREE.WebGLRenderTarget; readonly edges: Edge[][];
  readonly vis = new Float32Array(NM).fill(1); readonly hot = new Float32Array(NM); readonly L: Record<string, THREE.IUniform>;
  private mats = Array.from({ length: NM }, () => new THREE.Matrix4()); private faces: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; piece: Piece }[] = [];
  private rim: THREE.InstancedBufferAttribute[] = []; private rimGeo!: THREE.InstancedBufferGeometry; private rimP = Array.from({ length: RIM + 1 }, () => new THREE.Vector3()); private rimW = Array.from({ length: RIM + 1 }, () => new THREE.Vector3());
  readonly disc: THREE.Mesh; private discMat: THREE.ShaderMaterial; readonly dpr: THREE.IUniform = { value: 1 }; readonly fade: THREE.IUniform = { value: 1 }; readonly wire: THREE.IUniform = { value: 1 };

  constructor(private work: Sculpture, hands: { mesh: THREE.Mesh; geo: THREE.BufferGeometry; bones: THREE.Matrix4[]; smooth: boolean; tex: Record<string, THREE.IUniform> }[], u0: Record<string, THREE.IUniform>) {
    this.target = new THREE.WebGLRenderTarget(4, 4, { samples: 4 });
    const S = work.shared;
    work.pieces.forEach((p, i) => {
      const m = new THREE.ShaderMaterial({ vertexShader: FACE_VERT, fragmentShader: FACE_FRAG, defines: { KIND: p.kind }, uniforms: { ...S, uPl: p.mat.uniforms.uPl, uDpr: this.dpr, uVis: { value: 1 }, uHot: { value: 0 }, uWire: this.wire }, blending: THREE.NoBlending });
      const mesh = new THREE.Mesh(p.mesh.geometry, m); mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false; mesh.frustumCulled = false; mesh.renderOrder = 0; this.scene.add(mesh); this.faces[i] = { mesh, mat: m, piece: p };
    });
    for (const h of hands) {
      const m = new THREE.ShaderMaterial({ vertexShader: ENGRAVE_VERT, fragmentShader: ENGRAVE_FRAG, defines: h.smooth ? { SMOOTH: 1 } : {}, uniforms: { ...u0, ...h.tex, uBones: { value: h.bones }, uDpr: this.dpr, uFade: this.fade }, blending: THREE.NoBlending });
      const mesh = new THREE.Mesh(h.geo, m); mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.matrix = h.mesh.matrix; mesh.matrixWorld = h.mesh.matrixWorld; mesh.userData.hand = true; this.scene.add(mesh);
    }
    // ---- the lines
    this.L = { ...S, uMat: { value: this.mats }, uVis: { value: this.vis }, uHotP: { value: this.hot }, uRes: { value: new THREE.Vector2(1, 1) }, uDpr: this.dpr, uW: { value: 1 }, uCut: { value: -9 }, uCuts: { value: 1 }, uApart: { value: 0 }, uFocus: { value: 0 }, uDraw: { value: 0 } };
    const segs: Seg[] = []; this.edges = work.pieces.map((p, i) => this.features(p, i, segs)); this.construction(segs);
    const geo = this.strip(segs.length), A = this.rows(geo, segs.length); segs.forEach((s, i) => this.put(A, i, s));
    this.rimGeo = this.strip(work.pieces.length * RIM); this.rim = this.rows(this.rimGeo, work.pieces.length * RIM); this.rimGeo.instanceCount = 0;
    const mk = (hidden: number) => new THREE.ShaderMaterial({ vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, uniforms: { ...this.L, uHidden: { value: hidden } }, transparent: true, depthWrite: false, depthFunc: hidden ? THREE.GreaterDepth : THREE.LessEqualDepth, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
    for (const hidden of [1, 0]) { const m = mk(hidden); for (const g of [geo, this.rimGeo]) { const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3 + (1 - hidden); this.scene.add(mesh); } }
    this.discMat = new THREE.ShaderMaterial({ vertexShader: DISC_VERT, fragmentShader: DISC_FRAG, uniforms: { uK: { value: 0 }, uDpr: this.dpr, uIn: { value: 0.8 } }, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 96), this.discMat); this.disc.matrixAutoUpdate = false; this.disc.frustumCulled = false; this.disc.renderOrder = 6; this.scene.add(this.disc);
  }

  private strip(n: number) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); g.setAttribute('corner', new THREE.BufferAttribute(new Float32Array([0, -1, 1, -1, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; return g;
  }
  private rows(g: THREE.InstancedBufferGeometry, n: number) {
    return ([['iA', 3], ['iB', 3], ['iM', 2], ['iS', 4], ['iK', 2]] as const).map(([name, k]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); g.setAttribute(name, a); return a; });
  }
  private put(A: THREE.InstancedBufferAttribute[], i: number, s: Seg) { A[0].setXYZ(i, s[0], s[1], s[2]); A[1].setXYZ(i, s[3], s[4], s[5]); A[2].setXY(i, s[6], s[7]); A[3].setXYZW(i, s[8], s[9], s[10], s[11]); A[4].setXY(i, s[12], s[13]); }

  /** Where the planes of a part meet the sphere, and each other. */
  private features(p: Piece, i: number, out: Seg[]): Edge[] {
    const P = p.planes, edges: Edge[] = [], seed = (k: number) => ((Math.sin((i * 13.7 + k * 4.1 + 1) * 12.9898) * 43758.5453) % 1 + 1) % 1;
    P.forEach((a, k) => {
      const r = Math.sqrt(Math.max(R * R - a.d * a.d, 0)), c = a.n.clone().multiplyScalar(a.d); frame(a.n, t1, t2); const x = t1.clone(), y = t2.clone();
      const at = (f: number, o: THREE.Vector3) => o.copy(c).addScaledVector(x, Math.cos(f) * r).addScaledVector(y, Math.sin(f) * r);
      const stops = [0, Math.PI * 2];
      P.forEach((b, j) => { if (j === k) return; const A = b.n.dot(x) * r, B = b.n.dot(y) * r, C = b.d - b.n.dot(c), h = Math.hypot(A, B); if (h < 1e-9 || Math.abs(C) > h) return; const m = Math.atan2(B, A), e = Math.acos(C / h); for (const f of [m + e, m - e]) stops.push(((f % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)); });
      stops.sort((m, n) => m - n);
      for (let s = 0; s + 1 < stops.length; s++) {
        const f0 = stops[s], f1 = stops[s + 1]; if (f1 - f0 < 1e-5) continue; at((f0 + f1) / 2, v); if (!P.every((b, j) => j === k || b.n.dot(v) <= b.d + 1e-7)) continue;
        const n = Math.max(2, Math.ceil(((f1 - f0) * r) / (R * 0.030))), len = (f1 - f0) * r, sd = seed(k + s * 0.37);
        for (let m = 0; m < n; m++) { at(f0 + ((f1 - f0) * m) / n, v); at(f0 + ((f1 - f0) * (m + 1)) / n, w); out.push([v.x, v.y, v.z, w.x, w.y, w.z, i, i, (len * m) / n, (len * (m + 1)) / n, len, sd, 0, i]); }
      }
      for (let j = k + 1; j < P.length; j++) {
        const b = P[j]; u.crossVectors(a.n, b.n); const l2 = u.lengthSq(); if (l2 < 1e-8) continue;
        // a point on both planes, then the stretch of their line that the others leave
        const p0 = new THREE.Vector3().crossVectors(b.n, u).multiplyScalar(a.d).add(new THREE.Vector3().crossVectors(u, a.n).multiplyScalar(b.d)).divideScalar(l2), d = u.clone().normalize();
        const pb = p0.dot(d), disc = pb * pb - (p0.lengthSq() - R * R); if (disc <= 0) continue; let lo = -pb - Math.sqrt(disc), hi = -pb + Math.sqrt(disc);
        P.forEach((o, m) => { if (m === j || m === k) return; const den = o.n.dot(d), num = o.d - o.n.dot(p0); if (Math.abs(den) < 1e-9) { if (num < -1e-9) hi = lo - 1; } else if (den > 0) hi = Math.min(hi, num / den); else lo = Math.max(lo, num / den); });
        if (hi - lo < R * 0.004) continue;
        v.copy(p0).addScaledVector(d, lo); w.copy(p0).addScaledVector(d, hi); out.push([v.x, v.y, v.z, w.x, w.y, w.z, i, i, 0, hi - lo, hi - lo, seed(k * 3 + j), 1, i]); edges.push({ a: v.clone(), b: w.clone(), mm: Math.round((hi - lo) * 1000) });
      }
    });
    return edges.sort((a, b) => b.mm - a.mm);
  }
  private construction(out: Seg[]) {
    this.work.cuts.forEach((c, k) => {
      const r = Math.sqrt(R * R - c.d * c.d); frame(c.n, t1, t2); const n = 160, len = Math.PI * 2 * r;
      const at = (f: number, o: THREE.Vector3) => o.copy(c.n).multiplyScalar(c.d).addScaledVector(t1, Math.cos(f) * r).addScaledVector(t2, Math.sin(f) * r);
      for (let m = 0; m < n; m++) { at((m / n) * Math.PI * 2, v); at(((m + 1) / n) * Math.PI * 2, w); out.push([v.x, v.y, v.z, w.x, w.y, w.z, HOME, HOME, (len * m) / n, (len * (m + 1)) / n, len, (k % 7) / 9, 2, k]); }
    });
    this.work.pieces.forEach((p, i) => out.push([p.c.x, p.c.y, p.c.z, p.c.x, p.c.y, p.c.z, i, HOME, 0, R, R, 0, 3, i]));
    v.copy(AXIS).multiplyScalar(-R * 2.1); w.copy(AXIS).multiplyScalar(R * 2.6); const L = v.distanceTo(w); out.push([v.x, v.y, v.z, w.x, w.y, w.z, HOME, HOME, 0, L, L, 0.1, 4, 0]);
  }

  /** the plane of one cut, shown as a disc */
  showCut(id: number, k: number) {
    this.disc.visible = k > 0.005 && id >= 0; if (!this.disc.visible) return;
    const c = this.work.cuts[id], r = Math.sqrt(R * R - c.d * c.d), big = Math.max(r * 1.28, R * 0.8); this.discMat.uniforms.uK.value = k; this.discMat.uniforms.uIn.value = r / big;
    q.setFromUnitVectors(v.set(0, 0, 1), c.n); this.disc.matrix.compose(w.copy(c.n).multiplyScalar(c.d), q, u.setScalar(big)).premultiply(this.work.group); this.disc.matrixWorld.copy(this.disc.matrix);
  }

  size(W: number, H: number, dpr: number) { this.target.setSize(W, H); (this.L.uRes.value as THREE.Vector2).set(W, H); this.dpr.value = dpr; }

  /** The horizon of every part, seen from the camera: the great circle that faces it, where the part has skin there. */
  private horizon(cam: THREE.Camera) {
    const g = this.work.group, s = v.setFromMatrixScale(g).x, S = R * s; let n = 0; const A = this.rim;
    const rot = q.copy(this.work.rot), inv = rot.clone().invert(), hub = this.L.uHub.value as THREE.Vector3;
    if ((this.L.uBend.value as number) > 0.9) {
      const e = u.copy(cam.position).sub(hub), dist = e.length(); e.divideScalar(dist); frame(e, t1, t2); const off = (S * S) / dist, r = Math.sqrt(S * S - off * off);
      for (let i = 0; i <= RIM; i++) { const f = (i / RIM) * Math.PI * 2; this.rimW[i].copy(e).multiplyScalar(off).addScaledVector(t1, Math.cos(f) * r).addScaledVector(t2, Math.sin(f) * r); this.rimP[i].copy(this.rimW[i]).divideScalar(s).applyQuaternion(inv); }
      this.work.pieces.forEach((p, k) => {
        if (this.vis[k] < 0.02) return; const m = p.mesh.matrix.elements, P = p.planes; let was = false;
        for (let i = 0; i <= RIM; i++) {
          const l = this.rimP[i]; let in_ = true; for (let j = 0; j < P.length; j++) if (P[j].n.dot(l) > P[j].d + 1e-6) { in_ = false; break; }
          if (in_ && was) { const a = this.rimW[i - 1], b = this.rimW[i]; A[0].setXYZ(n, a.x + m[12], a.y + m[13], a.z + m[14]); A[1].setXYZ(n, b.x + m[12], b.y + m[13], b.z + m[14]); A[2].setXY(n, WORLD, WORLD); A[3].setXYZW(n, (i - 1) / RIM, i / RIM, 1, 0.1); A[4].setXY(n, 5, k); n++; }
          was = in_;
        }
      });
    }
    this.rimGeo.instanceCount = n; for (const a of A) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }

  render(r: THREE.WebGLRenderer, cam: THREE.Camera, handsOn: boolean) {
    this.work.pieces.forEach((p, i) => {
      this.mats[i].copy(p.mesh.matrix); const f = this.faces[i]; f.mesh.matrix.copy(p.mesh.matrix); f.mesh.matrixWorld.copy(p.mesh.matrix); f.mat.uniforms.uVis.value = this.vis[i]; f.mat.uniforms.uHot.value = this.hot[i]; f.mesh.visible = this.vis[i] > 0.5;
    });
    this.mats[HOME].copy(this.work.group); this.horizon(cam);
    for (const o of this.scene.children) if (o.userData.hand) o.visible = handsOn;
    r.setRenderTarget(this.target); r.setClearColor(0x000000, 0); r.clear(); r.render(this.scene, cam); r.setClearColor(0x000000, 1);
  }
}
