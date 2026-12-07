// Brushed steel, glass, black stone and light. Every surface knows the path it stands along, so the
// slits in the walls and the twelve lit cases light everything near them without a lamp list.
import * as THREE from 'three';
import { NN, RP, HALF, CEIL, S0, SP } from './data';

/** Uniforms every material shares: one object each, so a pass changes them all at once. */
export const common = {
  uVP: { value: new THREE.Matrix4() },
  uCam: { value: new THREE.Vector3() },
  uTime: { value: 0 },
  uC: { value: new THREE.Vector2(RP, 0) },
  uCase: { value: Array.from({ length: NN }, () => new THREE.Vector4()) },   // xyz glass centre, w side
  uLit: { value: new Float32Array(NN) },                                      // each case's light
  uSlit: { value: Array.from({ length: NN }, () => new THREE.Vector2()) },    // s, side
  uSlitI: { value: 1 },
  uUCase: { value: 2.55 },                    // how far the cases stand from the middle of the walk
  uYaw: { value: new Float32Array(NN) },      // which way each object faces (it turns to the walker)
  uSize: { value: Array.from({ length: NN }, () => new THREE.Vector2()) },  // width, height of each object
  uFlip: { value: 1 },                        // -1 while drawing what the floor reflects
};
export const CASE = { W: 1.0, DECK: 0.95, GLASS: 1.15, LID: 0.08 };

export const head = /* glsl */`
precision highp float;
#define NN ${NN}
#define RP ${RP.toFixed(3)}
#define HALF ${HALF.toFixed(3)}
#define CEIL ${CEIL.toFixed(3)}
#define CW ${(CASE.W / 2).toFixed(3)}
#define DECK ${CASE.DECK.toFixed(3)}
#define TOP ${(CASE.DECK + CASE.GLASS).toFixed(3)}
#define S0 ${S0.toFixed(3)}
#define SP ${SP.toFixed(3)}
#define NEAR 6
uniform mat4 uVP;
uniform vec3 uCam;
uniform float uTime;
uniform vec2 uC;
uniform vec4 uCase[NN];
uniform float uLit[NN];
uniform vec2 uSlit[NN];
uniform float uSlitI;
uniform float uUCase;
uniform float uYaw[NN];
uniform vec2 uSize[NN];
uniform float uFlip;

const vec3 LED = vec3(1., 0.9, 0.78);
const vec3 SLIT = vec3(0.86, 0.93, 1.);

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y);
}
vec3 fwdAt(float s) { float a = s / RP; return vec3(sin(a), 0., -cos(a)); }
vec3 rightAt(float s) { float a = s / RP; return vec3(cos(a), 0., sin(a)); }
/** Where a point is along the path (s, metres) and across it (u, metres to the right). */
vec2 su(vec3 p) { vec2 v = p.xz - uC; return vec2(atan(-v.y, -v.x) * RP, RP - length(v)); }
/** Only the six cases nearest a place along the walk can light it: the first of them. */
int firstNear(float s) { return clamp(int(floor((s - S0) / SP)) - 2, 0, NN - NEAR); }

// The light on the wall: a soft pool behind each case, as a painting has its lamp. Nothing else.
vec3 wallEmit(float s, float side, float y, float soft) {
  vec3 c = vec3(0.);
  int k0 = firstNear(s);
  for (int j = 0; j < NEAR; j++) {
    int i = k0 + j;
    if (uSlit[i].y != side) continue;
    float d = s - uSlit[i].x;
    float dy = y - 1.75;
    c += LED * uLit[i] * (0.16 * exp(-d * d / 1.0 - dy * dy / 1.4) + 0.022 * exp(-d * d / 7. - dy * dy / 7.));
  }
  return c * uSlitI;
}

// What a polished surface at P sees along r: the walls of the walk with their pools of light; black above and below.
vec3 env(vec3 r, vec3 P, float soft) {
  vec2 q = su(P);
  vec3 F = fwdAt(q.x), Rt = rightAt(q.x);
  float dl = dot(r, Rt), ds = dot(r, F);
  if (abs(dl) < 1e-3) return vec3(0.004);
  float side = sign(dl);
  float lam = (side * HALF - q.y) / dl;
  float y = P.y + lam * r.y;
  vec3 c = vec3(0.006, 0.0065, 0.008);
  if (y < 0. || y > CEIL) return c * (y < 0. ? 0.5 : 0.25);
  float s = q.x + lam * ds;
  return c + wallEmit(s, side, y, soft + lam * 0.02);
}

// How much light the lit cases throw onto a surface at P facing n.
vec3 caseLight(vec3 P, vec3 n) {
  vec3 c = vec3(0.);
  int k0 = firstNear(su(P).x);
  for (int j = 0; j < NEAR; j++) {
    int i = k0 + j;
    vec3 d = uCase[i].xyz - P;
    float d2 = dot(d, d);
    if (d2 > 90.) continue;
    d *= inversesqrt(d2);
    c += LED * uLit[i] * max(dot(n, d) * 0.8 + 0.2, 0.) / (1. + d2 * 1.4);
  }
  return c * 0.5;
}

// Brushed metal catching each case: the highlight runs across the grain (tangent t).
vec3 sheen(vec3 P, vec3 n, vec3 v, vec3 t, float sharp) {
  vec3 c = vec3(0.);
  int k0 = firstNear(su(P).x);
  for (int j = 0; j < NEAR; j++) {
    int i = k0 + j;
    vec3 d = uCase[i].xyz - P;
    float d2 = dot(d, d);
    if (d2 > 90.) continue;
    d *= inversesqrt(d2);
    vec3 h = normalize(d + v);
    float th = dot(t, h);
    float k = pow(max(1. - th * th, 0.), sharp) * max(dot(n, d), 0.);
    c += LED * uLit[i] * k / (1. + d2 * 0.9);
  }
  return c;
}

vec3 fog(vec3 col, vec3 P) {
  float L = length(P - uCam);
  return col * exp(-L * 0.05);
}
`;

