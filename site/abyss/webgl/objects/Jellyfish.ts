import * as THREE from 'three';
import { CONFIG, type QualitySettings } from '../../config';
import type { SharedUniforms } from '../uniforms';
import { gaussian, mulberry32 } from '../world';
import { jellyGLSL, noiseGLSL, spriteFragment, uniformsGLSL, worldGLSL } from '../shaders/chunks';

/* -------------------------------------------------------------------------- */
/*  Population                                                                 */
/* -------------------------------------------------------------------------- */

export interface Population {
  count: number;
  inst: Float32Array; // offset.xy, z0, scale
  motion: Float32Array; // seed, pulse freq, pulse phase, yaw
  shape: Float32Array; // height, phiMax, tentacle length, species
  look: Float32Array; // tiltX, tiltZ, violet accent, brightness
}

/** Angle around the tube, biased towards the sides and the floor (+ = up). */
export function tubeAngle(rand: () => number) {
  const W = CONFIG.world;
  for (let i = 0; i < 12; i++) {
    let a = rand() * Math.PI * 2;
    if (Math.sin(a) > 0 && rand() < W.bottomBias) a = -a; // fold the upper half down
    const up = Math.sin(a);
    const accept = up < 0 ? 1 : 0.3 + 0.7 * Math.cos(a) ** 2; // keep the ceiling sparse
    if (rand() < accept) return a;
  }
  return -Math.PI / 2;
}

function buildPopulation(count: number): Population {
  const W = CONFIG.world;
  const J = CONFIG.jelly;
  const rand = mulberry32(20260917);

  const clusters = Array.from({ length: W.clusterCount }, () => {
    const a = tubeAngle(rand);
    const r = W.tubeInner + 2.5 + rand() * (W.tubeOuter - W.tubeInner - 4);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.82, z: rand() * W.window, spread: W.clusterSpread * (0.6 + rand() * 0.9) };
  });

  const inst = new Float32Array(count * 4);
  const motion = new Float32Array(count * 4);
  const shape = new Float32Array(count * 4);
  const look = new Float32Array(count * 4);
  const sp = J.species;

  for (let i = 0; i < count; i++) {
    let x: number;
    let y: number;
    let z: number;
    if (rand() < W.clusterShare) {
      const c = clusters[Math.floor(rand() * clusters.length)];
      x = c.x + gaussian(rand) * c.spread;
      y = c.y + gaussian(rand) * c.spread * 0.8;
      z = c.z + gaussian(rand) * c.spread * 2.2;
    } else {
      const a = tubeAngle(rand);
      const r = W.tubeInner + (W.tubeOuter - W.tubeInner) * Math.pow(rand(), 0.85);
      x = Math.cos(a) * r;
      y = Math.sin(a) * r * 0.82;
      z = rand() * W.window;
    }
    // keep the corridor around the path clear so the typography has contrast
    const rr = Math.hypot(x, y / 0.82);
    if (rr < W.tubeInner) {
      const k = (W.tubeInner + rand() * 1.5) / Math.max(rr, 1e-3);
      x *= k;
      y *= k;
    }
    z = ((z % W.window) + W.window) % W.window;

    // species
    const pick = rand() * (sp.moon + sp.bell + sp.comb);
    const species = pick < sp.moon ? 0 : pick < sp.moon + sp.bell ? 1 : 2;

    // scale: many small, few large; rare giants further out
    let scale = J.minScale + (J.maxScale - J.minScale) * Math.pow(rand(), 2.2);
    if (Math.hypot(x, y) > 12 && rand() < J.giantChance * 4) scale *= 1.8 + rand() * 1.2;
    if (species === 2) scale *= 0.62;

    let height: number;
    let phiMax: number;
    let tentacle: number;
    if (species === 0) {
      height = 0.36 + rand() * 0.12;
      phiMax = 1.4 + rand() * 0.12;
      tentacle = 0.42 + rand() * 0.3;
    } else if (species === 1) {
      height = 0.78 + rand() * 0.3;
      phiMax = 1.22 + rand() * 0.2;
      tentacle = 2.0 + rand() * 1.8;
    } else {
      height = 1.3 + rand() * 0.45;
      phiMax = Math.PI;
      tentacle = 0;
    }

    const o = i * 4;
    inst.set([x, y, z, scale], o);
    motion.set(
      [rand(), J.pulseSpeed[0] + rand() * (J.pulseSpeed[1] - J.pulseSpeed[0]) * (species === 2 ? 0.5 : 1), rand(), rand() * Math.PI * 2],
      o,
    );
    shape.set([height, phiMax, tentacle, species], o);
    const tilt = species === 2 ? 0.9 : 0.32;
    look.set(
      [
        THREE.MathUtils.clamp(gaussian(rand) * tilt, -1.2, 1.2),
        THREE.MathUtils.clamp(gaussian(rand) * tilt, -1.2, 1.2),
        rand(), // colour slot within the zone's palette
        0.55 + rand() * 0.75,
      ],
      o,
    );
  }
  return { count, inst, motion, shape, look };
}

