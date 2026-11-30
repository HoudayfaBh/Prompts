import * as THREE from 'three';
import { FIRST, LATER, ROSE, SPREADS, canvasTexture, fetchAll, rgb, tex, type Sheet } from './cast';
import { Book, BW, CARDS } from './book';
import { Hero } from './hero';
import * as paper from './paper';
import { Theatre } from './theatre';
import { FONTS, ruled } from './type';
import { clamp, damp, ease, lerp, Spring, ss } from './util';

export type Mode = 'loose' | 'whole' | 'opening' | 'open' | 'closing';
const FLOOD = [ROSE, ...SPREADS.map((s) => s.flood)];
export class Stage {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(24, 1.6, 1, 90); book = new Book(); hero!: Hero; theatre = new Theatre(this.book); you!: Sheet; mode: Mode = 'loose'; holding = false; target = 0; p = 0; private ps = new Spring(0, 26, 10); o = 0; private oTo = 0; private oT = 0; spread = 0; private turning: { card: number; from: number; to: number; t: number; dur: number }[] = []; ptr = new THREE.Vector2(); raw = new THREE.Vector2(); world = new THREE.Vector3(); private vel = new THREE.Vector2(); private bg = paper.flood(); private tooth = paper.tooth(); reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; w = 1; h = 1; dpr = 1; started = false; private last = new THREE.Vector3(); private hovering = false; private bgWait = 0; aspect = 1.6; private sway = new THREE.Vector2(); lastInput = -9; time = 0; private queue = 0; private loaded = false; later!: Promise<void>;
  motto!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  on = { mode: (_: Mode) => {}, spread: (_: number) => {}, thought: (_: string | null, _x: number, _y: number) => {}, seat: (_k: string, _v: number, _x: number) => {}, whole: () => {}, sound: (_k: string, _v?: number) => {}, flip: (_x: number) => {}, state: () => {}, flood: (_: number) => {} };
  constructor(public canvas: HTMLCanvasElement) { this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false }); this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.sortObjects = true; this.r.setClearColor(ROSE); }
  async load(tick: (k: number) => void) {
    const max = this.r.capabilities.getMaxAnisotropy(); let n = 0; await Promise.all([fetchAll(FIRST, max, () => tick(++n / (FIRST.length + 3))), ...FONTS.map((f) => document.fonts.load(f, 'UNWRITEaervo')), document.fonts.load('24px "GFS Didot"', 'ἡὀϊστὸςὥᾧ αβγ'), document.fonts.load('24px "Old Standard TT"'), document.fonts.load('italic 24px "Old Standard TT"')]);
    this.you = ruled(1200, 1600); const faces = { tO: tex('head-oil'), tE: tex('head-eng'), tM: tex('head-marble'), tG: tex('head-geo'), tY: this.you }; this.hero = new Hero(this.book, faces); this.hero.onSeat = (k, v, x) => this.on.seat(k, v, x); this.hero.onFlip = (x) => this.on.flip(x);
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bg); bg.frustumCulled = false; bg.renderOrder = -100; const tooth = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.tooth); tooth.frustumCulled = false; tooth.renderOrder = 999; this.bg.uniforms.uA.value.copy(rgb(ROSE)); this.bg.uniforms.uB.value.copy(rgb(ROSE)); this.motto = new THREE.Mesh(new THREE.PlaneGeometry(22, 11), new THREE.MeshBasicMaterial({ map: motto(), transparent: true, opacity: 0, depthWrite: false })); this.motto.position.z = -1.2; this.motto.renderOrder = -50; this.scene.add(bg, this.motto, this.book.pivot, this.hero.root, this.theatre.root, tooth);
    this.theatre.onSound = (k, v) => this.on.sound(k, v); this.theatre.onState = () => this.on.state(); this.resize(); tick(1); this.r.compile(this.scene, this.cam); for (const n of FIRST) this.r.initTexture(tex(n)); this.frame(0);
    this.later = fetchAll(LATER, max).then(() => { this.theatre.build(); for (const n of LATER) this.r.initTexture(tex(n)); this.theatre.root.visible = true; this.r.compile(this.scene, this.cam); this.loaded = true; this.theatre.kx = this.kx(); });
  }
  private kx() { return this.aspect < 0.95 ? 0.62 : 1; }
  resize() { this.w = innerWidth; this.h = innerHeight; this.aspect = this.w / this.h; this.dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(5.2e6 / (this.w * this.h))); this.r.setPixelRatio(this.dpr); this.r.setSize(this.w, this.h, false); this.cam.aspect = this.aspect; this.bg.uniforms.uAspect.value = this.aspect; this.tooth.uniforms.uPx.value = this.dpr; this.hero?.layout(this.aspect); this.theatre.kx = this.kx(); }
  point(x: number, y: number) { this.raw.set((x / this.w) * 2 - 1, 1 - (y / this.h) * 2); this.hovering = true; this.lastInput = this.time; }
  out() { this.hovering = false; }
  private set(m: Mode) { this.mode = m; this.on.mode(m); }
  nudge(d: number) { if (this.mode === 'loose') this.target = clamp(this.target + d * 0.00055); }
  scatter() { if (this.mode !== 'whole') return; this.target = 0; this.set('loose'); }
  async open() { if (this.mode !== 'whole') return; if (!this.loaded) await this.later; this.theatre.reset(2); this.theatre.reset(3); this.theatre.reset(4); this.set('opening'); this.oTo = 1; this.oT = 0; this.on.sound('open'); setTimeout(() => this.goto(1), this.reduced ? 100 : 1500); }
  close() { if (this.mode !== 'open' || this.turning.length) return; this.set('closing'); const n = this.spread; for (let i = 0; i < n; i++) this.turning.push({ card: n - 1 - i, from: Math.PI / 2, to: 0, t: -i * 0.34, dur: 1.5 }); this.spread = this.theatre.spread = 0; this.wash(0, 1.1); this.on.spread(0); this.on.sound('turn'); setTimeout(() => { this.oTo = 0; this.oT = 0; }, 900 + n * 340); }
  private goto(s: number) { this.turning.push({ card: s - 1, from: 0, to: Math.PI / 2, t: 0, dur: s === 1 ? 2.5 : 2.2 }); this.spread = this.theatre.spread = s; this.wash(s, s === 1 ? 0.5 : 0.3); this.on.spread(s); this.on.sound('turn'); }
  get busy() { return this.turning.length > 0 || this.mode !== 'open'; }
  next() { if (this.busy || this.spread >= CARDS) return; this.goto(this.spread + 1); }
  prev() { if (this.busy || this.spread <= 1) return; const s = this.spread; this.turning.push({ card: s - 1, from: Math.PI / 2, to: 0, t: 0, dur: 2.0 }); this.spread = this.theatre.spread = s - 1; this.wash(s - 1, 0.2); this.on.spread(s - 1); this.on.sound('turn'); }
  private wash(s: number, wait: number) { const u = this.bg.uniforms; u.uA.value.lerp(u.uB.value, 1); u.uB.value.copy(rgb(FLOOD[s])); u.uWipe.value = -1.5; u.uAt.value.set(0, -1.2); this.bgWait = wait; this.on.flood(s); }
  hand(m: number | null) { this.hero.hand(m); }
  project(v: THREE.Vector3) { const q = v.clone().project(this.cam); return [(q.x * 0.5 + 0.5) * this.w, (0.5 - q.y * 0.5) * this.h] as [number, number]; }
  frame(dt: number) {
    const { hero, theatre, book, cam } = this; this.time += dt; const idle = this.time - this.lastInput > 5 || !this.hovering, T = this.time; const gx = idle ? Math.sin(T * 0.34) * 0.45 : this.raw.x, gy = idle ? Math.sin(T * 0.47) * 0.25 : this.raw.y; this.ptr.x = damp(this.ptr.x, gx, idle ? 1.5 : 5, dt); this.ptr.y = damp(this.ptr.y, gy, idle ? 1.5 : 5, dt); this.sway.x = damp(this.sway.x, this.ptr.x, 3, dt); this.sway.y = damp(this.sway.y, this.ptr.y, 3, dt);
    // gathering
    if (this.started && this.mode === 'loose') { hero.intro = Math.min(1, hero.intro + dt / (this.reduced ? 0.4 : 3.2)); if (this.holding) this.target = clamp(this.target + dt / 5.2); else if (this.target < 1 && hero.intro >= 1) this.target = Math.max(0, this.target - dt * (this.target > 0.94 ? -0.2 : this.queue ? 0 : 0.10) * (T - this.lastInput > 0.6 ? 1 : 0.0)); if (this.target >= 0.995) { this.target = 1; } }
    this.p = clamp(this.ps.step(this.target, dt), 0, 1); if (this.target === 1 && this.p > 0.998) this.p = 1; if (this.target === 0 && this.p < 0.0008) this.p = 0; if (this.mode === 'loose' && this.p === 1 && this.target === 1) { this.set('whole'); this.on.whole(); }
    // opening: the book lies down, and the window it was seen through becomes a room
    if (this.o !== this.oTo) { this.oT = Math.min(1, this.oT + dt / (this.reduced ? 0.6 : this.oTo ? 2.9 : 2.6)); this.o = this.oTo ? this.oT : 1 - this.oT; if (this.oT >= 1) { this.o = this.oTo; if (!this.o) { this.set('whole'); } } }
    for (const k of this.turning) { k.t += dt; const e = fall(clamp(k.t / k.dur)); book.angle[k.card] = lerp(k.from, k.to, k.to ? e : ease(clamp(k.t / k.dur))); } if (this.turning.length && this.turning.every((k) => k.t >= k.dur)) { this.turning = []; if (this.mode === 'opening') this.set('open'); this.on.state(); }
    const q = ease(this.o), tall = this.aspect < 0.95; book.build(this.p); book.turn(this.o); this.theatre.root.visible = this.o > 0.3;
    const hs = tall ? Math.min(1, (10 * this.aspect) / (BW + 1.6)) : 1, look = ss(0.84, 1, this.p) * (1 - q); book.pivot.position.set(0, lerp(tall ? 0.1 : 0.12, BW / 2, q), lerp(lerp(-1.0, 0.35, ss(0.66, 0.96, this.p)), 0, q)); book.pivot.scale.setScalar(lerp(hs * 1.1, 1, q)); const yaw = look * (0.30 + this.sway.x * 0.34), pitch = look * (0.10 - this.sway.y * 0.18); E.set(pitch, yaw, 0, 'YXZ'); QA.setFromEuler(E); QB.setFromAxisAngle(Z, (-Math.PI / 2) * (1 - q) + Math.sin(Math.PI * q) * 0.0); book.pivot.quaternion.copy(QA).multiply(QB); book.pivot.position.z += Math.sin(q * Math.PI) * 1.2; book.pivot.updateMatrixWorld(true);
    this.motto.material.opacity = ss(0.80, 1, this.p) * (1 - ss(0, 0.35, this.o)); this.motto.visible = this.motto.material.opacity > 0.01; this.motto.scale.setScalar(tall ? 0.62 : lerp(1.12, 1, ss(0.8, 1, this.p)) * Math.min(1.25, this.aspect / 1.6)); this.motto.position.set(-this.sway.x * 0.3, -this.sway.y * 0.2 + 0.1, -1.2);
    const fov = lerp(24, tall ? 44 : 33, q); cam.fov = fov; const hz = 5 / Math.tan((12 * Math.PI) / 180); const tz = tall ? 14.8 : Math.max(11.4, 11.4 * Math.min(1.12, 1.6 / this.aspect)); cam.position.set(lerp(0, this.sway.x * 0.75, q), lerp(0, 3.15 + this.sway.y * 0.35, q), lerp(hz, tz, q)); P.set(lerp(0, this.sway.x * 0.1, q), lerp(0, tall ? 1.72 : 2.28, q), 0); cam.lookAt(P); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const u = this.bg.uniforms; this.bgWait -= dt; if (this.bgWait < 0 && u.uWipe.value < 16) u.uWipe.value = Math.min(16, u.uWipe.value + dt * (3.2 + Math.max(0, u.uWipe.value) * 2.4)); if (u.uWipe.value >= 16) { u.uA.value.copy(u.uB.value); u.uWipe.value = -1.5; this.bgWait = 1e9; } this.tooth.uniforms.uT.value = this.reduced ? 0 : Math.floor(T * 9) / 9;
    // the hand on the portrait
    ray.setFromCamera(this.hovering ? this.raw : this.ptr, cam); const t = (0.15 - ray.ray.origin.z) / ray.ray.direction.z; this.world.copy(ray.ray.origin).addScaledVector(ray.ray.direction, t); this.vel.set((this.world.x - this.last.x) / Math.max(dt, 0.004), (this.world.y - this.last.y) / Math.max(dt, 0.004)); this.last.copy(this.world);
    hero.root.visible = book.angle[0] < 1.45; if (hero.root.visible) { if (this.mode === 'loose' && this.hovering && this.p < 0.45 && hero.intro > 0.95) hero.brush(this.world.x, this.world.y, this.vel.x, this.vel.y); hero.update(this.p, dt, this.sway, this.started && hero.intro >= 1); }
    if (this.mode === 'loose' && this.hovering && this.p < 0.1 && hero.intro >= 1) { const it = hero.thought(this.world.x, this.world.y); if (it !== hero.thoughtOf) { hero.thoughtOf = it; if (!it) this.on.thought(null, 0, 0); } if (it) { const b = it.mesh.geometry.boundingBox!, [x, y] = this.project(V3.set(it.g.position.x, it.g.position.y + b.max.y * it.g.scale.x * 0.78, it.g.position.z)); this.on.thought(it.name, x, y); } } else if (hero.thoughtOf) { hero.thoughtOf = null; this.on.thought(null, 0, 0); }
    theatre.ptr.copy(this.ptr); theatre.ray.setFromCamera(this.raw, cam); if (this.o > 0.2) { if (this.hovering && this.mode === 'open') theatre.stir(theatre.hit(2), this.vel.x); theatre.frame(dt); }
    this.r.render(this.scene, cam);
  }
  press() { if (this.mode === 'open' && !this.turning.length) { this.theatre.ray.setFromCamera(this.raw, this.cam); this.theatre.press(this.theatre.hit(2)); } }
}
/** ἄγραφα: what was not written */
const motto = () => canvasTexture(2048, 1024, (g) => { g.clearRect(0, 0, 2048, 1024); g.translate(1024, 512); g.fillStyle = '#b92f1b'; const n = 180; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28318, r0 = 180, r1 = i % 6 === 0 ? 420 : i % 2 ? 352 : 388, w = i % 6 === 0 ? 3.2 : 1.8; g.beginPath(); g.moveTo(Math.cos(a + w / r0) * r0, Math.sin(a + w / r0) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a - w / r0) * r0, Math.sin(a - w / r0) * r0); g.fill(); } g.strokeStyle = '#b92f1b'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 434, 0, 7); g.stroke(); g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 428, 0, 7); g.stroke(); });
/** a page of card: it hangs, it goes, it lands and gives a little */
const fall = (t: number) => { const a = ease(clamp(t / 0.82)); const b = clamp((t - 0.80) / 0.2); return a - Math.sin(b * Math.PI) * 0.022 * (1 - b); };
const E = new THREE.Euler(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), P = new THREE.Vector3(), V3 = new THREE.Vector3(), ray = new THREE.Raycaster();