const worldVert = (extra = '', body = '') => /* glsl */`
${head}
${extra}
varying vec3 vW; varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  ${body}
  gl_Position = uVP * w;
}`;

const mat = (o: { vert: string; frag: string; uniforms?: Record<string, THREE.IUniform>; side?: THREE.Side; transparent?: boolean; blend?: 'pre' | 'add' }) => {
  const m = new THREE.ShaderMaterial({
    vertexShader: o.vert, fragmentShader: o.frag,
    uniforms: { ...common, ...(o.uniforms ?? {}) },
    side: o.side ?? THREE.DoubleSide,
    transparent: !!o.transparent, depthWrite: !o.transparent,
  });
  if (o.blend === 'pre') {
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  } else if (o.blend === 'add') m.blending = THREE.AdditiveBlending;
  return m;
};

// ---------------------------------------------------------------- the walls: brushed steel panels and slits of light
export function wallMat() {
  return mat({
    vert: worldVert('attribute vec2 aSU; varying vec2 vSU;', 'vSU = aSU;'),
    frag: /* glsl */`
${head}
varying vec3 vW; varying vec3 vN; varying vec2 vSU;
void main() {
  float s = vSU.x, side = sign(vSU.y), y = vW.y;
  vec3 n = -rightAt(s) * side;
  vec3 v = normalize(uCam - vW);
  // panels a little under two metres wide, each its own sheet; the grain runs up and down
  float pj = (s + 0.3) / 1.86, pid = floor(pj);
  float e = min(fract(pj), 1. - fract(pj)) * 1.86;
  float w = fwidth(s);
  float seam = smoothstep(0.003, 0.003 + w * 1.5, e);
  float tone = 0.85 + 0.3 * h21(vec2(pid, side * 7.));
  float grain = vn(vec2(s * 190. + pid * 3., y * 1.2)) * 0.6 + vn(vec2(s * 55., y * 0.4)) * 0.4;
  vec3 base = vec3(0.05, 0.053, 0.058) * tone;
  vec3 col = base * vec3(0.012, 0.013, 0.016);
  // a faint sheen where the case light rakes across the grain
  col += caseLight(vW, n) * (0.025 + 0.03 * grain) * tone * pow(1. - abs(dot(v, n)), 2.);
  col *= mix(0.25, 1., seam);
  col += wallEmit(s, side, y, w);
  gl_FragColor = vec4(fog(col, vW), 1.);
}`,
  });
}

