// BELOW: everything on the GPU.
//   helmet   code-made (helmet.ts), baked ambient occlusion, a sun shadow map, and a material
//            that finishes copper, brass, glass and plate under caustic light from the surface
//   water    a wave-equation height field the cursor writes into; it bends the whole picture
//   print    one pass that composes water, wordmark, helmet, shafts and snow, then prints the
//            result in four inks (petrol, turquoise, brass, ivory) through a blue-noise grain
import * as THREE from 'three';
import { buildHelmet, type Helmet } from './helmet';

const GLSL_NOISE = /* glsl */ `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
// caustic web (after the classic tileable water caustic); returns ~0..1, sharp bright filaments
float caustic(vec2 p, float t){
  p = mod(p, 6.28318) - 250.;
  vec2 i = p; float c = 1.; float inten = .005;
  for (int n = 0; n < 4; n++){
    float tt = t * (1. - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1. / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 4.; c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 8.), 0., 2.);
}
`;

// the water as seen from inside it: Snell's window above, turquoise scatter, dark below.
// rough widens the window's edge, which stands in for a prefiltered environment
const GLSL_ENV = /* glsl */ `
uniform float uDepth;   // 0 shallow .. 1 no daylight
vec3 waterEnv(vec3 d, float rough){
  float up = d.y;
  float day = 1. - uDepth;
  vec3 deep = vec3(.002, .018, .024);
  vec3 mid = vec3(.05, .14, .14) * (.25 + .75 * day);
  vec3 c = mix(deep, mid, smoothstep(-.7, .55, up));
  float cw = .66;
  float w = smoothstep(cw - .05 - rough * .5, cw + .03 + rough * .25, up);
  vec3 sky = vec3(1.9, 1.75, 1.45) * day;
  // the window's edge carries the brightest, greenest ring
  float rim = exp(-pow((up - cw) / (.035 + rough * .3), 2.)) * day;
  c = mix(c, sky, w * (.55 + .45 * day));
  c += vec3(.35, .62, .55) * rim * .9;
  return c;
}
`;

const helmetVert = /* glsl */ `
${GLSL_NOISE}
attribute float zone;
varying vec4 vNz;
attribute float ao;
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vLN;
varying float vZone; varying float vAO; varying vec2 vUv; varying vec4 vSh;
uniform mat4 shadowMat;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vL = position; vLN = normal;
  vZone = zone; vAO = ao; vUv = uv;
  vSh = shadowMat * w;
  // material noise per vertex: grime, run-off streaks, verdigris breakup, patina tint
  vNz = vec4(fbm(position * 3.1 + 4.), fbm(vec3(position.x * 7., position.y * 1.2, position.z * 7.)), fbm(position * 14. + 2.), fbm(position * 22.));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const helmetFrag = /* glsl */ `
precision highp float;
${GLSL_NOISE}
${GLSL_ENV}
uniform float uTime;
uniform vec3 uSun;          // toward the sun
uniform vec3 uCam;
uniform sampler2D uShadow;
uniform vec2 uShadowTexel;
uniform sampler2D uPlate;
uniform vec3 uLampPos; uniform vec3 uLampDir; uniform float uLamp;
uniform float uGlassDark;   // pressed up to the faceplate, it is just a dark window
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vLN;
varying float vZone; varying float vAO; varying vec2 vUv; varying vec4 vSh;
varying vec4 vNz;

float shadowAt(vec4 sc){
  vec3 p = sc.xyz / sc.w * .5 + .5;
  if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) return 1.;
  float s = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    float d = texture2D(uShadow, p.xy + vec2(x, y) * uShadowTexel * 1.6).r;
    s += step(p.z - .0025, d);
  }
  return s / 9.;
}
float D_GGX(float NdH, float a){ float a2 = a * a; float d = NdH * NdH * (a2 - 1.) + 1.; return a2 / (3.14159 * d * d); }

