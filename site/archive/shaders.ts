// GLSL for THE ARCHIVE. One sun, let in through the cuts of one roof; stone that is a photograph cut into slabs.
import { DEPTH, DRUM, GLOW, OH, OW, PH, PLINTH, PW, ROOF_T, ROOF_Y, SHEET, SLAB_IN } from './forms';

const f = (n: number) => n.toFixed(4);

/** The cuts through the roof: a slot over each wall. */
export const CUTS = /* glsl */`
uniform vec4 uSlotC[5];          // centre x, z, inner and outer radius
uniform vec4 uSlotA[5];          // from and to, radians
/** Metres inside a cut (negative under solid slab). */
float cutDepth(vec2 xz){
  float d = -1e3;
  for (int i = 0; i < 5; i++){
    vec2 p = xz - uSlotC[i].xy; float r = length(p);
    float a = atan(p.y, p.x); a = mod(a - uSlotA[i].x + 0.5, 6.2831853) + uSlotA[i].x - 0.5;
    d = max(d, min(min(r - uSlotC[i].z, uSlotC[i].w - r), min(a - uSlotA[i].x, uSlotA[i].y - a) * r));
  }
  return d;
}
`;

export const COMMON = /* glsl */`
uniform vec3 uSun, uSunCol, uSkyZen, uSkyHor;
uniform mat4 uShadowMat;
uniform highp sampler2DShadow uShadow;
uniform sampler2D uShadowD;
uniform vec2 uShadowPx;          // one texel, and metres of depth per unit
uniform float uMirror, uTime, uFocus, uSkyGain, uGI, uPanel;
uniform vec3 uEnv, uHaze;        // what a polished thing shows of the hall round it, and the colour of its air
uniform vec2 uSunH;              // which way the sun lies, in plan
uniform vec2 uDrumC;
uniform vec4 uFog;               // density at the floor, falloff with height, sun glow, far cap
uniform vec3 uSlabC, uSlabX, uSlabY, uSlabN;   // the panel that has left its wall: centre, half axes, facing
uniform float uSlabOn;

const float PI = 3.14159265;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash22(vec2 p){ float n = hash21(p); return vec2(n, hash21(p + n + 17.13)); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
vec3 toLinear(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }
// a colour that is not a number would be spread into a block by the glow; it is written as black instead
vec3 sane(vec3 c){ return (c.r + c.g + c.b < 1e5) ? max(c, 0.) : vec3(0.); }

vec3 sky(vec3 d){
  float h = clamp(d.y, 0., 1.);
  vec3 c = mix(uSkyHor, uSkyZen, 1. - pow(1. - h, 3.2)) * uSkyGain;
  // thin high cloud, combed one way
  vec2 p = d.xz / (h + 0.22);
  float cl = fbm(vec2(p.x * 0.55 + p.y * 0.25, p.y * 1.5 - p.x * 0.3) + 4.3);
  cl = smoothstep(0.42, 0.8, cl) * smoothstep(0.03, 0.3, d.y);
  c *= 1. + 0.2 * cl;
  float s = max(dot(normalize(vec3(d.x, max(d.y, -0.02), d.z)), uSun), 0.);
  c += uSunCol * (pow(s, 5.) * 0.05 + pow(s, 40.) * 0.16 + pow(s, 900.) * 1.8) * (1. + cl);
  return c;
}
/** How strongly the drum glows where its outside faces a given way (unit, in plan). */
float drumGlow(vec2 outward){
  float k = clamp(0.5 + 0.5 * dot(outward, uSunH), 0., 1.);
  return ${f(GLOW.away)} + ${f(GLOW.toward - GLOW.away)} * pow(k, 2.4);
}
const vec3 TINT = vec3(${GLOW.tint.map(f).join(', ')});
/** The hall as a polished surface sees it: the floor below, the dim slab above, the glowing drum all round. */
vec3 room(vec3 d){
  float band = smoothstep(-0.02, 0.1, d.y) * smoothstep(0.7, 0.25, d.y);
  vec2 h = d.xz / max(length(d.xz), 1e-4);
  return uEnv * (1. - 0.38 * clamp(d.y, -1., 1.)) + TINT * drumGlow(h) * band * 0.5;
}

const vec2 PD[8] = vec2[8](vec2(-0.613, 0.617), vec2(0.170, -0.040), vec2(-0.299, -0.791), vec2(0.645, 0.493),
                           vec2(-0.651, -0.171), vec2(0.421, -0.840), vec2(-0.017, 0.781), vec2(0.914, -0.150));
/** How much of the sun's disc reaches a point. Sharp where the wall meets the floor, wide far from it. */
float sunShadow(vec3 P, vec3 N){
  vec4 s = uShadowMat * vec4(P + N * 0.3, 1.);
  if (s.x < 0. || s.y < 0. || s.x > 1. || s.y > 1. || s.z > 1.) return 1.;
  float a = ign(gl_FragCoord.xy) * 6.2831;
  mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a));
  float zb = 0., nb = 0.;
  for (int i = 0; i < 8; i += 2){
    float z = texture(uShadowD, s.xy + R * PD[i] * uShadowPx.x * 9.).r;
    if (z < s.z - 0.0008){ zb += z; nb += 1.; }
  }
  if (nb < 0.5) return 1.;
  float gap = (s.z - zb / nb) * uShadowPx.y;                 // metres from what casts the shadow
  float rad = clamp(gap * 0.012 / 0.11, 0.9, 11.) * uShadowPx.x;
  float sum = 0.;
  for (int i = 0; i < 8; i++) sum += texture(uShadow, vec3(s.xy + R * PD[i] * rad, s.z - 0.0007));
  return sum / 8.;
}
/** The shadow of the panel that is out of its wall. */
float slabShadow(vec3 P){
  if (uSlabOn < 0.01) return 1.;
  float dn = dot(uSun, uSlabN);
  float t = dot(uSlabC - P, uSlabN) / (abs(dn) < 1e-4 ? 1e-4 : dn);
  if (t < 0.15) return 1.;
  vec3 q = P + uSun * t - uSlabC;
  vec2 h = vec2(length(uSlabX), length(uSlabY));
  vec2 uv = vec2(dot(q, uSlabX) / h.x, dot(q, uSlabY) / h.y);
  float pen = 0.06 + t * 0.011;
  vec2 e = smoothstep(h + pen, h - pen, abs(uv));
  return 1. - e.x * e.y * uSlabOn * 0.92;
}
vec3 haze(vec3 col, vec3 P, vec3 eye){
  vec3 v = P - eye; float d = length(v); v /= d;
  float t = uFog.y * v.y * d;
  float f = uFog.x * exp(-uFog.y * max(eye.y, 0.)) * d * (abs(t) < 1e-3 ? 1. : (1. - exp(-t)) / t);
  f = min(1. - exp(-f), uFog.w);
  return mix(col, uHaze, f);
}
`;

