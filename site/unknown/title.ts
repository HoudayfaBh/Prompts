import * as THREE from 'three';

/*
  The wordmark, made of the same stardust as the bust, in screen space.
  Each grain has a home inside the letters (sampled from the title mask) and is simulated like the
  bust's grains: the hand heats it, hot grains fly and drift, cool ones return. The solid letters are
  drawn from the mask and eroded wherever their grains are hot.
*/

const QUAD_VS = /* glsl */ `
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const SIM_FS = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tOff, tVel, tHome;
uniform vec2 uA, uB, uPush;
uniform float uAspect, uDt, uTime, uRadius, uBrush, uInit, uDecay;
layout(location = 0) out vec4 oOff;
layout(location = 1) out vec4 oVel;
vec3 hash3(vec2 p) {
  vec3 q = vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)));
  return fract(sin(q) * 43758.5453);
}
vec2 flow(vec2 p, float t) {
  return vec2(sin(p.y * 7.0 + t * 0.4 + sin(p.x * 3.1)), cos(p.x * 6.0 - t * 0.3 + sin(p.y * 4.3)));
}
float seg(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float h = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
  return length(p - a - ab * h);
}
void main() {
  vec4 H = texture(tHome, vUv);
  if (H.w < 0.5) { oOff = vec4(0.0); oVel = vec4(0.0); return; }
  vec3 r = hash3(vUv * 4096.0);
  vec2 s = vec2(uAspect, 1.0);
  if (uInit > 0.5) {
    // the letters gather from a thin drift just below them, left edge first
    vec2 o = vec2((r.x - 0.5) * 0.08 - 0.03, -0.015 - 0.06 * r.y * r.y);
    oOff = vec4(o, 0.0, 0.6 + H.x * 0.9 + r.z * 0.25);
    oVel = vec4(0.0);
    return;
  }
  vec4 O = texture(tOff, vUv);
  vec2 V = texture(tVel, vUv).xy;
  vec2 off = O.xy;
  float heat = O.w;
  // positions in clip-like units: x scaled by aspect, y from -1 to 1
  vec2 p = ((H.xy + off) * 2.0 - 1.0) * s;
  float d = seg(p, uA, uB);
  float b = (1.0 - smoothstep(uRadius * 0.3, uRadius, d)) * uBrush * (0.55 + 0.45 * r.z);
  heat = max(heat, b * 1.55);
  float free = clamp(heat, 0.0, 1.0);
  vec2 away = normalize(p - uB + (r.xy - 0.5) * 0.02);
  V += (uPush * (0.6 + 0.8 * r.y) + away * (0.15 + 0.3 * r.x)) * b * uDt * 3.0 / s;
  V += flow(H.xy * 3.0 + off * 4.0, uTime) * free * uDt * 0.05 / s;
  float pull = (1.0 - free) * (1.0 - free) * 10.0;
  V -= off * pull * uDt;
  V *= exp(-uDt * (0.9 + 4.5 * (1.0 - free)));
  off += V * uDt;
  heat = max(0.0, heat - uDt * uDecay * (0.8 + 0.4 * r.z));
  oOff = vec4(off, 0.0, heat);
  oVel = vec4(V, 0.0, 0.0);
}`;

/** Grains at their homes, hot ones only: where the solid letters are eroded. */
const SPLAT_VS = /* glsl */ `
in vec3 position;
uniform sampler2D tOff, tHome;
uniform float uSplat;
out float vHeat;
void main() {
  float heat = clamp(texture(tOff, position.xy).w, 0.0, 1.0);
  vHeat = heat;
  vec4 H = texture(tHome, position.xy);
  if (heat < 0.02 || H.w < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  gl_Position = vec4(H.xy * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = uSplat;
}`;
const SPLAT_FS = /* glsl */ `
precision highp float;
in float vHeat;
out vec4 o;
void main() { o = vec4(vHeat, 0.0, 0.0, 1.0); }`;