// ---------------------------------------------------------------- the far wall, with a lit door into the private room
export function endMat() {
  return mat({
    vert: worldVert('attribute vec2 aL; varying vec2 vL;', 'vL = aL;'),
    frag: /* glsl */`
${head}
uniform float uDoor;
varying vec3 vW; varying vec3 vN; varying vec2 vL;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(uCam - vW);
  if (dot(n, v) < 0.) n = -n;
  float x = vL.x, y = vL.y;
  float grain = vn(vec2(x * 190., y * 1.2));
  float pj = (x + 0.93) / 1.86, e = min(fract(pj), 1. - fract(pj)) * 1.86;
  float seam = smoothstep(0.003, 0.003 + fwidth(x) * 1.5, e);
  vec3 col = vec3(0.05, 0.053, 0.058) * (caseLight(vW, n) + 0.014);
  col += env(reflect(-v, n), vW, 0.4) * (0.2 + 0.1 * grain);
  // the door: a tall opening full of light, the frame of it catching on the steel
  float dx = abs(x) - 0.62, dy = y - 2.7;
  float inside = step(dx, 0.) * step(dy, 0.);
  float d = max(dx, dy);
  col += LED * uDoor * (0.22 * exp(-max(d, 0.) / 0.3) + 0.025 * exp(-max(d, 0.) / 1.6)) * (1. - inside);
  col *= mix(0.3, 1., seam);
  vec3 door = LED * uDoor * (1.1 + 0.7 * smoothstep(2.7, 0., y));
  col = mix(col, door, inside);
  gl_FragColor = vec4(fog(col, vW), 1.);
}`,
    uniforms: { uDoor: { value: 1 } },
  });
}

// ---------------------------------------------------------------- the floor: black stone tiles that hold a picture
export function floorMat(refl: THREE.Texture, soft: THREE.Texture) {
  return mat({
    vert: worldVert('attribute vec2 aSU; varying vec2 vSU;', 'vSU = aSU;'),
    frag: /* glsl */`
${head}
uniform sampler2D tRefl; uniform sampler2D tSoft; uniform vec2 uRes;
varying vec3 vW; varying vec3 vN; varying vec2 vSU;
void main() {
  float s = vSU.x, u = vSU.y;
  vec3 v = normalize(uCam - vW);
  vec2 g = vec2(s, u + 0.3) / 0.6;
  vec2 id = floor(g), f = fract(g);
  float tone = h21(id);
  vec2 e = min(f, 1. - f) * 0.6;
  float w = max(fwidth(s), fwidth(u));
  float grout = smoothstep(0.002, 0.002 + w * 1.2, min(e.x, e.y));
  // each tile lies a hair off flat, so the picture in it breaks at the joins
  vec2 tilt = (vec2(h21(id + 3.1), h21(id + 7.7)) - .5) * 0.006;
  vec2 uv = gl_FragCoord.xy / uRes + tilt;
  float c = max(v.y, 0.);
  float fr = 0.035 + 0.965 * pow(1. - c, 5.);
  vec3 sharp = texture2D(tRefl, uv).rgb, blur = texture2D(tSoft, uv).rgb;
  vec3 pic = mix(sharp, blur, 0.35 + 0.35 * tone);
  vec3 col = vec3(0.004, 0.0042, 0.005) * (0.8 + 0.4 * tone);
  vec3 up = vec3(0., 1., 0.);
  col += vec3(0.02) * caseLight(vW, up);
  // the slits pour onto the floor where it meets the wall
  int k0 = firstNear(s);
  for (int j = 0; j < NEAR; j++) {
    int i = k0 + j;
    float d = s - uSlit[i].x;
    float toCase = u * uSlit[i].y - uUCase;
    col += LED * uLit[i] * uSlitI * 0.045 * exp(-d * d / 1.6 - toCase * toCase / 1.4);
  }
  col += pic * mix(0.06, 0.5, fr) * (0.8 + 0.4 * tone);
  col *= mix(0.35, 1., grout);
  gl_FragColor = vec4(fog(col, vW), 1.);
}`,
    uniforms: { tRefl: { value: refl }, tSoft: { value: soft }, uRes: { value: new THREE.Vector2(1, 1) } },
  });
}

// ---------------------------------------------------------------- the ceiling: dark, with the rails the cases hang from
export function ceilMat() {
  return mat({
    vert: worldVert('attribute vec2 aSU; varying vec2 vSU;', 'vSU = aSU;'),
    frag: /* glsl */`
${head}
varying vec3 vW; varying vec3 vN; varying vec2 vSU;
void main() {
  float s = vSU.x, u = vSU.y;
  float rail = 1. - smoothstep(0.02, 0.02 + fwidth(u) * 1.5, abs(abs(u) - 2.0));
  float beam = 1. - smoothstep(0.08, 0.08 + fwidth(s) * 1.5, abs(fract(s / 2.4) - .5) * 2.4);
  vec3 col = vec3(0.0025, 0.0027, 0.0032) + caseLight(vW, vec3(0., -1., 0.)) * 0.006 * (1. + beam * 2. + rail * 3.);
  gl_FragColor = vec4(fog(col, vW), 1.);
}`,
  });
}

