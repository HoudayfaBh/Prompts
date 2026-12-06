// NEGATIVE: every surface is drawn in display values (no colour management), so film can
// multiply what is behind it and type can invert it.

const common = /* glsl */ `
precision highp float;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

// Depth of field and air, shared by everything that hangs.
const air = /* glsl */ `
uniform float uFocus;   // distance that is sharp
uniform float uPx;      // blur scale: canvas height / 900
uniform float uFogK;
uniform float uFog2;    // among the film, far things are lost in the light altogether
uniform float uSoft;    // extra blur for everything (a print is open)
float dofPx(float d) {
  float near = clamp((uFocus - d) / uFocus, 0.0, 1.0);
  float far = clamp((d - uFocus) / 55.0, 0.0, 1.0);
  return uPx * (near * near * 54.0 + far * 6.0 + uSoft * 9.0);
}
float fogAt(float d) { float x = max(d - 5.0, 0.0); return 1.0 - exp(-x * uFogK - x * x * uFog2 * uFog2); }
float nearFade(float d) { return smoothstep(0.12, 1.5, d); }
// Blurred lookup: the mip level that matches a blur of 'px' screen pixels, four taps.
vec4 soft(sampler2D map, vec2 uv, vec2 texSize, float px) {
  vec2 du = dFdx(uv), dv = dFdy(uv);
  float tpp = max(length(du * texSize), length(dv * texSize));
  float lod = max(log2(max(tpp * max(px, 1.0), 1e-4)), 0.0);
  vec2 a = (du + dv) * px * 0.3, b = (du - dv) * px * 0.3;
  return 0.25 * (textureLod(map, uv + a, lod) + textureLod(map, uv - a, lod) + textureLod(map, uv + b, lod) + textureLod(map, uv - b, lod));
}
// 0 at the edge of a sheet, 1 inside; the edge softens with the blur.
float edgeCover(vec2 uv, float px) {
  vec2 w = fwidth(uv) * max(px, 1.0);
  vec2 e = smoothstep(vec2(0.0), w, uv) * smoothstep(vec2(0.0), w, 1.0 - uv);
  return e.x * e.y;
}
`;

export const hangVert = /* glsl */ `
uniform float uCurl;
attribute vec2 aMap;
varying vec2 vUv;
varying vec2 vMap;
varying vec3 vPos;
void main() {
  vUv = uv;
  vMap = aMap;
  vec3 p = position;
  float cx = uv.x - 0.5;
  p.z += uCurl * (cx * cx * 4.0 - 0.33);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

// Film. Pass 0 multiplies what is behind (transmittance); pass 1 adds the little light
// the emulsion throws back, where a negative against the dark reads as a faint positive.
// Strip maps: R = picture, G = inside a frame, B = edge printing, A = film (0 in the perforations).
// Sheet maps are the photograph itself; rebate and notches are drawn here.
export const filmFrag = /* glsl */ `
${common}
${air}
uniform sampler2D uMap;
uniform vec2 uTex;
uniform vec3 uFront;
uniform float uSheen;
uniform float uGhost;   // gallery: film is only a ghost
uniform vec4 uWall;     // the lightbox on screen: centre (0..1), half size in screen heights
uniform vec2 uRes;
varying vec2 vUv;
varying vec2 vMap;
varying vec3 vPos;

void main() {
  float d = -vPos.z;
  float px = dofPx(d);
  float cover = edgeCover(vUv, px) * nearFade(d);
#ifdef SHEET
  vec2 b = vec2(0.036, 0.036 * uTex.x / uTex.y);
  vec2 iuv = (vUv - b) / (1.0 - 2.0 * b);
  vec2 w = fwidth(vUv) * max(px, 1.0);
  vec2 inside = smoothstep(b - w, b + w, vUv) * smoothstep(b - w, b + w, 1.0 - vUv);
  float frame = inside.x * inside.y;
  float lum = soft(uMap, clamp(iuv, 0.0, 1.0), uTex, px).r;
  // three code notches in the top edge
  float notch = 0.0;
  for (int i = 0; i < 3; i++) {
    vec2 c = vec2(0.80 + float(i) * 0.045, 1.0);
    vec2 q = (vUv - c) * vec2(1.0, uTex.y / uTex.x);
    notch = max(notch, smoothstep(0.014 + w.x, 0.014 - w.x, length(q)));
  }
  cover *= 1.0 - notch;
  float mark = 0.0;
#else
  vec4 t = soft(uMap, vMap, uTex, px);
  float lum = t.r;
  float frame = t.g;
  float mark = t.b;
  cover *= t.a;
#endif
  // a negative: what was bright is dense
  lum = smoothstep(0.02, 0.94, lum);
  float dens = mix(0.085, 0.07 + 0.90 * pow(lum, 0.86), frame);
  dens = max(dens, mark * 0.86);
  float tr = 1.0 - dens;
  float fog = fogAt(d);
#ifdef ADD
  // against the lightbox the film is seen by the light through it, not the light on it
  vec2 sp = (gl_FragCoord.xy / uRes - uWall.xy) * vec2(uRes.x / uRes.y, 1.0);
  vec2 wq = abs(sp) - uWall.zw * 0.9;
  float wd = (length(max(wq, 0.0)) + min(max(wq.x, wq.y), 0.0) - uWall.w * 0.1) / (uWall.w * 0.5 + 0.006);
  float behind = smoothstep(0.5, -0.4, wd);
  // light thrown back by the silver, and a sheen that travels as the film turns
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
  vec3 v = normalize(-vPos);
  float fres = pow(1.0 - abs(dot(n, v)), 3.0);
  float glint = pow(max(dot(reflect(-v, n), normalize(vec3(0.25, 0.5, 1.0))), 0.0), 26.0);
  vec3 e = uFront * (0.04 + 0.66 * dens) * (1.0 - 0.8 * behind) + uSheen * vec3(1.0, 0.72, 0.42) * (0.55 * glint + 0.12 * fres);
  gl_FragColor = vec4(e * cover * (1.0 - fog), 0.0);
#else
  vec3 T = pow(vec3(tr), vec3(0.78, 1.42, 2.7)) * vec3(0.99, 0.80, 0.56);
  gl_FragColor = vec4(mix(vec3(1.0), T, cover * (1.0 - fog) * (1.0 - uGhost * 0.45)), 1.0);
#endif
}
`;

// A print on fibre paper. Red under the safelight, neutral under the white lamp;
// blank until it develops (shadows come up first); the back is its negative on a lightbox.
export const printFrag = /* glsl */ `
${common}
${air}
uniform sampler2D uMap;
uniform vec2 uTex;
uniform float uLit;      // white light on this print
uniform float uDev;      // development 0..1
uniform float uDim;      // another print is open
uniform float uOpen;     // this print is open: no fog, no blur
uniform float uSeed;
uniform float uTime;
uniform vec4 uLoupe;     // xy centre (uv), z radius (in print heights), w strength
uniform float uAspect;   // sheet width / height
varying vec2 vUv;
varying vec3 vPos;

float grainAt(vec2 uv, float s) {
  return (hash12(floor(uv * s) + floor(uTime * 12.0) * 7.31) - 0.5);
}

void main() {
  float d = -vPos.z;
  float px = dofPx(d) * (1.0 - uOpen);
  float cover = edgeCover(vUv, px) * mix(nearFade(d), 1.0, uOpen);
  float fog = fogAt(d) * (1.0 - uOpen);

  // the loupe
  vec2 uv = vUv;
  vec2 lq = (vUv - uLoupe.xy) * vec2(uAspect, 1.0);
  float lr = length(lq) / max(uLoupe.z, 1e-4);
  float inLoupe = smoothstep(1.0, 0.985, lr) * uLoupe.w;
  float bulge = 1.0 / (2.6 - 0.9 * lr * lr);
  uv = mix(uv, uLoupe.xy + (vUv - uLoupe.xy) * bulge, inLoupe);

  vec2 b = vec2(0.058 / uAspect, 0.058);
  vec2 iuv = (uv - b) / (1.0 - 2.0 * b);
  vec2 w = fwidth(vUv) * max(px, 1.0);
  vec2 ins = smoothstep(b - w, b + w, uv) * smoothstep(b - w, b + w, 1.0 - uv);
  float frame = ins.x * ins.y;
  float lum = soft(uMap, clamp(iuv, 0.0, 1.0), uTex, px).r;

  vec3 col;
  if (gl_FrontFacing) {
    // development: the deepest tones arrive first, unevenly
    float mott = vnoise(vUv * vec2(uAspect, 1.0) * 5.0 + uSeed) * 0.22;
    float t = uDev * 1.5 - mott;
    float up = smoothstep(lum * 0.95, lum * 0.95 + 0.42, t);
    float tone = mix(1.0, mix(1.0, lum, up), frame);
    tone = mix(tone, pow(tone, 0.8), (1.0 - uDev) * 0.5);
    float paper = 0.955 - 0.03 * vnoise(vUv * 260.0) - 0.05 * (1.0 - cover);
    float v = tone * paper;
    v += grainAt(uv * vec2(uAspect, 1.0), 900.0) * 0.07 * inLoupe * frame;
    vec3 red = vec3(0.92, 0.105, 0.04) * (0.20 + 0.80 * pow(v, 1.15));
    red = mix(red, vec3(0.94, 0.16, 0.07) * v, 0.55);
    vec3 white = vec3(1.0, 0.972, 0.925) * v;
    white = mix(white, white * vec3(1.02, 0.99, 0.95), 1.0 - v);
    col = mix(red * (1.0 - uDim * 0.72), white, uLit);
  } else {
    // the negative, lit from behind
    vec2 fuv = vec2(1.0 - iuv.x, iuv.y);
    float l2 = soft(uMap, clamp(fuv, 0.0, 1.0), uTex, px).r;
    float dens = mix(0.085, 0.07 + 0.90 * pow(l2, 0.82), frame);
    vec3 T = pow(vec3(1.0 - dens), vec3(0.78, 1.42, 2.7)) * vec3(0.99, 0.80, 0.56);
    float box = 0.94 + 0.06 * vnoise(vUv * 3.0 + 4.0);
    col = vec3(1.0, 0.95, 0.86) * box * T;
    col += grainAt(uv * vec2(uAspect, 1.0), 900.0) * 0.06 * inLoupe;
  }
  // rim of the loupe
  float ring = smoothstep(0.90, 0.985, lr) * smoothstep(1.02, 0.985, lr) * uLoupe.w;
  col = mix(col, col * 0.25, ring * 0.9);
  col += vec3(1.0, 0.95, 0.88) * smoothstep(0.985, 1.0, lr) * smoothstep(1.03, 1.0, lr) * uLoupe.w * 0.5;

  col = mix(col, vec3(0.012, 0.002, 0.002), fog);
  gl_FragColor = vec4(col, cover);
}
`;

// Soft light around a lit print.
export const haloFrag = /* glsl */ `
${common}
uniform float uLit;
uniform float uAspect;
varying vec2 vUv;
varying vec3 vPos;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  vec2 q = max(abs(p) - vec2(0.50), 0.0);
  float g = exp(-length(q * vec2(uAspect, 1.0)) * 4.2) * smoothstep(1.0, 0.55, max(abs(p.x), abs(p.y)));
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.66) * g * uLit * 0.20, 0.0);
}
`;

export const fullVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// What is behind everything. Travel: a lightbox far ahead in warm haze.
// Gallery: darkness and one red lamp.
export const backFrag = /* glsl */ `
${common}
uniform vec2 uLight;     // lightbox centre on screen (0..1)
uniform vec2 uHalf;      // its half size, in screen heights
uniform vec2 uLamp;      // safelight centre on screen
uniform float uLampR;    // its radius, in screen heights
uniform float uPhase;    // 0 the negative, 1 the prints
uniform float uAspect;
uniform float uTime;
uniform float uDim;
varying vec2 vUv;

float sdBox(vec2 p, vec2 b) {
  vec2 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}

void main() {
  vec2 st = vec2(vUv.x * uAspect, vUv.y);
  vec3 col = vec3(0.0);
  if (uPhase < 0.999) {
    vec2 p = st - vec2(uLight.x * uAspect, uLight.y);
    float f = uHalf.y * 0.5 + 0.006;
    float t = (sdBox(p, uHalf * 0.9) - uHalf.y * 0.1) / f;      // 0 at the edge of the light, negative inside
    float drift = 0.88 + 0.12 * vnoise(st * 2.4 + uTime * 0.05);
    vec3 c = vec3(0.013, 0.0045, 0.003);
    c += vec3(0.42, 0.042, 0.012) * exp(-max(t, 0.0) * 0.75) * 0.5 * drift;     // red air, wide
    c += vec3(0.96, 0.40, 0.08) * exp(-max(t, 0.0) * 2.5) * 0.72 * drift;        // amber, close in
    c = mix(c, vec3(1.0, 0.70, 0.30), smoothstep(0.28, -0.22, t));               // the gold edge
    float tubes = 0.975 + 0.025 * sin((p.y / max(uHalf.y, 1e-3)) * 11.0);
    c = mix(c, vec3(1.0, 0.955, 0.865) * tubes, smoothstep(-0.04, -0.95, t));    // the lightbox
    col = c * (1.0 - uPhase);
  }
  if (uPhase > 0.001) {
    vec2 p = st - vec2(uLamp.x * uAspect, uLamp.y);
    float r = length(p);
    float disc = smoothstep(uLampR + 0.004, uLampR - 0.004, r);
    float halo = exp(-max(r - uLampR, 0.0) / (uLampR * 1.5 + 0.10));
    float wide = exp(-r / (0.55 + uLampR));
    vec3 c = vec3(0.012, 0.0025, 0.002);
    c += vec3(0.33, 0.016, 0.008) * wide * 0.5;
    c += vec3(0.82, 0.075, 0.025) * halo * 0.34;
    c = mix(c, vec3(0.97, 0.16, 0.055) * (0.93 + 0.07 * (1.0 - r / max(uLampR, 1e-3))), disc);
    col += c * uPhase * (1.0 - uDim * 0.55);
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

// Wires and clips: one flat colour that thins with distance.
export const wireVert = /* glsl */ `
varying float vD;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
export const wireFrag = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uFogK;
uniform float uFog2;
uniform float uAlpha;
varying float vD;
void main() {
  float x = max(vD - 5.0, 0.0);
  float fog = 1.0 - exp(-x * uFogK - x * x * uFog2 * uFog2);
  gl_FragColor = vec4(uColor, uAlpha * (1.0 - fog) * smoothstep(0.1, 1.2, vD));
}
`;

// Dust in the air.
export const dustVert = /* glsl */ `
uniform float uTime;
uniform float uPx;
uniform vec3 uEye;
uniform float uSpan;
attribute vec4 aSeed;
varying float vA;
void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.11 * (0.5 + aSeed.x) + aSeed.y * 6.28) * 0.5;
  p.y += sin(uTime * 0.07 * (0.5 + aSeed.z) + aSeed.x * 6.28) * 0.4 - uTime * 0.012 * (0.4 + aSeed.w);
  p.y = mod(p.y + 1.0, 6.0) - 1.0;
  // wrap around the eye so there is always dust near it
  p.xz = uEye.xz + mod(p.xz - uEye.xz + uSpan * 0.5, uSpan) - uSpan * 0.5;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = -mv.z;
  float size = (0.012 + 0.03 * aSeed.w) * uPx * 900.0 / max(d, 0.3);
  float blur = clamp(abs(d - 8.0) / 8.0, 0.0, 1.0);
  gl_PointSize = size * (1.0 + blur * 2.5);
  vA = (0.5 + 0.5 * aSeed.z) / (1.0 + blur * blur * 5.0) * smoothstep(0.3, 1.6, d) * smoothstep(uSpan * 0.5, uSpan * 0.3, d);
  gl_Position = projectionMatrix * mv;
}
`;
export const dustFrag = /* glsl */ `
precision highp float;
uniform vec3 uColor;
varying float vA;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float a = smoothstep(1.0, 0.2, length(p));
  gl_FragColor = vec4(uColor * a * vA, 0.0);
}
`;

// Type hung in the space, drawn into a mask: R = heavy type that inverts the picture,
// G = text that flips to whichever of paper or ink reads.
export const typeVert = /* glsl */ `
varying vec2 vUv;
varying float vD;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
export const typeFrag = /* glsl */ `
precision highp float;
uniform sampler2D uMap;
uniform vec2 uChan;
uniform float uShow;
uniform float uNear;
uniform float uFar;
varying vec2 vUv;
varying float vD;
void main() {
  float a = texture2D(uMap, vUv).a;
  a *= smoothstep(uNear * 0.35, uNear, vD) * smoothstep(uFar, uFar * 0.72, vD) * uShow;
  gl_FragColor = vec4(uChan * a, 0.0, 1.0);
}
`;

