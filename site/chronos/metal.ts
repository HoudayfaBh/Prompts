import * as THREE from 'three';
import { LODS } from './light';

/** Shared by every part. */
export const U = {
  uEnv: { value: null as THREE.Texture | null }, uGrain: { value: null as THREE.Texture | null }, uTurn: { value: new THREE.Matrix3() },
  uShadow: { value: null as THREE.Texture | null }, uShadowM: { value: new THREE.Matrix4() }, uShadowPx: { value: 1 / 2048 }, uShadowOn: { value: 1 }, uShadowHalf: { value: 20 }, uShadowDeep: { value: 60 },
  uGround: { value: new THREE.Color(0.55, 0.62, 0.52) }, uKey: { value: 1 }, uLamp: { value: new THREE.Vector4(0, 0, 10, 0) }, uTime: { value: 0 }, uBounce: { value: 1 }, uFill: { value: 0 }, uFront: { value: 0 },
};

export const LIGHT = /* glsl */`
uniform samplerCube uEnv; uniform sampler2D uGrain, uShadow; uniform mat3 uTurn; uniform mat4 uShadowM; uniform float uShadowPx, uShadowOn, uShadowHalf, uShadowDeep, uKey; uniform vec3 uGround; uniform float uBounce, uFill, uFront; uniform vec4 uLamp;
const float TAU = 6.2831853;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
// How much of the key light arrives. Soft in proportion to how far the caster is.
float keylight(vec3 w, vec3 n) {
  if (uShadowOn < .01) return 1.;
  vec4 s = uShadowM * vec4(w + n * uShadowHalf * .0030, 1.); vec3 q = s.xyz * .5 + .5; if (any(greaterThan(abs(q - .5), vec3(.495)))) return 1.;
  float a = ign(gl_FragCoord.xy) * TAU, deep = uShadowDeep * 2., bias = uShadowHalf * .0011 / deep, wide = .030 * 20. / uShadowHalf, sum = 0., n_ = 0.;
  wide = clamp(wide, .006, .05);
  for (int i = 0; i < 6; i++) { float r = sqrt((float(i) + .5) / 6.), t = a + float(i) * 2.4; float d = texture(uShadow, q.xy + vec2(cos(t), sin(t)) * r * wide).r; if (d < q.z - bias) { sum += q.z - d; n_ += 1.; } }
  if (n_ < .5) return 1.;
  float far = sum / n_ * deep, pen = clamp(far * .30 / (uShadowHalf * 2.), uShadowPx * 1.2, wide), lit = 0.;
  for (int i = 0; i < 10; i++) { float r = sqrt((float(i) + .5) / 10.), t = a + float(i) * 2.4; lit += step(q.z - bias - pen * .02, texture(uShadow, q.xy + vec2(cos(t), sin(t)) * r * pen).r); }
  return mix(1., lit / 10., min(uShadowOn, 1.));
}`;

const HEAD = /* glsl */`
attribute float zone; varying vec3 vO, vW, vN; varying float vZ; varying vec3 vX, vY;
#ifdef WOUND
attribute float along, side; uniform vec4 uCoil; uniform vec3 uCoilB; varying float vAlong;
#endif
`;
export const VERT = /* glsl */`
#include <common>
${HEAD}
void main() {
  vec3 p = position, n = normal;
#ifdef WOUND
  // A coil. uCoil: inner radius, outer radius, turns, angle of the outer end. uCoilB: whether the turns lie against the wall (below 1) or the arbor (above), and how far the end is pulled back to its stud.
  float t = along, pw = uCoilB.x, e = .0015;
  float r = mix(uCoil.x, uCoil.y, pow(t, pw)), th = uCoil.w - (1. - t) * uCoil.z * 6.2831853;
  float t2 = t + e, r2 = mix(uCoil.x, uCoil.y, pow(t2, pw)), th2 = uCoil.w - (1. - t2) * uCoil.z * 6.2831853;
  float pin = uCoilB.y * smoothstep(.86, 1., t), pin2 = uCoilB.y * smoothstep(.86, 1., t2); r += pin; r2 += pin2;
  vec2 c = vec2(cos(th), sin(th)) * r, c2 = vec2(cos(th2), sin(th2)) * r2, d = normalize(c2 - c), o = vec2(d.y, -d.x);
  p = vec3(c + o * side, position.z); n = vec3(o * normal.x, normal.z); vAlong = t;
#endif
  mat4 M = modelMatrix;
#ifdef USE_INSTANCING
  M = modelMatrix * instanceMatrix;
#endif
  vO = p; vZ = zone; vec4 w = M * vec4(p, 1.); vW = w.xyz; vN = mat3(M) * n; vX = mat3(M) * vec3(1, 0, 0); vY = mat3(M) * vec3(0, 1, 0);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const BODY = /* glsl */`
