// After the rooms are drawn: glow, the shafts of light through the doors, and the print (tone, vignette, grain).
import * as THREE from 'three';

const vert = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const pass = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: `precision highp float;\nvarying vec2 vUv;\n${frag}`, uniforms, depthTest: false, depthWrite: false });

export class Post {
  scene: THREE.WebGLRenderTarget;
  refl: THREE.WebGLRenderTarget;
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private rays: THREE.WebGLRenderTarget;
  soft: THREE.WebGLRenderTarget;
  private softer: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private stage = new THREE.Scene();
  private levels: number;
  private raysClear = false;

  private bright = pass(/* glsl */`
uniform sampler2D tMap; uniform vec2 uPx;
void main() {
  vec3 c = (texture2D(tMap, vUv + uPx * vec2(-.5, -.5)).rgb + texture2D(tMap, vUv + uPx * vec2(.5, -.5)).rgb
          + texture2D(tMap, vUv + uPx * vec2(-.5, .5)).rgb + texture2D(tMap, vUv + uPx * vec2(.5, .5)).rgb) * .25;
  c = min(c, vec3(24.));
  float l = max(max(c.r, c.g), c.b);
  gl_FragColor = vec4(c * smoothstep(0.55, 1.5, l), 1.);
}`, { tMap: { value: null }, uPx: { value: new THREE.Vector2() } });

  private blurDown = pass(/* glsl */`
uniform sampler2D tMap; uniform vec2 uPx;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 4.;
  c += texture2D(tMap, vUv + uPx * vec2(-1., -1.)).rgb + texture2D(tMap, vUv + uPx * vec2(1., -1.)).rgb
     + texture2D(tMap, vUv + uPx * vec2(-1., 1.)).rgb + texture2D(tMap, vUv + uPx * vec2(1., 1.)).rgb;
  gl_FragColor = vec4(c / 8., 1.);
}`, { tMap: { value: null }, uPx: { value: new THREE.Vector2() } });

  private blurUp = pass(/* glsl */`
uniform sampler2D tMap; uniform sampler2D tAdd; uniform vec2 uPx;
void main() {
  vec3 c = texture2D(tMap, vUv + uPx * vec2(-1., 0.)).rgb + texture2D(tMap, vUv + uPx * vec2(1., 0.)).rgb
         + texture2D(tMap, vUv + uPx * vec2(0., -1.)).rgb + texture2D(tMap, vUv + uPx * vec2(0., 1.)).rgb;
  c = c * (1. / 6.) + (texture2D(tMap, vUv + uPx * vec2(-.7, -.7)).rgb + texture2D(tMap, vUv + uPx * vec2(.7, -.7)).rgb
         + texture2D(tMap, vUv + uPx * vec2(-.7, .7)).rgb + texture2D(tMap, vUv + uPx * vec2(.7, .7)).rgb) * (1. / 12.);
  gl_FragColor = vec4(c + texture2D(tAdd, vUv).rgb, 1.);
}`, { tMap: { value: null }, tAdd: { value: null }, uPx: { value: new THREE.Vector2() } });

  // light that pours through an opening is smeared towards the eye
  private shafts = pass(/* glsl */`
uniform sampler2D tMap; uniform vec3 uRays; uniform float uAspect;
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 d = (uRays.xy - vUv) / 26. * 0.92;
  vec2 uv = vUv + d * h(gl_FragCoord.xy);
  vec3 acc = vec3(0.); float w = 1.;
  for (int i = 0; i < 26; i++) { acc += texture2D(tMap, uv).rgb * w; w *= 0.955; uv += d; }
  float reach = 1. - smoothstep(0.1, 1.15, length((vUv - uRays.xy) * vec2(uAspect, 1.)));
  gl_FragColor = vec4(acc / 26. * uRays.z * (0.35 + 0.65 * reach), 1.);
}`, { tMap: { value: null }, uRays: { value: new THREE.Vector3() }, uAspect: { value: 1 } });

  private final = pass(/* glsl */`
uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tRays;
uniform float uTime; uniform float uFade; uniform float uExposure; uniform float uGrain; uniform vec2 uRes;
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0., 1.); }
void main() {
  vec3 col = texture2D(tScene, vUv).rgb;
  vec3 bloom = texture2D(tBloom, vUv).rgb;
  vec3 rays = texture2D(tRays, vUv).rgb;
  col += bloom * 0.085 + rays * 0.9;
  vec2 q = (vUv - .5) * vec2(1.08, 1.);
  col *= 1. - 0.62 * pow(dot(q, q) * 1.9, 1.5);
  col = film(col * uExposure * uFade);
  col = pow(col, vec3(1. / 2.2));
  // cool shadows, warm lights
  float l = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col * vec3(0.95, 0.985, 1.06), col * vec3(1.03, 1., 0.955), smoothstep(0.08, 0.6, l));
  col += (h(gl_FragCoord.xy + fract(uTime * 7.3) * 91.) - .5) * uGrain;
  gl_FragColor = vec4(col, 1.);
}`, { tScene: { value: null }, tBloom: { value: null }, tRays: { value: null }, uTime: { value: 0 }, uFade: { value: 1 }, uExposure: { value: 1.15 }, uGrain: { value: 0.03 }, uRes: { value: new THREE.Vector2() } });

