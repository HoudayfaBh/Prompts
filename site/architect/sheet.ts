import * as THREE from 'three';
import { SHEET_FRAG } from './ink';

/** Puts the real picture and the drawn one on the same sheet. */
export class Sheet {
  readonly real: THREE.WebGLRenderTarget; readonly mat: THREE.ShaderMaterial;
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private scene = new THREE.Scene();
  constructor(paper: THREE.Texture, drawn: THREE.Texture) {
    this.real = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: SHEET_FRAG,
      uniforms: { tReal: { value: this.real.texture }, tDraw: { value: drawn }, tPaper: { value: paper }, uRes: { value: new THREE.Vector2(1, 1) }, uO: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector2() }, uLens: { value: new THREE.Vector3() }, uAspect: { value: 1 }, uTime: { value: 0 }, uFront: { value: 0 }, uDpr: { value: 1 }, uRing: { value: 0.4 }, uCross: { value: 1 }, uPort: { value: 0 }, uDraw: { value: 0 }, uBurn: { value: 1 }, uQuiet: { value: 0 } } });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); m.frustumCulled = false; this.scene.add(m);
  }
  size(W: number, H: number, dpr: number) { this.real.setSize(W, H); const u = this.mat.uniforms; (u.uRes.value as THREE.Vector2).set(W, H); u.uAspect.value = W / H; u.uDpr.value = dpr; u.uPort.value = W < H ? 1 : 0; }
  render(r: THREE.WebGLRenderer) { r.setRenderTarget(null); r.render(this.scene, this.cam); }
}