#include <common>
precision highp float;
${LIGHT}
varying vec3 vO, vW, vN, vX, vY; varying float vZ;
vec3 light(vec3 r, float lod) {
  vec3 c = textureLod(uEnv, uTurn * r, lod).rgb * uKey + uFill; c += uFront * smoothstep(.45, 1., r.z);
  c = mix(c, uGround * (.30 + .5 * uKey * smoothstep(0., -1., r.z)), smoothstep(.10, -.30, r.z) * .85 * uBounce);
  if (uLamp.w > 0.) { vec3 l = normalize(uLamp.xyz - vW); float w = .004 + .0016 * exp2(lod * 1.6), k = dot(r, l) - 1.; c += uLamp.w * vec3(1., .965, .9) * exp(k / w) * mix(1., .05, lod / float(${LODS})) ; }
  return c;
}
vec3 brushed(vec3 N, vec3 V, vec3 T, float spread, float lod) {
  vec3 B = normalize(cross(N, T)), c = vec3(0); float w = 0.;
  for (int i = -TAPS; i <= TAPS; i++) { float x = float(i) / float(TAPS), k = exp(-2.4 * x * x); c += k * light(reflect(-V, normalize(N + B * x * spread)), lod); w += k; }
  return c / w;
}
float lines(float f, float g) { return texture(uGrain, vec2(f, g)).r - .5; }
`;
const FRAG = BODY + /* glsl */`
uniform vec3 uTop, uBevel, uFlank; uniform vec4 uFin, uFin2; uniform float uFade, uHot;
#ifdef TEXT
uniform sampler2D uText; uniform vec4 uTextBox; uniform vec3 uTextInk;
#endif
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), F0 = uTop, T = vX, col; vec2 p = vO.xy; float spread = 0., lod = .4, ao = 1.; vec2 tilt = vec2(0);
  float zone = floor(vZ + .5);
  #if FIN == 8
    zone = 0.;
  #endif
  if (zone == 1.) { F0 = uBevel; lod = .35; }
  else if (zone == 2.) { F0 = uFlank; lod = 2.4; ao = .8; float g = lines(dot(vO, vec3(.35)), vO.z * 2.5); N = normalize(N + vec3(0, 0, 1) * g * .05); }
  #if FIN == 0 || FIN == 1
  else if (zone == 3.) { F0 = uTop; lod = 3.2; }
  #endif
  else {
    float R = length(p); vec2 er = R > 1e-4 ? p / R : vec2(1, 0), et = vec2(-er.y, er.x), t2 = vec2(1, 0); float line = 0., amp = uFin.y, along = 0.;
    #if FIN == 1
      t2 = vec2(cos(uFin.z), sin(uFin.z)); line = dot(p, vec2(-t2.y, t2.x)) * uFin.x; along = dot(p, t2) * .02; spread = uFin.w; lod = 3.3;
    #elif FIN == 2
      t2 = et; line = R * uFin.x; along = atan(p.y, p.x) * .12; spread = uFin.w; lod = 3.3;
    #elif FIN == 3
      t2 = er; line = atan(p.y, p.x) * uFin.x; along = R * .02; spread = uFin.w; lod = 3.3;
    #elif FIN == 4
      vec2 d = vec2(cos(uFin.z), sin(uFin.z)), q = vec2(dot(p, d), dot(p, vec2(-d.y, d.x))); float w = uFin2.x, u = fract(q.x / w) * 2. - 1., s = sqrt(max(0., 1. - u * u * .98));
      vec2 tl = normalize(vec2(s, u)); t2 = d * tl.x + vec2(-d.y, d.x) * tl.y; line = (q.y + s * w * .5) * uFin.x; along = floor(q.x / w) * .37 + u * .03; spread = uFin.w; lod = 3.2;
      float e = fwidth(q.x / w) * 2.; tilt += d * sign(u) * -.10 * smoothstep(1. - max(.10, e), 1., abs(u));
    #elif FIN == 5
      float s = uFin2.x; vec2 g = p / s; bool hit = false; vec2 best = vec2(0); float id = 0.;
      for (int j = 1; j >= -1 && !hit; j--) for (int i = 1; i >= -1; i--) { float row = floor(g.y) + float(j), off = mod(row, 2.) * .5; vec2 c = vec2(floor(g.x - off) + float(i) + .5 + off, row + .5), d = g - c; if (dot(d, d) < .62) { best = d; hit = true; id = fract(sin(dot(c, vec2(12.9, 78.2))) * 437.5); break; } }
      float rr = length(best), fine = smoothstep(.9, .25, fwidth(g.x)); t2 = rr > 1e-3 ? vec2(-best.y, best.x) / rr : vec2(1, 0); line = rr * uFin.x * s; along = id; spread = uFin.w; lod = mix(4.4, 3.1, fine); amp *= fine;
      ao *= mix(.94, 1., smoothstep(.80, .70, rr)) ; tilt += best * .05 * fine;
    #elif FIN == 6
      vec2 a = texture(uGrain, p * uFin.x).rg - .5, b = texture(uGrain, p * uFin.x * .31 + .3).ba - .5; tilt += (a + b * .7) * amp; lod = 4.7;
    #elif FIN == 7
      float b = uFin.z; t2 = et * cos(b) + er * sin(b); line = (cos(b) * log(max(R, .05)) - sin(b) * atan(p.y, p.x)) * uFin.x; along = R * .01; spread = uFin.w; lod = 3.3;
    #elif FIN == 8
      lod = uFin.x;
    #else
      lod = uFin.x;
    #endif
    #if FIN != 0 && FIN != 8 && FIN != 6
      float g1 = lines(line, along) + .5 * lines(line * .23, along + .4); tilt += vec2(-t2.y, t2.x) * g1 * amp; ao *= 1. + g1 * amp * .6; T = vX * t2.x + vY * t2.y;
    #endif
    N = normalize(N + vX * tilt.x + vY * tilt.y);
    #ifdef TEXT
      vec2 tq = (p - uTextBox.xy) / uTextBox.zw; if (zone == 0. && all(greaterThan(tq, vec2(0))) && all(lessThan(tq, vec2(1)))) { float m = texture(uText, tq).r; F0 = mix(F0, uTextInk, m); ao *= 1. - m * .1; spread = mix(spread, .0, step(.5, m)); lod = mix(lod, 3.4, m);
        vec2 px = 1. / vec2(textureSize(uText, 0)); float dx = texture(uText, tq + vec2(px.x * 1.5, 0)).r - texture(uText, tq - vec2(px.x * 1.5, 0)).r, dy = texture(uText, tq + vec2(0, px.y * 1.5)).r - texture(uText, tq - vec2(0, px.y * 1.5)).r; N = normalize(N + (vX * dx + vY * dy) * .35); }
    #endif
  }
  float nv = clamp(dot(N, V), 0., 1.);
  if (spread > .001) { col = brushed(N, V, normalize(T - N * dot(T, N)), spread, lod); }
  else col = light(reflect(-V, N), lod);
  vec3 F = F0 + (1. - F0) * pow(1. - nv, 5.) * (1. - lod / 9.);
  #ifdef GHOST
  float k = 1.;
