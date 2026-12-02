/** Fragment shaders. Every output is premultiplied. */
const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;
export { NOISE };

const HSV = `
vec3 hsv(vec3 c) { vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x); }
float band(float h, float a, float b, float s) { return smoothstep(a - s, a, h) * (1.0 - smoothstep(b, b + s, h)); }
/** How much a colour looks like each of the six pigments of the painting. */
float pig(vec3 c, float i) {
  vec3 v = hsv(c);
  if (i < 0.5) return smoothstep(0.6, 0.78, v.z) * (1.0 - smoothstep(0.16, 0.3, v.y));                          // lead white
  if (i < 1.5) return band(v.x, 0.58, 0.72, 0.03) * smoothstep(0.25, 0.42, v.y) * smoothstep(0.05, 0.14, v.z);   // ultramarine
  if (i < 2.5) return max(1.0 - smoothstep(0.02, 0.05, v.x), smoothstep(0.95, 0.98, v.x)) * smoothstep(0.45, 0.6, v.y) * smoothstep(0.15, 0.3, v.z); // vermilion
  if (i < 3.5) return band(v.x, 0.065, 0.15, 0.02) * smoothstep(0.38, 0.55, v.y) * smoothstep(0.28, 0.45, v.z);  // ochre and earths
  if (i < 4.5) return band(v.x, 0.33, 0.52, 0.03) * smoothstep(0.14, 0.3, v.y) * smoothstep(0.12, 0.25, v.z);   // verdigris
  return 1.0 - smoothstep(0.05, 0.13, v.z);                                                                     // bone black
}
`;
export { HSV };

/** The painting in an ebonised Dutch ripple frame; it can turn into a map of one pigment. */
export const PAINT = NOISE + HSV + `
in vec2 vUv; in vec2 vPx; out vec4 o;
uniform sampler2D uTex; uniform vec2 uBorder; uniform vec2 uSize; uniform float uSel, uMap, uScan, uTime, uAlpha, uBias, uInner;
uniform vec3 uPig; uniform vec2 uLight;
float profile(float t) {               // height of the moulding across the frame, 0 outside to 1 at the picture
  float h = smoothstep(0.0, 0.1, t) * 0.55;
  h += smoothstep(0.12, 0.2, t) * 0.25 - smoothstep(0.72, 0.8, t) * 0.32;
  h += smoothstep(0.82, 0.9, t) * 0.18 - smoothstep(0.93, 1.0, t) * 0.3;
  return h;
}
void main() {
  vec2 b = uBorder, q = vUv;
  vec2 d = min(q, 1.0 - q) / b; float t = min(d.x, d.y);
  if (t < 1.0) {
    bool side = d.x < d.y;                                      // left/right rails or top/bottom
    vec2 n2 = side ? vec2(q.x < 0.5 ? 1.0 : -1.0, 0.0) : vec2(0.0, q.y < 0.5 ? 1.0 : -1.0);
    float along = (side ? q.y * uSize.y : q.x * uSize.x);
    float e = 0.004, dh = (profile(t + e) - profile(t - e)) / (2.0 * e);
    float band = smoothstep(0.2, 0.26, t) * (1.0 - smoothstep(0.66, 0.72, t));
    float ph = along * 0.34 + sin(along * 0.045) * 2.0 + sin(t * 14.0) * 0.8;
    float rip = sin(ph) * band, rip2 = cos(ph) * band;
    vec3 N = normalize(vec3(-n2 * dh * 2.4, 1.0) + vec3((side ? vec2(0, 1) : vec2(1, 0)) * rip2 * 0.9, 0.0));
    vec3 L = normalize(vec3(-0.45, 0.6, 0.75));
    float diff = max(dot(N, L), 0.0), spec = pow(max(dot(reflect(-L, N), vec3(0, 0, 1)), 0.0), 26.0);
    vec3 ebony = vec3(0.07, 0.05, 0.038) * (0.25 + 1.1 * diff) + vec3(0.62, 0.5, 0.38) * spec * 0.75;
    ebony *= 0.92 + 0.12 * fbm(vec2(along * 0.02, t * 3.0)) + rip * 0.03;
    float slip = smoothstep(0.9, 0.915, t) * (1.0 - smoothstep(0.965, 0.98, t));      // a gilt slip by the picture
    vec3 gold = vec3(0.55, 0.4, 0.18) * (0.4 + 0.9 * diff) + vec3(1.0, 0.85, 0.55) * spec;
    vec3 c = mix(ebony, gold, slip);
    c *= 0.85 + 0.25 * smoothstep(0.0, 0.06, t);
    o = vec4(c, 1.0) * uAlpha; return;
  }
  vec2 uv = (q - b) / (1.0 - 2.0 * b);
  vec3 c = texture(uTex, uv, uBias).rgb;
  // the window light slides a little over the varnish
  c *= 1.0 + 0.06 * exp(-dot(uv - uLight, uv - uLight) * 6.0);
  float inner = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  c *= 0.82 + 0.18 * smoothstep(0.0, 0.05, inner);           // shadow of the frame on the panel
  if (uMap > 0.001) {
    float m = pig(c, uSel);
    float lum = dot(c, vec3(0.299, 0.587, 0.114));
    vec3 ghost = vec3(lum) * vec3(0.16, 0.15, 0.14) + 0.012;
    float line = 0.88 + 0.12 * step(0.5, fract(vPx.y * 0.5));
    vec3 lit = mix(ghost, mix(c, uPig, 0.35) * 1.15 + uPig * 0.08, m) * line;
    float reveal = smoothstep(1.0 - uScan - 0.004, 1.0 - uScan, uv.y);
    float scanline = exp(-abs(uv.y - (1.0 - uScan)) * 260.0) * step(uScan, 0.999);
    c = mix(c, lit, uMap * reveal) + uPig * scanline * 0.6 * uMap;
  }
  o = vec4(c, 1.0) * uAlpha * uInner;
}`;

