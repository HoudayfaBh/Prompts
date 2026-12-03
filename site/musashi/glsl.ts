// GLSL for MUSASHI. Every shader works in CSS pixels with the origin at the top left
// (p.y grows downwards), so sizes in here read like the CSS.

export const common = /* glsl */ `
uniform vec2 uView;     // css px
uniform float uDpr;
uniform float uTime;
vec2 cssPos() { return vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr; }

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

// ---- the cut: a straight blade line A->B; the day picture splits along it
uniform vec2 uCutA, uCutB;
uniform vec2 uCut;      // x: how far the line is drawn (0..1), y: how far apart the halves are (0..1)
vec2 cutDir() { return normalize(uCutB - uCutA); }
vec2 cutNrm() { vec2 d = cutDir(); return vec2(d.y, -d.x); } // points to the upper-left half
float cutSide(vec2 p) { return dot(p - uCutA, cutNrm()); }   // > 0: upper half
vec2 cutOffset(float side) {
  float e = uCut.y;
  float gap = e * length(uView) * 0.66;   // far enough to clear every corner
  float slide = e * uView.x * 0.10;
  return side > 0.0 ? cutNrm() * gap - cutDir() * slide : -cutNrm() * gap + cutDir() * slide;
}
// how much of dusk is behind p (0 = day, 1 = dusk); also returns which day half and its offset
float duskAt(vec2 p, out vec2 dayP) {
  dayP = p;
  if (uCut.y <= 0.0) return 0.0;
  vec2 pu = p - cutOffset(1.0);
  if (cutSide(pu) > 0.0) { dayP = pu; return 0.0; }
  vec2 pl = p - cutOffset(-1.0);
  if (cutSide(pl) < 0.0) { dayP = pl; return 0.0; }
  return 1.0;
}
`;

