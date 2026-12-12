import * as THREE from 'three';
import { CONFIG } from '../../config';
import type { SharedUniforms } from '../uniforms';
import { gaussian, mulberry32 } from '../world';
import { noiseGLSL, spriteFragment, uniformsGLSL, worldGLSL } from '../shaders/chunks';
import { tubeAngle } from './Jellyfish';

const vertex = /* glsl */ `
${uniformsGLSL}
${noiseGLSL}
${worldGLSL}

attribute vec4 aRnd;     // tint, twinkle, drift seed, size
uniform float uWin;
uniform float uBeh;
uniform float uSize;
uniform float uBright;
uniform float uMaskAmount;

varying vec3 vColor;
varying float vBokeh;

void main() {
  float d = aheadOf(position.z, uWin, uBeh);
  float emerge = emergence(d, uWin, uBeh, aRnd.z);
  if (emerge <= 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }

  vec3 p = pathPos(uTravel + d) + vec3(position.xy, 0.0);
  // suspended in a slow current; the water stirs a little more while transforming
  p += flow(p * 0.18 + aRnd.z * 20.0, uTime * 0.55) * (0.9 + uProgress * 0.5);
  p.y += sin(uTime * (0.2 + aRnd.y * 0.3) + aRnd.z * 40.0) * 0.12;

  vec4 clip = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec3 f = fieldAt(clip);
  p += screenToWorld(f.xy, clip.w) * 1.1;

  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = -mv.z;

  float energy, bokeh;
  float worldSize = uSize * (0.4 + aRnd.w * aRnd.w * 1.8) * mix(0.35, 1.0, emerge);
  gl_PointSize = spriteSize(worldSize, depth, energy, bokeh);
  vBokeh = bokeh;

  float twinkle = 0.55 + 0.45 * sin(uTime * (0.5 + aRnd.y * 1.9) + aRnd.y * 40.0);
  // plankton takes the colours of the water it drifts in
  Zone zn = zoneAt(uTravel + d);
  vec3 tint = mix(zn.a, zn.b, smoothstep(0.25, 0.9, aRnd.x));
  tint = mix(tint, zn.c, step(0.9, aRnd.x));
  float mask = mix(1.0, centerMask(clip), uMaskAmount);
  vColor = tint * uBright * twinkle * energy * emerge * fogFactor(depth) * nearFade(depth) * mask
         * (1.0 + f.z * uProxGlow * 1.2) * (1.0 + uProgress * uTransformGlow * 0.6);
}
`;

interface PlanktonOptions {
  count: number;
  window: number;
  behind: number;
  inner: number;
  outer: number;
  size: number;
  brightness: number;
  mask: number;
  seed: number;
  clustered: boolean;
}

/**
 * Suspended plankton and marine snow (and, with a short window and large
 * sprites, the out-of-focus foreground motes). Positions are static; the
 * vertex shader wraps them around the camera and animates the suspension.
 */
export class Plankton {
  readonly points: THREE.Points;

  constructor(uniforms: SharedUniforms, o: PlanktonOptions) {
    const rand = mulberry32(o.seed);
    const W = CONFIG.world;
    const pos = new Float32Array(o.count * 3);
    const rnd = new Float32Array(o.count * 4);

    const clusters = Array.from({ length: 60 }, () => {
      const a = tubeAngle(rand);
      const r = o.inner + 3 + rand() * (o.outer - o.inner - 3);
      return [Math.cos(a) * r, Math.sin(a) * r * 0.85, rand() * o.window] as const;
    });

    for (let i = 0; i < o.count; i++) {
      let x: number;
      let y: number;
      let z: number;
      if (o.clustered && rand() < 0.45) {
        const c = clusters[Math.floor(rand() * clusters.length)];
        const sp = W.clusterSpread * 1.6;
        x = c[0] + gaussian(rand) * sp;
        y = c[1] + gaussian(rand) * sp;
        z = c[2] + gaussian(rand) * sp * 2.5;
      } else {
        // a sparse fraction may drift through the central corridor
        const a = rand() < 0.82 ? tubeAngle(rand) : rand() * Math.PI * 2;
        const inner = rand() < 0.88 ? o.inner : o.inner * 0.25;
        const r = inner + (o.outer - inner) * Math.sqrt(rand());
        x = Math.cos(a) * r;
        y = Math.sin(a) * r * 0.85;
        z = rand() * o.window;
      }
      pos.set([x, y, ((z % o.window) + o.window) % o.window], i * 3);
      rnd.set([rand(), rand(), rand(), rand()], i * 4);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        ...(uniforms as unknown as Record<string, THREE.IUniform>),
        uWin: { value: o.window },
        uBeh: { value: o.behind },
        uSize: { value: o.size },
        uBright: { value: o.brightness },
        uMaskAmount: { value: o.mask },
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