/** A picture, optionally cropped, blurred by mip level, tinted, vignetted, and with a fire that flickers. */
export const IMG = NOISE + `
in vec2 vUv; in vec2 vPx; out vec4 o;
uniform sampler2D uTex; uniform vec4 uCrop; uniform float uAlpha, uBias, uVig, uFeather, uTime, uGlow; uniform vec4 uTint; uniform vec3 uGlowAt; uniform vec2 uView;
void main() {
  vec2 uv = uCrop.xy + vUv * uCrop.zw;
  vec4 c = texture(uTex, uv, uBias);
  c.rgb *= uTint.rgb; c.rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(0.3, 0.59, 0.11))), uTint.a);
  if (uGlow > 0.0) {
    float d = length((uv - uGlowAt.xy) * vec2(1.78, 1.0)) / uGlowAt.z;
    float fl = 0.75 + 0.25 * fbm(vec2(uTime * 2.3, 1.7)) + 0.12 * sin(uTime * 13.0);
    c.rgb += vec3(1.0, 0.45, 0.12) * exp(-d * d * 2.2) * uGlow * fl * c.a;
  }
  if (uVig > 0.0) { vec2 v = vUv - 0.5; c.rgb *= 1.0 - uVig * smoothstep(0.2, 0.75, length(v * vec2(1.2, 1.0))); }
  if (uFeather > 0.0) { vec2 v = abs(vUv - 0.5) * 2.0; c *= 1.0 - smoothstep(1.0 - uFeather, 1.0, max(length(v) * 0.75, max(v.x, v.y))); }
  o = c * uAlpha;
}`;

/** Lapis that breaks up under the muller: a noise front eats it, with a rim of fresh blue dust. */
export const STONE = NOISE + `
in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform float uGrind, uAlpha; uniform vec2 uLight;
void main() {
  vec4 c = texture(uTex, vUv);
  float thr = fbm(vUv * 5.0) * 0.8 + vnoise(vUv * 40.0) * 0.2;
  float g = uGrind * 1.15 - 0.05;
  float keep = smoothstep(g, g + 0.015, thr);
  float rim = smoothstep(0.07, 0.0, thr - g) * keep;
  vec2 L = uLight - vUv; float sh = 1.0 + 0.18 * exp(-dot(L, L) * 5.0);
  c.rgb = mix(c.rgb * sh, vec3(0.16, 0.24, 0.85) * c.a, rim * 0.8);
  o = c * keep * uAlpha;
}`;

