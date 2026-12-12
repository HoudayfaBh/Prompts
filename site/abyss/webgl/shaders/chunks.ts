import { pathGLSL } from '../world';
import { ZONE_COUNT } from '../uniforms';

/* -------------------------------------------------------------------------- */
/*  Shared GLSL. Jellyfish meshes and the particles they dissolve into use     */
/*  the exact same functions, so a particle always knows where "its" patch     */
/*  of tissue is, at any progress value — the transformation is a pure         */
/*  function of (progress, time) and can be reversed at any frame.             */
/* -------------------------------------------------------------------------- */

export const uniformsGLSL = /* glsl */ `
#define PI 3.14159265
#define TAU 6.28318531

uniform float uTime;
uniform float uTravel;
uniform float uProgress;
uniform float uIntro;

uniform vec3  uCamRight;
uniform vec3  uCamUp;
uniform float uTanHalfFov;
uniform float uAspect;
uniform float uProjScale;
uniform float uPxScale;

uniform float uWindow;
uniform float uBehind;
uniform float uFogDensity;
uniform float uCenterClear;
uniform vec3  uCurrent;

uniform sampler2D uField;
uniform float uPush;
uniform float uProxGlow;

uniform float uFocus;
uniform float uFocusRange;
uniform float uBokeh;

uniform float uDisperse;
uniform float uDrift;
uniform float uTransformGlow;

uniform vec3 uCyan;
uniform vec3 uBlue;
uniform vec3 uViolet;
uniform float uGlow;

#define ZONES ${ZONE_COUNT}
uniform float uZoneLength;
uniform vec3 uZoneA[ZONES];
uniform vec3 uZoneB[ZONES];
uniform vec3 uZoneC[ZONES];
uniform vec4 uZoneW[ZONES];
uniform float uZoneScale[ZONES];
uniform float uHero;
`;

export const noiseGLSL = /* glsl */ `
float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x);
  float b = mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x);
  float c = mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x);
  float d = mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x);
  return mix(mix(a, b, f.y), mix(c, d, f.y), f.z);
}

/* Which patch of an organism dissolves when. kind: 0 bell, 1 tentacle, 2 oral arm.
   'spread' is the organism's distance from the screen centre, so the wave of
   dissolution radiates outwards from the button. */
float dissolveKey(float kind, float a, float b, float seed, float spread) {
  vec3 q = kind < 0.5
    ? vec3(cos(a * TAU) * b * 2.6, sin(a * TAU) * b * 2.6, seed * 17.0)
    : vec3(a * 9.0 + kind * 3.7, b * 4.5, seed * 17.0);
  float n = vnoise(q) * 0.8 + vnoise(q * 3.1 + 7.0) * 0.2;
  return clamp(n * 0.58 + hash11(seed * 91.7) * 0.17 + spread * 0.25, 0.0, 1.0);
}
/* soft rainbow, for the diffracting comb rows of ctenophores */
vec3 rainbow(float h) {
  vec3 c = 0.5 + 0.5 * cos(TAU * (h + vec3(0.0, 0.33, 0.67)));
  return mix(vec3(dot(c, vec3(0.3, 0.5, 0.2))), c, 0.8);
}
float localProgress(float key) {
  return smoothstep(key * 0.6, key * 0.6 + 0.4, uProgress);
}
`;

