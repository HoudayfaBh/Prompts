import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CONFIG, type QualitySettings } from '../../config';

/* ------------------------------------------------------------------------- */
/*  Depth of field + atmospheric depth haze (reads the scene depth texture)   */
/* ------------------------------------------------------------------------- */
const lensVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const lensFragment = /* glsl */ `
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;
uniform float uFocus;
uniform float uFocusRange;
uniform float uNearRange;
uniform float uFarRange;
uniform float uFarMax;
uniform float uMaxBlur;
uniform float uEdgeBlur;
uniform float uHaze;
uniform float uProgress;
uniform vec3 uHazeColor;
varying vec2 vUv;

float linDepth(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  float z = d * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
}

float coc(float ld, vec2 uv) {
  float n = clamp((uFocus - uFocusRange - ld) / uNearRange, 0.0, 1.0);
  float f = clamp((ld - uFocus - uFocusRange) / uFarRange, 0.0, 1.0) * uFarMax;
  // cinematic lens falloff: soft edges and a defocused foreground band
  vec2 q = (uv - 0.5) * vec2(1.0, 1.2);
  float edge = smoothstep(0.3, 0.78, length(q)) * uEdgeBlur;
  float bottom = smoothstep(0.3, 0.0, uv.y) * uEdgeBlur * 0.7;
  return clamp(max(max(n * n * (3.0 - 2.0 * n), f), max(edge, bottom)), 0.0, 1.0);
}

void main() {
  float d0 = linDepth(vUv);
  float c0 = coc(d0, vUv);
  vec3 base = texture2D(tDiffuse, vUv).rgb;
  float radius = c0 * uMaxBlur;

  vec3 col = base;
  if (radius > 0.75) {
    vec3 acc = base;
    float wsum = 1.0;
    for (int i = 0; i < TAPS; i++) {
      float fi = float(i) + 0.5;
      float r = sqrt(fi / float(TAPS)) * radius;
      float a = fi * 2.39996323;
      vec2 suv = vUv + vec2(cos(a), sin(a)) * r / uResolution;
      vec3 s = texture2D(tDiffuse, suv).rgb;
      float sd = linDepth(suv);
      // nearer samples need their own blur to reach us; farther ones may bleed in
      float reach = sd < d0 ? coc(sd, suv) * uMaxBlur : radius;
      float w = smoothstep(r - 1.5, r + 0.5, reach);
      w *= 1.0 + dot(s, vec3(0.3, 0.55, 0.15)) * 1.4;   // bokeh highlights pop
      acc += s * w;
      wsum += w;
    }
    col = acc / wsum;
  }

  // aerial perspective: warm haze builds with distance, stronger while transforming
  float haze = (1.0 - exp(-d0 * 0.012)) * (1.0 - smoothstep(150.0, 260.0, d0) * 0.6);
  col += uHazeColor * haze * uHaze * (0.04 + uProgress * 0.05);
  gl_FragColor = vec4(col, 1.0);
}
`;

class LensPass extends Pass {
  readonly material: THREE.ShaderMaterial;
  private quad: FullScreenQuad;