void main(){
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCam - vW);
  float zone = floor(vZone + .5);

  // ---- material
  float ao = clamp(vAO, 0., 1.);
  float cav = 1. - smoothstep(.25, .8, ao);                // 1 in crevices
  float streak = vNz.y; // run-off streaks fall down
  float grime = vNz.x;
  vec3 albedo; float metal = 1.; float rough;
  if (zone < .5) {            // copper, aged
    albedo = mix(vec3(.80, .46, .30), vec3(.55, .30, .19), smoothstep(.35, .75, grime));
    rough = mix(.28, .5, grime);
  } else if (zone < 1.5) {    // brass
    albedo = mix(vec3(.95, .78, .44), vec3(.72, .55, .27), smoothstep(.4, .8, grime));
    rough = mix(.18, .36, grime);
  } else if (zone < 2.5) {    // glass
    albedo = vec3(.04); rough = .04; metal = 0.;
  } else if (zone < 3.5) {    // maker's plate
    vec4 pl = texture2D(uPlate, vUv);
    albedo = mix(vec3(.93, .80, .5), vec3(.02, .1, .11), pl.a);
    rough = mix(.22, .7, pl.a);
    metal = 1. - pl.a;
  } else {                    // inside: dark
    albedo = vec3(.015, .03, .03); rough = .8; metal = 0.;
  }
  // verdigris: in the crevices and in the streaks that run down from them
  float verd = 0.;
  if (zone < 1.5 || zone > 2.5 && zone < 3.5) {
    verd = clamp(cav * 1.25 + smoothstep(.58, .78, streak) * .45 * (1. - ao * .5), 0., 1.);
    verd *= smoothstep(.3, .6, vNz.z) * .8 + .2;
    verd = smoothstep(.25, .85, verd);
  }
  vec3 patina = mix(vec3(.18, .42, .38), vec3(.36, .62, .55), vNz.w);
  albedo = mix(albedo, patina, verd);
  metal = mix(metal, 0., verd);
  rough = mix(rough, .85, verd);

  // ---- light
  float day = 1. - uDepth;
  vec3 L = normalize(uSun);
  float NdV = max(dot(N, V), 1e-3);
  vec3 R = reflect(-V, N);
  // caustics: projected straight down from the surface, in world space, so they slide as it turns
  vec2 cp = (vW.xz - vW.y * L.xz / L.y) * 5.;
  float c1 = caustic(cp, uTime * .55);
  float c2 = caustic(cp * 1.37 + 3.1, uTime * .47 + 2.);
  float cst = smoothstep(.05, .9, c1 * .75 + c2 * .55) * 1.3;
  float sh = shadowAt(vSh);
  float NdL = max(dot(N, L), 0.);
  vec3 sun = vec3(1.3, 1.2, 1.0) * (.16 + cst * 2.1) * sh * day;

  vec3 F0 = mix(vec3(.04), albedo, metal);
  vec3 F = F0 + (1. - F0) * pow(1. - NdV, 5.);
  float specOcc = mix(.25, 1., smoothstep(.1, .7, ao));
  vec3 col = vec3(0.);
  // environment
  col += waterEnv(R, rough) * F * specOcc;
  col += (1. - metal) * albedo * waterEnv(N, 1.) * .55 * ao;
  // sun
  vec3 H = normalize(L + V);
  float a = max(.03, rough * rough);
  float spec = D_GGX(max(dot(N, H), 0.), a) * .12;
  col += sun * NdL * (F * spec + (1. - metal) * albedo / 3.14159 * 2.2);
  // a little sheen from the caustic light even on metal facing away (scatter in the water)
  col += albedo * cst * NdL * sh * day * ao * .5;

  // glass: deep, with a sharp reflection of the window and a faint far glow
  if (zone > 1.5 && zone < 2.5) {
    float fr = .04 + .96 * pow(1. - NdV, 5.);
    col = vec3(.004, .03, .036) + waterEnv(R, .02) * (fr * 1.4 + .06);
  }

  // diver's lamp (the descent): a cone from near the camera
  if (uLamp > .001) {
    vec3 toL = uLampPos - vW; float dl = length(toL); vec3 Ll = toL / dl;
    float cone = smoothstep(.986, .998, dot(-Ll, normalize(uLampDir)));
    float att = 1. / (1. + dl * dl * .012);
    float nl = max(dot(N, Ll), 0.);
    vec3 Hl = normalize(Ll + V);
    float sl = D_GGX(max(dot(N, Hl), 0.), max(.04, rough * rough)) * .25;
    vec3 lamp = vec3(1.3, 1.15, .9) * cone * att * uLamp * 4.;
    col += lamp * nl * (F * sl + (1. - metal) * albedo / 3.14159 * 2.) ;
    col += lamp * F * .12 * ao + vec3(1.3, 1.15, .9) * F * smoothstep(.95, .99, dot(-Ll, normalize(uLampDir))) * att * uLamp * .06;
    if (zone > 1.5 && zone < 2.5) col += lamp * pow(max(dot(reflect(-Ll, N), V), 0.), 120.) * 2.;
  }

  if (zone > 1.5 && zone < 2.5) col = mix(col, vec3(.001, .006, .008), uGlassDark);
  col *= mix(.55, 1., ao);
  // the water between us and it
  float dist = length(uCam - vW);
  vec3 fogc = vec3(.012, .085, .1) * (.25 + .75 * day);
  col = mix(col, fogc, clamp(1. - exp(-dist * .012), 0., 1.) );
  gl_FragColor = vec4(col, 1.);
}`;

// depth for the shadow map and the occlusion bake (float, in [0,1])
const depthVert = /* glsl */ `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const depthFrag = /* glsl */ `precision highp float; void main(){ gl_FragColor = vec4(gl_FragCoord.z, 0., 0., 1.); }`;

// ---------------------------------------------------------------- water (height field)
const waveFrag = /* glsl */ `
precision highp float;
uniform sampler2D uPrev;
uniform vec2 uTexel;
uniform vec2 uA; uniform vec2 uB;   // stroke in sim pixels
uniform float uRad; uniform float uAmt; uniform float uDamp;
uniform vec4 uDrop;                  // x, y, radius, amount: a single drop (arrival, taps)
varying vec2 vUv;
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0., 1.); return length(pa - ba * h); }
void main(){
  vec4 c = texture2D(uPrev, vUv);
  float n = texture2D(uPrev, vUv + vec2(uTexel.x, 0)).r + texture2D(uPrev, vUv - vec2(uTexel.x, 0)).r
          + texture2D(uPrev, vUv + vec2(0, uTexel.y)).r + texture2D(uPrev, vUv - vec2(0, uTexel.y)).r;
  float h = (n * .5 - c.g) * uDamp;
  vec2 p = vUv / uTexel;
  float d = seg(p, uA, uB);
  h += uAmt * exp(-d * d / (uRad * uRad));
  float dd = length(p - uDrop.xy);
  h += uDrop.w * exp(-dd * dd / (uDrop.z * uDrop.z));
  // keep the edges still
  vec2 e = min(vUv, 1. - vUv) / uTexel;
  h *= smoothstep(0., 6., min(e.x, e.y));
  gl_FragColor = vec4(h, c.r, 0., 1.);
}`;

// ---------------------------------------------------------------- particles
const snowVert = /* glsl */ `
uniform float uTime; uniform float uSize; uniform sampler2D uWave; uniform vec2 uRes; uniform float uStir; uniform float uRise; uniform float uAmt;
attribute vec4 seed;
varying float vA;
void main(){
  vec3 p = position;
  float t = uTime;
  p.y = mod(p.y - t * (.03 + seed.x * .05) + uRise * (.6 + seed.w * .8) + 2.5, 5.) - 1.3;
  p.x += sin(t * .23 + seed.y * 6.28) * .15 + sin(t * .7 + seed.z * 6.) * .03;
  p.z += cos(t * .19 + seed.x * 6.28) * .12;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  // stirred by the water: follow its slope on screen
  vec2 suv = gl_Position.xy / gl_Position.w * .5 + .5;
  vec2 tx = 1. / uRes;
  float hx = texture2D(uWave, suv + vec2(tx.x, 0)).r - texture2D(uWave, suv - vec2(tx.x, 0)).r;
  float hy = texture2D(uWave, suv + vec2(0, tx.y)).r - texture2D(uWave, suv - vec2(0, tx.y)).r;
  gl_Position.xy += vec2(hx, hy) * uStir * gl_Position.w;
  float d = -mv.z;
  gl_PointSize = uSize * (0.6 + seed.w * 1.4) / d;
  vA = (.25 + seed.w * .5) * smoothstep(1., 3., d) * (1. - smoothstep(9., 13., d)) * uAmt;
}`;
const snowFrag = /* glsl */ `
precision highp float;
uniform float uDay;
varying float vA;
void main(){
  vec2 c = gl_PointCoord - .5; float r = length(c);
  float a = smoothstep(.5, .1, r) * vA;
  gl_FragColor = vec4(vec3(.5, .62, .58) * a * (.35 + .65 * uDay), 0.);
}`;

