// The pen bodies: one MeshPhysicalMaterial whose colour, roughness, relief and shimmer are drawn per pixel
// from the pen's own coordinates (mm, y along the pen). Nothing is baked, so the pattern is as sharp in the
// loupe as on the shelf, continues from barrel to cap, and the celluloid's pearl flashes move as the pen turns.
import * as THREE from 'three';
import type { Pen } from './pens';

const NOISE = /* glsl */ `
vec4 nb_perm(vec4 x){ return mod(((x*34.0)+1.0)*x, 289.0); }
vec4 nb_tis(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod(i, 289.0);
  vec4 p = nb_perm(nb_perm(nb_perm(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = nb_tis(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
float fbm(vec3 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * snoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return s;
}
// screen-space width of the angle around the pen, without the jump where atan wraps
float angFW(){ float a = atan(vObj.x, vObj.z); return min(fwidth(a), fwidth(mod(a + 3.14159265, 6.2831853))); }
vec3 nb_hash3(vec3 p){
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
`;

// Each kind writes: col (linear colour), pPearl (0..1 shimmer weight), pPhase (where on the shimmer wave),
// pRough, pH (relief height for metals and ebonite) and pReliefAmp.
const KINDS: Record<string, string> = {
  urushi: /* glsl */ `
    float n = fbm(p * vec3(0.05, 0.018, 0.05)) * 0.5 + 0.5;
    float m = fbm(p * 0.22 + 4.0) * 0.5 + 0.5;
    col = mix(uB, uA, smoothstep(0.22, 0.86, n));
    col = mix(col, uC, (1.0 - smoothstep(0.15, 0.55, n)) * 0.45);
    col *= 0.95 + 0.1 * m;
    pPearl = 0.18; pPhase = n * 2.0;
    pRough = 0.09;
  `,
  nashiji: /* glsl */ `
    float n = fbm(p * vec3(0.05, 0.02, 0.05)) * 0.5 + 0.5;
    col = mix(uC, uA, smoothstep(0.2, 0.9, n));
    vec3 q = p * 1.35;
    vec3 id = floor(q);
    vec3 h = nb_hash3(id);
    float d = length(fract(q) - (0.25 + 0.5 * h));
    float size = 0.2 + 0.16 * nb_hash3(id + 3.1).x;
    float px = length(fwidth(q));
    float flake = smoothstep(size, size * 0.55, d) * step(0.3, h.x) * smoothstep(1.3, 0.45, px);
    col = mix(col, uPearl * 0.55, flake * 0.8);
    col += uPearl * 0.06 * smoothstep(0.45, 1.3, px);
    pPearl = flake * 2.2; pPhase = h.y * 13.0 + h.z * 7.0; pFlake = 1.0;
    pRough = 0.1;
  `,
  marble: /* glsl */ `
    vec3 q = p * vec3(0.095, 0.032, 0.095);
    float w1 = fbm(q);
    float w2 = fbm(q * 1.7 + vec3(3.1, 7.2, 1.7) + 1.6 * w1);
    float t = fbm(q * 1.2 + 2.0 * vec3(w2, w1, w2)) * 0.5 + 0.5;
    float band = sin(t * 19.0 + w2 * 4.0);
    col = mix(uC, uB, smoothstep(0.28, 0.47, t));
    col = mix(col, uA, smoothstep(0.5, 0.66, t));
    float rib = smoothstep(0.35, 0.95, band) * smoothstep(0.42, 0.7, t);
    col = mix(col, uA * 1.3 + 0.02, rib * 0.38);
    float fib = 0.55 + 0.45 * snoise(p * vec3(1.4, 0.22, 1.4) + w2);
    pPearl = (rib * 0.9 + smoothstep(0.55, 0.8, t) * 0.35) * fib;
    pPhase = w2 * 2.0 + t * 3.0;
    pRough = 0.08;
  `,
  pearl: /* glsl */ `
    vec3 q = p * vec3(0.085, 0.028, 0.085);
    float w = fbm(q);
    float t = fbm(q * 1.5 + 1.8 * w + 2.0) * 0.5 + 0.5;
    float sw = 0.5 + 0.5 * sin(t * 27.0 + w * 6.0);
    col = mix(uB, uA, smoothstep(0.15, 0.85, sw) * 0.65 + 0.35 * t);
    col = mix(col, uC, smoothstep(0.62, 0.92, 1.0 - t) * 0.45);
    float fib = 0.6 + 0.4 * snoise(p * vec3(1.6, 0.25, 1.6) + w);
    pPearl = pow(sw, 2.5) * (0.55 + 0.45 * t) * fib;
    pPhase = t * 4.0 + w;
    pRough = 0.08;
  `,
  stripe: /* glsl */ `
    float u = atan(vObj.x, vObj.z) / 6.2831853;
    float s = fract(u * 11.0 + 0.035 * fbm(p * 0.05));
    float aa = angFW() * 11.0 / 6.2831853 * 1.5 + 0.004;
    float opaque = smoothstep(0.0, aa, s) * (1.0 - smoothstep(0.5 - aa, 0.5 + aa, s));
    vec3 pc = mix(uB, uA, 0.5 + 0.5 * fbm(p * vec3(0.25, 0.05, 0.25)));
    vec3 cc = uC * (0.75 + 0.5 * (fbm(p * 0.12) * 0.5 + 0.5));
    col = mix(cc, pc, opaque);
    pPearl = opaque * (0.55 + 0.45 * snoise(p * vec3(1.3, 0.16, 1.3))) + (1.0 - opaque) * 0.12;
    pPhase = s * 2.0 + fbm(p * 0.1);
    pRough = 0.07;
  `,
  tortoise: /* glsl */ `
    vec3 q = p * vec3(0.12, 0.04, 0.12);
    float w = fbm(q);
    float n1 = fbm(q * 1.3 + w * 1.2) * 0.5 + 0.5;
    float n2 = fbm(q * 3.1 + 5.0) * 0.5 + 0.5;
    float spots = smoothstep(0.46, 0.6, n1);
    col = uA * (0.8 + 0.35 * n2);
    col = mix(col, uB, spots * 0.85);
    col = mix(col, uC, smoothstep(0.6, 0.78, n1) * 0.92);
    col = mix(col, uB, smoothstep(0.55, 0.72, n2) * 0.3 * (1.0 - spots));
    pPearl = (1.0 - spots) * 0.3; pPhase = n2 * 3.0;
    pRough = 0.08;
  `,
  ripple: /* glsl */ `
    float ang = atan(vObj.x, vObj.z);
    float w = fbm(p * vec3(0.05, 0.014, 0.05));
    float w2 = fbm(p * vec3(0.22, 0.08, 0.22) + 3.0);
    float ph = p.y * 0.62 + ang * 2.0 + w * 5.0 + w2 * 1.4;
    float r = sin(ph);
    float r2 = sin(ph * 2.7 + w2 * 3.0);
    float band = smoothstep(0.35, 0.8, r) + 0.45 * smoothstep(0.55, 0.95, r2) * (1.0 - smoothstep(0.2, 0.6, r));
    float tone = 0.75 + 0.25 * (fbm(p * 0.5) * 0.5 + 0.5);
    col = mix(uB, uA * tone, clamp(band, 0.0, 1.0));
    col = mix(col, uC, smoothstep(-0.2, -0.9, r) * 0.6);
    pRough = 0.3; pH = band; pReliefAmp = 0.02;
  `,
  guilloche: /* glsl */ `
    float ang = atan(vObj.x, vObj.z);
    float a1 = ang * 26.0 + p.y * 3.8;
    float a2 = ang * 26.0 - p.y * 3.8;
    float g = abs(sin(a1)) * abs(sin(a2));
    float fw = 26.0 * angFW() + 3.8 * fwidth(p.y);
    float k = smoothstep(1.6, 0.5, fw);
    g = mix(0.25, g, k);
    col = mix(uB, uA, 0.35 + 0.65 * g);
    pRough = mix(0.32, 0.16, g);
    pH = g; pReliefAmp = 0.09 * k;
  `,
  pinstripe: /* glsl */ `
    float ang = atan(vObj.x, vObj.z);
    float a1 = ang * 96.0;
    float l = abs(sin(a1));
    float fw = 96.0 * angFW();
    float k = smoothstep(1.6, 0.5, fw);
    l = mix(0.5, smoothstep(0.55, 1.0, l), k);
    col = mix(uC, uA, l * 0.8);
    pRough = mix(0.34, 0.2, l);
    pH = l; pReliefAmp = 0.05 * k;
  `,
};