// ------------------------------------------------------------------ stone, bronze, floor
export const ARCH_VERT = /* glsl */`
attribute vec4 aLocal; attribute vec3 aRecess; attribute vec3 aFace; attribute vec3 aGI;
uniform float uMirror;
varying vec3 vP, vN, vRec, vFace, vGI; varying vec4 vL;
void main(){
  vP = position; vN = normal; vL = aLocal; vRec = aRecess; vFace = aFace; vGI = aGI;
  gl_Position = projectionMatrix * viewMatrix * vec4(position.x, position.y * uMirror, position.z, 1.);
}`;

export const ARCH_FRAG = /* glsl */`
${COMMON}
${CUTS}
uniform float uCut;
uniform sampler2D uStone, uMirrorTex, uMirrorBlur, uMarks;
uniform vec3 uStoneAvg; uniform vec2 uRes;
uniform vec4 uShellA[5], uShellB[5];     // (cx, cz, R, T) and (a0, a1, H, tan lean), radians
uniform vec4 uShellC[5];                  // facet width at the foot, height up the slope
uniform vec4 uMarkAt[5];                  // floor numerals: x, z, turn, size
uniform vec4 uHot[2];                     // the bay under the hand (and the one it just left): shell, column, from and to up the slope
uniform float uHotK[2];
varying vec3 vP, vN, vRec, vFace, vGI; varying vec4 vL;

vec3 slabs(vec2 uv, vec2 size, float bond, float scale, out float joint, out float tone){
  vec2 g = uv / size; g.x += bond * mod(floor(g.y), 2.);
  vec2 id = floor(g), q = fract(g);
  vec2 r = hash22(id + 3.7);
  vec2 st = q * size / scale + r * 0.7;
  vec3 c = toLinear(textureGrad(uStone, st, dFdx(uv) / scale, dFdy(uv) / scale).rgb) / uStoneAvg;
  tone = 0.84 + 0.3 * hash21(id + 9.1);
  vec2 d = min(q, 1. - q) * size, aa = fwidth(uv) * 1.1;
  joint = 1. - min(smoothstep(0.009, 0.009 + aa.x, d.x), smoothstep(0.009, 0.009 + aa.y, d.y));
  joint *= 1. / (1. + 30. * max(aa.x, aa.y));
  return c;
}
vec3 bronze(vec3 N, vec3 V, float sun, vec2 grain){
  vec3 base = vec3(0.56, 0.37, 0.19);
  float brush = 0.82 + 0.36 * vnoise(vec2(grain.x * 2.5, grain.y * 190.));
  vec3 R = reflect(-V, N);
  float F = pow(clamp(1. - dot(N, V), 0., 1.), 5.);
  vec3 env = room(R) * (0.55 + 0.45 * smoothstep(-0.3, 0.4, R.y));
  vec3 c = base * brush * env * 1.35;
  c = mix(c, env, F * 0.55);
  c += base * uSunCol * sun * (pow(max(dot(R, uSun), 0.), 22.) * 0.9 + max(dot(N, uSun), 0.) * 0.12);
  return c;
}
void main(){
  int kind = int(vL.z + 0.5);
  if (uMirror < 0. && kind == 5) discard;
  vec3 eye = vec3(cameraPosition.x, cameraPosition.y * uMirror, cameraPosition.z);
  vec3 N = normalize(vN), V = normalize(eye - vP);
  if (!gl_FrontFacing) N = -N;
  float sun = 1., ao = 1., joint = 0., tone = 1., cope = 0., isDoor = 0., hot = 0., cover = 1., sheet = 0.;
  vec3 glowCol = vec3(0.);
  if (kind == 7){
    // the slab is one sheet; its cuts are opened here, with a soft edge the size of a pixel
    float d = cutDepth(vP.xz), w = fwidth(d) * 0.7 + 1e-4;
    cover = 1. - smoothstep(-w, w, d);
    if (cover < uCut) discard;
  }
  vec3 albedo = vec3(0.60, 0.515, 0.42), col;
  vec3 shadowAt = vP, shadowN = N;

  if (kind == 3 || kind == 4){
    // inside a niche: the sun has to come in through the opening
    vec3 n = normalize(vFace), t = normalize(vec3(n.z, 0., -n.x)), s = cross(n, t);
    vec3 sl = vec3(dot(uSun, t), dot(uSun, s), dot(uSun, n));
    if (sl.z > 0.02){
      float tau = vRec.z / sl.z; vec2 c = vRec.xy + sl.xy * tau; float pen = 0.015 + tau * 0.01;
      sun = smoothstep(${f(OW / 2)} + pen, ${f(OW / 2)} - pen, abs(c.x)) * smoothstep(${f(OH / 2)} + pen, ${f(OH / 2)} - pen, abs(c.y));
      shadowAt = vP + uSun * tau; shadowN = n;
    } else sun = 0.;
    vec2 edge = vec2(${f(OW / 2)}, ${f(OH / 2)}) - abs(vRec.xy);
    ao = kind == 4 ? clamp(0.42 + 0.58 * min(edge.x, edge.y) / ${f(DEPTH * 1.3)}, 0.42, 1.) : mix(1., 0.5, vRec.z / ${f(DEPTH)});
  }
  if (kind == 0 || kind == 3 || kind == 4){
    // the bay under the hand: its lamps come up, on the stone and in the bronze round each panel
    int si = int(vL.w + 0.5);
    vec2 pc = vP.xz - uShellA[si].xy;
    float ang = atan(pc.y, pc.x); ang += ang < uShellB[si].x - 0.02 ? 6.2831853 : 0.;
    float colF = (ang - uShellB[si].x) / (uShellC[si].x / uShellA[si].z);
    float up = vP.y * sqrt(1. + uShellB[si].w * uShellB[si].w);
    for (int i = 0; i < 2; i++){
      if (uHotK[i] > 0.002 && abs(vL.w - uHot[i].x) < 0.5)
        hot += uHotK[i] * smoothstep(0.52, 0.48, abs(colF - uHot[i].y - 0.5)) * smoothstep(uHot[i].z - 1.9, uHot[i].z - 0.4, up) * smoothstep(uHot[i].w + 1.9, uHot[i].w + 0.4, up);
    }
  }
  if (dot(N, uSun) > 0. && sun > 0.) sun *= sunShadow(shadowAt, shadowN);
  sun *= slabShadow(vP);
  float ndl = max(dot(N, uSun), 0.);

  if (kind == 0){
    vec3 c;
    if (vL.y < ${f(PLINTH - 0.95)}) { c = slabs(vL.xy + vec2(0., 0.4), vec2(4.6, ${f(PLINTH - 0.95)} + 0.4), 0., 11., joint, tone); albedo *= 0.86; tone = mix(1., tone, 0.5); }
    else c = slabs(vL.xy - vec2(0., ${f(PLINTH)}), vec2(3.3, 1.567), 0.5, 8., joint, tone);
    albedo *= mix(vec3(1.), c, 0.85) * tone;
    vec4 sc = uShellC[int(vL.w + 0.5)];
    // rain has run down the stone for years: faint streaks, darker under each sill
    float streak = fbm(vec2(vL.x * 1.7, vL.y * 0.07)) * 0.6 + fbm(vec2(vL.x * 0.35, vL.y * 0.02 + 3.)) * 0.4;
    albedo *= 0.9 + 0.2 * streak;
    // a door for people in each bay of the plinth, and a bronze coping along the top
    float fx = mod(vL.x, sc.x) - sc.x * 0.5, w1 = fwidth(vL.x);
    float door = (1. - smoothstep(0.62, 0.62 + w1, abs(fx))) * (1. - smoothstep(2.5, 2.5 + fwidth(vL.y), vL.y));
    albedo = mix(albedo, vec3(0.035, 0.03, 0.028), door);
    isDoor = door;
    cope = smoothstep(sc.y - 0.55, sc.y - 0.55 + fwidth(vL.y), vL.y);
    float gap = smoothstep(${f(PLINTH - 0.95)}, ${f(PLINTH - 0.93)}, vL.y) * smoothstep(${f(PLINTH - 0.8)}, ${f(PLINTH - 0.82)}, vL.y);   // a shadow gap over the plinth
    albedo *= 1. - 0.75 * gap;
    ao *= 1. - 0.3 * exp(-vL.y / 2.2);
  } else if (kind == 1){
    vec3 c = slabs(vL.xy, vec2(5.2, 1.3), 0.5, 10., joint, tone);
    albedo *= mix(vec3(1.), c, 0.85) * tone * 0.97;
    float streak = fbm(vec2(vL.x * 1.7, vL.y * 0.07)) * 0.6 + fbm(vec2(vL.x * 0.35, vL.y * 0.02 + 3.)) * 0.4;
    albedo *= 0.9 + 0.2 * streak;
    cope = smoothstep(uShellC[int(vL.w + 0.5)].y - 0.55, uShellC[int(vL.w + 0.5)].y - 0.55 + fwidth(vL.y), vL.y);
    ao *= 1. - 0.3 * exp(-vL.y / 2.2);
  } else if (kind == 2){
    cope = step(0.5, abs(N.y));
    albedo *= 1.02 * mix(vec3(1.), toLinear(textureGrad(uStone, vL.xy / 8., dFdx(vL.xy) / 8., dFdy(vL.xy) / 8.).rgb) / uStoneAvg, 0.7);
  } else if (kind == 4){
    albedo = vec3(0.16, 0.14, 0.125) * (0.9 + 0.2 * fbm(vRec.xy * 3.));
  } else if (kind == 6){
    // the drum: a frame of stone, a pier to every sheet and a heavier one to every bay, over a plinth with doors for people
    float bay = ${f(DRUM.R * SHEET.bay * Math.PI / 180)}, pw = bay / ${f(SHEET.per)};
    vec2 aa = fwidth(vL.xy);
    vec3 c = slabs(vL.xy, vec2(pw, 2.), 0.5, 13., joint, tone);
    albedo *= mix(vec3(1.), c, 0.85) * mix(1., tone, 0.7) * 0.96;
    float fx = mod(vL.x, bay) - bay * 0.5;
    float door = (1. - smoothstep(0.7, 0.7 + aa.x, abs(fx))) * (1. - smoothstep(2.6, 2.6 + aa.y, vL.y));
    albedo = mix(albedo, vec3(0.035, 0.03, 0.028), door);
    isDoor = door;
    ao *= (1. - 0.3 * exp(-vL.y / 2.2)) * (1. - 0.25 * exp(-(${f(ROOF_Y)} - vL.y) / 3.));
    if (vL.y > ${f(SHEET.plinth)} - 0.5){
      vec2 g = vec2(vL.x / pw, vL.y / ${f(SHEET.course)}), id = floor(g), q = fract(g);
      vec2 dd = min(q, 1. - q) * vec2(pw, ${f(SHEET.course)});                       // metres to the edge of the sheet
      float heavy = step(abs(mod(id.x + (q.x > 0.5 ? 1. : 0.), ${f(SHEET.per)})), 0.5);  // the pier at the edge of a bay
      float bar = ${f(SHEET.bar)} + 0.34 * heavy;
      sheet = smoothstep(bar, bar + aa.x, dd.x) * smoothstep(${f(SHEET.rail)}, ${f(SHEET.rail)} + aa.y, dd.y);
      // how thick the stone is, sheet by sheet, cloud by cloud and vein by vein: thin lets the day through pale, thick lets it through amber
      vec2 r2 = hash22(id + 11.3), m2 = q * vec2(pw, ${f(SHEET.course)});
      float far = 1. / (1. + 2.5 * max(aa.x, aa.y));
      float cloud = fbm(m2 * 0.2 + r2 * 40.);
      vec2 wp = m2 * vec2(0.34, 0.2) + r2 * 23. + 1.7 * vec2(fbm(m2 * 0.16 + r2.yx * 9.), fbm(m2 * 0.16 + r2 * 5. + 4.));
      float vein = pow(1. - abs(2. * fbm(wp) - 1.), 7.) * far;
      float grain = dot(toLinear(textureGrad(uStone, (m2.yx + r2 * 40.) / 6., dFdx(vL.yx) / 6., dFdy(vL.yx) / 6.).rgb) / uStoneAvg, vec3(0.33)) - 1.;
      float thick = 0.3 + 1.5 * cloud + 2.6 * vein - 1.1 * grain * far + 0.9 * (r2.x - 0.5);
      vec3 through = exp(-vec3(0.07, 0.24, 0.52) * max(thick, 0.05));
      float shade = mix(0.7, 1., smoothstep(0., 1.5, min(dd.x - bar, dd.y - ${f(SHEET.rail)})));   // the frame shades the rim of each sheet
      vec2 outward = -N.xz / max(length(N.xz), 1e-4);
      glowCol = through * drumGlow(outward) * shade * 0.56;
    }
  } else if (kind == 7){
    vec3 c = slabs(vL.xy, vec2(9.6), 0., 16., joint, tone);
    albedo *= mix(vec3(1.), c, 0.45) * mix(1., tone, 0.16) * 0.8;
    joint *= 0.8;
  } else if (kind == 8){
    albedo *= 1.03 * mix(vec3(1.), toLinear(textureGrad(uStone, vL.xy / 9., dFdx(vL.xy) / 9., dFdy(vL.xy) / 9.).rgb) / uStoneAvg, 0.6);
    ao *= 0.8 + 0.2 * clamp(vL.y / ${f(ROOF_T)}, 0., 1.);
  }

  if (kind == 3){
    col = bronze(N, V, sun, vec2(vL.x * 3., vRec.z)) * ao;
    col += vGI * uGI * 0.08 + vec3(1.0, 0.66, 0.32) * hot * 2.6;
  } else if (kind == 5){
    // the floor: honed paving, one bronze line in front of each wall, the years set into the stone
    vec2 xz = vP.xz;
    vec3 c = slabs(xz, vec2(3.6), 0., 13., joint, tone);
    float far = smoothstep(1.6, 0.3, max(fwidth(xz.x), fwidth(xz.y)));        // from the air the slabs are too small to tell apart
    tone = mix(1., tone, far);
    albedo = vec3(0.50, 0.435, 0.36) * mix(vec3(1.), c, 0.8) * mix(1., tone, 0.6);
    float line = 0.;
    for (int i = 0; i < 5; i++){
      vec2 p = xz - uShellA[i].xy; float r = length(p), a = atan(p.y, p.x);
      a += a < uShellB[i].x ? 6.2831853 : 0.; a -= a > uShellB[i].x + 6.2831853 ? 6.2831853 : 0.;
      float inSpan = step(a, uShellB[i].y);
      float di = r - uShellA[i].z, dOut = di - uShellA[i].w;
      float d = di < 0. ? -di : (dOut > 0. ? dOut : 0.);            // metres to the foot of this shell
      ao *= 1. - 0.42 * inSpan * exp(-d / 2.4);
      float w = fwidth(r);
      line = max(line, inSpan * (1. - smoothstep(0.09, 0.09 + w, abs(di + 5.2))) / (1. + 9. * w));
    }
    ao *= 1. - 0.42 * exp(-max(${f(DRUM.R)} - length(xz - uDrumC), 0.) / 2.4);
    float mark = 0.;
    for (int i = 0; i < 5; i++){
      vec2 p = xz - uMarkAt[i].xy; float cs = cos(uMarkAt[i].z), sn = sin(uMarkAt[i].z);
      vec2 q = vec2(cs * p.x + sn * p.y, -sn * p.x + cs * p.y) / uMarkAt[i].w;
      if (abs(q.x) < 1. && abs(q.y) < 0.25) mark = max(mark, texture(uMarks, vec2(q.x * 0.5 + 0.5, (float(i) + 0.5 + q.y * 2.) / 5.)).r);
    }
    line = max(line, mark);
    float F = 0.045 + 0.955 * pow(clamp(1. - dot(N, V), 0., 1.), 5.);
    float gloss = (0.5 + 0.22 * tone) * (1. - joint) * (0.86 + 0.28 * vnoise(xz * 0.9));
    vec2 suv = gl_FragCoord.xy / uRes;
    vec3 refl = mix(texture(uMirrorTex, suv).rgb, texture(uMirrorBlur, suv).rgb, 0.92);
    vec3 lit = albedo * (1. - 0.6 * joint) * (uSunCol * ndl * sun + vGI * uGI * ao);
    vec3 H = normalize(V + uSun);
    float spec = pow(max(dot(N, H), 0.), 260.) * 5. * sun * F;
    col = mix(lit, refl, clamp(F * gloss * 0.8, 0., 0.6)) + uSunCol * spec * gloss;
    vec3 br = bronze(N, V, sun, xz * 4.) * (0.7 + 0.3 * ao);
    col = mix(col, br + refl * 0.25, line);
  } else {
    col = albedo * (1. - 0.6 * joint) * (uSunCol * ndl * sun * (1. - isDoor) + vGI * uGI * ao + vec3(1.0, 0.74, 0.46) * hot * 2.2);
    if (sheet > 0.){
      // a sheet of thin stone: the day behind it, and a little of the hall on its polish
      float F = 0.04 + 0.96 * pow(clamp(1. - dot(N, V), 0., 1.), 5.);
      col = mix(col, glowCol + albedo * vGI * uGI * 0.35 + room(reflect(-V, N)) * F * 0.5, sheet);
    }
    if (cope > 0.) col = mix(col, bronze(N, V, sun, vL.xy * vec2(0.4, 3.)) * (0.75 + 0.25 * ao), cope);
    if (kind == 4){
      // a warm lamp hidden behind the head of each niche, so an empty one glows
      float wash = exp(-(${f(OH / 2)} - vRec.y) / 2.6);
      col += vec3(1.0, 0.62, 0.3) * 1.6 * wash * (0.85 + 0.15 * vnoise(vRec.xy * 2.));
    }
  }
  col = haze(col, vP, eye);
  gl_FragColor = vec4(sane(col), cover);
}`;

