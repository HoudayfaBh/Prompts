import type { Stage } from './gl';

// Shared by everything painted on concrete: the surface under the paint, and how paint wears.
const GROUND = `
uniform sampler2D uConcrete;
// the grain of the floor at a point of the ground, around zero
float grain(vec2 p) {
  float a = texture(uConcrete, p / 3.1).r - .5;
  float b = texture(uConcrete, vec2(p.y, -p.x) / 8.3 + .37).r - .5;
  return a * 1.5 + b * 1.1;
}
// 1 where paint still holds, falling where the floor has worn through it
float holds(vec2 p, float g) {
  float chips = vnoise(p * 9.) * .6 + vnoise(p * 31.) * .4;
  return 1. - smoothstep(.76, .96, chips + g * .9) * .5;
}
// slow light drifting over the floor, as through high windows
float light(vec2 p) {
  return 1. + (vnoise(p * .11 + vec2(uTime * .012, -uTime * .02)) - .5) * .13 + (vnoise(p * .31 - uTime * .016) - .5) * .05;
}
`;

const SKY = `
void main() {
  vec3 c = air() + (hash(gl_FragCoord.xy) - .5) / 255.;
  o = vec4(c, 1.);
}`;

const FLOOR = GROUND + `
uniform vec3 uFloor;
uniform vec3 uBone;
uniform float uZ0, uGap;
uniform vec4 uFeet[6];       // x, z, half width, weight of every man's footing
uniform vec4 uLifted;        // x0, z0, x1, z1 of ground a plate has just left
uniform float uLift;
uniform vec4 uUnder[5];      // ground hidden under each plate that lies flat: x0, z0, x1, z1
void main() {
  vec2 p = vW.xz;
  for (int i = 0; i < 5; i++) { vec2 h = max(uUnder[i].xy - p, p - uUnder[i].zw); if (max(h.x, h.y) < 0.) discard; }
  float g = grain(p);
  vec3 c = uFloor * (1. + g * .55);

  // the crossing before each man: bars across the walk
  float local = p.y - uZ0;
  float k = floor((local + 4.6) / uGap);
  float zl = local - k * uGap;
  if (k >= 0. && k <= 5.) {
    float t = (zl + 4.36) / .84;
    float fz = fwidth(t) * .75;
    float f = fract(t);
    float bar = smoothstep(0., fz, f) * (1. - smoothstep(.5, .5 + fz, f));
    bar *= step(0., t) * step(t, 3.6);
    float fx = fwidth(p.x) * .75;
    bar *= 1. - smoothstep(2.3 - fx, 2.3 + fx, abs(p.x));
    c = mix(c, uBone * (.93 + g * .25), bar * holds(p, g) * .96);
  }

  // ground a plate stood up from keeps a cleaner, darker patch
  vec2 q = max(uLifted.xy - p, p - uLifted.zw);
  float under = 1. - smoothstep(-.02, .03, max(q.x, q.y));
  c *= 1. - under * uLift * .09;

  c *= light(p);
  float sh = 0.;
  for (int i = 0; i < 6; i++) {
    vec2 d = (p - uFeet[i].xy) / vec2(uFeet[i].z, .26);
    sh += uFeet[i].w * exp(-dot(d, d) * 1.6);
  }
  c *= 1. - min(sh, .62);
  o = vec4(mix(c, air(), haze(vW)), 1.);
}`;

