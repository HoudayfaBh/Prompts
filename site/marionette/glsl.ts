/** Everything the hands, the face, the eyes and the threads share: one studio, lit once. */

export const N_THREADS = 10;

/** Softboxes as rectangles, intersected analytically, so reflections in the glaze stay razor sharp. */
export const STUDIO = /* glsl */ `
#define N_T ${N_THREADS}
uniform vec3 uThreadA[N_T];
uniform vec3 uThreadB[N_T];
uniform float uThreadOn[N_T];
uniform float uLight;      // house lights, 0..1
uniform float uFree;       // 0 strung, 1 released
uniform vec3 uKeyDir;
uniform vec3 uFacePos;
uniform sampler2D uShadow;
uniform sampler2D uShadowF;
uniform mat4 uShadowM;

const vec3 RED = vec3(0.62, 0.012, 0.018);

float box(vec3 p, vec3 r, vec3 c, vec3 u, vec3 v, vec2 h, float soft) {
  vec3 n = cross(u, v);
  float d = dot(r, n);
  float t = dot(c - p, n) / (abs(d) < 1e-4 ? 1e-4 : d);
  if (t < 0.0) return 0.0;
  vec3 q = p + r * t - c;
  vec2 e = abs(vec2(dot(q, u), dot(q, v))) - h;
  vec2 m = 1.0 - smoothstep(vec2(-soft), vec2(soft), e);
  return m.x * m.y;
}

/** The room as a mirror would see it. soft 0.02 is glaze, 0.5 is bisque. */
vec3 room(vec3 p, vec3 r, float soft) {
  vec3 c = vec3(0.0);
  // the great softbox: overhead and in front, one broad stroke along every shaft
  c += vec3(1.0, 0.945, 0.87) * 6.6 * box(p, r, vec3(-0.35, 2.45, 1.75), vec3(1,0,0), normalize(vec3(0.0, -0.62, 0.78)), vec2(2.1, 0.46), soft + 0.025) * (0.35 + 0.65 * smoothstep(0.80, 0.15, r.z));
  // overhead bank behind it, a thinner second line
  c += vec3(1.0, 0.95, 0.90) * 2.6 * box(p, r, vec3(0.0, 2.9, -1.0), vec3(1,0,0), vec3(0,0,1), vec2(3.4, 0.16), soft * 1.3 + 0.05);
  // key, high left
  c += vec3(1.0, 0.94, 0.86) * 3.0 * box(p, r, vec3(-2.9, 1.7, 2.1), normalize(vec3(0.6, 0.0, 0.8)), vec3(0,1,0), vec2(0.34, 0.95), soft + 0.03);
  // window, front right
  c += vec3(0.88, 0.93, 1.0) * 2.4 * box(p, r, vec3(2.9, 1.2, 2.1), normalize(vec3(0.6, 0.0, -0.8)), vec3(0,1,0), vec2(0.34, 1.1), soft + 0.03);
  // low left sliver, so the undersides are drawn too
  c += vec3(1.0, 0.90, 0.80) * 1.5 * box(p, r, vec3(-3.1, -0.4, 1.8), normalize(vec3(0.5,0,0.86)), vec3(0,1,0), vec2(0.10, 1.2), soft + 0.03);
  // rims, behind
  c += vec3(1.0, 0.86, 0.78) * 2.0 * box(p, r, vec3(-2.9, 0.5, -2.4), normalize(vec3(0.64,0,-0.77)), vec3(0,1,0), vec2(0.30, 2.2), soft + 0.10);
  c += vec3(1.0, 0.88, 0.80) * 2.4 * box(p, r, vec3(2.9, 0.7, -2.4), normalize(vec3(0.64,0,0.77)), vec3(0,1,0), vec2(0.30, 2.2), soft + 0.10);
  // a red lamp under the stage
  c += vec3(1.0, 0.045, 0.03) * 1.7 * box(p, r, vec3(0.0, -2.4, 0.7), vec3(1,0,0), vec3(0,0,1), vec2(2.4, 0.5), soft * 0.5 + 0.45);
  // the back wall, barely there, so silhouettes separate
  c += vec3(0.014, 0.008, 0.007) * smoothstep(0.2, -1.0, r.z);
  return c;
}

/** distance between a ray and a segment; returns (distance, ray parameter) */
vec2 raySeg(vec3 ro, vec3 rd, vec3 a, vec3 b) {
  vec3 ba = b - a, oa = ro - a;
  float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa);
  float den = max(baba - bard * bard, 1e-6);
  float s = clamp((baoa - bard * rdoa) / den, 0.0, 1.0);
  float t = max(0.0, bard * s - rdoa);
  return vec2(length(ro + rd * t - a - ba * s), t);
}

vec3 threadsIn(vec3 p, vec3 r) {
  float g = 0.0;
  for (int i = 0; i < N_T; i++) {
    vec2 h = raySeg(p, r, uThreadA[i], uThreadB[i]);
    float w = 0.0045 + h.y * 0.014;
    g += uThreadOn[i] * exp(-(h.x * h.x) / (w * w)) / (1.0 + h.y * 1.2) * smoothstep(0.0, 0.03, h.y);
    g += uThreadOn[i] * 0.035 * exp(-h.x * 22.0) * smoothstep(0.0, 0.05, h.y);
  }
  return vec3(1.0, 0.03, 0.03) * g;
}

float threadShade(vec3 p, vec3 l) {
  float s = 1.0;
  for (int i = 0; i < N_T; i++) {
    vec2 h = raySeg(p + l * 0.006, l, uThreadA[i], uThreadB[i]);
    float w = 0.0030 + h.y * 0.016;
    s *= 1.0 - uThreadOn[i] * 0.50 * exp(-(h.x * h.x) / (w * w)) * (0.0040 / (0.0040 + h.y * 0.026)) * smoothstep(0.004, 0.02, h.y);
  }
  return s;
}

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

float softShadow(sampler2D m, vec3 wp, vec3 n, float rad) {
  vec4 q = uShadowM * vec4(wp + n * 0.012, 1.0); vec3 s = q.xyz / q.w * 0.5 + 0.5;
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831, lit = 0.0;
  for (int i = 0; i < 28; i++) { float fi = float(i) + 0.5; float rr = sqrt(fi / 28.0) * rad; float th = fi * 2.39996 + a; lit += step(s.z - 0.002, texture2D(m, s.xy + vec2(cos(th), sin(th)) * rr).r); }
  return lit / 28.0;
}

float castShadow(sampler2D uShadow, vec3 wp, vec3 n, float spread) {
  vec4 q = uShadowM * vec4(wp + n * 0.012, 1.0);
  vec3 s = q.xyz / q.w * 0.5 + 0.5;
  if (any(lessThan(s.xy, vec2(0.0))) || any(greaterThan(s.xy, vec2(1.0)))) return 1.0;
  float a = hash12(gl_FragCoord.xy) * 6.2831;
  float blk = 0.0, cnt = 0.0;
  for (int i = 0; i < 8; i++) {
    float fi = float(i) + 0.5; float rr = sqrt(fi / 8.0) * spread * 1.6; float th = fi * 2.39996 + a;
    float z = texture2D(uShadow, s.xy + vec2(cos(th), sin(th)) * rr).r;
    if (z < s.z - 0.0012) { blk += s.z - z; cnt += 1.0; }
  }
  if (cnt < 0.5) return 1.0;
  float pen = clamp(blk / cnt * 0.11, 0.0008, spread * 1.7);
  float lit = 0.0;
  for (int i = 0; i < 20; i++) {
    float fi = float(i) + 0.5; float rr = sqrt(fi / 20.0) * pen; float th = fi * 2.39996 + a;
    lit += step(s.z - 0.0012, texture2D(uShadow, s.xy + vec2(cos(th), sin(th)) * rr).r);
  }
  return lit / 20.0;
}
`;

