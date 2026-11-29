import * as THREE from 'three';
import { DEPTH_FRAG, DEPTH_HAND_VERT, HAND_FRAG, HAND_VERT, SHEET_DEPTH_FRAG, SHEET_FRAG, SHEET_VERT } from './glsl';
import { POSES, Rig, clonePose, loadHand, mix } from './hand';
import rigData from './rig.json';
import { NV, Sheet } from './sheet';
import { Bits, Threads } from './threads';
import { Post } from './post';
import { Print } from './print';
import { World } from './world';
import type { Sound } from './sound';

const FOV = 28, DIST = 1 / Math.tan((FOV * Math.PI) / 360);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

/** A critically or under-damped follower. */
class Spring {
  v = 0; constructor(public x = 0, public k = 120, public c = 20) {}
  to(t: number, dt: number) { const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((t - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; }
}

/** One of the two hands. All its thinking is done as if it were the left one; the right is a mirror. */
class Actor {
  readonly rig = new Rig(); readonly mesh: THREE.Mesh; readonly depth: THREE.ShaderMaterial; readonly mat: THREE.ShaderMaterial;
  x = new Spring(0, 130, 21); y = new Spring(0, 130, 21); z = new Spring(0.5, 110, 19); private pa = clonePose(POSES.reach); private pb = clonePose(POSES.reach);
  grab = 0; hook = 0; press = 0; strain = 0; tips: THREE.Vector3[] = []; blobs: THREE.Vector4[] = Array.from({ length: 12 }, () => new THREE.Vector4());
  lean = 0;
  constructor(geo: THREE.BufferGeometry, readonly side: -1 | 1, shared: Record<string, THREE.IUniform>, tex: Record<string, THREE.Texture>) {
    this.mat = new THREE.ShaderMaterial({ vertexShader: HAND_VERT, fragmentShader: HAND_FRAG, uniforms: { ...shared, uBones: { value: this.rig.bones }, uNrm: { value: tex.nrm }, uCrk: { value: tex.crk }, uMisc: { value: tex.misc } } });
    this.depth = new THREE.ShaderMaterial({ vertexShader: DEPTH_HAND_VERT, fragmentShader: DEPTH_FRAG, uniforms: { uBones: { value: this.rig.bones } }, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.matrixWorldAutoUpdate = false;
    for (let i = 0; i < 5; i++) this.tips.push(new THREE.Vector3());
  }
  private M = new THREE.Matrix4(); private A = new THREE.Vector3(); private t = new THREE.Vector3(); private w = new THREE.Vector3(); private U = new THREE.Vector3(); private Z = new THREE.Vector3(); private X = new THREE.Vector3();
  /** tx,ty,tz: where the fingers should be. */
  place(tx: number, ty: number, tz: number, s: number, aspect: number, roll: number, time: number) {
    const { rig, U, Z, X, A, t } = this, sg = this.side, h = this.hook, pr = this.press;
    // posture: relaxed -> pressing -> hooked -> straining, each finger slightly on its own clock
    const lag = (k: number) => (f: number) => clamp(k * 1.35 - 0.09 * (f === 0 ? 1.5 : f - 1));
    mix(this.pa, POSES.reach, POSES.press, pr, lag(pr)); mix(this.pb, this.pa, POSES.hook, h, lag(h)); mix(rig.pose, this.pb, POSES.strain, this.strain);
    const ph = sg > 0 ? 2.1 : 0, live = 1 - 0.75 * h;
    (['thumb', 'index', 'middle', 'ring', 'pinky'] as const).forEach((f, i) => { const b = Math.sin(time * 0.62 + ph + i * 0.75) * 0.05 + Math.sin(time * 1.13 + ph * 2 + i * 1.9) * 0.02; rig.pose.flex[f][0] += b * live + this.lean * (0.06 + 0.03 * i); rig.pose.flex[f][1] += b * live * 1.2 + this.lean * 0.10; const q = this.strain * Math.sin(time * 47 + i * 2.3 + ph) * 0.010; rig.pose.flex[f][1] += q; });
    const E = t.set(-aspect - 1.25, sg < 0 ? -1.22 : 1.02, 1.12); U.set(tx, ty, tz).sub(E).normalize();
    const ang = Math.atan2(U.y, U.x); rig.pose.wrist[2] += -ang * (0.30 + 0.35 * h); rig.pose.wrist[0] += Math.sin(time * 0.5 + ph) * 0.02 + 0.10 * this.strain;
    rig.solve();
    Z.set(0, 0, 1).addScaledVector(U, -U.z).normalize(); Z.applyAxisAngle(U, roll); X.crossVectors(U, Z);
    A.set(0, 0, 0); for (let f = 1; f < 5; f++) { rig.joint(f, 3, this.w); A.addScaledVector(this.w, (1 - h) * 0.25); rig.joint(f, 1, this.w); A.addScaledVector(this.w, h * 0.125); rig.joint(f, 2, this.w); A.addScaledVector(this.w, h * 0.125); }
    this.M.makeBasis(X, U, Z); this.M.scale(new THREE.Vector3(s, s, s)); A.applyMatrix4(this.M); this.M.setPosition(tx - A.x, ty - A.y, tz - A.z);
    if (sg > 0) this.M.premultiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    this.mesh.matrix.copy(this.M); this.mesh.matrixWorld.copy(this.M);
    let n = 0; for (let f = 0; f < 5; f++) { rig.joint(f, 3, this.tips[f]).applyMatrix4(this.M); for (let k = 1; k < 4; k += 2) { rig.joint(f, k, this.w); if (k === 3) { rig.joint(f, 2, A); this.w.lerp(A, 0.3); } this.w.applyMatrix4(this.M); this.blobs[n++].set(this.w.x, this.w.y, this.w.z, (f === 0 ? 0.036 : 0.031) * s); } }
    this.blobs[n++].set(...new THREE.Vector3(0.0, 0.05, 0.0).applyMatrix4(rig.bones[1]).applyMatrix4(this.M).toArray(), 0.105 * s); this.blobs[n++].set(...new THREE.Vector3(0.1, 0.02, 0.0).applyMatrix4(rig.bones[1]).applyMatrix4(this.M).toArray(), 0.1 * s);
  }
}

export type State = 'rest' | 'held' | 'open' | 'opening' | 'closing';

export class Stage {
  readonly r: THREE.WebGLRenderer; readonly cam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 20); readonly scene = new THREE.Scene();
  readonly sheet = new Sheet(); private sheetMesh: THREE.Mesh[] = []; private sheetDepth: THREE.ShaderMaterial[] = [];
  hands!: [Actor, Actor]; private threads!: Threads; private bits!: Bits; private post = new Post(); private print!: Print; world!: World;
  private shadowRT: THREE.WebGLRenderTarget; private shadowCam = new THREE.OrthographicCamera(); private u: Record<string, THREE.IUniform>;
  aspect = 1.6; private w = 1; private h = 1; private dpr = 1; private t = 0; private scale = 2.3;
  state: State = 'rest'; intro = 0; private introOn = false;
  /** pointer in scene units on the sheet */
  ptr = new THREE.Vector2(0, 0); private ptrS = new THREE.Vector2(); down = false; private p0 = new THREE.Vector2(); private dir = 1; private d = 0; 
  contact = new Spring(0, 95, 17); G = new Spring(0, 130, 17); private dUp = 0; private dDn = 0; private tear = 0; private strain = 0; private life = 0; private front = 0; private scar = 0; private heldT = 0; private shake = 0; private night = 0; private nextJump = [0, 0]; private dragged = false; private span = [0, 1]; private base = 0; private tore = false; private tease = 0; private idle = 0; private slow = 0; private frames = 0; private q = 1; private rested = 99;
  onState: (s: State) => void = () => {}; reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; hover = 0; debug: { roll?: number[] } = {};

  constructor(readonly canvas: HTMLCanvasElement, readonly sound: Sound) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false }); this.r.autoClear = false; this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.shadowRT = new THREE.WebGLRenderTarget(2048, 2048, { depthTexture: new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType) }); this.shadowRT.depthTexture!.minFilter = this.shadowRT.depthTexture!.magFilter = THREE.NearestFilter;
    const c = (r: number, g: number, b: number) => new THREE.Vector3(r, g, b);
    this.u = { uShadow: { value: this.shadowRT.depthTexture }, uShadowM: { value: new THREE.Matrix4() }, uKeyDir: { value: c(-0.60, 0.60, 0.58).normalize() }, uKeyCol: { value: c(1, 1, 1) }, uDay: { value: 1 }, uTexel: { value: 1 / 2048 }, uDepthSpan: { value: 1 }, uShadowSpan: { value: 1 },
      uSlit: { value: [c(0, -1, 0), c(0.01, -1, 0), c(0.01, 1, 0), c(0, 1, 0)] }, uSlitCol: { value: c(0, 0, 0) }, uTime: { value: 0 }, uFront: { value: 0 }, uPulse: { value: 0 }, uFlash: { value: 0 }, uGlowA: { value: c(0.16, 0.20, 2.0) }, uGlowB: { value: c(0.62, 0.20, 1.9) },
      uSheetCol: { value: c(0.755, 0.705, 0.625) }, uInk: { value: c(0.0125, 0.0105, 0.0095) }, uAspect: { value: 1.6 }, uScar: { value: 0 }, uPrintPx: { value: new THREE.Vector2(1, 1) }, uBlob: { value: Array.from({ length: 24 }, () => new THREE.Vector4(0, 0, 9, 0.01)) } };
  }

  async load(progress: (k: number) => void) {
    const B = './', L = new THREE.TextureLoader(), an = this.r.capabilities.getMaxAnisotropy(); let done = 0; const total = 9, tick = <T,>(p: Promise<T>) => p.then((x) => { progress(++done / total); return x; });
    const tex = (n: string, wrap?: THREE.Wrapping) => tick(L.loadAsync(B + n)).then((t) => { t.anisotropy = an; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; if (wrap) t.wrapS = t.wrapT = wrap; return t; });
    const [hand, far, na, nb, ca, cb, misc, paper, torn] = await Promise.all([tick(loadHand(B + 'hand.bin', rigData.hand)), tick(loadHand(B + 'far.bin', rigData.far)), tex('nrm_a.webp'), tex('nrm_b.webp'), tex('crk_a.webp'), tex('crk_b.webp'), tex('misc.webp'), tex('paper.webp', THREE.RepeatWrapping), tex('torn.webp')]);
    torn.wrapS = THREE.ClampToEdgeWrapping; torn.wrapT = THREE.ClampToEdgeWrapping; torn.needsUpdate = true;
    this.print = new Print(an); Object.assign(this.u, { uPaper: { value: paper }, uPrint: { value: this.print.texture }, uTorn: { value: torn } });
    this.hands = [new Actor(hand, -1, this.u, { nrm: na, crk: ca, misc }), new Actor(hand, 1, this.u, { nrm: nb, crk: cb, misc })];
    for (let s = 0; s < 2; s++) {
      const un = { ...this.u, uSide: { value: s ? 1 : -1 }, uSeed: { value: 0 } };
      const m = new THREE.ShaderMaterial({ vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG, uniforms: un, side: THREE.DoubleSide, alphaToCoverage: true });
      const d = new THREE.ShaderMaterial({ vertexShader: SHEET_VERT, fragmentShader: SHEET_DEPTH_FRAG, uniforms: un, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(this.sheet.geo[s], m); mesh.frustumCulled = false; mesh.renderOrder = 2; this.sheetMesh.push(mesh); this.sheetDepth.push(d); this.scene.add(mesh);
    }
    this.threads = new Threads(this.u); this.bits = new Bits(this.u); this.scene.add(this.hands[0].mesh, this.hands[1].mesh, this.threads.mesh, this.bits.mesh);
    this.world = new World(far, hand, { nrm: nb, crk: ca, misc });
    this.resize(); this.relayout(0, 0);
  }

  private relayout(x: number, y: number) { this.sheet.layout(this.aspect, x, y); this.world.setSeam(this.sheet.seam, this.sheet.seamX); this.sheetMesh.forEach((m) => ((m.material as THREE.ShaderMaterial).uniforms.uSeed.value = (this.sheet.seed * 0.137) % 1)); this.threads?.arm(); }

  resize() {
    this.w = innerWidth; this.h = innerHeight; this.aspect = this.w / this.h; this.dpr = Math.min(devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(3.5e6 / (this.w * this.h)))) * this.q;
    this.r.setPixelRatio(this.dpr); this.r.setSize(this.w, this.h, false); const W = Math.round(this.w * this.dpr), H = Math.round(this.h * this.dpr);
    this.post.setSize(W, H); this.world.setSize(W, H, this.dpr); this.cam.aspect = this.aspect; this.cam.updateProjectionMatrix();
    this.scale = 2.25 * clamp(this.aspect / 1.55, 0.60, 1.12); this.u.uAspect.value = this.aspect;
    const k = this.u.uKeyDir.value as THREE.Vector3, span = Math.max(this.aspect + 1.0, 1.9), sc = this.shadowCam; sc.left = -span; sc.right = span; sc.top = span * 0.9; sc.bottom = -span * 0.9; sc.near = 0.5; sc.far = 8; sc.position.copy(k).multiplyScalar(4); sc.up.set(0, 1, 0); sc.lookAt(0, 0, 0); sc.updateProjectionMatrix(); sc.updateMatrixWorld();
    (this.u.uShadowM.value as THREE.Matrix4).multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse); this.u.uDepthSpan.value = 7.5; this.u.uShadowSpan.value = span * 2;
    if (this.state === 'rest' && this.G.x < 0.001) this.relayout(this.sheet.seamX, this.sheet.yc);
    else if (this.state === 'open') { this.relayout(clamp(this.sheet.seamX, -this.aspect * 0.3, this.aspect * 0.3), this.sheet.yc); this.G.x = this.gmax(); this.G.v = 0; this.sheet.shift(this.gmax()); }
    this.reprint();
  }
  reprint() { if (this.print) this.u.uPrintPx.value = this.print.set(this.w, this.h, Math.min(devicePixelRatio || 1, 2)); }
  toScene(px: number, py: number, out: THREE.Vector2) { return out.set((px / this.w * 2 - 1) * this.aspect, 1 - (py / this.h) * 2); }
  private set(s: State) { if (this.state !== s) { this.state = s; this.onState(s); } }
  private gmax() { return this.aspect + 0.95 * this.scale * 0.5 + 0.1; }

  press(px: number, py: number) {
    this.toScene(px, py, this.ptr); this.p0.copy(this.ptr); this.d = 0; this.dragged = false; this.heldT = 0;
    this.idle = -1e9; this.tease = 0; this.auto = 0; this.base = 0;
    if (this.state === 'closing') { this.base = this.G.x; this.set('held'); this.down = true; }
    else if (this.state === 'rest' || this.state === 'held') {
      if (this.G.x < 0.004 && this.sheet.up + this.sheet.down < 0.001 && this.rested > 0.35) { const lx = this.aspect * 0.30; this.relayout(clamp(this.ptr.x, -lx, lx), clamp(this.ptr.y, -0.34, 0.34)); this.scar = 0; }
      this.set('held'); this.down = true;
    } else if (this.state === 'open') { this.down = true; this.world.touch(px / this.w * 2 - 1, 1 - py / this.h * 2); }
  }
  move(px: number, py: number) { this.toScene(px, py, this.ptr); if (!this.down) return; const dx = this.ptr.x - this.p0.x; if (Math.abs(dx) > 0.02) { if (!this.dragged) this.dir = Math.sign(dx); this.dragged = true; } this.d = Math.abs(dx); if (this.state === 'held' && Math.sign(dx) !== this.dir && this.d > 0.12 && this.G.x < 0.05) this.dir = Math.sign(dx); }
  release() {
    if (!this.down) return; this.down = false;
    if (this.state === 'held') { if (this.G.x > Math.min(0.40, this.aspect * 0.3)) this.set('opening'); else this.set('closing'); }
    else if (this.state === 'open') { if (this.d > this.aspect * 0.28) this.set('closing'); }
  }
  /** for keyboards, buttons and reduced motion */
  open() { if (this.state !== 'rest') return; this.idle = -1e9; this.base = 0; if (this.rested > 0.35) this.relayout(0.04 * this.aspect, 0.02); this.contact.x = Math.max(this.contact.x, 0.02); this.auto = 0.0001; this.set('held'); }
  auto = 0;
  close() { if (this.state === 'open') this.set('closing'); }
  start() { this.introOn = true; }

  frame(dt: number) {
    this.t += dt; const t = this.t, a = this.aspect, gm = this.gmax(), S = this.sheet; this.intro = damp(this.intro, this.introOn ? 1 : 0, 1.5, dt);
    this.ptrS.x = damp(this.ptrS.x, this.ptr.x, 5, dt); this.ptrS.y = damp(this.ptrS.y, this.ptr.y, 5, dt);
    // ---- what the pull asks for
    if (this.auto > 0) { this.auto += dt; if (this.auto > 0.5) { this.d = ss(0.5, 2.1, this.auto) * a * 0.75; this.dir = 1; this.heldT = 1; if (this.auto > 1.9) { this.auto = 0; this.set('opening'); } } }
    // once, unasked: the hands try the paper, so you know that you can
    if (this.state === 'rest' && this.introOn) { this.idle += dt; if (this.idle > 5.5) { this.idle = -1e9; this.tease = 0.0001; this.d = 0; this.relayout(0, 0.02); this.set('held'); } }
    if (this.tease > 0) { this.tease += dt; this.d = 0.135 * ss(0.7, 1.5, this.tease); if (this.tease > 1.9) { this.tease = 0; this.d = 0; this.set('closing'); } }
    let gT = 0; const engaged = this.state !== 'rest';
    if (this.state === 'held') { const k = ss(0.55, 0.96, this.contact.x), d0 = 0.15; gT = this.base > 0.03 ? this.base + this.d * 1.02 : (this.d < d0 ? this.d * 0.24 : d0 * 0.24 + (this.d - d0) * 1.02) * k; if (gT > a * 0.80) { this.set('opening'); this.down = false; } }
    else if (this.state === 'opening') { gT = gm; if (this.G.x > gm * 0.985) { this.set('open'); } }
    else if (this.state === 'open') gT = this.down ? gm - clamp(this.d - 0.03, 0, 9) * (gm / (a * 1.1)) : gm;
    else if (this.state === 'closing') gT = 0;

    const soft = this.state === 'opening' ? 9 : this.state === 'closing' ? 14 : this.state === 'open' ? 40 : 135; this.G.k = damp(this.G.k, soft, 8, dt); this.G.c = this.state === 'held' ? 15.5 : 2 * Math.sqrt(this.G.k) * 1.02;
    const g0 = this.G.x; this.G.to(gT, dt); if (this.G.x < 0) { this.G.x = 0; this.G.v = Math.max(0, this.G.v); } const G = this.G.x, gv = (G - g0) / Math.max(dt, 1e-3);
    this.contact.to(engaged ? 1 : 0, dt); const c = clamp(this.contact.x);
    if (this.state === 'closing' && G < 0.006) { this.heldT += dt; if (this.heldT > 0.4) { S.up = S.down = 0; if (this.tore) this.scar = 1; this.tore = false; this.set('rest'); } } else if (this.state === 'closing') this.heldT = 0;
    this.rested = this.state === 'rest' && G < 0.004 ? this.rested + dt : 0;
    // ---- the tear follows the pull in fits and starts
    const want = G > 0.055 ? 0.20 + (G - 0.055) * 2.9 : 0, vmax = 4.6 * dt; let ran = 0;
    for (let k = 0; k < 2; k++) {
      const cur = k ? this.dDn : this.dUp, w = want * (k ? 0.96 : 1.06);
      let nx = cur; if (w > cur + this.nextJump[k] || w > 1.6) nx = Math.min(w, cur + vmax); if (nx >= w - 1e-4 && nx > cur) this.nextJump[k] = 0.015 + Math.random() * Math.random() * 0.15; if (w < cur - 0.02) nx = Math.max(w, cur - vmax * (this.state === 'closing' ? 2.5 : 1));
      if (nx > cur) ran += nx - cur; if (k) this.dDn = nx; else this.dUp = nx;
    }
    if (this.dUp > 0.05) this.tore = true;
    S.up = this.dUp; S.down = this.dDn; this.tear = damp(this.tear, (ran / Math.max(dt, 1e-3)) / 9, 22, dt);
    const tension = this.state === 'held' ? clamp(this.d / 0.15) * c : 0, torn = ss(0.05, 0.3, G);
    this.strain = damp(this.strain, Math.max(tension * (1 - torn) * 0.9, torn * (this.state === 'open' ? 0 : 0.62) * (1 - ss(0.5 * a, a, G))), 7, dt);
    this.front = damp(this.front, Math.max(this.strain * 0.30, ss(0.02, a * 0.75, G) * 1.75), this.state === 'closing' ? 2.2 : 3.0, dt);
    this.scar = damp(this.scar, 0, 0.42, dt); this.shake = damp(this.shake, 0, 9, dt);
    // ---- hands
    const P = { x: S.seamX, y: S.yc }, s = this.scale, hk = ss(0.012, 0.085, G) * ss(0.5, 0.9, c), narrow = ss(0.95, 0.6, a);
    const dv = ss(a * 0.42, gm, G);
    for (let i = 0; i < 2; i++) {
      const A = this.hands[i], sg = A.side, lead = (this.state === 'held' || this.state === 'opening') && sg === this.dir ? 1 : 0.88;
      const gx = G * lead, hy = (sg < 0 ? -0.175 : 0.175) * s / 2.25;
      const seam = S.seamAt(P.y + hy);
      // resting place
      const nx = (this.ptrS.x / a) , ny = this.ptrS.y, toward = clamp(1 - Math.abs(this.ptrS.x - sg * a * 0.5) / a);
      const rx = -(a * (0.385 + 0.02 * narrow)) - (1 - this.intro) * 1.5 + (sg < 0 ? nx : -nx) * 0.045 + toward * 0.05 + Math.sin(t * 0.43 + sg) * 0.010;
      const ry = sg < 0 ? -0.56 + 0.11 * narrow + ny * 0.05 + Math.sin(t * 0.55) * 0.014 - (1 - this.intro) * 0.3 : 0.47 + 0.10 * narrow + ny * 0.05 + Math.sin(t * 0.51 + 2) * 0.014 + (1 - this.intro) * 0.3;
      const rz = 0.30 + Math.sin(t * 0.47 + sg * 1.3) * 0.018 + ny * 0.02 * sg;
      // working place, at the seam
      const mir = sg < 0 ? 1 : -1, lift = 0.16 * ss(0.04, 0.6, G) + 0.10 * ss(0.5 * a, a, G);
      const wx = mir * seam - gx - 0.055 * (1 - hk) * s / 2.25 + 0.030 * hk * s / 2.25 , wy = P.y + hy + (sg < 0 ? -1 : 1) * 0.10 * ss(0.1, 1.2, G), wz = 0.062 * s / 2.25 * (1 - hk) + hk * 0.010 + lift;
      const cc = ss(0, 1, c), arc = Math.sin(cc * Math.PI) * 0.10, tr = this.strain * 0.0022;
      const X = rx + (wx - rx) * cc, Y = ry + (wy - ry) * cc, Z = rz + (wz - rz) * ss(0.25, 1, c) + arc;
      A.hook = hk; A.press = ss(0.35, 1, c); A.strain = this.strain; A.lean = damp(A.lean, this.hover * toward * (1 - c), 4, dt);
      const k = engaged ? 1 : 0; void k; A.x.to(X, dt); A.y.to(Y, dt); A.z.to(Z, dt);
      const f = 0.82 * cc + 0; A.x.x = A.x.x + (X - A.x.x) * f; A.y.x = A.y.x + (Y - A.y.x) * f; A.z.x = A.z.x + (Z - A.z.x) * f;
      const roll = (this.debug.roll ? this.debug.roll[i] : (sg < 0 ? 0.30 : -0.34)) * (1 - 0.15 * cc) + Math.sin(t * 0.4 + sg) * 0.02;
      A.place(A.x.x + Math.sin(t * 53 + sg) * tr, A.y.x + Math.sin(t * 61 + sg * 2) * tr, A.z.x, s, a, roll, t);
      for (let b = 0; b < 12; b++) (this.u.uBlob.value as THREE.Vector4[])[i * 12 + b].copy(A.blobs[b]);
      // ---- what it has hold of
      const g = S.grips[i]; S.take(i, seam, P.y + hy, 0.30 * s / 2.25, 0.36 * s / 2.25);
      g.w = ss(0.82, 0.98, c) * ss(0.0, 0.02, G + tension * 0.02) * (this.state === 'rest' ? 0 : 1);
      const tilt = new THREE.Euler(0, mir * 0.30 * hk * ss(0.02, 0.4, G), -mir * 0.10 * ss(0.1, 1, G) * (sg < 0 ? 1 : -1));
      g.m.makeRotationFromEuler(tilt); g.m.setPosition(seam - mir * gx, wy, lift - 0.012 * hk);
      S.slide[i] = -mir * Math.pow(gx, 1.05) * (0.60 + 0.34 * ss(0.3, 1.4, G));
    }
    S.pokes.length = 0; if (c > 0.4 && hk < 0.9) for (const A of this.hands) for (let f = 0; f < 5; f++) { const p = A.tips[f]; S.pokes.push({ x: p.x, y: p.y, z: p.z, r: 0.034 * s }); }
    S.wind = this.tear * 2 + Math.abs(gv) * 0.3;
    if (!(this.state === 'open' && !this.down && G > gm * 0.98)) S.update(dt); else S.newlyBroken.length = 0;
    for (const j of S.newlyBroken) { const v = new THREE.Vector3(); S.edgePoint(0, j, v); for (let k = 0; k < 2; k++) this.bits.spawn(v.x + (Math.random() - 0.5) * 0.03, v.y, v.z + 0.02, 0.45 + this.tear * 0.6); this.shake = Math.min(1, this.shake + 0.10); }
    if (this.strain > 0.5 && Math.random() < this.strain * 0.16) { const A = this.hands[Math.random() < 0.5 ? 0 : 1], p = A.blobs[(Math.random() * 10) | 0]; this.bits.spawn(p.x, p.y - p.w * 0.8, p.z, 0.12, 0.6); }
    this.threads.update(S, dt, t); this.bits.update(dt); if (this.threads.snaps) this.shake = Math.min(1, this.shake + this.threads.snaps * 0.012);
    // ---- light
    const open = ss(0.03, a * 0.8, G); this.night = damp(this.night, ss(a * 0.15, gm * 0.85, G), 5, dt); this.life = damp(this.life, 0.25 + 0.75 * ss(0.0, 0.6, G), 4, dt);
    const day = 1 - 0.62 * ss(0.05, a * 0.9, G); this.u.uDay.value = day; (this.u.uKeyCol.value as THREE.Vector3).set(1.36, 1.215, 1.01).multiplyScalar(1 - 0.60 * ss(0.05, a * 0.9, G));
    let xl = 9, xr = -9, y0 = 0, y1 = 0, n = 0; const v = new THREE.Vector3(); for (let j = 0; j < NV; j++) if (S.gap[j] > 0.004) { S.edgePoint(0, j, v); xl = Math.min(xl, v.x); S.edgePoint(1, j, v); xr = Math.max(xr, v.x); if (!n++) y0 = S.rowY(j); y1 = S.rowY(j); }
    if (!n || xr < xl) { xl = P.x; xr = P.x + 0.001; y0 = P.y - 0.01; y1 = P.y + 0.01; } const kx = DIST / Math.max(0.6, this.cam.position.z) / a; this.span[0] = clamp((xl - 0.16 - this.cam.position.x) * kx * 0.5 + 0.5 - 0.02); this.span[1] = clamp((xr + 0.16 - this.cam.position.x) * kx * 0.5 + 0.5 + 0.02); if (dv > 0.02) { this.span[0] = 0; this.span[1] = 1; }
    const in_ = (xr - xl) * 0.10, sl = this.u.uSlit.value as THREE.Vector3[], yy0 = y0 * 0.85 + P.y * 0.15, yy1 = y1 * 0.85 + P.y * 0.15, zz = -0.035;
    sl[0].set(xl + in_, yy0, zz); sl[1].set(xr - in_, yy0, zz); sl[2].set(xr - in_, yy1, zz); sl[3].set(xl + in_, yy1, zz);
    (this.u.uSlitCol.value as THREE.Vector3).set(0.30, 0.27, 1.45).multiplyScalar((n ? 1.9 : 0) * (1 - 0.35 * open) * (1 + 0.10 * Math.sin(t * 2.3)));
    this.u.uTime.value = t; this.u.uFront.value = this.front; this.u.uPulse.value = clamp(this.front * 1.4) * (0.85 + 0.15 * Math.sin(t * 3.1)) ; this.u.uFlash.value = this.tear * 0.8; this.u.uScar.value = this.scar * this.scar;
    const pan = clamp(P.x / a, -1, 1); this.sound.frame(this.tear + Math.min(0.5, this.threads.snaps * 0.02), this.strain, open, pan);
    // ---- camera
    const px = this.ptrS.x / a, py = this.ptrS.y, cam = this.cam; cam.position.set(px * 0.10 * (1 - c * 0.5) + P.x * dv * 0.5, py * 0.06 * (1 - c * 0.5), DIST - 0.10 * this.strain - 0.14 * ss(0.05, 0.8, G) - 1.1 * dv); cam.lookAt(cam.position.x * 0.35, cam.position.y * 0.35, 0);
    cam.updateMatrixWorld();
    const sh = this.reduced ? 0 : this.shake * 0.0016; (this.post.mix.uniforms.uShake.value as THREE.Vector2).set((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    this.draw(dt, dv, n > 0 || G > 0.02, px, py);
    // ---- keep it smooth
    if (++this.frames > 40) { this.slow = damp(this.slow, dt > 0.024 ? 1 : 0, 1.2, dt); if (this.slow > 0.75 && this.q > 0.6) { this.q -= 0.15; this.slow = 0; this.frames = 0; this.resize(); } }
  }

  private draw(dt: number, dive: number, world: boolean, px: number, py: number) {
    const r = this.r, gone = this.G.x > this.gmax() * 0.975;
    if (world) this.world.render(r, this.t, dt, dive, this.life, px, py, this.state === 'open' && this.down ? 1 : 0, gone ? 0 : this.span[0], gone ? 1 : this.span[1]);
    if (!gone) {
      r.setRenderTarget(this.shadowRT); r.clear(); const keep = this.sheetMesh.map((m) => m.material); this.sheetMesh.forEach((m, i) => (m.material = this.sheetDepth[i])); const hk = this.hands.map((h) => h.mesh.material); this.hands.forEach((h) => (h.mesh.material = h.depth)); const tv = this.threads.mesh.visible; this.threads.mesh.visible = this.bits.mesh.visible = false;
      r.render(this.scene, this.shadowCam); this.sheetMesh.forEach((m, i) => (m.material = keep[i])); this.hands.forEach((h, i) => (h.mesh.material = hk[i])); this.threads.mesh.visible = tv; this.bits.mesh.visible = true;
    }
    r.setRenderTarget(this.post.target); r.clear();
    this.post.background(r, this.world.target.texture, this.world.rays.texture, world ? 1 : 0);
    if (!gone) r.render(this.scene, this.cam);
    this.post.finish(r, this.t, this.night);
  }
}
