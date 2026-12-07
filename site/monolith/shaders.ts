import { SUN } from './forms';
import { ZENITH, HORIZON, GLOW, DIRECT, BASIN, LM_MAX, PHASE_G } from './sky';

const v3 = (c: readonly number[]) => `vec3(${c.map((x) => x.toFixed(5)).join(', ')})`;

/** Shared by every pass: the sky, the haze, and a little noise. */
export const COMMON = /* glsl */ `
#define SUN ${v3(SUN.toArray())}
const vec3 ZENITH = ${v3(ZENITH)}, HORIZON = ${v3(HORIZON)}, GLOW = ${v3(GLOW)}, DIRECT = ${v3(DIRECT)}, BASIN = ${v3(BASIN)};
uniform float uFog;     // 1 on the ground; less when the site is seen whole, from far above
uniform float uTime;
uniform vec3 uEye;      // where the picture is taken from (under the water, for the mirror image)
uniform float uVeil;    // a bank of mist behind the gate, which keeps the field out of sight until you are through

float hash1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), f.x), mix(hash1(i + vec2(0., 1.)), hash1(i + vec2(1., 1.)), f.x), f.y);
}
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }

float phase(float mu){ const float g = ${PHASE_G.toFixed(3)}; return (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5) * .25; }
vec3 airGlow(){ return HORIZON * .86 + GLOW * .08; }                           // air lit by the sky
vec3 airSun(vec3 v){ return GLOW * .6 * phase(dot(v, SUN)); }                 // air lit by the sun: this part can lie in shadow
vec3 skyL(vec3 d){
  float ph = phase(dot(d, SUN)), up = max(d.y, 0.);
  return mix(ZENITH + GLOW * .45 * ph, airGlow() + airSun(d), exp(-up * 3.2));
}
// Haze: thin everywhere, thicker near the water.
float haze(float y){ return 0.0008 + 0.0008 * exp(-abs(y) * 0.04); }
float thickness(vec3 a, vec3 b){
  float s = 0.;
  for (int i = 0; i < 4; i++) s += haze(mix(a.y, b.y, (float(i) + .5) / 4.));
  return s * .25 * distance(a, b) * uFog;
}
/** share: how much of the sunlit air to add here (the shafts pass adds it instead, with shadows, when it runs). */
vec3 inAir(vec3 col, vec3 p, float share){
  float t = exp(-thickness(uEye, p) - uVeil * 7. * smoothstep(-40., -110., p.z));
  return col * t + (airGlow() + airSun(normalize(p - uEye)) * share) * (1. - t);
}
`;

// ---------------------------------------------------------------- concrete
export const concreteVert = /* glsl */ `
attribute vec3 tag;
uniform float uMirror;
varying vec3 vP, vN, vTag; varying vec2 vUv;
void main(){
  vP = position; vN = normal; vUv = uv; vTag = tag;
  vec3 p = position; if (uMirror > .5) p.y = -p.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

export const concreteFrag = /* glsl */ `
${COMMON}
uniform sampler2D uLightA, uLightB, uMat, uNor;
uniform float uMirror, uShare, uDim;
uniform float uWake[8];
varying vec3 vP, vN, vTag; varying vec2 vUv;

// a mark of half-width w around 0, as wide as it should look from here (f: how much of the wall one pixel covers)
float mark(float d, float w, float f){ f = max(f, 1e-5); return clamp((w - abs(d)) / f + .5, 0., 1.) * min(1., w * 2. / f); }
float near0(float x){ return x - floor(x + .5); }            // distance to the nearest whole number, signed