export const HAND_VERT = /* glsl */ `
attribute float ao;
varying vec3 vW; varying vec3 vN; varying float vAo;
uniform float uFlip;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vAo = ao;
  mat3 m = mat3(modelMatrix);
  vN = normalize(inverse(transpose(m)) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const HAND_FRAG = /* glsl */ `
${STUDIO}
varying vec3 vW; varying vec3 vN; varying float vAo;
uniform float uFade;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  if (dot(n, v) < 0.0) n = gl_FrontFacing ? normalize(n + v * (0.02 - dot(n, v))) : -n;
  float nv = clamp(dot(n, v), 0.0, 1.0);
  vec3 r = reflect(-v, n);
  float f = 0.048 + 0.60 * pow(1.0 - nv, 5.0);

  float sh = castShadow(uShadow, vW, n, 0.012) * castShadow(uShadowF, vW, n, 0.012);
  float so = clamp(pow(nv + vAo, 2.2) - 1.0 + vAo, 0.0, 1.0); // specular occlusion

  // glaze over a body that is not quite smooth
  vec3 spec = room(vW, r, 0.015) * 1.0 + room(vW, r, 0.40) * 0.13;
  // ivory of the face, seen in the black
  vec3 oc = vW - uFacePos; float b = dot(oc, r); float d2 = dot(oc, oc) - b * b;
  float ball = smoothstep(0.30, 0.05, d2) * step(b, 0.0);
  spec += vec3(0.95, 0.82, 0.68) * ball * 0.55;

  vec3 red = threadsIn(vW + n * 0.002, r);
  vec3 l = uKeyDir;
  vec3 diff = vec3(0.0042, 0.0032, 0.0031) * (max(dot(n, l), 0.0) * sh * 1.6 + 0.35 * (0.5 + 0.5 * n.y));
  vec3 col = diff * vAo;
  col += spec * f * so * mix(0.45, 1.0, sh) * uLight;
  col += red * (f * 2.6 + 0.035) * vAo * uLight;
  // subsurface hint of oxblood at grazing angles, as in a true black glaze
  col += vec3(0.018, 0.0016, 0.0014) * pow(1.0 - nv, 3.0) * vAo * uLight;
  col *= gl_FrontFacing ? 1.0 : 0.15;
  col = col / (1.0 + max(max(col.r, col.g), col.b) * 0.30);
  gl_FragColor = vec4(col * uFade, 1.0);
}
`;

/** Skin: ten pulls. Broad pull plus a sharp tent, plus folds that radiate from each stitch. */
export const PULL = /* glsl */ `
uniform vec3 uAnchor[10];
uniform vec3 uAnchorN[10];
uniform vec3 uPull[10];
uniform float uOpen;
uniform float uBreath;
attribute vec3 open; attribute vec3 openn; attribute float ao;

