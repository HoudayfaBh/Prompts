import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const LEVELS = 6;

/** Bloom, grade, grain. */
export class Post {
  readonly target: THREE.WebGLRenderTarget;
  private down: THREE.WebGLRenderTarget[] = []; private up: THREE.WebGLRenderTarget[] = [];
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private scene = new THREE.Scene(); private quad: THREE.Mesh;
  private mDown: THREE.ShaderMaterial; private mUp: THREE.ShaderMaterial; readonly mix: THREE.ShaderMaterial; readonly back: THREE.ShaderMaterial;
  constructor() {
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
    for (let i = 0; i < LEVELS; i++) { this.down.push(new THREE.WebGLRenderTarget(2, 2, o)); this.up.push(new THREE.WebGLRenderTarget(2, 2, o)); }
    const mk = (f: string, u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.mDown = mk(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uT; uniform vec2 uP; uniform float uFirst;
      vec3 g(vec2 o){ vec3 c=min(texture2D(uT,vUv+o*uP).rgb,vec3(14.)); if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.92,1.7,l); } return c; }
      void main(){ vec3 c=g(vec2(0.))*.125; c+=(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.125; c+=(g(vec2(-2,0))+g(vec2(2,0))+g(vec2(0,-2))+g(vec2(0,2)))*.0625; c+=(g(vec2(-2,-2))+g(vec2(2,-2))+g(vec2(-2,2))+g(vec2(2,2)))*.03125; gl_FragColor=vec4(c,1.); }`,
      { uT: { value: null }, uP: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.mUp = mk(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uT,uB; uniform vec2 uP; uniform float uK;
      void main(){ vec3 c=texture2D(uT,vUv).rgb*4.; for(int i=0;i<4;i++){ float s=i<2?1.:-1.,t=i%2==0?1.:-1.; c+=texture2D(uT,vUv+vec2(s,t)*uP).rgb; } c+=(texture2D(uT,vUv+vec2(uP.x,0)).rgb+texture2D(uT,vUv-vec2(uP.x,0)).rgb+texture2D(uT,vUv+vec2(0,uP.y)).rgb+texture2D(uT,vUv-vec2(0,uP.y)).rgb)*2.; gl_FragColor=vec4(texture2D(uB,vUv).rgb+c/16.*uK,1.); }`,
      { uT: { value: null }, uB: { value: null }, uP: { value: new THREE.Vector2() }, uK: { value: 1 } });
    this.back = mk(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uW,uR; uniform float uOn; void main(){ vec3 c=texture2D(uW,vUv).rgb+texture2D(uR,vUv).rgb*vec3(.14,.13,.30); gl_FragColor=vec4(c*uOn,1.); }`, { uW: { value: null }, uR: { value: null }, uOn: { value: 1 } });
    this.mix = mk(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uT,uB; uniform float uTime,uNight,uAspect; uniform vec2 uShake;
      float h(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      vec3 tone(vec3 x){ x*=.98; return clamp((x*(2.43*x+.06))/(x*(2.30*x+.62)+.12),0.,1.); }
      void main(){ vec2 uv=vUv+uShake; vec2 q=(uv-.5)*vec2(uAspect,1.); float r2=dot(q,q);
        float ca=.0016*uNight*r2; vec3 c=vec3(texture2D(uT,uv+(uv-.5)*ca).r,texture2D(uT,uv).g,texture2D(uT,uv-(uv-.5)*ca).b);
        c+=texture2D(uB,uv).rgb*mix(.055,.085,uNight);
        c*=1.-mix(.20,.34,uNight)*smoothstep(.16,1.35,r2);
        c=tone(c); c=pow(c,vec3(1./2.2));
        vec3 warm=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.06); c=mix(warm,c,uNight);
        float l=dot(c,vec3(.3,.59,.11)); float n=h(vec3(gl_FragCoord.xy,mod(uTime*24.,61.)))-.5; c+=n*mix(.030,.016,smoothstep(.1,.9,l))*mix(.9,1.15,uNight);
        gl_FragColor=vec4(c,1.); }`,
      { uT: { value: this.target.texture }, uB: { value: this.up[0].texture }, uTime: { value: 0 }, uNight: { value: 0 }, uAspect: { value: 1.6 }, uShake: { value: new THREE.Vector2() } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mix); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  setSize(w: number, h: number) { this.target.setSize(w, h); for (let i = 0; i < LEVELS; i++) { const a = Math.max(2, w >> (i + 1)), b = Math.max(2, h >> (i + 1)); this.down[i].setSize(a, b); this.up[i].setSize(a, b); } this.mix.uniforms.uAspect.value = w / h; }
  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) { this.quad.material = m; r.setRenderTarget(t); r.render(this.scene, this.cam); }
  background(r: THREE.WebGLRenderer, w: THREE.Texture, rays: THREE.Texture, on: number) { const u = this.back.uniforms; u.uW.value = w; u.uR.value = rays; u.uOn.value = on; this.pass(r, this.back, this.target); }
  finish(r: THREE.WebGLRenderer, time: number, night: number) {
    let src = this.target;
    for (let i = 0; i < LEVELS; i++) { const u = this.mDown.uniforms; u.uT.value = src.texture; (u.uP.value as THREE.Vector2).set(1 / src.width, 1 / src.height); u.uFirst.value = i ? 0 : 1; this.pass(r, this.mDown, this.down[i]); src = this.down[i]; }
    let top = this.down[LEVELS - 1];
    for (let i = LEVELS - 2; i >= 0; i--) { const u = this.mUp.uniforms; u.uT.value = top.texture; u.uB.value = this.down[i].texture; (u.uP.value as THREE.Vector2).set(1 / top.width, 1 / top.height); this.pass(r, this.mUp, this.up[i]); top = this.up[i]; }
    const u = this.mix.uniforms; u.uTime.value = time; u.uNight.value = night; this.pass(r, this.mix, null);
  }
}