// ---------------------------------------------------------------- after the picture
export const brightFrag = /* glsl */ `
${common}
uniform sampler2D uScene;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 c = vec3(0.0);
  c += texture2D(uScene, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture2D(uScene, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture2D(uScene, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
  c += texture2D(uScene, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  c *= 0.25;
  float l = luma(c);
  gl_FragColor = vec4(c * smoothstep(0.42, 0.95, l), 1.0);
}
`;
export const blurFrag = /* glsl */ `
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uSrc, vUv).rgb * 0.227;
  c += (texture2D(uSrc, vUv + uDir * 1.385).rgb + texture2D(uSrc, vUv - uDir * 1.385).rgb) * 0.316;
  c += (texture2D(uSrc, vUv + uDir * 3.231).rgb + texture2D(uSrc, vUv - uDir * 3.231).rgb) * 0.070;
  gl_FragColor = vec4(c, 1.0);
}
`;
// Shafts: the bright parts smeared away from the light.
export const raysFrag = /* glsl */ `
${common}
uniform sampler2D uSrc;
uniform vec2 uLight;
uniform float uAspect;
varying vec2 vUv;
void main() {
  vec2 dir = (uLight - vUv);
  float jitter = hash12(gl_FragCoord.xy);
  vec3 acc = vec3(0.0);
  float wsum = 0.0;
  for (int i = 0; i < 26; i++) {
    float t = (float(i) + jitter) / 26.0;
    float w = 1.0 - t * 0.85;
    acc += texture2D(uSrc, vUv + dir * t * 0.92).rgb * w;
    wsum += w;
  }
  gl_FragColor = vec4(acc / wsum, 1.0);
}
`;
export const finalFrag = /* glsl */ `
${common}
uniform sampler2D uScene;
uniform sampler2D uGlow;
uniform sampler2D uRays;
uniform sampler2D uMask;
uniform float uHasMask;
uniform float uInk;      // sentences: 1 ink on a light bed (among the film), 0 paper on a dark bed
uniform float uRayK;
uniform float uGlowK;
uniform float uWhite;    // exposure: the frame burns to paper white
uniform float uReveal;   // development of the dark out of the white (0 = white, 1 = the scene)
uniform float uTime;
uniform vec2 uRes;
uniform float uVig;
varying vec2 vUv;

void main() {
  vec3 col = texture2D(uScene, vUv).rgb;
  vec3 glow = texture2D(uGlow, vUv).rgb;
  vec3 rays = texture2D(uRays, vUv).rgb;
  // halation: bright things bleed warm into the emulsion
  col += glow * vec3(1.0, 0.56, 0.30) * uGlowK;
  col += rays * vec3(1.0, 0.78, 0.52) * uRayK;

  if (uHasMask > 0.5) {
    vec4 m = texture2D(uMask, vUv);
    float l = luma(col);
    vec3 inv = 1.0 - clamp(col, 0.0, 1.0);
    // heavy letters: the picture's own inverse, pulled towards silver and kept readable
    vec3 neg = vec3(luma(inv)) * vec3(1.0, 0.955, 0.89);
    // a bed under the sentences, so they hold against film of any density
    float sh = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7854;
      vec2 o = vec2(cos(a), sin(a)) * vec2(uRes.y / uRes.x, 1.0);
      sh += 0.8 * texture2D(uMask, vUv + o * 0.012).g + 0.7 * texture2D(uMask, vUv + o * 0.032).g + 0.55 * texture2D(uMask, vUv + o.yx * vec2(uRes.y / uRes.x, uRes.x / uRes.y) * 0.062).g;
    }
    sh = smoothstep(0.0, 1.0, clamp(sh / 8.0, 0.0, 1.0));
    float s = smoothstep(0.40, 0.52, l);
    vec3 paperC = vec3(0.965, 0.93, 0.865), inkC = vec3(0.035, 0.02, 0.016);
    // among the film the light burns through around the words; in the dark they sit in shadow
    col = mix(col, mix(col * 0.24, mix(col, vec3(1.0, 0.975, 0.93), 0.9), uInk), min(sh * 1.25, 1.0) * mix(0.9, 0.94, uInk));
    col = mix(col, mix(mix(paperC, inkC, s), neg, 0.3), clamp(m.r, 0.0, 1.0));
    col = mix(col, mix(paperC, inkC, uInk), clamp(m.g, 0.0, 1.0));
  }

  // exposure: channels clip one after another, so the white arrives through amber
  vec3 paper = vec3(1.0, 0.985, 0.95);
  col = mix(col, max(col, vec3(1.0, 0.86, 0.62)), smoothstep(0.0, 0.75, uWhite) * 0.92);
  col = mix(col, paper, smoothstep(0.5, 1.0, uWhite));

  // development: on the white sheet the darkest parts of what comes next arrive first
  if (uReveal < 0.999) {
    float l = luma(clamp(col, 0.0, 1.0));
    float mott = vnoise(vUv * vec2(uRes.x / uRes.y, 1.0) * 2.6) * 0.13;
    float t = uReveal * 1.55 - mott;
    float up = smoothstep(l * 0.9, l * 0.9 + 0.5, t);
    vec3 warm = mix(paper, col, up);
    // early in the tray the image is thin and brown
    warm = mix(warm, warm * vec3(1.0, 0.86, 0.70), (1.0 - uReveal) * up * 0.6);
    col = warm;
  }

  // grain, a little coarser than a pixel, changing 12 times a second
  vec2 gp = floor(gl_FragCoord.xy / 1.5);
  float tick = floor(uTime * 12.0);
  float g = hash12(gp + tick * 17.13) + hash12(gp * 1.7 + tick * 5.71) - 1.0;
  float l2 = luma(clamp(col, 0.0, 1.0));
  col += g * (0.030 + 0.045 * (1.0 - abs(l2 * 2.0 - 1.0)));

  vec2 q = vUv - 0.5;
  col *= 1.0 - uVig * dot(q, q) * 1.5 * (1.0 - smoothstep(0.5, 1.0, uWhite)) * mix(0.25, 1.0, uReveal);
  col += (hash12(gl_FragCoord.xy + 3.7) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;