// ---------------------------------------------------------------- the cases: steel stands, lids of light, black glass decks
// One mesh for all twelve: aK says which case, aPart which part (0 stand, 1 shadow gap, 2 post, 3 lid, 4 cable),
// aL and aNL are the point and its normal in the case's own frame (x along, y up, z out towards the path).
export function steelMat(plates: THREE.Texture, things: THREE.Texture) {
  return mat({
    vert: /* glsl */`
${head}
attribute vec3 aL; attribute vec3 aNL; attribute float aK; attribute float aPart;
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vNL; varying float vK; varying float vPart;
void main() {
  vW = position; vN = normal; vL = aL; vNL = aNL; vK = aK; vPart = aPart;
  gl_Position = uVP * vec4(position, 1.);
}`,
    frag: /* glsl */`
${head}
uniform sampler2D tPlates; uniform sampler2D tThings;
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vNL; varying float vK; varying float vPart;
float litOf(int k) { float r = 0.; for (int i = 0; i < NN; i++) if (i == k) r = uLit[i]; return r; }
float yawOf(int k) { float r = 0.; for (int i = 0; i < NN; i++) if (i == k) r = uYaw[i]; return r; }
vec2 sizeOf(int k) { vec2 r = vec2(0.); for (int i = 0; i < NN; i++) if (i == k) r = uSize[i]; return r; }
vec4 caseOf(int k) { vec4 r = vec4(0.); for (int i = 0; i < NN; i++) if (i == k) r = uCase[i]; return r; }
void main() {
  int k = int(vK + .5);
  float lit = litOf(k);
  vec3 n = normalize(vN);
  vec3 v = normalize(uCam - vW);
  vec3 col;
  if (vPart > 0.5 && vPart < 1.5) {
    col = vec3(0.002);                                 // the shadow gap under the stand
  } else if (vPart > 2.5 && vPart < 3.5 && vNL.y < -0.5) {
    // the underside of the lid: a field of small lamps behind a diffuser
    vec2 g = vL.xz / 0.035;
    vec2 f = fract(g) - .5;
    float dotl = exp(-dot(f, f) * 18.);
    float rim = smoothstep(CW - 0.01, CW - 0.06, max(abs(vL.x), abs(vL.z)));
    col = LED * lit * (0.5 + 0.3 * dotl) * rim + LED * lit * 0.06;
    if (uFlip < 0.) col *= 0.22;
  } else if (vPart < 0.5 && vNL.y > 0.5) {
    // the deck: black glass, holding the object upside down and the lamps above it
    vec3 r = reflect(-v, vec3(0., 1., 0.));
    col = vec3(0.003);
    // the lid, seen in the deck
    float tl = (TOP - vW.y) / max(r.y, 1e-3);
    vec4 cs = caseOf(k);
    vec3 hit = vW + r * tl;
    vec2 off = hit.xz - cs.xz;
    float inLid = step(max(abs(off.x), abs(off.y)), CW * 0.95);
    float fr = 0.04 + 0.96 * pow(1. - max(v.y, 0.), 5.);
    // the object, upside down: where the reflected sight line crosses the object's own plane
    vec2 sz = sizeOf(k);
    float yaw = yawOf(k);
    vec3 fw = vec3(sin(yaw), 0., cos(yaw));
    vec3 ax = vec3(cos(yaw), 0., -sin(yaw));
    vec3 o = vec3(cs.x, DECK, cs.z);
    float den = dot(r, fw);
    if (abs(den) > 1e-3 && sz.y > 0.) {
      float t = dot(o - vW, fw) / den;
      vec3 q = vW + r * t;
      vec2 uv = vec2(dot(q - o, ax) / sz.x + .5, (q.y - DECK) / sz.y);
      if (t > 0. && uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) {
        vec2 cell = vec2(mod(float(k), 4.), floor(float(k) / 4.));
        vec4 th = texture2D(tThings, vec2((cell.x + uv.x) / 4., (2. - cell.y + uv.y) / 3.));
        col += th.rgb * lit * 0.32 * smoothstep(0.5, 0., uv.y);
      }
    }
    // a soft shadow where it stands
    vec2 lp = (vW.xz - cs.xz) / vec2(max(sz.x, 0.2) * 0.55, 0.16);
    col *= 1. - 0.7 * exp(-dot(lp, lp) * 1.5);
    col += LED * lit * 0.02;
  } else {
    // brushed stainless steel, the grain running round the stand
    vec3 t = abs(n.y) > 0.5 ? vec3(1., 0., 0.) : normalize(vec3(-n.z, 0., n.x));
    float grain = vn(vec2(dot(vW, t) * 2., dot(vW, cross(n, t)) * 220.));
    vec3 base = vec3(0.08, 0.083, 0.088);
    col = base * (caseLight(vW, n) * 1.6 + 0.16 + 0.1 * n.y);
    col += sheen(vW, n, v, t, 28.) * (0.09 + 0.06 * grain);
    col += env(reflect(-v, n), vW, 0.25) * (0.25 + 0.1 * grain);
    // its own light falls on the top of the lid edge and the posts
    if (vPart > 1.5 && vPart < 2.5) col += LED * lit * 0.05 * smoothstep(DECK, TOP, vW.y);
    if (vPart > 3.5) col = vec3(0.01) + LED * lit * 0.01;   // cables
    // the plate on the front of the stand, its name cut into it
    if (vPart < 0.5 && vNL.z > 0.5) {
      vec2 p = vec2(vL.x / 0.42 + .5, (vL.y - 0.62) / 0.1);
      if (p.x > 0. && p.x < 1. && p.y > 0. && p.y < 1.) {
        float a = texture2D(tPlates, vec2(p.x, (float(k) + p.y) / float(NN))).r;
        col = col * 0.55 + vec3(0.82, 0.8, 0.76) * a * (0.05 + 0.25 * caseLight(vW, n).r + 0.04 * lit);
      }
    }
  }
  gl_FragColor = vec4(fog(col, vW), 1.);
}`,
    uniforms: { tPlates: { value: plates }, tThings: { value: things } },
  });
}

