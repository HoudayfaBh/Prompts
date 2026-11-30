const head = `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 O;
uniform vec2 uRes;
uniform float uT, uPx;
`;
const noise = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n + 7.1)); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.7; a *= .5; } return s; }
`;
/** Every layer can be cut to a panel: a box or a disc, with a ruled or a hatched edge. */
const clip = `
uniform vec4 uClip;      // centre, half size, in px from the top left. half width 0 = off
uniform float uRound, uRough;
vec2 px(){ return vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y); }
float clipD(vec2 p){
  vec2 q = abs(p - uClip.xy) - uClip.zw + uRound;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRound;
  if (uRough > 0.) { float l = floor(p.y / (4.5 * uPx)); d += (h21(vec2(l, 3.)) - .35) * uRough * step(.0, 1.) + (vn(p / (46. * uPx)) - .5) * uRough * 1.4; }
  return d;
}
float clipA(vec2 p){ if (uClip.z <= 0.) return 1.; return clamp(.5 - clipD(p), 0., 1.); }
`;

export const quadVS = `#version 300 es
in vec2 aP; uniform vec4 uQ[4]; uniform float uPad; out vec2 vUv;
void main(){ vec2 k = aP; vec4 a = mix(uQ[0], uQ[1], k.x), b = mix(uQ[2], uQ[3], k.x); gl_Position = mix(a, b, k.y); vUv = (k - .5) * (1. + 2. * uPad) + .5; }`;
export const fullVS = `#version 300 es
in vec2 aP; void main(){ gl_Position = vec4(aP * 2. - 1., 0., 1.); }`;

/** An engraving: a flat colour plate, then ink cut along its own lines. */
export const spriteFS = head + noise + clip + `
in vec2 vUv;
uniform sampler2D uInkT, uWashT;
uniform vec4 uBox, uLook; uniform vec2 uSize, uGaze;
uniform float uTile, uShift, uDraw, uFill, uAlpha, uFlutter, uSway, uBoil, uSoft, uLines, uFlip, uMis, uFade;
uniform vec3 uInk, uPaper, uRed, uGold;
void main(){
  vec2 uv = vUv; if (uFlip > .5) uv.x = 1. - uv.x;
  vec2 p = uv * uSize;
  // the hand is never quite still: the drawing is re-inked eight times a second
  float f = floor(uT * 7.);
  if (uBoil > 0.) { vec2 n = vec2(vn(p / (34. * uPx) + f * 3.7), vn(p / (34. * uPx) - f * 5.1 + 40.)) - .5; uv += n * uBoil * uPx / uSize; }
  if (uFlutter > 0.) { float k = smoothstep(.75, .05, uv.y) * uFlutter; uv += vec2(sin(uv.y * 9. - uT * 2.1) * .006, sin(uv.x * 13. - uT * 3.6) * .009 + sin(uv.x * 29. - uT * 5.) * .003) * k; }
  if (uSway > 0.) uv += vec2(sin(uv.y * 5. + uT * 1.1), sin(uv.x * 18. + uT * 1.5) + .5 * sin(uv.x * 41. - uT * 2.)) * vec2(.004, .02) * uSway;
  if (uLook.w > 0.) { vec2 q = (uv - uLook.xy) * vec2(uLook.z, 1.); float k = smoothstep(uLook.w * 1.5, uLook.w * .85, length(q)); uv -= uGaze * k; }
  vec2 tuv = uv; float inside = 1.;
  if (uTile > 0.) tuv = vec2(fract(uv.x * uTile + uShift), uv.y); 
  vec2 e = step(vec2(0.), uv) * step(uv, vec2(1.)); inside = uTile > 0. ? 1. : e.x * e.y;
  if (uTile > 0.) { tuv.y = min(tuv.y, .997); inside = step(0., uv.y); }
  vec2 s = mix(uBox.xy, uBox.zw, tuv), dx = dFdx(uv) * (uBox.zw - uBox.xy), dy = dFdy(uv) * (uBox.zw - uBox.xy);
  if (uTile > 0.) { dx.x *= uTile; dy.x *= uTile; }
  vec2 ik = textureGrad(uInkT, s, dx, dy).ra;
  vec2 mo = vec2(uMis * uPx) / uSize * (uBox.zw - uBox.xy);
  vec4 w = textureGrad(uWashT, s + mo, dx, dy);
  float t = (ik.y * 255. - 8.) / 247.;
  t += (vn(p / (9. * uPx)) - .5) * min(.05, uSoft * .8);
  float k = smoothstep(0., uSoft, uDraw * (1. + uSoft + .06) - t - .02);
  float ink = smoothstep(mix(.9, .16, k), mix(1., .78, k), ik.x) * step(.004, k);
  float fk = smoothstep(0., uSoft * 1.6, uFill * (1. + uSoft * 2.) - t - .02);
  float body = smoothstep(.25, .75, w.a) * fk;
  float mx = max(w.r, max(w.g, w.b)), mn = min(w.r, min(w.g, w.b)), sat = smoothstep(.25, .6, (mx - mn) / max(mx, .01));
  vec3 spot = mix(uRed, uGold, smoothstep(.42, .62, w.g / max(w.r, .01)));
  vec3 c = mix(uPaper, spot, sat);
  ink *= inside; body *= inside * (1. - uLines);
  float a = max(body, ink);
  vec3 col = mix(c, uInk, a > 0. ? ink / max(a, .001) : 0.);
  if (uFade > 0.) { float fd = smoothstep(1., 1. - uFade, uv.y + (vn(p / (40. * uPx)) - .5) * .25 * uFade), ll = abs(fract((p.y + sin(p.x / (60. * uPx)) * 4. * uPx) / (7. * uPx)) - .5) * 2.; a *= smoothstep(ll - .12, ll + .12, fd * 1.3 - .12); }
  a *= uAlpha * clipA(px());
  O = vec4(col * a, a);
}`;

/** Flat colour, ruled tone and panel borders. */
export const flatFS = head + noise + clip + `
uniform vec3 uA, uB; uniform float uAlpha, uTone0, uTone1, uY0, uY1, uPitch, uBorder, uWave, uVert, uDrift;
void main(){
  vec2 p = px(); vec3 c = uA;
  if (uPitch > 0.) {
    vec2 q = uVert > .5 ? p.yx : p;
    float w = (vn(vec2(q.x / (150. * uPx), q.y / (60. * uPx) + uT * .06)) - .5) * 22. + sin(q.x / (210. * uPx) + uT * .25) * 5. + (vn(q / (19. * uPx)) - .5) * 3.;
    float y = (q.y + uDrift + w * uWave * uPx) / (uPitch * uPx);
    float tone = mix(uTone0, uTone1, smoothstep(uY0, uY1, p.y + (vn(p / (120. * uPx)) - .5) * 190. * uPx));
    tone += (vn(vec2(q.x / (90. * uPx), floor(y) * 3.1)) - .5) * .34 * smoothstep(0., .1, tone) * smoothstep(1., .9, tone);
    float d = abs(fract(y) - .5) * 2., aa = fwidth(y) * 2.;
    float l = 1. - smoothstep(tone - aa, tone + aa * .6, d);
    if (tone <= .0) l = 0.; if (tone >= 1.) l = 1.;
    c = mix(uA, uB, l);
  }
  float a = uAlpha * clipA(p);
  if (uClip.z > 0. && uBorder > 0.) { float d = clipD(p); c = mix(c, uB, clamp(d + uBorder + .5, 0., 1.)); }
  O = vec4(c * a, a);
}`;

/** The chart. One shader is every map in the piece: land is a distance field, so coasts stay sharp at any scale. */
export const chartFS = head + noise + clip + `
uniform vec3 uCam; uniform vec2 uMid; uniform float uTilt, uF;        // x, y, px per unit; where the target sits on screen
uniform sampler2D uSdf1, uSdf2, uNames, uRip;
uniform vec4 uR1, uR2; uniform float uLevel, uGrow, uHas2, uNamesA;
uniform vec3 uSea, uSea2, uLand, uLine, uCoast, uBand, uBlankC, uSky, uOut, uRayC;
uniform vec4 uFlood;  // x, y, radius, softness: where the colour has got to
uniform float uRhumb, uRhumb2, uRhumbA, uGrid, uSheet, uWater, uTicks, uRipA, uSkyRays, uHot, uHotLen, uMargin;
uniform vec2 uRose, uSun; uniform vec4 uHead; uniform vec2 uSize;
const float TAU = 6.2831853;
float tex(sampler2D s, vec4 r, vec2 p){ vec2 q = (p - r.xy) / r.zw, c = clamp(q, .002, .998); return texture(s, vec2(c.x, 1. - c.y)).r + length((q - c) * r.zw); }
float ln(float d, float w, float fw){ return 1. - smoothstep(w * .5 * fw, (w * .5 + 1.) * fw, abs(d)); }
float rays(vec2 p, float n, float wpx, float upx){ float r = length(p), a = atan(p.x, p.y) / TAU * n, d = abs(fract(a + .5) - .5) / n * TAU * r; return 1. - smoothstep(wpx * .5, wpx * .5 + 1., d * upx); }
void main(){
  vec2 s = px() - uMid; s.y = -s.y;
  float c = cos(uTilt), sn = sin(uTilt), D = uF / uCam.z;
  vec3 fw = vec3(0., sn, -c), up = vec3(0., c, sn), eye = vec3(uCam.xy, 0.) - fw * D, rd = fw * uF + vec3(1, 0, 0) * s.x + up * s.y;
  float a = clipA(px());
  vec3 col; float t = -eye.z / min(rd.z, -1e-4);
  bool sky = rd.z >= -1e-4 || t > 4000.;
  float horizonPx = (uMid.y - px().y) - uF * c / max(sn, 1e-3);   // px above the horizon
  vec3 hit = eye + rd * t; vec2 p = hit.xy;
  float upx = uCam.z * D * uF / max(dot(hit - eye, fw), 1e-3) / uF * 1.;  // px per unit here
  upx = uF / max(dot(hit - eye, fw), 1e-3);
  float hz = smoothstep(26., 2., upx * .55);
  if (sky) {
    col = uSky;
    vec2 q = px() - uSun; q.y = -q.y;
    float r = length(q) / uPx, an = atan(q.x, q.y) / TAU * 64.;
    float w = .5 + .5 * sin(uT * .35 + floor(an + .5) * 1.7);
    float ra = 1. - smoothstep(.0, 1.2, abs(fract(an + .5) - .5) * TAU / 64. * length(q) - mix(.5, 1.6, mod(floor(an + .5), 2.)) * uPx);
    col = mix(col, uRayC, ra * smoothstep(0., 1., (uSkyRays * 2200. * (.6 + .4 * w) - r) / 80.) * .8);
  } else {
    float rip = uRipA > 0. ? texture(uRip, gl_FragCoord.xy / uRes).r * uRipA : 0.;
    vec2 pr = p; 
    float rough = (fbm(p * 1.7) - .47) * .2 + (fbm(p * 6.) - .47) * .07 + (fbm(p * 19.) - .47) * .035;
    float d1 = tex(uSdf1, uR1, p) + rough + uLevel * (.55 + .9 * fbm(p * .55 + 3.));
    float d = d1;
    if (uHas2 > .5) { float d2 = tex(uSdf2, uR2, p) + rough * .7; d2 += (1. - uGrow) * (.9 + 1.6 * fbm(p * .8)); d = min(d, d2); }
    float fl = uFlood.z - length(p - uFlood.xy) + (fbm(p * .9) - .5) * uFlood.w + (vn(p * 9.) - .5) * uFlood.w * .12;
    float wash = clamp(fl * upx * .5 + .5, 0., 1.);
    // sea
    float sd = max(d - rough * (1. - exp(-max(d, 0.) * 2.6)), 0.) + rip * .42;
    vec3 sea = mix(uSea, uSea2, 1. - smoothstep(.16, .17, d + rip * .2));
    vec3 ground = mix(uBlankC, sea, wash);
    vec3 line = mix(uCoast, uLine, wash);
    col = ground;
    // lines part around lettering, as they would under a burin
    float hush = 1.; vec2 nq = (p - uR1.xy) / uR1.zw; if (uNamesA > 0. && all(greaterThan(nq, vec2(0.))) && all(lessThan(nq, vec2(1.)))) hush = 1. - uNamesA * smoothstep(.02, .16, textureLod(uNames, vec2(nq.x, 1. - nq.y), 4.6).r);
    // rhumb lines
    float W = uPx * 1.1;
    vec2 q = p - uRose; float r = length(q);
    float rr = rays(q, 32., W, upx) * smoothstep(0., .6, uRhumb - r);
    float big = rays(q, 8., W * 1.9, upx) * smoothstep(0., .6, uRhumb - r);
    float sec = 0.;
    if (uRhumb2 > 0.) for (int i = 0; i < 8; i++) { float an = (float(i) + .5) / 8. * TAU; vec2 c2 = uRose + vec2(sin(an), cos(an)) * 10.5; vec2 q2 = p - c2; sec = max(sec, rays(q2, 16., W * .8, upx) * smoothstep(0., .6, uRhumb2 - length(q2))); }
    float far = clamp(upx / 14. , 0., 1.);
    col = mix(col, line, max(max(rr * .55, big * .9), sec * .3) * uRhumbA * far * hush * smoothstep(0., .2, r - .2));
    // small engraved waves, lifting and settling
    if (uTicks > 0.) { vec2 g = vec2(.62, .34), cell = floor(p / g); vec2 j = h22(cell) - .5; vec2 l = (p / g - cell - .5 - j * .45) * g; float on = step(.52, h21(cell + 9.)); float yy = l.y - .022 * sin(l.x * 26. + uT * 1.3 + j.x * 40.) - rip * .25; float m = ln(yy, 1.2 * uPx, 1. / upx) * smoothstep(.13, .07, abs(l.x)); col = mix(col, line, m * on * uTicks * .6 * smoothstep(.75, 1.4, d) * smoothstep(16., 46., upx / uPx)); }
    // waterlines: the old engravers' answer to a coast, made to move
    if (uWater > 0.) { float k = pow(sd * 10.5, .7), ff = k - uT * .16 + rip * 1.6, fwk = max(fwidth(k), 1e-4) ; float m = ln(fract(ff) - .5, (1.5 - .07 * k) * uPx, fwk) * (1. - smoothstep(.25, .6, fwk)); float fade = exp(-k * .13) * 1.15 * smoothstep(13., 8., k); col = mix(col, line, clamp(m * fade, 0., 1.) * uWater * step(0., d) * hush); }
    // the same ripples far from any coast
    float open = smoothstep(.02, .25, abs(rip)); float rl = ln(fract(rip * 9.) - .5, 1.2 * uPx, max(fwidth(rip * 9.), 1e-4)); col = mix(col, line, rl * open * .65 * step(.3, d) * smoothstep(.4, 1.2, d));
    // land
    float dl = -d;
    vec3 land = uLand;
    land = mix(land, uBand, (1. - smoothstep(.066, .078, dl + (vn(p * 26.) - .5) * .04)) * .95);
    float hatch = ln(fract(p.y * 24. + vn(p * 4.) * .3) - .5, .9 * uPx, 24. / upx) * (1. - smoothstep(.03, .13, dl + (vn(vec2(p.x * 11., floor(p.y * 24.))) - .5) * .13)) * smoothstep(34., 60., upx / uPx);
    land = mix(land, uCoast, hatch * .7);
    col = mix(col, land, clamp(dl * upx + .5, 0., 1.));
    col = mix(col, uCoast, ln(d - .004, 1.9 * uPx, 1. / upx));
    if (uNamesA > 0.) { vec2 n = (p - uR1.xy) / uR1.zw; if (all(greaterThan(n, vec2(0.))) && all(lessThan(n, vec2(1.)))) { vec2 v = texture(uNames, vec2(n.x, 1. - n.y)).rg; col = mix(col, d < 0. ? uCoast : line, v.r * uNamesA); } }
    if (uGrid > 0.) { vec2 g = abs(fract(p / 2. + .5) - .5) * 2. * upx; float m = 1. - smoothstep(.4 * uPx, .4 * uPx + 1., min(g.x, g.y)); col = mix(col, mix(uCoast, uLine, wash), m * .28 * uGrid * step(0., d)); }
    // the course
    if (uHot > 0.) { vec2 dir = uHead.xy; float al = dot(q, dir), ac = abs(dot(q, vec2(-dir.y, dir.x))); float m = (1. - smoothstep(1.6 * uPx, 1.6 * uPx + 1., ac * upx)) * step(0., al) * step(al, uHotLen); col = mix(col, vec3(.898, .27, .169), m * uHot); }
    col = mix(col, uSea, smoothstep(.2, 1., 1. - clamp(upx / (9. * uPx), 0., 1.)) * .85);
    // the sheet, its margin and its scale bars
    if (uSheet > 0.) {
      vec2 hs = uSize * .5, b = abs(p - hs) - hs; float db = max(b.x, b.y);
      float nl = step(-.62, db);
      vec3 mc = uMargin > 0. ? uBlankC : col;
      if (db > -.62) { col = mc;
        float l = max(ln(db + .6, 1.6 * uPx, 1. / upx), max(ln(db + .4, 1. * uPx, 1. / upx), ln(db + .16, 2.4 * uPx, 1. / upx)));
        float along = b.x > b.y ? p.y : p.x; float bar = step(.5, fract(along * .5)) * step(-.4, db) * step(db, -.28) + step(.5, fract(along * .5 + .5)) * step(-.28, db) * step(db, -.16);
        col = mix(col, uCoast, max(l, bar)); }
      float sh = clamp(db * upx + .5, 0., 1.);
      float shadow = smoothstep(.5, 0., max(b.x - .05, b.y + .02)) * .0;
      col = mix(col, uOut * (1. - shadow), sh);
    }
  }
  O = vec4(col * a, a);
}`;

/** Wind-driven rain. Stop the clock and shorten the strokes, and it is a sky. */
export const rainFS = head + noise + clip + `
uniform float uLen, uSpeed, uSlant, uAlpha, uTwinkle, uDens; uniform vec3 uC; uniform vec2 uOff;
float seg(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, d = b - a; float h = clamp(dot(q, d) / max(dot(d, d), 1e-5), 0., 1.); return length(q - d * h); }
void main(){
  vec2 p = px() / uPx; float m = 0.;
  vec2 dir = normalize(vec2(-uSlant, 1.)); vec2 nx = vec2(dir.y, -dir.x);
  for (int L = 0; L < 3; L++) {
    float z = 1. + float(L) * .75; vec2 q = vec2(dot(p + uOff * z, nx), dot(p + uOff * z, dir)) / z;
    vec2 g = vec2(46., 190.); float col = floor(q.x / g.x); q.y -= uSpeed * (1. + h21(vec2(col, float(L))) * .5) + h21(vec2(col, 5.)) * 190.;
    vec2 cell = floor(q / g); vec2 h = h22(cell + float(L) * 31.); if (h21(cell + 70.) > uDens) continue;
    vec2 c = (cell + vec2(.1 + .8 * h.x, .5)) * g; float len = mix(0., (40. + 110. * h.y) * .5, uLen);
    float tw = mix(1., .55 + .45 * sin(uT * (1. + h.x * 2.) + h.y * 40.), uTwinkle);
    float w = mix(1.5 + 2.2 * h.x * h.x, 1.1, uLen) / z * .9;
    float d = seg(q, c - vec2(0, len), c + vec2(0, len)) * z;
    float s = 1. - smoothstep(w, w + 1. / uPx * 1.4, d);
    if (uLen < .3) { vec2 o = (q - c) * z; float r = length(o); float big = step(.78, h.x) * (1. - uLen / .3); s = max(s, big * (1. - smoothstep(0., 1.2, min(abs(o.x), abs(o.y)) * (1. + r * .22) - .5 + r * .06)) * step(r, 10.)); }
    m = max(m, s * tw * mix(1., .75, float(L) * .5));
  }
  float a = m * uAlpha * clipA(px()); O = vec4(uC * a, a);
}`;

/** A pen line, or a rope: triangles with a running length. */
export const lineVS = `#version 300 es
in vec4 aL; uniform vec2 uRes; out vec2 vL; void main(){ vL = aL.zw; vec2 c = aL.xy / uRes * 2. - 1.; gl_Position = vec4(c.x, -c.y, 0., 1.); }`;
export const lineFS = head + noise + clip + `
in vec2 vL; uniform vec3 uC; uniform float uW, uDash, uLen, uAlpha, uTwist, uTaper; uniform vec3 uC2;
void main(){
  float w = uW; if (uTaper > 0.) w *= .7 + .5 * vn(vec2(vL.x * .02, 2.)) ;
  float a = 1. - smoothstep(w * .5 - .7, w * .5 + .7, abs(vL.y)); 
  if (uDash > 0.) { float f = fract(vL.x / uDash); a *= smoothstep(.0, .06, f) * smoothstep(.62, .56, f); }
  a *= 1. - smoothstep(uLen - 1., uLen, vL.x);
  vec3 c = uC; if (uTwist > 0.) c = mix(uC, uC2, smoothstep(.42, .5, abs(fract(vL.x / uTwist + vL.y / uW * .6) - .5)));
  a *= uAlpha * clipA(px()); O = vec4(c * a, a);
}`;

/** Water: one wave equation under every sheet of the chart. */
export const ripFS = head + `
uniform sampler2D uS; uniform vec2 uTexel; uniform vec4 uDrop[4]; uniform vec2 uMove; uniform float uAsp;
void main(){
  vec2 uv = gl_FragCoord.xy * uTexel; vec2 m = uv + uMove;
  vec2 c = texture(uS, m).rg;
  float n = texture(uS, m + vec2(uTexel.x, 0)).r + texture(uS, m - vec2(uTexel.x, 0)).r + texture(uS, m + vec2(0, uTexel.y)).r + texture(uS, m - vec2(0, uTexel.y)).r;
  float v = c.g + (n * .25 - c.r) * 1.15; v *= .984; float h = (c.r + v) * .994;
  for (int i = 0; i < 4; i++) { vec2 d = (uv - uDrop[i].xy) * vec2(uAsp, 1.); h += uDrop[i].w * exp(-dot(d, d) / (uDrop[i].z * uDrop[i].z)); }
  vec2 e = smoothstep(vec2(0.), vec2(.02), uv) * smoothstep(vec2(0.), vec2(.02), 1. - uv); h *= e.x * e.y;
  O = vec4(clamp(h, -1.5, 1.5), v, 0., 1.);
}`;

/** Lays one scene over another, then prints the result. */
export const compFS = head + noise + `
uniform sampler2D uA, uB; uniform float uMode, uK, uVel, uFlash, uGrain; uniform vec2 uAt; uniform float uRad;
vec3 A(vec2 uv){ return texture(uA, uv).rgb; }
vec3 B(vec2 uv){ return texture(uB, uv).rgb; }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes; vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec3 c; vec2 sh = vec2(0., uVel / uRes.y); 
  if (uMode < .5) c = vec3(A(uv + sh).r, A(uv).g, A(uv - sh * .6).b);
  else if (uMode < 1.5) { // through the pupil
    vec2 q = p - uAt; float an = atan(q.y, q.x), d = length(q) + (vn(vec2(an * 24., floor(uT * 7.))) - .5) * 7. * uPx;
    float m = 1. - smoothstep(uRad - 1., uRad + 1., d); c = mix(A(uv), B(uv), m);
  } else if (uMode < 2.5) { // scraped away: strokes of the burin, from the horizon up
    vec2 q = p / uPx; float lane = floor((q.x + (vn(q / 60.) - .5) * 26. + q.y * .1) / 5.); float n = h21(vec2(lane, 1.)), n2 = vn(vec2(lane * .06, 4.)), seg = floor(q.y / (60. + 90. * n));
    float th = (1. - abs(p.y / uRes.y - .62) * 1.15) * .8 + (n - .5) * .32 + (n2 - .5) * .5 + (h21(vec2(lane, seg)) - .5) * .12;
    float k = uK * 2.1 - .75; float w = smoothstep(0., .16, k + th - .62); float x = abs(fract((q.x + (vn(q / 60.) - .5) * 26. + q.y * .1) / 5.) - .5) * 2.;
    float m = w >= 1. ? 1. : 1. - smoothstep(w - .12, w + .12, x); m *= step(.002, w); c = mix(A(uv), B(uv), m);
  } else { // a new sheet laid over the old one
    float y = uRes.y * (1. - uK); if (p.y > y) { c = B(uv + vec2(0., (1. - uK) * 0.)); } else { c = A(uv + vec2(0., -uK * .18)); float d = (y - p.y) / uPx; c *= mix(1., .55, exp(-d / 16.) * .8 * step(.001, uK)); }
    if (p.y > y) { float d = (p.y - y) / uPx; if (d < 1.6 && uK < .999) c = vec3(.067, .094, .114); }
  }
  // the press: tooth, a little uneven inking, a breath of vignette
  float g = h21(gl_FragCoord.xy + fract(floor(uT * 8.) * .37) * 91.) - .5; float tooth = vn(p / (1.6 * uPx)) - .5 + (vn(p / (5. * uPx)) - .5) * .7;
  c += (g * .022 + tooth * .032) * uGrain; c = mix(c, c * (1. - .05 * vn(p / (240. * uPx))), uGrain);
  vec2 v = uv - .5; c *= 1. - dot(v, v) * .16 * uGrain;
  c = mix(c, vec3(.953, .918, .847), uFlash);
  O = vec4(c, 1.);
}`;