export const fullVert = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const worldFrag = /* glsl */ `
precision highp float;
${common}
uniform sampler2D uPaper, uFar, uNear, uKanji, uEnso, uWord, uWash;
uniform float uWashOn;
uniform float uOrbit;          // turns, 0..1
uniform vec3 uCam;             // background zoom, anchor x, anchor y (css px)
uniform vec4 uK0, uK1;         // kanji slots: cell, cx, cy, size
uniform vec4 uKs;              // slot 0 reveal, slot0 dusk, slot 1 reveal, slot1 dusk
uniform vec4 uEnsoP;           // cx, cy, size, reveal
uniform vec4 uWordDay, uWordDusk; // x, y, w, h (css px)
uniform float uSunX;           // sun centre, css px

const vec3 PAPER = vec3(0.913, 0.886, 0.829);
const vec3 SUMI = vec3(0.098, 0.094, 0.086);
const vec3 IVORY = vec3(0.905, 0.862, 0.776);
const vec3 VERM = vec3(0.756, 0.271, 0.168);

float fibre(vec2 p) {
  float sc = max(uView.x / 2560.0, uView.y / 1440.0);
  vec2 uv = (p - 0.5 * uView) / (vec2(2560.0, 1440.0) * sc) + 0.5;
  return texture(uPaper, uv).r - 0.5;
}

// background zoom about the camera anchor: the world moves a quarter as much as he does
vec2 bgP(vec2 p) { return uCam.yz + (p - uCam.yz) / uCam.x; }

// No early returns before texture(): a branch that differs inside a 2x2 pixel quad breaks
// the mip derivatives and draws a grey hairline along the edge. Sample, then mask.
float inside(vec2 q) { return step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0); }

float layer(sampler2D t, vec2 p, float aspect, float top, float hgt, float tiles) {
  float h = uView.y * hgt;
  float w = h * aspect;
  float off = -uOrbit * tiles * w;
  float v = (p.y - uView.y * top) / h;
  float u = (p.x - uView.x * 0.5 - off) / w + 0.5;   // the texture repeats; no fract seam
  return texture(t, vec2(u, clamp(v, 0.0, 1.0))).r * step(0.0, v) * step(v, 1.0);
}

float kanji(vec4 k, float reveal, vec2 p) {
  vec2 q = (p - k.yz) / k.w + 0.5;
  vec2 qc = clamp(q, 0.0, 1.0);
  vec2 uv = vec2((k.x + qc.x) / 5.0, qc.y);
  float d = textureGrad(uKanji, uv, vec2(dFdx(q.x) / 5.0, dFdx(q.y)), vec2(dFdy(q.x) / 5.0, dFdy(q.y))).r * inside(q) * step(0.001, reveal);
  float db = textureLod(uKanji, uv, 4.0).r;
  // ink soaks in: the densest cores first, spreading out into the fibres
  float f = mix(db * 1.6, d, 0.55) + 0.16 * (noise(p * 0.09) - 0.5) + 0.06 * fibre(p);
  float th = 1.32 - reveal * 1.5;   // starts above the densest core, so nothing appears at once
  float m = smoothstep(th, th + 0.07, f);
  return clamp(d * m + d * m * (1.0 - m) * 0.8, 0.0, 1.0);
}

float enso(vec2 p) {
  vec2 q = (p - uEnsoP.xy) / uEnsoP.z;
  float d = texture(uEnso, clamp(q + 0.5, 0.0, 1.0)).r * inside(q + 0.5) * step(0.001, uEnsoP.w);
  // written in one stroke: from the top, anticlockwise, round to the open end
  float a = atan(-q.y, q.x);                       // maths angle, y up
  float t = mod(a - 1.45 + 6.2831853, 6.2831853) / 5.9;
  float r = uEnsoP.w * 1.04;
  float m = smoothstep(r, r - 0.035, t + 0.025 * (noise(p * 0.05) - 0.5));
  return d * m;
}

float word(vec4 r, vec2 p) {
  vec2 q = (p - r.xy) / r.zw;
  return texture(uWord, clamp(q, 0.0, 1.0)).a * inside(q);
}

vec3 dayPlate(vec2 p) {
  float fb = fibre(p);
  vec3 c = PAPER * (1.0 + fb * 0.075) * (1.0 + 0.035 * (fbm(p / 520.0) - 0.5));
  vec2 b = bgP(p);
  float far = layer(uFar, b, 1.912, 0.17, 0.60, 2.0);
  float near = layer(uNear, b, 1.911, 0.36, 0.62, 1.0);
  float grain = 0.88 + 0.24 * (fb + 0.5);
  c = mix(c, SUMI, far * 0.3 * grain);
  c = mix(c, SUMI, near * 0.4 * grain);
  // lower mist: the ground he stands on dissolves into paper
  float mist = smoothstep(0.66, 0.95, p.y / uView.y);
  c = mix(c, PAPER * (1.0 + fb * 0.06), mist * 0.85);
  c = mix(c, SUMI, word(uWordDay, p) * 0.94);
  float k0 = uKs.y < 0.5 ? kanji(uK0, uKs.x, p) : 0.0;
  float k1 = uKs.w < 0.5 ? kanji(uK1, uKs.z, p) : 0.0;
  c = mix(c, SUMI, max(k0, k1) * 0.9 * grain);
  return c;
}

vec3 duskPlate(vec2 p) {
  float fb = fibre(p);
  float y = p.y / uView.y;
  vec3 top = vec3(0.090, 0.098, 0.082), mid = vec3(0.180, 0.168, 0.128), hor = vec3(0.330, 0.244, 0.165), low = vec3(0.118, 0.114, 0.092);
  vec3 c = mix(top, mid, smoothstep(0.0, 0.42, y));
  c = mix(c, hor, smoothstep(0.30, 0.58, y) * (1.0 - smoothstep(0.58, 0.82, y)));
  c = mix(c, low, smoothstep(0.66, 1.0, y));
  vec2 b = bgP(p);
  // the sun lives as far away as the far ridge and arrives behind him at the end
  vec2 sc = vec2(uSunX, uView.y * 0.385);
  sc = uCam.yz + (sc - uCam.yz) * 1.0;
  float sr = uView.y * 0.165;
  vec2 dq = b - sc;
  float ang = atan(dq.y, dq.x);
  float edge = sr * (1.0 + 0.010 * (noise(vec2(ang * 9.0, 3.1)) - 0.5) + 0.006 * (noise(vec2(ang * 31.0, 7.0)) - 0.5));
  float dist = length(dq);
  float disc = smoothstep(edge + 1.2, edge - 1.2, dist);
  c += vec3(0.42, 0.17, 0.07) * exp(-max(dist - sr, 0.0) / (uView.y * 0.22)) * 0.55;
  vec3 sun = mix(VERM * 1.08, VERM * 0.92, smoothstep(0.0, sr, dist)) * (1.0 + fb * 0.1) * (0.96 + 0.08 * fbm(b / 60.0));
  c = mix(c, sun, disc);
  float far = layer(uFar, b, 1.912, 0.17, 0.60, 2.0);
  float near = layer(uNear, b, 1.911, 0.36, 0.62, 1.0);
  c = mix(c, vec3(0.200, 0.170, 0.128), smoothstep(0.05, 0.5, far) * 0.75);
  c = mix(c, vec3(0.062, 0.062, 0.050), smoothstep(0.08, 0.55, near) * 0.92);
  float mist = smoothstep(0.62, 0.9, y);
  c = mix(c, low * (1.0 + fb * 0.1), mist * 0.8);
  c *= 1.0 + fb * 0.14;
  float k0 = uKs.y > 0.5 ? kanji(uK0, uKs.x, p) : 0.0;
  float k1 = uKs.w > 0.5 ? kanji(uK1, uKs.z, p) : 0.0;
  c = mix(c, IVORY, max(k0, k1) * 0.82);
  c = mix(c, IVORY, enso(p) * 0.86 * (0.9 + 0.2 * (fb + 0.5)));
  c = mix(c, IVORY, word(uWordDusk, p) * 0.95);
  return c;
}

void main() {
  vec2 p = cssPos();
  vec2 dayP;
  float dusk = duskAt(p, dayP);
  vec3 c;
  if (dusk > 0.5) {
    c = duskPlate(p);
    // the day halves cast a soft shadow on what is under them
    float du = abs(cutSide(p - cutOffset(1.0)));
    float dl = abs(cutSide(p - cutOffset(-1.0)));
    c *= 1.0 - 0.55 * exp(-min(du, dl) / 22.0) * uCut.y * (1.0 - uCut.y * 0.6);
  } else {
    c = dayPlate(dayP);
    // the blade line
    vec2 d = cutDir();
    float len = length(uCutB - uCutA);
    float along = dot(dayP - uCutA, d) / len;
    float s = cutSide(dayP);
    if (uCut.x > 0.0 && along < uCut.x) {
      float w = 0.7 + 0.6 * smoothstep(0.0, 0.5, along) * (1.0 - smoothstep(0.6, 1.0, along));
      float line = smoothstep(w + 0.8, w - 0.2, abs(s));
      c = mix(c, SUMI, line * (1.0 - uCut.y * 4.0));
      // a glint running ahead of it
      float tip = exp(-abs(along - uCut.x) * len / 26.0) * smoothstep(3.0, 0.0, abs(s)) * (1.0 - step(1.0, uCut.x));
      c += vec3(1.0, 0.93, 0.8) * tip * 0.9;
    }
    // the clean cut edge of each half catches the light
    if (uCut.y > 0.0) c += vec3(0.08, 0.07, 0.06) * smoothstep(2.0, 0.0, abs(s));
  }
  // ink let fall into water: a soft cloud of sumi that follows the hand on the paper, behind him
  if (uWashOn > 0.5) {
    float t = texture(uWash, gl_FragCoord.xy / (uView * uDpr)).r;
    float fb = fibre(p);
    float grain = 0.82 + 0.36 * noise(p * 0.035) + 0.5 * fb;
    float body = (1.0 - exp(-2.2 * t)) * grain;
    vec3 inkD = mix(SUMI, vec3(0.26, 0.27, 0.22), 0.35);
    vec3 inkN = mix(IVORY, VERM, 0.18);
    c = mix(c, mix(inkD, inkN, dusk), clamp(body * mix(0.5, 0.3, dusk), 0.0, 0.46));
  }
  // vignette and film grain
  vec2 v = p / uView - 0.5;
  c *= 1.0 - 0.16 * dot(v, v) * 1.6;
  c += (hash(gl_FragCoord.xy + fract(uTime * 7.13) * 97.0) - 0.5) * 0.028;
  gl_FragColor = vec4(c, 1.0);
}
`;