export const worldGLSL = /* glsl */ `
${pathGLSL()}

/* signed distance ahead of the camera for an element whose base depth is z0 */
float aheadOf(float z0, float window, float behind) {
  return mod(z0 - uTravel, window) - behind;
}
/* grow in from the far edge of the window (and during the intro) */
float emergence(float d, float window, float behind, float seed) {
  float far = window - behind;
  float e = smoothstep(far, far * 0.6, d);
  float intro = smoothstep(0.0, 1.0, uIntro * 1.6 - hash11(seed * 13.1) * 0.6);
  return e * intro;
}
float fogFactor(float depth) { return exp(-depth * uFogDensity); }

/* ---- coloured waters ------------------------------------------------------
   Zones follow one another along the path and blend over the last third of
   each, so the next colour is always glowing further down the tunnel. */
struct Zone { vec3 a; vec3 b; vec3 c; vec4 w; float scale; };
Zone zoneAt(float s) {
  float z = s / uZoneLength;
  float fz = floor(z);
  int i = int(mod(fz, float(ZONES)));
  int n = int(mod(fz + 1.0, float(ZONES)));
  float t = smoothstep(0.62, 1.0, z - fz);
  Zone o;
  o.a = mix(uZoneA[i], uZoneA[n], t);
  o.b = mix(uZoneB[i], uZoneB[n], t);
  o.c = mix(uZoneC[i], uZoneC[n], t);
  o.w = mix(uZoneW[i], uZoneW[n], t);
  o.scale = mix(uZoneScale[i], uZoneScale[n], t);
  return o;
}
/* each organism wears one of its zone's three colours */
vec3 zoneSlot(Zone z, float r) { return r < 0.56 ? z.a : (r < 0.85 ? z.b : z.c); }

mat3 rotation(float yaw, float tx, float tz) {
  float cy = cos(yaw), sy = sin(yaw);
  float cx = cos(tx), sx = sin(tx);
  float cz = cos(tz), sz = sin(tz);
  mat3 ry = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cx, sx, 0.0, -sx, cx);
  mat3 rz = mat3(cz, sz, 0.0, -sz, cz, 0.0, 0.0, 0.0, 1.0);
  return ry * rz * rx;
}
float nearFade(float depth) { return smoothstep(0.3, 2.8, depth); }

/* soft, slow 3D flow used for currents and plankton suspension */
vec3 flow(vec3 p, float t) {
  return vec3(
    sin(p.y * 0.9 + t * 0.31) + sin(p.z * 0.55 - t * 0.23 + 1.7),
    sin(p.z * 0.8 + t * 0.27 + 2.3) + sin(p.x * 0.6 + t * 0.19),
    sin(p.x * 0.7 - t * 0.29 + 4.1) + sin(p.y * 0.5 + t * 0.21 + 0.6)
  ) * 0.5;
}

/* ---- cursor disturbance field ------------------------------------------ */
/* The field is a screen-space texture: xy = push direction × strength in
   aspect-corrected screen units, z = disturbance intensity. It is advected
   with a slow decay, so displaced organisms drift back naturally. */
vec3 fieldAt(vec4 clip) {
  if (clip.w <= 0.05) return vec3(0.0);
  vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec3(0.0);
  return texture2D(uField, uv).xyz;
}
vec3 screenToWorld(vec2 push, float depth) {
  return (uCamRight * push.x + uCamUp * push.y) * depth * uTanHalfFov * uPush;
}
float screenSpread(vec4 clip) {
  vec2 ndc = clip.xy / max(clip.w, 0.05);
  return clamp(length(vec2(ndc.x * uAspect, ndc.y)) * 0.75, 0.0, 1.0);
}
/* dim organisms that sit behind the headline */
float centerMask(vec4 clip) {
  if (clip.w <= 0.0) return 1.0;
  vec2 ndc = clip.xy / clip.w;
  float e = length(vec2(ndc.x * uAspect * 0.52, ndc.y * 1.05 + 0.06));
  float k = smoothstep(0.18, 0.95, e);
  return mix(1.0 - uCenterClear, 1.0, k * k * (3.0 - 2.0 * k));
}

/* ---- point sprites with a cheap physically-motivated defocus ------------- */
float spriteSize(float worldSize, float depth, out float energy, out float bokeh) {
  float px = worldSize * uProjScale / max(depth, 0.05);
  float coc = clamp((abs(depth - uFocus) - uFocusRange * 0.3) / uFocusRange, 0.0, 1.0);
  float blur = coc * coc * uBokeh * uPxScale * (depth < uFocus ? 1.6 : 1.0);
  float size = max(sqrt(px * px + blur * blur), 1.5);
  size = min(size, 90.0 * uPxScale);
  energy = pow(clamp(px / size, 0.0, 1.0), 1.35);
  bokeh = clamp(blur / size, 0.0, 1.0);
  return size;
}
`;

