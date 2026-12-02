// All GLSL for PRISM. Colours are written in sRGB and converted with s2l();
// every pass outputs linear light and three converts it for the screen.

export const common = /* glsl */ `
vec3 s2l(vec3 c) { return pow(c, vec3(2.2)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// t = 0 red ... 1 violet
vec3 spectrum(float t) {
  t = clamp(t, 0.0, 1.0) * 0.78;
  return clamp(vec3(abs(t * 6.0 - 3.0) - 1.0, 2.0 - abs(t * 6.0 - 2.0), 2.0 - abs(t * 6.0 - 4.0)), 0.0, 1.0);
}
// Signed distance to a convex or concave polygon (Inigo Quilez).
float sdPoly(vec2 p, vec2 v[8], int n) {
  float d = dot(p - v[0], p - v[0]);
  float s = 1.0;
  for (int i = 0; i < 8; i++) {
    if (i >= n) break;
    int j = i == 0 ? n - 1 : i - 1;
    vec2 e = v[j] - v[i];
    vec2 w = p - v[i];
    vec2 b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= v[i].y, p.y < v[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}
`;

export const quadVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Chapter 1: the page. Pale paper, the wordmark, and the prism's shadow with its coloured core. */
export const heroFrag = /* glsl */ `
${common}
uniform sampler2D uWord;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPoly[8];
uniform int uPolyN;
uniform vec2 uCen;      // shadow centre (px)
uniform vec2 uAxis;     // across the shadow (unit, px space)
uniform float uSpan;    // shadow width across (px)
uniform vec2 uOff;      // where the light is focused (px)
uniform float uBlur;
uniform float uScroll;
varying vec2 vUv;
void main() {
  vec2 px = vUv * uRes;
  vec3 top = s2l(vec3(0.953, 0.955, 0.961));
  vec3 bot = s2l(vec3(0.905, 0.912, 0.926));
  vec3 col = mix(bot, top, smoothstep(0.0, 1.0, vUv.y));
  // a slow, very soft light from the upper left
  col *= 1.0 + 0.035 * smoothstep(1.3, 0.0, length((vUv - vec2(0.15, 1.0)) * vec2(uRes.x / uRes.y, 1.0)));

  float cov = 1.0 - texture2D(uWord, vUv).r;
  vec3 ink = s2l(vec3(0.075, 0.078, 0.094));
  col = mix(col, ink, cov);

  // shadow on the page
  float d = sdPoly(px, uPoly, uPolyN);
  float sh = 1.0 - smoothstep(-uBlur, uBlur * 1.4, d);
  col *= mix(vec3(1.0), vec3(0.70, 0.735, 0.80), sh * 0.62);

  // the light the glass gathers and splits: a bright band inside the shadow
  vec2 q = px - uCen - uOff;
  float across = dot(q, uAxis) / max(uSpan, 1.0);   // -0.5 .. 0.5 across the shadow
  float inner = 1.0 - smoothstep(-uBlur * 2.2, uBlur * 0.2, d + uSpan * 0.16);
  float band = smoothstep(-0.34, -0.12, across) * smoothstep(0.30, 0.06, across);
  vec3 spec = spectrum(across * 1.6 + 0.5);
  float focus = exp(-pow((across + 0.16) / 0.05, 2.0));
  col += (spec * 0.55 * band + vec3(1.0, 0.97, 0.9) * focus * 0.5) * inner * (1.0 - cov * 0.7) * s2l(vec3(0.96));

  col *= 1.0 + (hash(px + fract(uTime) * 91.0) - 0.5) * 0.035;
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Shared background of chapter 2: deep ink with a refracted glow. Also used inside the shards. */
const angleBg = /* glsl */ `
uniform vec2 uRes;
uniform float uYaw;
uniform sampler2D uMarq;
uniform float uMarqAsp;   // width / height of one cycle of the marquee text
uniform float uMarqX;     // screen x (0..1) where the line currently starts; it enters from the right
// The giant line of practice names that drifts behind the cards.
float marquee(vec2 uv) {
  float bandH = 0.29;
  float v = (uv.y - 0.5 + bandH * 0.5) / bandH;
  if (v < 0.0 || v > 1.0 || uv.x < uMarqX) return 0.0;
  float u = (uv.x - uMarqX) * (uRes.x / uRes.y) / (bandH * uMarqAsp);
  vec2 q = vec2(u, v);
  // gradients from the unwrapped position, so the seam between cycles keeps the right mip level
  return textureGrad(uMarq, vec2(fract(u), v), dFdx(q), dFdy(q)).a * smoothstep(0.02, 0.1, v) * smoothstep(0.98, 0.9, v);
}
vec3 angleBg(vec2 uv) {
  vec2 a = vec2(uRes.x / uRes.y, 1.0);
  vec3 base = s2l(vec3(0.027, 0.027, 0.043));
  float yw = clamp(uYaw, -0.5, 0.5);   // the room keeps its colour once the orbit goes on
  vec2 c = vec2(0.5 - yw * 0.22, 0.47);
  vec2 p = (uv - c) * a;
  float r = length(p * vec2(0.62, 1.0));
  float glow = exp(-r * r * 3.2);
  float hue = clamp(0.55 + p.x * 0.45 + yw * 0.35, 0.0, 1.0); // violet -> blue -> cyan across
  vec3 g = mix(s2l(vec3(0.36, 0.17, 0.98)), s2l(vec3(0.10, 0.48, 1.00)), smoothstep(0.35, 0.75, hue));
  g = mix(g, s2l(vec3(0.12, 0.86, 0.92)), smoothstep(0.78, 1.0, hue));
  vec3 col = base + g * glow * 0.085 + g * exp(-r * r * 14.0) * 0.05;
  // a thin warm seam low on the right, like light leaking under a door
  float seam = exp(-pow((uv.y - 0.16 - (uv.x - 0.5) * 0.08) / 0.012, 2.0)) * smoothstep(0.35, 1.0, uv.x) * smoothstep(1.2, 0.7, uv.x);
  col += s2l(vec3(1.0, 0.55, 0.22)) * seam * 0.05;
  col = mix(col, s2l(vec3(0.80, 0.81, 0.86)), marquee(uv) * 0.92);
  return col;
}
`;

export const angleBgFrag = /* glsl */ `
${common}
${angleBg}
uniform float uTime;
varying vec2 vUv;
void main() {
  vec3 col = angleBg(vUv);
  col *= 1.0 + (hash(vUv * uRes + fract(uTime) * 91.0) - 0.5) * 0.06;
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Chapter 2: the sentence cut into glass shards that only line up from one place. */
export const shardVert = /* glsl */ `
attribute vec3 aC;
attribute vec4 aR;
attribute vec3 aB;
uniform vec3 uC0;
uniform float uScatter;
uniform float uBurst;
uniform float uTime;
varying vec2 vUv;
varying vec3 vB;
varying vec3 vN;
varying vec3 vW;
varying float vR;
vec3 rot(vec3 p, vec3 k, float a) { return p * cos(a) + cross(k, p) * sin(a) + k * dot(k, p) * (1.0 - cos(a)); }
void main() {
  vec3 k = normalize(aR.yzw * 2.0 - 1.0 + 1e-3);
  float s = mix(0.50, 1.48, aR.x);
  float ang = uScatter * (aR.w - 0.5) * 1.5 + uScatter * sin(uTime * 0.6 + aR.y * 6.28) * 0.04;
  vec3 p = aC + rot(position - aC, k, ang);
  p = uC0 + (p - uC0) * s;                         // slide along the ray from the one true viewpoint
  p += (aR.zxy - 0.5) * uScatter * 0.35;
  // the burst: every piece leaves along its own line, outwards and past the camera
  vec3 out_ = normalize(vec3(aC.xy * 1.4 + (aR.yz - 0.5) * 2.0, (aR.w - 0.35) * 2.5));
  p += out_ * uBurst * (5.0 + aR.y * 7.0);
  vN = rot(vec3(0.0, 0.0, 1.0), k, ang);
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vUv = uv; vB = aB; vR = aR.x;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const shardFrag = /* glsl */ `
${common}
${angleBg}
uniform sampler2D uText;
uniform float uScatter;
uniform float uRim;
varying vec2 vUv;
varying vec3 vB;
varying vec3 vN;
varying vec3 vW;
varying float vR;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  if (dot(N, V) < 0.0) N = -N;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  vec2 suv = gl_FragCoord.xy / uRes;
  vec3 Nv = (viewMatrix * vec4(N, 0.0)).xyz;

  // the glow seen through a thin tilted pane
  vec3 through = angleBg(suv - Nv.xy * 0.06);
  // type, split a little into colour while the pieces are scattered
  float sp = 0.0004 + uScatter * 0.0045;
  float tr = texture2D(uText, vUv + vec2(sp, 0.0)).a;
  float tg = texture2D(uText, vUv).a;
  float tb = texture2D(uText, vUv - vec2(sp, 0.0)).a;
  vec3 type = vec3(tr, tg, tb);

  // rims: thin edges of each pane, coloured by where they face
  float e = min(min(vB.x, vB.y), vB.z);
  float w = fwidth(e);
  float rim = 1.0 - smoothstep(0.0, w * 1.6, e);
  vec3 rimC = mix(vec3(1.0), spectrum(fract(vR * 3.0 + Nv.x * 0.8)), 0.55);

  float fres = pow(1.0 - ndv, 3.0);
  vec3 col = through * 0.6 + vec3(0.92, 0.94, 1.0) * fres * 0.5 * uScatter + rimC * rim * uRim;
  col = col * (1.0 - max(tg, 0.0)) + type * s2l(vec3(0.97, 0.97, 0.99));
  float a = clamp(0.03 + 0.15 * uScatter + fres * 0.45 * uScatter + rim * uRim + tg, 0.0, 1.0);
  gl_FragColor = vec4(col * a, a);  // premultiplied
}
`;

/** Chapter 3: a project plate. */
export const plateFrag = /* glsl */ `
${common}
uniform sampler2D uTex;
uniform vec2 uRes;
uniform vec2 uImg;
uniform float uZoom;
uniform vec2 uPar;
uniform float uScrim;
uniform float uTime;
varying vec2 vUv;
void main() {
  float ra = uRes.x / uRes.y, ia = uImg.x / uImg.y;
  vec2 s = ra > ia ? vec2(1.0, ia / ra) : vec2(ra / ia, 1.0);
  vec2 uv = (vUv - 0.5) * s / uZoom + 0.5 + uPar;
  vec3 col = texture2D(uTex, uv).rgb;
  // a quiet zone for the caption, lower left
  float sc = smoothstep(0.62, 0.0, vUv.y) * smoothstep(1.05, 0.15, vUv.x);
  col *= 1.0 - uScrim * sc;
  col *= 1.0 - 0.28 * smoothstep(0.8, 1.0, vUv.y);   // and a little under the bar
  col *= 1.0 - 0.22 * smoothstep(0.55, 1.25, length((vUv - 0.5) * vec2(ra, 1.0)));
  col *= 1.0 + (hash(vUv * uRes + fract(uTime) * 91.0) - 0.5) * 0.03;
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Chapter 4: a pale studio cove. The column stands on the floor and throws a coloured caustic. */
export const studioFrag = /* glsl */ `
${common}
uniform mat4 uInvVP;
uniform vec3 uCam;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPoly[8];
uniform int uPolyN;
uniform vec2 uBase;
uniform vec2 uDir;
uniform float uLen;
uniform float uFoot;
varying vec2 vUv;
void main() {
  vec4 w = uInvVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 rd = normalize(w.xyz / w.w - uCam);
  const float WALL = -4.2;
  vec3 warm = s2l(vec3(1.0, 0.93, 0.84));
  float tw = rd.z < 0.0 ? (WALL - uCam.z) / rd.z : 1e5;
  float tf = rd.y < 0.0 ? -uCam.y / rd.y : 1e5;
  vec3 col;
  if (tw < tf) {
    vec3 p = uCam + rd * tw;
    col = mix(s2l(vec3(0.10, 0.104, 0.125)), s2l(vec3(0.035, 0.036, 0.046)), smoothstep(0.0, 6.0, p.y));
    // light the beam leaves on the wall, behind and to the left of the column
    vec2 g = vec2(p.x - uBase.x + 1.2 - uDir.y * 1.5, p.y - 2.2);
    col += warm * 0.05 * exp(-dot(g, g) / 5.0);
    col *= 1.0 - 0.25 * exp(-p.y / 0.35);
  } else {
    vec2 q = (uCam + rd * tf).xz;
    vec3 fl = mix(s2l(vec3(0.085, 0.088, 0.104)), s2l(vec3(0.05, 0.052, 0.062)), smoothstep(2.0, 9.0, length(q - uBase)));
    vec2 perp = vec2(-uDir.y, uDir.x);
    vec2 r = q - uBase;
    float along = dot(r, uDir);
    float across = dot(r, perp);
    // a band of light across the floor, through the foot of the column
    float half_ = 0.62 + max(along, 0.0) * 0.12;
    float band = smoothstep(half_ + 0.16, half_ - 0.04, abs(across + 0.05)) * smoothstep(-3.2, -1.4, along) * smoothstep(uLen * 2.2, uLen * 0.9, along);
    // the column's shadow inside it, sharp at the foot, soft at the tip
    float u = clamp(along / uLen, 0.0, 1.0);
    float pen = mix(0.015, 0.2, u);
    float sh = 1.0 - smoothstep(-pen, pen, sdPoly(q, uPoly, uPolyN));
    vec3 lit = warm * 0.42 * band * (1.0 - sh * 0.92);
    // the split light: leaves the glass beside its shadow and fans into colour
    float vc = 0.02 + along * 0.05;
    float wd = 0.07 + along * 0.2;
    float x = (across - vc) / wd;
    float inB = smoothstep(-0.05, 0.12, x) * smoothstep(1.05, 0.86, x);
    float life = smoothstep(uFoot * 0.5, uFoot * 1.6, along) * smoothstep(uLen * 1.5, uLen * 0.3, along);
    vec3 spec = spectrum(x) * inB * life * 1.25;
    float hot = exp(-pow((x - 0.06) / 0.06, 2.0)) * life * 0.45;
    fl += lit + spec + warm * hot;
    fl *= 1.0 - 0.45 * exp(-max(length(r) - uFoot, 0.0) / 0.05);       // contact darkness
    fl *= 1.0 - 0.3 * exp(-(q.y - WALL) / 0.5);                          // the cove
    col = fl;
  }
  col *= 1.0 + (hash(vUv * uRes + fract(uTime) * 91.0) - 0.5) * 0.06;
  gl_FragColor = vec4(col, 1.0);
}
`;

export const compositeFrag = /* glsl */ `
uniform sampler2D uA;
uniform sampler2D uB;
uniform int uMode;
uniform float uSplit;
varying vec2 vUv;
void main() {
  vec3 c = (uMode == 2 && vUv.x >= uSplit) ? texture2D(uB, vUv).rgb : texture2D(uA, vUv).rgb;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`;

/** The glass. Refracts whatever world is behind it, splitting it into a spectrum. */
export const glassVert = /* glsl */ `
attribute float aEnd;
attribute float aCap;
uniform float uHalf;
varying vec3 vW;
varying vec3 vN;
varying float vCap;
void main() {
  vec3 p = position;
  p.y += aEnd * uHalf;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vCap = aCap;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const glassFrag = (samples: number) => /* glsl */ `
${common}
uniform sampler2D uA;
uniform sampler2D uB;
uniform int uMode;          // 0 one world, 1 portal (end faces show the next world), 2 split
uniform float uSplit;
uniform float uPortal;
uniform vec2 uRes;
uniform float uStrength;
uniform float uSpread;
uniform vec3 uKey;
uniform float uDark;        // how dark the surroundings reflected in the glass are
uniform vec3 uSun;          // where the light comes from (unit, world)
uniform float uSunK;
varying vec3 vW;
varying vec3 vN;
varying float vCap;

vec3 behind(vec2 uv, float capW) {
  // which world from the true position, the pixel mirrored back onto the screen
  vec2 m = abs(mod(uv + 1.0, 2.0) - 1.0);
  if (uMode == 1) return mix(texture2D(uA, m).rgb, texture2D(uB, m).rgb, capW);
  if (uMode == 2) return uv.x < uSplit ? texture2D(uA, m).rgb : texture2D(uB, m).rgb;
  return texture2D(uA, m).rgb;
}

vec3 env(vec3 d) {
  vec3 lo = mix(s2l(vec3(0.52, 0.54, 0.57)), s2l(vec3(0.05, 0.05, 0.07)), uDark);
  vec3 hi = mix(s2l(vec3(0.97, 0.975, 0.985)), s2l(vec3(0.20, 0.18, 0.32)), uDark);
  vec3 c = mix(lo, hi, smoothstep(-0.35, 0.6, d.y));
  float k = dot(d, normalize(uKey));
  c += vec3(3.2) * smoothstep(0.955, 0.985, k);                                   // soft box that follows the cursor
  c += vec3(1.4) * smoothstep(0.06, 0.0, abs(d.x + 0.82)) * smoothstep(-0.1, 0.4, d.y); // strip light, left
  c += vec3(0.9) * smoothstep(0.05, 0.0, abs(d.y - 0.62)) * smoothstep(0.2, 0.8, d.z);  // a thin line above
  float sd = dot(d, uSun);
  vec3 warm = s2l(vec3(1.0, 0.93, 0.84));
  c += warm * uSunK * (smoothstep(0.975, 0.996, sd) * 9.0 + pow(max(sd, 0.0), 10.0) * 1.1 + pow(max(sd, 0.0), 3.0) * 0.18);
  c += warm * uSunK * 0.22 * smoothstep(0.05, -0.5, d.y);   // the lit floor below
  return c;
}

// The bar as three slabs and two end planes (world space), for tracing a ray through it.
uniform vec3 uCenter;
uniform vec3 uFaceN[3];
uniform float uFaceD;
uniform vec3 uAxisW;
uniform float uCapD;
uniform mat4 uProj;
uniform float uDepth;     // how far behind the glass the world it shows sits

// distance along d from x (relative to the centre) to the first plane it leaves through
float leave(vec3 x, vec3 d, out vec3 n) {
  float best = 1e5; n = uAxisW;
  for (int j = 0; j < 3; j++) {
    float k = dot(d, uFaceN[j]);
    if (k > 1e-4) { float t = (uFaceD - dot(x, uFaceN[j])) / k; if (t < best) { best = t; n = uFaceN[j]; } }
  }
  float ka = dot(d, uAxisW);
  if (abs(ka) > 1e-4) { vec3 na = sign(ka) * uAxisW; float t = (uCapD - dot(x, na)) / abs(ka); if (t < best) { best = t; n = na; } }
  return max(best, 0.0);
}

// Follows one wavelength through the glass: in, up to two internal bounces, out.
// Returns the screen position of what it sees; w = 0 when it never gets out (then it sees the room).
vec2 trace(vec3 V, vec3 N, float ior, out float w, out vec3 dOut) {
  vec3 d = refract(-V, N, 1.0 / ior);
  vec3 x = vW - uCenter;
  w = 0.0; dOut = reflect(-V, N);
  for (int b = 0; b < 3; b++) {
    vec3 n;
    float t = leave(x + d * 1e-3, d, n);
    x += d * t;
    vec3 o = refract(d, -n, ior);
    if (dot(o, o) > 0.01) {
      dOut = o; w = 1.0;
      vec4 c = uProj * viewMatrix * vec4(uCenter + x + o * uDepth, 1.0);
      return c.xy / c.w * 0.5 + 0.5;
    }
    d = reflect(d, n);
    dOut = d;
  }
  return vec2(0.5);
}

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  vec2 suv = gl_FragCoord.xy / uRes;
  float capW = vCap * uPortal;

  vec3 acc = vec3(0.0), wsum = vec3(0.0);
  for (int i = 0; i < ${samples}; i++) {
    float t = (float(i) + 0.5) / float(${samples});
    float ior = 1.52 + (t - 0.5) * uSpread;
    float w; vec3 dOut;
    vec2 uv = trace(V, N, ior, w, dOut);
    uv = mix(suv, uv, uStrength);
    vec3 seen = w > 0.5 ? behind(uv, 0.0) : env(dOut) * 0.62;
    if (capW > 0.0) seen = mix(seen, behind(suv, 1.0), capW);
    vec3 wt = spectrum(t) + 0.04;
    acc += seen * wt;
    wsum += wt;
  }
  vec3 col = acc / wsum;
  col *= mix(vec3(1.0), vec3(0.80, 0.93, 0.93), pow(1.0 - ndv, 1.5) * 0.5 * (1.0 - capW));
  vec3 refl = env(reflect(-V, N));
  float F = (0.04 + 0.96 * pow(1.0 - ndv, 5.0)) * (1.0 - capW);  // the window end lets the next room through untouched
  col = col * (1.0 - F) + refl * F;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

/** Chapter 3: practice cards, a printed picture held in a slab of glass. */
export const cardVert = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
void main() {
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const cardFrag = /* glsl */ `
${common}
${angleBg}
uniform sampler2D uTex;
uniform vec2 uSize;
uniform vec4 uPic;      // the print: centre xy and half size xy, in card units
uniform float uPicR;
uniform vec3 uKey;
uniform float uFocus;
uniform float uTurn;    // how far this card is turned from facing you (radians)
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
// the room seen through frosted glass: a small golden-angle blur of the background
vec3 frost(vec2 uv) {
  vec3 c = vec3(0.0);
  vec2 a = vec2(uRes.y / uRes.x, 1.0);
  for (int i = 0; i < 8; i++) {
    float t = float(i) * 2.39996;
    float r = 0.010 + 0.018 * fract(float(i) * 0.618);
    c += angleBg(uv + vec2(cos(t), sin(t)) * r * a);
  }
  return c / 8.0;
}
void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float d = sdRound(p, uSize * 0.5, 0.11);
  float aa = fwidth(d);
  if (d > aa) discard;
  bool front = gl_FrontFacing;
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  if (!front) N = -N;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  vec2 suv = gl_FragCoord.xy / uRes;
  vec3 Nv = (viewMatrix * vec4(N, 0.0)).xyz;

  // the slab: frosted in the middle, clear and refracting towards the edge
  float rim = smoothstep(-0.1, 0.0, d);
  vec2 g = vec2(dFdx(d), dFdy(d));
  g = g / max(length(g), 1e-5);
  vec2 off = g * rim * rim * 0.06 + Nv.xy * 0.025;
  vec3 body = frost(suv - off * 0.5) * 0.92 + s2l(vec3(0.56, 0.58, 0.68)) * 0.05;
  vec3 clear = vec3(angleBg(suv - off * 0.85).r, angleBg(suv - off).g, angleBg(suv - off * 1.2).b) * 1.08 + 0.008;
  body = mix(body, clear, smoothstep(0.3, 1.0, rim));

  // the print, and the soft shadow it throws into the glass just below it
  vec2 pp = front ? p : vec2(-p.x, p.y);
  float dp = sdRound(pp - uPic.xy, uPic.zw, uPicR);
  float dsh = sdRound(pp - uPic.xy + vec2(0.0, 0.035), uPic.zw, uPicR);
  body *= 1.0 - 0.38 * (1.0 - smoothstep(-0.02, 0.07, dsh)) * step(0.0, dp);
  vec4 t = texture2D(uTex, front ? vUv : vec2(1.0 - vUv.x, vUv.y));
  float ta = t.a * (front ? 1.0 : 0.22);
  vec3 col = mix(body, t.rgb, ta);
  // a fine bevel where the print meets the glass, brighter along its top
  float bev = 1.0 - smoothstep(0.0, fwidth(dp) * 1.6, abs(dp));
  col += vec3(0.85, 0.9, 1.0) * bev * (0.18 + 0.3 * smoothstep(-uPic.w, uPic.w, pp.y - uPic.y)) * (front ? 1.0 : 0.3);

  // the slab's own edge: a bright line, and a darker band of thickness just inside it
  col *= 1.0 - 0.16 * smoothstep(-0.11, -0.05, d) * (1.0 - smoothstep(-0.05, -0.015, d));
  col += vec3(0.78, 0.83, 0.95) * (1.0 - smoothstep(0.0, aa * 2.0, -d)) * 0.65;

  // a sheen that crosses the card only while it turns
  float sw = vUv.x * 0.8 + vUv.y * 0.45 + abs(uTurn) * 1.15 - 1.62;
  col += vec3(1.0, 0.99, 0.97) * (exp(-pow(sw / 0.08, 2.0)) * 0.16 + exp(-pow((sw - 0.17) / 0.025, 2.0)) * 0.08);
  vec3 h = normalize(normalize(uKey) + V);
  col += vec3(1.0, 0.98, 0.95) * pow(max(dot(N, h), 0.0), 120.0) * 0.4;
  col += vec3(0.9, 0.93, 1.0) * pow(1.0 - ndv, 4.0) * 0.18;
  col *= mix(0.5, 1.0, uFocus);
  gl_FragColor = vec4(col, 1.0 - smoothstep(-aa, aa, d));
}
`;

/** Chapter 5: the index, a field of pictures the camera flies through. */
export const indexBgFrag = /* glsl */ `
${common}
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uLook;
varying vec2 vUv;
void main() {
  vec2 a = vec2(uRes.x / uRes.y, 1.0);
  vec2 p = (vUv - 0.5 - uLook) * a;
  float r = length(p);
  vec3 col = s2l(vec3(0.032, 0.033, 0.042));
  // far away, a faint light the whole flight is heading for, split at its edge
  col += s2l(vec3(0.55, 0.56, 0.66)) * exp(-r * r * 9.0) * 0.05;
  float ring = exp(-pow((r - 0.34) / 0.05, 2.0)) * 0.018;
  col += spectrum(fract(atan(p.y, p.x) / 6.2832 + 0.5)) * ring;
  col *= 1.0 + (hash(vUv * uRes + fract(uTime) * 91.0) - 0.5) * 0.06;
  gl_FragColor = vec4(col, 1.0);
}
`;

export const picVert = /* glsl */ `
varying vec2 vUv;
varying float vDepth;
void main() {
  vUv = uv;
  vec4 v = modelViewMatrix * vec4(position, 1.0);
  vDepth = -v.z;
  gl_Position = projectionMatrix * v;
}
`;

export const picFrag = /* glsl */ `
${common}
uniform sampler2D uTex;
uniform float uHover;
uniform float uImgH;      // fraction of the texture height that is picture (the rest is caption)
uniform vec2 uFog;        // near, far
varying vec2 vUv;
varying float vDepth;
void main() {
  vec4 t = texture2D(uTex, vUv);
  vec3 col = t.rgb;
  // a spectral edge on the picture you are pointing at
  float inPic = step(1.0 - uImgH, vUv.y);
  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y - (1.0 - uImgH), 1.0 - vUv.y));
  float rim = (1.0 - smoothstep(0.0, 0.012, edge)) * inPic * uHover;
  col = mix(col, spectrum(fract(vUv.x * 0.8 + vUv.y * 0.6)) * 1.3, rim);
  col *= 1.0 + uHover * 0.08;
  float fog = smoothstep(uFog.x, uFog.y, vDepth);
  float nearFade = smoothstep(0.35, 1.4, vDepth);
  float a = t.a * (1.0 - fog) * nearFade;
  gl_FragColor = vec4(col * a, a);
}
`;