const bubbleVert = /* glsl */ `
attribute vec4 iPos; // xyz, radius
attribute float iAlpha;
varying vec2 vC; varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(iPos.xyz, 1.);
  mv.xy += position.xy * iPos.w * 2.;
  vC = position.xy; vA = iAlpha;
  gl_Position = projectionMatrix * mv;
}`;
const bubbleFrag = /* glsl */ `
precision highp float;
uniform float uDay; uniform float uLamp;
varying vec2 vC; varying float vA;
void main(){
  float r = length(vC) * 2.;
  if (r > 1.) discard;
  float rim = smoothstep(.62, .95, r) * (1. - smoothstep(.95, 1., r));
  float hi = smoothstep(.28, .05, length(vC - vec2(-.16, .18)));
  float lo = smoothstep(.25, .05, length(vC - vec2(.14, -.2))) * .35;
  float a = (rim * .85 + hi + lo + .05) * vA;
  vec3 c = mix(vec3(.55, .85, .8), vec3(1.6, 1.5, 1.3), hi) * (.4 + .6 * max(uDay, uLamp));
  gl_FragColor = vec4(c * a, a * .5);
}`;

// ---------------------------------------------------------------- print pass
const printFrag = /* glsl */ `
precision highp float;
${GLSL_NOISE}
uniform sampler2D uScene;   // premultiplied, linear
uniform sampler2D uBg;
uniform sampler2D uWave;
uniform sampler2D uWord;
uniform sampler2D uBlue;
uniform vec2 uRes;          // device px
uniform vec2 uWaveTexel;
uniform float uTime;
uniform float uDepth;
uniform float uDpr;
uniform float uGrain;       // grain cell, device px
uniform float uRefract;     // px per unit slope
uniform float uSway;
uniform float uInk;         // 1 print, 0 continuous (debug)
uniform vec2 uShaftFrom;    // uv of the point the shafts fan out from
uniform float uIntro;
uniform vec3 uRamp[12];     // cool 0..5, warm 6..11
uniform float uLamp; uniform vec2 uLampUv;
uniform vec4 uPort;          // centre, radius (device px), on
uniform float uWordAmt;
uniform float uBgAmt;
varying vec2 vUv;

vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }

void main(){
  vec2 px = gl_FragCoord.xy;
  vec2 uv = vUv;
  float day = 1. - uDepth;

  // the water surface between us and everything
  float h = texture2D(uWave, uv).r;
  float hx = texture2D(uWave, uv + vec2(uWaveTexel.x, 0)).r - texture2D(uWave, uv - vec2(uWaveTexel.x, 0)).r;
  float hy = texture2D(uWave, uv + vec2(0, uWaveTexel.y)).r - texture2D(uWave, uv - vec2(0, uWaveTexel.y)).r;
  float lap = texture2D(uWave, uv + vec2(uWaveTexel.x, 0)).r + texture2D(uWave, uv - vec2(uWaveTexel.x, 0)).r
            + texture2D(uWave, uv + vec2(0, uWaveTexel.y)).r + texture2D(uWave, uv - vec2(0, uWaveTexel.y)).r - 4. * h;
  vec2 slope = vec2(hx, hy);
  // and a slow swell, always there, very small
  float t = uTime;
  vec2 sway = vec2(sin(uv.y * 7.1 + t * .55) + .5 * sin(uv.y * 17.3 - t * .8 + uv.x * 3.),
                   cos(uv.x * 5.3 + t * .43) + .5 * cos(uv.x * 13.1 + t * .7 - uv.y * 2.)) * uSway;
  vec2 off = (slope * uRefract + sway) / uRes;
  // inside the helmet, only the water beyond the glass moves
  float pd = length(px - uPort.xy);
  float pin = uPort.w > .5 ? smoothstep(uPort.z + 1.5, uPort.z - 1.5, pd) : 1.;
  off *= pin;

  // scene, split a little by wavelength where the water bends it
  vec4 sG = texture2D(uScene, uv + off);
  float sR = texture2D(uScene, uv + off * 1.25).r;
  float sB = texture2D(uScene, uv + off * .75).b;
  vec4 sc = vec4(sR, sG.g, sB, sG.a);

  // ---- open water behind (half resolution: rgb water, a the shafts)
  vec4 Bg = texture2D(uBg, uv + off * .8);
  vec3 bg = Bg.rgb * uBgAmt;
  float aspect = uRes.x / uRes.y;
  // ---- the wordmark, in the water behind the helmet
  vec2 wq = uv + off * 1.1;
  float wm = texture2D(uWord, wq).a;
  // caustic light passing over it
  vec2 wc = wq * vec2(aspect, 1.) * 5.;
  float cw = wm > .01 ? caustic(wc, t * .4) * .8 + caustic(wc * 1.3 + 2., t * .33) * .5 : 0.;
  vec3 wmc = vec3(.05, .2, .21) * (.12 + .88 * day * day) + vec3(.4, .48, .4) * cw * .16 * day;
  wm *= uWordAmt;
  bg = mix(bg, wmc, wm * uIntro);

  vec3 shaft = vec3(.25, .5, .46) * Bg.a * .26 * day * uBgAmt;
  vec3 col = bg * (1. - sc.a) + sc.rgb;
  col += shaft * (1. - sc.a * .55) * (1. - wm * uIntro * .75);
  // the lamp in the deep lights the silt around where it points
  if (uLamp > .001) {
    vec2 ld = (uv - uLampUv) * vec2(aspect, 1.);
    col += vec3(.16, .2, .17) * exp(-dot(ld, ld) * 9.) * uLamp * (1. - sc.a * .7) * uBgAmt;
  }

  // where the water is moving, its crests catch the light, and its focus brightens what is under it
  vec3 nrm = normalize(vec3(-slope * 3.2, 1.));
  float glint = pow(max(dot(nrm, normalize(vec3(-.35, .55, .76))), 0.), 90.);
  col += vec3(1.1, 1.0, .82) * glint * .55 * (.3 + .7 * day);
  col *= 1. + clamp(-lap * 7., -.2, .6) * (.4 + .6 * day);

  // ---- the faceplate, seen from inside the helmet
  float metal = sc.a;
  if (uPort.w > .5) {
    float r = uPort.z;
    vec2 dir = (px - uPort.xy) / max(pd, 1.);
    vec2 lpx = uLampUv * uRes;
    float lampNear = exp(-dot(px - lpx, px - lpx) / (r * r * .3)) * uLamp;
    // breath fog and condensation on the inside of the glass
    float edge = smoothstep(r * .5, r, pd);
    float breath = .5 + .5 * sin(t * 1.15);
    col = mix(col, vec3(.06, .13, .13) * (.35 + .65 * day) + vec3(.1, .1, .08) * lampNear, edge * (.1 + .16 * breath * breath) * pin * uBgAmt);
    vec2 dc = px / (uDpr * 6.); vec2 di = floor(dc);
    float hd = hash12(di);
    float dd = length(fract(dc) - .5 - (vec2(hash12(di + 3.), hash12(di + 7.)) - .5) * .5);
    float drop = step(.8, hd) * smoothstep(.2 + hd * .1, .08, dd) * smoothstep(r * .62, r * .95, pd);
    col += vec3(.75, .8, .7) * drop * (.06 + .1 * day + lampNear * 1.1) * pin * uBgAmt;
    // the rim: a rounded brass lip, then the screws, then the dark copper of the bonnet
    float rw = r * .11;
    float u = (pd - r) / rw;
    if (u > 0.) {
      float a = atan(dir.y, dir.x);
      vec2 ldir = normalize(lpx - uPort.xy + 1e-3);
      float lip = 1. - smoothstep(1., 1.04, u);
      float n = clamp(u, 0., 1.);
      float shape = pow(sin(n * 3.14159), .6);
      float key = pow(max(dot(dir, ldir), 0.), 6.) * uLamp + pow(max(dot(dir, normalize(vec2(-.4, .9))), 0.), 4.) * .35 * day;
      vec3 brass = vec3(.55, .4, .2);
      vec3 rim = brass * (.05 + .35 * (1. - n) * (1. - n) + key * shape * 1.6 + .1 * shape * (.3 + .7 * day));
      // twelve screw heads around the middle of the lip
      float rm = r + rw * .52;
      float seg = 6.28318 / 12.;
      float ang = mod(a + seg * .5, seg) - seg * .5;
      vec2 sp = vec2(ang * rm, pd - rm);
      float scr = smoothstep(rw * .2, rw * .14, length(sp));
      rim = mix(rim, brass * (.1 + key * 2. + .3 * day) * (1. - smoothstep(0., rw * .17, length(sp - vec2(-rw * .05, rw * .05))) * .5), scr * lip);
      // inside the bonnet: dark copper, the glass's light on it, the lamp's spill
      vec3 inside = vec3(.03, .018, .011) * (.5 + .5 * exp(-(u - 1.) * .9)) + vec3(.02, .05, .05) * exp(-(u - 1.) * 2.5) * (.3 + .7 * day);
      inside += vec3(.06, .04, .02) * lampNear;
      inside *= .7 + .3 * fbm(vec3(px / (uDpr * 140.), 1.));
      col = mix(inside, rim, lip);
      metal = 1.;
    }
  }

  col *= uIntro;
  vec3 tm = aces(col * 1.15);
  tm = pow(tm, vec3(1. / 2.2));

  // ---- print: four inks through blue noise
  vec2 cell = floor(px / uGrain);
  float n1 = texture2D(uBlue, (cell + .5) / 64.).r;
  float n2 = texture2D(uBlue, (cell + vec2(17.5, 41.5)) / 64.).r;
  float lum = dot(tm, vec3(.3, .55, .15));
  float warm = clamp((tm.r - tm.b) * 3. + metal * smoothstep(.16, .38, lum) * .75 - max(0., tm.g - tm.r) * 3.5, 0., 1.);
  float tt = clamp(lum * 1.08, 0., 1.) * 5.;
  float i0 = floor(tt); float f = tt - i0;
  float idx = min(5., i0 + step(n1, f));
  bool w = warm > n2;
  vec3 ink = uRamp[0];
  for (int k = 0; k < 6; k++) if (float(k) == idx) ink = w ? uRamp[6 + k] : uRamp[k];
  vec3 outc = mix(tm, ink, uInk);
  // paper tooth, very slight
  outc *= .985 + .03 * hash12(cell * .73 + 3.);
  gl_FragColor = vec4(outc, 1.);
}`;


