import * as THREE from 'three';
import { CONFIG } from '../../config';
import { createRng, lerp, smoothstep, type Rng } from '../world';
import {
  createCrystalCluster,
  createLoneShard,
  createRock,
  createSurfaceSampler,
} from '../geometry/crystalGeometry';
import { fragmentCommon, vertexCommon } from '../shaders/chunks';
import type { SharedUniforms } from '../uniforms';

/* ------------------------------------------------------------------------- */
/*  Shaders                                                                  */
/* ------------------------------------------------------------------------- */

const vertexShader = /* glsl */ `
${vertexCommon}

attribute vec4 aOffset;   // lateral offset, base z, sink, seed
attribute vec3 aScale;
attribute vec4 aQuat;
attribute vec3 aBary;
attribute vec3 aShardCenter;

varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vBary;
varying vec3 vLocal;
varying float vProx;
varying float vSeed;
varying float vFade;

void main() {
  float fade;
  vec3 origin = instanceOrigin(aOffset, fade);
  vec3 s = aScale * mix(0.3, 1.0, fade);

  vec3 wp = origin + qrot(aQuat, position * s);
  vec3 wc = origin + qrot(aQuat, aShardCenter * s);

  // Each shard is displaced rigidly by the cursor field evaluated at its centre,
  // with a little extra lean towards its tip so clusters "part" organically.
  float prox;
  vec3 push = cursorField(wc, prox);
  float lean = clamp(position.y / 3.0, 0.0, 1.0);
  wp += push * (0.8 + 0.35 * lean);

#ifdef CRYSTAL
  // While burning away, the surface swells very slightly along its normal.
  float lp = localProgress(dissolveKey(position, aOffset.w));
  wp += qrot(aQuat, normal) * lp * 0.06;
#endif

  vWorld = wp;
  vNormal = normalize(qrot(aQuat, normal / aScale));
  vBary = aBary;
  vLocal = position;
  vProx = prox;
  vSeed = aOffset.w;
  vFade = fade;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const fragmentShader = /* glsl */ `
${fragmentCommon}

uniform vec3 uAlbedo;
uniform float uShininess;
uniform float uF0;
uniform float uEnvGain;
uniform float uRipple;
uniform float uEdgeScale;
uniform float uBaseScale;

varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vBary;
varying vec3 vLocal;
varying float vProx;
varying float vSeed;
varying float vFade;

