import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { CONFIG, type Quality } from '../../config';

const COC = /* glsl */ `
uniform sampler2D tDepth;
uniform float uNear;
uniform float uFar;
uniform float uFocus;
uniform float uAperture;  // px at 1080p per unit of relative defocus
uniform float uMaxCoc;
uniform float uBlur;      // global blur, px
uniform float uPxScale;   // buffer height / 1080
float viewDist(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}
float cocPx(float dist) {
  float c = abs(dist - uFocus) / max(dist, 0.001) * uAperture;
  return (min(c, uMaxCoc) + uBlur) * uPxScale;
}
`;

/**
 * Depth of field: a half-resolution scatter-as-gather bokeh (golden-angle
 * spiral, depth-aware so sharp foreground does not bleed), then a
 * full-resolution composite that only uses the blurred image where the
 * circle of confusion is large enough to matter.
 */
class DofPass extends Pass {
  private half: THREE.WebGLRenderTarget;
  private blurQuad: FullScreenQuad;
  private compQuad: FullScreenQuad;
  readonly uniforms = {
    tDepth: { value: null as THREE.Texture | null },
    uNear: { value: 0.05 },
    uFar: { value: 80 },
    uFocus: { value: 5 },
    uAperture: { value: CONFIG.dof.aperture as number },
    uMaxCoc: { value: CONFIG.dof.maxCoc as number },
    uBlur: { value: 0 },
    uPxScale: { value: 1 },
  };

  constructor(taps: number) {
    super();
    this.half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.blurQuad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { ...this.uniforms, tColor: { value: null }, uTexel: { value: new THREE.Vector2() } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
          #define TAPS ${taps}
          uniform sampler2D tColor;
          uniform vec2 uTexel;
          varying vec2 vUv;
          ${COC}
          void main() {
            float cd = viewDist(vUv);
            float cs = cocPx(cd) * 0.5;               // half-res pixels
            float maxR = (uMaxCoc + uBlur) * uPxScale * 0.5;
            float searchR = max(cs, maxR * 0.55);
            vec3 col = min(texture2D(tColor, vUv).rgb, vec3(6.0));
            float tot = 1.0;
            // per-pixel rotation of the spiral turns ring artefacts into fine noise
            float rot = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;
            for (int i = 0; i < TAPS; i++) {
              float fi = float(i) + 0.5;
              float r = sqrt(fi / float(TAPS)) * searchR;
              float a = fi * 2.39996323 + rot;
              vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uTexel;
              float sd = viewDist(uv);
              float ss = cocPx(sd) * 0.5;
              // a sharper sample behind us cannot spread further than our own blur
              if (sd > cd) ss = min(ss, cs * 2.0);
              float w = smoothstep(r - 1.0, r + 1.0, ss);
              vec3 sc = texture2D(tColor, uv).rgb;
              sc *= 6.0 / max(6.0, max(sc.r, max(sc.g, sc.b)));   // tame HDR fireflies
              col += mix(col / tot, sc, w);
              tot += 1.0;
            }
            gl_FragColor = vec4(col / tot, 1.0);
          }`,
      }),
    );
    this.compQuad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { ...this.uniforms, tColor: { value: null }, tBlur: { value: this.half.texture } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D tColor;
          uniform sampler2D tBlur;
          varying vec2 vUv;
          ${COC}
          void main() {
            vec3 sharp = texture2D(tColor, vUv).rgb;
            vec3 blur = texture2D(tBlur, vUv).rgb;
            float c = cocPx(viewDist(vUv));
            gl_FragColor = vec4(mix(sharp, blur, smoothstep(0.6, 3.2, c)), 1.0);
          }`,
      }),
    );
  }

  setSize(w: number, h: number) {
    this.half.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    (this.blurQuad.material as THREE.ShaderMaterial).uniforms.uTexel.value.set(2 / w, 2 / h);
    this.uniforms.uPxScale.value = h / 1080;
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    const bm = this.blurQuad.material as THREE.ShaderMaterial;
    const cm = this.compQuad.material as THREE.ShaderMaterial;
    bm.uniforms.tColor.value = readBuffer.texture;
    cm.uniforms.tColor.value = readBuffer.texture;
    renderer.setRenderTarget(this.half);
    this.blurQuad.render(renderer);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.compQuad.render(renderer);
  }

  dispose() {
    this.half.dispose();
    this.blurQuad.dispose();
    this.compQuad.dispose();
  }
}

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uExposure: { value: CONFIG.post.exposure },
    uGrain: { value: CONFIG.post.grain },
    uVignette: { value: CONFIG.post.vignette },
    uAberration: { value: CONFIG.post.aberration },
    uFade: { value: 1 },
    uFadeColor: { value: new THREE.Vector3(...CONFIG.palette.loader.map((c) => c / 255)) }, // = loader background
    uGradeLo: { value: new THREE.Vector3(...CONFIG.palette.gradeShadows) },
    uGradeHi: { value: new THREE.Vector3(...CONFIG.palette.gradeHighlights) },
    uAspect: { value: 1 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uExposure;
    uniform float uGrain;
    uniform float uVignette;
    uniform float uAberration;
    uniform float uFade;
    uniform vec3 uFadeColor;
    uniform vec3 uGradeLo;
    uniform vec3 uGradeHi;
    uniform float uAspect;
    varying vec2 vUv;

    // Khronos PBR Neutral: keeps product colours (and the accent) honest.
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
      return mix(color, vec3(newPeak), g);
    }
    vec3 toSRGB(vec3 c) {
      return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    }
    float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }

    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c * vec2(uAspect, 1.0), c * vec2(uAspect, 1.0));
      vec2 off = c * uAberration * (0.4 + r2 * 3.0);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      col *= uExposure;
      col = neutral(col);
      // split tone: cool slate shadows, warm highlights
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= mix(uGradeLo, uGradeHi, smoothstep(0.02, 0.55, lum));
      col *= 1.0 - uVignette * smoothstep(0.15, 0.95, r2);
      col = toSRGB(clamp(col, 0.0, 1.0));
      float n = rand(vUv * 1000.0 + fract(uTime * 7.3)) - 0.5;
      col += n * uGrain;
      col = mix(uFadeColor, col, uFade);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class PostFX {
  readonly composer: EffectComposer;
  readonly dof: DofPass;
  readonly bloom: UnrealBloomPass;
  readonly final: ShaderPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, quality: Quality) {
    const rt = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: quality === 'low' ? 0 : 4,
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
    });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.dof = new DofPass(quality === 'high' ? 56 : quality === 'medium' ? 40 : 24);
    this.dof.uniforms.uNear.value = camera.near;
    this.dof.uniforms.uFar.value = camera.far;
    this.composer.addPass(this.dof);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), CONFIG.post.bloomStrength, CONFIG.post.bloomRadius, CONFIG.post.bloomThreshold);
    this.composer.addPass(this.bloom);
    this.final = new ShaderPass(FinalShader);
    this.composer.addPass(this.final);
  }

  setSize(w: number, h: number, dpr: number) {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h); // forwards device-pixel sizes to every pass (incl. DOF)
    this.final.uniforms.uAspect.value = w / h;
  }

  render(dt: number, time: number) {
    this.final.uniforms.uTime.value = time;
    this.composer.render(dt);
  }
}
