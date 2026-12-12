import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { CONFIG, type QualitySettings } from '../../config';

const quadVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const hashGLSL = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise1(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash12(vec2(i, 1.7)), hash12(vec2(i + 1.0, 1.7)), f);
}
`;

/* ------------------------------------------------------------------------- */
/*  Atmosphere (HDR): underwater depth scatter + soft volumetric light shafts */
/*  Organisms already fade into the deep with distance (per-vertex fog); this */
/*  adds the water itself, lit faintly from the surface far above.            */
/* ------------------------------------------------------------------------- */
const AtmosphereShader = {
  uniforms: {
    tDiffuse: { value: null },
    uInvProj: { value: new THREE.Matrix4() },
    uCamWorld: { value: new THREE.Matrix4() },
    uTime: { value: 0 },
    uRays: { value: CONFIG.atmosphere.rays },
    uScatter: { value: CONFIG.atmosphere.scatter },
    uProgress: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.18, 1, -0.42).normalize() },
    uCyan: { value: new THREE.Color(CONFIG.colors.cyan) },
    uBlue: { value: new THREE.Color(CONFIG.colors.blue) },
    uTint: { value: new THREE.Color(CONFIG.colors.cyan) },
  },
  vertexShader: quadVertex,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uTint;
    uniform mat4 uInvProj;
    uniform mat4 uCamWorld;
    uniform float uTime;
    uniform float uRays;
    uniform float uScatter;
    uniform float uProgress;
    uniform vec3 uSunDir;
    uniform vec3 uCyan;
    uniform vec3 uBlue;
    varying vec2 vUv;
    ${hashGLSL}

    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      vec4 view = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
      vec3 rd = normalize((uCamWorld * vec4(view.xyz / view.w, 0.0)).xyz);

      // depth scatter: the water column glows faintly towards the surface
      float up = rd.y * 0.5 + 0.5;
      // the water itself carries the colour of the current zone
      vec3 water = mix(uBlue * 0.3 + uTint * 0.12, uTint * 0.7 + uBlue * 0.2, smoothstep(0.35, 1.0, up));
      col += water * uScatter * (0.3 + up * up * 1.6) * 0.14;

      // light shafts radiating down from the surface
      float facing = dot(rd, uSunDir);
      vec3 t1 = normalize(cross(uSunDir, vec3(1.0, 0.0, 0.0)));
      vec3 t2 = cross(uSunDir, t1);
      float ang = atan(dot(rd, t2), dot(rd, t1));
      float t = uTime;
      float shafts = noise1(ang * 7.0 + t * 0.035) * noise1(ang * 15.0 - t * 0.05 + 13.0);
      shafts = pow(shafts, 1.4) * (0.5 + 0.5 * noise1(ang * 3.0 + t * 0.015 + 4.0));
      float reach = smoothstep(-0.15, 0.85, facing) * (1.0 - smoothstep(0.93, 1.0, facing) * 0.6);
      float flicker = 0.85 + 0.15 * noise1(t * 0.35 + ang * 3.0);
      col += mix(uTint, uCyan, 0.3) * shafts * reach * flicker * uRays * (1.0 + uProgress * 0.5);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/* ------------------------------------------------------------------------- */
/*  Lens: soft defocus towards the frame edges and the bottom foreground.     */
/*  Combined with the per-sprite bokeh this is an efficient DOF equivalent.   */
/* ------------------------------------------------------------------------- */
const LensShader = {
  defines: { TAPS: 16 },
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uMaxBlur: { value: CONFIG.post.maxBlur },
    uEdgeBlur: { value: CONFIG.post.edgeBlur },
    uProgress: { value: 0 },
  },
  vertexShader: quadVertex,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uMaxBlur;
    uniform float uEdgeBlur;
    uniform float uProgress;
    varying vec2 vUv;

    void main() {
      float aspect = uResolution.x / uResolution.y;
      vec2 q = (vUv - 0.5) * vec2(aspect, 1.0);
      float edge = smoothstep(0.45, 1.05, length(q * vec2(0.78, 1.0)));
      float bottom = smoothstep(0.34, 0.0, vUv.y);
      float amount = clamp(edge * 0.85 + bottom * 0.9, 0.0, 1.0) * uEdgeBlur * (1.0 + uProgress * 0.25);
      float radius = amount * uMaxBlur;
      vec3 base = texture2D(tDiffuse, vUv).rgb;
      if (radius < 0.6) { gl_FragColor = vec4(base, 1.0); return; }

      vec3 acc = base;
      float wsum = 1.0;
      for (int i = 0; i < TAPS; i++) {
        float fi = float(i) + 0.5;
        float r = sqrt(fi / float(TAPS)) * radius;
        float a = fi * 2.39996323;
        vec3 s = texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r / uResolution).rgb;
        float w = 1.0 + dot(s, vec3(0.3, 0.55, 0.15)) * 2.0;   // highlights bloom into bokeh
        acc += s * w;
        wsum += w;
      }
      gl_FragColor = vec4(acc / wsum, 1.0);
    }
  `,
};

