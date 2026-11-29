import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { DEPTH_FRAG, N_THREADS, THREAD_FRAG } from './glsl';
import { Face } from './face';
import { FINGERS, Hand, unpack } from './hand';
import { Post } from './post';
import { Threads } from './threads';

type Phase = 'intro' | 'held' | 'free' | 'tying';
export interface StageEvents {
  pluck(i: number, vel: number): void;
  snap(i: number): void;
  tie(i: number): void;
  phase(p: Phase): void;
}
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ease = (x: number) => { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 4); };
const smooth = (x: number, a: number, b: number) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), qa = new THREE.Quaternion(), ma = new THREE.Matrix4();

/** Resting posture, left hand. Right is its mirror, then altered so they never match. */
export const POSE = {
  wrist: new THREE.Vector3(-1.27, 0.765, 0.06),
  fingers: new THREE.Vector3(0.80, -0.36, 0.42),
  back: new THREE.Vector3(0.06, 0.66, 0.75),
  scale: 2.0,
  flex: [[0.10, 0.22, 0], [0.34, 0.46, 0.26], [0.46, 0.44, 0.26], [0.44, 0.42, 0.24], [0.34, 0.40, 0.22]],
  spread: [0.10, -0.02, 0.0, 0.0, -0.02],
  oppose: 0.5,
  bend: new THREE.Euler(0.30, 0.0, 0.16),
};

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(26, 1, 0.5, 30);
  readonly post: Post;
  readonly shared: Record<string, THREE.IUniform>;
  hands!: [Hand, Hand]; face!: Face; threads!: Threads;
  phase: Phase = 'intro';
  time = 0; private phaseT = 0;
  readonly pointer = new THREE.Vector2(0, 0); private ptr = new THREE.Vector2(0, 0); private ptrV = new THREE.Vector2();
  private lastPtr = new THREE.Vector2(); active = 0; private wantActive = 0;
  private lift = new Float32Array(N_THREADS); private liftV = new Float32Array(N_THREADS); private twitch = new Float32Array(N_THREADS);
  private neutral = new Float32Array(N_THREADS);
  private shadowRT: THREE.WebGLRenderTarget; private shadowF: THREE.WebGLRenderTarget; private shadowCam = new THREE.OrthographicCamera(-1.9, 1.9, 1.9, -1.9, 0.5, 9);
  private cuts: { i: number; at: number; s: number; kick: THREE.Vector3 }[] = [];
  private cueOpen = 0; private shake = 0; private blink = 4;
  private handOff = [new THREE.Vector3(), new THREE.Vector3()]; private handVel = [new THREE.Vector3(), new THREE.Vector3()];
  private scr = Array.from({ length: N_THREADS }, () => ({ ax: 0, ay: 0, bx: 0, by: 0, side: 0 }));
  hover = -1; aspect = 1; private view = { half: 1, top: 1, spread: 0, drop: 0 };
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  quality = 1; private ft = 16; private ftN = 0;
  events: StageEvents = { pluck() {}, snap() {}, tie() {}, phase() {} };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(0x000000, 0);
    const key = new THREE.Vector3(-0.55, 0.60, 0.66).normalize();
    this.shadowRT = new THREE.WebGLRenderTarget(2048, 2048, { depthTexture: new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.shadowF = this.shadowRT.clone();
    this.shadowF.depthTexture = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType);
    this.shared = {
      uThreadA: { value: Array.from({ length: N_THREADS }, () => new THREE.Vector3()) }, uThreadB: { value: Array.from({ length: N_THREADS }, () => new THREE.Vector3()) },
      uThreadOn: { value: new Array(N_THREADS).fill(0) }, uLight: { value: 0 }, uFree: { value: 0 }, uKeyDir: { value: key }, uFacePos: { value: new THREE.Vector3() },
      uShadow: { value: this.shadowRT.depthTexture }, uShadowF: { value: this.shadowF.depthTexture }, uShadowM: { value: new THREE.Matrix4() },
    };
    this.shadowCam.position.copy(key).multiplyScalar(4.5); this.shadowCam.lookAt(0, 0, 0); this.shadowCam.updateMatrixWorld(); this.shadowCam.updateProjectionMatrix();
    this.post = new Post(this.renderer);
    this.camera.position.set(0, 0, 4.9);
  }

  async load(onProgress: (p: number) => void) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const got = [0, 0];
    const get = (url: string, i: number) => loader.loadAsync(url, (e) => { got[i] = e.total ? e.loaded / e.total : 0.5; onProgress((got[0] + got[1]) / 2); });
    const base = import.meta.env.BASE_URL;
    const [h, f] = await Promise.all([get(base + 'models/hand.glb', 0), get(base + 'models/face.glb', 1)]);
    const coil = new THREE.ShaderMaterial({
      vertexShader: 'attribute vec2 uvw; attribute float dim; varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying float vDim; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uvw; vDim = dim; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: THREAD_FRAG, uniforms: this.shared, side: THREE.DoubleSide,
    });
    const depth = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: DEPTH_FRAG, side: THREE.DoubleSide });
    const parts = new Map<string, THREE.BufferGeometry>();
    h.scene.updateMatrixWorld(true); h.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) parts.set(m.name || m.parent!.name, unpack(m)); });
    let faceGeo: THREE.BufferGeometry | null = null;
    f.scene.updateMatrixWorld(true); f.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) faceGeo = unpack(m); });
    this.hands = [new Hand(parts, -1, this.shared, coil, depth), new Hand(parts, 1, this.shared, coil, depth)];
    this.face = new Face(faceGeo!, this.shared, coil);
    this.threads = new Threads(N_THREADS, this.hands[0].hooks.length * 2, this.shared);
    this.scene.add(this.hands[0].root, this.hands[1].root, this.face.group, this.threads.mesh);
    this.face.pos.set(0, -0.36, 0); this.resize();
    // neutral lengths, measured with the strings quiet
    this.poseHands(0, 0, true); this.face.step(0.016, 0); this.scene.updateMatrixWorld(true); this.ends();
    this.threads.list.forEach((t, i) => { this.neutral[i] = t.tip.distanceTo(t.anchor); t.rest = this.neutral[i]; });
    this.threads.reset();
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  resize() {
    const w = innerWidth, h = innerHeight; this.aspect = w / h;
    const dpr = clamp(devicePixelRatio || 1, 1.3, 1.75) * this.quality;
    this.renderer.setPixelRatio(1); const pw = Math.max(2, Math.round(w * dpr)), ph = Math.max(2, Math.round(h * dpr));
    this.renderer.setSize(pw, ph, false); this.post.size(pw, ph);
    // hold the composition: wide screens part the hands, narrow ones step back
    const a = this.aspect, z = a >= 1.25 ? 4.9 : 4.9 * Math.min(1.75, Math.pow(1.25 / a, 0.62));
    this.camera.aspect = a; this.camera.position.z = z; this.camera.updateProjectionMatrix();
    const top = Math.tan(THREE.MathUtils.degToRad(13)) * z;
    this.view = { half: top * a, top, spread: clamp((top * a - 1.78) * 0.62, a < 0.8 ? -0.02 : -0.06, 0.55), drop: a < 1.25 ? (top - 1.131) * 0.42 : 0 };
    if (this.threads) { this.threads.radius = 0.0031 * Math.max(1, z / 4.9 * 0.9) * (h < 700 ? 1.2 : 1); this.remeasure(); }
  }

  private remeasure() {
    const keep = this.lift.slice(); this.lift.fill(0);
    this.poseHands(0, 0, true); this.scene.updateMatrixWorld(true);
    this.threads.list.forEach((t, i) => { this.hands[i < 5 ? 0 : 1].tips[i % 5].getWorldPosition(va); vb.copy(this.face.anchors[i]); vb.y += -0.36; this.neutral[i] = va.distanceTo(vb); t.rest = this.neutral[i]; });
    this.lift.set(keep);
  }

  /** how much the strings are sounding, 0..1 */
  get energy() { return Math.min(1, this.threads.list.reduce((a, t) => a + t.amp, 0) * 14); }
  leave() { this.wantActive = 0; }
  move(x: number, y: number) { this.pointer.set(x * 2 - 1, 1 - y * 2); this.wantActive = 1; }

  private setPhase(p: Phase) { this.phase = p; this.phaseT = 0; this.events.phase(p); }

  /** Click or tap. On a thread: that thread. Anywhere else: all of them. */
  strike(x: number, y: number) {
    if (this.phase === 'intro' && this.time < 3.2) return;
    const nx = x * 2 - 1, ny = 1 - y * 2;
    if (this.phase === 'free') { if (this.phaseT > 1.2) this.tie(); return; }
    if (this.phase === 'tying') return;
    const near = this.nearest(nx, ny);
    const one = near.i >= 0 && near.d < 0.028;
    const push = (i: number, at: number, s: number) => this.cuts.push({ i, at, s, kick: va.set((this.scr[i].bx - this.scr[i].ax) > 0 ? -0.4 : 0.4, 0.1, 0.5).clone() });
    if (one) push(near.i, this.time, near.s);
    else this.release(nx, ny, push);
  }

  release(nx = 0, ny = 0, push = (i: number, at: number, s: number) => { this.cuts.push({ i, at, s, kick: new THREE.Vector3(0.3, 0.1, 0.5) }); }) {
    const order = this.threads.list.map((t, i) => ({ i, t, r: this.toSeg(i, nx, ny) })).filter((o) => o.t.cut < 0 && !this.cuts.some((c) => c.i === o.i)).sort((p, q) => p.r.d - q.r.d);
    order.forEach((o, k) => push(o.i, this.time + 0.02 + k * 0.055 + (k === order.length - 1 ? 0.34 : 0), clamp(o.r.s, 0.5, 0.76)));
  }

  toggle() { if (this.phase === 'free') this.tie(); else if (this.phase === 'held') this.release(0, 0.2); }

  private tie() { this.face.openT = 0; this.cueOpen = 0; this.setPhase('tying'); }

  private toSeg(i: number, nx: number, ny: number) {
    const s = this.scr[i], a = this.aspect, px = nx * a, py = ny, dx = s.bx - s.ax, dy = s.by - s.ay;
    const t = clamp(((px - s.ax) * dx + (py - s.ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return { s: t, d: Math.hypot(px - s.ax - dx * t, py - s.ay - dy * t), side: Math.sign(dx * (py - s.ay) - dy * (px - s.ax)) };
  }
  private nearest(nx: number, ny: number) {
    let best = { i: -1, d: 9, s: 0.5 };
    this.threads.list.forEach((t, i) => { if (t.cut >= 0) return; const r = this.toSeg(i, nx, ny); if (r.d < best.d) best = { i, d: r.d, s: r.s }; });
    return best;
  }

  private poseHands(dt: number, t: number, neutral = false) {
    const free = this.shared.uFree.value as number;
    this.hands?.forEach((h, k) => {
      const sg = k === 0 ? 1 : -1, right = k === 1;
      const intro = neutral ? 1 : ease((this.time - 0.5 - k * 0.25) / 2.6);
      // base frame
      va.copy(POSE.fingers); vb.copy(POSE.back);
      if (right) { va.add(vc.set(-0.10, 0.10, -0.06)); vb.add(vc.set(0.10, 0.02, 0.06)); }
      va.normalize(); vc.crossVectors(va, vb).normalize(); vb.crossVectors(vc, va).normalize();
      if (right) { // mirror the frame
        ma.makeBasis(vc.set(-vc.x, vc.y, vc.z).negate(), va.set(-va.x, va.y, va.z), vb.set(-vb.x, vb.y, vb.z));
      } else ma.makeBasis(vc, va, vb);
      h.root.quaternion.setFromRotationMatrix(ma);
      const s = POSE.scale * (right ? 0.97 : 1.08); h.root.scale.set(right ? -s : s, s, s);
      const off = this.handOff[k];
      if (!neutral) {
        const mx = this.ptr.x * this.active, my = this.ptr.y * this.active;
        const toward = clamp(mx * sg * -1, -1, 1);
        vc.set(mx * 0.055, my * 0.05 + toward * 0.045, 0.03 * toward);
        vc.x += Math.sin(t * 0.42 + k * 2.1) * 0.012; vc.y += Math.sin(t * 0.55 + k * 1.3) * 0.016;
        vc.y += free * 0.03; vc.x -= sg * free * 0.17; vc.z -= free * 0.06;
        if (this.phase === 'tying') { const u = smooth(this.phaseT, 0, 0.9) * (1 - smooth(this.phaseT, 1.2, 2.0)); vc.y -= u * 0.10; vc.x += sg * u * 0.05; }
        const st = this.reduced ? 12 : 20;
        for (let n = 0; n < 2; n++) { const hh = Math.min(dt, 0.033) / 2; vb.copy(vc).sub(off).multiplyScalar(st).addScaledVector(this.handVel[k], -6.2); this.handVel[k].addScaledVector(vb, hh); off.addScaledVector(this.handVel[k], hh); }
        qa.setFromEuler(new THREE.Euler(off.y * 0.35 + Math.sin(t * 0.5 + k) * 0.014, -off.x * 0.8 * 0.5, -off.x * 0.55 + sg * off.y * 0.42 + sg * free * -0.16));
        h.root.quaternion.premultiply(qa);
      }
      const w = POSE.wrist;
      h.root.position.set(sg * (w.x - this.view.spread), w.y + this.view.drop, w.z);
      if (right) h.root.position.add(va.set(0.03, 0.10, -0.08));
      if (!neutral) { h.root.position.add(off); h.root.position.x -= sg * (1 - intro) * 1.15; h.root.position.y += (1 - intro) * 0.75; }
      // fingers
      FINGERS.forEach((_, f) => {
        const i = k * 5 + f, up = neutral ? 0 : this.lift[i], b = POSE.flex[f], wob = right ? [0.04, -0.05, 0.03, 0.02, -0.06][f] : 0;
        const thumb = f === 0;
        const limp = neutral ? 0 : free;
        h.flex[f][0] = b[0] + wob - up * (thumb ? 0.26 : 0.46) + limp * [0.0, 0.16, 0.22, 0.25, 0.22][f];
        h.flex[f][1] = b[1] + wob - up * (thumb ? 0.30 : 0.36) + limp * 0.16;
        h.flex[f][2] = b[2] - up * 0.18 + limp * 0.08;
        for (let n = 0; n < 3; n++) h.flex[f][n] = Math.max(h.flex[f][n], -0.16) + (1 - intro) * 0.35 * (neutral ? 0 : 1);
        h.spread[f] = POSE.spread[f] + (f > 1 ? (f - 2) * 0.02 : 0) * up;
      });
      h.thumbOppose = POSE.oppose;
      h.wristBend.copy(POSE.bend); if (!neutral) h.wristBend.x += off.y * 0.5;
      h.pose();
    });
  }

  private ends() {
    this.threads.list.forEach((t, i) => {
      this.hands[i < 5 ? 0 : 1].tips[i % 5].getWorldPosition(t.tip);
      this.face.knots[i].getWorldPosition(t.anchor);
      const A = this.shared.uThreadA.value[i] as THREE.Vector3, B = this.shared.uThreadB.value[i] as THREE.Vector3;
      A.copy(t.tip); B.copy(t.anchor);
      va.copy(t.tip).project(this.camera); vb.copy(t.anchor).project(this.camera);
      const s = this.scr[i]; s.ax = va.x * this.aspect; s.ay = va.y; s.bx = vb.x * this.aspect; s.by = vb.y;
    });
  }

  tick(dt: number) {
    dt = Math.min(dt, 0.05); this.time += dt; this.phaseT += dt;
    const t = this.time, mot = this.reduced ? 0.4 : 1;
    this.ptr.lerp(this.pointer, 1 - Math.exp(-dt * 12));
    this.ptrV.copy(this.ptr).sub(this.lastPtr).divideScalar(Math.max(dt, 0.001));
    this.active += (this.wantActive - this.active) * (1 - Math.exp(-dt * 4));
    const L = this.shared;

    if (this.phase === 'intro' && t > 4.4) this.setPhase('held');

    // what each finger is asked to do
    const held = this.phase === 'held' || this.phase === 'intro' ? 1 : 0, g = new Float32Array(N_THREADS); let sum = 0;
    for (let i = 0; i < N_THREADS; i++) { const r = this.toSeg(i, this.ptr.x, this.ptr.y); g[i] = Math.exp(-((r.d / 0.21) ** 2)) * this.active; sum += g[i]; }
    for (let i = 0; i < N_THREADS; i++) {
      const own = g[i] / Math.max(1, sum * 0.55);
      const idle = Math.max(0, Math.sin(t * (0.43 + (i % 5) * 0.067) + i * 1.9)) ** 3 * 0.34 * (1 - 0.6 * Math.min(1, sum));
      const rest = -0.16 * Math.min(1, sum) * (1 - Math.min(1, own * 2));
      const want = held * (own * 1.05 + (idle + rest) * mot) + this.twitch[i];
      this.twitch[i] *= Math.exp(-dt * 7);
      this.liftV[i] += ((want - this.lift[i]) * 62 - this.liftV[i] * 11.5) * dt; this.lift[i] += this.liftV[i] * dt;
    }

    const freeT = this.phase === 'free' ? 1 : 0;
    L.uFree.value += (freeT - L.uFree.value) * (1 - Math.exp(-dt * (freeT ? 2.4 : 2.0)));
    this.poseHands(dt, t);
    this.scene.updateMatrixWorld(true);

    // tension
    const F = va.set(0, 0, 0).clone(), T = new THREE.Vector3(); let on = 0;
    qa.copy(this.face.group.quaternion).invert();
    this.threads.list.forEach((th, i) => {
      this.hands[i < 5 ? 0 : 1].tips[i % 5].getWorldPosition(th.tip);
      const base = vb.copy(this.face.anchors[i]).applyMatrix4(this.face.group.matrixWorld);
      const dir = vc.copy(th.tip).sub(base), d = dir.length(); dir.divideScalar(d);
      const whole = th.cut < 0 && th.grow >= 1;
      const ten = whole ? Math.max(0, d - this.neutral[i] + 0.030) : 0;
      th.rest = this.neutral[i] * 0.89;
      const m = 0.125 * (1 - Math.exp(-ten / 0.105)); if (whole) on++;
      this.face.target[i].copy(dir).applyQuaternion(qa).multiplyScalar(m);
      F.addScaledVector(dir, m); T.add(new THREE.Vector3().copy(base).sub(this.face.group.position).cross(dir.multiplyScalar(m)));
      const gr = t < 5 ? ease((t - 2.3 - (i % 5) * 0.11 - (i > 4 ? 0.07 : 0)) / 1.0) : 1; th.grow = Math.max(th.grow, gr > 0.995 ? 1 : gr);
      (L.uThreadOn.value as number[])[i] = th.cut < 0 ? th.grow : Math.max(0, 0.0 + th.heal * 0.5);
    });
    const free = L.uFree.value as number, holdK = on / N_THREADS;
    this.face.posT.set(F.x * 0.34 + Math.sin(t * 0.37) * 0.010 * mot, -0.36 + F.y * 0.20 * holdK + Math.sin(t * 0.61) * 0.010 * mot - (1 - holdK) * 0.045, F.z * 0.1 + free * 0.16);
    const gx = this.ptr.x * this.active, gy = this.ptr.y * this.active;
    this.face.rotT.set(T.x * 0.75 + (0.03 * Math.sin(t * 0.5)) * mot - free * (gy * 0.15 + 0.01) + (1 - holdK) * (1 - free) * 0.10, T.y * 0.9 + free * gx * 0.40 + holdK * gx * 0.05 + Math.sin(t * 0.33) * 0.025 * mot, T.z * 1.35 + (-0.02) * free + Math.sin(t * 0.29) * 0.012 * mot);
    if (on < 10 && this.phase !== 'free') this.face.rotT.z += (this.threads.list.slice(0, 5).filter((x) => x.cut >= 0).length - this.threads.list.slice(5).filter((x) => x.cut >= 0).length) * 0.016;
    this.face.gaze.set(gx * this.aspect * 1.3, gy * 1.2 - 0.1, 3.0);
    this.face.step(dt, on ? 150 : 110);
    this.scene.updateMatrixWorld(true); this.ends();

    // cuts come due
    this.cuts = this.cuts.filter((c) => {
      if (this.time < c.at) return true;
      if (this.threads.sever(c.i, c.s, this.time, c.kick)) {
        this.events.snap(c.i); this.twitch[c.i] += 0.9; this.liftV[c.i] += 5; this.shake = Math.min(1, this.shake + 0.25);
        const k = c.i < 5 ? 0 : 1; this.handVel[k].y += 0.16; this.handVel[k].x += k ? 0.05 : -0.05;
        this.hands[k].hooks.forEach((_, n) => { this.threads.strands[k * this.hands[0].hooks.length + n].amp += 0.004; });
      }
      return false;
    });
    if ((this.phase === 'held') && this.threads.list.every((x) => x.cut >= 0)) { this.setPhase('free'); this.cueOpen = this.time + 0.95; this.face.vel.y -= 0.30; this.face.rotV.x += 0.55; }
    if (this.cueOpen && this.time > this.cueOpen) { this.face.openT = 1; this.cueOpen = 0; this.blink = this.time + 3.2; }
    if (this.phase === 'free' && this.face.openT > 0 && this.time > this.blink) { this.face.openT = 0.02; setTimeout(() => { if (this.phase === 'free') this.face.openT = 1; }, 120); this.blink = this.time + 3 + Math.random() * 4; }
    this.face.eyeUniforms.forEach((u) => { u.uGlow.value += ((this.face.openT > 0.5 ? 1 : 0) - u.uGlow.value) * (1 - Math.exp(-dt * 1.6)); });

    // retying: all together when released, one at a time when only nicked
    this.threads.list.forEach((th, i) => {
      if (th.cut < 0) return;
      const start = this.phase === 'tying' ? this.phaseT > 0.45 + (i % 5) * 0.10 + (i > 4 ? 0.05 : 0) : this.phase === 'held' && this.time - th.cutAt > 3.6 && !this.cuts.length;
      if (start) th.heal = Math.min(1, th.heal + dt * 0.95);
      if (th.heal > 0.35 && (this.threads.gap(i) < 0.028 || th.heal >= 1)) { th.cut = -1; th.heal = 0; this.threads.pluck(i, 0.012, va.set(1, 0, 0), 0.5); this.events.tie(i); }
    });
    if (this.phase === 'tying' && this.threads.list.every((x) => x.cut < 0)) this.setPhase('held');

    // plucks: the cursor's path against every string
    if (this.time > 3.6) {
      const sp = Math.hypot(this.ptrV.x * this.aspect, this.ptrV.y);
      let hov = -1, hd = 0.032;
      this.threads.list.forEach((th, i) => {
        const r = this.toSeg(i, this.ptr.x, this.ptr.y), s = this.scr[i];
        if (th.cut < 0 && r.s > 0.02 && r.s < 0.98) {
          if (s.side && r.side && r.side !== s.side && r.d < 0.14 && sp > 0.12) {
            const dx = s.bx - s.ax, dy = s.by - s.ay, l = Math.hypot(dx, dy) || 1, vel = Math.min(1, sp / 4);
            const way = Math.sign(-dy * this.ptrV.x + dx * this.ptrV.y) || 1;
            this.threads.pluck(i, 0.008 + vel * 0.026, vc.set((-dy / l) * way, (dx / l) * way, 0), r.s);
            this.face.pullVel[i].addScaledVector(vb.copy(this.threads.list[i].tip).sub(this.threads.list[i].anchor).normalize(), 0.35 + vel * 0.9);
            this.liftV[i] += 1.2 + vel * 2.4; this.events.pluck(i, 0.25 + vel * 0.75);
          }
          if (r.d < hd) { hov = i; hd = r.d; }
        }
        s.side = r.d < 0.14 ? r.side : 0;
        th.hot += ((i === this.hover ? 1 : 0) - th.hot) * (1 - Math.exp(-dt * 14));
      });
      this.hover = this.phase === 'held' ? hov : -1;
    }
    this.lastPtr.copy(this.ptr);

    // strings above the hands
    let n = 0;
    this.hands.forEach((h, k) => h.hooks.forEach((o, j) => {
      const s = this.threads.strands[n++]; o.getWorldPosition(s.from);
      s.to.set(s.from.x + (k ? -1 : 1) * 0.06 + this.ptr.x * this.active * 0.10, this.view.top + 0.55, s.from.z - 0.25);
      s.grow = ease((t - 0.2 - j * 0.07) / 1.4);
    }));
    this.threads.faceMat = this.face.group.matrixWorld; this.threads.faceInv = (this.threads.faceInv ?? new THREE.Matrix4()).copy(this.face.group.matrixWorld).invert();
    this.threads.step(dt);

    const light = smooth(t, 0.15, 2.8);
    L.uLight.value = light * lerp(1, 1.06, free);
    (L.uFacePos.value as THREE.Vector3).copy(this.face.group.position);

    // camera: a held breath, a flinch when strings go
    this.shake *= Math.exp(-dt * 5);
    this.camera.position.x = this.ptr.x * this.active * 0.07 * mot + Math.sin(t * 61) * this.shake * 0.0045 * mot;
    this.camera.position.y = this.ptr.y * this.active * 0.035 * mot + Math.cos(t * 53) * this.shake * 0.0045 * mot;
    this.camera.lookAt(0, 0, 0); this.camera.updateMatrixWorld();

    this.render(t);
    this.adapt(dt);
  }

  private render(t: number) {
    this.threads.draw(this.camera.position);
    // shadow
    const all = [...this.hands[0].meshes, ...this.hands[1].meshes, ...this.face.meshes], mats = all.map((m) => m.material);
    all.forEach((m) => { m.material = m.userData.depth; });
    const hide = [this.threads.mesh, ...this.face.knots]; hide.forEach((o) => { o.visible = false; });
    const hm = [...this.hands[0].meshes, ...this.hands[1].meshes];
    this.renderer.setRenderTarget(this.shadowRT); this.renderer.clear(); this.face.group.visible = false; this.renderer.render(this.scene, this.shadowCam); this.face.group.visible = true;
    hm.forEach((m) => { m.visible = false; }); this.hands.forEach((h) => { h.root.visible = false; });
    this.renderer.setRenderTarget(this.shadowF); this.renderer.clear(); this.renderer.render(this.scene, this.shadowCam);
    hm.forEach((m) => { m.visible = true; }); this.hands.forEach((h) => { h.root.visible = true; });
    (this.shared.uShadowM.value as THREE.Matrix4).multiplyMatrices(this.shadowCam.projectionMatrix, this.shadowCam.matrixWorldInverse);
    all.forEach((m, i) => { m.material = mats[i]; }); hide.forEach((o) => { o.visible = true; });
    const u = this.post.mOut.uniforms; u.uT.value = t; u.uLight.value = this.shared.uLight.value; u.uFree.value = this.shared.uFree.value;
    (u.uGlow.value as THREE.Vector2).set(this.face.pos.x / (this.view.top * 2), (this.face.pos.y + 0.2) / (this.view.top * 2));
    this.post.render(this.scene, this.camera, this.camera.position.z - 0.12);
  }

  /** Drop resolution, never the animation. */
  private adapt(dt: number) {
    if (this.time < 5 || document.hidden) return;
    this.ft += (dt * 1000 - this.ft) * 0.06; this.ftN++;
    if (this.ftN < 70) return;
    if (this.ft > 20 && this.quality > 0.5) { this.quality = Math.max(0.5, this.quality * 0.85); this.ftN = 0; this.resize(); }
  }
}
