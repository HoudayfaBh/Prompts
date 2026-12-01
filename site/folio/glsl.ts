const POSE = /* glsl */ `
uniform float uPhase, uAmp, uBend, uBendY, uFlare, uT, uFlow, uSide;

// How the whole animal bends: an arc behind the head, with the swimming wave running down it.
vec3 spine(vec3 q, out float ang) {
  float u = max(0., q.x + .42), k = abs(uBend) < .002 ? .002 : uBend;
  ang = k * u;
  vec3 p = q;
  float grow = .10 + smoothstep(-.5, 1.7, q.x) * 1.35;
  float w = uAmp * grow * sin(q.x * 2.6 - uPhase);
  float off = q.z + w;
  if (u > 0.) { p.x = -.42 + sin(ang) / k; p.z = (1. - cos(ang)) / k; } else p.z = 0.;
  p.x -= sin(ang) * off; p.z += cos(ang) * off;
  p.y += uBendY * u * u * .5;
  ang += uAmp * grow * cos(q.x * 2.6 - uPhase) * 2.2;
  return p;
}
vec2 rot(vec2 d, float a) { float c = cos(a), s = sin(a); return vec2(c * d.x - s * d.y, s * d.x + c * d.y); }
`;

export const BODY_VS = /* glsl */ `
${POSE}
varying vec2 vUv; varying vec3 vN, vP; varying float vX;
void main() {
  float a; vec3 p = spine(position, a);
  vec3 n = normal; n = vec3(n.x * cos(a) - n.z * sin(a), n.y, n.z * cos(a) + n.x * sin(a));
  vUv = uv; vX = position.x;
  vec4 w = modelMatrix * vec4(p, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const LOOK = /* glsl */ `
uniform float uDark, uWire, uAlpha, uShadow; uniform vec3 uWarm, uNet;
vec3 fit(vec3 c) { return c / max(1., max(c.r, max(c.g, c.b))); }
vec3 spectrum(float t) { return (.5 + .5 * cos(6.2832 * (t + vec3(.62, .38, .10)))) * vec3(.8, .42, 1.); }
`;

export const BODY_FS = /* glsl */ `
${LOOK}
uniform sampler2D uMap;
varying vec2 vUv; varying vec3 vN, vP; varying float vX;
void main() {
  float a = uAlpha;
  if (uShadow > .5) { gl_FragColor = vec4(0., 0., 0., a); return; }
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN);
  vec3 tex = texture2D(uMap, vUv).rgb;
  // scales as relief, read from the picture itself
  float h = dot(texture2D(uMap, vUv, 1.).rgb, vec3(.33));
  vec3 sx = dFdx(vP), sy = dFdy(vP);
  vec3 g = cross(sy, N) * dFdx(h) + cross(N, sx) * dFdy(h);
  float det = max(abs(dot(sx, cross(sy, N))), 1e-7);
  N = normalize(N - clamp(g / det * .035, -.45, .45));
  float ndv = max(dot(N, V), 0.);
  vec3 L = normalize(vec3(-.45, .85, .7)), R = reflect(-V, N);
  float key = max(dot(N, L) * .6 + .4, 0.);
  float box = smoothstep(.55, .95, R.y * .8 + R.z * .45 - R.x * .18);
  float strip = smoothstep(.06, .0, abs(R.y + .28)) * smoothstep(.1, .8, R.z);
  vec3 c = tex * (.52 + .85 * key);
  c += tex * spectrum(ndv * .9 + vX * .25 + h * .25) * (.2 + .7 * pow(1. - ndv, 1.5)) * .55;
  float scaly = smoothstep(-.75, -.45, vX);
  c += (vec3(.45, .72, 1.) * box * (.16 + h * .75) + vec3(.6, .7, 1.) * strip * .12) * mix(.45, 1., scaly);
  float rim = pow(1. - ndv, 3.2);
  c += uWarm * rim * (.25 + .75 * smoothstep(-.4, .7, N.x * .6 - N.y * .5)) * mix(.35, 1., uDark) * mix(.12, 1., smoothstep(-1.02, -.6, vX));
  c *= mix(.72, 1., smoothstep(-.9, .1, N.y));
  // wet eye
  vec2 e = (vUv - vec2(.1118, .4714)) * vec2(930., 280.);
  float eye = 1. - smoothstep(22., 27., length(e));
  c += eye * smoothstep(.93, .97, dot(R, normalize(vec3(-.35, .62, .75)))) * vec3(1., .96, .9);
  c = mix(c, uNet * .25, uWire * .86);
  a *= 1. - uWire * .55;
  gl_FragColor = vec4(fit(c) * a, a);
}`;

export const FIN_VS = /* glsl */ `
${POSE}
attribute vec2 aSt, aBase, aDs, aDt; attribute float aKind;
uniform float uMirror;
varying vec2 vUv, vSt; varying vec3 vN, vP, vT; varying float vKind;