/** The solid letters, minus the eroded parts. */
const LETTERS_FS = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D mask, erode;
uniform float amt;
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float m = texture(mask, vUv).r;
  float e = texture(erode, vUv).r;
  float keep = step(e, 0.08 + 0.8 * hash(floor(gl_FragCoord.xy * 0.75)));
  o = vec4(m * keep * amt, 0.0, 0.0, 1.0);
}`;

/** Grains in flight. */
const POINT_VS = /* glsl */ `
in vec3 position;
uniform sampler2D tOff, tHome;
uniform float uSize, uShow;
out float vB;
void main() {
  vec4 O = texture(tOff, position.xy);
  vec4 H = texture(tHome, position.xy);
  float heat = clamp(O.w, 0.0, 1.0);
  float vis = smoothstep(0.04, 0.3, heat) * uShow;
  if (vis < 0.01 || H.w < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  gl_Position = vec4((H.xy + O.xy) * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = uSize * (0.7 + 0.8 * position.z);
  vB = vis * (0.55 + 0.45 * position.z);
}`;
const POINT_FS = /* glsl */ `
precision highp float;
in float vB;
out vec4 o;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  if (dot(q, q) > 0.25) discard;
  o = vec4(vB, 0.0, 0.0, 1.0);
}`;

export class TitleDust {
  size: number;
  home: THREE.DataTexture;
  a: THREE.WebGLRenderTarget;
  b: THREE.WebGLRenderTarget;
  /** solid letters + grains, read by the post pass */
  layer: THREE.WebGLRenderTarget;
  erode: THREE.WebGLRenderTarget;
  sim: THREE.RawShaderMaterial;
  private letters: THREE.RawShaderMaterial;
  private splat: THREE.Points;
  private points: THREE.Points;
  private quad: THREE.Mesh;
  private quadScene = new THREE.Scene();
  private splatScene = new THREE.Scene();
  private pointScene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private init = true;

  constructor(private gl: THREE.WebGLRenderer, size: number, mask: THREE.Texture) {
    this.size = size;
    const n = size * size;
    this.home = new THREE.DataTexture(new Float32Array(n * 4), size, size, THREE.RGBAFormat, THREE.FloatType);
    this.home.minFilter = this.home.magFilter = THREE.NearestFilter;
    const rt = () => new THREE.WebGLRenderTarget(size, size, {
      count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    });
    this.a = rt();
    this.b = rt();
    this.layer = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.erode = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

    this.sim = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: QUAD_VS, fragmentShader: SIM_FS, depthTest: false, depthWrite: false,
      uniforms: {
        tOff: { value: null }, tVel: { value: null }, tHome: { value: this.home },
        uA: { value: new THREE.Vector2(9, 9) }, uB: { value: new THREE.Vector2(9, 9) }, uPush: { value: new THREE.Vector2() },
        uAspect: { value: 1 }, uDt: { value: 1 / 60 }, uTime: { value: 0 }, uRadius: { value: 0.2 }, uBrush: { value: 0 },
        uInit: { value: 1 }, uDecay: { value: 0.6 },
      },
    });
    this.letters = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: QUAD_VS, fragmentShader: LETTERS_FS, depthTest: false, depthWrite: false,
      uniforms: { mask: { value: mask }, erode: { value: this.erode.texture }, amt: { value: 1 } },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.sim);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    const ref = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      ref[i * 3] = ((i % size) + 0.5) / size;
      ref[i * 3 + 1] = (Math.floor(i / size) + 0.5) / size;
      ref[i * 3 + 2] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(ref, 3));
    const max = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false } as const;
    this.splat = new THREE.Points(g, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: SPLAT_VS, fragmentShader: SPLAT_FS, ...max,
      uniforms: { tOff: { value: null }, tHome: { value: this.home }, uSplat: { value: 4 } },
    }));
    this.points = new THREE.Points(g, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: POINT_VS, fragmentShader: POINT_FS, ...max,
      uniforms: { tOff: { value: null }, tHome: { value: this.home }, uSize: { value: 3 }, uShow: { value: 1 } },
    }));
    this.splat.frustumCulled = this.points.frustumCulled = false;
    this.splatScene.add(this.splat);
    this.pointScene.add(this.points);
  }

  /** Grains spread over the letters of the mask canvas; keeps their state, only homes move. */
  resample(canvas: HTMLCanvasElement, w: number, h: number, dpr: number) {
    this.layer.setSize(Math.round(w * dpr), Math.round(h * dpr));
    this.erode.setSize(Math.round(w * dpr * 0.5), Math.round(h * dpr * 0.5));
    const k = 2;                                   // read the mask at half resolution
    const cw = Math.max(1, Math.floor(canvas.width / k)), ch = Math.max(1, Math.floor(canvas.height / k));
    const tmp = document.createElement('canvas');
    tmp.width = cw; tmp.height = ch;
    const cx = tmp.getContext('2d', { willReadFrequently: true })!;
    cx.drawImage(canvas, 0, 0, cw, ch);
    const px = cx.getImageData(0, 0, cw, ch).data;
    const inside: number[] = [];
    for (let i = 0, j = 0; i < px.length; i += 4, j++) if (px[i] > 140) inside.push(j);
    const d = this.home.image.data as Float32Array;
    const n = this.size * this.size;
    for (let i = 0; i < n; i++) {
      if (!inside.length) { d[i * 4 + 3] = 0; continue; }
      const j = inside[(Math.random() * inside.length) | 0];
      const x = (j % cw + Math.random()) / cw, y = 1 - (Math.floor(j / cw) + Math.random()) / ch;
      d[i * 4] = x; d[i * 4 + 1] = y; d[i * 4 + 2] = 0; d[i * 4 + 3] = 1;
    }
    this.home.needsUpdate = true;
    const pu = (this.points.material as THREE.RawShaderMaterial).uniforms;
    pu.uSize.value = 1.5 * dpr;
    (this.splat.material as THREE.RawShaderMaterial).uniforms.uSplat.value = Math.max(3, Math.round(4 * dpr * 0.5));
  }

  step(dt: number, time: number, show: number, letters: number) {
    const u = this.sim.uniforms;
    u.tOff.value = this.a.textures[0];
    u.tVel.value = this.a.textures[1];
    u.uDt.value = Math.min(dt, 1 / 30);
    u.uTime.value = time;
    u.uInit.value = this.init ? 1 : 0;
    this.init = false;
    this.quad.material = this.sim;
    this.gl.setRenderTarget(this.b);
    this.gl.render(this.quadScene, this.cam);
    [this.a, this.b] = [this.b, this.a];
    const off = this.a.textures[0];
    (this.splat.material as THREE.RawShaderMaterial).uniforms.tOff.value = off;
    const pu = (this.points.material as THREE.RawShaderMaterial).uniforms;
    pu.tOff.value = off;
    pu.uShow.value = show;

    this.gl.setClearColor(0x000000, 0);
    this.gl.setRenderTarget(this.erode);
    this.gl.clear();
    this.gl.render(this.splatScene, this.cam);

    this.letters.uniforms.amt.value = letters;
    this.quad.material = this.letters;
    this.gl.setRenderTarget(this.layer);
    this.gl.clear();
    this.gl.render(this.quadScene, this.cam);
    this.gl.autoClear = false;
    this.gl.render(this.pointScene, this.cam);
    this.gl.autoClear = true;
  }
}
