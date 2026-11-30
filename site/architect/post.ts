import * as THREE from 'three';

const VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });

/** The lens: a shallow focus on the work, the glow of the softboxes in the chrome, the grade, the grain. */
export class Post {
  readonly main: THREE.WebGLRenderTarget;
  private dof: THREE.WebGLRenderTarget; private chain: THREE.WebGLRenderTarget[] = []; private up: THREE.WebGLRenderTarget[] = [];
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private scene = new THREE.Scene();
  private w = 0; private h = 0;
  readonly mDof = pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D tC, tD; uniform vec2 uTexel; uniform float uNear, uFar, uFocus, uAperture, uOn;
    vec3 get(vec2 u){ vec3 c = texture2D(tC, u).rgb; if (!(c.r + c.g + c.b < 9.0)) c = vec3(0.0); /* one bad pixel would spread through the glow */ return min(c / max(1.0 - max(c.r, max(c.g, c.b)), 0.03), vec3(16.0)); }
    float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    float coc(vec2 u){ float d0 = texture2D(tD, u).r; if (d0 > 0.99999) return 0.0; float z = lin(d0); float c = (z - uFocus) / z; c = sign(c) * max(0.0, abs(c) - 0.075); return clamp(c * uAperture, -1.0, 0.6); }
    void main(){
      vec3 c = get(vUv); if (uOn < 0.5) { gl_FragColor = vec4(c, 1.0); return; }
      float c0 = coc(vUv); float maxR = 9.0; vec2 e = uTexel * maxR;
      // most of the picture is sharp: eight looks around settle that, and spare it the rest
      float any = abs(c0) + abs(coc(vUv + vec2(e.x, 0.0))) + abs(coc(vUv - vec2(e.x, 0.0))) + abs(coc(vUv + vec2(0.0, e.y))) + abs(coc(vUv - vec2(0.0, e.y)))
        + abs(coc(vUv + e * 0.4)) + abs(coc(vUv - e * 0.4)) + abs(coc(vUv + vec2(e.x, -e.y) * 0.4)) + abs(coc(vUv + vec2(-e.x, e.y) * 0.4));
      if (any < 0.012) { gl_FragColor = vec4(c, 1.0); return; }
      vec3 s = c; float w = 1.0; float rot = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831;
      for (int i = 1; i < 36; i++) {
        float fi = float(i); float r = sqrt(fi / 36.0) * maxR; float a = fi * 2.39996 + rot;
        vec2 u = vUv + vec2(cos(a), sin(a)) * r * uTexel;
        float ci = coc(u); float rad = abs(ci) * maxR;
        if (ci > c0 + 0.02) rad = min(rad, abs(c0) * maxR);
        float k = smoothstep(r - 1.2, r + 1.2, rad);
        s += min(get(u), max(c, vec3(3.0))) * k; w += k;
      }
      gl_FragColor = vec4(s / w, 1.0);
    }`, { tC: { value: null }, tD: { value: null }, uTexel: { value: new THREE.Vector2() }, uNear: { value: 1 }, uFar: { value: 20 }, uFocus: { value: 4 }, uAperture: { value: 1.5 }, uOn: { value: 1 } });
  private mDown = pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D tC; uniform vec2 uTexel; uniform float uFirst;
    vec3 s(vec2 o){ vec3 c = min(texture2D(tC, vUv + o * uTexel).rgb, vec3(14.0)); if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.9, 2.6, l); } return c; }
    void main(){ vec3 c = s(vec2(0.0)) * 4.0 + s(vec2(1,1)) + s(vec2(-1,1)) + s(vec2(1,-1)) + s(vec2(-1,-1)); gl_FragColor = vec4(c / 8.0, 1.0); }`,
    { tC: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
  private mUp = pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D tC, tP; uniform vec2 uTexel; uniform float uMix;
    void main(){ vec3 c = vec3(0.0);
      c += texture2D(tC, vUv + vec2(-2,0)*uTexel).rgb + texture2D(tC, vUv + vec2(2,0)*uTexel).rgb + texture2D(tC, vUv + vec2(0,2)*uTexel).rgb + texture2D(tC, vUv + vec2(0,-2)*uTexel).rgb;
      c += 2.0 * (texture2D(tC, vUv + vec2(1,1)*uTexel).rgb + texture2D(tC, vUv + vec2(-1,1)*uTexel).rgb + texture2D(tC, vUv + vec2(1,-1)*uTexel).rgb + texture2D(tC, vUv + vec2(-1,-1)*uTexel).rgb);
      gl_FragColor = vec4(c / 12.0 * uMix + texture2D(tP, vUv).rgb, 1.0); }`,
    { tC: { value: null }, tP: { value: null }, uTexel: { value: new THREE.Vector2() }, uMix: { value: 0.92 } });
  readonly mOut = pass(/* glsl */ `
    varying vec2 vUv; uniform sampler2D tC, tB; uniform float uT, uAspect, uFlash; uniform vec2 uRes;
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec3 film(vec3 x){ x *= 0.86; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main(){
      vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0); float r2 = dot(q, q);
      vec2 ca = (vUv - 0.5) * 0.0011 * r2;
      vec3 c = vec3(texture2D(tC, vUv + ca).r, texture2D(tC, vUv).g, texture2D(tC, vUv - ca).b);
      vec3 b = texture2D(tB, vUv).rgb;
      c += b * (0.034 + 0.03 * uFlash) + vec3(b.r, b.r * 0.55, b.r * 0.32) * 0.006;
      c *= 1.0 - 0.36 * smoothstep(0.30, 1.25, length(q * vec2(0.80, 1.0)));
      c = film(c);
      c = pow(c, vec3(1.0 / 2.2));
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c, c * vec3(1.012, 1.0, 0.972), smoothstep(0.25, 0.9, l));          // highlights a hair warm, as stone is
      c = mix(c, c * vec3(0.985, 0.995, 1.02), 1.0 - smoothstep(0.0, 0.25, l));    // and the dark a hair cool, as steel is
      float g = h(floor(vUv * uRes / 1.1) + fract(uT * 7.13) * 91.7) + h(floor(vUv * uRes / 1.1) + fract(uT * 3.77) * 57.3) - 1.0;
      c += g * mix(0.013, 0.017, smoothstep(0.0, 0.5, l));
      gl_FragColor = vec4(c, 1.0);
    }`, { tC: { value: null }, tB: { value: null }, uT: { value: 0 }, uAspect: { value: 1 }, uFlash: { value: 0 }, uRes: { value: new THREE.Vector2() } });

  constructor(private r: THREE.WebGLRenderer) {
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...o, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.dof = new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false });
    for (let i = 0; i < 6; i++) { this.chain.push(new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false })); this.up.push(new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false })); }
    this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  size(w: number, h: number) {
    this.w = w; this.h = h; this.main.setSize(w, h); this.dof.setSize(w, h);
    this.chain.forEach((t, i) => { const k = 2 << i; t.setSize(Math.max(2, (w / k) | 0), Math.max(2, (h / k) | 0)); this.up[i].setSize(t.width, t.height); });
  }
  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }

  /** The scene is already in `main`. */
  finish(cam: THREE.PerspectiveCamera, focus: number, time: number, flash: number, to: THREE.WebGLRenderTarget | null = null) {
    let u = this.mDof.uniforms;
    u.tC.value = this.main.texture; u.tD.value = this.main.depthTexture; const k = this.h / 1080; u.uTexel.value.set(k / this.w, k / this.h); u.uNear.value = cam.near; u.uFar.value = cam.far; u.uFocus.value = focus;
    this.draw(this.mDof, this.dof);
    let src = this.dof;
    this.chain.forEach((t, i) => { const d = this.mDown.uniforms; d.tC.value = src.texture; d.uTexel.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i ? 0 : 1; this.draw(this.mDown, t); src = t; });
    for (let i = this.chain.length - 2; i >= 0; i--) {
      const s = i === this.chain.length - 2 ? this.chain[i + 1] : this.up[i + 1], d = this.mUp.uniforms;
      d.tC.value = s.texture; d.tP.value = this.chain[i].texture; d.uTexel.value.set(0.5 / s.width, 0.5 / s.height); this.draw(this.mUp, this.up[i]);
    }
    u = this.mOut.uniforms; u.tC.value = this.dof.texture; u.tB.value = this.up[0].texture; u.uRes.value.set(this.w, this.h); u.uAspect.value = this.w / this.h; u.uT.value = time; u.uFlash.value = flash;
    this.draw(this.mOut, to);
  }
}
