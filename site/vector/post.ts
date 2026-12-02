import * as THREE from 'three';

const quadVS = /* glsl */`
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const prefilterFS = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold;
varying vec2 vUv;
void main() {
  vec3 c = vec3(0.0);
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  c *= 0.25;
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThreshold + 0.5, 0.0, 1.0); soft = soft * soft * 0.5;
  float w = max(soft, br - uThreshold) / max(br, 1e-4);
  gl_FragColor = vec4(min(c * w, vec3(40.0)), 1.0);
}`;

const downFS = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}`;

const upFS = /* glsl */`
uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 uTexel; uniform float uMix;
varying vec2 vUv;
void main() {
  vec3 c = vec3(0.0);
  c += texture2D(tSrc, vUv + uTexel * vec2(-2.0, 0.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2( 2.0, 0.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2(0.0, -2.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2(0.0,  2.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb * 2.0;
  c += texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb * 2.0;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb * 2.0;
  c += texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb * 2.0;
  gl_FragColor = vec4(c / 12.0 + texture2D(tAdd, vUv).rgb * uMix, 1.0);
}`;

const compositeFS = /* glsl */`
uniform sampler2D tScene; uniform sampler2D tBloom;
uniform vec2 uRes; uniform float uDpr;
uniform vec3 uPaper; uniform vec3 uDark;
uniform float uEdge;        // css px from the top of the viewport: paper above, dark below
uniform float uBloom; uniform float uExposure; uniform float uTime; uniform float uGrain;
uniform vec2 uSpot; uniform float uSpotK; uniform float uVignette;
uniform float uGrid;        // drawing-sheet grid on paper
uniform float uScroll;
varying vec2 vUv;

vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 neutral(vec3 color) {
  const float startCompression = 0.8 - 0.04;
  const float desaturation = 0.15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < startCompression) return color;
  const float d = 1.0 - startCompression;
  float newPeak = 1.0 - d * d / (peak + d - startCompression);
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
  return mix(color, newPeak * vec3(1.0), g);
}
float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }

void main() {
  vec2 px = vUv * uRes / uDpr;            // css px, origin bottom-left
  float yTop = uRes.y / uDpr - px.y;      // css px from the top
  float isDark = smoothstep(uEdge - 0.6, uEdge + 0.6, yTop);
  vec3 paper = toLinear(uPaper);
  // drawing-sheet grid: 8 px minor, 40 px major, very faint
  if (uGrid > 0.0) {
    vec2 g1 = abs(fract(vec2(px.x, yTop + uScroll) / 40.0 + 0.5) - 0.5) * 40.0;
    float major = 1.0 - smoothstep(0.0, 0.8, min(g1.x, g1.y));
    paper *= 1.0 - uGrid * 0.035 * major;
  }
  vec3 dark = toLinear(uDark);
  vec2 sp = (vUv - uSpot) * vec2(uRes.x / uRes.y, 1.0);
  dark += toLinear(vec3(0.16, 0.165, 0.17)) * uSpotK * exp(-dot(sp, sp) * 2.6);
  vec3 bg = mix(paper, dark, isDark);
  vec4 s = texture2D(tScene, vUv);
  vec3 col = bg * (1.0 - s.a) + neutral(s.rgb * uExposure);
  vec3 bl = texture2D(tBloom, vUv).rgb * uBloom;
  col += neutral(bl);
  // vignette on the dark only
  vec2 q = vUv - 0.5;
  col *= mix(1.0, 1.0 - uVignette * dot(q, q) * 1.6, isDark);
  vec3 outc = toSRGB(clamp(col, 0.0, 1.0));
  outc += (hash(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * uGrain;
  gl_FragColor = vec4(outc, 1.0);
}`;

function target(w: number, h: number, samples = 0, depth = false) {
  return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
}

export class Post {
  readonly scene: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  private ups: THREE.WebGLRenderTarget[] = [];
  private quad: THREE.Mesh;
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private pre: THREE.ShaderMaterial; private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial;
  readonly comp: THREE.ShaderMaterial;
  private w = 1; private h = 1;
  levels = 6;

  constructor(private renderer: THREE.WebGLRenderer, samples = 4) {
    this.scene = target(1, 1, samples, true);
    for (let i = 0; i < this.levels; i++) { this.mips.push(target(1, 1)); this.ups.push(target(1, 1)); }
    const mk = (fs: string, u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: quadVS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    this.pre = mk(prefilterFS, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1.6 } });
    this.down = mk(downFS, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.up = mk(upFS, { tSrc: { value: null }, tAdd: { value: null }, uTexel: { value: new THREE.Vector2() }, uMix: { value: 1 } });
    this.comp = mk(compositeFS, {
      tScene: { value: this.scene.texture }, tBloom: { value: null }, uRes: { value: new THREE.Vector2() }, uDpr: { value: 1 },
      uPaper: { value: new THREE.Color(0.906, 0.902, 0.886) }, uDark: { value: new THREE.Color(0.043, 0.047, 0.051) },
      uEdge: { value: 99999 }, uBloom: { value: 0.9 }, uExposure: { value: 1.0 }, uTime: { value: 0 }, uGrain: { value: 0.018 },
      uSpot: { value: new THREE.Vector2(0.5, 0.5) }, uSpotK: { value: 1 }, uVignette: { value: 0.9 }, uGrid: { value: 1 }, uScroll: { value: 0 },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.pre);
    this.quad.frustumCulled = false;
  }

  setSize(w: number, h: number, dpr: number) {
    this.w = w; this.h = h;
    this.scene.setSize(w, h);
    let mw = Math.max(1, w >> 1), mh = Math.max(1, h >> 1);
    for (let i = 0; i < this.levels; i++) {
      this.mips[i].setSize(mw, mh); this.ups[i].setSize(mw, mh);
      mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1);
    }
    (this.comp.uniforms.uRes.value as THREE.Vector2).set(w, h);
    this.comp.uniforms.uDpr.value = dpr;
  }

  private pass(m: THREE.ShaderMaterial, out: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.renderer.setRenderTarget(out);
    this.renderer.render(this.quad, this.cam);
  }

  render(scene: THREE.Scene, camera: THREE.Camera, draw = true) {
    const r = this.renderer;
    r.setRenderTarget(this.scene);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, true);
    if (draw) r.render(scene, camera);
    // bloom
    this.pre.uniforms.tSrc.value = this.scene.texture;
    (this.pre.uniforms.uTexel.value as THREE.Vector2).set(0.5 / this.w, 0.5 / this.h);
    this.pass(this.pre, this.mips[0]);
    for (let i = 1; i < this.levels; i++) {
      this.down.uniforms.tSrc.value = this.mips[i - 1].texture;
      (this.down.uniforms.uTexel.value as THREE.Vector2).set(1 / this.mips[i - 1].width, 1 / this.mips[i - 1].height);
      this.pass(this.down, this.mips[i]);
    }
    let src = this.mips[this.levels - 1];
    for (let i = this.levels - 2; i >= 0; i--) {
      this.up.uniforms.tSrc.value = src.texture;
      this.up.uniforms.tAdd.value = this.mips[i].texture;
      (this.up.uniforms.uTexel.value as THREE.Vector2).set(0.5 / src.width, 0.5 / src.height);
      this.pass(this.up, this.ups[i]);
      src = this.ups[i];
    }
    this.comp.uniforms.tBloom.value = src.texture;
    this.pass(this.comp, null);
  }
}
