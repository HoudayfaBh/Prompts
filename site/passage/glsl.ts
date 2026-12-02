// Every shader. Colours are premultiplied throughout; blending is ONE, ONE_MINUS_SRC_ALPHA (or ONE, ONE for light).

const head = /* glsl */ `#version 300 es
precision highp float;
`;

const noise = /* glsl */ `
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= .5; } return s; }
`;

/** A quad in CSS pixels, from 0..1 corners. */
export const quadVS = head + /* glsl */ `
in vec2 aP;
uniform vec2 uRes;
uniform vec4 uRect;   // centre x, centre y, width, height (px)
uniform float uRot;
uniform vec4 uUV;     // u0 v0 u1 v1
out vec2 vUV; out vec2 vQ; out vec2 vPx;
void main() {
  vec2 p = (aP - .5) * uRect.zw;
  float c = cos(uRot), s = sin(uRot);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + uRect.xy;
  vUV = mix(uUV.xy, uUV.zw, aP); vQ = aP; vPx = p;
  gl_Position = vec4(p / uRes * 2. - 1., 0, 1) * vec4(1, -1, 1, 1);
}`;

/** A picture. Optional water (a band that wobbles and glitters) and a clip rectangle in screen pixels with round corners. */
export const spriteFS = head + noise + /* glsl */ `
in vec2 vUV; in vec2 vQ; in vec2 vPx;
uniform sampler2D uTex;
uniform float uAlpha, uT;
uniform vec3 uTint, uAdd;
uniform vec4 uWater;   // u0 v0 u1 v1 of the water in the picture (0 = none)
uniform float uGlint;
uniform vec4 uClip;    // x0 y0 x1 y1 in px (x1 < x0 = off)
uniform float uRound;
uniform float uBlur;   // mip bias, for pictures seen through steam
out vec4 o;
void main() {
  vec2 uv = vUV;
  float w = 0.;
  if (uWater.z > uWater.x) {
    w = step(uWater.x, uv.x) * step(uv.x, uWater.z) * smoothstep(uWater.y, uWater.y + .015, uv.y) * step(uv.y, uWater.w);
    float depth = clamp((uv.y - uWater.y) / (uWater.w - uWater.y), 0., 1.);
    uv.x += w * sin(uv.y * 900. * (1. - depth * .6) + uT * 1.7) * .0011 * (.3 + depth);
    uv.y += w * sin(uv.x * 340. - uT * 1.1) * .0006 * depth;
  }
  vec4 c = texture(uTex, uv, uBlur);
  if (uGlint > 0. && w > 0.) {
    float l = dot(c.rgb, vec3(.3, .55, .15));
    float tw = vnoise(vec2(uv.x * 900., uv.y * 2600. + uT * 3.)) * vnoise(vec2(uv.x * 400. - uT * .7, uv.y * 900.));
    c.rgb += vec3(1., .86, .6) * smoothstep(.55, .9, l) * smoothstep(.35, .7, tw) * uGlint * c.a;
  }
  c.rgb = c.rgb * uTint + uAdd * c.a;
  float a = uAlpha;
  if (uClip.z > uClip.x) {
    vec2 h = (uClip.zw - uClip.xy) * .5, m = (uClip.xy + uClip.zw) * .5;
    vec2 q = abs(vPx - m) - h + uRound;
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRound;
    a *= clamp(.5 - d, 0., 1.);
  }
  o = c * a;
}`;

/**
 * A poster printed in three inks: navy, gold and crimson. Each pixel is split into how much of each ink it needs
 * (in optical density, where inks add), and each ink plate can be offset on its own: out of register.
 */
