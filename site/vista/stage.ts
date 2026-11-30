// Draws the page: the mountain with the goggle standing on it, the white room, and where everything is for every scroll position.
import * as THREE from 'three';
import { LENSES, PARTS } from './data';
import { loadStill, Reel, still } from './film';
import { BACK, QUAD, TRAIL, VEIL, VEIL_VERT } from './glsl';
import { CORE, Goggle } from './goggle';
import { Post } from './post';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
class Spring { v = 0; constructor(public x = 0, public k = 60, public d = 13) {} to(t: number, dt: number) { const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((t - this.x) * this.k - this.v * this.d) * h; this.x += this.v * h; } return this.x; } }

/** x, y: where the goggle sits, in screen widths and heights from the centre (y up). size: its width in px. */
interface Pose { x: number; y: number; size: number; yaw: number; pitch: number; roll: number }
interface Box { top: number; h: number }
const mixPose = (a: Pose, b: Pose, k: number): Pose => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), size: Math.exp(lerp(Math.log(a.size), Math.log(b.size), k)), yaw: lerp(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k), roll: lerp(a.roll, b.roll, k) });
/** Width of the goggle in its own units. */
const WIDE = 1.8;

/** Soft light for the frame and strap: the basin before the sun reaches it, or the boxes of the white room. */
function surround(r: THREE.WebGLRenderer, room: boolean) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { k: { value: room ? 1 : 0 } },
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 d; uniform float k; void main(){ float y=d.y; vec3 a=mix(vec3(.3,.34,.44),mix(vec3(.5,.5,.54),vec3(.2,.27,.42),smoothstep(.0,.7,y)),smoothstep(-.15,.05,y)); vec3 b=mix(vec3(.46,.47,.5),vec3(.8,.81,.84),smoothstep(-.7,.9,y)); gl_FragColor=vec4(mix(a,b,k),1.); }' })));
  const panel = (w: number, h: number, p: [number, number, number], c: [number, number, number], soft = 0.4) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Vector3(...c) }, s: { value: soft } },
      vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; uniform vec3 c; uniform float s; void main(){ vec2 a=smoothstep(vec2(1.),vec2(1.-s),abs(v)); gl_FragColor=vec4(c*a.x*a.y,1.); }' }));
    m.position.set(...p); m.lookAt(0, 0, 0); s.add(m);
  };
  if (room) { panel(18, 9, [-3, 12, 7], [3.4, 3.4, 3.4]); panel(4, 14, [13, 3, 4], [2.6, 2.5, 2.4]); panel(4, 12, [-13, 1, 0], [1.5, 1.6, 1.8]); panel(16, 5, [0, -10, 6], [0.5, 0.5, 0.5]); panel(10, 6, [0, 4, -13], [1.6, 1.6, 1.7]); }
  // sky overhead, the bright horizon behind, snow underneath, and a little of the open basin in front
  else { panel(24, 10, [0, 13, 3], [0.9, 1.05, 1.4]); panel(26, 3.2, [2, 1.2, -13], [1.9, 1.6, 1.5], 0.6); panel(20, 6, [0, -10, 4], [0.75, 0.82, 1.05]); panel(12, 8, [-4, 4, 13], [0.45, 0.5, 0.62]); panel(3, 9, [13, 3, -4], [1.1, 0.95, 0.9]); }
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, 0.02).texture; g.dispose();
  s.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  return t;
}