// A plate: a field of colour painted on the ground, with its word and a keyline, that can stand up as a wall.
const PLATE = GROUND + `
uniform sampler2D uPaint;
uniform sampler2D uMan;
uniform vec2 uSize;          // width, length in metres
uniform vec3 uCol, uInk, uFloor;
uniform vec4 uWord;          // the word's place on the plate in metres: x0, v0, x1, v1
uniform vec4 uWordUv;        // and in the paint sheet
uniform float uUp;           // 0 flat on the ground, 1 upright
uniform vec4 uFoot;          // x, z, half width, weight of the man in front
uniform vec4 uCast;          // the man as seen on the wall: left x, floor y, width, height (metres)
uniform float uSeed;
float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
void main() {
  vec2 m = vec2((vUv.x - .5) * uSize.x, vUv.y * uSize.y);          // metres: across, and away from the hinge
  vec2 c0 = vec2(0., uSize.y * .5);
  float edge = box(m - c0, uSize * .5, .16);
  float aa = fwidth(edge);
  float a = 1. - smoothstep(-aa, aa, edge);
  if (a < .003) discard;

  // on the ground the paint lies on concrete; upright it keeps the same skin
  vec2 gp = m + uSeed;
  float g = grain(gp);
  // lying down it wears like any road paint; stood up it is a clean wall
  float hold = uUp < .9 ? mix(holds(gp, g), 1., smoothstep(0., .9, uUp)) : 1.;
  vec3 col = mix(uFloor * (1. + g * .55), uCol * (1. + g * mix(.30, .16, uUp)), hold);

  // keyline, like the rim of an enamel street plate
  // open on the side he stands on, so no line crosses the wall behind him
  float rim = abs(box(m - vec2(0., c0.y - 1.), vec2(uSize.x * .5 - .34, uSize.y * .5 + .66), .1)) - .035;
  float ra = fwidth(rim);
  col = mix(col, uInk * (1. + g * .25), (1. - smoothstep(-ra, ra, rim)) * hold * .96);

  // the word
  vec2 wq = (m - uWord.xy) / (uWord.zw - uWord.xy);
  vec2 wc = clamp(wq, 0., 1.);
  float sd = texture(uPaint, uWordUv.xy + vec2(wc.x, 1. - wc.y) * uWordUv.zw).r;
  float wa = max(fwidth(sd), .004);
  float inbox = step(.004, wq.x) * step(wq.x, .996) * step(.03, wq.y) * step(wq.y, .97);
  col = mix(col, uInk * (1. + g * .25), smoothstep(.5 - wa, .5 + wa, sd) * hold * .97 * inbox);

  float lit = mix(light(vW.xz), 1., uUp);
  // upright: a soft fall of light from above, the floor's bounce at its foot, and his shadow on it
  float y = vW.y;
  lit *= mix(1., .9 + .12 * smoothstep(0., 3.2, y), uUp);
  lit *= 1. - uUp * .16 * exp(-y * 5.);
  vec2 su = vec2((vW.x - .16 - uCast.x) / uCast.z, 1. - (y + .05 - uCast.y) / uCast.w);
  float thrown = 0.;
  if (uUp > .02 && su.x > -.2 && su.x < 1.2 && su.y > -.2 && su.y < 1.2) {
    thrown = textureLod(uMan, su, 4.6).a * .6 + textureLod(uMan, su + vec2(.012, .004), 5.6).a * .4;
    thrown *= smoothstep(-.15, .05, su.y) * smoothstep(.7, 1., uUp);
  }
  lit *= 1. - thrown * .30;
  // flat: his footing darkens it like the rest of the floor
  vec2 d = (vW.xz - uFoot.xy) / vec2(uFoot.z, .26);
  lit *= 1. - min(uFoot.w * exp(-dot(d, d) * 1.6), .62) * (1. - uUp);

  col *= lit;
  col = mix(col, air(), haze(vW));
  o = vec4(col * a, a);
}`;

// A man: a photograph standing upright. Far ones soften, one garment can be lifted off him like a sticker.
const MAN = `
uniform sampler2D uTex;
uniform sampler2D uMap;      // garment distance fields: left half rgb = 1..3, right half r = 4, g = his outline
uniform vec2 uBlur;          // softness as a share of the picture, x and y
uniform float uLod;
uniform float uAlpha;
uniform float uMist;         // extra air between him and the camera
uniform vec4 uKs;            // how far each garment is lifted
uniform float uDim;          // how far the rest of him steps back
uniform vec3 uLine;          // the cut line round a lifted garment
uniform vec3 uSink;          // what the rest of him sinks towards
uniform vec2 uPx;            // one picture pixel
uniform float uReach;        // distance-field reach in picture pixels

float lifted(vec2 uv) {
  vec3 a = texture(uMap, vec2(uv.x * .5, uv.y)).rgb;
  float b = texture(uMap, vec2(uv.x * .5 + .5, uv.y)).r;
  // signed distance in picture pixels to the nearest lifted garment's edge (positive inside)
  vec4 sd = (vec4(a, b) - .5) * 2. * uReach;
  vec4 k = step(.001, uKs);
  return max(max(mix(-99., sd.x, k.x), mix(-99., sd.y, k.y)), max(mix(-99., sd.z, k.z), mix(-99., sd.w, k.w)));
}

void main() {
  vec4 c;
  if (uBlur.y > .0006) {
    c = textureLod(uTex, vUv, uLod) * .2;
    for (int i = 0; i < 8; i++) {
      float an = float(i) * .785398 + .4;
      float r = (i % 2 == 0) ? 1. : .55;
      c += textureLod(uTex, vUv + vec2(cos(an), sin(an)) * uBlur * r, uLod) * .1;
    }
  } else c = texture(uTex, vUv);

  float kMax = max(max(uKs.x, uKs.y), max(uKs.z, uKs.w));
  if (kMax > .001) {
    // the rest of him steps back
    float l = dot(c.rgb, vec3(.3, .59, .11));
    vec3 rest = mix(c.rgb, mix(vec3(l), uSink * c.a, .45) * .82, uDim);
    // the garment, raised a little towards the light
    vec2 off = vec2(.0045, .0062) * kMax * vec2(uPx.x / uPx.y, 1.);
    vec2 uv2 = vUv + off;
    float sd = lifted(uv2);
    float sdShadow = lifted(vUv - off * 1.4);
    vec4 g = texture(uTex, uv2);
    float inside = smoothstep(-.8, .8, sd);
    float line = smoothstep(-.8, .8, sd + 5.5 * kMax) ;
    float shade = smoothstep(-16., 2., sdShadow) * .42 * kMax;
    vec4 outc = vec4(rest * (1. - shade), max(c.a, shade * .8));
    outc = mix(outc, vec4(uLine, 1.), line * kMax);
    outc = mix(outc, vec4(g.rgb * 1.04, g.a) + outc * (1. - g.a), inside * kMax);
    c = outc;
  }
  float f = clamp(haze(vW) + uMist, 0., 1.);
  c.rgb = mix(c.rgb, air() * c.a, f);
  o = c * uAlpha;
}`;