export const printFS = head + /* glsl */ `
in vec2 vUV; in vec2 vPx;
uniform sampler2D uTex;
uniform vec4 uRect, uUV;
uniform vec4 uO;      // navy offset xy, gold offset xy (px)
uniform vec2 uO3;     // crimson offset (px)
uniform vec3 uInk;    // how much of each plate has been printed
uniform vec3 uPaper;
uniform float uAlpha, uBlur;
uniform vec4 uClip;
uniform float uRound;
uniform float uBound; // 1: nothing outside the picture (a cut-out drawn on a larger quad so its plates can move)
uniform vec3 uWipe;   // the press roller: where its soft edge is (px, along a slight diagonal), how soft, on
out vec4 o;
const vec3 NAVY = vec3(2.303, 1.966, 1.309), GOLD = vec3(.0305, .301, 1.347), CRIM = vec3(.223, 1.514, .968);
vec3 dens(vec4 s) { return -log(max(s.rgb / max(s.a, .001), vec3(.004))); }
vec4 tap(vec2 uv) {
  vec4 s = texture(uTex, uv, uBlur);
  if (uBound > .5) { vec2 inside = step(vec2(0), uv) * step(uv, vec2(1)); s *= inside.x * inside.y; }
  return s;
}
void main() {
  mat3 Mi = inverse(mat3(NAVY, GOLD, CRIM));
  vec2 k = (uUV.zw - uUV.xy) / uRect.zw;
  vec4 s1 = tap(vUV - uO.xy * k), s2 = tap(vUV - uO.zw * k), s3 = tap(vUV - uO3 * k);
  float w1 = (Mi * dens(s1)).x * s1.a, w2 = (Mi * dens(s2)).y * s2.a, w3 = (Mi * dens(s3)).z * s3.a;
  vec3 D = NAVY * w1 * uInk.x + GOLD * w2 * uInk.y + CRIM * w3 * uInk.z;
  vec3 c = exp(-D) * uPaper;
  float a = max(s1.a * uInk.x, max(s2.a * uInk.y, s3.a * uInk.z));
  if (uClip.z > uClip.x) {
    vec2 h = (uClip.zw - uClip.xy) * .5, m = (uClip.xy + uClip.zw) * .5;
    vec2 q = abs(vPx - m) - h + uRound;
    a *= clamp(.5 - (length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRound), 0., 1.);
  }
  if (uWipe.z > 0.) a *= clamp((uWipe.x - (vPx.x + vPx.y * .35)) / uWipe.y + .5, 0., 1.);
  a *= uAlpha;
  o = vec4(c * a, a);
}`;

/** Paper ribbons and confetti: triangles in CSS pixels with a colour each (premultiplied in the shader). */
export const ribbonVS = head + /* glsl */ `
in vec2 aP;
in vec4 aC;
uniform vec2 uRes;
out vec4 vC;
void main() { vC = aC; gl_Position = vec4(aP / uRes * 2. - 1., 0, 1) * vec4(1, -1, 1, 1); }`;
export const ribbonFS = head + /* glsl */ `
in vec4 vC;
out vec4 o;
void main() { o = vec4(vC.rgb * vC.a, vC.a); }`;

/** Full-screen passes share this. */
export const fullVS = head + /* glsl */ `
in vec2 aP;
out vec2 vUV;
void main() { vUV = aP; gl_Position = vec4(aP * 2. - 1., 0, 1); }`;

/** Airbrushed steam: soft billows lit from above, in two or three printed tones. Up to two sources. */
export const steamFS = head + noise + /* glsl */ `
in vec2 vUV;
uniform vec2 uRes;
uniform float uT;
uniform vec4 uSrc, uSrc2;  // centre (px), radii (px); uSrc2.z = 0 for none
uniform float uDen, uFlood, uScale, uRise, uAlpha;
uniform vec3 uLit, uShade;
out vec4 o;
float fbm4(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= .5; } return s; }
void main() {
  vec2 px = vec2(vUV.x, 1. - vUV.y) * uRes;
  vec2 d = (px - uSrc.xy) / uSrc.zw;
  float env = exp(-dot(d, d) * 1.4);
  if (uSrc2.z > 0.) { vec2 d2 = (px - uSrc2.xy) / uSrc2.zw; env = max(env, exp(-dot(d2, d2) * 1.4)); }
  if (env * uDen < .02 && uFlood < .01) { o = vec4(0); return; }
  vec2 q = px / uScale;
  vec2 w = vec2(fbm4(q * .6 + vec2(0, uT * .05)), fbm4(q * .6 + vec2(5.2, 1.3 - uT * .04)));
  vec2 b = q + w * 1.6 + vec2(uT * .03, uT * uRise);
  float f = fbm4(b), fl = fbm4(b + vec2(-.08, -.12));
  float v = f * (.55 + .9 * env) * (uDen * env * 1.6) + uFlood * (f * .9 + .35);
  float a = smoothstep(.42, .62, v);
  float a2 = smoothstep(.62, .78, v);
  float lit = clamp((f - fl) * 7. + .55, 0., 1.);
  vec3 c = mix(uShade, uLit, mix(lit * .7, 1., a2 * .5));
  float alpha = (a * .82 + a2 * .18) * uAlpha;
  o = vec4(c * alpha, alpha);
}`;

