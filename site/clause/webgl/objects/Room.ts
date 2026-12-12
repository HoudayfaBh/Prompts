import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { CONFIG } from '../../config';
import { NOISE, FOG } from '../shaders/noise';

const PAL = CONFIG.palette;
const v3 = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
export const lightUniforms = {
  uSun: { value: v3(PAL.sun) },
  uShade: { value: v3(PAL.shade) },
  uAlbedo: { value: v3(PAL.concrete) },
};

/**
 * The rotunda: board-formed concrete walls with tie holes, a ceiling with an
 * off-centre oculus, a light shaft, drifting dust, a column, and a polished
 * concrete floor with a blurred planar reflection.
 *
 * Surfaces are unlit ShaderMaterials with hand-authored "baked" lighting so
 * the mood is fully art-directed and cheap; only the eyewear uses PBR.
 */

const R = CONFIG.room;
export const ROOM_HEIGHT = 5.4;
const OCULUS = new THREE.Vector3(R.oculus.x, ROOM_HEIGHT, R.oculus.z);
const POOL = new THREE.Vector4(R.oculus.x + 1.1, R.oculus.z + 2.6, 3.4, 2.4);

export const fogUniforms = {
  uFogColor: { value: new THREE.Color(PAL.fog[0], PAL.fog[1], PAL.fog[2]) },
  uFogDensity: { value: 0.045 },
};

