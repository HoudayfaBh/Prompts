// One full-screen pass after the scene: camera motion blur from depth and last frame's matrices,
// a gentle depth of field that makes the model read as a model, tone mapping, a little grain.
import * as THREE from 'three';

const frag = /* glsl */ `
precision highp float;
uniform sampler2D tColor, tDepth;
uniform mat4 uInvVP, uPrevVP;
uniform vec2 uRes;
uniform float uBlur, uFocus, uAperture, uNear, uFar, uTime, uExposure, uVignette;
varying vec2 vUv;

float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }

// Khronos PBR Neutral
vec3 neutral(vec3 c) {
  const float start = 0.8 - 0.04, desat = 0.15;
  float x = min(c.r, min(c.g, c.b));
  float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= off;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < start) return c;
  float d = 1.0 - start;
  float np = 1.0 - d * d / (peak + d - start);
  c *= np / peak;
  float g = 1.0 - 1.0 / (desat * (peak - np) + 1.0);
  return mix(c, vec3(np), g);
}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

void main() {
  float d = texture2D(tDepth, vUv).x;
  vec3 col = texture2D(tColor, vUv).rgb;

  // depth of field (gather, golden spiral)
  float z = lin(d);
  float coc = clamp(abs(z - uFocus) / z * uAperture, 0.0, 14.0);
  if (coc > 0.6) {
    vec3 acc = col; float w = 1.0;
    for (int i = 1; i < 12; i++) {
      float r = sqrt(float(i) / 12.0) * coc;
      float a = float(i) * 2.39996;
      vec2 o = vec2(cos(a), sin(a)) * r / uRes;
      float dz = lin(texture2D(tDepth, vUv + o).x);
      float sc = clamp(abs(dz - uFocus) / dz * uAperture, 0.0, 14.0);
      float k = smoothstep(r - 1.0, r + 1.0, sc + 0.5);
      acc += texture2D(tColor, vUv + o).rgb * k; w += k;
    }
    col = acc / w;
  }

  // camera motion blur
  if (uBlur > 0.0) {
    vec4 p = uInvVP * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    p /= p.w;
    vec4 q = uPrevVP * p;
    vec2 prev = q.xy / q.w * 0.5 + 0.5;
    vec2 vel = (vUv - prev) * uBlur;
    float l = length(vel);
    if (l > 0.08) vel *= 0.08 / l;
    if (l * uRes.x > 1.5) {
      vec3 acc = vec3(0.0);
      for (int i = 0; i < 12; i++) {
        float t = float(i) / 11.0 - 0.5;
        acc += texture2D(tColor, vUv + vel * t).rgb;
      }
      col = acc / 12.0;
    }
  }

  vec2 vq = vUv - 0.5;
  col *= 1.0 - uVignette * smoothstep(0.25, 0.95, dot(vq, vq) * 2.2);
  col = neutral(col * uExposure);
  col = srgb(clamp(col, 0.0, 1.0));
  float n = fract(sin(dot(vUv * uRes + uTime * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
  col += (n - 0.5) / 255.0 * 1.6;
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Post {
  rt: THREE.WebGLRenderTarget;
  mat: THREE.ShaderMaterial;
  scene = new THREE.Scene();
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  prev = new THREE.Matrix4();
  first = true;
  constructor(private renderer: THREE.WebGLRenderer, samples: number) {
    this.rt = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType, samples,
      depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType),
    });
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture },
        uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() },
        uRes: { value: new THREE.Vector2() }, uBlur: { value: 1 }, uFocus: { value: 100 }, uAperture: { value: 0 },
        uNear: { value: 0.1 }, uFar: { value: 1000 }, uTime: { value: 0 }, uExposure: { value: 1 }, uVignette: { value: 0.12 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: frag,
      depthTest: false, depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }
  setSize(w: number, h: number) {
    this.rt.setSize(w, h);
    this.mat.uniforms.uRes.value.set(w, h);
  }
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number) {
    const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const u = this.mat.uniforms;
    if (this.first) { this.prev.copy(vp); this.first = false; }
    u.uPrevVP.value.copy(this.prev);
    u.uInvVP.value.copy(vp).invert();
    u.uNear.value = camera.near; u.uFar.value = camera.far;
    u.uTime.value = time;
    this.renderer.setRenderTarget(this.rt);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.cam);
    this.prev.copy(vp);
  }
}