// ---- what is behind the glass: rooms with real depth, found by following the sight line into them
float slab(vec2 m, vec2 c, vec2 e){ vec2 d = abs(m - c) - e; return 1. - smoothstep(-.012, .02, max(d.x, d.y)); }
vec4 over(vec4 o, vec3 c, float a){ return vec4(mix(o.rgb, c, a), max(o.a, a)); }
vec3 pal(float k){ k = fract(k) * 5.; return k < 1. ? vec3(.66, .47, .24) : k < 2. ? vec3(.27, .33, .39) : k < 3. ? vec3(.52, .25, .16) : k < 4. ? vec3(.80, .77, .70) : vec3(.17, .16, .15); }
// A canvas on a wall: two fields of colour and a thin frame. m in metres, c its centre, e its half size.
vec3 canvas(vec3 wall, vec2 m, vec2 c, vec2 e, float k){
  vec2 d = abs(m - c) - e; float out_ = max(d.x, d.y);
  float split = c.y + e.y * (fract(k * 5.3) - .5) + .12 * vnoise(m * 2.3 + k * 9.);
  vec3 art = mix(pal(k * 3.1), pal(k * 7.7 + .4), smoothstep(-.05, .05, m.y - split)) * (.82 + .3 * vnoise(m * 5. + k));
  art = mix(vec3(.10, .08, .06), art, smoothstep(-.05, -.07, out_));
  wall *= 1. - .22 * smoothstep(.3, 0., out_) * step(0., out_) * step(m.y, c.y);      // the shadow it throws
  return mix(wall, art, smoothstep(.01, -.01, out_));
}
// Things standing in a room, drawn flat on a plane part-way into it. m: metres from the left wall and from the floor.
vec4 things(vec2 m, vec2 sz, float id, float work, float layer){
  vec4 o = vec4(0.);
  float j = fract(id * 7.13 + layer * .371), k = fract(id * 3.71 + layer * .53);
  if (work == 2.) {
    // a library: cases of books standing in rows
    float n = floor(m.x / 2.7), cx = (n + .5) * 2.7, shelf = fract(m.y / .38);
    float book = hash1(vec2(floor(m.x * 15.) + n * 3., floor(m.y / .38) + id * 9. + layer * 5.));
    vec3 books = mix(mix(vec3(.46, .25, .16), vec3(.78, .70, .56), book), vec3(.17, .11, .07), step(shelf, .1));
    o = over(o, books, slab(m, vec2(cx, 1.2), vec2(.98, 1.2)) * step(.28, fract(n * .37 + j)));
    if (layer < .5) {                                          // in front of them, a reading table with its lamp, and a round column at each bay
      float tx = sz.x * (.36 + .3 * j);
      o = over(o, vec3(.40, .28, .18), max(slab(m, vec2(tx, .74), vec2(1.05, .03)), max(slab(m, vec2(tx - .9, .36), vec2(.03, .36)), slab(m, vec2(tx + .9, .36), vec2(.03, .36)))));
      o = over(o, vec3(.5, .38, .16), slab(m, vec2(tx + .3, .95), vec2(.012, .2)));
      o = over(o, vec3(2.6, 2., 1.0), slab(m, vec2(tx + .3, 1.2), vec2(.16, .07)));
      o = over(o, vec3(.70, .68, .64) * (.62 + .38 * cos((m.x - .3) * 5.2)), slab(m, vec2(.3, sz.y * .5), vec2(.26, sz.y * .5)));
    }
  } else if (work == 3.) {
    // a sitting room: a sofa, a lamp beside it
    float x0 = sz.x * (.28 + .44 * j), lx = x0 + (k > .5 ? 1.7 : -1.7);
    o = over(o, mix(vec3(.47, .44, .39), vec3(.33, .27, .22), k), max(slab(m, vec2(x0, .40), vec2(1.15, .20)), slab(m, vec2(x0, .62), vec2(1.15, .26)) * step(.5, layer)));
    o = over(o, vec3(.07), slab(m, vec2(lx, .78), vec2(.016, .78)));
    o = over(o, vec3(2.4, 1.8, 1.05), slab(m, vec2(lx, 1.66), vec2(.2, .16)));
  } else if (work == 4.) {
    // a gallery: one piece on a plinth
    float x0 = sz.x * (.2 + .6 * j);
    vec2 d = (m - vec2(x0, 2.5)) / vec2(.7 + .4 * k, 1.3);
    float body = 1. - smoothstep(.92, 1., length(d)), hole = smoothstep(.36, .44, length(d - vec2(.12, .1)));
    o = over(o, vec3(.80, .78, .73), slab(m, vec2(x0, .6), vec2(.62, .6)));
    o = over(o, mix(vec3(.15, .11, .08), vec3(.76, .73, .68), step(.5, k)) * (.75 + .5 * d.y * .5 + .25), body * mix(1., hole, step(.4, j)));
  } else if (work == 5.) {
    // a hall: lamps hung on long cords, each at its own height
    float n = floor(m.x / 2.6), cx = (n + .5) * 2.6, drop = sz.y - 4.5 - 6. * fract(n * .618 + j);
    o = over(o, vec3(.06), slab(m, vec2(cx, (sz.y + drop) * .5), vec2(.012, (sz.y - drop) * .5)));
    o = over(o, vec3(2.8, 2.1, 1.2), 1. - smoothstep(.2, .3, length(m - vec2(cx, drop))));
  } else {
    // a place of work: a desk, a screen, a chair, sometimes a plant
    float x0 = sz.x * (.24 + .46 * j), px = sz.x * (k > .5 ? .9 : .1);
    o = over(o, vec3(.44, .31, .20), max(slab(m, vec2(x0, .73), vec2(.92, .028)), max(slab(m, vec2(x0 - .82, .36), vec2(.028, .36)), slab(m, vec2(x0 + .82, .36), vec2(.028, .36)))));
    o = over(o, vec3(.045, .05, .055), max(slab(m, vec2(x0 + .22, 1.1), vec2(.31, .19)), slab(m, vec2(x0 + .22, .85), vec2(.025, .1))));
    o = over(o, vec3(.11, .11, .12), max(slab(m, vec2(x0 - .38, .80), vec2(.22, .30)), slab(m, vec2(x0 - .38, .25), vec2(.03, .25))));
    if (fract(k * 3.3) > .45) {
      o = over(o, vec3(.52, .47, .41), slab(m, vec2(px, .3), vec2(.17, .3)));
      o = over(o, vec3(.09, .16, .06) * (.6 + .8 * vnoise(m * 11.)), 1. - smoothstep(.34, .44, length((m - vec2(px, 1.15)) * vec2(1., .7)) + .12 * vnoise(m * 6.)));
    }
  }
  return o;
}
// Room sizes behind the glass, by building: width, height, depth; and the level its floors are counted from.
vec4 roomOf(float work){
  if (work == 4.) return vec4(13., 10.2, 11., 17.);           // the gallery: one tall hall
  if (work == 5.) return vec4(15.2, 18., 9.6, 24.);           // the hall behind the upper arches
  if (work == 2.) return vec4(5.4, 4.8, 9., 0.);
  if (work == 3.) return vec4(7.33, 4.5, 9., 0.);
  if (work == 6.) return vec4(4.45, 4.3, 7., 0.);
  return vec4(6., 4.6, 8., 0.6);
}
vec3 rooms(vec3 P, vec3 N, vec3 T, float u, float sgn, float work){
  vec4 rm = roomOf(work);
  vec3 d = normalize(P - uEye);
  vec3 r = vec3(dot(d, T) * sgn / rm.x, d.y / rm.y, max(-dot(d, N), .02) / rm.z);
  vec2 g = vec2(u / rm.x, (P.y - rm.w) / rm.y), cell = floor(g), p = g - cell;
  float id = hash1(cell + work * 7.31);
  float lit = work == 4. || work == 5. ? 1. : step(.06, fract(id * 13.7));  // most rooms are lit; a few are not
  vec3 warm = mix(vec3(1., .62, .30), vec3(1., .78, .50), fract(id * 5.3)) * (.66 + .46 * fract(id * 8.9));
  vec3 air = mix(vec3(.17, .18, .20), warm, lit);            // the light in the room: lamps, or what is left of the day
  // curtains and blinds hang just behind the glass
  if (work == 3.) {
    float w = .05 + .2 * fract(id * 9.7), l = w * step(.35, fract(id * 2.3)), rr = w * step(.45, fract(id * 5.1));
    if (p.x < l || p.x > 1. - rr) return vec3(.80, .74, .64) * air * (.62 + .22 * sin(u * 34.) + .1 * sin(u * 91.));
  } else if (work == 1. || work == 6.) {
    float down = .6 * fract(id * 11.3) * step(.55, fract(id * 6.7));
    if (p.y > 1. - down) return vec3(.78, .74, .66) * air * (.62 + .2 * step(.5, fract(P.y * 9.)));
  }
  float tx = r.x > 0. ? (1. - p.x) / max(r.x, 1e-5) : p.x / max(-r.x, 1e-5);
  float ty = r.y > 0. ? (1. - p.y) / max(r.y, 1e-5) : p.y / max(-r.y, 1e-5);
  float tz = 1. / r.z, t = min(tz, min(tx, ty));
  vec3 h = vec3(p + r.xy * t, r.z * t);                        // where the sight line lands, in room units
  vec3 hm = h * rm.xyz;                                        // and in metres
  vec3 plaster = mix(vec3(.80, .76, .69), vec3(.74, .73, .70), fract(id * 4.1)), c = plaster;
  float corner;                                                // metres to the nearest corner, for the shadow that gathers there
  if (t == tz) {
    // the back wall, and what is on it
    corner = min(min(hm.x, rm.x - hm.x), min(hm.y, rm.y - hm.y));
    if (work == 4.) {
      for (int k = 0; k < 2; k++) {
        float kk = float(k), w = 1.3 + 1.1 * fract(id * (5.3 + kk * 3.1)), hh = 1.1 + 1. * fract(id * (9.1 + kk));
        c = canvas(c, hm.xy, vec2(rm.x * (.27 + .46 * kk + .06 * (id - .5)), 3.3), vec2(w, hh), id + kk * .37);
      }
      c *= 1. + .5 * exp(-pow((hm.y - 4.2) / 2.6, 2.));           // washed by the lamps above the pictures
    } else if (work == 2.) {
      float shelf = fract(hm.y / .38), book = hash1(vec2(floor(hm.x * 15.) + cell.x * 9., floor(hm.y / .38) + cell.y * 3.));
      c = mix(mix(vec3(.46, .25, .16), vec3(.78, .70, .56), book), vec3(.17, .11, .07), step(shelf, .1));
      c = mix(c, vec3(.17, .11, .07), step(abs(fract(hm.x / 1.8) - .5), .02));
    } else if (work == 5.) {
      c = mix(vec3(.50, .33, .24), vec3(.60, .42, .31), vnoise(hm.xy * vec2(1.5, 6.)));       // brick inside as outside
      c = mix(c, vec3(.9, .8, .6) * 1.6, slab(hm.xy, vec2(rm.x * .5, 5.), vec2(3.1, 5.)) * .5); // a way through, lit from beyond
    } else {
      float dx = rm.x * (.25 + .5 * id);
      c = mix(c, vec3(.33, .23, .15), slab(hm.xy, vec2(dx, 1.05), vec2(.45, 1.05)));           // a door
      c = work == 3. ? canvas(c, hm.xy, vec2(rm.x - dx * .8 - .6, 1.75), vec2(.55 + .3 * fract(id * 3.3), .4), id) : mix(c, mix(vec3(.30, .21, .14), vec3(.62, .55, .44), hash1(floor(hm.xy * vec2(9., 2.6)) + id)), slab(hm.xy, vec2(rm.x - dx * .7, 1.1), vec2(.9, 1.1)) * step(.4, fract(id * 3.3)));
      c = mix(c, c * .8, step(hm.y, .1));
    }
  } else if (t == ty) {
    corner = min(min(hm.x, rm.x - hm.x), hm.z);
    if (r.y > 0.) {                                            // the ceiling and its lamps
      vec2 l = vec2(near0(hm.x / 2.) * 2., near0(hm.z / 2. + .5) * 2.);
      c = vec3(.74, .72, .68);
      if (work == 4.) c *= 1. - .3 * max(step(abs(near0(hm.x / 3.25) * 3.25), .14), step(abs(near0(hm.z / 2.75) * 2.75), .11));       // a grid of beams
      if (work == 5.) c = mix(vec3(.40, .27, .17), vec3(.2, .13, .08), step(abs(near0(hm.x / 1.9) * 1.9), .16));                         // timber, on joists
      c += vec3(1., .9, .7) * smoothstep(.2, .1, length(l)) * 3. * lit;
    } else {                                                   // the floor: boards, stone or carpet
      vec3 fl = work == 4. ? vec3(.50, .48, .45) : work == 1. || work == 6. ? vec3(.30, .30, .31) : vec3(.44, .30, .19);
      c = fl * (.86 + .28 * hash1(vec2(floor(hm.x / .16), id))) * (1. + .5 * smoothstep(.6, 1., h.z));
    }
  } else {
    corner = min(hm.z, min(hm.y, rm.y - hm.y));
    c = plaster * .9;
  }
  c *= .62 + .38 * smoothstep(0., .9, corner);
  c *= (1. - .32 * h.z) * (.74 + .42 * h.y);
  // the things in the room: the farther plane first, the nearer one over it
  for (int L = 1; L >= 0; L--) {
    float zf = L == 0 ? .3 : .66, tf = zf / r.z;
    if (tf < t) {
      vec2 q = (p + r.xy * tf) * rm.xy;
      vec4 th = things(q, rm.xy, id, work, float(L));
      c = mix(c, th.rgb * (1. - .32 * zf) * (.74 + .42 * q.y / rm.y), th.a);
    }
  }
  return c * air * .9;
}