#else
  float k = keylight(vW, normalize(vN));
#endif
  col *= F * ao * mix(.26, 1., k);
  #ifdef GHOST
    gl_FragColor = vec4(col, 1.) * uFade; return;
  #endif
  gl_FragColor = vec4(col, 1.);
}`;

const DEPTH = /* glsl */`void main() { gl_FragColor = vec4(1.); }`;
export const depthMat = (defines: Record<string, unknown>, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: DEPTH, defines, uniforms, side: THREE.DoubleSide });

/** Colours of metal, as reflectance. */
export const tone = {
  steel: [0.60, 0.61, 0.62], bright: [0.74, 0.74, 0.735], german: [0.76, 0.715, 0.63], rhodium: [0.70, 0.70, 0.69], gold: [1.0, 0.745, 0.375], pale: [0.89, 0.685, 0.455], rose: [0.95, 0.65, 0.47], brass: [0.97, 0.72, 0.38], copper: [0.98, 0.66, 0.43],
  blue: [0.042, 0.115, 0.54], black: [0.05, 0.052, 0.055], white: [0.86, 0.86, 0.85],
} as const;
export type Tone = keyof typeof tone;
export type Look = { fin?: number; top?: Tone; bevel?: Tone; flank?: Tone; freq?: number; amp?: number; angle?: number; spread?: number; size?: number; wound?: boolean; text?: THREE.Texture; box?: [number, number, number, number]; ink?: Tone; ghost?: boolean };
/** Finishes, by the name they have in a workshop. */
export const FIN = { polish: 0, straight: 1, circular: 2, sunray: 3, stripes: 4, pearls: 5, frost: 6, snail: 7, plain: 8 } as const;

export const quality = { taps: 4 };
const V = (t: Tone) => new THREE.Vector3(...tone[t]);
export function metal(o: Look = {}) {
  const fin = o.fin ?? FIN.polish, top = o.top ?? 'steel';
  const def: Record<string, unknown> = { FIN: fin, TAPS: quality.taps }; if (o.wound) def.WOUND = 1; if (o.text) def.TEXT = 1; if (o.ghost) { def.GHOST = 1; def.TAPS = 1; }
  const preset: Record<number, [number, number, number, number]> = { 0: [0.5, 0, 0, 0], 1: [0.5, 0.10, 0, 0.24], 2: [0.5, 0.10, 0, 0.24], 3: [1.6, 0.08, 0, 0.28], 4: [0.55, 0.10, 0.6, 0.27], 5: [0.8, 0.14, 0, 0.30], 6: [0.30, 0.10, 0, 0], 7: [2.4, 0.10, 0.62, 0.27], 8: [2, 0, 0, 0] };
  const [f, a, g, s] = preset[fin];
  const uniforms: Record<string, THREE.IUniform> = { ...U, uTop: { value: V(top) }, uBevel: { value: V(o.bevel ?? top) }, uFlank: { value: V(o.flank ?? top) }, uFin: { value: new THREE.Vector4(o.freq ?? f, o.amp ?? a, o.angle ?? g, o.spread ?? s) }, uFin2: { value: new THREE.Vector4(o.size ?? 1.5, 0, 0, 0) }, uFade: { value: 1 }, uHot: { value: 0 },
    ...(o.text ? { uText: { value: o.text }, uTextBox: { value: new THREE.Vector4(...o.box!) }, uTextInk: { value: V(o.ink ?? 'black') } } : {}),
    ...(o.wound ? { uCoil: { value: new THREE.Vector4(1, 5, 8, 0) }, uCoilB: { value: new THREE.Vector3(1, 0, 0) } } : {}) };
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, defines: def, uniforms, side: o.wound ? THREE.DoubleSide : THREE.FrontSide, ...(o.ghost ? { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } : {}) });
  m.userData.depth = depthMat(o.wound ? { WOUND: 1 } : {}, uniforms);
  return m;
}

/** Synthetic corundum: it keeps some of the light it is given. */
export function rubyMat() {
  const uniforms = { ...U };
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: /* glsl */`
    #include <common>
    precision highp float; ${LIGHT}
    varying vec3 vO, vW, vN, vX, vY; varying float vZ;
    vec3 env(vec3 r, float l) { vec3 c = textureLod(uEnv, uTurn * r, l).rgb * uKey; if (uLamp.w > 0.) { vec3 d = normalize(uLamp.xyz - vW); c += uLamp.w * .6 * exp((dot(r, d) - 1.) / (.004 + .003 * l)); } return c; }
    void main() {
      vec3 N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(vec3(-.5, .62, 1.)); float nv = max(dot(N, V), 0.), k = keylight(vW, N);
      vec3 inR = refract(-V, N, 1. / 1.77); vec3 back = reflect(inR, normalize(vec3(inR.xy * -.6, 1.)));
      vec3 glow = env(back, 3.) * .55 + env(refract(-V, normalize(N + vec3(N.xy, 0.) * .4), .56), 4.) * .8;
      float far = smoothstep(-.2, 1., dot(normalize(vN.xy + 1e-4), -normalize(L.xy)));
      vec3 body = vec3(.62, .006, .075) * glow + vec3(.52, .012, .09) * (.10 + .55 * far * k) + vec3(.9, .10, .22) * pow(1. - nv, 2.) * .16;
      float f = .077 + .923 * pow(1. - nv, 5.);
      gl_FragColor = vec4(body * mix(.55, 1., k) + env(reflect(-V, N), .3) * f * mix(.5, 1., k), 1.);
    }`, uniforms, defines: {} });
  m.userData.depth = depthMat({}, uniforms); return m;
}