export const figVert = /* glsl */ `
uniform vec2 uView;
uniform vec4 uRect;   // x, y, w, h on screen, css px (the whole screen: he is rendered into a screen-sized target)
varying vec2 vUv;
void main() {
  vUv = vec2(position.x, 1.0 - position.y); // texture space of the render target (y up)
  vec2 p = uRect.xy + position.xy * uRect.zw;
  gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
}
`;

export const figFrag = /* glsl */ `
precision highp float;
${common}
varying vec2 vUv;
uniform sampler2D uA;          // his studio render, linear, premultiplied
uniform vec2 uTexel;          // 1 / texture size
uniform vec2 uFoot;           // css y where the mist starts taking him, and where he is gone
uniform float uInkAll;        // the scroll-driven sweep: y position (css px) of the brush, or -1
uniform float uInkHold;       // 0..1 strength of the sweep
uniform float uSun;           // 0..1 how much the dusk sun backlights him

const vec3 PAPER = vec3(0.913, 0.886, 0.829);
const vec3 SUMI = vec3(0.098, 0.094, 0.086);
const vec3 IVORY = vec3(0.905, 0.862, 0.776);

void main() {
  vec2 p = cssPos();
  vec4 c = texture(uA, vUv);
  // he stands in the mist: below the waist he dissolves into the paper
  vec2 pp = cssPos();
  float fy = (pp.y - uFoot.x) / max(uFoot.y - uFoot.x, 1.0) + 0.22 * (noise(pp * 0.012) - 0.5) + 0.08 * (noise(pp * 0.06) - 0.5);
  float foot = 1.0 - smoothstep(0.0, 1.0, fy);
  float alpha = c.a * foot;
  if (alpha < 0.003) discard;
  // linear studio light -> a soft filmic print -> display colours
  vec3 photo = c.rgb / max(c.a, 1e-4) * 0.85;
  photo = photo * (2.51 * photo + 0.03) / (photo * (2.43 * photo + 0.59) + 0.14);
  photo = pow(clamp(photo, 0.0, 1.0), vec3(1.0 / 2.2));

  vec2 dayP;
  float dusk = duskAt(p, dayP);

  // ---- photograph, printed onto the painting
  vec3 day = photo;
  float L = lum(day);
  day = mix(vec3(L), day, 0.9);
  day = mix(vec3(0.018, 0.017, 0.015), vec3(1.0, 0.985, 0.95), day);
  day = mix(day, day * day * (3.0 - 2.0 * day), 0.4); // print contrast: the lacquer stays deep
  vec3 night = photo * vec3(0.50, 0.50, 0.47);
  night = mix(vec3(lum(night)), night, 0.75) + vec3(0.012, 0.014, 0.008);
  // backlight from the sun: the rim is where the blurred matte falls off
  float ab = textureLod(uA, vUv, 4.4).a; // a full-screen target: blur further for the same rim width
  float rim = clamp(alpha - ab * 1.04, 0.0, 1.0);
  rim = rim * rim * smoothstep(0.3, 0.95, alpha);
  night += vec3(0.95, 0.5, 0.26) * rim * (0.25 + 0.85 * uSun) * (0.6 + 0.4 * lum(photo));
  vec3 col = mix(day, night, dusk);

  // ---- the same frame repainted in sumi ink (the sky chapter)
  float m = 0.0;
  if (uInkHold > 0.0) {
    float sweep = smoothstep(uInkAll + 40.0, uInkAll - 40.0, p.y + 70.0 * (noise(vec2(p.x * 0.012, 3.0)) - 0.5) + 24.0 * (noise(p * 0.06) - 0.5));
    m = max(m, sweep * uInkHold);
  }
  if (m > 0.001) {
    vec2 tx = uTexel;
    float lb = 1.6;
    float l0 = lum(textureLod(uA, vUv, lb).rgb);
    float lx = lum(textureLod(uA, vUv + vec2(tx.x * 2.5, 0.0), lb).rgb) - lum(textureLod(uA, vUv - vec2(tx.x * 2.5, 0.0), lb).rgb);
    float ly = lum(textureLod(uA, vUv + vec2(0.0, tx.y * 2.5), lb).rgb) - lum(textureLod(uA, vUv - vec2(0.0, tx.y * 2.5), lb).rgb);
    float edge = length(vec2(lx, ly));
    float ax = textureLod(uA, vUv + vec2(tx.x * 3.0, 0.0), 1.0).a - textureLod(uA, vUv - vec2(tx.x * 3.0, 0.0), 1.0).a;
    float ay = textureLod(uA, vUv + vec2(0.0, tx.y * 3.0), 1.0).a - textureLod(uA, vUv - vec2(0.0, tx.y * 3.0), 1.0).a;
    float outline = smoothstep(0.25, 0.7, length(vec2(ax, ay)));
    float n = noise(p * 0.11), n2 = noise(p * 0.023 + 5.0);
    float lt = mix(l0, lum(photo), 0.35) + 0.07 * (n2 - 0.5);
    float wash = 0.16 * smoothstep(0.66, 0.54, lt) + 0.26 * smoothstep(0.42, 0.30, lt) + 0.46 * smoothstep(0.20, 0.11, lt);
    float dry = smoothstep(0.25, 0.75, noise(vec2(p.x * 0.03 + p.y * 0.21, p.y * 0.03)));
    float lines = smoothstep(0.06, 0.16, edge) * (0.55 + 0.45 * dry);
    float k = clamp(wash * (0.85 + 0.3 * n) + lines * 0.75 + outline * (0.6 + 0.4 * dry), 0.0, 0.97);
    // light colour washes under the ink, like a painter's tint
    vec3 tint = mix(PAPER, photo * 1.15 + 0.08, 0.26 * smoothstep(0.85, 0.35, lt));
    vec3 inkDay = mix(tint, SUMI, k);
    vec3 under = vec3(0.12, 0.115, 0.095);
    float kN = clamp(lines * 0.85 + outline * 0.6 + 0.18 * smoothstep(0.4, 0.8, lt), 0.0, 1.0);
    vec3 inkNight = mix(under, IVORY, kN * 0.9);
    vec3 ink = mix(inkDay, inkNight, dusk);
    col = mix(col, ink, m);
  }
  col += (hash(gl_FragCoord.xy + fract(uTime * 7.13) * 97.0) - 0.5) * 0.028;
  gl_FragColor = vec4(col, alpha);
}
`;