// ------------------------------------------------------------------ the panels: every work, in its niche
export const SLAB_VERT = /* glsl */`
attribute float aLayer, aPush, aHide, aLit; attribute vec3 aAmb;
uniform float uMirror;
varying vec3 vP, vN, vAmb, vObj, vFace; varying vec2 vUv; varying float vLayer, vPush, vLit;
void main(){
  vec3 p = position; p.z += aPush; vLit = aLit;
  p *= 1. - aHide;
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.);
  vP = w.xyz; vObj = position; vUv = uv; vLayer = aLayer; vPush = aPush; vAmb = aAmb;
  mat3 m = mat3(modelMatrix * instanceMatrix);
  vN = m * normal; vFace = m * vec3(0., 0., 1.);
  gl_Position = projectionMatrix * viewMatrix * vec4(w.x, w.y * uMirror, w.z, 1.);
}`;

const GLASS = /* glsl */`
vec3 glass(vec3 img, vec3 N, vec3 V, float sun, vec3 amb, float glow, float dim){
  float ndl = max(dot(N, uSun), 0.);
  vec3 lit = img * (dim * uPanel * (1. + 0.47 * glow) + (uSunCol * ndl * sun + amb) * 0.2);
  vec3 R = reflect(-V, N);
  float F = 0.03 + 0.97 * pow(clamp(1. - dot(N, V), 0., 1.), 5.);
  lit = mix(lit, room(R), F * 0.5);
  lit += uSunCol * sun * pow(max(dot(R, uSun), 0.), 420.) * 2.2;
  return lit;
}`;