/** Light: a soft glow and, optionally, Art Deco rays round a point. Drawn additively unless uSolid. */
export const raysFS = head + noise + /* glsl */ `
in vec2 vUV;
uniform vec2 uRes;
uniform vec2 uC;
uniform float uN, uRot, uRayAmt, uRayFall, uGlowR, uGlow, uCore, uT, uSolid;
uniform vec3 uCol, uCol2;
out vec4 o;
void main() {
  vec2 px = vec2(vUV.x, 1. - vUV.y) * uRes;
  vec2 d = px - uC;
  float r = length(d), a = atan(d.y, d.x);
  float m = uRes.y;
  float stripe = smoothstep(-.02, .02, sin(a * uN + uRot)) ;
  float rays = stripe * uRayAmt * exp(-r / (m * uRayFall));
  float glow = uGlow * exp(-r / max(uGlowR, 1.)) + uCore * smoothstep(uGlowR * .55, uGlowR * .45, r);
  if (uSolid > .5) {
    vec3 c = mix(uCol2, uCol, stripe * .5 + .5 * smoothstep(m * 1.2, 0., r));
    c += uCol * glow;
    o = vec4(c, 1.);
    return;
  }
  vec3 c = uCol * glow + uCol2 * rays;
  o = vec4(c, 0.);
}`;

/** Snow falling past a lamp. */
export const snowFS = head + noise + /* glsl */ `
in vec2 vUV;
uniform vec2 uRes;
uniform float uT, uAlpha, uWind;
out vec4 o;
void main() {
  vec2 px = vec2(vUV.x, 1. - vUV.y) * uRes;
  float a = 0.;
  for (int i = 0; i < 4; i++) {
    float fi = float(i), sc = 26. + fi * 22.;
    vec2 p = px / sc + vec2(uT * (.25 + uWind) * (1. + fi * .4), -uT * (.6 + fi * .45));
    p.x += sin(p.y * .7 + fi) * .3;
    vec2 cell = floor(p), f = fract(p) - .5;
    float h = h21(cell + fi * 7.);
    vec2 off = vec2(h - .5, fract(h * 13.) - .5) * .6;
    float r = mix(.05, .13, fract(h * 31.)) * (1. - fi * .12);
    a += smoothstep(r, r * .4, length(f - off)) * step(.45, h) * (.5 + fi * .17);
  }
  a = min(a, 1.) * uAlpha;
  o = vec4(vec3(.93, .9, .84) * a, a);
}`;

/** Outside the compartment window: telegraph poles and their wires going by. */
export const polesFS = head + noise + /* glsl */ `
in vec2 vUV;
uniform vec2 uRes;
uniform vec4 uWin;    // window x0 y0 x1 y1 px
uniform float uX, uAlpha;
uniform vec3 uCol;
out vec4 o;
void main() {
  vec2 px = vec2(vUV.x, 1. - vUV.y) * uRes;
  vec2 w = (px - uWin.xy) / (uWin.w - uWin.y);   // window heights
  float span = 1.9;
  float x = w.x + uX;
  float k = floor(x / span), f = fract(x / span) * span;
  float pole = smoothstep(.035, .025, abs(f - .2)) * step(-.2, w.y);
  float arm = smoothstep(.012, .004, abs(w.y - .16)) * step(abs(f - .2), .1);
  float t = f / span, sag = .17 + .09 * (1. - pow(2. * t - 1., 2.));
  float wire = smoothstep(.006, .0015, abs(w.y - sag)) + smoothstep(.006, .0015, abs(w.y - sag - .05)) * .8;
  float a = max(pole, max(arm, wire * .9)) * uAlpha;
  o = vec4(uCol * a, a);
}`;

/** Mist lying in a valley, in drifting banks. */
export const mistFS = head + noise + /* glsl */ `
in vec2 vUV;
uniform vec2 uRes;
uniform float uT, uAlpha, uY, uH;
uniform vec3 uCol;
out vec4 o;
void main() {
  vec2 px = vec2(vUV.x, 1. - vUV.y) * uRes;
  float y = (px.y - uY) / uH;
  vec2 q = px / vec2(uRes.y * .55, uRes.y * .09) + vec2(uT * .05, 0.);
  float f = fbm(q + vec2(fbm(q * .5 - uT * .02) * 1.5, 0.));
  float band = smoothstep(0., .5, y) * smoothstep(1.4, .6, y);
  float a = smoothstep(.38, .7, f * band + band * .25) * uAlpha;
  o = vec4(uCol * a, a);
}`;