export const washFrag = /* glsl */ `
precision highp float;
uniform sampler2D uPrev;
uniform vec2 uSize;       // sim size, px
uniform float uScale;     // sim px per css px
uniform vec2 uM0, uM1;    // this frame's hand movement, css px (y down)
uniform vec2 uVel;        // hand velocity, css px / s (y down)
uniform float uStrength, uDt;
void main() {
  vec2 px = 1.0 / uSize;
  vec2 uv = gl_FragCoord.xy * px;
  // r = ink, gb = water velocity (sim px / s). Carry both along the water, then let them spread
  vec2 vel = texture(uPrev, uv).gb;
  vec2 back = uv - vel * uDt * px;
  vec4 a = texture(uPrev, back);
  vec2 o = px * 1.2;
  vec4 n = 0.125 * (texture(uPrev, back + vec2(o.x, 0.0)) + texture(uPrev, back - vec2(o.x, 0.0))
                  + texture(uPrev, back + vec2(0.0, o.y)) + texture(uPrev, back - vec2(0.0, o.y))
                  + texture(uPrev, back + o) + texture(uPrev, back - o)
                  + texture(uPrev, back + vec2(o.x, -o.y)) + texture(uPrev, back + vec2(-o.x, o.y)));
  // it spreads like ink in still water: fast while it is fresh, then settles
  vec4 s = mix(a, n, 0.3 * min(1.0, uDt * 60.0));
  float ink = s.r * exp(-uDt / 3.2);
  vec2 v = s.gb * exp(-uDt / 0.45);
  // the hand: a soft round drop along its path
  vec2 p = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uScale;
  vec2 ab = uM1 - uM0;
  float h = clamp(dot(p - uM0, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
  float d = length(p - uM0 - ab * h);
  float R = 46.0;
  float drop = exp(-d * d / (2.0 * R * R));
  ink = min(1.0, ink + drop * uStrength);
  v += drop * uVel * vec2(1.0, -1.0) * uScale * 0.16 * min(1.0, uStrength * 10.0);
  gl_FragColor = vec4(ink, v, 1.0);
}
`;

