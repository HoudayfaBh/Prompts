import * as THREE from 'three';
import { IVORY, INK, GREEN, rgb } from './cast';

const NOISE = /* glsl */ `
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
  float cover(float a){ return clamp((a - 0.5) / max(fwidth(a), 1e-3) + 0.5, 0.0, 1.0); }`;
/** Paper turned away from the window goes a little dark; that is all the light there is. */
const VERT = /* glsl */ `
  varying vec2 vUv; varying float vShade; varying vec3 vW; varying vec3 vP;
  void main(){ vUv = uv; vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec3 n = normalize(mat3(modelMatrix) * normal); n *= sign(dot(n, cameraPosition - w.xyz) + 1e-5); vShade = clamp(0.36 + 0.64 * dot(n, normalize(vec3(-0.34, 0.42, 0.84))) / 0.84, 0.50, 1.10); gl_Position = projectionMatrix * viewMatrix * w; }`;
const mat = (fragmentShader: string, uniforms: Record<string, any>, o: THREE.ShaderMaterialParameters = {}, vertexShader = VERT) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: NOISE + fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), side: THREE.DoubleSide, ...o });

/** A picture cut out with scissors. */
export const cutout = (map: THREE.Texture, o: { tint?: string; print?: boolean } = {}) => mat(/* glsl */ `
  varying vec2 vUv; varying float vShade; uniform sampler2D map; uniform vec3 uTint, uLit; uniform float uDim, uHue, uOff, uPrint; uniform vec3 uDye, uDye2; uniform vec3 uWipe; varying vec3 vW;
  void main(){ vec4 t = texture2D(map, vec2(vUv.x + uOff, vUv.y)); float a = cover(t.a); if (a < 0.02) discard; vec3 c = mix(t.rgb, uTint, uPrint);
    if (uHue > 0.0) { float g = smoothstep(0.0, 0.16, t.g - t.r + 0.02), L = dot(t.rgb, vec3(0.3, 0.6, 0.1)); float e = length(vW.xy - uWipe.xy) + (vn(vW.xy * 5.0) - 0.5) * 0.5; vec3 d = e < uWipe.z ? uDye2 : uDye; c = mix(c, d * (0.16 + 2.05 * L), g * uHue); }
    gl_FragColor = vec4(c * vShade * uLit * (1.0 - uDim), a); }`,
  { map, uTint: rgb(o.tint ?? IVORY), uPrint: o.print ? 1 : 0, uLit: new THREE.Vector3(1, 1, 1), uDim: 0, uHue: 0, uOff: 0, uDye: rgb(GREEN), uDye2: rgb(GREEN), uWipe: new THREE.Vector3(0, 0, -1) }, { alphaToCoverage: true });

/** The soft shadow a cut-out drops on whatever is behind it. */
export const dropped = (map: THREE.Texture) => mat(/* glsl */ `
  varying vec2 vUv; varying vec3 vW; uniform sampler2D map; uniform float uK, uBlur, uOff, uCut; uniform vec2 uAsp, uPad;
  float at(vec2 u){ vec2 e = smoothstep(vec2(0.0), vec2(0.02), u) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - u); if (u.y < 0.0 || u.y > 1.0 || (uOff == 0.0 && (u.x < 0.0 || u.x > 1.0))) return 0.0; return textureLod(map, vec2(u.x + uOff, u.y), 2.0 + uBlur * 34.0).a * (uOff == 0.0 ? 1.0 : 1.0); }
  void main(){ if (vW.y < uCut) discard; vec2 u = (vUv - 0.5) * uPad + 0.5; float s = 0.0; for (int i = 0; i < 12; i++) { float f = (float(i) + 0.5) / 12.0, t = float(i) * 2.39996; s += at(u + vec2(cos(t), sin(t)) * sqrt(f) * uBlur * uAsp); } float a = s / 12.0 * uK; if (a < 0.003) discard; gl_FragColor = vec4(0.055, 0.035, 0.03, a); }`,
  { map, uK: 0.3, uBlur: 0.03, uAsp: new THREE.Vector2(1, 1), uPad: new THREE.Vector2(1, 1), uOff: 0, uCut: -1e6 }, { transparent: true, depthWrite: false });

