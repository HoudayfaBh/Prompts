import * as THREE from 'three';
import { QUAD } from './glsl';

const LEVELS = 6;
/** Bloom, then a filmic grade with fine grain. */
export class Post {
  readonly target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
  private down: THREE.WebGLRenderTarget[] = []; private up: THREE.WebGLRenderTarget[] = [];
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private scene = new THREE.Scene(); private quad: THREE.Mesh; private mDown: THREE.ShaderMaterial; private mUp: THREE.ShaderMaterial; readonly mix: THREE.ShaderMaterial;
  constructor(private r: THREE.WebGLRenderer) {
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    for (let i = 0; i < LEVELS; i++) { this.down.push(new THREE.WebGLRenderTarget(2, 2, o)); this.up.push(new THREE.WebGLRenderTarget(2, 2, o)); }
    const mk = (f: string, u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.mDown = mk(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uT; uniform vec2 uP; uniform float uFirst;
      vec3 g(vec2 o){ vec3 c=min(texture2D(uT,vUv+o*uP).rgb,vec3(10.)); if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.55,1.6,l); } return c; }
      void main(){ vec3 c=g(vec2(0.))*.125; c+=(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.125; c+=(g(vec2(-2,0))+g(vec2(2,0))+g(vec2(0,-2))+g(vec2(0,2)))*.0625; c+=(g(vec2(-2,-2))+g(vec2(2,-2))+g(vec2(-2,2))+g(vec2(2,2)))*.03125; gl_FragColor=vec4(c,1.); }`, { uT: { value: null }, uP: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.mUp = mk(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uT,uB; uniform vec2 uP;
      void main(){ vec3 c=texture2D(uT,vUv).rgb*4.; for(int i=0;i<4;i++){ float s=i<2?1.:-1.,t=i%2==0?1.:-1.; c+=texture2D(uT,vUv+vec2(s,t)*uP).rgb; } c+=(texture2D(uT,vUv+vec2(uP.x,0)).rgb+texture2D(uT,vUv-vec2(uP.x,0)).rgb+texture2D(uT,vUv+vec2(0,uP.y)).rgb+texture2D(uT,vUv-vec2(0,uP.y)).rgb)*2.; gl_FragColor=vec4(texture2D(uB,vUv).rgb+c/16.,1.); }`, { uT: { value: null }, uB: { value: null }, uP: { value: new THREE.Vector2() } });
    this.mix = mk(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uT,uB; uniform float uTime,uAspect,uWarp;
      float h(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      vec3 tone(vec3 x){ return clamp((x*(2.43*x+.05))/(x*(2.36*x+.62)+.12),0.,1.); }
      void main(){ vec2 q=(vUv-.5)*vec2(uAspect,1.); float r2=dot(q,q); vec2 e=(vUv-.5)*(.0012+uWarp*.006)*r2*2.;
        vec3 c=vec3(texture2D(uT,vUv+e).r,texture2D(uT,vUv).g,texture2D(uT,vUv-e).b)+texture2D(uB,vUv).rgb*.075;
        c*=1.-.30*smoothstep(.22,1.2,r2); c=pow(tone(c*1.12),vec3(1./2.2)); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.08);
        c+=(h(vec3(gl_FragCoord.xy,mod(uTime*24.,61.)))-.5)*mix(.024,.012,smoothstep(.0,.6,l)); gl_FragColor=vec4(c,1.); }`,
      { uT: { value: this.target.texture }, uB: { value: this.up[0].texture }, uTime: { value: 0 }, uAspect: { value: 1.6 }, uWarp: { value: 0 } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mix); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  setSize(w: number, h: number) { this.target.setSize(w, h); for (let i = 0; i < LEVELS; i++) { const a = Math.max(2, w >> (i + 1)), b = Math.max(2, h >> (i + 1)); this.down[i].setSize(a, b); this.up[i].setSize(a, b); } this.mix.uniforms.uAspect.value = w / h; }
  private pass(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  finish(time: number) {
    let src = this.target;
    for (let i = 0; i < LEVELS; i++) { const u = this.mDown.uniforms; u.uT.value = src.texture; u.uP.value.set(1 / src.width, 1 / src.height); u.uFirst.value = i ? 0 : 1; this.pass(this.mDown, this.down[i]); src = this.down[i]; }
    let top = this.down[LEVELS - 1];
    for (let i = LEVELS - 2; i >= 0; i--) { const u = this.mUp.uniforms; u.uT.value = top.texture; u.uB.value = this.down[i].texture; u.uP.value.set(1 / top.width, 1 / top.height); this.pass(this.mUp, this.up[i]); top = this.up[i]; }
    this.mix.uniforms.uTime.value = time; this.pass(this.mix, null);
  }
}