export interface BodyUniforms {
  uShimmer: { value: number };
}

/** The material for one pen's barrel and cap. Metals get metalness 1 and no clearcoat; ebonite is satin. */
export function bodyMaterial(pen: Pen, env: THREE.Texture): THREE.MeshPhysicalMaterial {
  const metal = pen.kind === 'guilloche' || pen.kind === 'pinstripe';
  const satin = pen.kind === 'ripple';
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: metal ? 1 : 0,
    roughness: 0.1,
    clearcoat: metal ? 0 : satin ? 0.35 : 1,
    clearcoatRoughness: satin ? 0.28 : 0.04,
    envMap: env,
    envMapIntensity: metal ? 1.15 : 0.95,
    specularIntensity: 0.6,
  });
  const col = (h: string) => new THREE.Color(h);
  const u = {
    uA: { value: col(pen.a) }, uB: { value: col(pen.b) }, uC: { value: col(pen.c) },
    uPearl: { value: col(pen.pearl) },
    uSeed: { value: new THREE.Vector3(pen.seed * 13.1, pen.seed * 7.7, pen.seed * 3.3) },
    uShimmer: { value: 1 },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vObj;
uniform vec3 uA, uB, uC, uPearl, uSeed;
uniform float uShimmer;
${NOISE}`)
      .replace('#include <map_fragment>', `
  vec3 p = vObj + uSeed;
  vec3 col = uA;
  float pPearl = 0.0, pPhase = 0.0, pRough = 0.1, pH = 0.0, pReliefAmp = 0.0, pFlake = 0.0;
  { ${KINDS[pen.kind]} }
  diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;')
      .replace('#include <normal_fragment_maps>', `
  if (pReliefAmp > 0.0) {
    vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition);
    float dhx = dFdx(pH) * pReliefAmp, dhy = dFdy(pH) * pReliefAmp;
    vec3 r1 = cross(dpdy, normal), r2 = cross(normal, dpdx);
    float det = dot(dpdx, r1);
    vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
    normal = normalize(abs(det) * normal - grad);
  }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    vec3 Lv = normalize((viewMatrix * vec4(normalize(vec3(-0.45, 0.6, 0.7)), 0.0)).xyz);
    vec3 V = normalize(vViewPosition);
    vec3 H = normalize(Lv + V);
    vec3 n = normal;
    if (pFlake > 0.5) n = normalize(normal + (nb_hash3(floor((vObj + uSeed) * 1.35) + 9.0) - 0.5) * 0.9);
    float nh = dot(n, H);
    float lit = 0.3 + 0.7 * max(dot(normal, Lv), 0.0);
    float sh;
    if (pFlake > 0.5) sh = pow(max(nh, 0.0), 70.0) * 3.0;
    else sh = pow(0.5 + 0.5 * cos(pPhase * 6.2831 + nh * 9.0), 5.0);
    totalEmissiveRadiance += uPearl * pPearl * sh * lit * 0.55 * uShimmer;
  }`);
  };
  m.customProgramCacheKey = () => `nib-${pen.kind}`;
  return m;
}
