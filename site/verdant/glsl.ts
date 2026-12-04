/* Every program is one full-screen triangle; positions are in CSS pixels from the top left. */
const COMMON = /* glsl */ `
in vec2 uv; out vec4 o;
uniform vec2 uRes; uniform float uDpr, uTime;
uniform sampler2D uNoise;
vec2 px(){ return vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr; }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ return texture(uNoise, p / 256.).r; }
float fbm(vec2 p){ return .5 * vnoise(p) + .28 * vnoise(p * 2.03 + 17.) + .16 * vnoise(p * 4.1 + 41.) + .06 * vnoise(p * 8.3 + 7.); }
/* Picture coordinates for a picture of aspect ia filling a box of aspect ra, cropped, never stretched. */
vec2 cover(vec2 t, float ra, float ia){ return ra > ia ? vec2(t.x, .5 + (t.y - .5) * ia / ra) : vec2(.5 + (t.x - .5) * ra / ia, t.y); }
float luma(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
const vec3 PAPER = vec3(.922, .906, .863), NIGHT = vec3(.067, .098, .075), INK = vec3(.09, .137, .11), SAGE = vec3(.765, .812, .682), RED = vec3(.851, .314, .169);
/* The ground surveyed: contour lines of a made-up hill, plotted from the lowest line up to p. */
vec3 contours(vec2 p, vec3 base, vec3 line, float amt, float plot){
  if (amt <= 0.) return base;
  vec2 q = p / 7.5 + vec2(31., 12.);
  float h = fbm(q * .055) * .8 + fbm(q * .14 + 9.) * .2;
  float n = h * 34., f = fract(n), dist = min(f, 1. - f), w = fwidth(n);
  float major = step(mod(floor(n + .5), 5.), .5);
  float l = 1. - smoothstep(0., w * mix(1., 1.7, major), dist);
  float hn = clamp((h - .3) / .45, 0., 1.), shown = smoothstep(plot, plot - .02, hn);
  return mix(base, line, l * amt * shown * mix(.3, .55, major));
}
`;

/** The page under everything: paper or night, and the survey. */
export const BG = COMMON + /* glsl */ `
uniform float uPaper, uCon, uConP;
void main(){
  vec2 p = px();
  vec3 base = mix(NIGHT, PAPER, uPaper);
  float g = hash(floor(p * 1.) + .5) - .5; base += g * mix(.012, .022, uPaper);
  vec3 line = mix(SAGE * .9, INK * 1.4, uPaper);
  o = vec4(contours(p, base, line, uCon, uConP), 1.);
}`;