export const SLAB_FRAG = /* glsl */`
${COMMON}
${GLASS}
uniform highp sampler2DArray uArr;
uniform float uDim, uReady;
varying vec3 vP, vN, vAmb, vObj, vFace; varying vec2 vUv; varying float vLayer, vPush, vLit;
vec3 edgeMetal(vec3 N, vec3 V, float sun){
  vec3 base = vec3(0.56, 0.37, 0.19), R = reflect(-V, N);
  vec3 env = room(R) * (0.55 + 0.45 * smoothstep(-0.3, 0.4, R.y));
  return base * env * 1.3 + base * uSunCol * sun * (pow(max(dot(R, uSun), 0.), 20.) + max(dot(N, uSun), 0.) * 0.15);
}
void main(){
  vec3 eye = vec3(cameraPosition.x, cameraPosition.y * uMirror, cameraPosition.z);
  vec3 N = normalize(vN), V = normalize(eye - vP), n = normalize(vFace);
  float sun = 1.;
  // the reveal of the niche shades the panel while it sits inside the wall
  float depth = ${f(SLAB_IN)} - vPush;
  vec3 at = vP;
  if (depth > 0.){
    vec3 t = normalize(vec3(n.z, 0., -n.x)), s = cross(n, t);
    vec3 sl = vec3(dot(uSun, t), dot(uSun, s), dot(uSun, n));
    if (sl.z > 0.02){
      float tau = depth / sl.z; vec2 c = vObj.xy + sl.xy * tau; float pen = 0.012 + tau * 0.01;
      sun = smoothstep(${f(OW / 2)} + pen, ${f(OW / 2)} - pen, abs(c.x)) * smoothstep(${f(OH / 2)} + pen, ${f(OH / 2)} - pen, abs(c.y));
      at = vP + uSun * tau;
    } else sun = 0.;
  }
  if (dot(n, uSun) > 0. && sun > 0.) sun *= sunShadow(at, n);
  sun *= slabShadow(vP + n * 0.05);
  vec3 col;
  if (vObj.z > ${f(0.5 * 0.36 - 0.001)}){
    vec2 e = vec2(${f(PW / 2)}, ${f(PH / 2)}) - abs(vObj.xy);
    float ao = depth > 0. ? 1. - 0.3 * exp(-min(e.x, e.y) / 0.5) : 1.;
    vec3 img = toLinear(texture(uArr, vec3(vUv, vLayer)).rgb);
    img = mix(vec3(0.20, 0.17, 0.14), img, uReady);
    float glow = clamp(vPush / 1.2, 0., 1.);
    col = glass(img, N, V, sun, vAmb * uGI * ao, glow, uDim * vLit);
    float rim = 1. - smoothstep(0.0, 0.07, min(e.x, e.y));
    float lift = clamp(vLit - 1., 0., 1.5);
    col = mix(col, edgeMetal(N, V, sun) * 1.2 + vec3(1.0, 0.7, 0.36) * lift * 2.2, rim);
  } else col = edgeMetal(N, V, sun) * (0.6 + 0.4 * vAmb.r) + vec3(1.0, 0.7, 0.36) * clamp(vLit - 1., 0., 1.5) * 1.2;
  col = haze(col, vP, eye);
  gl_FragColor = vec4(sane(col), 1.);
}`;

