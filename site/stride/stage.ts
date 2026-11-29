import * as THREE from 'three';
import { CARDS, DETAILS, LAYERS, WAYS } from './data';
import { Ground } from './ground';
import { Post } from './post';
import { loadMaps, loadShoe, shared, Shoe, studio } from './shoe';

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const REST = -0.2534;
/** How far each layer lifts when the shoe is fully apart. */
const LIFT = [0.345, 0.205, 0.075, -0.03, -0.135, -0.265];

interface Pose { x: number; y: number; size: number; yaw: number; pitch: number; roll: number }
interface Box { top: number; h: number }
class Spring { v = 0; constructor(public x = 0, public k = 120, public d = 14) {} to(t: number, dt: number) { const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((t - this.x) * this.k - this.v * this.d) * h; this.x += this.v * h; } return this.x; } }

export class Stage {
  readonly r: THREE.WebGLRenderer; private post: Post; private ground: Ground; private scene = new THREE.Scene(); private rack = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(22, 1, 0.1, 60); private cardCam = new THREE.PerspectiveCamera(18, 1, 0.1, 40); private shade = new THREE.WebGLRenderTarget(256, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private flat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  private shoe!: Shoe; private cards: { shoe: Shoe; el: HTMLElement; yaw: Spring; pitch: Spring; grow: Spring; hover: number }[] = [];
  private sun = new THREE.DirectionalLight(0xff8a4a, 0); private rim = new THREE.DirectionalLight(0x8fb4ff, 0.5); private dist = 1 / Math.tan((11 * Math.PI) / 180);
  w = 1; h = 1; dpr = 1; time = 0; box: Record<'hero' | 'build' | 'shoes' | 'layers' | 'ask' | 'foot', Box> = {} as never;
  /** Set by the page. */
  scroll = 0; pointer = { x: 0, y: 0, in: 0, moved: false }; focus = -1; intro = 0; hold = false; calm = false; onStrike?: (f: number) => void; hotCard = -1; tint: string | null = null;
  /** Read by the page. */
  step = -1; apart = 0; load = 0; energy = 0; onShoe = false; dawn = 0; wire: { x: number; y: number } | null = null;
  private lampX = new Spring(0, 70, 15); private lampY = new Spring(0, 70, 15); private mx = new Spring(0, 34, 10); private my = new Spring(0, 34, 10); private squash = new Spring(0, 190, 11); private hop = new Spring(0, 60, 9);
  private turn = { yaw: new Spring(0, 42, 11.5), pitch: new Spring(0, 42, 11.5), roll: new Spring(0, 42, 11.5), zoom: new Spring(1, 42, 12), on: new Spring(0, 42, 12) }; spin = 0; spinV = 0; private shown = 1; private hot = new Spring(0, 60, 13); private tintK = 0; private tintC = new THREE.Color(1, 1, 1); private pan = 0; private lastV = 0; private lastScroll = 0; private slow = 0; private aspectWord = 3.2; private wasHeld = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.r.autoClear = false; this.r.toneMapping = THREE.NoToneMapping; this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.setClearColor(0, 1);
    this.post = new Post(this.r); this.ground = new Ground(this.r, this.shade.texture);
    this.cam.position.z = this.dist; this.sun.position.set(3.5, -0.2, 1.5); this.rim.position.set(-2, 3, -2.5); this.scene.add(this.sun, this.rim);
    this.scene.environment = studio(this.r, 'night'); this.rack.environment = studio(this.r, 'day');
    const k = new THREE.DirectionalLight(0xffffff, 0.8); k.position.set(-2, 4, 3); this.rack.add(k);
  }
  async load_(base: string, cards: HTMLElement[], tick: (n: number) => void) {
    const small = this.r.capabilities.maxTextureSize < 8192 || innerWidth * Math.min(devicePixelRatio, 2) < 1500;
    const [geo] = await Promise.all([loadShoe(base, (n) => tick(n * 0.7)), loadMaps(base, small, Math.min(8, this.r.capabilities.getMaxAnisotropy()))]);
    this.shoe = new Shoe(geo, WAYS.nadir); this.shoe.mat.envMapIntensity = 1.0; this.scene.add(this.shoe.group);
    CARDS.forEach((id, i) => { const shoe = new Shoe({ main: geo.far }, WAYS[id]); shoe.group.visible = false; this.rack.add(shoe.group); this.cards.push({ shoe, el: cards[i], yaw: new Spring(0, 46, 11), pitch: new Spring(0, 46, 11), grow: new Spring(1, 80, 15), hover: 0 }); });
    this.aspectWord = this.ground.word('STRIDE', '"Anybody Variable", sans-serif'); tick(1);
    this.resize();
    await this.r.compileAsync(this.scene, this.cam); this.cards[0].shoe.group.visible = true; await this.r.compileAsync(this.rack, this.cardCam); this.cards[0].shoe.group.visible = false;
  }
  resize() {
    this.w = innerWidth; this.h = innerHeight; const cap = this.w < 800 ? 2 : 1.75; this.dpr = Math.min(devicePixelRatio, cap) * (this.slow > 1 ? 0.6 : this.slow ? 0.78 : 1);
    this.r.setPixelRatio(this.dpr); this.r.setSize(this.w, this.h, false); const W = Math.round(this.w * this.dpr), H = Math.round(this.h * this.dpr); this.post.setSize(W, H); this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix(); this.ground.u.uRes.value.set(W, H);
    const q = (s: string): Box => { const e = document.querySelector<HTMLElement>(s)!, b = e.getBoundingClientRect(); return { top: b.top + scrollY, h: b.height }; };
    this.box = { hero: q('.hero'), build: q('.build'), shoes: q('.shoes'), layers: q('.layers'), ask: q('.ask'), foot: q('footer .word') };
  }
  get tall() { return this.w / this.h < 0.85; }