/** Dust from the stone: each point waits for the grind to reach it, then falls onto the heap. */
export const DUST_VS = NOISE + `
layout(location=0) in vec2 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec3 aRnd;
uniform sampler2D uTex; uniform vec4 uRect; uniform vec4 uHeap; uniform vec2 uView; uniform float uGrind, uDpr, uAlpha;
out vec4 vCol; out vec2 vQ;
void main() {
  vec4 t = textureLod(uTex, aUv, 2.0);
  float thr = fbm(aUv * 5.0) * 0.8 + vnoise(aUv * 40.0) * 0.2;
  float life = clamp(((uGrind * 1.15 - 0.05) - thr) / 0.22, 0.0, 1.0);
  if (t.a < 0.6 || life <= 0.0) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); vCol = vec4(0); return; }
  vec2 start = uRect.xy + (vec2(aUv.x, 1.0 - aUv.y) - 0.5) * uRect.zw;
  float hx = (aRnd.x - 0.5) * 2.0; float hy = aRnd.y * (1.0 - abs(hx) * 0.85);
  vec2 end = vec2(uHeap.x + hx * uHeap.z * 0.5, uHeap.y - hy * uHeap.w);
  float e = life * life * (3.0 - 2.0 * life);
  vec2 p = mix(start, end, e);
  p.x += sin(life * 6.0 + aRnd.z * 6.28) * 46.0 * sin(life * 3.14159);
  p.y -= 70.0 * sin(life * 3.14159) * (0.4 + aRnd.z);
  vec2 ndc = vec2(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  gl_PointSize = (1.4 + aRnd.z * 2.2) * uDpr * (1.0 - 0.35 * life);
  vec3 col = mix(t.rgb / max(t.a, 0.001), vec3(0.13, 0.2, 0.78), 0.55 + 0.4 * life);
  vCol = vec4(col, 1.0) * uAlpha * (1.0 - smoothstep(0.9, 1.0, life) * 0.85);
}`;
export const DUST = `in vec4 vCol; out vec4 o; void main() { vec2 d = gl_PointCoord - 0.5; o = vCol * smoothstep(0.5, 0.3, length(d)); }`;

/** The cave wall by torchlight, with the stencils the visitor has blown on it. */
export const CAVE = NOISE + `
in vec2 vUv; in vec2 vPx; out vec4 o;
uniform sampler2D uTex, uSpray; uniform vec2 uTorch, uView; uniform float uTime, uAlpha, uLit; uniform vec4 uCrop;
void main() {
  vec2 uv = uCrop.xy + vUv * uCrop.zw;
  vec3 rock = texture(uTex, uv).rgb;
  vec4 s = texture(uSpray, vec2(vUv.x, vUv.y));
  vec3 alb = rock * mix(vec3(1.0), s.rgb / max(s.a, 0.001), s.a * 0.92);
  float fl = 0.86 + 0.1 * fbm(vec2(uTime * 3.1, 0.3)) + 0.04 * sin(uTime * 17.0);
  vec2 d = (vPx - uTorch) / uView.y;
  float L = exp(-dot(d, d) * 3.2) * fl;
  vec2 d2 = (vPx - vec2(uView.x * 0.98, uView.y * 1.02)) / uView.y;
  float L2 = exp(-dot(d2, d2) * 2.5) * 0.45;
  vec3 light = vec3(1.0, 0.72, 0.42) * (L * 1.35 + L2) + vec3(0.08, 0.06, 0.05);
  vec3 c = alb * mix(vec3(0.55), light, uLit);
  o = vec4(c, 1.0) * uAlpha;
}`;

/** A wash of one colour opening out from a point, with the dark rim a drying watercolour leaves. */
export const BLOOM = NOISE + `
in vec2 vPx; out vec4 o;
uniform vec2 uO, uView; uniform float uP, uSeed; uniform vec3 uC;
void main() {
  float R = length(max(uO, uView - uO)) * 1.05;
  float d = length(vPx - uO) / R;
  float n = fbm(vPx / uView.y * 3.2 + uSeed), n2 = fbm(vPx / uView.y * 22.0 + uSeed * 3.0);
  float e = uP * 1.5 - d - (n - 0.5) * 0.55 - (n2 - 0.5) * 0.05;
  float a = smoothstep(0.0, 0.006, e);
  vec3 c = uC * (1.0 - 0.42 * exp(-e * 22.0)) * (0.93 + 0.12 * n2);
  o = vec4(c, 1.0) * a;
}`;

