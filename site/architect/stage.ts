import * as THREE from 'three';
import { BACK_FRAG, CHIP_FRAG, CHIP_VERT, CHROME_HAND_FRAG, CHROME_VERT, DEPTH_FRAG, DUST_FRAG, DUST_VERT, HAND_DEPTH_VERT, HAND_VERT, MARBLE_HAND_FRAG, ROOM_FRAG, ROOM_VERT } from './glsl';
import chromeData from './chrome.json';
import { FINGERS, MARBLE_BONES, POSES, Rig, clonePose, loadHand, loadSmooth, mix, type Bones, type Pose } from './hand';
import rigData from './rig.json';
import { Drawing } from './drawing';
import { Post } from './post';
import { Sheet } from './sheet';
import { Study } from './study';
import { AXIS, CHROME, R, Sculpture, type Seat } from './sculpture';
import { Spring, clamp, damp, lerp, ss } from './util';

const FOV = 27;
const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1);

/** One of the two hands. It thinks as a left hand; the right one is its mirror. */
class Actor {
  readonly rig: Rig; readonly mesh: THREE.Mesh; readonly mat: THREE.ShaderMaterial; readonly depth: THREE.ShaderMaterial;
  readonly M = new THREE.Matrix4(); readonly pinch = new THREE.Vector3(); readonly palm = new THREE.Vector3();
  private U = new THREE.Vector3(); private Z = new THREE.Vector3(); private X = new THREE.Vector3(); private A = new THREE.Vector3(); private w = new THREE.Vector3(); private S = new THREE.Vector3();
  constructor(private full: THREE.BufferGeometry, private light: THREE.BufferGeometry, readonly side: -1 | 1, vert: string, frag: string, uniforms: Record<string, THREE.IUniform>, bones: Bones) {
    this.rig = new Rig(bones);
    this.mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { ...uniforms, uBones: { value: this.rig.bones }, uLod: { value: 0 }, uFade: { value: 1 } } });
    this.depth = new THREE.ShaderMaterial({ vertexShader: HAND_DEPTH_VERT, fragmentShader: DEPTH_FRAG, uniforms: { uBones: { value: this.rig.bones } }, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(full, this.mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.matrixWorldAutoUpdate = false;
  }
  /** the light mesh is all a mirror needs */
  lod(light: boolean) { this.mesh.geometry = light ? this.light : this.full; this.mat.uniforms.uLod.value = light ? 1 : 0; }
  /** Put a point of the hand at (tx,ty,tz): the fingertips, the pinch, or the hollow above the palm, by weight.
      aim: where the fingers point, on the screen. pitch: into it. roll: the turn of the wrist; 0 shows the back of the hand. */
  place(tx: number, ty: number, tz: number, aim: number, pitch: number, roll: number, s: number, wPinch: number, wHollow: number, hy: number, hollow: number) {
    const { rig, U, Z, X, A, w } = this, mir = this.side > 0;
    rig.solve();
    U.set(Math.cos(aim) * Math.cos(pitch), Math.sin(aim) * Math.cos(pitch), Math.sin(pitch));
    Z.set(0, 0, 1).addScaledVector(U, -U.z).normalize().applyAxisAngle(U, roll); X.crossVectors(U, Z);
    A.set(0, 0, 0); const wt = 1 - wPinch - wHollow;
    for (let f = 1; f < 5; f++) A.addScaledVector(rig.tipOf(f, w), wt * 0.25);
    A.addScaledVector(rig.tipOf(0, w), wPinch * 0.5).addScaledVector(rig.tipOf(1, w), wPinch * 0.25).addScaledVector(rig.tipOf(2, w), wPinch * 0.25).addScaledVector(rig.palm(0.045, hy, -hollow, w), wHollow);
    this.M.makeBasis(X, U, Z).scale(this.S.set(s, s, s)); A.applyMatrix4(this.M); this.M.setPosition((mir ? -tx : tx) - A.x, ty - A.y, tz - A.z);
    if (mir) this.M.premultiply(MIRROR);
    this.mesh.matrix.copy(this.M); this.mesh.matrixWorld.copy(this.M);
    this.pinch.copy(rig.tipOf(0, w)).multiplyScalar(0.5).addScaledVector(rig.tipOf(1, A), 0.25).addScaledVector(rig.tipOf(2, A), 0.25).applyMatrix4(this.M); rig.palm(0.045, 0.06, -0.02, this.palm).applyMatrix4(this.M);
  }
}

/** fingers are never quite still */
function breathe(p: Pose, t: number, ph: number, k: number) {
  FINGERS.forEach((f, i) => { const b = Math.sin(t * 0.62 + ph + i * 0.75) * 0.045 + Math.sin(t * 1.13 + ph * 2 + i * 1.9) * 0.018; p.flex[f][0] += b * k; p.flex[f][1] += b * k * 1.2; });
  p.wrist[0] += Math.sin(t * 0.5 + ph) * 0.02 * k;
}

export interface Events { progress(p: number, done: number, count: number): void; whole(w: boolean): void; seat(kind: number, speed: number, pan: number): void; leave(): void }

export class Stage {
  readonly r: THREE.WebGLRenderer; readonly cam = new THREE.PerspectiveCamera(FOV, 1, 0.3, 40); readonly scene = new THREE.Scene();
  work!: Sculpture; study!: Study; drawing!: Drawing; private sheet!: Sheet; hands!: [Actor, Actor]; private post: Post;
  private shadowRT: THREE.WebGLRenderTarget; private shadowCam = new THREE.OrthographicCamera(-1.3, 1.3, 1.3, -1.3, 0.5, 6);
  private cubeA: THREE.CubeCamera; private cubeB: THREE.CubeCamera; private u: Record<string, THREE.IUniform>;
  room!: THREE.ShaderMaterial; private back!: THREE.ShaderMaterial; private dust!: THREE.ShaderMaterial; private chips!: { mat: THREE.ShaderMaterial; geo: THREE.BufferGeometry; pos: Float32Array; life: Float32Array; vel: Float32Array; next: number };
  aspect = 1.6; private w = 1; private h = 1; private dpr = 1; private t = 0; private scale = 2.2; private gs = 1; private reach = 1.2;
  /** pointer, in screen half-heights from the middle */
  ptr = new THREE.Vector2(9, 9); private ptrS = new THREE.Vector2(); private last = new THREE.Vector2(9, 9); private vel = new THREE.Vector2(); over = false; hold = false; touched = false;
  private ph = new Spring(0, 34, 11.7); private pg = new Spring(0, 20, 8.95); private rel = new Spring(0, 26, 9); private pa = clonePose(POSES.rest);
  intro = 0; private started = false; private idle = 0; private flash = 0; private linger = 0; private frames = 0; private slow = 0; private q = 1;
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; on: Events = { progress() {}, whole() {}, seat() {}, leave() {} };
  /** for scripted captures: force how close the hand is */
  dbg: { p?: number } = {}; poses = POSES;
  /** Where the hands wait (0) and where they hold the work (1). aim: where the fingers point on the screen; pitch: into it; roll: the turn of the wrist. */
  cfg = {
    m: { x0: 0.62, y0: -0.40, z0: 0.12, aim0: 0.20, pitch0: -0.22, roll0: 0.45, aim1: 0.22, pitch1: -0.05, roll1: 1.25, dx: 0, dy: 0, dz: 0, hy: 0.30, gap: 0.085, wrist: 0 },
    c: { x0: 0.62, y0: 0.42, z0: 0.02, aim0: -0.26, pitch0: -0.22, roll0: -0.25, aim1: -0.50, pitch1: -0.10, roll1: -1.1, lift: 0.06, wrist: 0 },
  };

  constructor(readonly canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false }); this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    if (!this.r.capabilities.isWebGL2) throw new Error('WebGL 2 needed');
    this.post = new Post(this.r);
    this.shadowRT = new THREE.WebGLRenderTarget(2048, 2048, { depthTexture: new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType) }); this.shadowRT.depthTexture!.minFilter = this.shadowRT.depthTexture!.magFilter = THREE.NearestFilter;
    const cube = () => { const c = new THREE.CubeCamera(0.02, 40, new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })); c.layers.enable(2); return c; };
    this.cubeA = cube(); this.cubeB = cube(); this.cam.layers.enable(1);
    this.u = { uShadow: { value: this.shadowRT.depthTexture }, uShadowM: { value: new THREE.Matrix4() }, uKeyDir: { value: new THREE.Vector3(-0.30, 0.83, 0.47).normalize() }, uDepthSpan: { value: 5.5 }, uShadowSpan: { value: 2.6 }, uTime: { value: 0 }, uLight: { value: 0 }, uEnvSize: { value: 512 } };
  }

  async load(progress: (k: number) => void) {
    const B = './', L = new THREE.TextureLoader(), an = this.r.capabilities.getMaxAnisotropy(); let done = 0; const total = 8, tick = <T,>(p: Promise<T>) => p.then((x) => { progress(++done / total); return x; });
    const tex = (n: string) => tick(L.loadAsync(B + n)).then((t) => { t.anisotropy = an; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; });
    const [hand, far, chrome, chromeFar, nrm, misc, pano, paper] = await Promise.all([tick(loadHand(B + 'hand.bin', rigData.hand)), tick(loadHand(B + 'far.bin', rigData.far)), tick(loadSmooth(B + 'chrome.bin', chromeData.hand)), tick(loadSmooth(B + 'chrome_far.bin', chromeData.far)), tex('nrm.webp'), tex('misc.webp'), tex('studio.webp'), tex(innerWidth * devicePixelRatio < 1300 ? 'sheet-s.webp' : 'sheet.webp')]);
    pano.wrapS = THREE.RepeatWrapping; pano.generateMipmaps = false; pano.minFilter = THREE.LinearFilter; pano.colorSpace = THREE.NoColorSpace;
    const C = new THREE.Vector3();
    this.hands = [
      new Actor(hand, far, -1, HAND_VERT, MARBLE_HAND_FRAG, { ...this.u, uNrm: { value: nrm }, uMisc: { value: misc } }, MARBLE_BONES),
      new Actor(chrome, chromeFar, 1, CHROME_VERT, CHROME_HAND_FRAG, { ...this.u, uEnv: { value: this.cubeB.renderTarget.texture }, uEnvPos: { value: C } }, chromeData as unknown as Bones),
    ];
    this.work = new Sculpture({ ...this.u, uEnv: { value: this.cubeA.renderTarget.texture } });
    this.work.onSeat = (s) => this.seat(s); this.work.onLeave = () => this.on.leave(); this.work.onWhole = (w) => { if (w) this.flash = 1; this.on.whole(w); };
    this.scene.add(this.hands[0].mesh, this.hands[1].mesh, ...this.work.pieces.map((p) => p.mesh));
    this.drawing = new Drawing(this.work, [
      { mesh: this.hands[0].mesh, geo: hand, bones: this.hands[0].rig.bones, smooth: false, tex: { uNrm: { value: nrm }, uMisc: { value: misc } } },
      { mesh: this.hands[1].mesh, geo: chrome, bones: this.hands[1].rig.bones, smooth: true, tex: {} },
    ], this.u);
    this.study = new Study(this.work, this.drawing, this.reduced); this.sheet = new Sheet(paper, this.drawing.target.texture);
    // the wall behind, which only the camera sees; and the room, which only mirrors see
    const flat = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }';
    this.back = new THREE.ShaderMaterial({ vertexShader: flat, fragmentShader: BACK_FRAG, depthTest: false, depthWrite: false, uniforms: { uC: { value: new THREE.Vector2() }, uAspect: { value: 1.6 }, uP: { value: 0 }, uWhole: { value: 0 }, uTime: this.u.uTime, uRad: { value: R }, uPx: { value: 0.002 }, uIntro: { value: 0 }, uLight: this.u.uLight } });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.back); wall.frustumCulled = false; wall.renderOrder = -10; wall.layers.set(1);
    const room = new THREE.Mesh(new THREE.IcosahedronGeometry(30, 3), new THREE.ShaderMaterial({ vertexShader: ROOM_VERT, fragmentShader: ROOM_FRAG, uniforms: { uPano: { value: pano }, uLight: this.u.uLight, uTurn: { value: 0.11 }, uGain: { value: 1.8 }, uHot: { value: 6 }, uSat: { value: 0.5 }, uLift: { value: 0.11 } }, side: THREE.BackSide, depthWrite: false })); this.room = room.material as THREE.ShaderMaterial; room.layers.set(2); room.frustumCulled = false;
    // dust in the light
    const N = 150, dp = new Float32Array(N * 3), ds = new Float32Array(N * 4); let sd = 5; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let i = 0; i < N; i++) { dp.set([(rnd() - 0.5) * 4.6, (rnd() - 0.5) * 2.6, (rnd() - 0.4) * 2.6], i * 3); ds.set([rnd(), rnd(), rnd(), rnd()], i * 4); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('seed', new THREE.BufferAttribute(ds, 4));
    this.dust = new THREE.ShaderMaterial({ vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, uniforms: { uTime: this.u.uTime, uPxH: { value: 1000 }, uLight: this.u.uLight }, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    const motes = new THREE.Points(dg, this.dust); motes.frustumCulled = false; motes.layers.set(1);
    // what flies off a joint
    const K = 260, cg = new THREE.BufferGeometry(), cp = new Float32Array(K * 3), cl = new Float32Array(K * 4).fill(-1);
    cg.setAttribute('position', new THREE.BufferAttribute(cp, 3)); cg.setAttribute('life', new THREE.BufferAttribute(cl, 4));
    const cm = new THREE.ShaderMaterial({ vertexShader: CHIP_VERT, fragmentShader: CHIP_FRAG, uniforms: { uPxH: { value: 1000 }, uTint: { value: new THREE.Vector3(1, 0.92, 0.82) } }, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    const chips = new THREE.Points(cg, cm); chips.frustumCulled = false; chips.layers.set(1); this.chips = { mat: cm, geo: cg, pos: cp, life: cl, vel: new Float32Array(K * 3), next: 0 };
    this.scene.add(wall, room, motes, chips);
    const k = this.u.uKeyDir.value as THREE.Vector3, sc = this.shadowCam; sc.position.copy(this.work.centre).addScaledVector(k, 3); sc.lookAt(this.work.centre); sc.updateMatrixWorld(); sc.updateProjectionMatrix();
    (this.u.uShadowM.value as THREE.Matrix4).multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse);
    this.resize();
  }

  resize() {
    this.w = innerWidth; this.h = innerHeight; const a = (this.aspect = this.w / this.h); this.dpr = Math.min(devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(3.6e6 / (this.w * this.h)))) * this.q;
    this.r.setPixelRatio(this.dpr); this.r.setSize(this.w, this.h, false); const W = Math.round(this.w * this.dpr), H = Math.round(this.h * this.dpr);
    this.post.size(W, H); this.sheet.size(W, H, this.dpr); this.drawing.size(W, H, this.dpr); this.study.resize(this.w, this.h); this.cam.aspect = a; this.cam.updateProjectionMatrix();
    this.scale = 2.0 * clamp(a / 1.55, 0.56, 1.14); this.gs = clamp(a / 1.2, 0.62, 1); this.reach = clamp(0.78 * a, 0.55, 1.25);
    if (this.work) this.work.scale = this.gs;
    this.back.uniforms.uAspect.value = a; this.back.uniforms.uPx.value = 2 / this.h; this.dust.uniforms.uPxH.value = H; this.chips.mat.uniforms.uPxH.value = H;
  }
  move(px: number, py: number) { this.ptr.set((px / this.w * 2 - 1) * this.aspect, 1 - (py / this.h) * 2); if (!this.over) this.last.copy(this.ptr); this.over = true; this.touched = true; this.idle = 0; }
  leave() { this.over = false; }
  start() { this.started = true; }
  idleReset() { this.idle = 0; }
  onFrame: (dt: number) => void = () => {};
  /** A touch on the finished sphere: it opens its drawing. Returns false if it was not on the sphere. */
  strike(anywhere = false) {
    const C = this.work.centre, on = Math.hypot(this.ptr.x - C.x, this.ptr.y - C.y) < R * this.gs * 1.75; if (this.study.active || !this.work.whole || (!on && !anywhere)) return false;
    this.v.copy(C).project(this.cam); const x = this.v.x * this.aspect, y = this.v.y; this.study.open(on ? this.ptr.x : x, on ? this.ptr.y : y); this.work.pulse = 1; this.flash = 0.8; this.hold = false; return true;
  }

  private seat(s: Seat) {
    this.on.seat(s.piece.kind, s.speed, clamp(s.world.x / this.aspect, -1, 1));
    const c = this.chips, n = s.piece.kind === CHROME ? 5 : 14, K = c.life.length / 4;
    for (let i = 0; i < n; i++) {
      const j = (c.next = (c.next + 1) % K), r = () => Math.random() - 0.5;
      c.pos.set([s.world.x + r() * R * 0.5, s.world.y + r() * R * 0.5, s.world.z + r() * R * 0.5 + 0.05], j * 3);
      c.vel.set([r() * 0.5 + s.dir.x * 0.25, r() * 0.5 + s.dir.y * 0.25 + 0.05, r() * 0.4 + 0.1], j * 3);
      c.life.set([0, 0.0030 + Math.random() * 0.006, (0.25 + Math.random() * 0.5) * s.speed, 0.7 + Math.random() * 0.9], j * 4);
    }
  }

  private K = new THREE.Vector3(); private ax = new THREE.Vector3(); private carry = new THREE.Vector3(); private v = new THREE.Vector3();
  frame(dt: number) {
    const Q = this.study; Q.step(dt, this.cam, this.gs);
    this.t += dt; const t = this.t, a = this.aspect, S = this.work, C = S.centre, s = this.scale, gs = this.gs;
    this.intro = damp(this.intro, this.started ? 1 : 0, 1.05, dt); const I = this.intro, n = ss(0.7, 1.4, a);
    // ---- the visitor
    if (this.over) { this.vel.x = damp(this.vel.x, (this.ptr.x - this.last.x) / dt, 14, dt); this.vel.y = damp(this.vel.y, (this.ptr.y - this.last.y) / dt, 14, dt); this.last.copy(this.ptr); } else this.vel.multiplyScalar(Math.exp(-6 * dt));
    this.ptrS.x = damp(this.ptrS.x, this.over ? this.ptr.x : 0, 4, dt); this.ptrS.y = damp(this.ptrS.y, this.over ? this.ptr.y : 0, 4, dt);
    let want = 0;
    if (this.over) want = Math.pow(1 - ss(R * gs * 0.9, this.reach, Math.hypot(this.ptr.x - C.x, this.ptr.y - C.y)), 1.2);
    if (this.hold) want = 1;
    // unasked, when nobody is there: the hands do it themselves, hold it a while, and let it go
    this.idle += dt;
    if (!this.reduced && !this.hold && I > 0.97) { const k = this.touched ? (this.idle > 10 ? (this.idle - 10) % 17 : -1) : (this.idle - 2.4) % 17; if (k > 0) want = Math.max(want, ss(0, 2.4, k) * (1 - ss(6.0, 8.0, k))); }
    if (this.dbg.p !== undefined) want = this.dbg.p;
    if (Q.active) { want = Q.hands ? 1 : 0; this.idle = 0; this.linger = 1.8; } else if (this.linger > 0) { this.linger -= dt; want = 1; }   // back from the drawing, they hold on for a moment
    want *= ss(0.55, 0.9, I);
    const p = clamp(this.ph.to(want, dt)), g = clamp(this.pg.to(p, dt)), rel = clamp(this.rel.to(S.whole ? 1 : 0, dt));
    const out = (1 - ss(0, 1, I)) * 1.5 + 0.21 * Q.grow, calm = this.reduced ? 0.3 : 1, px = (this.ptrS.x / a) * (1 - Q.flat), py = this.ptrS.y * (1 - Q.flat);

    // The hands lead with the gesture (the turn of the wrist, the fingers) and arrive with the work: p is quick, g is the work itself.
    // ---- marble: comes up from the lower left and turns its palm to the sky under the work
    const [m, c] = this.hands, M = this.cfg.m, Cc = this.cfg.c, er = ss(0, 0.85, p), em = ss(0.16, 0.98, g);
    mix(m.rig.pose, POSES.rest, POSES.cradle, er, (f) => clamp(er * 1.3 - 0.07 * f)); breathe(m.rig.pose, t, 0, (1 - 0.55 * em) * calm); m.rig.pose.wrist[0] += M.wrist * er;
    m.place(
      lerp(-(M.x0 + 0.20 * (1 - n)) * a - out + px * 0.05 + Math.sin(t * 0.43) * 0.010 * calm, C.x + M.dx * gs, em),
      lerp(M.y0 - 0.24 * (1 - n) + py * 0.05 + Math.sin(t * 0.55) * 0.014 * calm - out * 0.2, C.y + M.dy * gs - 0.012 * rel + Math.sin(t * 0.6) * 0.004, em),
      lerp(M.z0, M.dz, em) + Math.sin(em * Math.PI) * 0.10,
      lerp(lerp(0.85, M.aim0, n), lerp(0.98, M.aim1, n), er) + Math.sin(t * 0.37) * 0.012 * calm,
      lerp(M.pitch0, M.pitch1, er),
      lerp(M.roll0, M.roll1, er) + Math.sin(t * 0.4) * 0.02 * calm,
      s, 0, em, M.hy, (R * gs + M.gap) / s);

    // ---- chrome: comes down from the upper right, takes the keystone in its fingertips and sets it
    const eo = ss(0, 0.80, p), ec = ss(0.05, 0.78, g), pin = ss(0.12, 0.58, p), key = S.key, x = Math.pow(clamp((key.a - 0.46) / 0.54), 1.9);
    mix(this.pa, POSES.rest, POSES.pinch, pin, (f) => clamp(pin * 1.25 - 0.06 * f)); mix(c.rig.pose, this.pa, POSES.open, rel * 0.42); breathe(c.rig.pose, t, 2.1, (1 - 0.7 * pin * (1 - rel)) * calm); c.rig.pose.wrist[0] += Cc.wrist * eo;
    this.ax.copy(AXIS).transformDirection(S.group);
    this.K.copy(key.c).addScaledVector(AXIS, key.slide * (1 - 0.86 * x)).applyMatrix4(S.group).addScaledVector(this.ax, (Cc.lift + 0.085 * rel) * gs);
    c.place(
      lerp((Cc.x0 + 0.20 * (1 - n)) * a + out + px * 0.05 + Math.sin(t * 0.47 + 2) * 0.010 * calm, this.K.x + 0.02 * rel, ec),
      lerp(Cc.y0 + 0.22 * (1 - n) + py * 0.05 + Math.sin(t * 0.51 + 2) * 0.014 * calm + out * 0.2 + 0.15 * Q.grow, this.K.y + 0.012 * rel, ec),
      lerp(Cc.z0, this.K.z, ec) + Math.sin(ec * Math.PI) * 0.06,
      lerp(lerp(-0.90, Cc.aim0, n), lerp(-1.02, Cc.aim1, n), eo) + Math.sin(t * 0.33 + 1) * 0.012 * calm,
      lerp(Cc.pitch0, Cc.pitch1, eo),
      lerp(Cc.roll0, Cc.roll1, eo) + Math.sin(t * 0.41 + 2) * 0.02 * calm,
      s, pin * ec, 0, 0, 0);

    // ---- the work
    if (this.over && I > 0.9 && !Q.active) S.brush(this.ptr.x, this.ptr.y, clamp(this.vel.x, -3, 3), clamp(this.vel.y, -3, 3), dt);
    this.carry.copy(c.pinch).addScaledVector(this.ax, -Cc.lift * gs);
    S.update(dt, t, Q.active ? 1 : g, this.carry, ss(0.30, 0.66, g), this.reduced);
    this.on.progress(Q.active ? 1 : g, S.done, S.count);
    const ch = this.chips;
    for (let i = 0, K = ch.life.length / 4; i < K; i++) { const k = ch.life[i * 4]; if (k < 0) continue; const nk = k + dt / ch.life[i * 4 + 3]; ch.life[i * 4] = nk > 1 ? -1 : nk; for (let j = 0; j < 3; j++) { ch.vel[i * 3 + j] *= Math.exp(-2.6 * dt); ch.pos[i * 3 + j] += ch.vel[i * 3 + j] * dt; } ch.vel[i * 3 + 1] -= 0.16 * dt; }
    ch.geo.attributes.position.needsUpdate = true; ch.geo.attributes.life.needsUpdate = true;

    // ---- camera: drifts with the visitor, leans in as the work closes
    // and as the drawing is made it walks backwards while the lens grows longer, until nothing has any perspective left
    const cam = this.cam, half = Math.tan((FOV * Math.PI) / 360), tan = lerp(half, 0.030, Q.flat), dist = 1 / tan; if (Q.active || cam.fov !== FOV) { cam.fov = Q.flat > 0 ? (Math.atan(tan) * 360) / Math.PI : FOV; cam.near = Math.max(0.3, dist - 5); cam.far = Math.max(40, dist + 10); cam.updateProjectionMatrix(); }
    cam.position.set(px * 0.10 * calm, py * 0.06 * calm, dist - 0.22 * ss(0.1, 1, g) * (1 - Q.flat)); cam.lookAt(px * 0.03, py * 0.02, 0); cam.updateMatrixWorld(); this.post.mDof.uniforms.uAperture.value = 1.5 * (1 - Q.flat);
    Q.after(cam);
    this.flash *= Math.exp(-2.4 * dt);
    const u = this.u, b = this.back.uniforms; u.uTime.value = t; u.uLight.value = ss(0.02, 0.8, I);
    this.v.copy(C).project(cam); (b.uC.value as THREE.Vector2).set(this.v.x * a, this.v.y); b.uRad.value = lerp(R * gs, Q.size, Q.grow) * dist / (cam.position.z - C.z); b.uP.value = g; b.uWhole.value = S.heal; b.uIntro.value = ss(0.05, 0.9, I);
    (c.mat.uniforms.uEnvPos.value as THREE.Vector3).copy(c.palm);
    this.draw(); this.onFrame(dt);
    if (++this.frames > 50) { this.slow = damp(this.slow, dt > 0.024 ? 1 : 0, 1.2, dt); if (this.slow > 0.75 && this.q > 0.6) { this.q -= 0.15; this.slow = 0; this.frames = 10; this.resize(); } }
  }

  private draw() {
    const r = this.r, [m, c] = this.hands, P = this.work.pieces, f = this.frames, Q = this.study, paper = Q.active && Q.front > 0.0001, glass = Q.lens.z > 0.004, real = !paper || !Q.done || glass, hands = !Q.active || Q.fade > 0.01;
    m.mesh.visible = c.mesh.visible = hands; for (const p of P) p.mesh.visible = p.vis > 0.5;
    if (real) {
      // the key's shadow; a sphere that is being unrolled has none
      m.mesh.material = m.depth; c.mesh.material = c.depth; for (const p of P) { p.mesh.material = p.depth; p.mesh.visible = p.vis > 0.5 && Q.bend > 0.99; }
      r.setRenderTarget(this.shadowRT); r.render(this.scene, this.shadowCam);
      m.mesh.material = m.mat; c.mesh.material = c.mat; for (const p of P) { p.mesh.material = p.mat; p.mesh.visible = p.vis > 0.5; }
      // what the mirrors see, turn and turn about: the work sees the hands, the chrome hand sees the work
      m.lod(true); c.lod(true);
      if (f < 2 || f % 2 === 0) { for (const p of P) p.mesh.visible = false; this.cubeA.position.copy(this.work.centre); this.cubeA.update(r, this.scene); for (const p of P) p.mesh.visible = p.vis > 0.5; }
      if ((f < 2 || f % 2 === 1) && hands) { c.mesh.visible = false; this.cubeB.position.copy(c.palm); this.cubeB.update(r, this.scene); c.mesh.visible = hands; }
      m.lod(false); c.lod(false);
      // under the glass only what the glass covers
      const T = this.post.main; T.scissorTest = paper && Q.done;
      if (T.scissorTest) { const k = T.height / 2, rad = Q.lens.z * k + 8, x = (Q.lens.x + this.aspect) * k, y = (Q.lens.y + 1) * k; T.scissor.set(Math.max(0, x - rad), Math.max(0, y - rad), rad * 2, rad * 2); }
      r.setRenderTarget(T); r.render(this.scene, this.cam); T.scissorTest = false;
      this.post.finish(this.cam, this.cam.position.z - 0.02, this.t, this.flash, paper ? this.sheet.real : null);
    }
    if (!paper) return;
    this.drawing.render(r, this.cam, hands);
    const u = this.sheet.mat.uniforms; u.uTime.value = this.t; u.uFront.value = Q.front; u.uBurn.value = Q.burn; (u.uO.value as THREE.Vector2).copy(Q.origin); (u.uC.value as THREE.Vector2).copy(Q.mid); (u.uLens.value as THREE.Vector3).copy(Q.lens);
    u.uRing.value = lerp(R * this.gs, Q.size, Q.grow) * lerp(1.42, 1.30, Q.grow); u.uCross.value = (1 - 0.9 * ss(0.1, 0.9, Q.s01)) * (1 - Q.focusK); u.uDraw.value = Q.draw; u.uQuiet.value = 1 - ss(0.0, 0.85, Q.bend);
    this.sheet.render(r);
  }
}