/** The portrait, in whichever hand this scrap is written. */
const HEAD = /* glsl */ `
  uniform sampler2D tO, tE, tM, tG, tY; uniform vec3 uDot; const vec3 IV = vec3(0.945, 0.898, 0.80); const vec3 IK = vec3(0.075, 0.13, 0.105); const vec3 GR = vec3(0.051, 0.29, 0.224);
  vec4 hand(int m, vec2 u, float paper){
    if (m == 0) { vec4 t = texture2D(tO, u); t.a = cover(t.a); return t; }
    if (m == 1) { vec4 t = texture2D(tE, u); t.a = cover(t.a); return vec4(mix(IV, t.rgb, t.a), max(t.a, paper)); }
    if (m == 2) { vec4 t = texture2D(tM, u); t.a = cover(t.a); mat2 R = mat2(0.9063, -0.4226, 0.4226, 0.9063); vec2 p = R * (u * vec2(0.75, 1.0)) * 132.0, g = fract(p) - 0.5; vec2 c = (floor(p) + 0.5) / 132.0; vec2 cu = (transpose(R) * c) / vec2(0.75, 1.0); float L = textureLod(tM, cu, 2.0).r; L = clamp((L - 0.10) * 1.20, 0.0, 1.0); float r = sqrt(1.0 - L) * 0.72, d = length(g), w = fwidth(p.x) * 0.8; float k = (1.0 - smoothstep(r - w, r + w, d)) * t.a; return vec4(mix(uDot, IK, k), max(t.a, paper)); }
    if (m == 3) { vec4 t = texture2D(tG, u); t.a = cover(t.a); vec2 q = u * vec2(0.75, 1.0) * 26.0, f = abs(fract(q) - 0.5); float l = 1.0 - smoothstep(0.0, fwidth(q.x) * 1.4, 0.5 - max(f.x, f.y)); return vec4(mix(mix(GR, IV, l * 0.22), t.rgb, t.a), max(t.a, paper)); }
    vec4 t = texture2D(tY, u); return vec4(t.rgb, 1.0); }`;
export type Faces = { tO: THREE.Texture; tE: THREE.Texture; tM: THREE.Texture; tG: THREE.Texture; tY: THREE.Texture };
export const scrap = (f: Faces, med: number, paper: number, dot: string) => mat(HEAD + /* glsl */ `
  varying vec2 vUv; varying vec3 vW; varying float vShade; uniform int uMed; uniform float uPaper, uCut;
  void main(){ if (vW.y < uCut) discard; vec4 c = hand(uMed, vUv, uPaper); if (c.a < 0.02) discard; gl_FragColor = vec4(c.rgb * vShade * (0.975 + 0.05 * vn(vUv * vec2(420.0, 560.0))), c.a); }`, { ...f, uMed: med, uPaper: paper, uDot: rgb(dot), uCut: -1e6 }, { alphaToCoverage: true });

/** The shadow of one straight-cut scrap: distance to its edges, softened by how high it floats. */
export const scrapShadow = (edges: THREE.Vector3[], tO: THREE.Texture, uv: THREE.Vector4) => { const e = edges.slice(0, 8); while (e.length < 8) e.push(new THREE.Vector3(0, 0, -9)); return mat(/* glsl */ `
  varying vec3 vP; uniform vec3 uE[8]; uniform float uK, uBlur, uPaper; uniform sampler2D tO; uniform vec4 uUv;
  void main(){ float d = -9.0; for (int i = 0; i < 8; i++) d = max(d, dot(uE[i].xy, vP.xy) + uE[i].z); float a = 1.0 - smoothstep(-uBlur, uBlur, d); if (uPaper < 0.5) a *= textureLod(tO, vP.xy * uUv.zw + uUv.xy, 2.5 + uBlur * 14.0).a; a *= uK; if (a < 0.004) discard; gl_FragColor = vec4(0.055, 0.03, 0.03, a); }`, { uE: e, uK: 0.3, uBlur: 0.05, uPaper: 1, tO, uUv: uv }, { transparent: true, depthWrite: false }); };

/** A plain sheet: flat colour, or something printed. */
export const sheet = (colour: string, map: THREE.Texture | null = null, o: { round?: boolean; edge?: string } = {}) => mat(/* glsl */ `
  varying vec2 vUv; varying float vShade; varying vec3 vP; uniform vec3 uC; uniform sampler2D map; uniform float uMap, uRound, uDark; 
  void main(){ float a = 1.0; if (uRound > 0.5) { float d = 0.5 - length(vUv - 0.5); a = clamp(d / fwidth(d) + 0.5, 0.0, 1.0); if (a < 0.02) discard; } vec3 c = mix(uC, texture2D(map, vUv).rgb, uMap); c *= 0.985 + 0.03 * vn(vP.xy * vec2(90.0, 14.0)) ; gl_FragColor = vec4(c * vShade * uDark, a); }`, { uC: rgb(colour), map, uMap: map ? 1 : 0, uRound: o.round ? 1 : 0, uDark: 1 }, o.round ? { alphaToCoverage: true } : {});