/** A flat colour over the whole screen, with a slow mottle like a dyed cloth, and a pool of light (x, y, radius, strength). */
export const FLAT = NOISE + `
in vec2 vPx; out vec4 o; uniform vec3 uC; uniform vec2 uView; uniform float uAlpha, uMottle; uniform vec4 uPool;
void main() {
  float n = fbm(vPx / uView.y * 2.5); vec2 d = (vPx - uPool.xy) / uPool.z;
  vec3 c = uC * (1.0 + (n - 0.5) * uMottle) + vec3(0.32, 0.24, 0.16) * uPool.w * exp(-dot(d, d) * 1.6);
  o = vec4(c, 1.0) * uAlpha;
}`;

/** The painting as grains: each flies from its heap of powder back to its place in the picture.
 *  The hand parts them, like breath on powder. */
export const GRAINS_VS = `
layout(location=0) in vec2 aUv; layout(location=1) in vec4 aH;
uniform sampler2D uTex; uniform vec4 uHeaps[7]; uniform vec4 uPic; uniform vec2 uView, uMouse;
uniform float uP, uDpr, uSize, uAlpha, uMouseOn, uTime;
out vec3 vCol; out float vLife;
void main() {
  vec3 c = textureLod(uTex, vec2(aUv.x, 1.0 - aUv.y), 1.0).rgb;
  vec4 hp = uHeaps[int(aH.x + 0.5)];
  vec2 start = vec2(hp.x + aH.y * hp.z * 0.5, hp.y - aH.z * hp.w);
  vec2 end = uPic.xy + (aUv - 0.5) * uPic.zw;
  float delay = (1.0 - aUv.y) * 0.6 + aH.w * 0.12;                 // the bottom of the picture fills first
  float l = clamp((uP - delay) / 0.28, 0.0, 1.0), e = l * l * (3.0 - 2.0 * l);
  vec2 ctrl = mix(start, end, 0.5) + vec2((aH.w - 0.5) * 180.0, -uView.y * (0.18 + 0.12 * aH.w));
  vec2 p = mix(mix(start, ctrl, e), mix(ctrl, end, e), e);
  p += vec2(sin(uTime * 1.3 + aH.w * 40.0), cos(uTime * 1.1 + aH.w * 30.0)) * 2.5 * sin(3.14159 * l);
  vec2 d = p - uMouse; float r = length(d), R = 90.0 * (0.8 + 0.4 * aH.w);
  if (r < R && r > 0.01) p += d / r * pow(1.0 - r / R, 1.8) * R * (0.25 + 0.4 * aH.w) * uMouseOn;
  gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
  gl_PointSize = uSize * uDpr * (1.0 + 0.6 * sin(3.14159 * l));
  vCol = c * uAlpha; vLife = l;
}`;
export const GRAINS = `
in vec3 vCol; in float vLife; out vec4 o;
void main() { vec2 q = gl_PointCoord - 0.5; float r = length(q); if (r > 0.5) discard; o = vec4(vCol * (1.04 - r * 0.35), 1.0); }`;

/** Twelve thousand shells: each falls in its turn and lands on the heap. */
export const SHELL_VS = `
layout(location=0) in vec2 aPos; layout(location=1) in vec4 aT; layout(location=2) in vec2 aR;
uniform vec4 uHeap; uniform vec2 uView; uniform float uP, uSize;
out vec2 vUv; out float vShade; out float vLife;
void main() {
  float life = clamp((uP - aT.z) / 0.05, 0.0, 1.0);
  vLife = life;
  if (life <= 0.0) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
  vec2 target = vec2(uHeap.x + aT.x * uHeap.z, uHeap.y - aT.y * uHeap.w);
  vec2 start = vec2(target.x + (aR.y - 0.5) * 30.0, target.y - 40.0 - aR.y * 70.0);
  vec2 c = mix(start, target, life * life);
  float a = aR.x + (1.0 - life) * 5.0 * (aR.y - 0.5);
  float s = uSize * aT.w;
  vec2 q = (aPos - 0.5) * s; q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
  vec2 p = c + vec2(q.x, -q.y);
  vUv = aPos; vShade = 0.5 + 0.5 * smoothstep(0.0, 0.9, aT.y);
  gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
}`;
export const SHELL = `
in vec2 vUv; in float vShade; in float vLife; out vec4 o; uniform sampler2D uTex; uniform float uAlpha; uniform vec3 uTint;
void main() { vec4 c = texture(uTex, vUv); c.rgb *= uTint * mix(vShade, 1.0, 1.0 - vLife); o = c * uAlpha * smoothstep(0.0, 0.35, vLife); }`;