  /** Where the shoe is for a scroll position. x, y in screen widths and heights from the centre; size is shoe length in px. */
  private pose(s: number): Pose & { vis: boolean } {
    const { w, h } = this, t = this.tall, b = this.box, full = t ? w * 0.94 : Math.min(w * 0.585, h * 1.06);
    const hero: Pose = { x: 0, y: t ? 0.06 : 0.035, size: full, yaw: Math.PI + 0.46, pitch: 0.2, roll: -0.05 };
    const det: Pose = t ? { x: 0, y: 0.075, size: w * 0.88, yaw: Math.PI + 0.75, pitch: 0.18, roll: 0.02 } : { x: -0.125, y: -0.095, size: Math.min(w * 0.5, h * 0.94), yaw: Math.PI + 0.8, pitch: 0.22, roll: -0.02 };
    const mid: Pose = t ? { x: 0, y: 0.05, size: w * 0.84, yaw: Math.PI + 0.62, pitch: 0.33, roll: 0 } : { x: -0.015, y: -0.015, size: Math.min(w * 0.43, h * 0.74), yaw: Math.PI + 0.58, pitch: 0.36, roll: 0 };
    const last: Pose = t ? { x: 0, y: 0.13, size: w * 0.88, yaw: Math.PI + 0.7, pitch: 0.2, roll: 0 } : { x: -0.262, y: -0.06, size: Math.min(w * 0.47, h * 0.95), yaw: Math.PI + 1.02, pitch: 0.14, roll: 0.04 };
    const mixp = (a: Pose, c: Pose, k: number): Pose => ({ x: lerp(a.x, c.x, k), y: lerp(a.y, c.y, k), size: lerp(a.size, c.size, k), yaw: lerp(a.yaw, c.yaw, k), pitch: lerp(a.pitch, c.pitch, k), roll: lerp(a.roll, c.roll, k) });
    const leave = b.build.top + b.build.h - h;
    if (s < b.layers.top - h * 1.2) { const k = ss(h * 0.05, b.build.top - h * 0.02, s), p = mixp(hero, det, k); p.roll += Math.sin(k * Math.PI) * 0.16; p.pitch += Math.sin(k * Math.PI) * 0.16; const st = Math.max(b.build.top, leave + (t ? -0.1 * h : 0)); p.y += Math.max(0, s - st) / h; return { ...p, vis: p.y < 1.1 }; }
    const end = b.layers.top + b.layers.h - h;
    if (s < end) { const p = { ...mid }; p.y -= Math.max(0, b.layers.top - s) / h * 1.0; const k = ss(b.layers.top - h, b.layers.top, s); p.yaw += (1 - k) * 1.1; return { ...p, vis: p.y > -1.3 }; }
    const k = ss(end, end + h * 0.95, s), p = mixp(mid, last, k); p.roll += Math.sin(k * Math.PI) * 0.12; const st = Math.max(b.ask.top, b.ask.top + b.ask.h - h); p.y += Math.max(0, s - st) / h; return { ...p, vis: p.y < 1.2 };
  }
  private m = new THREE.Vector3();
  /** A point on the shoe, in px. */
  project(p: readonly [number, number, number], layer = -1) { this.m.set(p[0], p[1] + (layer < 0 ? 0 : LIFT[layer] * this.apart), p[2]); this.m.applyMatrix4(this.shoe.group.matrixWorld).project(this.cam); return { x: (this.m.x * 0.5 + 0.5) * this.w, y: (0.5 - this.m.y * 0.5) * this.h }; }
  strikeAt(force = 1) { const f = this.project([0, REST, 0]); this.ground.strike((f.x - this.w / 2) / this.h, 1 - f.y / this.h - 0.04, this.time, force); this.onStrike?.(force); }

