import * as THREE from 'three';
import { BLOOM_DOWN, BLOOM_UP, FINISH, QUAD } from './glsl';

const LEVELS = 5;
/** The picture is drawn in linear light into `target`; this adds glow and takes it to the screen. */
export class Post {
  readonly target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
  private down: THREE.WebGLRenderTarget[] = []; private up: THREE.WebGLRenderTarget[] = [];
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private scene = new THREE.Scene(); private quad: THREE.Mesh; private mDown: THREE.ShaderMaterial; private mUp: THREE.ShaderMaterial; readonly out: THREE.ShaderMaterial;
  constructor(private r: THREE.WebGLRenderer) {
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    for (let i = 0; i < LEVELS; i++) { this.down.push(new THREE.WebGLRenderTarget(2, 2, o)); this.up.push(new THREE.WebGLRenderTarget(2, 2, o)); }
    const mk = (f: string, u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.mDown = mk(BLOOM_DOWN, { uT: { value: null }, uP: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.mUp = mk(BLOOM_UP, { uT: { value: null }, uB: { value: null }, uP: { value: new THREE.Vector2() } });
    this.out = mk(FINISH, { uT: { value: this.target.texture }, uB: { value: this.up[0].texture }, uTime: { value: 0 }, uGlow: { value: 0.1 } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.out); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  setSize(w: number, h: number) { this.target.setSize(w, h); for (let i = 0; i < LEVELS; i++) { const a = Math.max(2, w >> (i + 1)), b = Math.max(2, h >> (i + 1)); this.down[i].setSize(a, b); this.up[i].setSize(a, b); } }
  /** Draws one full-screen material into a target. */
  pass(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  finish(time: number) {
    let src = this.target;
    for (let i = 0; i < LEVELS; i++) { const u = this.mDown.uniforms; u.uT.value = src.texture; u.uP.value.set(1 / src.width, 1 / src.height); u.uFirst.value = i ? 0 : 1; this.pass(this.mDown, this.down[i]); src = this.down[i]; }
    let top = this.down[LEVELS - 1];
    for (let i = LEVELS - 2; i >= 0; i--) { const u = this.mUp.uniforms; u.uT.value = top.texture; u.uB.value = this.down[i].texture; u.uP.value.set(1 / top.width, 1 / top.height); this.pass(this.mUp, this.up[i]); top = this.up[i]; }
    this.out.uniforms.uTime.value = time; this.pass(this.out, null);
  }
}