/** The edges of many leaves. */
export const foredge = () => mat(/* glsl */ `
  varying vec2 vUv; varying vec3 vP; varying float vShade; void main(){ float l = vn(vec2(vP.z * 160.0, 3.0)) * 0.7 + vn(vec2(vP.z * 420.0, vP.x * 2.0 + vP.y * 2.0)) * 0.3; gl_FragColor = vec4(vec3(0.93, 0.87, 0.76) * (0.62 + 0.42 * l) * mix(1.0, vShade, 0.5), 1.0); }`, {});

/** The colour everything stands on. */
export const flood = () => mat(/* glsl */ `
  varying vec2 vUv; uniform vec3 uA, uB; uniform float uWipe, uAspect; uniform vec2 uAt;
  void main(){ vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0) * 10.0; float d = length(q - uAt) + (vn(q * 1.6) - 0.5) * 1.3 + (vn(q * 14.0) - 0.5) * 0.16; float w = smoothstep(0.02, -0.02, d - uWipe); vec3 c = mix(uA, uB, w);
    float laid = sin(q.y * 78.0 + vn(q * 2.0) * 0.8) * 0.5, chain = smoothstep(0.96, 1.0, sin(q.x * 5.6)); c *= 1.0 + laid * 0.008 - chain * 0.010; c *= 1.0 - 0.10 * smoothstep(3.6, 11.0, length(q)); gl_FragColor = vec4(c, 1.0); }`, { uA: rgb(INK), uB: rgb(INK), uWipe: -2, uAspect: 1, uAt: new THREE.Vector2() }, { depthTest: false, depthWrite: false }, /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`);
/** One sheet of tooth laid over all of it, so oil, ink and flat colour are on the same paper. */
export const tooth = () => mat(/* glsl */ `
  uniform float uT, uPx; void main(){ vec2 p = gl_FragCoord.xy / uPx; float f = vn(p * vec2(0.45, 0.16)) * 0.5 + vn(p * vec2(0.14, 0.5) + 9.0) * 0.5, g = h21(p + fract(uT) * 53.0); float k = 1.0 + (f - 0.5) * 0.075 + (g - 0.5) * 0.050; gl_FragColor = vec4(vec3(k * 0.5), 1.0); }`, { uT: 0, uPx: 1 }, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor }, /* glsl */ `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`);

/** The wall of the cave: whatever stands between it and the fire. */
export const wall = (maps: THREE.Texture[], head: THREE.Texture) => mat(/* glsl */ `
  varying vec2 vUv; varying vec3 vP; uniform sampler2D t0, t1, t2, t3, tH; uniform vec4 uR[4]; uniform float uZ[4], uA[4]; uniform vec3 uL; uniform float uLit, uOne, uT; uniform vec4 uHd;
  float one(sampler2D t, vec2 p, vec4 r, float z, float tilt){ vec2 q = p + (uL.xy - p) * (z / uL.z) - r.xy; float c = cos(tilt), s = sin(tilt); q = mat2(c, -s, s, c) * q; vec2 u = q / r.zw + vec2(0.5, 0.0); if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) return 0.0; return textureLod(t, u, 2.2).a; }
  void main(){ vec2 p = vP.xy + vec2(0.0, 2.484); float s = max(max(one(t0, p, uR[0], uZ[0], uA[0]), one(t1, p, uR[1], uZ[1], uA[1])), max(one(t2, p, uR[2], uZ[2], uA[2]), one(t3, p, uR[3], uZ[3], uA[3])));
    vec2 hu = (p - uHd.xy) / uHd.zw + vec2(0.5, 0.0); float hs = (hu.x < 0.0 || hu.x > 1.0 || hu.y < 0.0 || hu.y > 1.0) ? 0.0 : textureLod(tH, hu, 2.0).a; float o = uOne + (vn(p * 3.0) - 0.5) * 0.5 * (1.0 - abs(uOne * 2.0 - 1.0)); s = mix(s, hs, smoothstep(0.35, 0.65, o)); s = smoothstep(0.35, 0.62, s);
    float d = length((p - uL.xy) * vec2(0.8, 1.0)); float fl = 1.0 - smoothstep(0.4, 5.4 + sin(uT * 7.0) * 0.12 + sin(uT * 17.0) * 0.06, d); fl *= uLit;
    float bands = fl + (vn(p * 2.2) - 0.5) * 0.10; vec3 c = mix(vec3(0.085, 0.07, 0.055), vec3(0.43, 0.13, 0.07), smoothstep(0.06, 0.10, bands) * 0.75); c = mix(c, vec3(0.81, 0.25, 0.13), smoothstep(0.25, 0.28, bands)); c = mix(c, vec3(0.89, 0.50, 0.18), smoothstep(0.45, 0.475, bands)); c = mix(c, vec3(0.93, 0.70, 0.32), smoothstep(0.64, 0.66, bands)); c = mix(c, vec3(0.95, 0.85, 0.60), smoothstep(0.83, 0.845, bands));
    // the engraver's half of it: strata, then shadow as cross-hatching
    float y = p.y * 15.0 + vn(p * vec2(1.3, 2.4)) * 7.0, ln = abs(fract(y) - 0.5) * 2.0; float w = fwidth(y) * 1.6; float str = 1.0 - smoothstep(0.10 - w, 0.10 + w, ln); c = mix(c, c * 0.62, str * 0.55 * vn(p * 2.0 + 7.0) * 1.6);
    float a = (p.x + p.y) * 22.0, b = (p.x - p.y) * 22.0; float ha = smoothstep(0.30, 0.30 + fwidth(a) * 1.5, abs(fract(a) - 0.5) * 1.15), hb = smoothstep(0.44, 0.44 + fwidth(b) * 1.5, abs(fract(b) - 0.5) * 1.15); vec3 sh = mix(c * 0.5, vec3(0.06, 0.05, 0.045), 0.80); sh = mix(sh, vec3(0.04, 0.035, 0.03), max(ha, hb) * 0.75); c = mix(c, sh, s); gl_FragColor = vec4(c, 1.0); }`,
  { t0: maps[0], t1: maps[1], t2: maps[2], t3: maps[3], tH: head, uR: [0, 1, 2, 3].map(() => new THREE.Vector4()), uZ: [1, 1, 1, 1], uA: [0, 0, 0, 0], uL: new THREE.Vector3(0, 2, 4), uLit: 1, uOne: 0, uT: 0, uHd: new THREE.Vector4(0, 0, 3.6, 4.8) });

/** A flame cut from three papers. */
export const flame = () => mat(/* glsl */ `
  varying vec2 vUv; uniform float uT; void main(){ vec2 p = (vUv - vec2(0.5, 0.30)) * 2.4; float n = (vn(vec2(p.x * 2.2, p.y * 1.6 - uT * 2.1)) - 0.5) * 0.9 * smoothstep(-0.4, 1.0, p.y) + sin(uT * 5.0 + p.y * 3.0) * 0.05; p.x += n; float w = 0.56 * (1.0 - smoothstep(-0.1, 1.45, p.y)); float d = length(vec2(p.x / max(w, 0.02), p.y < 0.0 ? p.y / 0.55 : 0.0)) ; float k = fwidth(d); vec3 c = d < 0.36 ? vec3(0.98, 0.93, 0.78) : d < 0.66 ? vec3(0.93, 0.68, 0.24) : vec3(0.84, 0.24, 0.13); float a = clamp((1.0 - d) / k + 0.5, 0.0, 1.0) * step(p.y, 1.42); if (a < 0.02) discard; gl_FragColor = vec4(c, a); }`, { uT: 0 }, { alphaToCoverage: true });

/** A thing engraved live: the opening of the head, with a night inside it. */
export const night = () => mat(/* glsl */ `
  varying vec2 vUv; uniform float uT, uOpen; void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), k = fwidth(r); float a = clamp((uOpen - r) / k + 0.5, 0.0, 1.0); if (a < 0.02) discard; float l = fract(p.y * 13.0); vec3 c = mix(vec3(0.03, 0.17, 0.135), vec3(0.06, 0.28, 0.22), smoothstep(0.4, 0.6, l) * 0.7); vec2 g = p * vec2(13.0, 4.0), i = floor(g); float s = h21(i); vec2 q = fract(g) - 0.5; float st = step(0.80, s) * (1.0 - smoothstep(0.02, 0.10, min(abs(q.x) + abs(q.y) * 0.25, abs(q.y) + abs(q.x) * 0.25))); c = mix(c, vec3(0.96, 0.90, 0.72), st * (0.6 + 0.4 * sin(uT * 2.0 + s * 60.0))); c = mix(c, vec3(0.945, 0.898, 0.80), smoothstep(0.885, 0.885 + k, r)); c = mix(c, vec3(0.075, 0.13, 0.105), smoothstep(0.965, 0.965 + k, r) + (1.0 - smoothstep(0.0, k * 1.2, abs(r - 0.885)))); gl_FragColor = vec4(c, a); }`, { uT: 0, uOpen: 1 }, { alphaToCoverage: true });