// His shadow thrown back across the floor: the same picture, laid down and softened with distance.
const SHADOW = `
uniform sampler2D uTex;
uniform float uAlpha;
void main() {
  float lod = 3.6 + vUv.y * 3.4;
  float a = textureLod(uTex, vec2(vUv.x, 1. - vUv.y * .96 - .02), lod).a;
  a *= (1. - smoothstep(.0, 1., vUv.y)) * .34 * uAlpha * (1. - haze(vW));
  o = vec4(0., 0., 0., a);
}`;

// A mark painted on bare concrete.
const MARK = GROUND + `
uniform sampler2D uPaint;
uniform vec4 uUvRect;
uniform vec3 uInk;
void main() {
  float sd = texture(uPaint, uUvRect.xy + vec2(vUv.x, 1. - vUv.y) * uUvRect.zw).r;
  float wa = max(fwidth(sd), .004);
  float g = grain(vW.xz);
  float a = smoothstep(.5 - wa, .5 + wa, sd) * holds(vW.xz, g) * .95;
  vec3 col = uInk * (1. + g * .25) * light(vW.xz);
  col = mix(col, air(), haze(vW));
  o = vec4(col * a, a);
}`;

// The wall at the end of the walk: all five, printed in three inks.
const WALL = GROUND + `
uniform sampler2D uPaint;
uniform sampler2D uM0, uM1, uM2, uM3, uM4;
uniform vec4 uR[5];          // each man on the wall in metres: left, floor, width, height
uniform vec2 uSize;
uniform vec3 uCol, uInk, uBone;
uniform vec4 uWord, uWordUv;
uniform float uDot;
float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
vec4 man(sampler2D t, vec4 r, vec2 m) {
  vec2 uv = vec2((m.x - r.x) / r.z, 1. - (m.y - r.y) / r.w);
  vec2 c = clamp(uv, 0., 1.);
  return texture(t, c) * step(abs(uv.x - .5), .499) * step(abs(uv.y - .5), .499);
}
void main() {
  vec2 m = vec2((vUv.x - .5) * uSize.x, vUv.y * uSize.y);
  float edge = box(m - vec2(0., uSize.y * .5), uSize * .5, .16);
  float aa = fwidth(edge);
  float a = 1. - smoothstep(-aa, aa, edge);
  if (a < .003) discard;
  float g = grain(m + 17.);
  vec3 col = uCol * (1. + g * .3);

  vec2 wq = (m - uWord.xy) / (uWord.zw - uWord.xy);
  vec2 wc = clamp(wq, 0., 1.);
  float sd = texture(uPaint, uWordUv.xy + vec2(wc.x, 1. - wc.y) * uWordUv.zw).r;
  float wa = max(fwidth(sd), .004);
  float inbox = step(.004, wq.x) * step(wq.x, .996) * step(.03, wq.y) * step(wq.y, .97);
  col = mix(col, uBone * (1. + g * .25), smoothstep(.5 - wa, .5 + wa, sd) * .97 * inbox);

  // a keyline round it, open at the floor
  float rim = abs(box(m - vec2(0., uSize.y * .5 - 1.), vec2(uSize.x * .5 - .3, uSize.y * .5 + .7), .1)) - .03;
  float ra = fwidth(rim);
  col = mix(col, uBone, (1. - smoothstep(-ra, ra, rim)) * .96);

  // five photographs pulled as a three-ink print: black, the wall's own colour, and bone through a dot screen
  vec4 p = man(uM0, uR[0], m);
  vec4 q = man(uM1, uR[1], m); p = mix(p, q, q.a);
  q = man(uM2, uR[2], m); p = mix(p, q, q.a);
  q = man(uM3, uR[3], m); p = mix(p, q, q.a);
  q = man(uM4, uR[4], m); p = mix(p, q, q.a);
  float l = dot(p.rgb / max(p.a, .001), vec3(.3, .59, .11));
  vec2 s = mat2(.7071, -.7071, .7071, .7071) * m / uDot;
  float dotv = length(fract(s) - .5) * 1.5;
  float sw = fwidth(dotv) * 1.2;
  float bone = smoothstep(dotv - sw, dotv + sw, smoothstep(.2, .86, l) * 1.06);
  float black = 1. - smoothstep(.13, .2, l);
  vec3 print = mix(mix(uCol * (1. + g * .3), uBone, bone), uInk, black);
  col = mix(col, print, smoothstep(.4, .7, p.a));

  col *= .9 + .12 * smoothstep(0., 3.2, m.y);
  col *= 1. - .18 * exp(-m.y * 5.);
  col = mix(col, air(), haze(vW));
  o = vec4(col * a, a);
}`;

export const programs = (st: Stage) => ({
  sky: st.program(SKY), floor: st.program(FLOOR), plate: st.program(PLATE), man: st.program(MAN),
  shadow: st.program(SHADOW), mark: st.program(MARK), wall: st.program(WALL),
});