/** Stillwater Court: three ages of one garden, the drawing it started as, a lens, rain, and trees planted by hand. */
export const GARDEN = COMMON + /* glsl */ `
uniform vec4 uR;                 // where the picture is, in px
uniform sampler2D uA, uB, uC, uS, uAge;   // planting day, year 6, year 25, the sketch, when each pixel grows up
uniform float uAspect, uAgeT, uDraw, uInk, uRain, uWet, uShade, uDim, uAlpha;
uniform vec4 uLens;              // x, y, radius, amount
uniform vec4 uQuiet;             // a box where the sketch fades to paper, for words
uniform vec4 uPlants[14]; uniform float uNP;
vec3 photo(vec2 t, vec2 d){
  float g = texture(uAge, t).r;
  vec3 a = texture(uA, t).rgb, b = texture(uB, t + d * .6).rgb, c = texture(uC, t + d).rgb;
  float k1 = smoothstep(g - .08, g + .08, clamp(uAgeT, 0., 1.) * 1.16 - .08);
  float k2 = smoothstep(g - .08, g + .08, clamp(uAgeT - 1., 0., 1.) * 1.16 - .08);
  return mix(mix(a, b, k1), c, k2);
}
void main(){
  vec2 p = px(), t0 = (p - uR.xy) / uR.zw;
  if (t0.x < 0. || t0.y < 0. || t0.x > 1. || t0.y > 1.) { o = vec4(0); return; }
  vec2 t = cover(t0, uR.z / uR.w, uAspect);
  /* a little life: leaves stir up top, the pool shivers below, more of both in rain */
  float canopy = smoothstep(.62, .2, t.y);
  vec2 d = (vec2(vnoise(t * 900. + uTime * vec2(9., 3.)), vnoise(t * 900. + 50. - uTime * vec2(4., 8.))) - .5) * .0016 * canopy;
  float pool = step(.535, t.y) * step(mix(.452, .23, (t.y - .535) / .465), t.x) * step(t.x, mix(.558, .892, (t.y - .535) / .465));
  float rip = 0.;
  if (pool > 0. && uRain > .01) {
    vec2 c = vec2(t.x * 60., t.y * 140.); vec2 id = floor(c); float ph = fract(uTime * .9 + hash(id) * 7.);
    float r = length(fract(c) - .5 - (vec2(hash(id + 3.), hash(id + 7.)) - .5) * .4);
    rip = sin((r - ph * .45) * 60.) * smoothstep(.45, .0, r) * (1. - ph) * step(ph * .45, r + .05) * uRain;
  }
  d += pool * (vec2(0., vnoise(t * vec2(80., 400.) + uTime * 2.) - .5) * .0012 + rip * vec2(.0, .0025));
  vec3 ph = photo(t, d);
  /* morning: light breathing in the mist */
  float mist = fbm(t * vec2(5., 9.) + vec2(uTime * .03, 0.)) * smoothstep(.75, .3, t.y) * smoothstep(.05, .35, t.y);
  ph += vec3(1., .96, .86) * mist * .06 * (1. - uWet);
  /* the drawing, on its own paper */
  vec3 sk = texture(uS, t).rgb;
  float plot = 1.;
  if (uInk < 1.) { float f = luma(sk) * .62 + fbm(t * 7.) * .26 + fbm(t * 260.) * .12; plot = smoothstep(f - .015, f + .015, uInk * 1.05); }
  sk = mix(PAPER, sk, plot);
  if (uQuiet.z > 0.) { vec2 qc = uQuiet.xy + uQuiet.zw * .5, qd = (p - qc) / (uQuiet.zw * .5 + 150.); sk = mix(sk, PAPER, smoothstep(1., .55, length(qd)) * .82); }
  /* the garden grows out of the drawing from the ground up */
  float gr = (1. - t.y) * .42 + texture(uAge, t).r * .3 + fbm(t * vec2(22., 16.)) * .2 + vnoise(t * 2000.) * .08;
  float front = (1. - uDraw) * 1.2 - .1, show = smoothstep(gr - .02, gr + .02, front);
  float rim = exp(-pow((front - gr) / .004, 2.)) * step(.002, uDraw) * step(uDraw, .998) * .45;
  /* the lens: under the hand, the drawing that came first */
  float lr = uLens.z * (1. + (fbm((p - uLens.xy) * .03 + uTime * .2) - .5) * .25);
  float ld = length(p - uLens.xy), lens = smoothstep(lr + 1.5, lr - 1.5, ld) * uLens.w;
  float ring = smoothstep(2.2, 0., abs(ld - lr)) * uLens.w;
  /* trees planted by hand: a plan symbol in ink, and inside it the grown garden */
  float plant = 0., stroke = 0.;
  for (int i = 0; i < 14; i++) {
    if (float(i) >= uNP) break;
    vec4 P = uPlants[i]; vec2 q = p - P.xy; float a = atan(q.y, q.x);
    float r = P.z * (1. + .035 * abs(sin(a * 7. + P.w * 3.)) + .04 * (vnoise(vec2(a * 9. + P.w * 40., P.w * 40.)) - .5));
    float l = length(q); plant = max(plant, smoothstep(r + 1., r - 1., l) * step(1., P.z));
    stroke = max(stroke, smoothstep(1.6, 0., abs(l - r)) * smoothstep(0., 8., P.z));
    stroke = max(stroke, smoothstep(2.5, 1.2, l) * step(1., P.z));
  }
  float g = clamp(show * (1. - lens) + plant, 0., 1.);
  vec3 col = mix(sk, ph, g);
  col = mix(col, INK, max(rim * .85, max(ring * .7, stroke * .85)));
  /* rain: darker, wetter, streaked */
  col *= 1. - uWet * .22 * (1. - g * 0.) ;
  if (uRain > .01) {
    vec2 r = vec2(p.x + p.y * .12, p.y); vec2 cell = vec2(floor(r.x / 7.), 0.);
    float sp = 900. + hash(cell) * 500., off = hash(cell + 1.) * 1000.;
    float y = fract((r.y + uTime * sp + off) / 260.); float streak = smoothstep(.0, .02, y) * smoothstep(.12, .02, y) * step(.6, hash(cell + floor((r.y + uTime * sp + off) / 260.)));
    float xw = smoothstep(.6, 0., abs(fract(r.x / 7.) - .5) * 7.);
    col = mix(col, vec3(.85, .9, .92), streak * xw * .28 * uRain * g);
  }
  /* quiet zone behind the headline */
  float sh = uShade * smoothstep(.35, 1., t0.y) * (.55 + .45 * smoothstep(.75, .0, t0.x));
  col *= 1. - sh * .62; col *= 1. - uDim;
  col += (hash(p + fract(uTime)) - .5) * .012;
  o = vec4(col * uAlpha, uAlpha) * mix(plot, 1., step(1., uInk));
}`;