/**
 * Landmark jellies: a few giants per zone, placed near the route so each
 * coloured water has its own encounter. Their window is one full cycle of
 * zones, so every giant always appears in the same water.
 */
export function buildGiants(perZone: number, behind: number): Population {
  const rand = mulberry32(5150);
  const zones = CONFIG.zones.length;
  const L = CONFIG.zoneLength;
  const count = perZone * zones;
  const inst = new Float32Array(count * 4);
  const motion = new Float32Array(count * 4);
  const shape = new Float32Array(count * 4);
  const look = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const zone = Math.floor(i / perZone);
    const k = i % perZone;
    const side = (zone + k) % 2 === 0 ? 1 : -1;
    const a = (side > 0 ? 0 : Math.PI) + side * (-0.15 - rand() * 0.45); // a little below the horizon
    const r = 8.5 + rand() * 4;
    // spread the encounters through the pure part of the zone
    const z = zone * L + L * (0.12 + 0.42 * k + rand() * 0.12) + behind;
    const bell = rand() < 0.7;
    const o = i * 4;
    inst.set([Math.cos(a) * r, Math.sin(a) * r * 0.82, z, 2.4 + rand() * 1.3], o);
    motion.set([rand(), 0.2 + rand() * 0.1, rand(), rand() * Math.PI * 2], o);
    shape.set(bell ? [0.85 + rand() * 0.2, 1.3, 2.8 + rand() * 1.2, 1] : [0.42, 1.45, 0.65, 0], o);
    look.set([gaussian(rand) * 0.18, gaussian(rand) * 0.18, k === 0 ? 0.3 : 0.7, 1.05], o);
  }
  return { count, inst, motion, shape, look };
}

/* -------------------------------------------------------------------------- */
/*  Geometry: one indexed mesh per organism (bell + tentacle and arm ribbons)  */
/*  `position` stores (kind, a, b): kind 0 bell (u, v), 1 tentacle (ti, s),    */
/*  2 oral arm (ai, s). The vertex shader builds the actual shape.             */
/* -------------------------------------------------------------------------- */

function tentacleAngle(i: number, n: number) {
  return (i + 0.5) / n;
}
function armAngle(i: number, n: number) {
  return i / n;
}