export const moteVert = /* glsl */ `
uniform vec2 uView;
uniform float uDpr, uTime, uOrbit, uSide;
uniform vec3 uCenter;    // screen x, screen y of his centre, px per metre at his distance
attribute vec4 aMote;    // radius (m), angle, height (m), seed
varying float vA, vSoft, vSeed;
void main() {
  float ang = aMote.y + uTime * (0.02 + 0.03 * fract(aMote.w * 7.1)) - uOrbit * 6.2831853;
  float x = aMote.x * sin(ang), z = aMote.x * cos(ang);
  float D = 3.4;
  float depth = D - z;
  float y = mod(aMote.z - uTime * (0.03 + 0.05 * fract(aMote.w * 3.7)) + 1.6, 3.2) - 1.6;
  float s = D / max(depth, 0.35);
  vec2 q = uCenter.xy + vec2(x, y) * uCenter.z * s;
  gl_Position = vec4(q.x / uView.x * 2.0 - 1.0, 1.0 - q.y / uView.y * 2.0, 0.0, 1.0);
  float front = step(0.0, z);
  vA = (uSide > 0.0 ? 1.0 - front : front);
  float size = (1.2 + 2.2 * fract(aMote.w * 13.3)) * s * s;
  vSoft = clamp((s - 1.0) * 0.9, 0.0, 1.0);
  gl_PointSize = min(size * (1.0 + vSoft * 3.0), 34.0) * uDpr;
  // the ones close to the lens are out of focus and nearly gone
  vA *= smoothstep(1.2, 2.2, depth) * (1.0 - vSoft * 0.85);
  vSeed = aMote.w;
}
`;

export const moteFrag = /* glsl */ `
precision highp float;
uniform float uDusk;
varying float vA, vSoft, vSeed;
void main() {
  if (vA < 0.01) discard;
  vec2 q = gl_PointCoord - 0.5;
  float r = length(q) * 2.0;
  float a = smoothstep(1.0, mix(0.35, 0.0, vSoft), r);
  vec3 day = vec3(0.12, 0.115, 0.1);
  vec3 ember = mix(vec3(1.0, 0.55, 0.22), vec3(1.0, 0.8, 0.5), fract(vSeed * 5.3));
  vec3 c = mix(day, ember, uDusk);
  float o = mix(0.55, 0.9, uDusk) * vA * a;
  gl_FragColor = vec4(c, o);
}
`;