/** The tunnel: stepped Art Deco arches rushing past, tiled walls, lamps, and the day at the end. */
export const tunnelFS = head + noise + /* glsl */ `
in vec2 vUV;
uniform vec2 uRes;
uniform vec2 uC;
uniform float uZ, uExit, uT, uAlpha;
out vec4 o;
void main() {
  vec2 px = vec2(vUV.x, 1. - vUV.y) * uRes;
  vec2 p = (px - uC) / uRes.y;
  bool floor_ = p.y > .0 && p.y * .62 > abs(p.x) * 1.05;
  float r = p.y < 0. ? length(p) : max(abs(p.x), p.y * .62);
  float z = .3 / max(r, .001);
  float u = z * 3. + uZ;
  float ring = fract(u), id = floor(u);
  float fog = exp(-z * .45);
  // glazed tiles in courses, navy and cream
  float ang = p.y < 0. ? atan(p.y, p.x) : (p.x < 0. ? -3.1416 - p.y / r : p.y / r);
  vec2 tile = vec2(ang * 7., u * 2.);
  vec2 tf = fract(tile), ti = floor(tile);
  float grout = smoothstep(.0, .06, tf.x) * smoothstep(1., .94, tf.x) * smoothstep(.0, .08, tf.y) * smoothstep(1., .92, tf.y);
  vec3 tileC = mix(vec3(.13, .17, .26), vec3(.2, .26, .36), h21(ti));
  vec3 c = tileC * (.55 + .45 * grout);
  // three stepped brass ribs at the mouth of every section
  float rib = step(ring, .07) + step(.12, ring) * step(ring, .15) * .85 + step(.2, ring) * step(ring, .22) * .7;
  float sh = .7 + .3 * sin(ang * 2. + 1.);
  c = mix(c, vec3(.92, .68, .36) * sh, rib * step(.5, fract(id * .5 + .25) + .5));
  // lamps on both walls
  float wall = step(0., p.y) * step(p.y * .62, abs(p.x));
  float lampP = smoothstep(.1, .0, abs(ring - .55)) * step(.5, fract(id * .5)) * wall * smoothstep(.06, .0, abs(p.y / r - .5));
  c += vec3(1., .8, .5) * lampP * 3.;
  c *= fog * 1.25;
  if (floor_) {
    float fz = .3 / max(p.y * .62, .001), fu = fz * 3. + uZ;
    float rail = smoothstep(.012, .0, abs(abs(p.x / (p.y * .62)) - .38));
    float sleeper = step(fract(fu * 1.5), .25);
    c = vec3(.05, .05, .07) + vec3(.14, .1, .06) * sleeper + vec3(.75, .6, .4) * rail;
    c *= exp(-fz * .45) * 1.2;
  }
  // the day at the end
  float e = smoothstep(.05 + uExit * 1.6, 0., r);
  vec3 day = mix(vec3(1., .76, .5), vec3(1., .95, .86), smoothstep(.0, .6, uExit));
  c = mix(c, day, clamp(e * (.35 + uExit * 2.), 0., 1.));
  c += day * exp(-r / (.025 + uExit * .5)) * (.35 + uExit);
  o = vec4(c * uAlpha, uAlpha);
}`;

/** Sunlight through the far window of the hall: slow shafts and the dust that turns in them. */
export const shaftsFS = head + noise + /* glsl */ `
in vec2 vUV;
uniform vec2 uRes;
uniform vec2 uC;        // the window (px)
uniform float uScale, uT, uAlpha;
uniform vec4 uBox;
out vec4 o;
void main() {
  vec2 px = vec2(vUV.x, 1. - vUV.y) * uRes;
  vec2 d = px - uC;
  float r = length(d) / uScale, a = atan(d.y, d.x);
  // beams fan out to the left and down, from the opening
  float fan = smoothstep(1.55, 2.0, a) * smoothstep(3.35, 2.9, a) + smoothstep(.95, 1.3, a) * smoothstep(1.6, 1.4, a) * .5;
  float beams = vnoise(vec2(a * 9., uT * .05)) * .7 + vnoise(vec2(a * 23. + 3., uT * .09)) * .5;
  beams = smoothstep(.45, 1., beams) * fan;
  float fall = smoothstep(0., .12, r) * exp(-r * 1.25);
  // dust: specks drifting through the light
  vec2 q = px / (uScale * .012) + vec2(uT * .6, -uT * .35);
  vec2 cell = floor(q), f = fract(q) - .5;
  float h = h21(cell);
  vec2 off = vec2(h - .5, fract(h * 17.) - .5) * .7 + .25 * vec2(sin(uT * .7 + h * 30.), cos(uT * .5 + h * 20.));
  float speck = smoothstep(.09, .0, length(f - off)) * step(.82, h) * (.6 + .4 * sin(uT * 2. + h * 50.));
  float inBox = step(uBox.x, px.x) * step(px.x, uBox.z) * step(uBox.y, px.y) * step(px.y, uBox.w);
  vec3 c = vec3(1., .8, .52) * (beams * fall * .22 + speck * (beams * 1.6 + .08) * fall * 2.2) * uAlpha * inBox;
  o = vec4(c, 0.);
}`;

