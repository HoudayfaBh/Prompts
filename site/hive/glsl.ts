export const vs = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

/** Draws up to two sections at once, A above the boundary and B below it, as raster lines. */
export const fs = `#version 300 es
precision highp float; precision highp int;
out vec4 o;
uniform vec2 uRes;      // device px
uniform float uDpr, uU; // device px per css px, css px per raster unit
uniform float uT, uVel, uBound, uBand;
uniform vec3 uMouse;    // css px, strength
struct Scene {
  vec4 rect, rect2;     // where the picture sits, css px: x y w h
  vec3 paper, ink, hi, acc, lev;
  float neg, mixT, reveal, kind, gap, tone, sat, dark2, cut, solid, edge;
  vec4 wa[4], wb[4];    // sway: x y radius phase / dx dy speed -
};
uniform Scene A, B;
uniform sampler2D tA, tA2, tB, tB2;

float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bayer(vec2 p){ ivec2 q = ivec2(mod(p, 4.)); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[q.x + q.y * 4]) + .5) / 16.; }

vec3 pick(sampler2D t, vec2 uv, float lod){ return textureLod(t, uv, lod).rgb; }

vec2 sway(Scene s, vec2 uv){
  float asp = s.rect.z / max(s.rect.w, 1.);
  for (int i = 0; i < 4; i++) {
    vec4 a = s.wa[i], b = s.wb[i];
    if (a.z <= 0.) continue;
    vec2 d = (uv - a.xy) * vec2(asp, 1.);
    float k = exp(-dot(d, d) / (a.z * a.z));
    // insects move in starts and stops
    float ph = uT * b.z + a.w, w = sin(ph) * .65 + sin(ph * 2.3 + 1.) * .35;
    w = sign(w) * smoothstep(.12, .85, abs(w));
    uv -= b.xy * k * w;
  }
  return uv;
}

// rgb of the picture at a css pixel: x luma, y saturation
vec2 look(Scene s, sampler2D t, sampler2D t2, vec2 c, float row, float lod){
  float m = clamp(s.mixT * 1.5 - h1(row + 3.) * .5, 0., 1.);
  bool second = m > .5;
  vec4 r = second ? s.rect2 : s.rect;
  vec2 uv = (c - r.xy) / r.zw;
  if (!second) uv = sway(s, uv);
  vec3 v = second ? pick(t2, uv, lod) : pick(t, uv, lod);
  float hiC = max(v.r, max(v.g, v.b)), loC = min(v.r, min(v.g, v.b));
  float L = dot(v, vec3(.299, .587, .114));
  float sat = s.sat * smoothstep(.28, .42, hiC - loC);
  return vec2(clamp((L - s.lev.x) / (s.lev.y - s.lev.x), 0., 1.), sat);
}
float dark(Scene s, float L, vec2 c, vec2 css){
  float D = s.neg > .5 ? L : 1. - L;
  D = pow(D, s.lev.z);
  float beyond = max(s.rect.y - c.y, c.y - s.rect.y - s.rect.w) / s.rect.w;
  D *= 1. - smoothstep(.0, .24, beyond);
  if (s.edge > .5) { vec2 e = (c - s.rect.xy) / s.rect.zw; e = min(e, 1. - e); D *= smoothstep(-.005, .035, e.x) * step(0., e.y) * smoothstep(0., .02, e.y); }
  if (s.gap > 0.) { // the bridge grows from both banks
    float x = abs((c.x - s.rect.x) / s.rect.z - .5), y = (c.y - s.rect.y) / s.rect.w;
    float e = s.gap * .42 + (h2(floor(c / vec2(uU * 5., uU * 2.))) - .5) * .06 - abs(y - .68) * .06;
    D *= step(e, x);
  }
  return D;
}

vec3 draw(Scene s, sampler2D t, sampler2D t2, vec2 c, vec2 css){
  float pitch = uU * 2.;
  float lod = log2(max(1., float(textureSize(t, 0).x) / max(s.rect.z * uDpr, 1.)));
  float row = floor(c.y / pitch), yc = (row + .5) * pitch;
  float cell = uU;
  vec2 q = vec2((floor(c.x / cell) + .5) * cell, yc);
  if (s.kind > 1.5) { // the desk: a plain dithered field
    float g = smoothstep(.0, 1., css.y * uDpr / uRes.y) * .5 + .05;
    vec2 d = floor(c / uU);
    float on = step(bayer(floor(d / 1.)), g * .30);
    return mix(s.paper, s.ink, on * .5);
  }
  vec2 a = look(s, t, t2, q, row, lod);
  float D = dark(s, a.x, q, css);
  float n = h2(vec2(row, floor(c.x / (uU * 7.)))) - .5;
  float th = D;
  if (s.kind > .5) th = a.x; // a field, already thickness
  // lines: absent in the light, thick in the dark, broken near the edge of appearing
  float cut = s.cut + n * .075;
  float w = smoothstep(s.cut - .06, .98, th);
  float m = clamp(s.mixT * 1.5 - h1(row + 3.) * .5, 0., 1.);
  float gate = abs(m * 2. - 1.);
  float thick = th < cut ? 0. : mix(.17, .86, w) * gate;
  thick = floor(thick * pitch * uDpr + .5) / (pitch * uDpr);
  float f = abs(fract(c.y / pitch) - .5);
  float line = step(f, thick * .5) * step(.001, thick);
  // soft grey underneath, as on a warm tube
  vec2 sm = look(s, t, t2, c, row, lod + .5);
  float Ds = dark(s, sm.x, c, css);
  if (s.kind > .5) Ds = sm.x * .6;
  vec3 col = mix(s.hi, s.paper, smoothstep(.0, .5, Ds / s.cut));
  if (s.neg > .5 || s.kind > .5 || s.dark2 > .5) col = s.paper;
  col = mix(col, mix(s.paper, s.ink, s.tone), smoothstep(s.cut * .5, .95, Ds) * gate);
  // the darkest parts are one-bit pixels
  vec2 px = (floor(c / cell) + .5) * cell;
  float Dp = dark(s, look(s, t, t2, px, row, lod).x, px, css);
  if (s.kind < .5 && Dp > s.solid && gate > .9) line = 1.;
  // the one coloured thing
  float acc = look(s, t, t2, px, row, lod).y;
  if (acc > .5) { // the faces of the cube are told apart by line alone
    float v = dot(pick(t, sway(s, (px - s.rect.xy) / s.rect.zw), lod), vec3(.299, .587, .114));
    col = s.acc; line = v < .40 ? step(f, .26) : v < .47 ? step(f, .1) : 0.; }
  // printing in
  float rv = s.reveal * 1.35 - css.y * uDpr / uRes.y * 1.0;
  float head = rv * 4. + h1(row) * .5 - abs(css.x * uDpr / uRes.x) * .35;
  float shown = step(.12, head);
  line *= shown; col = mix(s.paper, col, shown);
  return mix(col, s.ink, line);
}

void main(){
  vec2 css = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec2 c = css;
  float pitch = uU * 2.;
  // the raster gives way around the pointer
  vec2 d = c - uMouse.xy; float r = 46. * uU;
  float k = exp(-dot(d, d) / (r * r)) * uMouse.z;
  c.y += floor(d.y * k * .22 / uU * 2.) * uU * .5;
  // and tears when the page moves fast
  float tr = floor(css.y / (pitch * 2.));
  float jit = h2(vec2(tr, floor(uT * 24.)));
  c.x += step(1. - min(abs(uVel), 1.) * .30, jit) * floor((h1(tr + floor(uT * 24.)) - .5) * 14. * uVel) * uU;
  // B swells up out of the lines of A
  float tp = pitch * 2.;
  float trow = floor(css.y / tp);
  float f = ((trow + .5) * tp - (uBound - uBand * .72)) / uBand;
  float nn = h2(vec2(trow, floor(css.x / (uU * 11.)))) - .5;
  f = clamp(f, 0., 1.); f = clamp(f + nn * .34 * 4. * f * (1. - f), 0., 1.);
  f = f * f * (3. - 2. * f);
  f = floor(f * tp * uDpr + .5) / (tp * uDpr);
  bool b = fract(css.y / tp) > 1. - f;
  vec3 col = b ? draw(B, tB, tB2, c, css) : draw(A, tA, tA2, c, css);
  o = vec4(col, 1.);
}`;