void main(){
  vec3 P = vP, N = normalize(vN);
  if (uMirror > .5 && P.y < 0.) discard;
  float work = floor(vTag.x + .5), finish = floor(vTag.y + .5), along = vTag.z;
  float level = step(.7, abs(N.y));                         // floors, tops and soffits
  float wall = 1. - level;
  vec2 uv = mix(vec2(along, P.y), P.xz, level);
  float fa = fwidth(along), fv = fwidth(P.y);
  vec3 V = normalize(uEye - P);
  vec3 T = level > .5 ? vec3(1., 0., 0.) : normalize(vec3(-N.z, 0., N.x)), B = level > .5 ? vec3(0., 0., 1.) : vec3(0., 1., 0.);
  vec3 la = texture2D(uLightA, vUv).rgb; la = la * la * ${LM_MAX.toFixed(2)};
  vec3 lb = texture2D(uLightB, vUv).rgb;
  la += HORIZON * (.035 + .05 * lb.b);                       // what walls throw at each other, which the bake leaves out
  float wake = uWake[int(work)];
  vec3 col;

  if (finish == 3.) {
    // ---- glass: the room behind it, the sky on it, and a frame of slim bronze
    float sgn = sign(dot(dFdx(P), T) * dFdx(along) + dot(dFdy(P), T) * dFdy(along) + 1e-9);
    vec4 rm = roomOf(work);
    vec3 inside = level > .5 ? vec3(.02) : rooms(P, N, T, along, sgn, work);
    vec3 R = reflect(-V, N);
    float fres = .07 + .93 * pow(1. - max(dot(N, V), 0.), 5.);
    vec3 refl = skyL(vec3(R.x, abs(R.y) + .02, R.z)) * (.3 + .7 * lb.b);
    col = inside * (1. - fres) * (1. + wake * .5) + refl * fres * .9;
    float mw = work == 4. ? 3.25 : work == 5. ? 1.9 : work == 6. ? 1.48 : 1.5;
    float mull = mark(near0(along / mw) * mw, .03, fa);
    float fy = (P.y - rm.w) / rm.y, yIn = (fy - floor(fy)) * rm.y;
    float slab = 1. - smoothstep(.42 - fv, .42 + fv, yIn);     // the edge of each floor
    float bar = max(mull, mark(yIn - rm.y * .5 - .2, .025, fv) * step(6., rm.y));
    vec3 metal = vec3(.115, .09, .07) * (la + DIRECT * lb.r * max(dot(N, SUN), 0.));
    col = mix(col, metal, max(bar, slab) * wall);
    col *= 1. - uDim * .22 * (1. - wake);
    gl_FragColor = vec4(inAir(col, P, uShare), 1.);
    return;
  }

  // ---- what it is made of
  vec3 base, glow = vec3(0.);
  float bump = 1., sheen = .09, soil = 1.;
  if (finish == 4.) {
    // stone in big panels, its veins running level
    vec3 a = texture2D(uMat, uv * vec2(.045, .55) + .17).rgb, b = texture2D(uMat, uv / 2.9 + .4).rgb;
    float vein = a.r * .65 + a.b * .35;
    vec2 pn = uv / vec2(2.4, 1.2) + vec2(.5 * mod(floor(uv.y / 1.2), 2.), 0.);
    float joint = max(mark(near0(pn.x) * 2.4, .006, level > .5 ? fwidth(P.x) : fa), mark(near0(uv.y / 1.2) * 1.2, .006, level > .5 ? fwidth(P.z) : fv));
    float al = .62 * (.6 + .8 * vein) * (.88 + .24 * b.r) * (1. + (hash1(floor(pn) + work) - .5) * .16) * (1. - joint * .5);
    base = al * 1.12 * (work == 3. ? vec3(1., .84, .62) : vec3(1., .85, .63));
    bump = .35; sheen = .14; soil = .5;
  } else if (finish == 5.) {
    // timber slats, a dark gap between each two
    float c = (level > .5 ? P.x : along) / .145, fs = fwidth(c), id = hash1(vec2(floor(c), work));
    float grain = texture2D(uMat, vec2(c * .31, (level > .5 ? P.z : P.y) * .09)).r;
    float gap = smoothstep(0., .1, fract(c)) * smoothstep(1., .9, fract(c));
    gap = mix(gap, .86, smoothstep(.25, .9, fs));
    base = mix(vec3(.40, .245, .12), vec3(.60, .40, .22), id) * (.8 + .4 * grain) * mix(.2, 1., gap);
    if (level > .5 && N.y < 0.) {                              // small lamps set into a soffit
      vec2 l = work == 3. ? vec2(near0((P.x - 42.45) / 7.5) * 7.5, near0((P.z + 542.) / 3.5) * 3.5) : vec2(near0((P.x - 3.) / 3.2) * 3.2, near0(P.z / 6.2) * 6.2);
      float d = length(l), fl = fwidth(P.x) + fwidth(P.z);
      glow = vec3(1., .78, .5) * (smoothstep(.16 + fl, .16 - fl, d) * 5. * min(1., .3 / max(fl, 1e-4)) + .22 * exp(-d * d * .35));
    }
    bump = .15; sheen = .05; soil = .25;
  } else if (finish == 6.) {
    // weathering steel: rust in two tones, darker where the rain runs
    float m = fbm(uv * .8 + work), run = fbm(vec2(along * 1.9, P.y * .11 + 3.));
    base = mix(vec3(.25, .105, .055), vec3(.47, .225, .10), m);
    base = mix(base, vec3(.15, .075, .05), smoothstep(.42, .8, run) * .65 * wall);
    vec2 pn = uv / vec2(1.6, 3.2);
    base *= 1. - .5 * max(mark(near0(pn.x) * 1.6, .005, fa), mark(near0(pn.y) * 3.2, .005, fv)) * wall;
    base *= .85 + .3 * texture2D(uMat, uv / 2.2).r;
    bump = .5; sheen = .04; soil = .3;
  } else if (finish == 7.) {
    base = vec3(.115, .09, .07); bump = .1; sheen = .3; soil = 0.;
  } else if (finish == 8.) {
    // brick, laid in running bond; at a distance only its colour is left
    vec2 q = level > .5 ? P.xz : vec2(along, P.y);
    float row = floor(q.y / .085), bx = q.x / .25 + .5 * mod(row, 2.), fb = fwidth(q.x) + fwidth(q.y);
    float id = hash1(vec2(floor(bx), row)), keep = 1. - smoothstep(.02, .12, fb);
    float mortar = max(mark(near0(bx) * .25, .006, fb), mark(near0(q.y / .085) * .085, .006, fb));
    vec3 brick = mix(vec3(.47, .245, .155), vec3(.70, .43, .28), mix(.5, id, keep));
    brick *= .82 + .36 * texture2D(uMat, q / 2.6).r;
    brick *= .8 + .4 * fbm(q * vec2(.12, .5) + work);                // firings differ from one pallet to the next
    brick = mix(brick, brick * vec3(.66, .62, .6), step(fract(q.y / 3.4), .075) * wall);   // a course laid on end at every lift
    base = mix(brick, vec3(.66, .60, .52), mortar * .8);
    bump = .5; sheen = .03; soil = .7;
  } else if (finish == 10.) {
    // clipped planting on the terraces
    float f = fbm(uv * 2.3 + work), f2 = vnoise(uv * 23.), f3 = vnoise(uv * 67. + 5.);
    base = mix(vec3(.05, .085, .035), vec3(.21, .27, .10), f * .55 + f2 * .45) * (.5 + 1. * f3);
    base = mix(base, vec3(.33, .30, .42) * (.6 + .8 * f3), smoothstep(.6, .72, vnoise(uv * .9 + 40.)) * smoothstep(.55, .7, f2) * .8);     // lavender, here and there
    bump = 0.; sheen = 0.; soil = 0.;
  } else {
    // concrete: a photograph at two sizes, so that it never repeats in view
    float boards = (1. - step(.5, finish)) * wall, panels = (step(.5, finish) * (1. - step(1.5, finish)) + step(8.5, finish)) * wall;
    vec3 fineT = texture2D(uMat, uv / mix(3.1, 2.2, boards)).rgb;
    vec3 wideT = texture2D(uMat, uv / 43. + .31).rgb;
    float tone = mix(fineT.r, fineT.g, boards);
    tone = .5 + (tone - .5) * mix(1.15, 1.35, boards);
    float cloud = wideT.b * .6 + wideT.r * .4;
    float albedo = .52 * (.64 + .72 * tone) * (.84 + .32 * cloud);
    // how it was poured: lifts three metres tall; on the smooth walls, panels with their tie holes
    const float lift = 3., bay = 5.4;
    float row = floor(P.y / lift), fy = P.y / lift - row, col_ = floor(along / bay), fx = along / bay - col_;
    float pour = hash1(vec2(row * 7.3 + work * 3.1, col_ * panels * 5.7 + 2.));
    albedo *= 1. + wall * (pour - .5) * mix(.11, .055, panels);
    float joint = mark((fy < .5 ? fy : fy - 1.) * lift, .011, fv);
    joint = max(joint, panels * mark((fx < .5 ? fx : fx - 1.) * bay, .009, fa));
    vec2 hole = vec2(fract(fx * 3.) - .5, fract(fy * 2.) - .5) * vec2(bay / 3., lift / 2.);
    float tie = panels * mark(length(hole), .042, fa + fv);
    albedo *= 1. - wall * (joint * .34 + tie * .5);
    base = albedo * vec3(1., .972, .93);
    if (finish == 9.) { base = base * 1.42 + .03; soil = .45; }  // white concrete
    bump = boards > .5 ? 1. : .8;
  }

  // ---- weather: rain streaks hanging down the walls, and a tide line where they stand in the water
  float streak = smoothstep(.5, .82, fbm(vec2(along * .5, P.y * .03 + work)));
  base *= 1. - wall * streak * .2 * soil;
  float wet = wall * smoothstep(1.7 + 1.5 * vnoise(vec2(along * .35, work)), .05, P.y);
  base *= mix(vec3(1.), vec3(.6, .62, .58), wet * .75 * min(1., soil + .4));

  // ---- light
  base *= .86 + .14 * lb.b;                                  // corners keep their dirt
  float boards_ = (1. - step(.5, finish)) * wall;
  vec3 nt = texture2D(uNor, uv / mix(3.1, 2.2, boards_)).rgb - .5;
  vec3 n = normalize(N - (T * nt.r * (1. - boards_) + B * mix(nt.g, nt.b * 1.6, boards_)) * mix(1.3, .45, level) * bump);
  float ndl = max(dot(n, SUN), 0.) * smoothstep(-.02, .1, dot(N, SUN));
  vec3 light = la * clamp(.9 + .25 * (dot(n, N) - .97) * 30., .6, 1.15) + DIRECT * lb.r * ndl;
  // sunlight thrown back up by the water, moving as the water moves
  vec3 up = vec3(SUN.x, -SUN.y, SUN.z);
  vec2 q = uv * .55 + vec2(vnoise(uv * .21 + uTime * .05), vnoise(uv * .21 + 7. - uTime * .04)) * 1.6;
  float r1 = 1. - abs(2. * vnoise(q + uTime * vec2(.21, .13)) - 1.), r2 = 1. - abs(2. * vnoise(q * 1.7 - uTime * vec2(.17, .12) + 9.) - 1.);
  float rip = pow(r1 * r2, 3.);
  light += DIRECT * lb.g * max(dot(n, up), 0.) * (.18 + 1.45 * rip);
  col = base * light + glow;
  col += skyL(reflect(-V, n)) * pow(1. - max(dot(N, V), 0.), 5.) * sheen * lb.b;

  col *= (1. - uDim * .22) * (1. + wake * .34);
  col += base * DIRECT * wake * .05;

  gl_FragColor = vec4(inAir(col, P, uShare), 1.);
}`;

// ---------------------------------------------------------------- sky (drawn first, behind everything)
export const skyVert = /* glsl */ `
uniform mat4 uUnproject; uniform float uMirror;
varying vec3 vDir;
void main(){
  vec4 a = uUnproject * vec4(position.xy, 1., 1.); vec4 b = uUnproject * vec4(position.xy, -1., 1.);
  vDir = a.xyz / a.w - b.xyz / b.w;
  gl_Position = vec4(position.xy, 1., 1.);
}`;
export const skyFrag = /* glsl */ `
${COMMON}
uniform float uMirror;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir); if (uMirror > .5) d.y = -d.y;
  vec3 col = skyL(d);
  float mu = dot(d, SUN);
  col += vec3(1., .86, .66) * (smoothstep(.99955, .99992, mu) * 5. + pow(max(mu, 0.), 900.) * 1.6);   // the sun itself, soft in the haze
  // far hills, two ranges deep
  float az = atan(d.x, -d.z);
  float r1 = .010 + .020 * fbm(vec2(az * 5. + 2., 1.)), r2 = .004 + .034 * fbm(vec2(az * 3.1 + 9., 4.)) * smoothstep(.3, 1.2, abs(az + .3));
  vec3 air = airGlow() + airSun(d);
  col = mix(col, air * vec3(.83, .86, .93), smoothstep(.0012, -.0004, d.y - r1) * .42 * uFog);
  col = mix(col, air * vec3(.74, .78, .88), smoothstep(.0012, -.0004, d.y - r2) * .5 * uFog);
  gl_FragColor = vec4(col, 1.);
}`;

// ---------------------------------------------------------------- water
export const waterVert = /* glsl */ `
varying vec3 vP;
void main(){ vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
export const waterFrag = /* glsl */ `
${COMMON}
uniform sampler2D uMirrorTex, uShadow;
uniform mat4 uShadowM;
uniform vec2 uRes;
uniform float uShare, uDim, uPaper;
varying vec3 vP;
float wave(vec2 q){
  return vnoise(q * 1.1 + uTime * vec2(.19, .12)) * .5 + vnoise(q * 3.1 - uTime * vec2(.16, .23)) * .32 + vnoise(q * 8.3 + uTime * vec2(.31, -.2)) * .18;
}
float shade(vec3 p){
  vec4 q = uShadowM * vec4(p, 1.); vec3 s = q.xyz * .5 + .5;
  if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1.) return 1.;
  // eight samples on a small disc, turned by a different angle at every pixel: the map's steps become a soft edge
  float a = hash1(gl_FragCoord.xy * .37) * 6.2832, lit = 0.;
  for (int i = 0; i < 8; i++) {
    float r = sqrt((float(i) + .5) / 8.) * 3.4 / 4096., t = a + float(i) * 2.39996;
    lit += step(s.z - .00004, texture2D(uShadow, s.xy + vec2(cos(t), sin(t)) * r).r);
  }
  return lit / 8.;
}
void main(){
  vec3 P = vP, V = normalize(uEye - P);
  float dist = distance(uEye, P);
  const float e = .12;
  float h = wave(P.xz), hx = wave(P.xz + vec2(e, 0.)), hz = wave(P.xz + vec2(0., e));
  vec2 slope = vec2(hx - h, hz - h) / e;
  float calm = 1. / (1. + dist * .012);                       // far ripples are smaller than a pixel: they only blur
  vec3 n = normalize(vec3(-slope.x * .03 * calm, 1., -slope.y * .03 * calm));
  float fres = .02 + .98 * pow(1. - max(dot(n, V), 0.), 5.);

  vec2 st = gl_FragCoord.xy / uRes;
  vec2 bend = slope * vec2(.003, .011) * (.25 + .75 * calm);
  vec3 refl = texture2D(uMirrorTex, st + bend).rgb * .55 + texture2D(uMirrorTex, st + bend * vec2(1., 2.6) + vec2(0., .002)).rgb * .25 + texture2D(uMirrorTex, st + bend * vec2(1., -1.4)).rgb * .2;

  float sun = shade(P);
  vec3 floor_ = BASIN * 1.55 * (HORIZON * .62 + DIRECT * SUN.y * sun * 1.5);
  floor_ *= .93 + .14 * fbm(P.xz * .021);
  vec3 col = mix(floor_, refl, fres);
  col = mix(col, vec3(.60, .565, .52) * (.62 + .38 * sun), uPaper);          // from above, a drawing: pale ground, shadows as hatching
  // the sun's path on the water
  vec3 n2 = normalize(vec3(-slope.x * .11, 1., -slope.y * .11));
  float glit = pow(max(dot(reflect(-V, n2), SUN), 0.), 900.);
  col += vec3(1., .8, .56) * glit * 7. * sun * (1. - uPaper);
  col *= 1. - uDim * .16;
  gl_FragColor = vec4(inAir(col, P, uShare), 1.);
}`;

// ---------------------------------------------------------------- the wordmark, standing far behind the gate
export const wordVert = /* glsl */ `
uniform float uMirror;
varying vec2 vUv; varying vec3 vP;
void main(){ vUv = uv; vP = (modelMatrix * vec4(position, 1.)).xyz; vec3 p = vP; if (uMirror > .5) p.y = -p.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
export const wordFrag = /* glsl */ `
${COMMON}
uniform sampler2D uWord; uniform float uShow, uGateZ, uShare; uniform vec3 uTone;
varying vec2 vUv; varying vec3 vP;
void main(){
  float a = texture2D(uWord, vUv).r * uShow;
  if (a < .004) discard;
  // The letters take the tone the gate has from here, as if they stood beside it: one of them does.
  vec3 v = normalize(vP - uEye);
  vec3 at = uEye + v * ((uGateZ - uEye.z) / v.z);
  float t = exp(-thickness(uEye, at));
  // (when the shafts pass runs it adds the sunlit air of the whole sight line, the letters being no solid: take back what lies behind them)
  vec3 col = uTone * t + airGlow() * (1. - t) + airSun(v) * (uShare * (1. - t) - (1. - uShare) * t);
  gl_FragColor = vec4(max(col, 0.), a);
}`;

// ---------------------------------------------------------------- the men who give the scale
export const manVert = /* glsl */ `
uniform float uMirror;
varying vec2 vUv; varying vec3 vP;
void main(){ vUv = uv; vP = (modelMatrix * vec4(position, 1.)).xyz; vec3 p = vP; if (uMirror > .5) p.y = -p.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
export const manFrag = /* glsl */ `
${COMMON}
uniform sampler2D uMan; uniform float uShare, uLit;
varying vec2 vUv; varying vec3 vP;
void main(){
  vec4 t = texture2D(uMan, vUv);
  if (t.a < .5) discard;
  float near = distance(uEye, vP);                             // nobody stands in the lens: he is gone before you reach him
  if (near < 26. && hash1(gl_FragCoord.xy) > smoothstep(11., 26., near)) discard;
  vec3 c = t.rgb * t.rgb;
  vec3 col = c * (HORIZON * .55 + DIRECT * .3 * uLit);
  gl_FragColor = vec4(inAir(col, vP, uShare), 1.);
}`;

// ---------------------------------------------------------------- depth only (shadow maps and the shafts' picture of the scene)
export const depthVert = /* glsl */ `void main(){ gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
export const depthFrag = /* glsl */ `void main(){ gl_FragColor = vec4(1.); }`;

// ---------------------------------------------------------------- shafts: how much of the sunlit air along each sight line is really in the sun
export const quadVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
export const shaftFrag = /* glsl */ `
${COMMON}
uniform sampler2D uDepth, uShadow, uNear;
uniform mat4 uUnproject, uShadowM, uNearM;
uniform vec2 uRes;
varying vec2 vUv;
float lit(vec3 p){
  vec4 a = uNearM * vec4(p, 1.); vec3 s = a.xyz * .5 + .5;
  if (s.x > .01 && s.x < .99 && s.y > .01 && s.y < .99 && s.z < 1.) return step(s.z - .00003, texture2D(uNear, s.xy).r);
  a = uShadowM * vec4(p, 1.); s = a.xyz * .5 + .5;
  if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1.) return 1.;
  return step(s.z - .00004, texture2D(uShadow, s.xy).r);
}
void main(){
  float z = texture2D(uDepth, vUv).r;
  vec4 f = uUnproject * vec4(vUv * 2. - 1., z * 2. - 1., 1.); vec3 P = f.xyz / f.w;
  vec3 v = P - uEye; float far = length(v); v /= far;
  if (z > .99999) far = 6000.;
  if (v.y < 0.) far = min(far, uEye.y / -v.y);                 // the water stops the eye
  float reach = min(far, 520.);
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uTime * 7.);
  const int N = 18;
  float od = 0., seen = 1., sum = 0., t0 = 0.;
  for (int i = 0; i < N; i++) {
    float t1 = reach * pow((float(i) + 1.) / float(N), 1.7), t = mix(t0, t1, jit);
    vec3 p = uEye + v * t;
    float mist = .72 + .56 * vnoise(p.xz * .045 + vec2(uTime * .06, p.y * .09 - uTime * .02));
    od += haze(p.y) * (t1 - t0) * uFog * mist;
    float next = exp(-od);
    sum += (seen - next) * lit(p);
    seen = next; t0 = t1;
  }
  float end = far > 5000. ? 0. : exp(-thickness(uEye, uEye + v * far) - uVeil * 7. * smoothstep(-40., -110., P.z));
  sum += max(seen - end, 0.);                                  // beyond the reach of the march, call it sunlit
  gl_FragColor = vec4(airSun(v) * sum, 1.);
}`;

// ---------------------------------------------------------------- the finished frame: shafts added, film response, grain; and a work's photograph arriving over it
export const finalFrag = /* glsl */ `
uniform sampler2D uScene, uAir, uPhoto, uPhotoB;
uniform vec2 uRes, uAirRes, uCentre;
uniform vec4 uWindow;          // the part of the photograph that the screen shows: offset xy, scale zw
uniform float uTime, uShafts, uReveal, uSwap, uExposure, uGrain, uFade, uPush;
uniform vec2 uLean;
varying vec2 vUv;
float hash1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), f.x), mix(hash1(i + vec2(0., 1.)), hash1(i + vec2(1., 1.)), f.x), f.y); }
vec3 film(vec3 x){
  x *= uExposure;
  x = 1. - exp(-x * 1.25);                                     // a long, soft shoulder
  x = mix(x, x * x * (3. - 2. * x), .38);                     // and some contrast back in the middle
  return pow(x, vec3(1. / 2.2));
}
void main(){
  vec3 hdr = texture2D(uScene, vUv).rgb;
  if (uShafts > 0.) {
    vec2 px = 1. / uAirRes;
    vec3 a = texture2D(uAir, vUv).rgb * .28 + (texture2D(uAir, vUv + px * vec2(1.3, .5)).rgb + texture2D(uAir, vUv + px * vec2(-.5, 1.3)).rgb
      + texture2D(uAir, vUv + px * vec2(-1.3, -.5)).rgb + texture2D(uAir, vUv + px * vec2(.5, -1.3)).rgb) * .18;
    hdr += a * uShafts;
  }
  vec3 col = film(hdr);
  if (uReveal > 0.) {
    // once it has arrived the photograph drifts closer, slowly, about the work; and leans a little with the hand
    vec2 hold = clamp(uCentre, .3, .7);
    vec2 pu = uWindow.xy + (hold + (vUv - hold) * (1. - uPush) + uLean * uPush * .25) * uWindow.zw;
    vec3 ph = texture2D(uPhoto, pu).rgb;
    if (uSwap > 0.) {                                         // another view of the same work slides across
      float edge = smoothstep(uSwap * 1.25 - .25, uSwap * 1.25, vUv.x + (vnoise(vUv * vec2(3., 40.)) - .5) * .05);
      ph = mix(texture2D(uPhotoB, pu).rgb, ph, edge);
    }
    // The place arrives around the work: outwards from where it stands.
    vec2 d = (vUv - uCentre) * vec2(uRes.x / uRes.y, 1.);
    float r = length(d) / 1.9 + (vnoise(vUv * 5. + 3.) - .5) * .16 + (vnoise(vUv * 23.) - .5) * .05;
    float k = smoothstep(uReveal * 1.45 - .3, uReveal * 1.45, r);
    col = mix(ph, col, k);
    col += vec3(1., .93, .82) * (1. - abs(k * 2. - 1.)) * .1 * (1. - uReveal);
  }
  float g = hash1(gl_FragCoord.xy + fract(uTime) * vec2(71., 113.)) - .5;
  col += g * uGrain * (1. - .5 * dot(col, vec3(.33)));
  vec2 c = vUv - .5; col *= 1. - dot(c, c) * .22;
  gl_FragColor = vec4(col * uFade, 1.);
}`;