  constructor(camera: THREE.PerspectiveCamera, taps: number) {
    super();
    const p = CONFIG.post;
    this.material = new THREE.ShaderMaterial({
      defines: { TAPS: taps },
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uNear: { value: camera.near },
        uFar: { value: camera.far },
        uFocus: { value: p.focusDistance },
        uFocusRange: { value: p.focusRange },
        uNearRange: { value: p.nearBlurRange },
        uFarRange: { value: p.farBlurRange },
        uFarMax: { value: p.farBlurMax },
        uMaxBlur: { value: p.maxBlur },
        uEdgeBlur: { value: p.edgeBlur },
        uHaze: { value: p.haze },
        uProgress: { value: 0 },
        uHazeColor: { value: new THREE.Color(CONFIG.colors.glow) },
      },
      vertexShader: lensVertex,
      fragmentShader: lensFragment,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  setSize(width: number, height: number) {
    this.material.uniforms.uResolution.value.set(width, height);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    this.material.uniforms.tDiffuse.value = readBuffer.texture;
    this.material.uniforms.tDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}

/* ------------------------------------------------------------------------- */
/*  Finish: chromatic aberration, film grain, vignette (display-referred)     */
/* ------------------------------------------------------------------------- */
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uGrain: { value: CONFIG.post.grain },
    uChromatic: { value: CONFIG.post.chromatic },
    uVignette: { value: CONFIG.post.vignette },
    uFade: { value: 0 },
    uProgress: { value: 0 },
  },
  vertexShader: lensVertex,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uGrain;
    uniform float uChromatic;
    uniform float uVignette;
    uniform float uFade;
    uniform float uProgress;
    varying vec2 vUv;

    float hash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 ca = c * r2 * uChromatic * 4.0 * (1.0 + uProgress * 0.6);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + ca).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - ca).b;

      vec2 vq = c * vec2(uResolution.x / uResolution.y, 1.0);
      float v = smoothstep(1.1, 0.22, length(vq) * (1.0 + uProgress * 0.08));
      col *= mix(1.0, v, uVignette);

      float t = floor(uTime * 24.0);
      float g = hash(gl_FragCoord.xy + t * 37.17) - 0.5;
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col += g * uGrain * (1.0 - lum * 0.6);
      col += (hash(gl_FragCoord.xy * 1.7 + 11.0) - 0.5) / 255.0;   // dither against banding

      gl_FragColor = vec4(max(col, 0.0) * uFade, 1.0);
    }
  `,
};

/* ------------------------------------------------------------------------- */
/*  Composer                                                                 */
/* ------------------------------------------------------------------------- */
export class PostFX {
  readonly composer: EffectComposer;
  readonly lens: LensPass;
  readonly bloom: UnrealBloomPass;
  readonly finish: ShaderPass;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    quality: QualitySettings,
  ) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    // HDR target with a depth texture so the lens pass can compute focus.
    const target = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: THREE.HalfFloatType,
      depthTexture: new THREE.DepthTexture(size.x, size.y),
    });
    this.composer = new EffectComposer(renderer, target);

    this.composer.addPass(new RenderPass(scene, camera));

    this.lens = new LensPass(camera, quality.dofTaps);
    this.composer.addPass(this.lens);

    // Selective bloom: obsidian, rock and terrain shading never exceed the
    // HDR threshold, so only emissive edges, fissures and embers bloom.
    const p = CONFIG.post;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), p.bloomStrength, p.bloomRadius, p.bloomThreshold);
    this.bloom.enabled = quality.bloom;
    this.composer.addPass(this.bloom);

    this.composer.addPass(new OutputPass());

    this.finish = new ShaderPass(FinishShader);
    if (!quality.chromatic) this.finish.uniforms.uChromatic.value = 0;
    this.composer.addPass(this.finish);
  }

  setSize(width: number, height: number, pixelRatio: number) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    const w = Math.floor(width * pixelRatio);
    const h = Math.floor(height * pixelRatio);
    this.lens.setSize(w, h);
    this.lens.material.uniforms.uMaxBlur.value = CONFIG.post.maxBlur * (h / 1080);
    this.finish.uniforms.uResolution.value.set(w, h);
  }

  update(time: number, progress: number, fade: number) {
    const p = CONFIG.post;
    this.finish.uniforms.uTime.value = time;
    this.finish.uniforms.uProgress.value = progress;
    this.finish.uniforms.uFade.value = fade;
    this.lens.material.uniforms.uProgress.value = progress;
    this.bloom.strength = p.bloomStrength + progress * p.bloomHover;
    this.bloom.radius = p.bloomRadius + progress * 0.15;
  }

  render() {
    this.composer.render();
  }
}