function buildOrganismGeometry(q: QualitySettings) {
  const [nu, nv] = q.bellSegments;
  const nt = q.tentacles;
  const ns = q.tentacleSegments;
  const na = q.oralArms;
  const nsa = Math.max(8, Math.round(ns * 0.65));

  const pos: number[] = [];
  const side: number[] = [];
  const idx: number[] = [];

  // bell (apex at v = 0, margin at v = 1)
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      pos.push(0, i / nu, j / nv);
      side.push(0);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const b = a + nu + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const ribbon = (kind: number, angle: number, segs: number) => {
    const base = pos.length / 3;
    for (let k = 0; k <= segs; k++) {
      const s = k / segs;
      pos.push(kind, angle, s, kind, angle, s);
      side.push(-1, 1);
    }
    for (let k = 0; k < segs; k++) {
      const a = base + k * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  };
  for (let i = 0; i < nt; i++) ribbon(1, tentacleAngle(i, nt), ns);
  for (let i = 0; i < na; i++) ribbon(2, armAngle(i, na), nsa);

  return { pos: new Float32Array(pos), side: new Float32Array(side), index: idx };
}

/* -------------------------------------------------------------------------- */
/*  Shaders                                                                    */
/* -------------------------------------------------------------------------- */

const organismVertex = /* glsl */ `
${uniformsGLSL}
${noiseGLSL}
${worldGLSL}
${jellyGLSL}

attribute float aSide;
uniform float uTentacleWidth;

varying vec3 vJ;
varying vec3 vN;
varying vec3 vV;
varying float vAtten;
varying float vProx;
varying float vCoc;
varying float vSide;
varying float vWidthAlpha;
varying vec4 vLook;   // accent, species, seed, spread
varying vec3 vRim;
varying vec3 vBody;
varying vec3 vAccent;

void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }

void main() {
  Jelly j = jellyInstance();
  float kind = position.x;
  float a = position.y;
  float s = position.z;
  float comb = isComb(aShape);
  if (j.emerge <= 0.001 || (kind > 0.5 && comb > 0.5) || j.d < -uBehind + 0.5) { hide(); return; }
  float along = kind < 0.5 ? 0.0 : s;

  vec3 local = jellyLocal(kind, a, s, j);
  vec3 world = jellyWorld(j, local, kind, along);

  // --- cursor: push the organism, bend filaments with their own local sample
  vec4 cClip = projectionMatrix * viewMatrix * vec4(j.center, 1.0);
  vec3 fc = fieldAt(cClip);
  vec3 push = screenToWorld(fc.xy, cClip.w);
  float prox = fc.z;
  if (kind > 0.5) {
    vec4 vClip = projectionMatrix * viewMatrix * vec4(world, 1.0);
    vec3 fv = fieldAt(vClip);
    // tips lag behind the bell and are swept by the local disturbance
    push = push * (1.0 - 0.55 * along) + screenToWorld(fv.xy, vClip.w) * along * 0.95;
    prox = max(prox, fv.z * along);
  }
  world += push;

  float widthAlpha = 1.0;
  vec3 N = vec3(0.0, 1.0, 0.0);
  if (kind < 0.5) {
    N = j.R * bellNormal(a, s, aShape);
  } else {
    // camera-facing ribbon: tangent from a second sample along the filament
    float ds = 0.035;
    float s2 = s < 1.0 - ds ? s + ds : s - ds;
    vec3 w2 = jellyWorld(j, jellyLocal(kind, a, s2, j), kind, s2) + push;
    vec3 tangent = normalize((w2 - world) * sign(s2 - s));
    vec3 toCam = normalize(cameraPosition - world);
    vec3 sideDir = normalize(cross(tangent, toCam) + 1e-5);
    float w = uTentacleWidth * j.scale * (1.0 - 0.72 * s) * (kind > 1.5 ? 3.2 : 1.0);
    float depth = max(-(viewMatrix * vec4(world, 1.0)).z, 0.05);
    float px = w * 2.0 * uProjScale / depth;
    float minPx = 1.35;
    if (px < minPx) {                         // keep sub-pixel filaments from shimmering
      widthAlpha = px / minPx;
      w *= minPx / max(px, 1e-4);
    }
    world += sideDir * w * aSide;
  }

  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = -mv.z;

  vJ = vec3(kind, a, s);
  vN = N;
  vV = cameraPosition - world;
  vSide = aSide;
  vWidthAlpha = widthAlpha;
  vProx = prox;
  vCoc = clamp((abs(depth - uFocus) - uFocusRange * 0.3) / uFocusRange, 0.0, 1.0);
  vAtten = j.emerge * fogFactor(depth) * nearFade(depth) * centerMask(cClip) * aLook.w;
  vLook = vec4(aLook.z, aShape.w, j.seed, screenSpread(cClip));
  vRim = j.rim;
  vBody = j.body;
  vAccent = j.accent;
}
`;

const organismFragment = /* glsl */ `
${uniformsGLSL}
${noiseGLSL}

uniform float uRim;
uniform float uMargin;
uniform float uBody;
uniform float uTentacleGlow;

varying vec3 vJ;
varying vec3 vN;
varying vec3 vV;
varying float vAtten;
varying float vProx;
varying float vCoc;
varying float vSide;
varying float vWidthAlpha;
varying vec4 vLook;
varying vec3 vRim;
varying vec3 vBody;
varying vec3 vAccent;

void main() {
  float kind = vJ.x;
  float a = vJ.y;
  float b = vJ.z;
  float species = vLook.y;
  float seed = vLook.z;

  // dissolve into particles: each patch fades exactly when its particles leave
  float lp = localProgress(dissolveKey(kind, a, b, seed, vLook.w));
  float vis = 1.0 - lp;
  if (vis <= 0.002 || vAtten <= 0.0005) discard;
  float front = smoothstep(0.0, 0.35, lp) * (1.0 - smoothstep(0.35, 1.0, lp));

  float t = uTime;
  vec3 col;
  float soft = 1.0 - vCoc * 0.55;   // out-of-focus organisms lose their fine detail

  if (kind < 0.5) {
    vec3 N = normalize(vN);
    vec3 V = normalize(vV);
    float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fres = pow(1.0 - ndv, mix(2.5, 1.25, vCoc));
    float th = a * TAU;
    float faceDim = gl_FrontFacing ? 1.0 : 0.7;

    if (species > 1.5) {
      // ctenophore: comb rows refracting travelling, iridescent light
      float rows = pow(abs(cos(th * 4.0)), 60.0) * smoothstep(0.04, 0.2, b) * smoothstep(0.97, 0.8, b);
      float wave = pow(max(0.5 + 0.5 * sin(b * 20.0 - t * 4.2 + seed * 30.0 + th), 0.0), 2.0);
      // real comb plates diffract light into travelling rainbows
      vec3 irid = rainbow(b * 1.4 - t * 0.35 + th * 0.16 + seed * 3.0);
      col = mix(vBody, vRim, 0.35) * (uBody * 0.6 + fres * uRim * 0.6) + irid * rows * (0.08 + wave * 0.95) * soft;
    } else {
      float margin = smoothstep(0.8, 1.0, b) * uMargin;
      float travel = 0.4 + 0.6 * pow(max(0.5 + 0.5 * sin(b * 9.0 - t * 1.8 + seed * 20.0), 0.0), 3.0);
      float canals = pow(abs(cos(th * 4.0 + seed * 6.0)), 34.0) * smoothstep(0.08, 0.85, b);
      float gonad = 0.0;
      if (species < 0.5) {
        // four horseshoe gonads of a moon jelly
        float lobe = 0.5 + 0.5 * cos(th * 4.0);
        gonad = smoothstep(0.075, 0.0, abs(b - 0.27 - 0.1 * lobe)) * smoothstep(0.15, 0.7, lobe);
      }
      vec3 body = mix(vBody, vRim, 0.3 + 0.45 * fres);
      col = body * (uBody + fres * uRim)
          + vRim * margin * travel
          + mix(vRim, vAccent, 0.6) * canals * 0.3 * travel * soft
          + vAccent * gonad * 0.34 * soft;
    }
    col *= faceDim;
  } else {
    float across = 1.0 - vSide * vSide;
    float fade = pow(clamp(1.0 - b, 0.0, 1.0), 1.35) * smoothstep(0.0, 0.05, b);
    if (kind < 1.5) {
      // nematocyst beads sparkle along the tentacles
      float beads = pow(max(0.5 + 0.5 * sin(b * 78.0 - t * 2.3 + seed * 40.0 + a * 31.0), 0.0), 10.0) * soft;
      col = mix(vRim, vBody, b * 0.75) * across * fade * uTentacleGlow * (0.5 + beads * 1.3);
    } else {
      float frill = 0.55 + 0.45 * sin(b * 26.0 + vSide * 2.2 - t * 0.7 + a * 12.0);
      col = mix(vAccent, vBody, 0.35 + 0.35 * sin(b * 3.0 + seed * 5.0)) * sqrt(max(across, 0.0)) * fade * uTentacleGlow * 0.7 * frill;
    }
    col *= vWidthAlpha;
  }

  float glow = uGlow * vAtten * (1.0 + vProx * uProxGlow) * (1.0 + uProgress * uTransformGlow * 0.5);
  col *= glow * vis * (1.0 + front * 0.9);
  gl_FragColor = vec4(col, 1.0);
}
`;

const dustVertex = /* glsl */ `
${uniformsGLSL}
${noiseGLSL}
${worldGLSL}
${jellyGLSL}

attribute vec4 aRnd;   // random direction (xyz) and a free random value
uniform float uDustSize;

varying vec3 vColor;
varying float vBokeh;

void main() {
  Jelly j = jellyInstance();
  float kind = position.x;
  float a = position.y;
  float b = position.z;
  float comb = isComb(aShape);
  if (comb > 0.5 && kind > 0.5) { kind = 0.0; b = fract(b * 1.618 + a); a = fract(a * 7.31); }
  vec4 cClip = projectionMatrix * viewMatrix * vec4(j.center, 1.0);
  float lp = localProgress(dissolveKey(kind, a, b, j.seed, screenSpread(cClip)));
  if (lp <= 0.0 || j.emerge <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  float along = kind < 0.5 ? 0.0 : b;
  vec3 rest = jellyWorld(j, jellyLocal(kind, a, b, j), kind, along);

  // release: burst outwards, then glide and settle into suspension
  float e = 1.0 - pow(clamp(1.0 - lp, 0.0, 1.0), 3.0);
  vec3 outward = normalize(rest - j.center + vec3(0.0, -0.05, 0.0));
  vec3 dir = normalize(aRnd.xyz * 2.0 - 1.0 + outward * 1.15);
  float dist = uDisperse * (j.scale * (1.4 + aRnd.w * 4.0) + aRnd.w * aRnd.x * 3.2 + 0.4);
  vec3 p = rest + dir * dist * e;
  p += flow(p * 0.32 + j.seed * 10.0, uTime * 0.8) * uDrift * 0.85 * e;
  p.y += sin(uTime * (0.25 + aRnd.w * 0.4) + aRnd.x * 30.0) * 0.18 * uDrift * e;

  vec4 clip = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec3 f = fieldAt(clip);
  p += screenToWorld(f.xy, clip.w) * 1.1;

  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = -mv.z;

  float energy, bokeh;
  float worldSize = uDustSize * (0.45 + fract(aRnd.w * 7.31) * 1.1) * (0.7 + 0.3 * j.scale);
  gl_PointSize = spriteSize(worldSize, depth, energy, bokeh);
  vBokeh = bokeh;

  float twinkle = 0.7 + 0.3 * sin(uTime * (0.8 + aRnd.y * 2.0) + aRnd.z * 50.0);
  float spark = 1.0 + (1.0 - e) * 2.5;   // freshly released motes flare
  vec3 tint = mix(j.rim, j.body, aRnd.y * 0.65);
  tint = mix(tint, j.accent, step(0.86, aRnd.z) * 0.8);
  float glow = uGlow * (1.0 + uTransformGlow) * (1.0 + f.z * uProxGlow);
  vColor = tint * 1.6 * lp * spark * twinkle * energy * glow
         * j.emerge * fogFactor(depth) * nearFade(depth) * centerMask(clip) * aLook.w;
}
`;

/* -------------------------------------------------------------------------- */

export class Jellyfish {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly dust: THREE.Points;
  readonly count: number;

  constructor(
    uniforms: SharedUniforms,
    quality: QualitySettings,
    opts: { population?: Population; window?: number; dustPer?: number; hero?: boolean } = {},
  ) {
    const pop = opts.population ?? buildPopulation(Math.round(CONFIG.density.jellyfish * quality.densityScale));
    const count = pop.count;
    this.count = count;
    // giants keep their own window (one cycle of zones) and ignore zone rarity
    const local: Record<string, THREE.IUniform> = {
      ...(uniforms as unknown as Record<string, THREE.IUniform>),
      ...(opts.window ? { uWindow: { value: opts.window } } : {}),
      ...(opts.hero ? { uHero: { value: 1 } } : {}),
    };

    const attrs = {
      aInst: new THREE.InstancedBufferAttribute(pop.inst, 4),
      aMotion: new THREE.InstancedBufferAttribute(pop.motion, 4),
      aShape: new THREE.InstancedBufferAttribute(pop.shape, 4),
      aLook: new THREE.InstancedBufferAttribute(pop.look, 4),
    };

    // --- organisms ---------------------------------------------------------
    const g = buildOrganismGeometry(quality);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
    geo.setAttribute('aSide', new THREE.BufferAttribute(g.side, 1));
    geo.setIndex(g.index);
    for (const [k, v] of Object.entries(attrs)) geo.setAttribute(k, v);
    geo.instanceCount = count;

    const material = new THREE.ShaderMaterial({
      uniforms: local,
      vertexShader: organismVertex,
      fragmentShader: organismFragment,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.frustumCulled = false;

    // --- the particles every organism can dissolve into ---------------------
    const per = opts.dustPer ?? Math.round(CONFIG.density.dustPerJelly * (0.55 + 0.45 * quality.particleScale));
    const dGeo = new THREE.InstancedBufferGeometry();
    const dPos = new Float32Array(per * 3);
    const dRnd = new Float32Array(per * 4);
    const rand = mulberry32(99173);
    const nt = quality.tentacles;
    const na = quality.oralArms;
    for (let i = 0; i < per; i++) {
      const r = rand();
      let kind: number;
      let a: number;
      let b: number;
      if (r < 0.56) {
        kind = 0;
        a = rand();
        // area-weighted down the dome, extra density at the glowing margin
        b = rand() < 0.3 ? 0.82 + rand() * 0.18 : Math.acos(1 - rand() * (1 - Math.cos(1.4))) / 1.4;
      } else if (r < 0.88) {
        kind = 1;
        a = tentacleAngle(Math.floor(rand() * nt), nt);
        b = Math.pow(rand(), 1.3);
      } else {
        kind = 2;
        a = armAngle(Math.floor(rand() * na), na);
        b = rand();
      }
      dPos.set([kind, a, b], i * 3);
      dRnd.set([rand(), rand(), rand(), rand()], i * 4);
    }
    dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    dGeo.setAttribute('aRnd', new THREE.BufferAttribute(dRnd, 4));
    for (const [k, v] of Object.entries(attrs)) dGeo.setAttribute(k, v); // shared instance buffers
    dGeo.instanceCount = count;

    const dustMaterial = new THREE.ShaderMaterial({
      uniforms: { ...local, uDustSize: { value: 0.05 } },
      vertexShader: dustVertex,
      fragmentShader: spriteFragment,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.dust = new THREE.Points(dGeo, dustMaterial);
    this.dust.frustumCulled = false;
    this.dust.visible = false;

    this.group.add(this.mesh, this.dust);
  }

  update(progress: number) {
    // the particle pass costs nothing while the organisms are intact
    this.dust.visible = progress > 0.0005;
  }
}