export class Stage {
  readonly r: THREE.WebGLRenderer; private post: Post; private reel: Reel;
  private cam = new THREE.PerspectiveCamera(20, 1, 0.1, 400); private dist = 1 / Math.tan((10 * Math.PI) / 180);
  private mountain = new THREE.Scene(); private studio = new THREE.Scene();
  /** a stands on the mountain, b lives in the white room, and the other two lenses join it at the end. */
  private a: Goggle; private b: Goggle; private side: Goggle[];
  private world: Record<string, THREE.IUniform>; private back: THREE.ShaderMaterial; private veil: THREE.ShaderMaterial; private trailMat: THREE.ShaderMaterial;
  private trail = [0, 1].map(() => new THREE.WebGLRenderTarget(320, 192, { type: THREE.HalfFloatType, depthBuffer: false })); private flip = 0; private owner: Goggle | null = null;
  private ray = new THREE.Raycaster(); private ndc = new THREE.Vector2(); private last = new THREE.Vector2(0.5, 0.5); private was = false; private uv = new THREE.Vector2(); private aspect = 16 / 9;
  w = 1; h = 1; dpr = 1; time = 0; box: Record<'hero' | 'one' | 'parts' | 'lenses' | 'out', Box> = {} as never;
  /** Set by the page. */
  scroll = 0; pointer = { x: 0, y: 0, in: 0, moved: false, n: 0 }; intro = 0; calm = false; touch = false; held = false; debug: Pose | null = null;
  /** Read by the page. fly: 0 on the mountain, 1 in the room. seeing: how open the lens is. onLens: the hand is on the lens on the mountain.
      lift: how far the lens is off its magnets. finale: the three are lined up. hot: which of the three is under the hand. */
  fly = 0; seeing = 0; onLens = false; dark = false; lift = 0; finale = 0; hot = -1; lens = 0;
  private mx = new Spring(0, 30, 9); private my = new Spring(0, 30, 9); private hover = new Spring(0, 70, 14); private snap = new Spring(0, 150, 13); private pop = { lift: 0, flash: 0 }; private em = [0, 1, 2].map((i) => new Spring(i ? 0 : 1, 70, 13));
  private slow = 0; private m = new THREE.Vector3(); private m2 = new THREE.Vector3(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private room = new THREE.Color(1, 1, 1); private swapT = -1; private armed = -1;

  constructor(canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.r.autoClear = false; this.r.toneMapping = THREE.NoToneMapping; this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.setClearColor(0xdfe5ec, 1);
    this.post = new Post(this.r); this.reel = new Reel(this.r, innerWidth < 700 ? 12 : 18);
    const blank = still(null);
    this.world = { uA: { value: blank }, uB: { value: blank }, uStill: { value: blank }, uMix: { value: 0 }, uStrip: { value: 0.75 }, uMoving: { value: 0 }, uStillK: { value: 1 }, uFit: { value: new THREE.Vector3(1, 0, 0) }, uTime: { value: 0 }, uPush: { value: 0 }, uFog: { value: 0.02 }, uFlat: { value: 1 },
      uCover: { value: new THREE.Vector4(1, 1, 0.5, 0.5) }, uPar: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(1, 1) }, uRoomTint: { value: new THREE.Color(1, 1, 1) } };
    const mk = (f: string, u: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, ...o });
    this.back = mk(BACK, { ...this.world, uWhite: { value: 0 }, uShade: { value: 1 }, uSee: { value: new THREE.Vector4() }, uFoot: { value: new THREE.Vector4(0.5, 0.6, 0.3, 0) }, uSpill: { value: new THREE.Vector3() } });
    this.veil = mk(VEIL, { ...this.world, uVeil: { value: 0 }, uAir: { value: 0 } }, { vertexShader: VEIL_VERT, transparent: true, depthTest: true, depthFunc: THREE.GreaterDepth });
    this.trailMat = mk(TRAIL, { uPrev: { value: null }, uFrom: { value: new THREE.Vector2() }, uTo: { value: new THREE.Vector2() }, uPaint: { value: 0 }, uGrow: { value: 0 }, uDry: { value: 0 }, uTime: { value: 0 }, uSize: { value: 0.12 } });
    this.a = new Goggle(this.world, true); this.b = new Goggle(this.world, false); this.side = [new Goggle(this.world, false), new Goggle(this.world, false)];
    this.cam.position.z = this.dist;
    this.mountain.environment = surround(this.r, false); this.mountain.add(this.a.group); this.studio.environment = surround(this.r, true); this.studio.add(this.b.group, this.side[0].group, this.side[1].group);
    const sky = new THREE.DirectionalLight(0xbfd0ff, 0.5); sky.position.set(-1, 5, 2); this.mountain.add(sky);
    const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-2.5, 4, 3.5); this.studio.add(key);
    this.setLens(0, true);
  }

  async load(base: string) {
    const small = Math.min(innerWidth, innerHeight) * Math.min(devicePixelRatio, 2) < 900;
    const pic = await loadStill(`${base}still-${small ? 1440 : 2560}.webp`), img = pic.image as unknown as ImageBitmap;
    this.aspect = img.width / (img.height * 0.75); this.world.uStill.value = this.world.uA.value = this.world.uB.value = pic; this.resize();
    await this.r.compileAsync(this.mountain, this.cam); await this.r.compileAsync(this.studio, this.cam);
    // the flight arrives behind the still
    if (Reel.ok() && !this.calm) this.reel.load(`${base}fly-${small ? 720 : 1080}.film`).then(() => { const f = this.reel.clip?.fit; if (f) this.world.uFit.value.set(...f); }).catch((e) => console.warn(e));
  }

  resize() {
    this.w = innerWidth; this.h = innerHeight; const cap = this.w < 800 ? 2 : 1.75; this.dpr = Math.min(devicePixelRatio, cap) * (this.slow > 1 ? 0.6 : this.slow ? 0.78 : 1);
    this.r.setPixelRatio(this.dpr); this.r.setSize(this.w, this.h, false); const W = Math.round(this.w * this.dpr), H = Math.round(this.h * this.dpr); this.post.setSize(W, H);
    this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix(); this.world.uRes.value.set(W, H);
    // the picture covers the screen, with a little spare for relief
    const a = this.w / this.h, sx = Math.min(1, a / this.aspect) * 0.97, sy = Math.min(1, this.aspect / a) * 0.97; this.world.uCover.value.set(sx, sy, 0.5, 0.5 - (0.97 - sy) * 0.1);
    const q = (s: string): Box => { const e = document.querySelector<HTMLElement>(s)!, b = e.getBoundingClientRect(); return { top: b.top + scrollY, h: b.height }; };
    this.box = { hero: q('.hero'), one: q('.one'), parts: q('.parts'), lenses: q('.lenses'), out: q('.out') };
  }
  get tall() { return this.w / this.h < 0.8; }

  /** Changes the lens. In the lens section it lifts off its magnets, changes, and drops back; in the line-up the choice just moves. */
  setLens(i: number, now = false) {
    const from = this.lens; this.lens = i; const l = LENSES[i];
    this.back.uniforms.uSee.value.set(...l.see); this.room.set(l.ui).lerp(new THREE.Color(1, 1, 1), 0.9);
    if (now || this.calm || this.finale > 0.5) { this.dress(); if (now) this.world.uRoomTint.value.copy(this.room); return; }
    if (from !== i) this.swapT = 0;
  }
  private others() { return [0, 1, 2].filter((i) => i !== this.lens); }
  private dress() { const l = LENSES[this.lens]; this.a.dress(l); this.b.dress(l); this.others().forEach((i, k) => this.side[k].dress(LENSES[i])); }
  /** The goggle that carries lens i in the line-up. */
  private wearing(i: number) { return i === this.lens ? this.b : this.side[this.others().indexOf(i)]; }

  /** The goggle on the mountain, and how it comes to the eye. */
  private poseA(f: number) {
    const { w, h } = this, t = this.tall, k = ss(0.2, 0.8, f), size0 = t ? w * 0.82 : Math.min(w * 0.44, h * 0.82), cover = WIDE * Math.max(h / 0.4, w / 1.36) * 1.04, turn = 1 - ss(0, 0.5, f);
    return { p: { x: (t ? 0.03 : 0) * (1 - k), y: (t ? 0.07 : 0.04) * (1 - k), size: Math.exp(lerp(Math.log(size0), Math.log(cover), k * k * (3 - 2 * k))), yaw: 0.3 * turn, pitch: 0.03 * turn, roll: 0 } as Pose, grip: ss(0.05, 0.7, f) };
  }
  /** One of the three places in the line-up. */
  private slot(i: number): Pose {
    const { w, h } = this, t = this.tall, W = t ? w * 1.05 : Math.min(w, h * 1.7), e = this.em[i].x;
    return t ? { x: (i - 1) * 0.3, y: 0.2 + 0.012 * e, size: W * (0.235 + 0.06 * e), yaw: (1 - i) * 0.45 * (1 - 0.5 * e), pitch: 0.2, roll: 0 } : { x: (i - 1) * (0.25 + 0.012 * this.em[1].x) , y: 0.15 + 0.012 * e, size: W * (0.2 + 0.085 * e), yaw: (1 - i) * 0.5 * (1 - 0.55 * e), pitch: 0.2, roll: 0 };
  }
  /** The goggle in the room. */
  private poseB(s: number): Pose {
    const { w, h } = this, b = this.box, t = this.tall, W = t ? w * 1.05 : Math.min(w, h * 1.7);
    const far: Pose = { x: 0.03, y: 0.0, size: W * 0.2, yaw: -2.5, pitch: 0.55, roll: 0.5 };
    const one: Pose = t ? { x: 0, y: 0.03, size: W * 0.8, yaw: -0.5, pitch: 0.3, roll: -0.2 } : { x: 0.0, y: 0.0, size: W * 0.5, yaw: -0.52, pitch: 0.3, roll: -0.24 };
    const one2: Pose = { ...one, yaw: one.yaw + 0.62, roll: one.roll + 0.14, pitch: one.pitch - 0.08 };
    const parts: Pose = t ? { x: -0.04, y: 0.17, size: W * 0.5, yaw: -0.9, pitch: 0.16, roll: 0 } : { x: -0.015, y: -0.03, size: W * 0.3, yaw: -0.92, pitch: 0.2, roll: 0.0 };
    const parts2: Pose = { ...parts, yaw: parts.yaw + 0.2 };
    const pick: Pose = t ? { x: 0, y: 0.2, size: W * 0.78, yaw: 0.36, pitch: 0.24, roll: 0.03 } : { x: 0.2, y: 0.02, size: W * 0.44, yaw: 0.46, pitch: 0.22, roll: 0.03 };
    const pick2: Pose = { ...pick, yaw: pick.yaw - 0.2 };
    const keys: [number, Pose][] = [[b.one.top - h * 0.85, far], [b.one.top + h * 0.12, one], [b.one.top + b.one.h - h, one2], [b.parts.top, parts], [b.parts.top + b.parts.h - h, parts2], [b.lenses.top, pick], [b.lenses.top + b.lenses.h - h, pick2], [b.out.top, this.slot(this.lens)]];
    if (s <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (s < keys[i][0]) return mixPose(keys[i - 1][1], keys[i][1], ss(keys[i - 1][0], keys[i][0], s));
    return keys[keys.length - 1][1];
  }
  /** Puts a goggle on screen. `grip` is how far the point held at (x, y) has moved from the middle of the goggle to the middle of the lens. */
  private put(g: Goggle, p: Pose, grip: number, sway: number) {
    const half = this.cam.aspect, unit = (p.size / this.h) * 2 / WIDE, G = g.group;
    this.e.set(p.pitch + this.my.x * 0.1 * sway, p.yaw + this.mx.x * 0.2 * sway, p.roll); G.quaternion.setFromEuler(this.e); G.scale.setScalar(unit);
    this.m.set(CORE[0] * grip, CORE[1] * grip, -0.12 * (1 - grip)).applyQuaternion(G.quaternion).multiplyScalar(unit);
    G.position.set(p.x * 2 * half - this.m.x, p.y * 2 - this.m.y, -this.m.z); G.updateMatrixWorld(true);
  }
  private px(g: Goggle, x: number, y: number, z: number) { this.m.set(x, y, z).applyMatrix4(g.group.matrixWorld).project(this.cam); return { x: (this.m.x * 0.5 + 0.5) * this.w, y: (0.5 - this.m.y * 0.5) * this.h }; }
  /** A named part of the goggle in the room, in px. */
  project(i: number) { const part = PARTS[i], l = part.lens ? this.b.lens.position : null; return this.px(this.b, part.at[0] + (l?.x ?? 0), part.at[1] + (l?.y ?? 0), part.at[2] + (l?.z ?? 0)); }
  /** Where the name of lens i goes in the line-up, in px. */
  under(i: number) { return this.px(this.wearing(i), 0, -0.74, -0.3); }

  frame(dt: number) {
    this.time += dt; const t = this.time, s = this.scroll, b = this.box, { w, h } = this, P = this.pointer, W = this.world, e = (r: number) => 1 - Math.exp(-dt * r);
    const f = clamp(s / Math.max(1, b.one.top)); this.fly = f;
    const fin = ss(b.out.top - h * 0.6, b.out.top, s); this.finale = fin;
    const inRoom = f > 0.8; this.dark = f > 0.6;
    this.mx.to(P.moved ? (P.x / w) * 2 - 1 : 0, dt); this.my.to(P.moved ? (P.y / h) * 2 - 1 : 0, dt);
    const inK = 1 - (1 - ss(0, 1, this.intro)) ** 2;

    // the picture: the still at rest, the flight once it moves
    const m = inRoom ? null : this.reel.show(ss(0, 0.86, f) ** 0.9);
    if (m && f > 0.004) { W.uA.value = m.a; W.uB.value = m.b; W.uMix.value = m.mix; W.uMoving.value = 1; W.uStillK.value = 1 - ss(0.02, 0.2, f); W.uPush.value = f * 0.04; }
    else { W.uStillK.value = 1; W.uMoving.value = 0; W.uPush.value = f * 0.2; }
    W.uTime.value = this.calm ? 3 : t; W.uPar.value.set(-this.mx.x * 0.007, -this.my.x * 0.004); W.uFog.value = lerp(1.6, 0.022, inK);
    const B = this.back.uniforms; B.uWhite.value = inRoom ? 1 : 0; B.uShade.value = 1 - ss(0.02, 0.3, f);

    // lens swap
    if (this.swapT >= 0) {
      const before = this.swapT; this.swapT += dt / 0.9; const k = this.swapT;
      this.pop.lift = Math.sin(clamp(k) * Math.PI) ** 0.8 * 0.42; this.pop.flash = Math.exp(-(((k - 0.5) / 0.16) ** 2));
      if (before < 0.5 && k >= 0.5) this.dress();
      if (k >= 1) { this.swapT = -1; this.pop.lift = this.pop.flash = 0; this.snap.v -= 2.2; }
    }
    W.uRoomTint.value.lerp(this.room, e(3));

    // on the mountain
    const A = this.a, showA = f < 0.81; A.group.visible = showA;
    if (showA) {
      const { p, grip } = this.poseA(f); p.size *= lerp(0.975, 1, inK);
      this.put(A, p, grip, 0.3 * (1 - ss(0.05, 0.4, f)));
      const U = A.u; U.uOpen.value = ss(0.04, 0.42, f); U.uWhite.value = ss(0.5, 0.7, f); U.uGlass.value = 0.022 * (1 - ss(0.2, 0.6, f));
      const foot = this.px(A, 0, -0.56, -0.22), near = 1 - ss(0.02, 0.3, f); B.uFoot.value.set(foot.x / w, foot.y / h, p.size / 2 / h, 0.85 * near * inK);
      const c = U.uCoatA.value as THREE.Color, glow = this.seeing * 0.13 * near; B.uSpill.value.set(c.r * glow, c.g * glow, c.b * glow);
    }
    // in the room
    const Bg = this.b, showB = f > 0.58; Bg.group.visible = false;
    const p0 = b.parts.top, p1 = b.parts.top + b.parts.h - h; this.lift = ss(p0 - h * 0.25, p0 + h * 0.3, s) * (1 - ss(p1 - h * 0.55, p1 - h * 0.08, s));
    for (let i = 0; i < 3; i++) this.em[i].to(i === this.lens ? 1 : i === this.hot ? 0.42 : 0, dt);
    if (showB) {
      const p = this.debug ?? this.poseB(s), air = this.calm ? 0 : 1 - fin; p.y += Math.sin(t * 0.7) * 0.007 * air; p.roll += Math.sin(t * 0.5) * 0.014 * air;
      this.put(Bg, p, 0, lerp(0.8, 0.35, fin)); Bg.lift(this.lift + this.pop.lift + this.snap.to(0, dt) * 0.05); Bg.u.uWhite.value = this.pop.flash * 0.7;
    }
    const others = this.others();
    this.side.forEach((g, k) => { g.group.visible = false; if (fin > 0.01) { const i = others[k], p = this.slot(i); p.x += (i - 1 || (k ? 1 : -1)) * (1 - fin) * 0.07; this.put(g, p, 0, 0.35); } });

    this.touch_(dt, showA && f < 0.5 ? A : showB && this.lift < 0.3 ? Bg : null, f, fin);

    const R = this.post.target, V = this.veil.uniforms; this.r.setRenderTarget(R); this.r.clear(true, true, false); this.post.pass(this.back, R);
    if (showA) { this.r.setRenderTarget(R); this.r.render(this.mountain, this.cam); V.uAir.value = 1; V.uVeil.value = lerp(1, 0.05 * (1 - ss(0.1, 0.45, f)), inK); if (V.uVeil.value > 0.002) this.post.pass(this.veil, R); }
    V.uAir.value = 0;
    const draw = (g: Goggle, veil: number) => { g.group.visible = true; this.r.setRenderTarget(R); this.r.clearDepth(); this.r.render(this.studio, this.cam); if (veil > 0.002) { V.uVeil.value = veil; this.post.pass(this.veil, R); } g.group.visible = false; };
    if (fin > 0.01) this.side.forEach((g, k) => draw(g, 1 - fin * (0.8 + 0.2 * this.em[others[k]].x)));
    if (showB) draw(Bg, 1 - ss(0.6, 0.96, f));
    this.post.out.uniforms.uGlow.value = lerp(0.1, 0.05, B.uWhite.value); this.post.finish(t);
  }

  /** Where the pointer lands on a goggle, on the map its lens and frame share. */
  private hit(g: Goggle) {
    for (const x of this.ray.intersectObjects(g.solid, false)) {
      if (!x.face || this.m.copy(x.face.normal).transformDirection(x.object.matrixWorld).dot(this.ray.ray.direction) > 0) continue;
      if (x.object === g.lens) return x.uv ? this.uv.copy(x.uv) : null;
      g.group.worldToLocal(this.m2.copy(x.point)); if (this.m2.z < -0.95) continue;
      return Goggle.mapAt(this.m2, this.uv);
    }
    return null;
  }
  /** Finds the hand on the goggle and keeps the map of where it has been: the open part of the lens on the mountain, frost in the room. */
  private touch_(dt: number, g: Goggle | null, f: number, fin: number) {
    const P = this.pointer, T = this.trailMat.uniforms, here = P.moved && (P.in > 0 || this.touch); let on = false, paint = 0, grow = 0, dry = 1.5, size = 0.12; const to = this.last.clone();
    if (g !== this.owner) { this.owner = g; for (const t of this.trail) { this.r.setRenderTarget(t); this.r.setClearColor(0, 1); this.r.clear(); } this.r.setClearColor(0xdfe5ec, 1); this.was = false; this.armed = P.n; }
    if (here) { this.ndc.set((P.x / this.w) * 2 - 1, 1 - (P.y / this.h) * 2); this.ray.setFromCamera(this.ndc, this.cam); }
    this.hot = -1; if (here && fin > 0.6) for (let i = 0; i < 3; i++) if (this.hit(this.wearing(i))) { this.hot = i; break; }
    if (g) {
      const hero = g === this.a;
      if (here && (hero || P.n !== this.armed) && (fin < 0.6 || this.hot === this.lens)) { const u = this.hit(g); if (u && (!this.touch || this.held || hero)) { on = true; to.copy(u); } }
      else if (hero && !P.moved && this.intro >= 1 && !this.calm) {
        // nobody has touched it yet: a breath crosses the lens now and then
        const c = (this.time % 7) / 2.4; if (c < 1) { on = true; to.set(lerp(0.2, 0.82, c), 0.52 + 0.16 * Math.sin(c * 5)); size = 0.2; }
      }
      if (hero) { paint = on ? 1 : 0; grow = on ? (P.moved ? 0.03 : 0.003) : 0; dry = !P.moved ? 0.6 : on ? 0 : 1.6; }
      else { paint = on ? 1 : 0; grow = on ? 0.0085 : 0; dry = on ? 0 : 0.55; size = 0.16; }
    }
    this.onLens = on && P.moved && g === this.a && f < 0.3; this.hover.to(on && P.moved ? 1 : 0, dt);
    if (g) { g.u.uHover.value = this.hover.x; g.u.uCursor.value.lerp(to, 1 - Math.exp(-dt * 18)); }
    const k = dt * 60, src = this.trail[this.flip], dst = this.trail[1 - this.flip];
    T.uPrev.value = src.texture; T.uFrom.value.copy(on && this.was ? this.last : to); T.uTo.value.copy(to); T.uPaint.value = paint; T.uGrow.value = grow * k; T.uDry.value = dry * dt; T.uTime.value = this.time; T.uSize.value = size;
    this.post.pass(this.trailMat, dst); this.flip = 1 - this.flip; this.a.u.uTrail.value = this.b.u.uTrail.value = dst.texture;
    this.last.copy(to); this.was = on;
    const open = g === this.a ? Math.max(ss(0.04, 0.42, f), on && P.moved ? 1 : 0) : f < 0.86 ? 1 : 0; this.seeing = lerp(this.seeing, open, 1 - Math.exp(-dt * 5));
  }
  /** Called when frames run long. */
  relax() { if (this.slow < 2) { this.slow++; this.resize(); } }
}