/** Per-instance jellyfish frame and procedural anatomy. Vertex shaders only. */
export const jellyGLSL = /* glsl */ `
attribute vec4 aInst;   // offset.xy around the path, base depth z0, scale
attribute vec4 aMotion; // seed, pulse frequency, pulse phase, yaw
attribute vec4 aShape;  // bell height, bell opening (phi max), tentacle length, species (0 moon, 1 bell, 2 comb)
attribute vec4 aLook;   // tilt x, tilt z, colour slot, brightness

struct Jelly {
  vec3 center;
  mat3 R;
  float scale;
  float d;
  float emerge;
  float c;
  float seed;
  vec3 rim;     // the organism's own colour
  vec3 body;    // a second hue for the translucent bell
  vec3 accent;  // canals, gonads, oral arms
};

/* bell contraction: a quick squeeze followed by a long, slow relaxation */
float pulseAt(float t, vec2 pulse) {
  float ph = fract(t * pulse.x + pulse.y);
  return smoothstep(0.0, 0.2, ph) * (1.0 - smoothstep(0.2, 0.92, ph));
}

float isComb(vec4 shape) { return step(1.5, shape.w); }
float oralLength(vec4 shape) { return shape.w < 0.5 ? 1.05 : (shape.w < 1.5 ? 0.7 : 0.0); }

Jelly jellyInstance() {
  Jelly j;
  j.seed = aMotion.x;
  j.d = aheadOf(aInst.z, uWindow, uBehind);
  j.emerge = emergence(j.d, uWindow, uBehind, j.seed);

  // the water it lives in decides its colours, how common it is and its size
  Zone zn = zoneAt(uTravel + j.d);
  float w = aShape.w < 0.5 ? zn.w.x : (aShape.w < 1.5 ? zn.w.y : zn.w.z);
  float r = hash11(j.seed * 71.3) * 0.94 + 0.03;
  j.emerge *= mix(smoothstep(r - 0.05, r + 0.05, w), 1.0, uHero);
  j.rim = zoneSlot(zn, aLook.z);
  j.body = mix(zn.b, j.rim, aLook.z < 0.56 ? 0.35 : 0.6);
  j.accent = aLook.z < 0.85 ? zn.c : zn.a;
  float t = uTime;
  j.c = pulseAt(t, aMotion.yz);

  float sway = sin(t * 0.21 + j.seed * 17.0) * 0.12;
  j.R = rotation(
    aMotion.w + t * 0.03 * (j.seed - 0.5),
    aLook.x + sway,
    aLook.y + sin(t * 0.17 + j.seed * 9.0) * 0.1
  );
  j.scale = aInst.w * mix(0.3, 1.0, j.emerge) * mix(zn.scale, 1.0, uHero);

  // a stroke lifts the bell, then it glides and sinks back while relaxing
  float ph = fract(t * aMotion.y + aMotion.z);
  float lift = (smoothstep(0.03, 0.5, ph) - ph) * 0.45;
  vec3 drift = vec3(
    sin(t * 0.07 + j.seed * 40.0) * 0.7,
    sin(t * 0.09 + j.seed * 23.0) * 0.5,
    cos(t * 0.06 + j.seed * 31.0) * 0.6
  );
  j.center = pathPos(uTravel + j.d) + vec3(aInst.xy, 0.0) + drift + j.R * vec3(0.0, lift, 0.0) * aInst.w;
  return j;
}

vec3 bellLocal(float u, float v, float c, vec4 shape, float seed) {
  float comb = isComb(shape);
  float th = u * TAU;
  float phi = v * shape.y;
  float r = sin(phi);
  float y = cos(phi) * shape.x;
  float k = c * (1.0 - comb * 0.85);
  r += (1.0 - comb) * smoothstep(0.72, 1.0, v) * 0.07;            // flared margin
  r *= 1.0 - k * 0.22 * smoothstep(0.1, 1.0, v);                  // contraction
  y += k * 0.16 * v * v * shape.x;
  r *= 1.0 + (1.0 - comb) * v * v * 0.04 * sin(th * 8.0 + uTime * 1.6 + seed * 50.0);
  r *= 1.0 + comb * 0.06 * cos(th * 2.0);                         // lobed ctenophore
  return vec3(cos(th) * r, y, sin(th) * r);
}

/* approximate ellipsoid normal of the bell */
vec3 bellNormal(float u, float v, vec4 shape) {
  float th = u * TAU;
  float phi = v * shape.y;
  return normalize(vec3(sin(phi) * cos(th), cos(phi) / max(shape.x, 0.2), sin(phi) * sin(th)));
}

vec3 tentacleLocal(float ti, float s, vec4 shape, float seed, vec2 pulse) {
  float th = ti * TAU;
  float L = shape.z;
  // the contraction wave travels down the filament with a delay
  float lag = pulseAt(uTime - s * 0.55, pulse);
  vec3 root = bellLocal(ti, 0.97, lag, shape, seed);
  float ph = seed * 61.0 + ti * 23.0;
  float rr = length(root.xz) * (1.0 - 0.3 * s) * (1.0 - lag * 0.16 * s);
  vec3 p = vec3(cos(th) * rr, root.y - s * L * (1.0 - lag * 0.1), sin(th) * rr);
  float w = s * (0.3 + 0.7 * s) * L * 0.17;
  p.x += sin(s * 5.0 - uTime * 1.25 + ph) * w;
  p.z += cos(s * 4.3 - uTime * 1.05 + ph * 1.7) * w;
  return p;
}

vec3 oralLocal(float ai, float s, vec4 shape, float seed) {
  float th = ai * TAU + 0.4;
  float L = oralLength(shape);
  float y0 = shape.x * (0.12 + 0.35 * cos(shape.y));
  float rr = 0.1 * (1.0 + s * 1.4);
  vec3 p = vec3(cos(th) * rr, y0 - s * L, sin(th) * rr);
  float w = s * L * 0.2;
  p.x += sin(s * 6.5 - uTime * 0.85 + seed * 13.0 + ai * 9.0) * w;
  p.z += cos(s * 5.5 - uTime * 0.75 + seed * 7.0 + ai * 5.0) * w;
  return p;
}

vec3 jellyLocal(float kind, float a, float b, Jelly j) {
  if (kind < 0.5) return bellLocal(a, b, j.c, aShape, j.seed);
  if (kind < 1.5) return tentacleLocal(a, b, aShape, j.seed, aMotion.yz);
  return oralLocal(a, b, aShape, j.seed);
}

/* local → world, with trailing filaments bent by the slow ambient current */
vec3 jellyWorld(Jelly j, vec3 local, float kind, float s) {
  vec3 p = j.center + j.R * local * j.scale;
  float len = kind < 0.5 ? 0.0 : (kind < 1.5 ? aShape.z : oralLength(aShape));
  p += uCurrent * (s * s) * len * j.scale * 0.55;
  return p;
}
`;

/** Soft round sprite: a gaussian dot in focus, a flat disc with a faint rim when defocused. */
export const spriteFragment = /* glsl */ `
varying vec3 vColor;
varying float vBokeh;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float r = sqrt(r2);
  float sharp = exp(-r2 * 5.0);
  float disc = smoothstep(1.0, 0.72, r) * (0.62 + 0.38 * smoothstep(0.35, 0.92, r));
  float a = mix(sharp, disc * 0.55, vBokeh);
  gl_FragColor = vec4(vColor * a, 1.0);
}
`;