/** A soft dark (or light) ellipse: the quiet zone behind words. */
export const veilFS = head + /* glsl */ `
in vec2 vUV;
uniform vec2 uRes;
uniform vec4 uE;        // centre, radii (px)
uniform vec3 uCol;
uniform float uAlpha;
out vec4 o;
void main() {
  vec2 px = vec2(vUV.x, 1. - vUV.y) * uRes;
  vec2 d = (px - uE.xy) / uE.zw;
  float a = exp(-dot(d, d) * 2.2) * uAlpha;
  o = vec4(uCol * a, a);
}`;

/** The roller blind of the compartment: woven linen with a printed Deco border, a brass bar and a tassel. */
export const blindFS = head + noise + /* glsl */ `
in vec2 vUV;
uniform vec2 uRes;
uniform float uY, uT;
uniform vec3 uCol, uCol2;
out vec4 o;
void main() {
  vec2 px = vec2(vUV.x, 1. - vUV.y) * uRes;
  float tass = step(uY, px.y) * step(px.y, uY + 34.) * smoothstep(5., 3., abs(px.x - uRes.x * .5));
  if (px.y > uY && tass <= 0.) { o = vec4(0); return; }
  float weave = .5 + .25 * sin(px.x * 1.9) * sin(px.y * 1.9) + .25 * vnoise(px * vec2(.6, .05));
  vec3 c = mix(uCol2, uCol, .82 + .12 * weave);
  c *= .92 + .08 * smoothstep(0., uRes.y * .4, uY - px.y);           // the cloth lit from above, shadowed near the roll
  float b = uY - px.y;                                                 // distance up from the bottom edge
  float band = step(34., b) * step(b, 40.) + step(46., b) * step(b, 48.) + step(54., b) * step(b, 55.);
  float chev = step(62., b) * step(b, 80.) * step(.5, fract((px.x + abs(b - 71.) * 1.2) / 36.));
  c = mix(c, vec3(.74, .2, .15), band * .9);
  c = mix(c, vec3(.76, .57, .27), chev * .85);
  float bar = step(0., b) * step(b, 16.);
  vec3 brass = vec3(.82, .61, .3) * (.75 + .35 * smoothstep(16., 4., b));
  c = mix(c, brass, bar);
  c = mix(c, vec3(.6, .16, .12), tass);
  float a = max(step(0., b), tass);
  o = vec4(c * a, a);
}`;

/** A half-size layer laid back over the scene (premultiplied). */
export const copyFS = head + /* glsl */ `
in vec2 vUV;
uniform sampler2D uTex;
out vec4 o;
void main() { o = texture(uTex, vUV); }`;

/** The press: zoom blur, smear, paper, grain, the vignette and a flash. */
export const postFS = head + noise + /* glsl */ `
in vec2 vUV;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uT, uZoom, uSmear, uGrain;
uniform vec2 uZC;
uniform vec4 uFlash;
uniform float uTaps;
out vec4 o;
void main() {
  vec2 uv = vUV;
  vec3 c = texture(uTex, uv).rgb;
  if (uZoom > .0005 || abs(uSmear) > .0005) {
    vec3 s = c; float n = 1.;
    vec2 dz = (uv - uZC) * uZoom, ds = vec2(uSmear, 0.);
    for (int i = 1; i < 14; i++) {
      if (float(i) > uTaps) break;
      float f = float(i) / uTaps;
      s += texture(uTex, uv - (dz + ds) * f).rgb; n += 1.;
    }
    c = s / n;
  }
  vec2 px = uv * uRes;
  float tooth = vnoise(px * .35) * .6 + vnoise(px * .9 + 7.) * .4 - .5;
  float grain = h21(px + fract(uT * 7.3) * 91.) - .5;
  c *= 1. + tooth * .06 * uGrain;
  c += grain * .05 * uGrain;
  vec2 v = uv - .5; c *= 1. - dot(v, v) * .55;
  c = mix(c, uFlash.rgb, uFlash.a);
  o = vec4(c, 1.);
}`;
