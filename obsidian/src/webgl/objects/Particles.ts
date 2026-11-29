import * as THREE from 'three';
import { CONFIG } from '../../config';
import { createRng } from '../world';
import { vertexCommon } from '../shaders/chunks';
import type { SharedUniforms } from '../uniforms';
import type { InstanceSet } from './Formations';

/* ------------------------------------------------------------------------- */
/*  Shared fragment: an ember that becomes a soft bokeh disc when defocused   */
/* ------------------------------------------------------------------------- */
const particleFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vCoc;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = length(p);
  if (d > 1.0) discard;
  // in focus: hot core with a soft halo; defocused: flat disc with a faint rim
  float core = exp(-d * d * 7.0) + exp(-d * d * 2.2) * 0.25;
  float disc = smoothstep(1.0, 0.82, d) * (0.75 + 0.25 * smoothstep(0.55, 0.95, d));
  float shape = mix(core, disc * 0.55, smoothstep(0.05, 0.45, vCoc));
  gl_FragColor = vec4(vColor * shape * vAlpha, 1.0);
}
`;

/* ------------------------------------------------------------------------- */
/*  Ambient embers and ash: the always-present atmosphere                     */
/* ------------------------------------------------------------------------- */
const ambientVertex = /* glsl */ `
${vertexCommon}
attribute vec4 aRand;
attribute float aType;   // 0 = ember, 1 = ash

varying vec3 vColor;
varying float vAlpha;
varying float vCoc;

void main() {
  float ash = step(0.5, aType);
  float H = mix(14.0, 9.0, ash);
  float rise = mix(0.25, 0.95, aRand.x) * mix(1.0, 0.18, ash) * (1.0 + uProgress * 0.8);
  float y01 = fract(position.y + uTime * rise / H);

  float z = wrapZ(position.z);
  float lateral = position.x * 36.0;
  float x = pathX(z) + lateral;
  float ground = terrainH(vec2(x, z));
  vec3 wp = vec3(x, max(ground, pathY(z)) - 0.5 + y01 * H, z);
  // meandering drift
  float t = uTime * mix(1.0, 0.4, ash);
  wp += vec3(
    sin(t * 0.43 + aRand.y * 6.28) * 0.9 + sin(t * 1.1 + aRand.z * 9.0) * 0.25,
    0.0,
    cos(t * 0.37 + aRand.w * 6.28) * 0.7
  );

  float prox;
  wp += cursorField(wp, prox) * 1.6;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float depth = -mv.z;
  gl_Position = projectionMatrix * mv;

  float coc = circleOfConfusion(depth);
  float worldSize = mix(0.035, 0.11, aRand.w * aRand.w) * mix(1.0, 0.7, ash);
  float sharp = worldSize * uProjScale / max(depth, 0.5);
  float size = sharp + coc * 30.0 * uPixelRatio * (uViewportH / 1080.0);
  gl_PointSize = clamp(size, 1.0, 72.0 * uPixelRatio);

  float flicker = 0.62 + 0.38 * sin(uTime * (2.0 + aRand.x * 6.0) + aRand.y * 40.0);
  float life = smoothstep(0.0, 0.12, y01) * smoothstep(1.0, 0.65, y01);
  float fog = exp(-pow(depth * 0.02, 1.5));
  float energy = clamp(sharp / max(size, 1.0), 0.0, 1.0);
  vAlpha = life * fog * farFade(z) * mix(1.0, 0.28, smoothstep(0.0, 0.6, coc)) * (0.35 + 0.65 * sqrt(energy)) * uIntro;

  vec3 ember = mix(uEmberDeep, uEmberCore, aRand.z * aRand.z) * uEmberGlow * flicker * (1.0 + prox * uProxGlow * 1.4 + uProgress * 0.6);
  vec3 ashCol = vec3(0.55, 0.52, 0.5) * (0.05 + prox * 0.25);
  vColor = mix(ember, ashCol, ash);
  vCoc = coc;
}
`;

export class AmbientParticles {
  readonly points: THREE.Points;

  constructor(uniforms: SharedUniforms, count: number) {
    const rng = createRng(77);
    const pos = new Float32Array(count * 3);
    const rand = new Float32Array(count * 4);
    const type = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      // lateral in [-1, 1], biased slightly towards the walls
      const s = rng() * 2 - 1;
      pos[i * 3] = Math.sign(s) * Math.pow(Math.abs(s), 0.8);
      pos[i * 3 + 1] = rng();
      pos[i * 3 + 2] = -rng() * CONFIG.world.wrap;
      rand.set([rng(), rng(), rng(), rng()], i * 4);
      type[i] = rng() < 0.28 ? 1 : 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 4));
    geo.setAttribute('aType', new THREE.BufferAttribute(type, 1));

    const material = new THREE.ShaderMaterial({
      vertexShader: ambientVertex,
      fragmentShader: particleFragment,
      uniforms: { ...uniforms },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }
}

/* ------------------------------------------------------------------------- */
/*  Ember swarm: crystal surfaces → glowing embers (the hover transformation) */
/* ------------------------------------------------------------------------- */
/*
 * Every particle is pinned to a point on a specific crystal instance. Its
 * departure time comes from the same dissolveKey() the crystal fragment shader
 * uses to burn that patch away, so embers leave exactly where the obsidian
 * disappears. Position is a pure function of (uProgress, uTime) → the effect
 * is fully reversible and can be interrupted at any frame without a jump.
 */
const swarmVertex = /* glsl */ `
${vertexCommon}
attribute vec4 aOffset;
attribute vec3 aScale;
attribute vec4 aQuat;
attribute vec4 aRand;

