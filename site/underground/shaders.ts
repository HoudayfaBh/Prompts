// Fragment programs. Each one is the body that follows HEAD in gl.ts.
import type { Stage } from './gl';

export function programs(st: Stage) {
  /** A drawing, printed again in ink, paper and yellow. */
  const ink = st.prog(`
uniform sampler2D uMap;
uniform vec4 uUv;        // offset, scale
uniform float uAlpha, uOpaque, uYel, uSil, uDev, uGain, uLift;
uniform float uScreen;   // 0..1: printed in from the bottom through a screen of dots; the dots belong to the picture, not the page
uniform vec4 uBand;      // screen y: in from [x..y], out over [z..w]
uniform float uBandKeep; // the yellow plate survives the band
uniform vec4 uSpot;      // screen px: centre, r0, r1
uniform float uSpotK;
uniform vec4 uRev;       // uv centre, radius, yellow lag
uniform vec2 uTop;       // uv y: dissolve into paper above
uniform vec4 uGlow;      // screen px: centre, radius, strength
uniform vec4 uLamp;      // screen px: centre, radius, strength: a light carried by the cursor lifts the dark
void main() {
  vec2 uv = uUv.xy + vUv * uUv.zw;
  vec4 c = texture(uMap, uv);
  float a = mix(c.a, 1., uOpaque);
  float y = yellowOf(c.rgb), k = inkOf(c.rgb);
  float aspect = uRect.z / uRect.w;

  // the intro: black first, the drawing opens outward from one point, yellow prints a beat later
  float rev = 1., revY = 1.;
  if (uRev.z < 9.) {
    float d = length((vUv - uRev.xy) * vec2(aspect, 1.));
    float n = (vnoise(vUv * vec2(aspect, 1.) * 26.) - .5) * .10 + (hash(floor(vPx / 2.5)) - .5) * .05;
    rev = 1. - smoothstep(uRev.z - .05, uRev.z, d + n);
    revY = 1. - smoothstep(uRev.z - uRev.w - .05, uRev.z - uRev.w, d + n);
  }
  vec3 col = mix(mix(uPaper, uYellow, y * uYel * revY), uInk, k);

  // silhouette first, the drawing develops upward through a screen of dots
  float sil = uSil;
  if (uDev < 1.) {
    float r = clamp(-((1. - vUv.y) - uDev * 1.4) / .35, 0., 1.);
    float R = r * .78;
    float dd = length(fract(vPx / 9.) - .5);
    float detail = r >= 1. ? 1. : 1. - smoothstep(R - .09, R + .09, dd);
    sil = max(sil, 1. - detail);
  }
  col = mix(col, uInk, sil);

  float band = smoothstep(uBand.x, uBand.y, vPx.y) * (1. - smoothstep(uBand.z, uBand.w, vPx.y));
  col = mix(uInk, col, max(band, y * uBandKeep * (1. - k)));
  if (uSpotK > 0.) {
    float dark = smoothstep(uSpot.z, uSpot.w, length(vPx - uSpot.xy)) * uSpotK;
    if (uLamp.w > 0.) {
      float g = (hash(floor(vPx / 2.) + 3.) - .5) * .1;
      dark *= 1. - uLamp.w * (1. - smoothstep(.3, 1., length(vPx - uLamp.xy) / uLamp.z + g));
    }
    col = mix(col, uInk, dark);
  }
  col = mix(uInk, col, rev);
  if (uTop.y > 0.) {
    float t = smoothstep(uTop.x, uTop.y, vUv.y + (vnoise(vPx * .011) - .5) * .16 + (hash(floor(vPx / 2.)) - .5) * .035);
    col = mix(uPaper, col, t);
  }
  if (uGlow.w > 0.) col = mix(col, uPaper, uGlow.w * (1. - smoothstep(0., uGlow.z, length(vPx - uGlow.xy))) * (1. - k * .55));
  col = mix(uInk, col, uGain);
  col = mix(col, uPaper, uLift);
  if (uScreen < 1.) {
    float r = clamp((uScreen * 1.42 - (1. - vUv.y)) / .42, 0., 1.);
    float R = r * .78;
    float dd = length(fract((vPx - uRect.xy) / 8.) - .5);
    a *= r >= 1. ? 1. : r <= 0. ? 0. : 1. - smoothstep(R - .09, R + .09, dd);
  }
  a *= uAlpha;
  o = vec4(col * a, a);
}`, {
    uUv: [0, 0, 1, 1], uAlpha: 1, uOpaque: 0, uYel: 1, uSil: 0, uDev: 1, uGain: 1, uLift: 0, uScreen: 1,
    uBand: [-1e6, -1e6 + 1, 1e6, 1e6 + 1], uBandKeep: 0, uSpot: [0, 0, 1, 2], uSpotK: 0, uRev: [0.5, 0.5, 99, 0], uTop: [0, 0], uGlow: [0, 0, 1, 0], uLamp: [0, 0, 1, 0],
  });

  /** Straight RGBA: lettering drawn on a canvas. */
  const rgba = st.prog(`
uniform sampler2D uMap;
uniform float uAlpha, uWipe;
uniform vec4 uUv;
void main() {
  vec4 c = texture(uMap, uUv.xy + vUv * uUv.zw);
  // wiped away along a slanted edge, the way a passing train takes a sound with it
  float a = c.a * uAlpha * step(uWipe * 1.3, vUv.x + (1. - vUv.y) * .3);
  o = vec4(c.rgb * a, a);
}`, { uAlpha: 1, uWipe: 0, uUv: [0, 0, 1, 1] });

  /** Lettering as a mask in one colour; uUnder prints it beneath the black of whatever is there. */
  const mask = st.prog(`
uniform sampler2D uMap;
uniform vec4 uColor;
uniform vec4 uUv;
void main() { float a = texture(uMap, uUv.xy + vUv * uUv.zw).a * uColor.a; o = vec4(uColor.rgb * a, a); }`, { uColor: [1, 1, 1, 1], uUv: [0, 0, 1, 1] });

  /** Soft or hard ellipse. */
  const blob = st.prog(`
uniform vec4 uColor;
uniform float uSoft;
void main() { float d = length((vUv - .5) * 2.); float a = uColor.a * (1. - smoothstep(1. - uSoft, 1., d)); o = vec4(uColor.rgb * a, a); }`, { uSoft: 0.6, uColor: [0, 0, 0, 1] });

  /** A comic panel: paper and a hand-inked border that is never quite straight. */
  const panel = st.prog(`
uniform vec4 uFill;
uniform vec4 uLine;
uniform float uBorder;
void main() {
  vec2 px = vUv * uRect.zw;
  vec2 e = min(px, uRect.zw - px);
  float d = min(e.x, e.y);
  float wob = (vnoise(vPx * .03) - .5) * 1.8 + (vnoise(vPx * .19) - .5) * .7;
  float b = 1. - smoothstep(uBorder + wob - .8, uBorder + wob + .8, d);
  vec4 c = mix(uFill, uLine, b);
  o = vec4(c.rgb * c.a, c.a);
}`, { uFill: [0, 0, 0, 0], uLine: [0, 0, 0, 1], uBorder: 4 });

  /** Yellow nosing lines leaving the hero's stairs: close together and narrow, then wide and far apart. */
  const lines = st.prog(`
uniform float uS0, uS1, uW0, uTh, uPhase;
void main() {
  float h = uRect.w, k = uS1 - uS0, t = vUv.y;
  float idx = h / k * log(1. + k * t / uS0) + uPhase;
  float sp = uS0 + k * t;
  float f = abs(fract(idx + .5) - .5) * sp;
  float th = uTh * sp * .5;
  float line = 1. - smoothstep(th - .8, th + .8, f);
  float hw = mix(uW0, .56, smoothstep(0., .85, t)) * uView.x;
  float inx = 1. - smoothstep(hw - 1., hw + 1., abs(vPx.x - uView.x * .5));
  // worn paint
  float wear = smoothstep(.2, .36, vnoise(vPx * vec2(.016, .5)) * .62 + vnoise(vPx * vec2(.09, 1.3) + 7.) * .38);
  float a = line * inx * mix(1., wear, .5);
  o = vec4(uYellow * a, a);
}`, { uS0: 50, uS1: 210, uW0: 0.27, uTh: 0.15, uPhase: 0 });

  /** A row of tactile paving: yellow blocks with raised domes, drawn in ink. */
  const domes = st.prog(`
uniform float uCell;
void main() {
  vec2 g = vec2(vPx.x - uView.x * .5, vPx.y - uRect.y) / uCell;
  vec2 f = fract(g) - .5;
  float d = length(f), aa = 1.3 / uCell;
  float ring = smoothstep(.29 - aa, .29, d) * (1. - smoothstep(.325, .325 + aa, d));
  float shade = (1. - smoothstep(.29, .29 + aa, d)) * smoothstep(.2, .2 + aa, length(f + vec2(.06, .07))) * step(.5, fract((vPx.x + vPx.y) / 3.2));
  float thrown = smoothstep(.325, .325 + aa, d) * (1. - smoothstep(.36, .4, length(f - vec2(.05, .06)))) * step(.45, fract((vPx.x - vPx.y) / 3.2));
  float hl = 1. - smoothstep(.055, .055 + aa, length(f + vec2(.1, .11)));
  vec3 c = uYellow;
  c = mix(c, uInk, max(ring, max(shade, thrown) * .9));
  c = mix(c, uPaper, hl);
  float e = min(vUv.y, 1. - vUv.y) * uRect.w;
  c = mix(c, uInk, 1. - smoothstep(1.6, 2.8, e));
  // grout between blocks
  vec2 blk = abs(fract(g / 6.) - .5) * 6. * uCell;
  c = mix(c, uInk, (1. - smoothstep(.6, 1.6, blk.x)) * .8);
  o = vec4(c, 1.);
}`, { uCell: 26 });

  /** A screen of dots that grows until it is solid: the yellow flood and the paper edge. */
  const dots = st.prog(`
uniform float uCell, uEdge, uSpan, uDir;
uniform vec3 uCol;
void main() {
  vec2 g = vec2(vPx.x - uView.x * .5, vPx.y - uEdge) / uCell;
  vec2 id = floor(g), f = fract(g) - .5;
  float cy = (id.y + .5) * uCell;
  float r = clamp(cy * uDir / uSpan, 0., 1.);
  float R = r * .8, aa = 1.2 / uCell;
  float a = r >= .995 ? 1. : 1. - smoothstep(R - aa, R + aa, length(f));
  o = vec4(uCol * a, a);
}`, { uCell: 22, uEdge: 0, uSpan: 200, uDir: 1, uCol: [1, 1, 0] });

  /** The edge of a black page: a line screen, ruled wedges at one pitch, the way a tone sheet grades black into white. */
  const hatch = st.prog(`
uniform float uPitch;
uniform vec3 uCol;
void main() {
  float yy = 1. - vUv.y;                       // 0 on the solid, 1 at the tip of the longest line
  float a = 0.;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float x = (vPx.x - uView.x * .5) / uPitch + fi * .5;
    float id = floor(x), f = abs(fract(x) - .5);
    // ruled by hand: no two are quite the same length; the second set, between the first, stops half way
    float len = mix(.9, 1., hash(vec2(id, fi * 7. + 1.))) * (1. - fi * .48);
    float t = yy / len;
    float w = .5 * (1. - t) + .012, aa = .7 / uPitch;
    a = max(a, step(t, 1.) * (1. - smoothstep(w - aa, w + aa, f)));
  }
  o = vec4(uCol * a, a);
}`, { uPitch: 7, uCol: [0, 0, 0] });

  /** Focus lines bursting from a point. */
  const burst = st.prog(`
uniform vec2 uC;
uniform float uN, uInner, uAmt, uSeed, uWidth;
uniform vec4 uColor;
uniform vec2 uArc;   // keep only angles whose cosine to this direction is above .y (0 = all)
void main() {
  vec2 p = vPx - uC;
  float r = length(p) / (.5 * length(uView));
  float ang = atan(p.y, p.x) / 6.28318 + .5;
  float cell = floor(ang * uN), f = fract(ang * uN);
  float h = hash(vec2(cell, uSeed)), h2 = hash(vec2(cell + 7.3, uSeed * 1.7 + 2.));
  float r0 = uInner * (.55 + 1.1 * h2);
  float hw = .5 * uWidth * (.35 + .65 * h) * max(0., 1. - r0 / max(r, 1e-4));
  float aa = fwidth(f) * 1.2;
  float a = step(1. - uAmt, h) * step(r0, r) * (1. - smoothstep(hw - aa, hw + aa, abs(f - .5)));
  if (uArc.y > -.99) a *= smoothstep(uArc.y, uArc.y + .25, cos((ang - .5) * 6.28318 - uArc.x));
  a *= uColor.a;
  o = vec4(uColor.rgb * a, a);
}`, { uC: [0, 0], uN: 90, uInner: 0.4, uAmt: 0.5, uSeed: 0, uWidth: 0.8, uColor: [0, 0, 0, 1], uArc: [0, -1] });

  /** Parallel speed lines inside a panel. */
  const streaks = st.prog(`
uniform float uAng, uPitch, uAmt, uSeed, uLen, uShift;
uniform vec4 uColor;
void main() {
  vec2 p = vUv * uRect.zw;
  vec2 dir = vec2(cos(uAng), sin(uAng));
  float along = dot(p, dir), across = dot(p, vec2(-dir.y, dir.x));
  float row = floor(across / uPitch), f = fract(across / uPitch);
  float h = hash(vec2(row, uSeed)), h2 = hash(vec2(row + 3.1, uSeed + 5.));
  float seg = fract(along / (uLen * (.5 + h2)) + h * 7. + uShift * (.6 + h));
  float th = .1 + .55 * h2 * h;
  float taper = smoothstep(0., .25, seg) * (1. - smoothstep(.45, .7, seg));
  float a = step(h, uAmt) * taper * (1. - smoothstep(th - .12, th + .12, abs(f - .5) * 2.));
  a *= uColor.a;
  o = vec4(uColor.rgb * a, a);
}`, { uAng: 0, uPitch: 7, uAmt: 0.5, uSeed: 0, uLen: 260, uShift: 0, uColor: [0, 0, 0, 1] });

  /** A train in the platform's own perspective: its side is a plane through the vanishing point. */
  const train = st.prog(`
uniform sampler2D uSide;
uniform sampler2D uFront;
uniform vec2 uVP;
uniform float uK, uF, uSlopeT, uSlopeB, uBlur, uFaceW, uFaceT, uFaceB, uCars, uDim;
vec4 over(vec4 dst, vec3 c, float a) { return vec4(c * a + dst.rgb * (1. - a), a + dst.a * (1. - a)); }
void main() {
  float dx = uVP.x - vPx.x;
  if (dx <= 0.) discard;
  float sl = (vPx.y - uVP.y) / dx;
  vec4 acc = vec4(0.);
  float u = uK / dx - uF;
  float v = (sl + uSlopeT) / (uSlopeT + uSlopeB);
  if (u > 0. && u < uCars && v > -.22 && v < 1.) {
    float tv = .1337 + v * .609;
    vec4 s = vec4(0.);
    for (int i = 0; i < 7; i++) {
      float t = (float(i) + .5) / 7. - .5;
      vec4 c = texture(uSide, vec2(u + t * uBlur, tv));
      s += vec4(c.rgb * c.a, c.a);
    }
    s /= 7.;
    vec3 raw = s.a > 0.001 ? s.rgb / s.a : vec3(0.);
    vec3 col = reink(raw, 1.);
    // the platform lip throws its shadow on the sill; the far cars sink into the tunnel
    col = mix(col, uInk, smoothstep(.93, 1., v) * .8);
    col = mix(uInk, col, mix(1., smoothstep(0., uDim, dx), .92));
    acc = vec4(col * s.a, s.a);
  }
  if (uF > 0.) {
    float dxf = uK / uF;
    float fx = (dxf * (1. + uFaceW) - dx) / (dxf * uFaceW);
    float fy = ((vPx.y - uVP.y) / dxf + uFaceT) / (uFaceT + uFaceB);
    if (fx > 0. && fx < 1. && fy > 0. && fy < 1.) {
      vec4 c = texture(uFront, vec2(fx, fy));
      vec3 col = reink(c.rgb, 1.);
      col = mix(uInk, col, mix(1., smoothstep(0., uDim, dxf), .92));
      acc = over(acc, col, c.a);
    }
  }
  o = acc;
}`, { uVP: [0, 0], uK: 50, uF: 30, uSlopeT: 1.2, uSlopeB: 1.36, uBlur: 0, uFaceW: 2.85, uFaceT: 1.2, uFaceB: 2.43, uCars: 8, uDim: 120 });

  return { ink, rgba, mask, blob, panel, lines, domes, dots, hatch, burst, streaks, train };
}