  frame(dt: number) {
    this.time += dt; const t = this.time, s = this.scroll, b = this.box, { w, h } = this, px = this.pointer, e = 1 - Math.exp(-dt * 4);
    shared.uTime.value = t;
    // lamp follows the hand with a little lag; before the hand moves it wanders
    const auto = !px.moved, q = this.calm ? 1.2 : t, ax = w * (0.5 + 0.27 * Math.sin(q * 0.55 + 0.6)), ay = h * (0.42 + 0.14 * Math.sin(q * 0.83)); const tx = auto ? ax : px.x, ty = auto ? ay : px.y;
    this.lampX.to(tx, dt); this.lampY.to(ty, dt); const lx = this.lampX.x, ly = this.lampY.x, nx = lx / w * 2 - 1, ny = 1 - ly / h * 2, half = this.cam.aspect;
    this.mx.to(auto ? 0.5 * Math.sin(t * 0.55 + 0.6) : px.x / w * 2 - 1, dt); this.my.to(auto ? 0 : px.y / h * 2 - 1, dt);
    this.lastV = lerp(this.lastV, Math.abs(s - this.lastScroll) / Math.max(dt, 0.004) / h, 1 - Math.exp(-dt * 8)); this.lastScroll = s;
    const end = b.layers.top + b.layers.h - h; this.dawn = ss(end + h * 0.1, end + h * 1.15, s);

    // layers
    const t0 = b.layers.top - h * 0.12, t1 = b.layers.top + h * 0.55, t2 = end - h * 0.55, open = ss(t0, t1, s) * (1 - ss(t2, end - h * 0.02, s));
    this.apart = lerp(this.apart, open, this.calm ? 1 : 1 - Math.exp(-dt * 9)); if (this.apart < 0.0005) this.apart = 0;
    const span = (t2 - t1) / LAYERS.length; this.step = s < t1 - h * 0.12 || s > t2 + h * 0.06 ? -1 : clamp(Math.floor((s - t1) / span), 0, 5);

    const p = this.pose(s), u = this.shoe.mat.u, inB = s > b.build.top - h * 0.55 && s < b.build.top + b.build.h - h * 0.45 ? this.focus : -1, d = inB >= 0 ? DETAILS[inB] : null;
    const T = this.turn; T.on.to(d ? 1 : 0, dt); if (d) { T.yaw.to(d.yaw - p.yaw, dt); T.pitch.to(d.pitch - p.pitch, dt); T.roll.to(d.roll - p.roll, dt); T.zoom.to(d.zoom, dt); } else { T.yaw.to(0, dt); T.pitch.to(0, dt); T.roll.to(0, dt); T.zoom.to(1, dt); }
    this.spin += this.spinV * dt; this.spinV *= Math.exp(-dt * 2.2); if (!this.hold) { const home = Math.round(this.spin / (2 * Math.PI)) * 2 * Math.PI; if (Math.abs(this.spinV) < 2.2) this.spinV += (home - this.spin) * dt * 5; }
    // strike
    const held = this.hold && this.apart < 0.02; this.load = lerp(this.load, held ? 1 : 0, 1 - Math.exp(-dt * (held ? 3.2 : 26)));
    if (held) this.wasHeld = Math.max(this.wasHeld, this.load); else if (this.wasHeld > 0.12) { this.energy = this.wasHeld; this.hop.v += 2.4 * this.wasHeld; this.strikeAt(this.wasHeld); this.wasHeld = 0; }
    this.squash.k = held ? 80 : 230; this.squash.d = held ? 16 : 10; const sq = this.squash.to(held ? this.load * 0.95 : 0, dt); const hop = this.hop.to(0, dt);
    const air = this.calm ? 0 : Math.sin(t * 0.9) * 0.007 * (1 - this.apart) * (1 - this.load);
    const inA = 1 - Math.pow(1 - ss(0.1, 1, this.intro), 2), g = this.shoe.group, unit = (p.size / h) * 2 / 0.98 * T.zoom.x * lerp(0.86, 1, inA);
    this.shown = lerp(this.shown, p.vis ? 1 : 0, 0.5); g.visible = p.vis && this.intro > 0.01;
    g.scale.setScalar(unit); g.position.set(p.x * 2 * half, (p.y + air + hop * 0.05 - this.load * 0.012) * 2 - (1 - inA) * 0.16, 0);
    g.rotation.order = 'XYZ'; g.rotation.set(p.pitch + T.pitch.x + this.my.x * 0.09 - hop * 0.12, p.yaw + T.yaw.x + this.mx.x * lerp(0.26, 0.13, Math.max(T.on.x, this.apart)) + this.spin - (1 - inA) * 1.5, p.roll + T.roll.x + air * 1.2 + hop * 0.1);
    // keep the insides centred while apart
    if (this.apart > 0) g.position.y -= 0.075 * this.apart * unit;
    const off = u.uOff.value as Float32Array; for (let i = 0; i < 6; i++) { const k = ss(0, 1, clamp(this.apart * 1.5 - (i < 3 ? i : 5 - i) * 0.16)); off[i] = LIFT[i] * k; }
    u.uFan.value = 0.018 * this.apart; u.uSquash.value = sq; u.uRoll.value = 0.5; u.uIso.value = lerp(u.uIso.value, this.step >= 0 ? this.apart * 0.92 : 0, e); if (this.step >= 0) this.hot.to(this.step, dt); u.uHot.value = this.step >= 0 || u.uIso.value > 0.02 ? this.hot.x : -1;
    u.uLit.value = lerp(0, 1, ss(0.15, 0.95, this.intro)); this.shoe.open(this.apart > 0.002); g.updateMatrixWorld(true);
    this.sun.intensity = this.dawn * 2.6; this.shoe.mat.envMapIntensity = lerp(1.12, 1.35, this.dawn) + this.apart * 0.3 + T.on.x * 0.5; this.rim.intensity = 0.5 + this.apart * 0.5;

    // ground
    const G = this.ground.u, D = this.dpr, on = ss(0, 0.7, this.intro); this.pan = s / h * 0.55;
    G.uTime.value = t; G.uPan.value = this.pan; G.uLamp.value.set(lx * D, (h - ly) * D); G.uLampOn.value = on * (px.in || auto ? 1 : 0.25) * (1 - this.dawn * 0.8); G.uDawn.value = this.dawn; G.uIn.value = this.intro; shared.uDawn.value = this.dawn;
    const hb = G.uBox.value as THREE.Vector4[], ww = this.tall ? w * 0.98 : Math.min(w * 0.93, h * 1.9), wh = ww / this.aspectWord, cy = h * (this.tall ? 0.6 : 0.585) + s; hb[0].set((w - ww) / 2 * D, (cy - wh / 2) * D, ww * D, wh * D);
    const fw = this.tall ? w * 0.9 : Math.min(w * 0.86, 1800), fh = fw / this.aspectWord; hb[1].set((w - fw) / 2 * D, (h - (b.foot.top - s) - b.foot.h / 2 - fh / 2) * D, fw * D, fh * D);
    this.tintK = lerp(this.tintK, this.tint ? 1 : 0, e); if (this.tint) this.tintC.lerp(this.m2.set(this.tint), e); G.uTint.value.copy(this.tintC); G.uTintK.value = this.tintK;
    const R = this.post.target; R.viewport.set(0, 0, R.width, R.height); R.scissorTest = false;
    if (g.visible) { this.scene.overrideMaterial = null; G.uShadeK.value = 1 - this.dawn * 0.6; this.cast(); } else G.uShadeK.value = 0;
    this.r.setRenderTarget(R); this.r.clear(true, true, false); this.ground.draw(R);
    shared.uLamp.value.set(nx * half, ny, 2.4); shared.uLampOn.value = G.uLampOn.value;
    if (g.visible) { this.r.setRenderTarget(R); this.r.render(this.scene, this.cam); }
    this.drawCards(dt, lx, ly);
    this.post.mix.uniforms.uWarp.value = Math.min(1, this.lastV * 0.28); this.post.finish(t);

    const f = d ? this.project(d.point) : this.step >= 0 ? this.project(LAYERS[this.step].point, this.step) : null; this.wire = f;
    const c = this.project([0, -0.06, 0]); const r = p.size * 0.5; this.onShoe = g.visible && this.apart < 0.02 && Math.abs(px.x - c.x) < r * 0.92 && Math.abs(px.y - c.y) < r * 0.5;
  }
  private m2 = new THREE.Color();
  /** Silhouette of the shoe for the shadow it throws on the map. */
  private cast() { const bg = this.scene.environment; this.scene.overrideMaterial = null; const m = this.shoe.group.children as THREE.Mesh[], keep = m.map((x) => x.material), vis = m.map((x) => x.visible); m.forEach((x, i) => { x.material = this.flat; x.visible = i === 0; }); this.scene.environment = null; this.r.setRenderTarget(this.shade); this.r.setClearColor(0, 1); this.r.clear(); this.r.render(this.scene, this.cam); this.scene.environment = bg; m.forEach((x, i) => { x.material = keep[i]; x.visible = vis[i]; }); }

