// Shared GLSL. The bell's shape lives here and, line for line, in medusa.ts (bellLocal).

export const NOISE = /* glsl */ `
// Simplex 3D noise, Ashima Arts / Stefan Gustavson (MIT).
vec4 permute(vec4 x){ return mod(((x*34.0)+1.0)*x, 289.0); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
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
  vec3 x2 = x0 - i2 + 2.0 * C.xxx;
  vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;
  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 1.0/7.0;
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
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
float hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

export const BELL = /* glsl */ `
#define TAU 6.28318530718
float pulseAt(float p){
  p = fract(p);
  return p < 0.26 ? smoothstep(0.0, 0.26, p) : 1.0 - smoothstep(0.26, 0.98, p);
}
// u: around the axis, v: from the apex (0) to the margin (1). Units of the bell radius.
vec3 bellPos(float u, float v, float phase, float amp, float t){
  float a = u * TAU;
  float c = pulseAt(phase - v * 0.16) * amp;
  float phi = v * 1.66;
  float r = sin(phi) * (1.0 + 0.12 * v * v);
  float y = cos(phi) * 0.80;
  float m = smoothstep(0.80, 1.0, v);
  r -= 0.09 * m * m;
  y -= 0.05 * m;
  float lobe = cos(a * 8.0); lobe *= lobe;
  r += 0.028 * m * lobe;
  y -= 0.03 * m * (1.0 - lobe);
  float cv = c * smoothstep(0.1, 1.0, v);
  r *= 1.0 - 0.2 * cv;
  y += 0.07 * c * (1.0 - v) - 0.06 * cv;
  float wob = 0.022 * sin(a * 3.0 + t * 0.55 + v * 2.2) + 0.014 * sin(a * 5.0 - t * 0.37 + 1.3);
  r *= 1.0 + wob * v;
  return vec3(r * cos(a), y, r * sin(a));
}
`;

/** Soft iridescence: a thin film seen at an angle, pulled towards pearl. */
export const FILM = /* glsl */ `
vec3 film(float x){
  vec3 c = 0.5 + 0.5 * cos(6.28318 * (x + vec3(0.0, 0.33, 0.67)));
  return c;
}
`;