/** The crucible in the furnace: it glows as it heats, and cools into Egyptian blue. */
export const CRUCIBLE = NOISE + `
in vec2 vUv; out vec4 o;
uniform sampler2D uRaw, uBlue; uniform float uHeat, uCool, uTime, uAlpha;
vec3 body(float t) { return mix(mix(vec3(0.5, 0.04, 0.0), vec3(1.0, 0.38, 0.05), smoothstep(0.0, 0.55, t)), vec3(1.0, 0.85, 0.55), smoothstep(0.55, 1.0, t)); }
void main() {
  vec3 r = texture(uRaw, vUv).rgb, b = texture(uBlue, vUv).rgb;
  float content = smoothstep(0.06, 0.22, length(r - b));          // only the contents differ between the two
  float front = smoothstep(uCool * 1.25 - 0.2, uCool * 1.25, 1.0 - fbm(vUv * 6.0) * 0.9 - (1.0 - length(vUv - 0.5)) * 0.1);
  vec3 c = mix(b, r, front);
  float lum = max(max(r.r, r.g), r.b);
  float heat = uHeat * (0.25 + 0.75 * content) * smoothstep(0.03, 0.12, lum);
  float fl = 0.85 + 0.15 * fbm(vUv * 9.0 + uTime * 0.8);
  c = c * (1.0 - heat * 0.55) + body(uHeat * fl) * heat * 1.25 * fl;
  float a = smoothstep(0.02, 0.07, lum);                           // black ground falls away
  o = vec4(c, 1.0) * a * uAlpha;
}`;

/** Grain over everything, so pictures and flat colour share one surface. */
export const GRAIN = NOISE + `
in vec2 vPx; out vec4 o; uniform float uTime, uAmt;
void main() { float n = hash(floor(vPx) + fract(uTime * 7.3) * 91.0); o = vec4(vec3(n), 1.0) * uAmt; }`;

/** The leading edge of a sheet of paint swept up the screen: a slow wave, and bristle tips running ahead. */
const EDGE_FN = `
float edgeY(float x, float top, float seed, float H) {
  float w = (fbm(vec2(x * 0.0019 + seed, seed * 1.7)) - 0.5) * H * 0.07;
  float r = hash(vec2(floor(x / 2.3), seed));
  float clump = smoothstep(0.45, 0.85, vnoise(vec2(x * 0.021, seed * 3.1)));
  float streak = (pow(r, 6.0) * H * 0.05 + r * 4.0) * (0.25 + clump);
  return top + w - streak;
}`;
/** Writes the stencil where the incoming sheet is. */
export const EDGE = NOISE + EDGE_FN + `
in vec2 vPx; out vec4 o; uniform float uTop, uSeed; uniform vec2 uView;
void main() { if (vPx.y < edgeY(vPx.x, uTop, uSeed, uView.y)) discard; o = vec4(0.0); }`;
/** The shadow the sheet casts on the one beneath, and a lit ridge of paint along its edge. */
export const RIM = NOISE + EDGE_FN + `
in vec2 vPx; out vec4 o; uniform float uTop, uSeed, uAlpha; uniform vec2 uView;
void main() {
  float d = edgeY(vPx.x, uTop, uSeed, uView.y) - vPx.y;
  float sh = d > 0.0 ? exp(-d / 16.0) * 0.55 : 0.0;
  float ridge = d <= 0.0 ? exp(d / 2.0) * 0.22 : 0.0;
  o = (vec4(0.0, 0.0, 0.0, sh) + vec4(vec3(ridge), ridge)) * uAlpha;
}`;