void main() {
#ifdef CRYSTAL
  float lp = localProgress(dissolveKey(vLocal, vSeed));
  if (lp > 0.12) discard;
  float burn = smoothstep(0.0, 0.12, lp);
#else
  float burn = 0.0;
#endif

  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vNormal);

  // Conchoidal ripples: a faint low-frequency wobble of the facet normal,
  // which makes reflections slide across each face like volcanic glass.
  vec3 q = vLocal * 3.1 + vSeed * 17.0;
  vec3 ripple = vec3(vnoise3(q), vnoise3(q + 5.2), vnoise3(q + 11.7)) - 0.5;
  N = normalize(N + ripple * uRipple);

  float NdV = clamp(dot(N, V), 0.0, 1.0);
  float F = uF0 + (1.0 - uF0) * pow(1.0 - NdV, 5.0);
  vec3 R = reflect(-V, N);

  // Volcanic glass is almost pure reflection: dark where a facet faces you,
  // bright sheens where it catches the cool overhead light or the warm horizon.
  vec3 col = reflectionEnv(R) * F * uEnvGain;

  // Cool key light: sharp specular sheen that carves the facets.
  vec3 L = normalize(uKeyDir);
  vec3 H = normalize(L + V);
  float NdL = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), uShininess) * (uShininess + 8.0) / 80.0;
  col += uAlbedo * (NdL * 0.6 + 0.08) * uKeyColor;
  col += uKeyColor * spec * (0.15 + F) * 0.5;

  // Cursor light — an actual point light with a tight lobe, not a sprite.
  vec3 Lc = uCursorWorld - vWorld;
  float dc = length(Lc);
  Lc /= max(dc, 1e-3);
  float att = uCursorLight / (1.0 + dc * dc * 0.12);
  vec3 Hc = normalize(Lc + V);
  col += uAmber * (pow(max(dot(N, Hc), 0.0), max(uShininess * 0.5, 48.0)) * 1.6 * (0.25 + F) + max(dot(N, Lc), 0.0) * 0.02) * att;
  // near the cursor the glass mirrors a warm glow (lit facets, not outlines);
  // per-pixel falloff, so large faces grade softly instead of lighting flat
  float px = screenProx();
  col += uAmber * px * uProxGlow * (F * 0.5 + 0.012);

  // faint silhouette rim from the hazy air behind
  col += mix(uHorizon * 4.0, uKeyColor * 0.05, 0.5) * pow(1.0 - NdV, 3.0) * uEnvGain;

  // Facet edges (hidden diagonals carry bary >= 1, so they never trigger).
  vec3 bw = fwidth(vBary);
  vec3 bs = smoothstep(vec3(0.0), bw * 1.1, vBary);
  float edge = 1.0 - min(min(bs.x, bs.y), bs.z);
  float dist = length(vWorld - cameraPosition);
  edge *= 1.0 - smoothstep(8.0, 34.0, dist);
  // tiny on-screen facets would turn into wireframe: fade their edges out
  edge *= 1.0 - smoothstep(0.06, 0.25, max(bw.x, max(bw.y, bw.z)));

  // Fissure glow right where the formation meets the ground; only some smoulder.
  float smoulder = smoothstep(0.55, 0.95, fract(vSeed * 7.13));
  float pocket = vnoise3(vLocal * 2.7 + vSeed * 40.0 + vec3(0.0, uTime * 0.15, 0.0));
  float baseGlow = exp(-max(vLocal.y + 0.25, 0.0) * 5.0) * smoulder * (0.2 + pocket);

  float heat = 1.0 + uProgress * 1.2;
  vec3 emi = uAmber * (
      edge * uEdgeGlow * uEdgeScale * (0.3 + max(vProx, px) * 3.0) * heat
    + baseGlow * uBaseGlow * uBaseScale * 0.35 * heat
  );
  // Burning rim right before a patch dissolves into embers.
  emi += mix(uEmberDeep, uEmberCore, burn * burn) * burn * 3.2;
  col += emi;

  col = applyFog(col, vWorld);
  // Blend into the atmosphere at the far, recycled edge of the world.
  col = mix(atmosphere(-V), col, vFade);
  gl_FragColor = vec4(col, 1.0);
}
`;

/* ------------------------------------------------------------------------- */
/*  Placement                                                                */
/* ------------------------------------------------------------------------- */

export interface InstanceSet {
  geometry: THREE.BufferGeometry;
  sampler: (rng: Rng, out: THREE.Vector3) => THREE.Vector3;
  offset: Float32Array;
  scale: Float32Array;
  quat: Float32Array;
  count: number;
}

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _axis = new THREE.Vector3();

type Placer = (rng: Rng, i: number, out: { d: number; z: number; sink: number; scale: THREE.Vector3; quat: THREE.Quaternion }) => void;

const WRAP = CONFIG.world.wrap;

const placeCluster: Placer = (rng, _i, o) => {
  const side = rng() < 0.5 ? -1 : 1;
  const r = rng();
  let ad: number;
  if (r < 0.18) ad = lerp(1.8, 5.5, rng());
  else if (r < 0.82) ad = lerp(4.5, 26, Math.pow(rng(), 0.85));
  else ad = lerp(26, 52, rng());
  const sideF = smoothstep(2.5, 13, ad);
  let size = lerp(0.45, 1.3, Math.pow(rng(), 1.5)) * lerp(0.42, 1.25, sideF);
  size *= 1 + smoothstep(20, 46, ad) * 0.7;
  if (ad < 4.5) size *= 0.6;
  o.d = side * ad;
  o.z = -rng() * WRAP;
  o.sink = lerp(0.05, 0.35, rng()) * size;
  o.scale.set(size * lerp(0.85, 1.25, rng()), size * lerp(0.8, 1.3, rng()), size * lerp(0.85, 1.25, rng()));
  // lean the walls in towards the corridor for a framed, cinematic silhouette
  _e.set((rng() - 0.5) * 0.3, rng() * Math.PI * 2, 0);
  _q.setFromEuler(_e);
  _q2.setFromAxisAngle(_axis.set(0, 0, 1), side * lerp(0.05, 0.38, rng()) * sideF);
  o.quat.copy(_q2).multiply(_q);
};

/** Few, large formations close to the corridor: the blurred foreground layer. */
const placeMonolith: Placer = (rng, _i, o) => {
  const side = rng() < 0.5 ? -1 : 1;
  const ad = lerp(5.5, 15, rng());
  const size = lerp(1.4, 2.4, rng());
  o.d = side * ad;
  o.z = -rng() * WRAP;
  o.sink = lerp(0.2, 0.5, rng()) * size;
  o.scale.set(size * lerp(0.9, 1.2, rng()), size * lerp(0.85, 1.2, rng()), size * lerp(0.9, 1.2, rng()));
  _e.set((rng() - 0.5) * 0.2, rng() * Math.PI * 2, 0);
  _q.setFromEuler(_e);
  _q2.setFromAxisAngle(_axis.set(0, 0, 1), side * lerp(0.1, 0.3, rng()));
  o.quat.copy(_q2).multiply(_q);
};

const placeDebris: Placer = (rng, _i, o) => {
  const side = rng() < 0.5 ? -1 : 1;
  const ad = lerp(0.6, 16, Math.pow(rng(), 1.25));
  const size = lerp(0.14, 0.42, Math.pow(rng(), 1.4)) * (1 + smoothstep(6, 16, ad) * 0.8);
  o.d = side * ad;
  o.z = -rng() * WRAP;
  o.sink = lerp(0.0, 0.25, rng()) * size;
  o.scale.set(size, size * lerp(0.7, 1.3, rng()), size);
  _e.set((rng() - 0.5) * 2.2, rng() * Math.PI * 2, (rng() - 0.5) * 2.2);
  o.quat.setFromEuler(_e);
};

const placeRock: Placer = (rng, _i, o) => {
  const side = rng() < 0.5 ? -1 : 1;
  const ad = lerp(0.3, 46, Math.pow(rng(), 0.95));
  const sideF = smoothstep(3, 14, ad);
  const size = lerp(0.18, 1.1, Math.pow(rng(), 2.2)) * lerp(0.5, 1.9, sideF);
  o.d = side * ad;
  o.z = -rng() * WRAP;
  o.sink = lerp(0.1, 0.35, rng()) * size;
  o.scale.set(size * lerp(0.8, 1.5, rng()), size * lerp(0.6, 1.2, rng()), size * lerp(0.8, 1.5, rng()));
  _e.set((rng() - 0.5) * 0.6, rng() * Math.PI * 2, (rng() - 0.5) * 0.6);
  o.quat.setFromEuler(_e);
};

function buildSet(base: THREE.BufferGeometry, count: number, rng: Rng, place: Placer): InstanceSet {
  const offset = new Float32Array(count * 4);
  const scale = new Float32Array(count * 3);
  const quat = new Float32Array(count * 4);
  const o = { d: 0, z: 0, sink: 0, scale: new THREE.Vector3(), quat: new THREE.Quaternion() };
  for (let i = 0; i < count; i++) {
    place(rng, i, o);
    offset.set([o.d, o.z, o.sink, rng()], i * 4);
    scale.set([o.scale.x, o.scale.y, o.scale.z], i * 3);
    quat.set([o.quat.x, o.quat.y, o.quat.z, o.quat.w], i * 4);
  }
  return { geometry: base, sampler: createSurfaceSampler(base), offset, scale, quat, count };
}

function toInstanced(set: InstanceSet): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  for (const name of ['position', 'normal', 'aBary', 'aShardCenter']) {
    g.setAttribute(name, set.geometry.getAttribute(name));
  }
  g.setAttribute('aOffset', new THREE.InstancedBufferAttribute(set.offset, 4));
  g.setAttribute('aScale', new THREE.InstancedBufferAttribute(set.scale, 3));
  g.setAttribute('aQuat', new THREE.InstancedBufferAttribute(set.quat, 4));
  g.instanceCount = set.count;
  return g;
}

/* ------------------------------------------------------------------------- */
/*  Formations: clusters, debris and rocks — all GPU instanced                */
/* ------------------------------------------------------------------------- */

export class Formations {
  readonly group = new THREE.Group();
  readonly crystalSets: InstanceSet[] = [];
  readonly crystalMaterial: THREE.ShaderMaterial;
  readonly rockMaterial: THREE.ShaderMaterial;

  constructor(uniforms: SharedUniforms, densityScale: number) {
    const rng = createRng(1337);
    const D = CONFIG.density;

    this.crystalMaterial = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      defines: { CRYSTAL: '' },
      uniforms: {
        ...uniforms,
        uAlbedo: { value: new THREE.Color(CONFIG.colors.obsidian) },
        uShininess: { value: 160 },
        uF0: { value: 0.05 },
        uEnvGain: { value: 1.0 },
        uRipple: { value: 0.06 },
        uEdgeScale: { value: 1.0 },
        uBaseScale: { value: 1.0 },
      },
    });
    this.rockMaterial = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        ...uniforms,
        uAlbedo: { value: new THREE.Color(CONFIG.colors.rock) },
        uShininess: { value: 42 },
        uF0: { value: 0.035 },
        uEnvGain: { value: 0.4 },
        uRipple: { value: 0.3 },
        uEdgeScale: { value: 0.2 },
        uBaseScale: { value: 0.0 },
      },
    });

    // Four distinct cluster archetypes + one debris shard + two rock shapes.
    const clusterCount = Math.round(D.clusters * densityScale);
    const variants = [7, 9, 5, 11].map((n) => createCrystalCluster(rng, n));
    variants.forEach((geo, i) => {
      const n = Math.round(clusterCount / variants.length);
      const set = buildSet(geo, n, createRng(100 + i), placeCluster);
      this.crystalSets.push(set);
      this.addMesh(set, this.crystalMaterial);
    });

    const monoliths = buildSet(variants[1], Math.max(12, Math.round(D.monoliths * densityScale)), createRng(150), placeMonolith);
    this.crystalSets.push(monoliths);
    this.addMesh(monoliths, this.crystalMaterial);

    const debris = buildSet(createLoneShard(rng), Math.round(D.debris * Math.max(densityScale, 0.7)), createRng(200), placeDebris);
    this.crystalSets.push(debris);
    this.addMesh(debris, this.crystalMaterial);

    const rockCount = Math.round(D.rocks * densityScale);
    [createRock(rng), createRock(rng)].forEach((geo, i) => {
      const set = buildSet(geo, Math.round(rockCount / 2), createRng(300 + i), placeRock);
      this.addMesh(set, this.rockMaterial);
    });
  }

  private addMesh(set: InstanceSet, material: THREE.ShaderMaterial) {
    const mesh = new THREE.Mesh(toInstanced(set), material);
    // Instances are laid out on the GPU, so CPU bounds are meaningless.
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }
}