const bgFrag = /* glsl */ `
precision highp float;
${GLSL_NOISE}
uniform vec2 uRes; uniform float uTime; uniform float uDepth; uniform vec2 uShaftFrom;
uniform vec4 uWindow;   // centre uv, radius (in screen heights), amount
varying vec2 vUv;
void main(){
  vec2 uv = vUv; float t = uTime; float day = 1. - uDepth;
  vec2 q = uv;
  float aspect = uRes.x / uRes.y;
  vec3 top = vec3(.03, .17, .19), midc = vec3(.008, .06, .075), bot = vec3(.002, .014, .02);
  vec3 bg = mix(bot, midc, smoothstep(-.1, .6, q.y));
  bg = mix(bg, top, smoothstep(.55, 1.15, q.y));
  bg *= .2 + .8 * day;
  // glow of the surface far above
  vec2 g = (q - vec2(uShaftFrom.x, 1.15)) * vec2(aspect, 1.);
  bg += vec3(.08, .22, .21) * exp(-dot(g, g) * 2.6) * day;
  // drifting turbidity
  float turb = vnoise(vec3(q * vec2(aspect, 1.) * 2.2, t * .03)) * .65 + vnoise(vec3(q * vec2(aspect, 1.) * 5.1, t * .05 + 3.)) * .35;
  bg *= .82 + .36 * turb;

  // ---- light shafts, fanning from above
  vec2 sf = vec2((uv.x - uShaftFrom.x) * aspect, uv.y - uShaftFrom.y);
  float ang = atan(sf.x, -sf.y);
  float rad = length(sf);
  float sh = 0.;
  sh += smoothstep(.35, 1., vnoise(vec3(ang * 9., t * .07, 1.)));
  sh += smoothstep(.45, 1., vnoise(vec3(ang * 23., t * .11, 5.))) * .7;
  sh += smoothstep(.55, 1., vnoise(vec3(ang * 51., t * .15, 9.))) * .45;
  float spread = mix(1.2, 3.4, uWindow.w);
  sh *= exp(-rad * mix(.7, 1.4, uWindow.w)) * smoothstep(.0, .35, rad) * smoothstep(spread, spread - 1.3, abs(ang));

  // ---- Snell's window: the sky, squeezed into a circle overhead, its edge wobbling with the swell
  if (uWindow.w > .001) {
    vec2 wp = vec2((uv.x - uWindow.x) * aspect, uv.y - uWindow.y);
    float wr = length(wp);
    float wa = atan(wp.y, wp.x);
    float R = uWindow.z * (1. + .018 * sin(wa * 7. + t * .7) + .012 * sin(wa * 13. - t * 1.1) + .015 * (vnoise(vec3(wa * 4., t * .4, 2.)) - .5));
    float k = wr / R;
    // the sky, squeezed: pale overhead, greener toward the rim
    vec3 sky = mix(vec3(.4, .5, .46), vec3(.13, .3, .3), smoothstep(.05, 1., k * k));
    // the sun, off centre, with a soft halo
    vec2 sun = wp - vec2(.22, .1) * uWindow.z;
    float sd = dot(sun, sun) / (uWindow.z * uWindow.z);
    sky += vec3(2.2, 2., 1.5) * exp(-sd * 90.) + vec3(.2, .2, .15) * exp(-sd * 7.);
    // the surface itself: a moving net of bright and dark where the waves bend the sky
    vec2 cq = wp / uWindow.z * 3.2;
    float net = caustic(cq + vec2(t * .05, 0.), t * .35) * .6 + caustic(cq * 1.6 + 4., t * .28) * .4;
    sky *= .55 + 1.1 * net * smoothstep(1.02, .5, k);
    sky *= .9 + .2 * vnoise(vec3(wp * 6. / uWindow.z, t * .08));
    float inW = smoothstep(1.02, .97, k);
    float ring = exp(-pow((k - 1.) / .035, 2.));
    // outside the window the surface is a mirror of the deep: total internal reflection
    vec3 mirror = vec3(.02, .1, .11) * (.6 + .4 * exp(-(k - 1.) * 1.4));
    vec3 wcol = mix(mirror, sky, inW) + vec3(.3, .55, .5) * ring * .7;
    float amt = uWindow.w * smoothstep(1.6, 1., k);  // near the window it takes over the water
    bg = mix(bg, wcol, amt);
    bg += vec3(.06, .16, .15) * exp(-max(k - 1., 0.) * 2.) * uWindow.w;
  }
  

  gl_FragColor = vec4(bg, sh);
}`;

const quadVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

// ---------------------------------------------------------------- blue noise (void and cluster)
function blueNoise(N = 64): Uint8Array {
  const n = N * N, sigma = 1.6;
  const K = new Float32Array(n);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = Math.min(x, N - x), dy = Math.min(y, N - y);
    K[y * N + x] = Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
  }
  const E = new Float32Array(n), on = new Uint8Array(n), rank = new Int32Array(n);
  let rnd = 12345; const rand = () => ((rnd = (rnd * 1664525 + 1013904223) >>> 0) / 4294967296);
  const splat = (i: number, s: number) => { const ix = i % N, iy = (i / N) | 0; for (let y = 0; y < N; y++) { const ry = ((y - iy + N) % N) * N; const row = y * N; for (let x = 0; x < N; x++) E[row + x] += s * K[ry + ((x - ix + N) % N)]; } };
  const best = (want: number, max: boolean) => { let bi = -1, bv = max ? -1e9 : 1e9; for (let i = 0; i < n; i++) if (on[i] === want) { const v = E[i]; if (max ? v > bv : v < bv) { bv = v; bi = i; } } return bi; };
  const m = Math.floor(n * 0.1);
  for (let k = 0; k < m; k++) { let i; do i = (rand() * n) | 0; while (on[i]); on[i] = 1; splat(i, 1); }
  for (let it = 0; it < 400; it++) { const c = best(1, true); on[c] = 0; splat(c, -1); const v = best(0, false); if (v === c) { on[c] = 1; splat(c, 1); break; } on[v] = 1; splat(v, 1); }
  const init = on.slice(), E0 = E.slice();
  for (let r = m - 1; r >= 0; r--) { const c = best(1, true); on[c] = 0; splat(c, -1); rank[c] = r; }
  on.set(init); E.set(E0);
  for (let r = m; r < n; r++) { const v = best(0, false); on[v] = 1; splat(v, 1); rank[v] = r; }
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const v = Math.floor(((rank[i] + 0.5) / n) * 255); out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v; out[i * 4 + 3] = 255; }
  return out;
}

export const INKS = {
  cool: ['#041318', '#0b2f37', '#155056', '#3b7f7c', '#8fbcb0', '#efe6d3'],
  warm: ['#041318', '#14322f', '#55522c', '#a07a3a', '#d4b06a', '#f4e8c9'],
};

// ---------------------------------------------------------------- renderer
type Bubble = { p: THREE.Vector3; v: THREE.Vector3; r: number; age: number; life: number; ph: number };