  constructor(private renderer: THREE.WebGLRenderer, private lite: boolean) {
    const half = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true, samples: lite ? 0 : 2 });
    this.refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: 0 });
    this.soft = new THREE.WebGLRenderTarget(4, 4, half);
    this.softer = new THREE.WebGLRenderTarget(4, 4, half);
    this.levels = lite ? 4 : 5;
    for (let i = 0; i < this.levels; i++) { this.down.push(new THREE.WebGLRenderTarget(4, 4, half)); this.up.push(new THREE.WebGLRenderTarget(4, 4, half)); }
    this.rays = new THREE.WebGLRenderTarget(4, 4, half);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.final);
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
  }

  resize(w: number, h: number) {
    this.scene.setSize(w, h);
    const k = this.lite ? 0.4 : 0.5;
    this.refl.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)));
    const rw = this.refl.width, rh = this.refl.height;
    this.soft.setSize(Math.max(2, rw >> 1), Math.max(2, rh >> 1));
    this.softer.setSize(Math.max(2, rw >> 2), Math.max(2, rh >> 2));
    let x = w, y = h;
    for (let i = 0; i < this.levels; i++) {
      x = Math.max(2, Math.round(x / 2)); y = Math.max(2, Math.round(y / 2));
      this.down[i].setSize(x, y); this.up[i].setSize(x, y);
    }
    this.rays.setSize(this.down[0].width, this.down[0].height);
    (this.final.uniforms.uRes.value as THREE.Vector2).set(w, h);
    this.shafts.uniforms.uAspect.value = w / h;
  }

  private draw(mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.stage, this.cam);
  }

  /** The upside-down rooms, softened: honed stone does not hold a sharp picture. */
  soften() {
    const px = this.blurDown.uniforms.uPx.value as THREE.Vector2;
    this.blurDown.uniforms.tMap.value = this.refl.texture; px.set(1 / this.refl.width, 1 / this.refl.height);
    this.draw(this.blurDown, this.soft);
    this.blurDown.uniforms.tMap.value = this.soft.texture; px.set(1 / this.soft.width, 1 / this.soft.height);
    this.draw(this.blurDown, this.softer);
    this.blurDown.uniforms.tMap.value = this.softer.texture; px.set(1.5 / this.softer.width, 1.5 / this.softer.height);
    this.draw(this.blurDown, this.soft);
  }

  render(time: number, rays: THREE.Vector3, fade: number, exposure: number) {
    const d = this.down, u = this.up, n = this.levels;
    this.bright.uniforms.tMap.value = this.scene.texture;
    (this.bright.uniforms.uPx.value as THREE.Vector2).set(1 / this.scene.width, 1 / this.scene.height);
    this.draw(this.bright, d[0]);
    for (let i = 1; i < n; i++) {
      this.blurDown.uniforms.tMap.value = d[i - 1].texture;
      (this.blurDown.uniforms.uPx.value as THREE.Vector2).set(1 / d[i - 1].width, 1 / d[i - 1].height);
      this.draw(this.blurDown, d[i]);
    }
    let src = d[n - 1];
    for (let i = n - 2; i >= 0; i--) {
      this.blurUp.uniforms.tMap.value = src.texture;
      this.blurUp.uniforms.tAdd.value = d[i].texture;
      (this.blurUp.uniforms.uPx.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
      this.draw(this.blurUp, u[i]);
      src = u[i];
    }
    if (rays.z > 0 || !this.raysClear) {
      this.shafts.uniforms.tMap.value = d[1].texture;
      (this.shafts.uniforms.uRays.value as THREE.Vector3).copy(rays);
      this.draw(this.shafts, this.rays);
      this.raysClear = rays.z <= 0;
    }

    const f = this.final.uniforms;
    f.tScene.value = this.scene.texture; f.tBloom.value = u[0].texture; f.tRays.value = this.rays.texture;
    f.uTime.value = time; f.uFade.value = fade; f.uExposure.value = exposure;
    this.draw(this.final, null);
  }
}
