import type { Stage } from './gl';

/** A bar of a constructed glyph, or any flat sheet: a rounded box, one radius per corner. */
const BAR = `
uniform vec4 uBox;      // the true rect; the quad is drawn a pixel larger so the edge can be smoothed
uniform vec4 uRad;      // tl, tr, br, bl
uniform vec4 uCol;
// distance to a box whose corners may each be rounded by up to its whole thickness
float box(vec2 p, vec2 s, vec4 r) {
  vec2 q = abs(p - s * .5) - s * .5;
  float d = max(q.x, q.y);
  vec2 c = vec2(r.x);
  if (p.x < c.x && p.y < c.y) d = max(d, length(p - c) - r.x);
  c = vec2(s.x - r.y, r.y);
  if (p.x > c.x && p.y < c.y) d = max(d, length(p - c) - r.y);
  c = s - r.z;
  if (p.x > c.x && p.y > c.y) d = max(d, length(p - c) - r.z);
  c = vec2(r.w, s.y - r.w);
  if (p.x < c.x && p.y > c.y) d = max(d, length(p - c) - r.w);
  return d;
}
void main() {
  float d = box(vPx - uBox.xy, uBox.zw, uRad);
  o = vec4(uCol.rgb, 1.) * uCol.a * clamp(.5 - d * uDpr, 0., 1.);
}`;

/** A man. The map holds four garment distance fields, so one garment can stay lit while the rest falls back. */
const FIG = `
uniform sampler2D uTex;
uniform sampler2D uMap;
uniform vec2 uTexel;
uniform vec4 uFocus;    // how much each of the four garments is in hand
uniform float uAny;     // the largest of them
uniform float uDim;     // fade into uFog (the men not being looked at)
uniform float uLod;     // soften
uniform float uScale;   // css px per source px
uniform float uRange;   // reach of the distance field, source px
uniform float uRing;    // 0..1, a contour leaving the garment
uniform float uAlpha;
uniform vec3 uFog;
uniform vec3 uLine;
vec4 pic(vec2 uv) {
  if (uLod < .02) return texture(uTex, uv);
  vec2 d = uTexel * exp2(uLod) * .9;
  return (textureLod(uTex, uv, uLod) * 2. + textureLod(uTex, uv + d * vec2(1., .6), uLod) + textureLod(uTex, uv + d * vec2(-.6, 1.), uLod)
        + textureLod(uTex, uv + d * vec2(-1., -.6), uLod) + textureLod(uTex, uv + d * vec2(.6, -1.), uLod)) / 6.;
}
void main() {
  vec4 c = pic(vUv);
  vec3 m3 = texture(uMap, vec2(min(vUv.x * .5, .4995), vUv.y)).rgb;
  float m4 = texture(uMap, vec2(max(.5 + vUv.x * .5, .5005), vUv.y)).r;
  vec4 sd = (vec4(m3, m4) - .5) * 2. * uRange * uScale;      // css px, positive inside the garment
  float aa = .75 / uDpr;
  vec4 inside = clamp(sd / (2. * aa) + .5, 0., 1.);
  float lit = clamp(dot(inside, uFocus), 0., 1.);
  vec3 rgb = c.a > .001 ? c.rgb / c.a : vec3(0.);
  float l = dot(rgb, vec3(.299, .587, .114));
  vec3 ghost = uFog * (.50 + .78 * l);                        // the rest of him, printed in the ground's own colour
  rgb = mix(rgb, ghost, uAny * (1. - lit) * .94);
  rgb = mix(rgb, uFog, uDim);
  o = vec4(rgb * c.a, c.a);
  vec4 edge = 1. - smoothstep(1.1 - aa, 1.1 + aa, abs(sd));
  float line = clamp(dot(edge, uFocus), 0., 1.);
  vec4 ring = 1. - smoothstep(.55, .55 + 2. * aa, abs(sd + uRing * 26.));
  float wave = clamp(dot(ring, uFocus), 0., 1.) * (1. - uRing) * (1. - uRing) * .85;
  o = mix(o, vec4(uLine, 1.), max(line, wave));
  o *= uAlpha;
}`;