const VERT = /* glsl */ `
varying vec3 vW;
varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const CONCRETE_FRAG = /* glsl */ `
uniform float uKind;       // 0 wall, 1 pillar, 2 ceiling
uniform vec3 uLight;       // sky light position (above the oculus)
uniform float uOculusR;
uniform float uHeight;
uniform vec3 uRoomC;
uniform float uRoomR;
uniform vec3 uPillar;      // x, z, radius
uniform vec4 uPool;
uniform vec3 uSun;
uniform vec3 uShade;
uniform vec3 uAlbedo;
varying vec3 vW;
varying vec3 vN;
${NOISE}
${FOG}
void main() {
  vec3 N = normalize(gl_FrontFacing ? vN : -vN);
  vec3 p = vW;
  float big = fbm(p * 0.32);
  float mid = fbm3(p * 2.3);
  float fine = vnoise(p * 26.0);
  float tone = 0.78 + big * 0.34 + (mid - 0.5) * 0.14 + (fine - 0.5) * 0.06;
  vec3 base = uAlbedo * tone;

  if (uKind < 1.5) {
    // Board-formed panels mapped on the cylinder (arc length × height).
    vec2 c = p.xz - (uKind < 0.5 ? uRoomC.xz : uPillar.xy);
    float rad = uKind < 0.5 ? uRoomR : uPillar.z;
    vec2 pw = vec2(1.8, 0.9);
    vec2 g = vec2(atan(c.y, c.x) * rad, p.y) / pw;
    vec2 f = abs(fract(g) - 0.5);
    float seam = max(smoothstep(0.493, 0.5, f.x), smoothstep(0.488, 0.5, f.y) * 0.65);
    base *= 1.0 - seam * 0.2;
    base *= 0.93 + 0.12 * hash12(floor(g));
    vec2 hole = (fract(g * 2.0) - 0.5) * pw * 0.5;
    base *= 1.0 - (1.0 - smoothstep(0.016, 0.026, length(hole))) * 0.4;
    // faint vertical streaks (water staining)
    base *= 0.96 + 0.06 * vnoise(vec3(g.x * 9.0, p.y * 0.25, 1.0));
  }

  vec3 toL = uLight - p;
  float d = length(toL);
  float lam = max(dot(N, toL / d), 0.0);
  float direct = lam * 3.2 / (1.0 + d * d * 0.09);
  float pool = exp(-length(p.xz - uPool.xy) * 0.22);
  float bounce = 0.16 + 0.2 * exp(-p.y * 0.5) * (0.35 + pool);
  float ao = mix(0.5, 1.0, smoothstep(0.0, 1.1, p.y));

  if (uKind > 1.5) {
    float r = length(p.xz - uLight.xz);
    float rim = exp(-max(r - uOculusR, 0.0) * 0.75);
    direct = rim * 0.9;
    bounce = 0.09 + 0.05 * pool;
    ao = 1.0;
  } else {
    ao *= mix(1.0, 0.62, smoothstep(uHeight - 1.6, uHeight, p.y));
    if (uKind > 0.5) {
      // contact shadow where the column meets the floor
      ao *= mix(0.65, 1.0, smoothstep(0.0, 0.7, p.y));
    }
  }
  vec3 col = base * (bounce * uShade + direct * uSun) * ao;
  col = applyFog(col, length(p - cameraPosition));
  gl_FragColor = vec4(col, 1.0);
}`;

const FLOOR_VERT = /* glsl */ `
uniform mat4 textureMatrix;
varying vec4 vUv;
varying vec3 vW;
void main() {
  vUv = textureMatrix * vec4(position, 1.0);
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FLOOR_FRAG = /* glsl */ `
uniform vec3 color;
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
uniform vec4 uPool;
uniform vec3 uRoomC;
uniform float uRoomR;
uniform vec3 uPillar;
uniform float uReflect;
uniform vec3 uSun;
uniform vec3 uShade;
varying vec4 vUv;
varying vec3 vW;
${NOISE}
${FOG}
void main() {
  vec3 p = vW;
  float big = fbm(vec3(p.xz * 0.22, 0.0));
  float mid = fbm3(vec3(p.xz * 1.7, 3.0));
  float fine = vnoise(vec3(p.xz * 34.0, 1.0));
  float tone = 0.8 + big * 0.3 + (mid - 0.5) * 0.16 + (fine - 0.5) * 0.07;
  vec3 alb = vec3(0.5, 0.496, 0.49) * tone;
  vec2 g = (p.xz + vec2(0.0, 1.6)) / 3.2;
  vec2 f = abs(fract(g) - 0.5);
  alb *= 1.0 - max(smoothstep(0.495, 0.5, f.x), smoothstep(0.495, 0.5, f.y)) * 0.28;

  vec2 q = (p.xz - uPool.xy) / uPool.zw;
  float pool = exp(-dot(q, q) * 1.5);
  float rc = length(p.xz - uRoomC.xz);
  float edge = smoothstep(uRoomR, uRoomR - 5.0, rc);
  float pd = length(p.xz - uPillar.xy) - uPillar.z;
  float pao = smoothstep(0.0, 1.4, pd);
  vec3 light = ((0.16 + 0.2 * edge) * uShade + pool * 0.95 * uSun) * mix(0.45, 1.0, pao);
  vec3 col = alb * light;

  vec3 V = normalize(cameraPosition - p);
  float fres = 0.05 + 0.95 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
  float smudge = fbm3(vec3(p.xz * 0.6, 7.0));
  vec2 uv = vUv.xy / vUv.w;
  vec2 warp = (vec2(vnoise(vec3(p.xz * 5.0, 2.0)), vnoise(vec3(p.xz * 5.0, 9.0))) - 0.5) * 0.008;
  float rad = mix(1.5, 8.0, smudge);
  vec3 refl = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.39996;
    float r = sqrt((float(i) + 0.5) / 12.0) * rad;
    refl += texture2D(tDiffuse, uv + warp + vec2(cos(a), sin(a)) * r * uTexel).rgb;
  }
  refl /= 12.0;
  float rs = (0.2 + 0.62 * fres) * mix(1.0, 0.55, smudge) * uReflect;
  col = col * (1.0 - rs * 0.45) + refl * rs;
  col = applyFog(col, length(p - cameraPosition));
  gl_FragColor = vec4(col, 1.0);
}`;

const SHAFT_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const SHAFT_FRAG = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
${NOISE}
void main() {
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float v = vUv.y;
  float vert = smoothstep(0.0, 0.45, v) * smoothstep(1.0, 0.9, v);
  float streak = fbm3(vec3(vUv.x * 18.0, v * 1.6 - uTime * 0.02, uTime * 0.025));
  float a = pow(facing, 2.2) * vert * (0.35 + streak) * uIntensity;
  gl_FragColor = vec4(vec3(1.0, 0.985, 0.96), a);
}`;

const MOTE_VERT = /* glsl */ `
attribute vec3 aSeed;
uniform float uTime;
uniform float uFocus;
uniform float uAperture;
uniform float uPx;
uniform vec3 uShaftTop;
uniform vec3 uShaftBottom;
uniform float uShaftR;
varying float vAlpha;
void main() {
  vec3 p = position;
  p.y = mod(p.y + uTime * 0.03 * (0.3 + aSeed.x), 5.0) + 0.1;
  p.x += sin(uTime * 0.11 + aSeed.y * 6.283) * 0.35;
  p.z += cos(uTime * 0.09 + aSeed.z * 6.283) * 0.35;
  vec3 ab = uShaftBottom - uShaftTop;
  float t = clamp(dot(p - uShaftTop, ab) / dot(ab, ab), 0.0, 1.0);
  float dShaft = length(p - (uShaftTop + ab * t));
  float inShaft = 1.0 - smoothstep(uShaftR * 0.6, uShaftR * 1.15, dShaft);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float dist = -mv.z;
  float coc = abs(dist - uFocus) / max(dist, 0.1) * uAperture;
  gl_PointSize = (1.1 + coc) * uPx;
  vAlpha = (0.25 + 0.75 * aSeed.x) * (0.18 + inShaft) / (1.0 + coc * coc * 0.12);
  gl_Position = projectionMatrix * mv;
}`;
const MOTE_FRAG = /* glsl */ `
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float m = smoothstep(0.5, 0.15, d);
  gl_FragColor = vec4(vec3(1.0, 0.99, 0.97), m * vAlpha * 0.55);
}`;

export class Room {
  readonly group = new THREE.Group();
  readonly floor: Reflector;
  private shaft: THREE.ShaderMaterial;
  readonly motes: THREE.ShaderMaterial;
  private reflectionScale: number;

  constructor(reflectionScale: number) {
    const roomC = new THREE.Vector3(0, 0, R.centerZ);
    const pillar = new THREE.Vector3(R.pillar.x, R.pillar.z, R.pillar.r);
    const shared = {
      uLight: { value: OCULUS.clone().add(new THREE.Vector3(0, 1.5, 0)) },
      uOculusR: { value: R.oculus.r },
      uHeight: { value: ROOM_HEIGHT },
      uRoomC: { value: roomC },
      uRoomR: { value: R.radius },
      uPillar: { value: pillar },
      uPool: { value: POOL },
      ...fogUniforms,
      ...lightUniforms,
    };
    const concrete = (kind: number, side: THREE.Side) =>
      new THREE.ShaderMaterial({
        uniforms: { ...shared, uKind: { value: kind } },
        vertexShader: VERT,
        fragmentShader: CONCRETE_FRAG,
        side,
      });

    // Walls
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R.radius, R.radius, ROOM_HEIGHT, 160, 1, true), concrete(0, THREE.BackSide));
    wall.position.set(0, ROOM_HEIGHT / 2, R.centerZ);
    this.group.add(wall);

    // Ceiling with an off-centre oculus
    const ceilShape = new THREE.Shape();
    ceilShape.absarc(0, 0, R.radius + 0.1, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    // shape is in XY; rotateX(π/2) maps shape +Y → world +Z
    hole.absarc(R.oculus.x, R.oculus.z - R.centerZ, R.oculus.r, 0, Math.PI * 2, true);
    ceilShape.holes.push(hole);
    const ceilGeo = new THREE.ShapeGeometry(ceilShape, 96);
    ceilGeo.rotateX(Math.PI / 2);
    const ceiling = new THREE.Mesh(ceilGeo, concrete(2, THREE.DoubleSide));
    ceiling.position.set(0, ROOM_HEIGHT, R.centerZ);
    this.group.add(ceiling);

    // Oculus well + sky
    const wellH = 1.3;
    const well = new THREE.Mesh(
      new THREE.CylinderGeometry(R.oculus.r, R.oculus.r, wellH, 96, 1, true),
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: /* glsl */ `
          varying vec3 vW;
          uniform float uBase;
          uniform float uTop;
          uniform vec3 uSun;
          ${NOISE}
          void main() {
            float k = clamp((vW.y - uBase) / uTop, 0.0, 1.0);
            float n = 0.85 + 0.3 * fbm3(vW * 1.4);
            gl_FragColor = vec4(vec3(mix(0.55, 2.6, k * k)) * n * uSun, 1.0);
          }`,
        uniforms: { uBase: { value: ROOM_HEIGHT }, uTop: { value: wellH }, uSun: lightUniforms.uSun },
        side: THREE.BackSide,
      }),
    );
    well.position.set(OCULUS.x, ROOM_HEIGHT + wellH / 2, OCULUS.z);
    this.group.add(well);
    const sky = new THREE.Mesh(new THREE.CircleGeometry(R.oculus.r, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2 * PAL.sun[0], 4.2 * PAL.sun[1], 4.2 * PAL.sun[2]), side: THREE.DoubleSide, fog: false }));
    sky.rotation.x = Math.PI / 2;
    sky.position.set(OCULUS.x, ROOM_HEIGHT + wellH, OCULUS.z);
    this.group.add(sky);

    // Column
    const col = new THREE.Mesh(new THREE.CylinderGeometry(R.pillar.r, R.pillar.r, ROOM_HEIGHT, 72, 1, true), concrete(1, THREE.FrontSide));
    col.position.set(R.pillar.x, ROOM_HEIGHT / 2, R.pillar.z);
    this.group.add(col);

    // Window slits on the far wall
    const slitMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.05 * PAL.sun[0], 1.05 * PAL.sun[1], 1.05 * PAL.sun[2]), fog: true });
    for (let i = 0; i < 7; i++) {
      const a = THREE.MathUtils.degToRad(-158 + i * 3.2);
      const r = R.radius - 0.03;
      const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 1.1), slitMat);
      slit.position.set(Math.cos(a) * r, 2.75 + (i % 2) * 0.0, R.centerZ + Math.sin(a) * r);
      slit.lookAt(0, 2.75, R.centerZ);
      this.group.add(slit);
    }

    // Floor with blurred planar reflection
    const floorUniforms = {
      color: { value: new THREE.Color(0x7f7f7f) },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      uTexel: { value: new THREE.Vector2(1 / 512, 1 / 512) },
      uReflect: { value: 1 },
      uPool: { value: POOL },
      uRoomC: { value: roomC },
      uRoomR: { value: R.radius },
      uPillar: { value: pillar },
      uFogColor: fogUniforms.uFogColor,
      uFogDensity: fogUniforms.uFogDensity,
      uSun: lightUniforms.uSun,
      uShade: lightUniforms.uShade,
    };
    this.floor = new Reflector(new THREE.CircleGeometry(R.radius + 0.2, 96), {
      textureWidth: 512,
      textureHeight: 512,
      clipBias: 0.002,
      multisample: 0,
      shader: { name: 'PolishedConcrete', uniforms: floorUniforms, vertexShader: FLOOR_VERT, fragmentShader: FLOOR_FRAG },
    });
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.set(0, 0, R.centerZ);
    this.reflectionScale = reflectionScale;
    // The shader's own uniforms (fog, pool) are cloned by Reflector; re-link fog so it stays shared.
    const fm = this.floor.material as THREE.ShaderMaterial;
    fm.uniforms.uFogColor = fogUniforms.uFogColor;
    fm.uniforms.uFogDensity = fogUniforms.uFogDensity;
    fm.uniforms.uSun = lightUniforms.uSun;
    fm.uniforms.uShade = lightUniforms.uShade;
    this.group.add(this.floor);

    // Light shaft from the oculus to the floor pool
    const top = OCULUS.clone();
    const bottom = new THREE.Vector3(POOL.x, 0, POOL.y);
    const axis = new THREE.Vector3().subVectors(top, bottom);
    this.shaft = new THREE.ShaderMaterial({
      vertexShader: SHAFT_VERT,
      fragmentShader: SHAFT_FRAG,
      uniforms: { uTime: { value: 0 }, uIntensity: { value: 0.085 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(R.oculus.r * 0.96, R.oculus.r * 1.18, axis.length(), 64, 1, true), this.shaft);
    shaft.position.copy(top).add(bottom).multiplyScalar(0.5);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize());
    shaft.renderOrder = 5;
    this.group.add(shaft);

    // Dust
    const count = 900;
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const inShaft = i < count * 0.6;
      const t = Math.random();
      const c = inShaft ? new THREE.Vector3().lerpVectors(bottom, top, t) : new THREE.Vector3((Math.random() - 0.5) * 14, t * 5, (Math.random() - 0.5) * 10 - 1);
      const rr = inShaft ? Math.sqrt(Math.random()) * R.oculus.r : 0;
      const a = Math.random() * Math.PI * 2;
      pos[i * 3] = c.x + Math.cos(a) * rr;
      pos[i * 3 + 1] = c.y;
      pos[i * 3 + 2] = c.z + Math.sin(a) * rr;
      seed[i * 3] = Math.random();
      seed[i * 3 + 1] = Math.random();
      seed[i * 3 + 2] = Math.random();
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    mg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    this.motes = new THREE.ShaderMaterial({
      vertexShader: MOTE_VERT,
      fragmentShader: MOTE_FRAG,
      uniforms: {
        uTime: { value: 0 }, uFocus: { value: 5 }, uAperture: { value: 10 }, uPx: { value: 1 },
        uShaftTop: { value: top }, uShaftBottom: { value: bottom }, uShaftR: { value: R.oculus.r },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const motes = new THREE.Points(mg, this.motes);
    motes.frustumCulled = false;
    motes.renderOrder = 6;
    this.group.add(motes);
  }

  setSize(w: number, h: number) {
    const rw = Math.max(256, Math.round(w * this.reflectionScale));
    const rh = Math.max(256, Math.round(h * this.reflectionScale));
    this.floor.getRenderTarget().setSize(rw, rh);
    (this.floor.material as THREE.ShaderMaterial).uniforms.uTexel.value.set(1 / rw, 1 / rh);
  }

  update(time: number, focus: number, aperture: number, px: number) {
    this.shaft.uniforms.uTime.value = time;
    const u = this.motes.uniforms;
    u.uTime.value = time;
    u.uFocus.value = focus;
    u.uAperture.value = aperture;
    u.uPx.value = px;
  }
}