// ---------------------------------------------------------------- glass
export function glassMat(k: number, back: boolean) {
  return mat({
    side: back ? THREE.BackSide : THREE.FrontSide, transparent: true, blend: 'pre',
    vert: worldVert('varying vec3 vL; varying vec3 vNL;', 'vL = position; vNL = normal;'),
    frag: /* glsl */`
${head}
uniform float uK;
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vNL;
void main() {
  int k = int(uK + .5);
  float lit = 0.; for (int i = 0; i < NN; i++) if (i == k) lit = uLit[i];
  vec3 n = normalize(vN);
  vec3 v = normalize(uCam - vW);
  if (dot(n, v) < 0.) n = -n;
  float c = max(dot(n, v), 0.);
  float fr = 0.04 + 0.96 * pow(1. - c, 5.);
  vec3 col = env(reflect(-v, n), vW, 0.) * fr * 0.75;
  // the lid's light caught in the glass, strongest just under it
  float y = vL.y / ${CASE.GLASS.toFixed(3)} + .5;
  col += LED * lit * (0.004 + 0.04 * pow(clamp(y, 0., 1.), 8.));
  // the cut edges of the panes
  vec3 a = abs(vL);
  float ex = abs(vNL.x) > 0.5 ? CW - a.z : CW - a.x;
  float ey = ${(CASE.GLASS / 2).toFixed(3)} - a.y;
  float w = fwidth(ex) + fwidth(ey);
  float edge = 1. - smoothstep(0.0, 0.004 + w * 1.2, min(ex, ey));
  col += vec3(0.7, 0.9, 0.85) * edge * (0.08 + 0.4 * lit * smoothstep(0.3, 1., y));
  float alpha = clamp(fr * 0.55 + 0.012 + edge * 0.2, 0., 1.);
  gl_FragColor = vec4(fog(col, vW), alpha);
}`,
    uniforms: { uK: { value: k } },
  });
}

// ---------------------------------------------------------------- the things themselves: photographs standing in the light
export function thingMat(map: THREE.Texture, k: number) {
  return mat({
    transparent: true, blend: 'pre',
    vert: worldVert('varying vec2 vUv;', 'vUv = uv;'),
    frag: /* glsl */`
${head}
uniform sampler2D tMap; uniform float uK;
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
void main() {
  int k = int(uK + .5);
  float lit = 0.; for (int i = 0; i < NN; i++) if (i == k) lit = uLit[i];
  vec4 t = texture2D(tMap, vUv);
  if (t.a < 0.004) discard;
  vec3 c = t.rgb / t.a;
  // the lid lights it from straight above: a touch more at the top, a touch less at the foot
  vec3 lt = c * lit * (1.02 + 0.3 * smoothstep(0.1, 1., vUv.y));
  lt += pow(max(max(c.r, c.g), c.b), 3.) * LED * lit * 0.22;
  gl_FragColor = vec4(fog(lt, vW) * t.a, t.a);
}`,
    uniforms: { tMap: { value: map }, uK: { value: k } },
  });
}