vec3 pulled(vec3 p, vec3 n) {
  vec3 o = vec3(0.0); float folds = 0.0;
  for (int i = 0; i < 10; i++) {
    vec3 d = p - uAnchor[i];
    float l2 = dot(d, d);
    float l = sqrt(l2 + 0.00006);
    o += uPull[i] * (0.50 * exp(-l2 / 0.0145) + 0.62 * exp(-l / 0.030));
    float m = length(uPull[i]);
    vec3 t = normalize(cross(uAnchorN[i], vec3(0.13, 1.0, 0.21))); vec3 b = cross(uAnchorN[i], t);
    float th = atan(dot(d, b), dot(d, t));
    float k = sin(th * 7.0 + float(i) * 1.7) * 0.6 + sin(th * 12.0 + float(i) * 4.1) * 0.4;
    folds += k * m * exp(-l / 0.042) * smoothstep(0.004, 0.030, l);
  }
  return p + o + n * folds * 0.105;
}
`;

export const FACE_VERT = /* glsl */ `
${PULL}
varying vec3 vW; varying vec3 vN; varying float vAo; varying vec3 vP; varying float vStretch;
void main() {
  vec3 p = position + open * uOpen;
  vec3 n = normalize(normal + openn * uOpen);
  vec3 t = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0,1,0) : vec3(1,0,0))), b = cross(n, t);
  float e = 0.0035;
  vec3 q = pulled(p, n);
  vec3 q1 = pulled(p + t * e, n), q2 = pulled(p + b * e, n);
  vec3 nn = normalize(cross(q1 - q, q2 - q));
  vStretch = length(cross(q1 - q, q2 - q)) / (e * e) - 1.0;
  vP = p; vAo = ao;
  vec4 w = modelMatrix * vec4(q, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * nn);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const FACE_FRAG = /* glsl */ `
${STUDIO}
uniform vec3 uAnchor[10];
uniform vec3 uPull[10];
varying vec3 vW; varying vec3 vN; varying float vAo; varying vec3 vP; varying float vStretch;

float vn3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float n = dot(i, vec3(1.0, 57.0, 113.0));
  #define H(x) fract(sin(x) * 43758.5453)
  return mix(mix(mix(H(n), H(n + 1.0), f.x), mix(H(n + 57.0), H(n + 58.0), f.x), f.y),
             mix(mix(H(n + 113.0), H(n + 114.0), f.x), mix(H(n + 170.0), H(n + 171.0), f.x), f.y), f.z);
}
float ggx(vec3 n, vec3 v, vec3 l, float a) {
  vec3 h = normalize(v + l); float nh = max(dot(n, h), 0.0), a2 = a * a;
  float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.1416 * d * d);
}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  if (!gl_FrontFacing) { gl_FragColor = vec4(vec3(0.010, 0.004, 0.0035) * uLight, 1.0); return; }

  // bisque has tooth: a grain you only see in the light's edge
  vec3 g = vec3(vn3(vP * 420.0), vn3(vP * 420.0 + 31.0), vn3(vP * 420.0 + 67.0)) - 0.5;
  n = normalize(n + g * 0.045);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  float cloud = vn3(vP * 9.0) * 0.5 + vn3(vP * 23.0) * 0.5;

  vec3 ivory = mix(vec3(0.78, 0.685, 0.565), vec3(0.83, 0.755, 0.655), cloud);
  ivory *= mix(1.0, 0.86, clamp(vStretch * 0.35, 0.0, 1.0)); // thinner where it is stretched
  float stitch = 1.0;
  for (int i = 0; i < 10; i++) {
    float d = length(vP - uAnchor[i]);
    stitch *= 1.0 - 0.72 * exp(-d * d / 0.00007);
    ivory = mix(ivory, vec3(0.62, 0.20, 0.15), 0.34 * exp(-d / 0.014) * (0.35 + length(uPull[i]) * 9.0));
  }

  vec3 l = uKeyDir;
  float nl = dot(n, l);
  float sh = castShadow(uShadowF, vW, n, 0.016) * mix(0.40, 1.0, softShadow(uShadow, vW, n, 0.024)) * threadShade(vW, l);
  float wrap = clamp((nl + 0.22) / 1.22, 0.0, 1.0);
  float lit = pow(wrap, 2.4) * mix(0.05, 1.0, sh);
  // warm bleed at the terminator
  vec3 term = vec3(0.50, 0.10, 0.055) * smoothstep(-0.18, 0.12, nl) * smoothstep(0.52, 0.08, nl) * 0.17;

  vec3 key = vec3(1.0, 0.915, 0.81) * 1.18;
  vec3 col = ivory * key * lit + term * ivory * mix(0.5, 1.0, sh);
  // fill: overhead bank, side strip, red lamp below
  float up = 0.5 + 0.5 * n.y;
  float ao = vAo * vAo;
  col += ivory * vec3(0.034, 0.027, 0.025) * up * up * ao;
  col += ivory * vec3(0.16, 0.15, 0.16) * pow(clamp(dot(n, normalize(vec3(1.0, 0.22, 0.18))), 0.0, 1.0), 2.0) * ao;
  col += ivory * vec3(0.20, 0.018, 0.012) * pow(clamp(dot(n, normalize(vec3(0.25, -0.95, 0.25))), 0.0, 1.0), 1.5) * ao * (1.0 - 0.4 * uFree);
  // rims
  col += vec3(1.0, 0.84, 0.72) * 0.85 * pow(clamp(dot(n, normalize(vec3(0.86, 0.28, -0.42))), 0.0, 1.0), 2.2) * (0.25 + 0.75 * pow(1.0 - nv, 1.5));
  col += vec3(1.0, 0.80, 0.70) * 0.40 * pow(clamp(dot(n, normalize(vec3(-0.90, 0.2, -0.40))), 0.0, 1.0), 2.2);

  // sheen
  float f = 0.035 + 0.5 * pow(1.0 - nv, 5.0);
  vec3 r = reflect(-v, n);
  col += room(vW, r, 0.55) * f * 0.30 * vAo;
  col += key * ggx(n, v, l, 0.34) * 0.022 * max(nl, 0.0) * sh;

  col *= mix(0.12, 1.0, vAo) * smoothstep(0.02, 0.18, vAo) * stitch;
  // hands pass above and take the light with them
  gl_FragColor = vec4(col * uLight, 1.0);
}
`;

