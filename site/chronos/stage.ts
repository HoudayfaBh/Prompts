import * as THREE from 'three';
import { ENGRAVING } from './engraving';
import { Lens } from './lens';
import { Shade, grain, studio } from './light';
import { LIGHT, U, quality } from './metal';
import { touch } from './util';

/** The sheet everything is laid on: one canvas over the page, in millimetres, seen from straight above. */
export class Stage {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(18, 1, 1, 1000); lens: Lens; shade: Shade; ground: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  tint = new THREE.Color(0.008, 0.012, 0.009); w = 1; h = 1; scale = 1; lost = false;
  private odd = 0; private fitted = { x: 1e9, y: 0, h: 1 }; private wanted = 0;
  /** Where the camera stands: the middle of the picture, its height in mm, and the level that height is measured at. */
  view = { x: 0, y: 0, h: 60, z: 0, rx: 0, ry: 0 };
  /** floor: how high the paper lies. cast: how much of the key light's shadow is shown. */
  look = { ground: 0.6, floor: 0, focus: 0, aperture: 0, ao: 1, glow: 0.1, expose: 1, near: 0.5, far: 1.6, cast: 1 };
  /** The engraving on the paper: how deep, where its middle is, how large, and where the light stands. */
  readonly engraved = { uEng: { value: 0 }, uEngC: { value: new THREE.Vector2() }, uEngK: { value: 1 }, uEngTurn: { value: 0 }, uEngLight: { value: new THREE.Vector3(1, 0, 0) }, uRes: { value: new THREE.Vector2(1, 1) }, uQuiet: { value: new THREE.Vector4(2, 2, -1, -1) } };
  readonly tan = Math.tan((18 * Math.PI) / 360);
  constructor(canvas: HTMLCanvasElement) {
    if (touch) quality.taps = 2;
    this.r = new THREE.WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.setPixelRatio(1); this.r.info.autoReset = false;
    U.uEnv.value = studio(this.r); U.uGrain.value = grain(); this.lens = new Lens(this.r); if (touch) { this.lens.aoOn = false; this.lens.u.aoPow.value = 0; }
    this.shade = new Shade(touch ? 1024 : 2048); U.uShadow.value = this.shade.target.depthTexture; U.uShadowM.value = this.shade.matrix; U.uShadowPx.value = 1 / this.shade.size;
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float; ${LIGHT} varying vec3 vW; uniform float uDeep; uniform vec3 uTint; ${ENGRAVING}
        void main() { float s = (1. - keylight(vW, vec3(0, 0, 1))) * uDeep; vec4 c = uEng > .002 ? engraving(vW.xy) : vec4(0); gl_FragColor = vec4(c.rgb * (1. - s) + uTint * s, c.a * (1. - s) + s); }`,
      uniforms: { ...U, ...this.engraved, uDeep: { value: 0.6 }, uTint: { value: this.tint } }, blending: THREE.NoBlending }));
    this.ground.scale.setScalar(2400); this.ground.frustumCulled = false; this.scene.add(this.ground);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
  }
  /** The canvas keeps its size; only what is drawn into it gets coarser. A canvas that is resized is blank for a frame. */
  size(w: number, h: number) {
    const full = Math.min(devicePixelRatio, touch ? 1.5 : 1.75), budget = touch ? 1.4e6 : 3.3e6, d = full * Math.min(1, Math.sqrt(budget / (w * h * full * full))); this.w = w; this.h = h; this.cam.aspect = w / h;
    this.r.setSize(Math.max(2, Math.round(w * d)), Math.max(2, Math.round(h * d)), false); this.wanted = 0; this.grain();
  }
  private grain() { const c = this.r.domElement; this.lens.size(Math.max(2, Math.round(c.width * this.scale)), Math.max(2, Math.round(c.height * this.scale))); this.engraved.uRes.value.set(this.lens.w, this.lens.h); }
  /** Asks for a coarser picture. It is put into effect at the start of the next frame. */
  coarser() { if (this.scale > 0.56 && !this.wanted) this.wanted = Math.max(0.55, this.scale * 0.84); }
  /** Millimetres to pixels, at the level the view is measured at. */
  get px() { return this.h / this.view.h; }
  toScreen(v: THREE.Vector3) { const p = v.clone().project(this.cam); return { x: (p.x * 0.5 + 0.5) * this.w, y: (0.5 - p.y * 0.5) * this.h }; }
  toWorld(x: number, y: number, z = this.view.z) { const v = new THREE.Vector3((x / this.w) * 2 - 1, 1 - (y / this.h) * 2, 0.5).unproject(this.cam), o = this.cam.position, d = v.sub(o).normalize(), t = (z - o.z) / d.z; return new THREE.Vector3(o.x + d.x * t, o.y + d.y * t, z); }
  aim() {
    const c = this.cam, v = this.view, d = v.h / 2 / this.tan; c.position.set(v.x + Math.sin(v.ry) * d, v.y - Math.sin(v.rx) * d, v.z + d * Math.cos(v.ry) * Math.cos(v.rx)); c.up.set(0, 1, 0); c.lookAt(v.x, v.y, v.z);
    c.near = d * this.look.near; c.far = d * this.look.far; c.updateProjectionMatrix(); c.updateMatrixWorld(); return d;
  }
  /** Swaps every material for its shadow, or back. */
  private swapped<T>(f: () => T) {
    const back: [THREE.Mesh, THREE.Material, boolean][] = [];
    this.scene.traverseVisible((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const x = m.material as THREE.ShaderMaterial, dm = x.userData.depth as THREE.Material | undefined; back.push([m, x, m.visible]); if (dm) m.material = dm; else m.layers.disable(0); });
    const out = f(); for (const [m, x] of back) { m.material = x; m.layers.enable(0); } return out;
  }
  private cast() {
    const v = this.view, half = v.h * 0.5 * Math.max(1, this.cam.aspect) * 1.12 + (v.h < 24 ? 5 : 2), deep = Math.max(half * 1.6, 60);
    this.shade.fit(v.x, v.y, half, deep); U.uShadowHalf.value = half; U.uShadowDeep.value = deep; this.fitted = { x: v.x, y: v.y, h: v.h };
    this.swapped(() => { this.r.setRenderTarget(this.shade.target); this.r.setClearColor(0xffffff, 1); this.r.clear(); this.r.render(this.scene, this.shade.cam); });
  }
  /** Compiles and uploads everything there is, before anyone looks, so that nothing has to be compiled in the middle of a movement. */
  async warm() {
    const was: [THREE.Object3D, boolean][] = []; this.scene.traverse((o) => { was.push([o, o.visible]); o.visible = true; });
    await this.r.compileAsync(this.scene, this.cam); const p = this.swapped(() => this.r.compileAsync(this.scene, this.cam)); await p;
    this.aim(); this.cast(); this.lens.u.aperture.value = 0.01; this.lens.render(this.scene, this.cam); this.lens.u.aperture.value = 0; for (const [o, v] of was) o.visible = v; this.fitted.x = 1e9;
  }
  draw() {
    if (this.lost) return; if (this.wanted) { this.scale = this.wanted; this.wanted = 0; this.grain(); } const d = this.aim(), v = this.view, u = this.lens.u, L = this.look, f = this.fitted;
    // The shadows are drawn every other frame, unless the view has moved. The map and the matrix always belong together.
    if (L.cast > 0.01 && (this.odd++ % 2 === 0 || Math.hypot(v.x - f.x, v.y - f.y) > v.h * 0.012 || Math.abs(v.h / f.h - 1) > 0.02)) { const g = this.ground.visible; this.ground.visible = false; this.cast(); this.ground.visible = g; }
    U.uShadowOn.value = L.cast; this.ground.visible = L.ground > 0.01 || this.engraved.uEng.value > 0.002; this.ground.material.uniforms.uDeep.value = L.ground; this.ground.position.set(v.x, v.y, L.floor);
    u.radius.value = v.h * 0.06; u.beyond.value = L.floor < -8 ? d + v.z - L.floor - 8 : 1e9; u.focus.value = d + L.focus; u.aperture.value = L.aperture; u.aoPow.value = this.lens.aoOn ? L.ao : 0; u.glowK.value = L.glow; u.expose.value = L.expose;
    this.r.info.reset(); this.lens.render(this.scene, this.cam);
  }
}
