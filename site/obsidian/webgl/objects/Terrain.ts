import * as THREE from 'three';
import { CONFIG } from '../../config';
import { fragmentCommon, vertexCommon } from '../shaders/chunks';
import type { SharedUniforms } from '../uniforms';

/**
 * Volcanic valley floor. A fixed grid that travels with the camera, snapped to
 * its own row spacing so vertices always sample the same world positions (no
 * swimming). Height, normals and glowing fissures are all computed on the GPU
 * from the same terrainH() the formations are planted on.
 */
const vertexShader = /* glsl */ `
${vertexCommon}
uniform float uRowStep;
uniform float uDepth;

varying vec3 vWorld;
varying vec3 vNormal;

void main() {
  float snapZ = floor(uCamZ / uRowStep) * uRowStep;
  float z = position.z + snapZ - uDepth * 0.5 + uBehind;
  float x = position.x + pathX(z);
  float y = terrainH(vec2(x, z));

  float e = 0.4;
  float hx = terrainH(vec2(x + e, z)) - terrainH(vec2(x - e, z));
  float hz = terrainH(vec2(x, z + e)) - terrainH(vec2(x, z - e));
  vNormal = normalize(vec3(-hx, 2.0 * e, -hz));

  vWorld = vec3(x, y, z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

const fragmentShader = /* glsl */ `
${fragmentCommon}
uniform vec3 uGround;

varying vec3 vWorld;
varying vec3 vNormal;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  vec2 xz = vWorld.xz;

  // grit: tiny normal perturbation for a glassy volcanic sand
  float g1 = vnoise2(xz * 2.3);
  float g2 = vnoise2(xz * 7.1 + 3.0);
  N = normalize(N + vec3(g1 - 0.5, 0.0, g2 - 0.5) * 0.35);

  float NdV = clamp(dot(N, V), 0.0, 1.0);
  float F = 0.03 + 0.97 * pow(1.0 - NdV, 5.0);
  vec3 L = normalize(uKeyDir);
  vec3 H = normalize(L + V);

  vec3 albedo = uGround * (0.75 + 0.5 * g1);
  vec3 col = albedo * (max(dot(N, L), 0.0) * 0.4 + 0.08) * uKeyColor;
  col += uKeyColor * pow(max(dot(N, H), 0.0), 40.0) * 0.06 * (0.3 + F);
  col += atmosphere(reflect(-V, N)) * F * 0.9;

  // obsidian glints scattered through the ground
  vec2 cell = floor(xz * 24.0);
  float glint = step(0.993, hash12(cell));
  col += uKeyColor * glint * pow(max(dot(N, H), 0.0), 6.0) * 0.4;

  // cursor light
  vec3 Lc = uCursorWorld - vWorld;
  float dc = length(Lc);
  Lc /= max(dc, 1e-3);
  float att = uCursorLight / (1.0 + dc * dc * 0.09);
  col += uAmber * (max(dot(N, Lc), 0.0) * 0.04 + glint * 0.2) * att;

  // glowing fissures: Voronoi cell borders = a cooled lava crust cracking open.
  // Line width comes from screen-space derivatives → hairline at any distance.
  vec2 warp = vec2(vnoise2(xz * 0.21), vnoise2(xz * 0.21 + 7.3)) - 0.5;
  float e1 = voronoiEdge(xz * 0.42 + warp * 1.9);
  float e2 = voronoiEdge(xz * 1.3 + warp * 1.6 + 5.0);
  float wv = 0.6 + 0.8 * vnoise2(xz * 0.9);
  float crack = (1.0 - smoothstep(0.0, max(fwidth(e1) * 1.3, 0.025 * wv), e1))
              + (1.0 - smoothstep(0.0, max(fwidth(e2) * 1.1, 0.018), e2)) * 0.35;
  // not every border is open: break the network into irregular runs
  crack *= smoothstep(0.32, 0.62, vnoise2(xz * 0.65 + 2.0));
  float halo = (1.0 - smoothstep(0.0, 0.22, e1)) * 0.06;
  // the burning region spreads while the crystals transform
  float spread = uProgress * 0.12;
  float patchMask = smoothstep(0.52 - spread, 0.82 - spread, vnoise2(xz * 0.045 + 4.0));
  float pulse = 0.65 + 0.35 * sin(uTime * 0.7 + xz.x * 0.21 + xz.y * 0.17);
  float heat = 1.0 + uProgress * 0.6 + att * 0.8;
  float fadeNear = smoothstep(2.0, 9.0, length(vWorld - cameraPosition));
  col += mix(uEmberDeep, uAmber, 0.6) * (crack + halo) * patchMask * pulse * uBaseGlow * 0.32 * heat * mix(0.5, 1.0, fadeNear);
  // diffuse sub-surface warmth around the fissures
  col += uEmberDeep * patchMask * 0.004 * uBaseGlow * heat;

  col = applyFog(col, vWorld);
  float start = uCamZ + uBehind;
  col = mix(atmosphere(-V), col, smoothstep(0.0, uFarFade, vWorld.z - (start - uWrap)));
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Terrain {
  readonly mesh: THREE.Mesh;

  constructor(uniforms: SharedUniforms, segments: [number, number]) {
    const { width, depth } = CONFIG.terrain;
    const geo = new THREE.PlaneGeometry(width, depth, segments[0], segments[1]);
    geo.rotateX(-Math.PI / 2);
    geo.deleteAttribute('uv');
    geo.deleteAttribute('normal');
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        ...uniforms,
        uRowStep: { value: depth / segments[1] },
        uDepth: { value: depth },
        uGround: { value: new THREE.Color(CONFIG.colors.ground) },
      },
    });
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.frustumCulled = false;
  }
}

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
  gl_Position = p.xyww;
}
`;

const skyFragment = /* glsl */ `
${fragmentCommon}
varying vec3 vDir;
void main() {
  vec3 dir = normalize(vDir);
  vec3 col = atmosphere(dir);
  // a faint, slow ash canopy lit from below by the distant glow
  vec2 uv = dir.xz / (dir.y + 0.25);
  float clouds = fbm2(uv * 2.2 + vec2(uTime * 0.008, uTime * 0.004));
  float band = smoothstep(0.0, 0.18, dir.y) * smoothstep(0.75, 0.2, dir.y);
  col += uGlowColor * smoothstep(0.45, 0.85, clouds) * band * 0.012 * uGlowStrength;
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Sky {
  readonly mesh: THREE.Mesh;
  constructor(uniforms: SharedUniforms) {
    const material = new THREE.ShaderMaterial({
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      uniforms: { ...uniforms },
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }
}