  private drawCards(dt: number, lx: number, ly: number) {
    const R = this.post.target, D = this.dpr;
    this.cards.forEach((c, i) => {
      const b = c.el.getBoundingClientRect(); if (b.bottom < 0 || b.top > this.h || b.width < 4) return;
      const hot = this.hotCard === i; c.hover = lerp(c.hover, hot ? 1 : 0, 1 - Math.exp(-dt * 7)); const dx = (lx - b.left) / b.width - 0.5, dy = (ly - b.top) / b.height - 0.5;
      const rise = clamp((this.h - b.top) / (this.h * 0.8)), home = (1 - ss(0, 1, rise)) * 1.5;
      c.yaw.to(hot ? clamp(dx, -0.6, 0.6) * 1.9 : Math.sin(this.time * 0.35 + i * 1.3) * 0.1, dt); c.pitch.to(hot ? clamp(dy, -0.6, 0.6) * 0.5 : 0, dt); c.grow.to(hot ? 1.1 : 1, dt);
      const g = c.shoe.group; g.visible = true; g.rotation.set(0.3 + c.pitch.x, Math.PI + 0.62 + c.yaw.x + home, 0.02); const A = b.width / b.height, fit = Math.min(1, A * 0.98); g.scale.setScalar(c.grow.x * fit * 1.1); g.position.set(0.035, c.hover * 0.02, 0);
      this.cardCam.aspect = A; this.cardCam.position.z = 0.5 / Math.tan((9 * Math.PI) / 180); this.cardCam.updateProjectionMatrix();
      c.shoe.mat.envMapIntensity = lerp(this.hotCard >= 0 && !hot ? 0.34 : 0.68, 0.95, c.hover); c.shoe.mat.u.uLit.value = 1; shared.uLamp.value.set(dx * A, -dy, 1.1); shared.uLampOn.value = hot ? 0.9 : 0.35;
      R.viewport.set(b.left * D, (this.h - b.bottom) * D, b.width * D, b.height * D); R.scissor.copy(R.viewport); R.scissorTest = true; this.r.setRenderTarget(R); this.r.clearDepth(); this.r.render(this.rack, this.cardCam); g.visible = false;
    });
    R.viewport.set(0, 0, R.width, R.height); R.scissorTest = false;
  }
  /** Called when frames run long. */
  relax() { if (this.slow < 2) { this.slow++; this.resize(); } }
}
