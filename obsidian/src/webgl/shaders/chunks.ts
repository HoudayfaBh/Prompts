import { CONFIG } from '../../config';

/** Format a number as a GLSL float literal. */
const f = (n: number) => {
  const s = n.toFixed(6);
  return s.includes('.') ? s : `${s}.0`;
};

const P = CONFIG.path;
const T = CONFIG.terrain;

/* ------------------------------------------------------------------------- */
/*  Uniforms shared by every material (one JS object, see Experience.ts)     */
/* ------------------------------------------------------------------------- */
export const uniformsChunk = /* glsl */ `
uniform float uTime;
uniform float uCamZ;
uniform float uWrap;
uniform float uBehind;
uniform float uFarFade;

uniform vec2  uMouse;
uniform float uMouseActive;
uniform float uAspect;
uniform float uRadius;
uniform float uPush;
uniform vec3  uCursorWorld;
uniform float uCursorLight;

uniform float uProgress;
uniform float uStagger;
uniform float uDisperse;

uniform vec3  uAmber;
uniform vec3  uEmberCore;
uniform vec3  uEmberDeep;
uniform vec3  uKeyColor;
uniform vec3  uKeyDir;

uniform vec3  uZenith;
uniform vec3  uHorizon;
uniform vec3  uFogColor;
uniform vec3  uMist;
uniform vec3  uGlowColor;
uniform vec3  uGlowDir;
uniform float uGlowStrength;

uniform float uEdgeGlow;
uniform float uBaseGlow;
uniform float uProxGlow;
uniform float uEmberGlow;

uniform float uFocus;
uniform float uFocusRange;
uniform float uPixelRatio;
uniform float uViewportH;
uniform float uProjScale;
uniform vec2  uResolution;
uniform float uIntro;
`;

/* ------------------------------------------------------------------------- */
/*  Hash / value noise                                                       */
/* ------------------------------------------------------------------------- */
export const noiseChunk = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), u.x),
        mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), u.x),
        mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), u.x), u.y), u.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
/* Distance to the nearest Voronoi cell border (cracked-crust pattern). */
float voronoiEdge(vec2 x) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  vec2 mg = vec2(0.0);
  vec2 mr = vec2(0.0);
  float md = 8.0;
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 r = g + hash22(n + g) - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  md = 8.0;
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++) {
    vec2 g = mg + vec2(float(i), float(j));
    vec2 r = g + hash22(n + g) - f;
    vec2 dr = r - mr;
    if (dot(dr, dr) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(dr)));
  }
  return md;
}
float fbm2(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    s += a * vnoise2(p);
    p = p * 2.03 + vec2(17.1, 9.7);
    a *= 0.5;
  }
  return s;
}
`;

/* ------------------------------------------------------------------------- */
/*  Path, terrain, corridor wrapping, instancing helpers                      */
/* ------------------------------------------------------------------------- */
export const worldChunk = /* glsl */ `
float pathX(float z) {
  return ${f(P.ax[0])} * sin(z * ${f(P.fx[0])} + ${f(P.px[0])})
       + ${f(P.ax[1])} * sin(z * ${f(P.fx[1])} + ${f(P.px[1])})
       + ${f(P.ax[2])} * sin(z * ${f(P.fx[2])} + ${f(P.px[2])});
}
float pathY(float z) {
  return ${f(P.ay)} * sin(z * ${f(P.fy)} + ${f(P.py)});
}

float terrainH(vec2 xz) {
  float d  = xz.x - pathX(xz.y);
  float ad = abs(d);
  float w  = max(ad - ${f(T.floorHalfWidth)}, 0.0);
  float wall = ${f(T.wallHeight)} * (1.0 - exp(-(w * w) / ${f(T.wallWidth * T.wallWidth)})) + 0.05 * w;
  float n   = fbm2(xz * ${f(T.noiseScale)}) - 0.45;
  float amp = mix(0.35, ${f(T.noiseAmp)}, smoothstep(2.0, 16.0, ad));
  return pathY(xz.y) + wall + n * amp;
}

/* Recycle a z coordinate into the window that travels with the camera. */
float wrapZ(float z) {
  float start = uCamZ + uBehind;
  return start - mod(start - z, uWrap);
}

/* 0 at the far edge of the window → 1 once safely inside it. */
float farFade(float z) {
  float start = uCamZ + uBehind;
  return smoothstep(0.0, uFarFade, z - (start - uWrap));
}

vec3 qrot(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}

/* aOffset = (lateral offset from path, base z, sink depth, seed) */
vec3 instanceOrigin(vec4 off, out float fade) {
  float z = wrapZ(off.y);
  float x = pathX(z) + off.x;
  float y = terrainH(vec2(x, z)) - off.z;
  fade = farFade(z);
  return vec3(x, y, z);
}

/*
 * Per-point dissolve key in [0,1]. Shared by the crystal fragment shader and
 * the ember vertex shader so that each ember leaves the crystal exactly where
 * (and when) that patch of surface burns away.
 */
float dissolveKey(vec3 local, float seed) {
  float n = vnoise3(local * 2.4 + seed * 31.0);
  float h = clamp(local.y / 3.2, 0.0, 1.0);
  return clamp(n * 0.62 + (1.0 - h) * 0.28 + seed * 0.18 - 0.04, 0.0, 1.0);
}