/** Under the garden: the section drawing, the water it keeps, and a tank that fills. */
export const SECTION = COMMON + /* glsl */ `
uniform vec4 uR; uniform sampler2D uSec; uniform float uWater, uTank, uAspect; uniform vec4 uCist, uQuiet;
void main(){
  vec2 p = px(), t0 = (p - uR.xy) / uR.zw;
  if (t0.x < 0. || t0.y < 0. || t0.x > 1. || t0.y > 1.) { o = vec4(0); return; }
  vec2 t = cover(t0, uR.z / uR.w, uAspect);
  vec3 c = texture(uSec, t).rgb; float ink = 1. - smoothstep(.25, .85, luma(c));
  if (uQuiet.z > 0.) { vec2 qc = uQuiet.xy + uQuiet.zw * .5, qd = (p - qc) / (uQuiet.zw * .5 + 140.); c = mix(c, PAPER * 1.01, smoothstep(1., .5, length(qd)) * .78); }
  /* water goes down, faster along roots */
  float front = uWater * (1. + .3 * (fbm(vec2(t.x * 40., uTime * .2)) - .5)) + ink * .06 * uWater;
  float wet = smoothstep(front, front - .05, t.y) * step(.001, uWater);
  vec3 blue = vec3(.36, .55, .74);
  float edge = smoothstep(.05, 0., abs(t.y - front + .02)) * wet;
  c = mix(c, c * vec3(.84, .92, 1.02), wet * .7);
  c = mix(c, blue * .5, wet * ink * .38 + edge * .12);
  /* the cistern */
  vec2 q = (t - uCist.xy) / uCist.zw;
  if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) {
    float lvl = 1. - uTank + .006 * sin(q.x * 40. + uTime * 3.) * step(.01, uTank);
    float w = smoothstep(lvl - .004, lvl + .004, q.y) * step(.002, uTank);
    c = mix(c, c * blue * 1.35, w * .9);
    c = mix(c, vec3(.9, .96, 1.), smoothstep(.012, 0., abs(q.y - lvl)) * step(.002, uTank) * .7);
  }
  o = vec4(c, 1.);
}`;

/** Finished work: the photograph, and a sheet of tracing paper with the same place drawn on it. */
export const WORK = COMMON + /* glsl */ `
uniform vec4 uPR0, uPR1;        // photograph boxes
uniform vec4 uSR0, uSR1;        // sheets: centre and size
uniform float uRot0, uRot1, uA0, uA1, uIn0, uIn1;
uniform sampler2D uP0, uP1, uD0, uD1;
const float ASP = 1.5, MARG = 1.08;
vec4 layer(vec2 p, vec4 pr, vec4 sr, float rot, float a, float aIn, sampler2D P, sampler2D D, vec3 col){
  if (a <= 0.) return vec4(col, 0.);
  /* the photograph */
  vec2 t = (p - pr.xy) / pr.zw; float aa = 1. / max(pr.z, 1.);
  float inP = smoothstep(-aa, aa, min(min(t.x, t.y), min(1. - t.x, 1. - t.y)));
  vec2 pt = cover(t, pr.z / pr.w, ASP);
  vec3 ph = texture(P, pt).rgb;
  col = mix(col, ph, inP * a);
  /* the sheet: soft shadow, then paper that frosts what is under it, then ink */
  vec2 q = p - sr.xy; float cs = cos(rot), sn = sin(rot); q = vec2(cs * q.x + sn * q.y, -sn * q.x + cs * q.y);
  vec2 hs = sr.zw * .5; vec2 e = abs(q) - hs; float sd = length(max(e, 0.)) + min(max(e.x, e.y), 0.);
  float sh = (1. - smoothstep(-4., 26., sd)) * .38 * aIn;
  col *= 1. - sh * a;
  float inS = smoothstep(.8, -.8, sd) * aIn * a;
  if (inS > 0.) {
    vec3 under = mix(NIGHT, textureLod(P, pt, 4.6).rgb, inP);
    vec3 pap = mix(under, PAPER, .66) + (vnoise(p * .9) - .5) * .05;
    vec2 su = q / sr.zw + .5; vec2 du = (su - .5) * MARG + .5;
    float inD = step(0., du.x) * step(du.x, 1.) * step(0., du.y) * step(du.y, 1.);
    float dk = 1. - smoothstep(.18, .86, texture(D, du).r);
    pap = mix(pap, INK, dk * inD * .92);
    pap += smoothstep(1.5, 0., abs(sd + 1.)) * .05;
    col = mix(col, pap, inS);
  }
  return vec4(col, 1.);
}
void main(){
  vec2 p = px(); vec3 col = NIGHT + (hash(floor(p)) - .5) * .012;
  col = layer(p, uPR0, uSR0, uRot0, uA0, uIn0, uP0, uD0, col).rgb;
  col = layer(p, uPR1, uSR1, uRot1, uA1, uIn1, uP1, uD1, col).rgb;
  o = vec4(col, 1.);
}`;
