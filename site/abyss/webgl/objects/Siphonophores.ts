import * as THREE from 'three';
import { CONFIG, type QualitySettings } from '../../config';
import type { SharedUniforms } from '../uniforms';
import { mulberry32 } from '../world';
import { noiseGLSL, spriteFragment, uniformsGLSL, worldGLSL } from '../shaders/chunks';
import { tubeAngle } from './Jellyfish';

/**
 * Siphonophores: long colonial chains of glowing zooids. Each chain is one
 * instance of a strip of point sprites; the shader lays the beads along a
 * slowly undulating line (or a loose coil), sends pulses of light down it and
 * colours it from the zone it drifts in. A completely different silhouette
 * from the jellyfish, and the main carrier of each zone's accent colour.
 */
const vertex = /* glsl */ `
${uniformsGLSL}
${noiseGLSL}
${worldGLSL}

attribute vec4 aChain;   // offset.xy, base depth z0, length
attribute vec4 aChainB;  // seed, yaw, tilt, coil (0 = trailing line, 1 = spiral)
uniform float uBeadSize;
uniform float uBright;

varying vec3 vColor;
varying float vBokeh;

void main() {
  float t = position.x;        // 0 at the float, 1 at the tail
  float br = position.y;       // per-bead random
  float seed = aChainB.x;
  float d = aheadOf(aChain.z, uWindow, uBehind);
  float s = uTravel + d;
  Zone zn = zoneAt(s);
  float r = hash11(seed * 53.1) * 0.94 + 0.03;
  float emerge = emergence(d, uWindow, uBehind, seed) * smoothstep(r - 0.05, r + 0.05, zn.w.w);
  if (emerge <= 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }

  float T = uTime;
  vec3 center = pathPos(s) + vec3(aChain.xy, 0.0)
    + vec3(sin(T * 0.05 + seed * 30.0), sin(T * 0.07 + seed * 11.0) * 0.6, cos(T * 0.04 + seed * 17.0)) * 0.8;
  float L = aChain.w;
  vec3 local;
  if (aChainB.w > 0.5) {
    // loose coil
    float a = t * 13.0 + T * 0.25 + seed * 6.0;
    float rad = 0.55 + 0.25 * sin(t * 3.0 + T * 0.3);
    local = vec3(cos(a) * rad, -t * L * 0.45, sin(a) * rad);
  } else {
    // trailing line with slow travelling undulation
    float w = t * (0.4 + 0.6 * t);
    local = vec3(
      sin(t * 5.5 - T * 0.55 + seed * 10.0) * 0.9 * w,
      -t * L,
      cos(t * 4.3 - T * 0.43 + seed * 7.0) * 0.9 * w
    );
  }
  vec3 p = center + rotation(aChainB.y + T * 0.02, aChainB.z, aChainB.z * 0.6) * local;
  p += uCurrent * t * t * L * 0.25;
  // while transforming, the colony loosens into drifting light
  p += flow(p * 0.3 + seed * 9.0, T * 0.7) * uProgress * uDrift * (0.6 + br);

  vec4 clip = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec3 f = fieldAt(clip);
  p += screenToWorld(f.xy, clip.w) * (0.6 + 0.6 * t);

  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = -mv.z;

  // a large gas float, then zooids of alternating size
  float head = smoothstep(0.05, 0.0, t);
  float rhythm = 0.55 + 0.45 * step(0.5, fract(t * 22.0 + seed));
  float energy, bokeh;
  float worldSize = uBeadSize * mix(rhythm * (0.6 + br * 0.6) * (1.0 - t * 0.45), 3.2, head) * emerge;
  gl_PointSize = spriteSize(worldSize, depth, energy, bokeh);
  vBokeh = bokeh;

  // pulses of light run down the colony
  float pulse = pow(max(0.5 + 0.5 * sin(t * 26.0 - T * 2.6 + seed * 20.0), 0.0), 6.0);
  vec3 tint = mix(zn.c, zn.b, smoothstep(0.0, 1.0, t));
  tint = mix(tint, zn.a, head);
  vColor = tint * uBright * (0.35 + pulse * 1.5 + head * 0.8) * energy * emerge
         * fogFactor(depth) * nearFade(depth) * centerMask(clip)
         * (1.0 + f.z * uProxGlow) * (1.0 + uProgress * uTransformGlow * 0.6);
}
`;

export class Siphonophores {
  readonly points: THREE.Points;

  constructor(uniforms: SharedUniforms, quality: QualitySettings) {
    const W = CONFIG.world;
    const chains = Math.round(CONFIG.density.siphonophores * quality.densityScale);
    const beads = Math.max(24, Math.round(CONFIG.density.siphonophoreBeads * (0.6 + 0.4 * quality.particleScale)));
    const rand = mulberry32(31337);

    const pos = new Float32Array(beads * 3);
    for (let i = 0; i < beads; i++) pos.set([i / (beads - 1), rand(), 0], i * 3);

    const a = new Float32Array(chains * 4);
    const b = new Float32Array(chains * 4);
    for (let i = 0; i < chains; i++) {
      const ang = tubeAngle(rand);
      const r = W.tubeInner + 1.5 + (W.tubeOuter - W.tubeInner) * Math.pow(rand(), 0.9);
      a.set([Math.cos(ang) * r, Math.sin(ang) * r * 0.82, rand() * W.window, 2.5 + rand() * rand() * 7], i * 4);
      b.set([rand(), rand() * Math.PI * 2, (rand() - 0.5) * 1.2, rand() < 0.3 ? 1 : 0], i * 4);
    }

    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aChain', new THREE.InstancedBufferAttribute(a, 4));
    geo.setAttribute('aChainB', new THREE.InstancedBufferAttribute(b, 4));
    geo.instanceCount = chains;

    const material = new THREE.ShaderMaterial({
      uniforms: {
        ...(uniforms as unknown as Record<string, THREE.IUniform>),
        uBeadSize: { value: 0.12 },
        uBright: { value: 2.4 },
      },
      vertexShader: vertex,
      fragmentShader: spriteFragment,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, material);
    this.points.frustumCulled = false;
  }

  get material() {
    return this.points.material as THREE.ShaderMaterial;
  }
}
