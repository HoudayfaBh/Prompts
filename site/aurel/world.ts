import * as THREE from 'three';
import { ARCHES, ASPECT, DAWN_SUN, TAIL_K, MIST_BOTTOM, PINES_BOTTOM, type Layout, plates } from './timeline';

// The painted world: one full-screen pass. Plates are composited by their scroll positions;
// the water mirrors the night and the arcade by evaluating them again at the mirrored point.

const frag = /* glsl */ `
precision highp float;
uniform vec2 uRes; uniform float uAsp, uC, uT, uLite;
uniform vec2 uPtr;
uniform float uCw;
uniform float uDuskTop, uPinesTop, uNightTop, uArcTop, uWaterY, uMistTop, uDawnTop;
uniform float uWDusk, uHDusk, uWBand, uHPines, uHMist, uWNight, uHNight, uWArc, uHArc;
uniform sampler2D tDusk, tDawn, tNight, tPines, tMist, tArc, tMask, tW0, tW1, tW2;
uniform vec4 uBox[3];
uniform vec3 uHov;          // hover per arch, 0..1
uniform vec3 uWorldCol[3];  // each world's light
uniform float uArchAsp, uArcFrame;
uniform vec4 uDrops[10];    // ripples: x, worldY, t0, strength
uniform vec3 uPinesBottom, uMistBottom;
uniform vec2 uSun;
uniform float uTailK;
varying vec2 vUv;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }

vec2 plate(vec2 p, float w, float h, float top, float par) {
  float x0 = (uAsp - w) * .5 + uPtr.x * par;
  return vec2((p.x - x0) / w, (p.y - top + uPtr.y * par * .5) / h);
}
float tri(float x) { return abs(fract(x * .5) * 2. - 1.); } // 0..1..0 mirrored repeat

// ---- dusk: the hero sky, alive
vec3 dusk(vec2 p) {
  vec2 uv = plate(p, uWDusk, uHDusk, uDuskTop, .012);
  float sky = 1. - smoothstep(.55, .68, uv.y);
  vec2 w = vec2(fbm(uv * vec2(3., 6.) + vec2(uT * .02, 0.)), fbm(uv * vec2(3., 6.) + vec2(4.1, uT * .015))) - .5;
  uv += w * vec2(.006, .003) * sky;
  float lake = smoothstep(.71, .74, uv.y);
  lake *= smoothstep(.79, .82, uv.y) * (1. - smoothstep(.72, .76, uv.x) * (1. - smoothstep(.85, .88, uv.y)));
  uv.x += lake * .0008 * sin(uv.y * 900. + uT * 1.3 + fbm(uv * 40.) * 6.);
  vec3 c = texture2D(tDusk, uv).rgb;
  // the evening star breathes
  vec2 sd = (uv - vec2(.174, .087)) * vec2(uWDusk, uHDusk);
  c += vec3(1., .86, .62) * (.10 + .06 * sin(uT * 1.7)) * exp(-dot(sd, sd) * 2600.);
  return c;
}

// ---- night sky
vec3 night(vec2 p) {
  vec2 uv = plate(p, uWNight, uHNight, uNightTop, .02);
  float below = max(0., uv.y - .995);
  // above the painting the sky goes on: its cloudy middle, mirrored back and forth (no second moon)
  if (uv.y < 0.) { uv.y = .32 + .6 * tri(-uv.y / .6 + 1.); uv.x = 1. - uv.x; }
  uv.y = clamp(uv.y, .004, .995);
  vec3 c = texture2D(tNight, uv).rgb;
  // gold-leaf stars twinkle: specks brighter than their surroundings, each on its own beat
  vec3 around = texture2D(tNight, uv, 4.5).rgb;
  float star = smoothstep(.1, .28, dot(c - around, vec3(.4, .4, .2)));
  float beat = hash(floor(uv * vec2(90., 112.)));
  c += star * (c - around) * (.9 * sin(uT * (1.2 + 2.2 * beat) + 6.28 * beat));
  return c * (1. - min(below * 1.2, .55));
}

// ---- the arcade, its three windows and the light they throw on the stone
vec3 arcade(vec2 p, vec3 c) {
  vec2 uv = plate(p, uWArc, uHArc, uArcTop, .022);
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return c;
  vec4 a = texture2D(tArc, uv); a.rgb *= a.a; // stored straight, used premultiplied
  vec4 m = texture2D(tMask, uv);
  int id = uv.x < .374 ? 0 : uv.x < .623 ? 1 : 2;
  vec4 b = id == 0 ? uBox[0] : id == 1 ? uBox[1] : uBox[2];
  float hov = id == 0 ? uHov.x : id == 1 ? uHov.y : uHov.z;
  vec3 wc = id == 0 ? uWorldCol[0] : id == 1 ? uWorldCol[1] : uWorldCol[2];
  {
    vec2 q = (uv - b.xy) / (b.zw - b.xy) - .5;
    float zoom = .86 - .08 * hov;
    vec2 wuv = .5 + vec2(q.x * uArchAsp / ${ASPECT.world.toFixed(4)}, q.y) * zoom;
    wuv += vec2(uPtr.x * .035 * (1. + hov), clamp((uC - uArcFrame) * .1, -.07, .07) + uPtr.y * .02);
    wuv = clamp(wuv, .002, .998);
    vec3 w0 = texture2D(tW0, wuv).rgb, w1 = texture2D(tW1, wuv).rgb, w2 = texture2D(tW2, wuv).rgb; // outside any branch
    vec3 w = id == 0 ? w0 : id == 1 ? w1 : w2;
    // through the door the world is lit by its own light; at rest it is a little veiled by the night
    w = mix(w * vec3(.62, .66, .86) + c * .18, w * 1.06, .35 + .65 * hov);
    // a soft inner shadow along the stone
    float inner = smoothstep(0., .5, m.r);
    c = mix(c, w, m.r * mix(.92, 1., inner));
  }
  // grade the stone to moonlight; keep a warm memory in the highlights
  vec3 s = a.rgb;
  float l = dot(s, vec3(.3, .55, .15));
  vec3 moon = s * vec3(.46, .5, .74) + vec3(.03, .035, .07) * a.a;
  s = mix(moon, s * vec3(.95, .82, .7), smoothstep(.55, .95, l) * .35);
  // window light on the stone, mostly from the door the hand is at
  vec3 glow = vec3(0.);
  for (int i = 0; i < 3; i++) {
    float cx = (uBox[i].x + uBox[i].z) * .5;
    float h = i == 0 ? uHov.x : i == 1 ? uHov.y : uHov.z;
    float near = exp(-pow((uv.x - cx) / .14, 2.));
    glow += uWorldCol[i] * near * (.22 + 1.1 * h);
  }
  s += a.a * m.b * glow * (.55 + .45 * l);
  return c * (1. - a.a) + s;
}

vec3 mid(vec2 p) { return arcade(p, night(p)); }

// ---- the water under the arcade: a mirror of mid(), stirred by the hand
vec3 water(vec2 p) {
  float d = p.y - uWaterY;
  vec2 o = vec2(0.);
  float sc = 1. + d * 2.;
  o.x += .0035 * sc * (fbm(vec2(p.x * 2.2, (p.y + uCw) * 26.) + uT * vec2(.05, .35)) - .5);
  o.y += .006 * sc * (fbm(vec2(p.x * 1.4 + 9., (p.y + uCw) * 14.) + uT * vec2(-.04, .25)) - .5);
  for (int i = 0; i < 10; i++) {
    vec4 dr = uDrops[i];
    if (dr.w <= 0.) continue;
    float age = uT - dr.z;
    vec2 v = p - vec2(dr.x, dr.y - uCw);
    v.y *= 2.6; // seen at a slant
    float r = length(v);
    float front = age * .16;
    float ring = exp(-pow((r - front) / (.03 + age * .02), 2.)) * exp(-age * .9) * dr.w;
    o += normalize(v + 1e-5) * ring * .018 * sin((r - front) * 120.);
  }
  vec2 q = vec2(p.x + o.x, uWaterY - d + o.y * (1. + d * 3.));
  vec3 c = mid(q);
  float fres = mix(.88, .6, smoothstep(0., 1.4, d));
  vec3 deep = vec3(.03, .04, .1);
  c = mix(deep, c * vec3(.78, .84, 1.), fres);
  // a slight sheen where the steps meet the water
  c += vec3(.08, .07, .1) * exp(-d * 160.);
  return c;
}

// ---- dawn
vec3 dawn(vec2 p) {
  vec2 uv = plate(p, uWDusk, uHDusk, uDawnTop, .012);
  float sky = 1. - smoothstep(.55, .66, uv.y);
  vec2 w = vec2(fbm(uv * vec2(3., 6.) + vec2(uT * .02, 2.)), fbm(uv * vec2(3., 6.) + vec2(7.3, uT * .015))) - .5;
  uv += w * vec2(.006, .003) * sky;
  if (uv.y > 1.) uv.y = 2. - uv.y; // the misty water goes on below the painting
  // mist on the lake drifts; ripples only on open water below the islands
  float low = smoothstep(.72, .8, uv.y);
  uv.x += low * .0015 * (fbm(vec2(uv.x * 4. - uT * .03, uv.y * 30.)) - .5);
  uv.x += smoothstep(.86, .9, uv.y) * .0007 * sin(uv.y * 800. + uT * 1.1);
  vec3 c = texture2D(tDawn, clamp(uv, .001, .999)).rgb;
  vec2 sd = (uv - uSun) * vec2(uWDusk, uHDusk);
  c += vec3(1., .78, .5) * (.12 + .03 * sin(uT * .9)) * exp(-length(sd) * 9.);
  return c;
}

// ---- the two bands that carry one scene into the next: pines (into night) and mist (into dawn).
// Each is its painting, then the painting mirrored (so the join is seamless), turning into the mist
// painting upside down, so it ends in a hanging cloud edge. Alpha just under 1 counts as solid.
vec4 cut(vec4 a) { float k = smoothstep(0., .96, a.a); return vec4(a.rgb * k, k); }
vec4 band(vec2 p, sampler2D t, float top, float h, vec3 bottom, vec3 tint, vec3 rim, float drift, float par, float flipX) {
  vec2 uv = plate(p, uWBand, h, top, par);
  // every sample is taken before any branch: derivatives in divergent pixels draw lines at the joins
  float d = max(uv.y - 1., 0.) * h;                   // screen heights below the painted part
  vec4 paint = cut(texture2D(t, vec2(uv.x, clamp(uv.y, 0., 1.))));
  vec4 own = cut(texture2D(t, vec2(uv.x, 1. - d / h)));
  float mx = mix(uv.x, 1. - uv.x, flipX) + drift;
  vec2 m = vec2(mx, 1. - d / (uHMist * uTailK));      // the mist, flipped and squashed: dense first, billows last
  vec4 a = cut(texture2D(tMist, vec2(m.x, max(m.y, 0.))));
  if (uv.y < 0. || m.y < 0.) return vec4(0.);
  if (uv.y <= 1.) { paint *= smoothstep(0., .012, uv.y); float sb = smoothstep(.9, 1., uv.y); return vec4(paint.rgb + bottom * (1. - paint.a) * sb, max(paint.a, sb)); }
  own.rgb += bottom * (1. - own.a);
  float edge = smoothstep(.2, .85, a.a) * (1. - smoothstep(.85, 1., a.a));
  vec3 c = a.rgb * tint + rim * edge * a.a;
  if (flipX > .5) { // night cloud: the mist's light becomes moonlight, lapis to silver
    float l = dot(a.rgb / max(a.a, 1e-3), vec3(.3, .5, .2));
    c = mix(vec3(.045, .055, .14), vec3(.4, .43, .66), smoothstep(.3, .95, l)) * a.a + rim * edge * a.a;
  }
  float w = smoothstep(.02, .16, d);                  // from the mirrored painting into the cloud
  return vec4(mix(own.rgb * a.a, c, w), a.a);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes.y;
  vec3 c;
  float pinesTexBottom = uPinesTop + uHPines;
  float mistTexBottom = uMistTop + uHMist;
  if (p.y > mistTexBottom) {
    c = dawn(p);
  } else if (p.y < pinesTexBottom) {
    c = dusk(p);
  } else if (p.y > uWaterY) {
    c = water(p);
  } else {
    c = mid(p);
  }
  if (uPinesTop < 1. && pinesTexBottom + uHMist > 0.) {
    // under the pines the cloud is night cloud: deep lapis, its billows touched by the moon
    vec4 b = band(p, tPines, uPinesTop, uHPines, uPinesBottom, vec3(.23, .25, .4), vec3(.16, .17, .3), 0., .03, 1.);
    c = c * (1. - b.a) + b.rgb;
  }
  if (uMistTop < 1. && mistTexBottom + uHMist > 0.) {
    // under the mist the billows hang down, lit from below by the sun
    vec4 b = band(p, tMist, uMistTop, uHMist, uMistBottom, vec3(1.), vec3(.1, .07, .04), 0., .03, 0.);
    c = c * (1. - b.a) + b.rgb;
  }
  // canvas tooth and a soft vignette
  vec2 s = gl_FragCoord.xy / uRes;
  c *= 1. - .22 * pow(length((s - .5) * vec2(1.1, 1.3)), 2.2);
  c += (hash(gl_FragCoord.xy + fract(uT) * 31.) - .5) * .022;
  gl_FragColor = vec4(c, 1.);
}
`;