export const EYE_VERT = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec3 vL;
void main() { vL = normalize(position); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }
`;
/** Black porcelain, with an iris wound from the same red thread. */
export const EYE_FRAG = /* glsl */ `
${STUDIO}
uniform vec3 uGaze; uniform float uOpen; uniform float uGlow;
varying vec3 vW; varying vec3 vN; varying vec3 vL;
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW), r = reflect(-v, n);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  vec3 g = normalize(uGaze);
  vec3 t = normalize(cross(g, vec3(0,1,0))), b = cross(t, g);
  float a = acos(clamp(dot(vL, g), -1.0, 1.0));
  float th = atan(dot(vL, b), dot(vL, t));
  float fil = 0.5 + 0.5 * sin(th * 64.0 + sin(th * 11.0) * 2.0 + a * 46.0);
  fil = fil * 0.75 + 0.25 * (0.5 + 0.5 * sin(th * 23.0 - a * 60.0));
  float iris = smoothstep(0.322, 0.312, a) * smoothstep(0.094, 0.118, a);
  float rim = smoothstep(0.018, 0.0, abs(a - 0.312));
  vec3 col = vec3(0.004, 0.0032, 0.003);
  col += RED * iris * pow(fil, 1.6) * mix(1.25, 0.42, smoothstep(0.10, 0.31, a)) * (0.55 + 0.9 * uGlow);
  col += RED * rim * 0.34;
  float f = 0.045 + 0.955 * pow(1.0 - nv, 5.0);
  col += room(vW, r, 0.05) * f * 0.75;
  vec3 h = normalize(v + uKeyDir);
  col += vec3(1.0, 0.95, 0.88) * smoothstep(0.9962, 0.9978, dot(n, h)) * 1.5;
  // lids throw shade
  col *= 0.25 + 0.75 * smoothstep(0.62, 0.05, abs(vL.y - 0.0 + 0.08));
  gl_FragColor = vec4(col * uLight, 1.0);
}
`;

export const THREAD_VERT = /* glsl */ `
attribute vec2 uvw; // along (world length), around
varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying float vDim;
attribute float dim;
void main() { vW = position; vN = normal; vUv = uvw; vDim = dim; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
`;
export const THREAD_FRAG = /* glsl */ `
${STUDIO}
varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying float vDim;
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
  float ply = fract(vUv.x * 62.0 + vUv.y * 2.0);
  float cord = sin(ply * 3.1416);
  float nl = max(dot(n, uKeyDir) * 0.6 + 0.4, 0.0);
  vec3 c = vec3(0.265, 0.0035, 0.0070) * (0.30 + 1.15 * nl) * mix(0.42, 1.18, cord);
  c += vec3(1.0, 0.08, 0.07) * 0.07 * pow(1.0 - abs(dot(n, v)), 2.0);
  c += vec3(1.0, 0.30, 0.25) * 0.10 * pow(max(dot(reflect(-v, n), normalize(vec3(0.0, 1.0, 0.5))), 0.0), 18.0) * cord;
  gl_FragColor = vec4(c * vDim * uLight, 1.0);
}
`;

export const DEPTH_FRAG = /* glsl */ `void main() { gl_FragColor = vec4(1.0); }`;