// the one panel that has come out to meet you: a sharper picture (or a film) on the same glass
export const HERO_VERT = /* glsl */`
uniform float uMirror;
varying vec3 vP, vN, vObj; varying vec2 vUv;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.);
  vP = w.xyz; vObj = position; vUv = uv; vN = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(w.x, w.y * uMirror, w.z, 1.);
}`;
export const HERO_FRAG = /* glsl */`
${COMMON}
${GLASS}
uniform highp sampler2DArray uArr; uniform sampler2D uMap;
uniform float uLayer, uMix, uGlow, uDim, uSheen; uniform vec3 uAmb; uniform vec2 uPointer;
varying vec3 vP, vN, vObj; varying vec2 vUv;
void main(){
  vec3 eye = vec3(cameraPosition.x, cameraPosition.y * uMirror, cameraPosition.z);
  vec3 N = normalize(vN), V = normalize(eye - vP);
  float sun = dot(N, uSun) > 0. ? sunShadow(vP, N) : 1.;
  vec3 col;
  vec3 base = vec3(0.56, 0.37, 0.19), R = reflect(-V, N);
  vec3 env = room(R) * (0.55 + 0.45 * smoothstep(-0.3, 0.4, R.y));
  vec3 metal = base * env * 1.3 + base * uSunCol * sun * (pow(max(dot(R, uSun), 0.), 20.) + max(dot(N, uSun), 0.) * 0.15);
  if (vObj.z > ${f(0.5 * 0.36 - 0.001)}){
    vec2 e = vec2(${f(PW / 2)}, ${f(PH / 2)}) - abs(vObj.xy);
    vec3 img = toLinear(texture(uArr, vec3(vUv, uLayer)).rgb);
    if (uMix > 0.001) img = mix(img, toLinear(texture(uMap, vUv).rgb), uMix);
    col = glass(img, N, V, sun, uAmb * uGI, uGlow, uDim);
    // a band of light that follows the hand across the glass
    float band = exp(-pow((vUv.x - uPointer.x) * 1.5 + (vUv.y - uPointer.y) * 0.55, 2.) * 7.);
    col += (vec3(1., 0.94, 0.84) * 0.55 + img * 1.1) * band * uSheen;
    float rim = 1. - smoothstep(0.0, 0.07, min(e.x, e.y));
    col = mix(col, metal * 1.2, rim);
  } else col = metal * (0.6 + 0.4 * uAmb.r);
  col = haze(col, vP, eye);
  gl_FragColor = vec4(sane(col), 1.);
}`;