vec3 fin(vec2 p, vec2 st) {
  float s = st.x, t = st.y, open = uFlare, shut = 1. - open, t2 = t * t;
  vec3 q = vec3(p, 0.);
  float lag = uPhase - t * 1.5;
  if (aKind < 1.5) {                                            // tail: a fan that can close, in pleats
    vec2 C = vec2(.58, 0.), d = p - C; float r = length(d), an = atan(d.y, d.x);
    float fold = sin(s * 62.) * shut * .055 * smoothstep(.1, .8, t);
    an *= mix(.36, 1.05, open); r *= mix(1.1, 1., open);
    an += .05 * t * sin(t * 2.4 - uT * 1.1 + an);
    q = vec3(C + r * vec2(cos(an), sin(an)), fold);
    q.z += t2 * uFlow * (.23 * sin(s * 6.3 + t * 2.6 - uT * 1.25) + .125 * sin(s * 15. - t * 2. + uT * 1.7) + .045 * sin(s * 31. + t * 4. - uT * 2.3));
    q.z += t * t2 * .16 * uFlow * cos((s - .5) * 3.1 + uT * .6);
    q.z += uAmp * t * 1.5 * sin(q.x * 2.2 - lag);
    q.x -= t2 * .10 * uFlow * (1. - cos((s - .5) * 5. + uT * .8)) * .5;
  } else if (aKind < 3.5) {                                     // dorsal and anal: sails that lie back
    float up = aKind < 2.5 ? 1. : -1.;
    vec2 d = p - aBase;
    d = rot(d, -up * (shut * (1.05 - .45 * s) + .06 * t * sin(uT * 1.3 + s * 3.)));
    q = vec3(aBase + d * mix(1., 1. - .1 * s, shut), 0.);
    q.z += t2 * uFlow * (.16 * sin(s * 5.4 - uT * 1.4 * up + t * 2.2) + .075 * sin(s * 14. - uT * 2. + t * 3.) + .035 * sin(s * 30. + uT * 2.4));
    q.z += sin(s * 46.) * shut * .03 * t + uAmp * t * .8 * sin(q.x * 2.4 - lag);
    q.z -= uSide * t2 * .5;
  } else if (aKind < 4.5) {                                     // two streamers under the chest
    vec2 d = rot(p - aBase, .5 * shut + .10 * t * sin(uT * 1.5 + t * 2.));
    q = vec3(aBase + d, 0.);
    q.z += (s - .5) * .03 + t2 * (.12 * sin(uT * 1.7 + t * 3. + uMirror) - uSide * .45);
  } else {                                                      // the small fans that do the hovering
    vec2 d = p - aBase; float beat = sin(uT * 7.5 + uMirror * 1.4);
    float out_ = .62 + .42 * beat, r = length(d);
    q.x = aBase.x + d.x * cos(out_); q.y = aBase.y + d.y * (1. + .16 * beat) + r * .25 * beat * t;
    q.z = uMirror * (.095 + d.x * sin(out_) + t * .05 * sin(uT * 7.5 - t * 2.5 + s * 2.));
  }
  return q;
}
void main() {
  float a, b, c, e = .006;
  vec2 stS = aSt + vec2(e * 1.2, 0.), stT = aSt + vec2(0., e * 1.2);
  float a0; vec3 p = spine(fin(position.xy, aSt), a0);
  // steps along the two directions of the cloth give its normal
  float ls = aKind < 1.5 ? mix(.25, 2.6, aSt.y) : (aKind < 3.5 ? 1.1 : .12), lt = aKind < 1.5 ? 1. : (aKind < 3.5 ? .75 : .5);
  vec3 ps = spine(fin(position.xy + aDs * e, aSt + vec2(e / ls, 0.)), b);
  vec3 pt = spine(fin(position.xy + aDt * e, aSt + vec2(0., e / lt)), c);
  mat3 M = mat3(modelMatrix);
  vT = normalize(M * (pt - p)); vN = normalize(M * cross(ps - p, pt - p));
  vUv = uv; vSt = aSt; vKind = aKind;
  vec4 w = modelMatrix * vec4(p, 1.); vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const FIN_FS = /* glsl */ `
${LOOK}
uniform sampler2D uMap; uniform float uBend, uFlow;
varying vec2 vUv, vSt; varying vec3 vN, vP, vT; varying float vKind;
void main() {
  vec4 tex = texture2D(uMap, vUv);
  float small = step(4.5, vKind);
  // the source is hotter than cloth is: pull the magenta back towards violet and wine
  float mg = max(min(tex.r, tex.b) - tex.g, 0.); tex.rgb -= vec3(.20, 0., .10) * mg;
  float lum = dot(tex.rgb, vec3(.3, .5, .2));
  float a = tex.a * mix(.70, 1., smoothstep(.12, .55, lum + (1. - vSt.y) * .18));
  if (small > .5) {                                             // the little fans are clearer than the rest
    float off = abs(vSt.x - .5) * 2.;
    float round_ = 1. - smoothstep(.80, .97, vSt.y + .30 * off * off * off);
    float ray = .62 + .38 * smoothstep(.35, .75, abs(fract(vSt.x * 9. + .25 * sin(vSt.x * 12.)) - .5) * 2.);
    a = round_ * mix(.62, .26, smoothstep(.0, .9, vSt.y)) * ray * (.35 + .65 * smoothstep(0., .12, vSt.y));
    tex.rgb = mix(mix(vec3(.16, .24, .95), vec3(.66, .34, .95), smoothstep(.1, .8, vSt.y)), vec3(1., .52, .34), smoothstep(.62, 1., vSt.y)) * (.75 + .35 * ray);
  }
  if (a < .004) discard;
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN), T = normalize(vT);
  float ndv = abs(dot(N, V));
  // looked at edge-on there is more cloth in the way
  float thick = 1. - pow(1. - min(a, .995), 1. / max(ndv, .22));
  if (uShadow > .5) { gl_FragColor = vec4(0., 0., 0., thick * uAlpha * .8); return; }
  if (dot(N, V) < 0.) N = -N;
  vec3 L = normalize(vec3(-.4, .8, .75)), B = normalize(vec3(.5, -.25, -.8));
  float front = max(dot(N, L), 0.), through = max(dot(-N, B), 0.);
  vec3 c = tex.rgb * (.42 + .60 * front + .30 * through);
  c = mix(c, c * c * 1.25, (1. - ndv) * .42);                   // folds go deeper in colour
  float tip = smoothstep(.45, 1., vSt.y);
  c += tex.rgb * uWarm * through * (.10 + .26 * tip) * (1. - a * .35);
  // sheen: light caught along the rays, and a thin film that turns with the angle
  float th = dot(T, normalize(L + V)), ks = pow(sqrt(max(1. - th * th, 0.)), 46.);
  float film = pow(1. - ndv, 2.);
  c += spectrum(ndv * 1.15 + vSt.y * .35 + vSt.x * .3) * film * (.26 + .2 * tex.rgb);
  c += (vec3(.55, .70, 1.) * .4 + tex.rgb * .6) * ks * smoothstep(.15, .75, dot(N, normalize(L + V))) * .26;
  c *= mix(.80, 1., smoothstep(0., .16, vSt.y));
  float al = thick * uAlpha;
  float glow = uDark * (tip * .10 + film * .10);
  c = mix(c, uNet * .25, uWire * .9); al *= 1. - uWire * .72;
  gl_FragColor = vec4(fit(c) * al + tex.rgb * glow * al * (1. - uWire), al);
}`;

export const NET_FS = /* glsl */ `
uniform vec3 uNet; uniform float uWire, uAlpha;
void main() { float a = uWire * uAlpha * .8; gl_FragColor = vec4(uNet * a, a); }`;

export const QUAD_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
export const BLUR_FS = /* glsl */ `
uniform sampler2D uMap; uniform vec2 uStep; varying vec2 vUv;
void main() {
  float s = 0., w = 0.;
  for (int i = -7; i <= 7; i++) { float k = exp(-float(i * i) / 22.); s += texture2D(uMap, vUv + uStep * float(i)).a * k; w += k; }
  gl_FragColor = vec4(0., 0., 0., s / w);
}`;
export const SHADE_FS = /* glsl */ `
uniform sampler2D uMap; uniform vec2 uOff; uniform vec3 uInk; uniform float uK; varying vec2 vUv;
void main() { float a = texture2D(uMap, vUv - uOff).a * uK; gl_FragColor = vec4(uInk * a, a); }`;

export const CARD_VS = /* glsl */ `
uniform float uR, uA, uW, uH, uRush, uGrow; varying vec2 vUv; varying float vA;
void main() {
  vUv = uv;
  vec2 p = position.xy * vec2(uW, uH) * uGrow;
  float a = uA - p.y / uR; vA = a;
  p.x *= 1. - abs(uRush) * .035 * (1. - cos((uv.y - .5) * 3.14159));
  vec4 w = modelMatrix * vec4(p.x, -sin(a) * uR, (cos(a) - 1.) * uR, 1.);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const CARD_FS = /* glsl */ `
uniform vec4 uCut; uniform vec2 uRes;
uniform sampler2D uMap; uniform float uW, uH, uDim, uShow, uRatio, uPar; uniform vec3 uTint; varying vec2 vUv; varying float vA;
void main() {
  vec2 s = vec2(uW, uH), p = abs((vUv - .5) * s) - s * .5; float r = .26;
  float d = length(max(p + r, 0.)) - r, aa = fwidth(d);
  float a = (1. - smoothstep(-aa, aa * .5, d)) * uShow;
  if (abs(uCut.z) > .5) {                                       // while the next page is being pulled over
    float v = 1. - gl_FragCoord.y / uRes.y, k = (v - uCut.w) * 1.2;
    float e = uCut.x * uRes.x + (sin(v * 4.2 + uCut.y * 5.) * 26. + sin(v * 9. - uCut.y * 7.) * 12.) * uRes.y / 900. - k * k * uCut.z * uRes.x * .24;
    if (gl_FragCoord.x < e) discard;
  }
  if (a < .01) discard;
  float ra = (uW / uH) / uRatio; vec2 q = vUv - .5;
  q *= ra > 1. ? vec2(1., 1. / ra) : vec2(ra, 1.);
  q = q * .975 + .5 + vec2(0., uPar * .012);
  vec3 c = texture2D(uMap, q).rgb;
  float far = smoothstep(.12, 1.05, abs(vA));
  c = mix(c, uTint, far * .82) * mix(1., .78, far);
  gl_FragColor = vec4(c * a, a);
}`;

export const GROUND_VS = /* glsl */ `attribute vec2 p; varying vec2 v; void main() { v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
export const GROUND_FS = /* glsl */ `precision highp float;
uniform vec2 uRes, uPtr; uniform float uT, uMode, uLift; uniform vec3 c0, c1, c2, c3, c4; uniform vec3 uFish; uniform vec4 uRing; uniform float uGlow; varying vec2 v;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float asp = uRes.x / uRes.y; vec2 p = (v + vec2(0., uLift) - .5) * vec2(asp, 1.);
  float t = uT * .09;
  vec2 w = vec2(noise(p * 1.15 + t), noise(p * 1.15 + 7.3 - t * 1.2)) - .5;
  vec2 q = p + w * .42 + (uPtr - .5) * vec2(-.07, .05);
  // a ring of light goes out from where the water was touched
  vec2 rp = (v - uRing.xy) * vec2(asp, 1.); float rd = length(rp), rr = uRing.z * 1.15;
  float ring_ = exp(-pow((rd - rr) / (.07 + rr * .13), 2.)) * uRing.w;
  q += normalize(rp + 1e-4) * ring_ * .16;
  float narrow = min(asp, 1.75);
  // a dark room in the middle, lit from its edges: strongest bottom left, again top right
  float d = length((q - vec2(.08, .06)) * vec2(1.62 / narrow, 1.12));
  float ring = smoothstep(.30, 1.12, d);
  float bl = smoothstep(.10, 1.12, dot(q, normalize(vec2(-.70, -.72))) * 1.25 / max(narrow * .62, mix(1.28, .9, smoothstep(.8, 1.3, narrow))));
  float tr = smoothstep(.34, 1.15, dot(q, normalize(vec2(.86, .52))) * min(1.5 / narrow, 1.45));
  float edge = smoothstep(.34, .62, abs(q.y + .02)) * smoothstep(.1, .7, abs(q.x) / narrow + .25);
  float heat = ring * (.22 + bl * 1.05 + tr * .42) + bl * bl * .55 + edge * .16;
  heat += (1. - smoothstep(.75, 1.1, narrow)) * smoothstep(-.36, -.52, q.y) * .55;
  heat *= 1. - uMode * .34;
  // long, smooth steps: dark, glow, highlight, and the light itself only in the corner
  vec3 c = mix(c0, c0 * .55 + c1 * .34, smoothstep(.0, .30, heat));
  c = mix(c, c1, smoothstep(.16, .62, heat));
  c = mix(c, c2, smoothstep(.56, 1.04, heat));
  c = mix(c, c3, smoothstep(.98, 1.56, heat) * (1. - uMode * .5));
  c = mix(c, c4, smoothstep(.05, .85, tr) * .62 * (1. - smoothstep(.2, .7, bl)));
  float room = smoothstep(.95, .05, length(p - w * .3)) * uMode;
  c = mix(c, mix(c0, c1, .42), room * .55);
  // the fish lights the water round it
  float f = length((v - uFish.xy) * vec2(asp, 1.)) / max(uFish.z, .05);
  c += (c1 * .55 + c4 * .12) * exp(-f * f * 2.6) * (.30 + .55 * uGlow);
  c += (c1 * .75 + c2 * .35) * ring_ * .66 * (1. - smoothstep(.25, .95, max(c.r, c.g)) * .9);
  c += (hash(gl_FragCoord.xy + fract(uT) * 61.) - .5) * .020;
  gl_FragColor = vec4(c, 1.);
}`;