varying vec3 vColor;
varying float vAlpha;
varying float vCoc;

void main() {
  float lp = localProgress(dissolveKey(position, aOffset.w));
  if (lp <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vAlpha = 0.0;
    vColor = vec3(0.0);
    vCoc = 0.0;
    return;
  }

  float fade;
  vec3 origin = instanceOrigin(aOffset, fade);
  vec3 offL = qrot(aQuat, position * aScale);
  vec3 home = origin + offL;

  // burst out quickly, then glide
  float e = 1.0 - pow(1.0 - lp, 3.0);

  vec3 rnd = aRand.xyz * 2.0 - 1.0;
  vec3 radial = normalize(vec3(offL.x, 0.0, offL.z) + rnd * 0.35 + 1e-4);
  vec3 outward = normalize(radial * 1.2 + vec3(0.0, 0.15 + aRand.w * 0.55, 0.0) + rnd * 0.8);
  float dist = mix(1.5, 12.0, pow(aRand.w, 1.3)) * uDisperse;
  vec3 target = home + outward * dist;

  // organic 3D drift: layered sines with per-particle phases, swirling slowly
  float t = uTime;
  vec3 flow = vec3(
    sin(t * 0.37 + aRand.x * 6.28) + 0.5 * sin(t * 0.71 + aRand.y * 12.0),
    0.8 * sin(t * 0.29 + aRand.y * 6.28) + 0.4 * sin(t * 0.93 + aRand.z * 9.0),
    sin(t * 0.33 + aRand.z * 6.28) + 0.5 * sin(t * 0.61 + aRand.x * 15.0)
  ) * (0.5 + aRand.w * 1.6);
  float swirl = t * (0.05 + aRand.x * 0.08) * e;
  vec3 rel = target + flow - origin;
  float cs = cos(swirl), sn = sin(swirl);
  rel.xz = mat2(cs, -sn, sn, cs) * rel.xz;

  vec3 wp = mix(home, origin + rel, e);
  wp.y += sin(e * 3.14159) * 1.4 * aRand.y;

  float prox;
  wp += cursorField(wp, prox) * 1.5;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float depth = -mv.z;
  gl_Position = projectionMatrix * mv;

  float coc = circleOfConfusion(depth);
  float worldSize = mix(0.03, 0.085, aRand.z) * ${CONFIG.transform.emberSize.toFixed(3)};
  float sharp = worldSize * uProjScale / max(depth, 0.5);
  float size = sharp + coc * 24.0 * uPixelRatio * (uViewportH / 1080.0);
  gl_PointSize = clamp(size, 1.0, 56.0 * uPixelRatio);

  float appear = smoothstep(0.0, 0.05, lp);
  float flash = 1.0 - smoothstep(0.02, 0.45, lp);          // white-hot at the moment of release
  float flicker = 0.55 + 0.45 * sin(uTime * (1.5 + aRand.y * 5.0) + aRand.x * 50.0);
  float fog = exp(-pow(depth * 0.022, 1.5));
  float energy = clamp(sharp / max(size, 1.0), 0.0, 1.0);

  vAlpha = appear * fog * fade * mix(1.0, 0.32, smoothstep(0.0, 0.5, coc)) * (0.3 + 0.7 * sqrt(energy));
  vec3 base = mix(uEmberDeep, uAmber, aRand.y);
  // most embers smoulder quietly; a few are bright sparks for contrast
  float spark = aRand.z > 0.86 ? 2.4 : 0.75;
  vColor = mix(base * flicker * spark, uEmberCore * 1.5, flash) * uEmberGlow * (1.0 + prox * uProxGlow);
  vCoc = coc;
}
`;

export class EmberSwarm {
  readonly points: THREE.Points;

  constructor(uniforms: SharedUniforms, sets: InstanceSet[], count: number) {
    const rng = createRng(4242);
    // Weight crystal instances by approximate surface area (scale²).
    const pool: { set: InstanceSet; index: number; w: number }[] = [];
    let total = 0;
    for (const set of sets) {
      for (let i = 0; i < set.count; i++) {
        const sx = set.scale[i * 3];
        const sy = set.scale[i * 3 + 1];
        const w = sx * sy;
        total += w;
        pool.push({ set, index: i, w: total });
      }
    }

    const local = new Float32Array(count * 3);
    const offset = new Float32Array(count * 4);
    const scale = new Float32Array(count * 3);
    const quat = new Float32Array(count * 4);
    const rand = new Float32Array(count * 4);
    const v = new THREE.Vector3();

    for (let p = 0; p < count; p++) {
      const r = rng() * total;
      let lo = 0;
      let hi = pool.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (pool[mid].w < r) lo = mid + 1;
        else hi = mid;
      }
      const { set, index } = pool[lo];
      set.sampler(rng, v);
      local.set([v.x, v.y, v.z], p * 3);
      offset.set(set.offset.subarray(index * 4, index * 4 + 4), p * 4);
      scale.set(set.scale.subarray(index * 3, index * 3 + 3), p * 3);
      quat.set(set.quat.subarray(index * 4, index * 4 + 4), p * 4);
      rand.set([rng(), rng(), rng(), rng()], p * 4);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(local, 3));
    geo.setAttribute('aOffset', new THREE.BufferAttribute(offset, 4));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scale, 3));
    geo.setAttribute('aQuat', new THREE.BufferAttribute(quat, 4));
    geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 4));

    const material = new THREE.ShaderMaterial({
      vertexShader: swarmVertex,
      fragmentShader: particleFragment,
      uniforms: { ...uniforms },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }

  /** Skip the draw call entirely while nothing is transforming. */
  update(progress: number) {
    this.points.visible = progress > 0.0005;
  }
}