// ------------------------------------------------------------------ sky, people, depth
export const SKY_VERT = /* glsl */`
varying vec3 vDir; uniform mat4 uInvVP; uniform float uMirror;
void main(){
  gl_Position = vec4(position.xy, 1., 1.);
  vec4 a = uInvVP * vec4(position.xy, -1., 1.), b = uInvVP * vec4(position.xy, 1., 1.);
  vDir = b.xyz / b.w - a.xyz / a.w; vDir.y *= uMirror;
}`;
export const SKY_FRAG = /* glsl */`
${COMMON}
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  vec3 c = sky(d);
  // far below the horizon there is only floor and haze
  c = mix(c, mix(uSkyHor, uSkyZen, 0.12) * uSkyGain, smoothstep(0.0, -0.02, d.y));
  gl_FragColor = vec4(c, 1.);
}`;

export const MAN_VERT = /* glsl */`
attribute vec4 aAt;      // x, z, height, which figure
attribute float aTurn;
uniform float uMirror, uShade; uniform vec3 uSun;
uniform mat4 uShadowMat; uniform sampler2D uShadowD;
varying vec2 vUv; varying float vLit, vWhich; varying vec3 vP;
void main(){
  vec3 foot = vec3(aAt.x, 0., aAt.y);
  float h = aAt.z, w = h * 0.5;
  vec3 p;
  if (uShade > 0.5){
    // the same card laid along the floor, away from the sun
    vec2 away = -uSun.xz / max(uSun.y, 0.08);
    vec2 side = normalize(vec2(-away.y, away.x));
    p = foot + vec3(side.x, 0., side.y) * (position.x * w) + vec3(away.x, 0., away.y) * (position.y * h);
    p.y = 0.03;
  } else {
    vec3 toCam = cameraPosition - foot; toCam.y = 0.; toCam = normalize(toCam);
    vec3 right = vec3(toCam.z, 0., -toCam.x);
    p = foot + right * (position.x * w) + vec3(0., position.y * h, 0.);
  }
  vec4 s = uShadowMat * vec4(foot + vec3(0., 1., 0.), 1.);
  vLit = (s.x < 0. || s.y < 0. || s.x > 1. || s.y > 1.) ? 1. : step(s.z - 0.0012, texture(uShadowD, s.xy).r);
  vUv = vec2(position.x * 0.5 * aTurn + 0.5, position.y); vWhich = aAt.w; vP = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x, p.y * uMirror, p.z, 1.);
}`;
export const MAN_FRAG = /* glsl */`
${COMMON}
uniform sampler2D uMen; uniform float uShade, uCount; uniform vec3 uAmbient;
varying vec2 vUv; varying float vLit, vWhich; varying vec3 vP;
void main(){
  vec2 uv = vec2((vWhich + vUv.x) / uCount, vUv.y);
  vec3 eye = vec3(cameraPosition.x, cameraPosition.y * uMirror, cameraPosition.z);
  if (uShade > 0.5){
    float a = textureLod(uMen, uv, 2.5 + vUv.y * 2.).a * vLit * 0.62 * smoothstep(1., 0.7, vUv.y);
    gl_FragColor = vec4(vec3(0.), a);
    return;
  }
  vec4 t = texture(uMen, uv);
  if (t.a < 0.02) discard;
  vec3 c = toLinear(t.rgb) * (uSunCol * 0.6 * vLit + uAmbient * 1.15);
  c = haze(c, vP, eye);
  gl_FragColor = vec4(c, t.a);
}`;