/* ------------------------------------------------------------------------- */
/*  Finish (display-referred): base water colour, chromatic aberration,       */
/*  film grain, vignette and the intro fade.                                  */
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
    uBg: { value: new THREE.Color(CONFIG.colors.background).convertLinearToSRGB() },
    uBgTint: { value: new THREE.Color(CONFIG.colors.cyan).convertLinearToSRGB() },
    uSpeed: { value: 0 },
  },
  vertexShader: quadVertex,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uGrain;
    uniform float uChromatic;
    uniform float uVignette;
    uniform float uFade;
    uniform float uProgress;
    uniform vec3 uBg;
    uniform vec3 uBgTint;
    uniform float uSpeed;
    varying vec2 vUv;
    ${hashGLSL}

    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 ca = c * r2 * uChromatic * 4.0 * (1.0 + uProgress * 0.5 + uSpeed * 1.4);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + ca).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - ca * 1.3).b;
      col *= uFade;

      // the deep: #02080F, a touch lighter towards the surface, darker below
      vec3 bg = uBg * (0.75 + 0.45 * smoothstep(0.0, 1.0, vUv.y));
      bg += uBgTint * 0.014 * smoothstep(0.2, 1.0, vUv.y);   // a faint wash of the zone's colour from above
      col = 1.0 - (1.0 - col) * (1.0 - bg);   // screen: exact base colour where the scene is black

      vec2 vq = c * vec2(uResolution.x / uResolution.y, 1.0);
      float v = smoothstep(1.15, 0.25, length(vq) * (1.0 + uProgress * 0.06));
      col *= mix(1.0, v, uVignette);

      float t = floor(uTime * 24.0);
      float g = hash12(gl_FragCoord.xy + t * 37.17) - 0.5;
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col += g * uGrain * (0.55 + 0.45 * (1.0 - lum));
      col += (hash12(gl_FragCoord.xy * 1.7 + 11.0) - 0.5) / 255.0;   // dither against banding

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export class PostFX {
  readonly composer: EffectComposer;
  readonly atmosphere: ShaderPass;
  readonly lens: ShaderPass;
  readonly bloom: UnrealBloomPass;
  readonly finish: ShaderPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, quality: QualitySettings) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));

    this.atmosphere = new ShaderPass(AtmosphereShader);
    this.composer.addPass(this.atmosphere);

    this.lens = new ShaderPass({ ...LensShader, defines: { TAPS: quality.lensTaps } });
    this.composer.addPass(this.lens);

    // Selective bloom: the water and translucent bodies stay well below the
    // HDR threshold; only margins, beads, combs and released particles bloom.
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
    this.lens.uniforms.uResolution.value.set(w, h);
    this.lens.uniforms.uMaxBlur.value = CONFIG.post.maxBlur * (h / 1080);
    this.finish.uniforms.uResolution.value.set(w, h);
  }

  update(camera: THREE.PerspectiveCamera, time: number, progress: number, fade: number, speed = 0, tint?: THREE.Color) {
    const p = CONFIG.post;
    const a = this.atmosphere.uniforms;
    a.uInvProj.value.copy(camera.projectionMatrixInverse);
    a.uCamWorld.value.copy(camera.matrixWorld);
    a.uTime.value = time;
    a.uProgress.value = progress;
    this.lens.uniforms.uProgress.value = progress;
    const f = this.finish.uniforms;
    f.uTime.value = time;
    f.uProgress.value = progress;
    f.uFade.value = fade;
    f.uSpeed.value = speed;
    if (tint) {
      a.uTint.value.copy(tint);
      f.uBgTint.value.copy(tint).convertLinearToSRGB();
    }
    this.bloom.strength = p.bloomStrength + progress * p.bloomHover;
    this.bloom.radius = p.bloomRadius + progress * 0.12;
  }

  render() {
    this.composer.render();
  }
}