const vert = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export const DROPS = 10;

export class World {
  mesh: THREE.Mesh;
  u: Record<string, THREE.IUniform>;
  private drops: THREE.Vector4[] = Array.from({ length: DROPS }, () => new THREE.Vector4(0, 0, -99, 0));
  private dropAt = 0;

  constructor(tex: Record<string, THREE.Texture>, worldCols: THREE.Color[]) {
    const u: Record<string, THREE.IUniform> = {
      uRes: { value: new THREE.Vector2(1, 1) }, uAsp: { value: 1 }, uC: { value: 0 }, uCw: { value: 0 }, uT: { value: 0 }, uLite: { value: 0 },
      uPtr: { value: new THREE.Vector2() },
      uHov: { value: new THREE.Vector3() },
      uWorldCol: { value: worldCols.map((c) => new THREE.Vector3(c.r, c.g, c.b)) },
      uBox: { value: ARCHES.map((b) => new THREE.Vector4(...b)) },
      uArchAsp: { value: ((ARCHES[1][2] - ARCHES[1][0]) * ASPECT.arcade) / (ARCHES[1][3] - ARCHES[1][1]) },
      uArcFrame: { value: 0 },
      uDrops: { value: this.drops },
      uPinesBottom: { value: new THREE.Vector3(...PINES_BOTTOM) },
      uMistBottom: { value: new THREE.Vector3(...MIST_BOTTOM) },
      uSun: { value: new THREE.Vector2(...DAWN_SUN) },
      uTailK: { value: TAIL_K },
    };
    for (const k of ['uDuskTop', 'uPinesTop', 'uNightTop', 'uArcTop', 'uWaterY', 'uMistTop', 'uDawnTop', 'uWDusk', 'uHDusk', 'uWBand', 'uHPines', 'uHMist', 'uWNight', 'uHNight', 'uWArc', 'uHArc']) u[k] = { value: 0 };
    for (const [k, t] of Object.entries(tex)) u[k] = { value: t };
    this.u = u;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: u, depthTest: false, depthWrite: false }));
    this.mesh.frustumCulled = false;
  }

  setLayout(L: Layout, w: number, h: number) {
    const u = this.u;
    u.uRes.value.set(w, h); u.uAsp.value = L.asp;
    u.uWDusk.value = L.wDusk; u.uHDusk.value = L.hDusk; u.uWBand.value = L.wBand; u.uHPines.value = L.hPines; u.uHMist.value = L.hMist;
    u.uWNight.value = L.wNight; u.uHNight.value = L.hNight; u.uWArc.value = L.wArc; u.uHArc.value = L.hArc;
    u.uArcFrame.value = L.ARC_FRAME;
  }

  update(L: Layout, C: number, t: number, ptr: THREE.Vector2, hov: number[]) {
    const u = this.u, P = plates(L, C);
    u.uC.value = C; u.uCw.value = P.Cw; u.uT.value = t; u.uPtr.value.copy(ptr);
    u.uDuskTop.value = P.duskTop; u.uPinesTop.value = P.pinesTop; u.uNightTop.value = P.nightTop; u.uArcTop.value = P.arcadeTop;
    u.uWaterY.value = P.waterY; u.uMistTop.value = P.mistTop; u.uDawnTop.value = P.dawnTop;
    u.uHov.value.set(hov[0], hov[1], hov[2]);
  }

  /** A ripple at screen point (x, y) in screen heights; stored in world Y so it rides the water (Cw: the water's camera). */
  drop(x: number, y: number, Cw: number, t: number, s = 1) {
    this.drops[this.dropAt].set(x, y + Cw, t, s);
    this.dropAt = (this.dropAt + 1) % DROPS;
  }
}