float localProgress(float key) {
  return clamp(uProgress * (1.0 + uStagger) - key * uStagger, 0.0, 1.0);
}

/* Bokeh size factor: 0 at the focal plane, grows with defocus. */
float circleOfConfusion(float viewDepth) {
  float near = clamp((uFocus - uFocusRange - viewDepth) / 6.0, 0.0, 1.0);
  float far  = clamp((viewDepth - uFocus - uFocusRange) / 60.0, 0.0, 1.0) * 0.5;
  return max(near, far);
}
`;

/* ------------------------------------------------------------------------- */
/*  Atmosphere: sky gradient, distant glow, distance + height fog            */
/* ------------------------------------------------------------------------- */
export const atmosphereChunk = /* glsl */ `
vec3 atmosphere(vec3 dir) {
  float h = dir.y;
  vec3 col = mix(uHorizon, uZenith, smoothstep(-0.02, 0.4, h));
  col = mix(col, uFogColor, smoothstep(0.02, -0.3, h));
  // a narrow, distant volcanic glow sitting low on the horizon ahead
  float g = max(dot(normalize(vec3(dir.x, 0.0, dir.z) + 1e-5), uGlowDir), 0.0);
  float band = exp(-abs(h + 0.01) * 16.0);
  col += uGlowColor * (pow(g, 14.0) * 0.35 + pow(g, 80.0) * 0.6) * band * uGlowStrength * 0.06;
  return col;
}

/* Studio-like environment for reflections on volcanic glass. */
vec3 reflectionEnv(vec3 R) {
  vec3 col = atmosphere(R);
  // broad cool overhead softbox
  col += uKeyColor * smoothstep(0.05, 0.85, R.y) * 0.2;
  // crisp strip light → bright facet flashes
  float k = dot(R, normalize(uKeyDir));
  col += uKeyColor * (smoothstep(0.8, 0.96, k) * 0.7 + smoothstep(0.4, 0.9, k) * 0.08);
  // warm low horizon band ahead
  float g = max(dot(normalize(vec3(R.x, 0.0, R.z) + 1e-5), uGlowDir), 0.0);
  col += uGlowColor * exp(-abs(R.y - 0.03) * 7.0) * (0.03 + pow(g, 3.0) * 0.3) * uGlowStrength;
  // the smouldering valley floor, reflected in down-facing facets
  col += uEmberDeep * smoothstep(0.0, -0.6, R.y) * 0.06;
  return col;
}

vec3 applyFog(vec3 col, vec3 wp) {
  vec3 toP = wp - cameraPosition;
  float d = length(toP);
  vec3 dir = toP / max(d, 1e-4);
  float fogA = 1.0 - exp(-pow(d * 0.0165, 1.55));
  // low-lying mist that drifts along the valley floor
  float floorY = pathY(wp.z);
  float hgt = max(wp.y - floorY, 0.0);
  float mistN = vnoise2(wp.xz * 0.06 + vec2(uTime * 0.05, -uTime * 0.03));
  float mist = exp(-hgt * 0.45) * (0.35 + 0.65 * mistN) * (1.0 - exp(-d * 0.035));
  vec3 fogCol = atmosphere(dir);
  col = mix(col, uMist + fogCol * 0.5, clamp(mist * 0.4, 0.0, 1.0));
  return mix(col, fogCol, fogA);
}
`;

/** Vertex-only helpers (they need projectionMatrix). */
export const cursorChunk = /* glsl */ `
/*
 * Cursor proximity, computed in screen space: project a world point, measure
 * its distance to the (damped) cursor in aspect-corrected NDC, and return a
 * world-space push along the camera's right/up axes with a soft falloff.
 */
vec3 cursorField(vec3 wp, out float prox) {
  vec4 clip = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  float w = max(clip.w, 0.001);
  vec2 ndc = clip.xy / w;
  vec2 d = (ndc - uMouse) * vec2(uAspect, 1.0);
  float dist = length(d);
  float x = clamp(1.0 - dist / (uRadius * 2.0), 0.0, 1.0);
  prox = x * x * (3.0 - 2.0 * x);
  prox *= prox;
  prox *= uMouseActive * step(0.0, clip.w);
  vec2 dir = dist > 1e-4 ? d / dist : vec2(0.0, 1.0);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 back  = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float depthScale = clamp(w * 0.09, 0.35, 3.0);
  return (right * dir.x + up * dir.y * 0.85 - back * 0.35) * prox * uPush * depthScale;
}
`;

/** Fragment-only helpers (they need gl_FragCoord). */
export const fragmentChunk = /* glsl */ `
/* Per-pixel cursor proximity: a soft screen-space falloff across surfaces. */
float screenProx() {
  vec2 ndc = gl_FragCoord.xy / uResolution * 2.0 - 1.0;
  vec2 d = (ndc - uMouse) * vec2(uAspect, 1.0);
  float x = clamp(1.0 - length(d) / (uRadius * 2.0), 0.0, 1.0);
  x = x * x * (3.0 - 2.0 * x);
  return x * x * uMouseActive;
}
`;

export const commonChunk = uniformsChunk + noiseChunk + worldChunk + atmosphereChunk;
/** For fragment shaders. */
export const fragmentCommon = commonChunk + fragmentChunk;
/** For vertex shaders. */
export const vertexCommon = commonChunk + cursorChunk;