export class Renderer {
  gl: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(22, 1, 0.1, 60);
  helmet!: Helmet;
  pivot = new THREE.Group();     // turns the helmet
  body = new THREE.Group();      // bobs
  mesh!: THREE.Mesh;
  mat!: THREE.ShaderMaterial;
  shadowRT: THREE.WebGLRenderTarget;
  shadowCam = new THREE.OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.1, 8);
  depthMat = new THREE.ShaderMaterial({ vertexShader: depthVert, fragmentShader: depthFrag, side: THREE.DoubleSide });
  sceneRT!: THREE.WebGLRenderTarget;
  waveA!: THREE.WebGLRenderTarget; waveB!: THREE.WebGLRenderTarget;
  waveMat: THREE.ShaderMaterial;
  printMat: THREE.ShaderMaterial;
  bgMat: THREE.ShaderMaterial;
  bgRT!: THREE.WebGLRenderTarget;
  quad: THREE.Mesh; quadScene = new THREE.Scene(); quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  snow!: THREE.Points;
  bubbles: Bubble[] = [];
  bubbleMesh!: THREE.InstancedMesh;
  bubblePos!: THREE.InstancedBufferAttribute; bubbleAlpha!: THREE.InstancedBufferAttribute;
  wordTex: THREE.CanvasTexture;
  wordCanvas = document.createElement('canvas');
  plateCanvas = document.createElement('canvas');
  w = 1; h = 1; dpr = 1; waveW = 1; waveH = 1; cell = 4;
  lite: boolean;

  constructor(public canvas: HTMLCanvasElement, lite: boolean) {
    this.lite = lite;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.gl.setClearColor(0x041318, 1);
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.gl.toneMapping = THREE.NoToneMapping;

    this.shadowRT = new THREE.WebGLRenderTarget(lite ? 768 : 1536, lite ? 768 : 1536, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });

    this.waveMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: waveFrag,
      uniforms: { uPrev: { value: null }, uTexel: { value: new THREE.Vector2() }, uA: { value: new THREE.Vector2(-99, -99) }, uB: { value: new THREE.Vector2(-99, -99) }, uRad: { value: 3.2 }, uAmt: { value: 0 }, uDamp: { value: 0.992 }, uDrop: { value: new THREE.Vector4(0, 0, 1, 0) } },
      depthTest: false, depthWrite: false,
    });

    const blue = new THREE.DataTexture(blueNoise(64), 64, 64, THREE.RGBAFormat);
    blue.wrapS = blue.wrapT = THREE.RepeatWrapping; blue.magFilter = blue.minFilter = THREE.NearestFilter; blue.needsUpdate = true;

    this.wordTex = new THREE.CanvasTexture(this.wordCanvas);
    this.wordTex.minFilter = THREE.LinearFilter; this.wordTex.generateMipmaps = false;

    // the print pass works in display values, so the inks go in as written
    const ramp = [...INKS.cool, ...INKS.warm].map((s) => new THREE.Color().setStyle(s, THREE.LinearSRGBColorSpace));
    this.printMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: printFrag,
      uniforms: {
        uScene: { value: null }, uBg: { value: null }, uWave: { value: null }, uWord: { value: this.wordTex }, uBlue: { value: blue },
        uRes: { value: new THREE.Vector2() }, uWaveTexel: { value: new THREE.Vector2() }, uTime: { value: 0 }, uDepth: { value: 0 },
        uDpr: { value: 1 }, uGrain: { value: 2 }, uRefract: { value: 60 }, uSway: { value: 0.9 }, uInk: { value: 1 },
        uShaftFrom: { value: new THREE.Vector2(0.62, 1.55) }, uIntro: { value: 0 }, uRamp: { value: ramp.map((c) => new THREE.Vector3(c.r, c.g, c.b)) },
        uLamp: { value: 0 }, uLampUv: { value: new THREE.Vector2(0.5, 0.5) }, uPort: { value: new THREE.Vector4(0, 0, 1, 0) }, uWordAmt: { value: 1 }, uBgAmt: { value: 1 },
      },
      depthTest: false, depthWrite: false,
    });
    this.bgMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: bgFrag,
      uniforms: { uRes: this.printMat.uniforms.uRes, uTime: this.printMat.uniforms.uTime, uDepth: this.printMat.uniforms.uDepth, uShaftFrom: this.printMat.uniforms.uShaftFrom, uWindow: { value: new THREE.Vector4(0.5, 1.6, 0.4, 0) } },
      depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.printMat);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    this.scene.add(this.body);
    this.body.add(this.pivot);
  }

  /** Build the helmet and everything that depends on it; returns once uploaded. */
  async build(onStep: (f: number) => void) {
    this.helmet = buildHelmet();
    onStep(0.35);
    await frame();
    const ao = this.bakeAO(this.helmet.geometry, this.lite ? 40 : 72);
    this.helmet.geometry.setAttribute('ao', new THREE.Float32BufferAttribute(ao, 1));
    onStep(0.7);
    await frame();
    this.drawPlate();
    const plateTex = new THREE.CanvasTexture(this.plateCanvas);
    plateTex.anisotropy = 8; plateTex.colorSpace = THREE.NoColorSpace;

    this.mat = new THREE.ShaderMaterial({
      vertexShader: helmetVert, fragmentShader: helmetFrag,
      uniforms: {
        uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0.28, 1, 0.42).normalize() }, uCam: { value: new THREE.Vector3() },
        uShadow: { value: this.shadowRT.texture }, uShadowTexel: { value: new THREE.Vector2(1 / this.shadowRT.width, 1 / this.shadowRT.height) },
        shadowMat: { value: new THREE.Matrix4() }, uPlate: { value: plateTex }, uDepth: { value: 0 },
        uLampPos: { value: new THREE.Vector3() }, uLampDir: { value: new THREE.Vector3(0, 0, -1) }, uLamp: { value: 0 }, uGlassDark: { value: 0 },
      },
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.helmet.geometry, this.mat);
    // pivot near the neck so it turns like a head on shoulders
    const pv = new THREE.Vector3(0, 0.95, 0);
    this.mesh.position.copy(pv).negate();
    this.pivot.position.copy(pv);
    this.pivot.add(this.mesh);

    this.makeSnow();
    this.makeBubbles();
    this.gl.compile(this.scene, this.camera);
    onStep(1);
  }

  drawPlate() {
    const c = this.plateCanvas; c.width = 1024; c.height = 512;
    const x = c.getContext('2d')!;
    x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = '#000';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '400 64px Marcellus, serif';
    x.letterSpacing = '10px';
    x.fillText('DEEP·SEA EXPLORATION', 512, 92);
    x.font = '400 196px Marcellus, serif';
    x.letterSpacing = '34px';
    x.fillText('BELOW', 530, 262);
    x.font = '400 46px Marcellus, serif';
    x.letterSpacing = '8px';
    x.fillText('No. 1872   ·   TESTED TO 400 FT', 512, 420);
    x.strokeStyle = '#000'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(150, 160); x.lineTo(874, 160); x.moveTo(150, 360); x.lineTo(874, 360); x.stroke();
  }

  drawWordmark(text: string, font: string, top: number, height: number, side: number) {
    const c = this.wordCanvas;
    const W = Math.round(this.w * this.dpr), H = Math.round(this.h * this.dpr);
    c.width = W; c.height = H;
    const x = c.getContext('2d')!;
    x.clearRect(0, 0, W, H);
    const d = this.dpr, track = 0.06;
    // measure letter by letter: canvas letterSpacing is not counted the same everywhere
    const widthAt = (size: number) => {
      x.font = `400 ${size}px ${font}`;
      let w = 0; for (const ch of text) w += x.measureText(ch).width;
      return w + size * track * (text.length - 1);
    };
    let size = height * d;
    size *= Math.min(1, ((this.w - side * 2) * d) / widthAt(size));
    const realW = widthAt(size);
    x.textBaseline = 'alphabetic';
    x.fillStyle = '#fff';
    const capTop = x.measureText('B').actualBoundingBoxAscent;
    let px = (W - realW) / 2;
    for (const ch of text) { x.fillText(ch, px, top * d + capTop); px += x.measureText(ch).width + size * track; }
    this.wordTex.needsUpdate = true;
    return { top, bottom: top + capTop / d, size: size / d };
  }

  /** Per-vertex ambient occlusion from depth maps rendered around the helmet. */
  bakeAO(geo: THREE.BufferGeometry, dirs: number) {
    const S = 512;
    const rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    const sc = new THREE.Scene();
    const m = new THREE.Mesh(geo, this.depthMat);
    sc.add(m);
    geo.computeBoundingSphere();
    const bs = geo.boundingSphere!;
    const r = bs.radius * 1.02;
    const cam = new THREE.OrthographicCamera(-r, r, r, -r, 0.01, r * 2 + 2);
    const pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute;
    const n = pos.count;
    const vis = new Float32Array(n), wsum = new Float32Array(n);
    const buf = new Float32Array(S * S * 4);
    const p = new THREE.Vector3(), q = new THREE.Vector3(), d = new THREE.Vector3(), nn = new THREE.Vector3();
    const golden = Math.PI * (3 - Math.sqrt(5));
    const prevTarget = this.gl.getRenderTarget();
    for (let k = 0; k < dirs; k++) {
      const y = 1 - ((k + 0.5) / dirs) * 2, rr = Math.sqrt(1 - y * y), th = golden * k;
      d.set(Math.cos(th) * rr, y, Math.sin(th) * rr);
      // the world below the helmet is open water: light comes mostly from above
      const skyW = 0.35 + 0.65 * Math.max(0, d.y * 0.5 + 0.5);
      cam.position.copy(bs.center).addScaledVector(d, r + 1);
      cam.up.set(Math.abs(d.y) > 0.99 ? 1 : 0, Math.abs(d.y) > 0.99 ? 0 : 1, 0);
      cam.lookAt(bs.center);
      cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      this.gl.setRenderTarget(rt);
      this.gl.setClearColor(0xffffff, 1);
      this.gl.clear();
      this.gl.render(sc, cam);
      this.gl.readRenderTargetPixels(rt, 0, 0, S, S, buf);
      const PM = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      const e = PM.elements;
      for (let i = 0; i < n; i++) {
        nn.set(nor.getX(i), nor.getY(i), nor.getZ(i));
        const c = nn.dot(d);
        if (c <= 0) { continue; }
        p.set(pos.getX(i), pos.getY(i), pos.getZ(i)).addScaledVector(nn, 0.004);
        // project (orthographic: w = 1)
        const x = e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12];
        const yy = e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13];
        const z = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14];
        const ix = Math.min(S - 1, Math.max(0, Math.floor((x * 0.5 + 0.5) * S)));
        const iy = Math.min(S - 1, Math.max(0, Math.floor((yy * 0.5 + 0.5) * S)));
        const depth = buf[(iy * S + ix) * 4];
        const zz = z * 0.5 + 0.5;
        const w = c * skyW;
        wsum[i] += w;
        if (zz <= depth + 0.0035) vis[i] += w;
      }
    }
    this.gl.setRenderTarget(prevTarget);
    this.gl.setClearColor(0x041318, 1);
    rt.dispose();
    void q;
    const ao = new Float32Array(n);
    for (let i = 0; i < n; i++) ao[i] = wsum[i] > 0 ? vis[i] / wsum[i] : 0;
    // smooth across shared positions (seams): average by quantised position
    const map = new Map<string, number[]>();
    for (let i = 0; i < n; i++) { const key = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`; let a = map.get(key); if (!a) map.set(key, (a = [])); a.push(i); }
    for (const a of map.values()) if (a.length > 1) { let s = 0; for (const i of a) s += ao[i]; s /= a.length; for (const i of a) ao[i] = s; }
    return ao;
  }

  makeSnow() {
    const N = this.lite ? 500 : 1300;
    const g = new THREE.BufferGeometry();
    const P = new Float32Array(N * 3), S = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      P[i * 3] = (Math.random() - 0.5) * 7; P[i * 3 + 1] = Math.random() * 5 - 1.3; P[i * 3 + 2] = (Math.random() - 0.5) * 9 - 0.5;
      S.set([Math.random(), Math.random(), Math.random(), Math.random() ** 2], i * 4);
    }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(S, 4));
    const m = new THREE.ShaderMaterial({
      vertexShader: snowVert, fragmentShader: snowFrag,
      uniforms: { uTime: { value: 0 }, uSize: { value: 30 }, uWave: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uStir: { value: 0.012 }, uDay: { value: 1 }, uRise: { value: 0 }, uAmt: { value: 1 } },
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.snow = new THREE.Points(g, m);
    this.snow.frustumCulled = false;
    this.snow.renderOrder = 2;
    this.scene.add(this.snow);
  }

  makeBubbles() {
    const MAX = 160;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.bubblePos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    this.bubbleAlpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
    this.bubblePos.setUsage(THREE.DynamicDrawUsage); this.bubbleAlpha.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.bubblePos); g.setAttribute('iAlpha', this.bubbleAlpha);
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      vertexShader: bubbleVert, fragmentShader: bubbleFrag,
      uniforms: { uDay: { value: 1 }, uLamp: { value: 0 } },
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.bubbleMesh = new THREE.Mesh(g, m) as unknown as THREE.InstancedMesh;
    this.bubbleMesh.frustumCulled = false;
    this.bubbleMesh.renderOrder = 3;
    this.scene.add(this.bubbleMesh);
  }

  /** World position of the exhaust spout, now. */
  exhaustWorld(out = new THREE.Vector3()) { return out.copy(this.helmet.exhaust.p).applyMatrix4(this.mesh.matrixWorld); }

  emit(p: THREE.Vector3, count: number, size: number, spread = 0.02, up = 0.25) {
    for (let i = 0; i < count; i++) {
      if (this.bubbles.length >= 160) this.bubbles.shift();
      const r = size * (0.35 + Math.random() ** 2 * 1.3);
      this.bubbles.push({
        p: p.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread)),
        v: new THREE.Vector3((Math.random() - 0.5) * 0.08, up * (0.5 + Math.random() * 0.6), (Math.random() - 0.5) * 0.08),
        r, age: -i * 0.035 * Math.random(), life: 3.5 + Math.random() * 3, ph: Math.random() * 6.28,
      });
    }
  }

  stepBubbles(dt: number) {
    let k = 0;
    const out: Bubble[] = [];
    for (const b of this.bubbles) {
      b.age += dt;
      if (b.age < 0) { out.push(b); continue; }
      if (b.age > b.life || b.p.y > 4) continue;
      // buoyancy toward a terminal speed that grows with size; a wobble side to side
      const term = 0.35 + b.r * 9;
      b.v.y += (term - b.v.y) * (1 - Math.exp(-dt * 1.8));
      b.v.x *= Math.exp(-dt * 1.2); b.v.z *= Math.exp(-dt * 1.2);
      b.p.addScaledVector(b.v, dt);
      b.p.x += Math.sin(b.age * (7 + b.r * 40) + b.ph) * dt * 0.06;
      b.p.z += Math.cos(b.age * (6 + b.r * 30) + b.ph) * dt * 0.04;
      b.r *= 1 + dt * 0.05;
      out.push(b);
    }
    this.bubbles = out;
    for (const b of this.bubbles) {
      if (b.age < 0) continue;
      const a = Math.min(1, b.age * 6) * (1 - Math.max(0, (b.age - b.life + 0.8) / 0.8));
      this.bubblePos.setXYZW(k, b.p.x, b.p.y, b.p.z, b.r);
      this.bubbleAlpha.setX(k, a);
      k++;
    }
    (this.bubbleMesh.geometry as THREE.InstancedBufferGeometry).instanceCount = k;
    this.bubblePos.needsUpdate = true; this.bubbleAlpha.needsUpdate = true;
  }

  resize(w: number, h: number) {
    this.w = w; this.h = h;
    this.dpr = Math.min(devicePixelRatio || 1, this.lite ? 1.5 : 2);
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(w, h, false);
    const W = Math.round(w * this.dpr), H = Math.round(h * this.dpr);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.sceneRT?.dispose();
    this.sceneRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 0, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.bgRT?.dispose();
    this.bgRT = new THREE.WebGLRenderTarget(Math.ceil(W / 2), Math.ceil(H / 2), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.printMat.uniforms.uBg.value = this.bgRT.texture;
    // wave grid: one cell per few css px
    this.cell = this.lite ? 5 : 3.5;
    this.waveW = Math.ceil(w / this.cell); this.waveH = Math.ceil(h / this.cell);
    this.waveA?.dispose(); this.waveB?.dispose();
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping } as const;
    this.waveA = new THREE.WebGLRenderTarget(this.waveW, this.waveH, o);
    this.waveB = new THREE.WebGLRenderTarget(this.waveW, this.waveH, o);
    for (const t of [this.waveA, this.waveB]) { this.gl.setRenderTarget(t); this.gl.setClearColor(0, 0); this.gl.clear(); }
    this.gl.setRenderTarget(null); this.gl.setClearColor(0x041318, 1);
    const u = this.printMat.uniforms;
    u.uRes.value.set(W, H); u.uDpr.value = this.dpr;
    u.uWaveTexel.value.set(1 / this.waveW, 1 / this.waveH);
    u.uGrain.value = Math.max(1, Math.round(this.dpr * 1.0));
    u.uRefract.value = 19 * this.dpr;
    u.uSway.value = 0.7 * this.dpr;
    this.waveMat.uniforms.uTexel.value.set(1 / this.waveW, 1 / this.waveH);
    if (this.snow) { (this.snow.material as THREE.ShaderMaterial).uniforms.uRes.value.set(this.waveW, this.waveH); (this.snow.material as THREE.ShaderMaterial).uniforms.uSize.value = 22 * this.dpr * (h / 900); }
  }

  /** Advance the water: a stroke from a to b (css px, y down), and an optional drop. */
  stepWater(a: THREE.Vector2 | null, b: THREE.Vector2 | null, amt: number, drop?: THREE.Vector4) {
    const u = this.waveMat.uniforms;
    if (a && b) { u.uA.value.set(a.x / this.cell, (this.h - a.y) / this.cell); u.uB.value.set(b.x / this.cell, (this.h - b.y) / this.cell); u.uAmt.value = amt; }
    else { u.uA.value.set(-999, -999); u.uB.value.set(-999, -999); u.uAmt.value = 0; }
    if (drop) u.uDrop.value.set(drop.x / this.cell, (this.h - drop.y) / this.cell, drop.z / this.cell, drop.w);
    else u.uDrop.value.set(-999, -999, 1, 0);
    u.uPrev.value = this.waveA.texture;
    this.quad.material = this.waveMat;
    this.gl.setRenderTarget(this.waveB);
    this.gl.render(this.quadScene, this.quadCam);
    [this.waveA, this.waveB] = [this.waveB, this.waveA];
  }

  renderShadow() {
    const L = (this.mat.uniforms.uSun.value as THREE.Vector3);
    const c = new THREE.Vector3(0, 0.9, 0).applyMatrix4(this.body.matrixWorld);
    this.shadowCam.position.copy(c).addScaledVector(L, 4);
    this.shadowCam.lookAt(c);
    this.shadowCam.updateMatrixWorld();
    this.mesh.material = this.depthMat;
    this.snow.visible = false; this.bubbleMesh.visible = false;
    this.gl.setRenderTarget(this.shadowRT);
    this.gl.setClearColor(0xffffff, 1);
    this.gl.clear();
    this.gl.render(this.scene, this.shadowCam);
    this.mesh.material = this.mat;
    this.snow.visible = true; this.bubbleMesh.visible = true;
    this.gl.setClearColor(0x041318, 1);
    this.mat.uniforms.shadowMat.value.multiplyMatrices(this.shadowCam.projectionMatrix, this.shadowCam.matrixWorldInverse);
  }

  render(time: number, log?: { scene: THREE.Scene; camera: THREE.Camera } | null) {
    this.scene.updateMatrixWorld();
    this.mesh.visible = !log;
    if (!log) this.renderShadow();
    const mu = this.mat.uniforms;
    mu.uTime.value = time;
    mu.uCam.value.copy(this.camera.position);
    const sm = this.snow.material as THREE.ShaderMaterial;
    sm.uniforms.uTime.value = time; sm.uniforms.uWave.value = this.waveA.texture;
    this.gl.setRenderTarget(this.sceneRT);
    this.gl.setClearColor(0x000000, 0);
    this.gl.clear();
    this.gl.render(this.scene, this.camera);
    if (log) { this.gl.autoClear = false; this.gl.render(log.scene, log.camera); this.gl.autoClear = true; }
    this.gl.setClearColor(0x041318, 1);
    const u = this.printMat.uniforms;
    u.uTime.value = time;
    this.quad.material = this.bgMat;
    this.gl.setRenderTarget(this.bgRT);
    this.gl.render(this.quadScene, this.quadCam);
    u.uScene.value = this.sceneRT.texture; u.uWave.value = this.waveA.texture; u.uTime.value = time;
    this.quad.material = this.printMat;
    this.gl.setRenderTarget(null);
    this.gl.render(this.quadScene, this.quadCam);
  }

  setDepth(d: number, lamp: number) {
    this.mat.uniforms.uDepth.value = d;
    this.printMat.uniforms.uDepth.value = d;
    this.mat.uniforms.uLamp.value = lamp;
    this.printMat.uniforms.uLamp.value = lamp;
    (this.snow.material as THREE.ShaderMaterial).uniforms.uDay.value = 1 - d;
    const bm = this.bubbleMesh.material as THREE.ShaderMaterial;
    bm.uniforms.uDay.value = 1 - d; bm.uniforms.uLamp.value = lamp;
  }
}

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