export const DEPTH_VERT = /* glsl */`
#ifdef INSTANCED
attribute float aHide;
#else
attribute vec4 aLocal;
#endif
varying float vZ; varying vec3 vCut;
void main(){
  #ifdef INSTANCED
  vCut = vec3(0.);
  #else
  vCut = vec3(position.xz, aLocal.z);
  #endif
  #ifdef INSTANCED
  vec4 p = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position * (1. - aHide), 1.);
  #else
  vec4 p = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.);
  #endif
  vZ = p.z * 0.5 + 0.5; gl_Position = p;
}`;
export const DEPTH_FRAG = /* glsl */`
${CUTS}
varying float vZ; varying vec3 vCut;
void main(){
  if (vCut.z > 6.5 && vCut.z < 7.5 && cutDepth(vCut.xy) > 0.) discard;
  gl_FragColor = vec4(vZ, 0., 0., 1.);
}`;

// ------------------------------------------------------------------ after the picture is drawn
export const QUAD_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0., 1.); }`;

/** Sunlight caught by the air: march from the eye to the surface and ask the shadow map at each step. */
export const SHAFT_FRAG = /* glsl */`
uniform sampler2D uDepth, uShadowD; uniform mat4 uInvVP, uShadowMat; uniform vec3 uEye, uSun, uSunCol; uniform vec4 uAir; uniform float uTime, uRoofY;
#ifndef STEPS
#define STEPS 26
#endif
varying vec2 vUv;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  float z = texture(uDepth, vUv).r;
  vec4 w = uInvVP * vec4(vUv * 2. - 1., z * 2. - 1., 1.);
  vec3 P = w.xyz / w.w, v = P - uEye;
  float d = min(length(v), uAir.w); v = normalize(v);
  if (v.y > 1e-4) d = min(d, (uRoofY - uEye.y) / v.y);       // the air of the hall ends at its roof
  d = max(d, 0.);
  float dt = d / float(STEPS), j = ign(gl_FragCoord.xy + fract(uTime) * 61.);
  float acc = 0., tr = 1.;
  float cosT = dot(v, uSun), g = 0.72;
  float phase = 0.35 + 0.65 * (1. - g * g) / pow(1. + g * g - 2. * g * cosT, 1.5) * 0.25;
  for (int i = 0; i < STEPS; i++){
    vec3 q = uEye + v * (float(i) + j) * dt;
    float dens = uAir.x * exp(-uAir.y * max(q.y, 0.));
    vec4 s = uShadowMat * vec4(q, 1.);
    float lit = (s.x < 0. || s.y < 0. || s.x > 1. || s.y > 1. || s.z > 1.) ? 0. : step(s.z - 0.0005, texture(uShadowD, s.xy).r);
    acc += lit * dens * tr * dt;
    tr *= exp(-dens * dt * uAir.z);
  }
  gl_FragColor = vec4(uSunCol * acc * phase, 1.);
}`;

export const BLUR_FRAG = /* glsl */`
uniform sampler2D uTex; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec3 c = texture(uTex, vUv).rgb * 0.227027;
  c += (texture(uTex, vUv + uDir * 1.3846).rgb + texture(uTex, vUv - uDir * 1.3846).rgb) * 0.316216;
  c += (texture(uTex, vUv + uDir * 3.2308).rgb + texture(uTex, vUv - uDir * 3.2308).rgb) * 0.070270;
  gl_FragColor = vec4(c, 1.);
}`;
export const BRIGHT_FRAG = /* glsl */`
uniform sampler2D uTex; uniform float uKnee; varying vec2 vUv;
void main(){
  vec3 c = texture(uTex, vUv).rgb; float l = max(c.r, max(c.g, c.b));
  if (!(c.r + c.g + c.b < 1e5)) { c = vec3(0.); l = 0.; }
  gl_FragColor = vec4(c * smoothstep(uKnee, uKnee * 2.2, l), 1.);
}`;
export const FINAL_FRAG = /* glsl */`
uniform sampler2D uScene, uBloomA, uBloomB, uShafts, uSoft, uDepth; uniform float uExposure, uTime, uBloom, uBlur, uVig; uniform vec2 uRes, uNF; uniform vec2 uDof;   // focus distance in metres, strength
varying vec2 vUv;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 film(vec3 x){
  // a soft shoulder and a little toe; keeps stone from going chalky
  x = max(x, 0.);
  vec3 a = x * (x * 2.3 + 0.035), b = x * (x * 2.1 + 0.62) + 0.13;
  return clamp(a / b, 0., 1.);
}
void main(){
  vec3 c = texture(uScene, vUv).rgb;
  float soft = uBlur;
  if (uDof.y > 0.002){
    // one panel has the eye: what stands well behind it goes soft
    float z = texture(uDepth, vUv).r * 2. - 1.;
    float m = 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x));
    soft = max(soft, uDof.y * smoothstep(uDof.x * 1.3, uDof.x * 2.7, m));
  }
  c = mix(c, texture(uSoft, vUv).rgb, soft);
  c += texture(uShafts, vUv).rgb;
  c += (texture(uBloomA, vUv).rgb * 0.6 + texture(uBloomB, vUv).rgb * 0.4) * uBloom;
  c *= uExposure;
  vec2 q = vUv - 0.5; q.x *= uRes.x / uRes.y * 0.8;
  c *= 1. - uVig * smoothstep(0.25, 1.05, length(q));
  c = film(c);
  c = pow(c, vec3(1. / 2.2));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.06);
  c += (ign(gl_FragCoord.xy + fract(uTime * 7.31) * 113.) - 0.5) * (1.6 / 255.);
  gl_FragColor = vec4(c, 1.);
}`;