/** Where he stands. */
const SHADOW = `
uniform float uA;
void main() {
  vec2 p = (vUv - .5) * 2.;
  float r = dot(p, p);
  o = vec4(0., 0., 0., uA * exp(-r * 3.4) * (1. - smoothstep(.7, 1., r)));
}`;

/** A piece on its own, with the soft shadow of something held just off the wall. */
const PROD = `
uniform sampler2D uTex;
uniform float uAlpha;
uniform float uShade;
uniform vec2 uDrop;
float soft(vec2 uv, float lod) {
  vec2 w = smoothstep(vec2(-.02), vec2(.10), uv) * smoothstep(vec2(1.02), vec2(.90), uv);    // nothing smears in from the picture's edge
  return textureLod(uTex, clamp(uv, 0., 1.), lod).a * w.x * w.y;
}
void main() {
  vec2 uv = (vUv - .5) * 1.3 + .5;
  vec2 in01 = step(vec2(0.), uv) * step(uv, vec2(1.));
  vec4 c = texture(uTex, uv) * in01.x * in01.y;
  vec2 u = uv - uDrop;
  float s = (soft(u, 4.5) * 2. + soft(u + vec2(.022, .008), 5.) + soft(u + vec2(-.022, .008), 5.) + soft(u + vec2(.008, .026), 5.) + soft(u + vec2(-.008, -.02), 5.)) / 6.;
  o = (c + vec4(0., 0., 0., s * uShade) * (1. - c.a)) * uAlpha;
}`;

/** The glass: the fabric of whatever is under the hand, magnified. */
const LENS = `
uniform sampler2D uTex;
uniform sampler2D uTex2;
uniform float uMix;     // crossfade to the next fabric
uniform vec2 uC;
uniform float uR;
uniform vec2 uPan;
uniform float uZoom;
uniform float uA;
uniform vec3 uRim;
vec3 cloth(vec2 uv) { return mix(texture(uTex, uv).rgb, texture(uTex2, uv).rgb, uMix); }
void main() {
  vec2 p = (vPx - uC) / uR;
  float rho = length(p);
  float aa = 1.5 / (uR * uDpr);
  float shade = (1. - smoothstep(.86, 1.62, length(p - vec2(.02, .10)))) * .34;
  vec2 q = p * (.56 + .44 * rho * rho);                       // strongest in the middle, like a real loupe
  vec3 c = vec3(cloth(uPan + q * uZoom * 1.014).r, cloth(uPan + q * uZoom).g, cloth(uPan + q * uZoom * .986).b);
  c *= 1. - .46 * smoothstep(.70, 1., rho);
  c += .14 * pow(max(0., 1. - length(p - vec2(-.42, -.52)) * 1.5), 2.);
  float inside = 1. - smoothstep(1. - aa, 1., rho);
  float rim = smoothstep(.955 - aa, .955, rho);
  float tick = (1. - smoothstep(.010, .010 + aa, min(abs(p.x), abs(p.y)))) * smoothstep(.80, .80 + aa, rho) * .9;
  c = mix(c, uRim, max(rim, tick));
  o = (vec4(c, 1.) * inside + vec4(0., 0., 0., shade) * (1. - inside)) * uA;
}`;

/** A little tooth on the flat colours, fixed to the screen. */
const GRAIN = `
uniform float uA;
void main() {
  vec2 p = floor(gl_FragCoord.xy);
  float n = fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  o = vec4(vec3(n) * uA, uA);
}`;

export const programs = (st: Stage) => ({ bar: st.program(BAR), fig: st.program(FIG), shadow: st.program(SHADOW), prod: st.program(PROD), lens: st.program(LENS), grain: st.program(GRAIN) });
