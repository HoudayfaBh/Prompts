// What the windows and the glass roof show. The side walls of every car are single inward-facing surfaces:
// seen from outside they vanish (the car opens like a model), seen from a seat they close around you.
// Windows are cut by a distance field in the wall shader and show the landscape for that side of the train.
import * as THREE from 'three';

export const view = {
  uInside: { value: 0 },      // 0 = looking at the model, 1 = sitting in it
  uTime: { value: 0 },
  uSouth: { value: 0 },       // 0 = north of the Alps, 1 = south
  uTunnel: { value: 0 },
  uSpeed: { value: 1 },
  tNL: { value: null as THREE.Texture | null },
  tNM: { value: null as THREE.Texture | null },
  tSL: { value: null as THREE.Texture | null },
  tSM: { value: null as THREE.Texture | null },
  tMN: { value: null as THREE.Texture | null },
  tMS: { value: null as THREE.Texture | null },
  tGN: { value: null as THREE.Texture | null },
  tGS: { value: null as THREE.Texture | null },
  tVN: { value: null as THREE.Texture | null },
  tVS: { value: null as THREE.Texture | null },
};

// Windows along each side: count, pitch, first centre, half size, corner radius.
export const WIN = { count: 8, pitch: 2.3, first: -8.05, hw: 0.975, y0: 0.86, y1: 1.8, r: 0.17 };

const landscape = /* glsl */ `
uniform float uInside, uTime, uSouth, uTunnel, uSpeed;
uniform sampler2D tNL, tNM, tSL, tSM, tMN, tMS, tGN, tGS, tVN, tVS;
varying vec3 vLoc;
varying vec3 vCamL;

float h11(float p) { return fract(sin(p * 127.1) * 43758.5453); }
float n11(float p) { float i = floor(p), f = fract(p); return mix(h11(i), h11(i + 1.0), f * f * (3.0 - 2.0 * f)); }

vec3 pano(sampler2D t, vec2 uv) { return texture2D(t, uv).rgb; }

// dir is the car-local view direction, s = +1 lake side (right), -1 mountain side (left)
// A cut-out layer at some distance: its own angular size, its own speed, blurred along the track by that speed.
// Stored premultiplied and raw (not sRGB-decoded), so blur does not darken the edges.
vec4 layer(sampler2D tex, float uw, float e, float eB, float eT, float blur, float ground) {
  float v = (e - eB) / (eT - eB);
  vec4 c = textureGrad(tex, vec2(uw, clamp(v, 0.004, 0.996)), vec2(blur + abs(dFdx(uw)), 0.0), vec2(0.0, abs(dFdy(v)) + 0.001));
  c *= step(v, 1.0);
  // below the strip the ground keeps going: a soft blur of its lowest part, not its last row stretched
  vec4 g = textureLod(tex, vec2(uw, 0.08), 6.0);
  c = mix(c * step(0.0, v), g, smoothstep(0.0, -0.12, v) * ground);
  c.rgb = pow(c.rgb / max(c.a, 1e-3), vec3(2.2)) * c.a;
  return c;
}

// dir is the car-local view direction, eye the car-local eye, s = +1 lake side (right), -1 mountain side (left).
// Everything moves at the speed its distance gives it: the far panorama drifts, trees 70 m off slide by,
// and below the horizon each ray meets real ground (and on the lake side real water), so the speed grows
// smoothly towards the track instead of in bands.
const float SPEED = 45.0;     // metres a second, as it looks from the window
const float GROUND = -1.4;    // ground level beside the track, car-local
const float VERGE = 5.6;      // the grass and flowers on the bank stand this far out
float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = h11(i.x + i.y * 57.0), b = h11(i.x + 1.0 + i.y * 57.0), c = h11(i.x + (i.y + 1.0) * 57.0), d = h11(i.x + 1.0 + (i.y + 1.0) * 57.0);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }

vec3 panoAt(float a, float e, float s, float t) {
  const float H = 1.9, V = 0.994;
  float u = 0.5 - s * a / H;
  float v = clamp(0.47 + e / V, 0.01, 0.99);
  vec2 uv = vec2(u - s * mod(t * SPEED / (s > 0.0 ? 2000.0 : 800.0) / H, 1.0), v);
  vec3 n = s > 0.0 ? pano(tNL, uv) : pano(tNM, uv);
  vec3 so = s > 0.0 ? pano(tSL, uv) : pano(tSM, uv);
  return mix(n, so, uSouth);
}

vec4 cutout(sampler2D tex, vec2 uv, vec2 dx, vec2 dy) {
  vec4 c = textureGrad(tex, uv, dx, dy);
  c.rgb = pow(c.rgb / max(c.a, 1e-3), vec3(2.2)) * c.a;
  return c;
}

// The Gotthard Base Tunnel, seen from the window: each ray meets a concrete tube round the track (or the walkway),
// rushing past at the train's speed. Lamps every 24 m streak by and light the wall around them, cable runs are the
// only steady lines, a cross-passage with its green light every 325 m. With the dark outside, the glass becomes
// a mirror: the cabin's two ceiling light strips show in it.
float streak(float dx, float w, float b) {           // a lamp w metres long, blurred over b metres of travel
  return clamp(((w + b) * 0.5 - abs(dx)) / min(w, b), 0.0, 1.0) * (w / max(w, b));
}
vec3 tunnel(vec3 dir, float s, vec3 eye, float t) {
  const float YC = 1.0, RT = 4.1, FLOOR = -1.0;
  float B = SPEED / 50.0;
  vec2 oc = vec2(eye.y - YC, eye.z);
  vec2 d2 = dir.yz;
  float A = dot(d2, d2), Bq = dot(oc, d2), C = dot(oc, oc) - RT * RT;
  float th = (-Bq + sqrt(max(Bq * Bq - A * C, 0.0))) / max(A, 1e-5);
  bool floorHit = false;
  if (dir.y < 0.0) { float tf = (FLOOR - eye.y) / dir.y; if (tf < th) { th = tf; floorHit = true; } }
  vec3 p = eye + dir * th;
  float gx = p.x + t * SPEED;
  float h = p.y;

  // concrete, its stains smeared along the direction of travel
  float n = 0.0;
  for (int i = 0; i < 4; i++) n += n21(vec2((gx + (float(i) - 1.5) * B * 0.33) * 0.35, h * 3.0 + (floorHit ? 40.0 : 0.0)));
  n *= 0.25;
  vec3 col = vec3(0.0055, 0.006, 0.0068) * (0.6 + 0.8 * n);

  // lamp pools on the wall and the walkway
  float dl = mod(gx, 24.0) - 12.0;
  float pool = exp(-abs(dl) / 2.2) * exp(-pow((h - 1.5) / 1.3, 2.0));
  col += vec3(1.0, 0.86, 0.68) * pool * 0.11 * (0.6 + 0.8 * n) * (floorHit ? 0.5 : 1.0);

  if (!floorHit) {
    // cable runs: dark bundles with a lit top edge
    float c1 = smoothstep(0.06, 0.0, abs(h - 2.45)), c2 = smoothstep(0.05, 0.0, abs(h - 0.35));
    col *= 1.0 - 0.6 * max(c1, c2);
    col += vec3(0.5, 0.45, 0.38) * (smoothstep(0.015, 0.0, abs(h - 2.52)) + smoothstep(0.012, 0.0, abs(h - 0.41))) * (0.012 + pool * 0.5);
    // the lamps themselves
    float lamp = streak(dl, 0.7, B) * smoothstep(0.07, 0.03, abs(h - 1.5));
    col += vec3(1.0, 0.92, 0.78) * lamp * 6.0;
    // a cross-passage every 325 m: a recessed door and a green light over it
    float dp = mod(gx + 140.0, 325.0) - 162.5;
    float door = streak(dp, 2.4, B) * step(FLOOR, h) * step(h, 1.3);
    col = mix(col, vec3(0.008, 0.01, 0.01), door * 0.8);
    col += vec3(0.1, 1.0, 0.45) * streak(dp, 0.6, B) * smoothstep(0.08, 0.03, abs(h - 1.75)) * 4.0;
    col += vec3(0.01, 0.12, 0.05) * exp(-abs(dp) / 3.0) * exp(-pow((h - 1.6) / 1.0, 2.0));
  } else {
    // the walkway edge, a pale line catching the lamps
    float edge = smoothstep(0.05, 0.0, abs(p.z * s - 2.4));
    col += vec3(0.4, 0.38, 0.35) * edge * (0.01 + pool * 0.4);
  }

  // the glass as a mirror: the two LED strips of the ceiling, and a dim warm cabin
  float tw = (s * 1.37 - eye.z) / dir.z;
  vec3 pw = eye + dir * tw;
  vec3 r = vec3(dir.x, dir.y, -dir.z);
  vec3 refl = vec3(0.022, 0.019, 0.016);
  if (r.y > 0.0) {
    float tc = (2.32 - pw.y) / r.y;
    vec3 q = pw + r * tc;
    refl += vec3(1.0, 0.93, 0.82) * exp(-pow((abs(q.z) - 0.78) / max(0.02, tc * 0.012), 2.0)) * 0.5;
  }
  return col + refl * 0.55;
}

vec3 outside(vec3 dir, float s, vec3 eye) {
  float a = atan(dir.x, dir.z * s);                    // + towards the front of the train
  float e = atan(dir.y, length(dir.xz));
  float t = uTime * uSpeed;
  float blurM = SPEED / 50.0;                          // what passes in 1/50 s, in metres

  // far: the photograph, the far shore ~2 km away, the slopes on the other side ~800 m
  vec3 c = panoAt(a, e, s, t);
  float u = 0.5 - s * a / 1.9;                        // (for the tunnel lamps below)

  // middle, mountain side only: trees and sheds standing 70 m off, in groups with open stretches between
  if (s < 0.0) {
    const float W = 1.07;
    float um = 0.5 - s * a / W;
    float rate = SPEED / 70.0 / W;
    float mw = um - s * t * rate;
    float mwrap = um - s * mod(t * rate, 2.0);
    float eb = atan(GROUND - eye.y, 70.0);
    vec4 mid = mix(layer(tMN, mwrap, e, eb - 0.02, eb + 0.4, 0.002, 0.0), layer(tMS, mwrap, e, eb - 0.02, eb + 0.4, 0.002, 0.0), uSouth);
    float gate = smoothstep(0.36, 0.42, n11(mw * 0.85 + 3.0));
    c = c * (1.0 - mid.a * gate) + mid.rgb * gate;
  }

  // near: the ground beside the track, and on the lake side the water
  float groundOff = 1e9;
  if (dir.y < -0.002) {
    float th = (GROUND - eye.y) / dir.y;
    vec3 p = eye + dir * th;
    float off = p.z * s;                               // metres out from the middle of the car
    groundOff = off;
    float gx = p.x + t * SPEED;
    vec2 g = vec2(gx, off) / 3.2;                      // one tile of grass is 3.2 m
    vec2 dx = dFdx(g) + vec2(blurM / 3.2 * 0.5, 0.0), dy = dFdy(g);
    vec3 gc = mix(textureGrad(tGN, g, dx, dy).rgb, textureGrad(tGS, g, dx, dy).rgb, uSouth);
    gc = mix(vec3(dot(gc, vec3(0.3, 0.6, 0.1))), gc, 0.75) * 0.6 * (0.85 + 0.3 * n21(vec2(gx, off) * 0.15));
    // the shoulder of the track: grey gravel blending into grass
    gc = mix(vec3(0.12, 0.115, 0.11), gc, smoothstep(3.7, 4.7, off + 0.5 * n11(gx * 0.7)));
    if (s > 0.0) {
      float edge = 6.6 + 2.2 * n11(gx * 0.05) + 0.7 * n11(gx * 0.43);
      float wet = smoothstep(edge - 0.2, edge + 0.2, off);
      // water: ripples fixed on the lake, reflecting the mountains and the sky
      vec2 wq = vec2(gx * 0.45, off * 2.0);
      vec2 rip = (vec2(n21(wq), n21(wq * 1.7 + 9.0)) - 0.5) * 0.035;
      vec3 r = reflect(dir, normalize(vec3(rip.x, 1.0, rip.y)));
      vec3 refl = panoAt(atan(r.x, r.z * s), atan(r.y, length(r.xz)), s, t);
      float F = 0.04 + 0.96 * pow(1.0 - clamp(-dir.y, 0.0, 1.0), 5.0);
      vec3 water = mix(vec3(0.018, 0.045, 0.05), refl * 0.9, clamp(F + 0.3, 0.0, 1.0));
      water = mix(water, c, smoothstep(35.0, 160.0, off));    // far out, the photograph's own water
      gc *= 1.0 - 0.35 * smoothstep(edge - 1.0, edge, off) * (1.0 - wet);
      c = mix(gc, water, wet);
    } else {
      c = mix(gc, c, smoothstep(30.0, 80.0, off));      // the meadow hands over to the photograph
    }
  }

  // the verge: grass, flowers and posts standing on the bank, a photograph on an upright plane VERGE m out
  if (dir.z * s > 0.001) {
    float tb = (VERGE * s - eye.z) / dir.z;
    vec3 q = eye + dir * tb;
    float vv = (q.y - GROUND) / 1.25;                  // the strip is 1.25 m tall
    if (vv < 1.0 && groundOff > VERGE) {
      float uu = (q.x + t * SPEED) / 4.34;             // and 4.34 m long
      vec2 st = vec2(uu, clamp(vv, 0.004, 0.996));
      vec2 sdx = vec2(abs(dFdx(uu)) + blurM / 4.34 * 0.5, 0.0), sdy = vec2(0.0, abs(dFdy(vv)) + 0.001);
      vec4 L = mix(cutout(tVN, st, sdx, sdy), cutout(tVS, st, sdx, sdy), uSouth);
      L *= step(0.0, vv);
      c = c * (1.0 - L.a) + L.rgb * 0.85;
    }
  }
  // Catenary masts, every 1.7 seconds, blurred by speed.
  float ph = fract(t / 1.7 + (s > 0.0 ? 0.0 : 0.43));
  float am = mix(1.25, -1.25, ph / 0.16);
  float mast = ph < 0.16 ? exp(-pow((a * s - am * s) / 0.22, 2.0)) : 0.0;
  c *= 1.0 - mast * (s > 0.0 ? 0.28 : 0.4) * smoothstep(0.6, -0.1, e);

  if (uTunnel > 0.001) c = mix(c, tunnel(dir, s, eye, t), uTunnel);
  return c;
}

vec3 sky(vec3 dir) {
  float e = clamp(dir.y, 0.0, 1.0);
  vec3 n = mix(vec3(0.78, 0.86, 0.93), vec3(0.42, 0.62, 0.86), pow(e, 0.7));
  vec3 so = mix(vec3(1.0, 0.84, 0.66), vec3(0.55, 0.62, 0.8), pow(e, 0.6));
  vec3 c = mix(n, so, uSouth);
  float cloud = n11(dir.x * 3.0 / max(dir.y, 0.2) + uTime * 0.05) * n11(dir.z * 4.0 / max(dir.y, 0.2) + 3.0);
  c = mix(c, vec3(1.0), smoothstep(0.35, 0.8, cloud) * 0.35);
  return mix(c, vec3(0.01), uTunnel);
}

float rrect(vec2 p, vec2 c, vec2 hs, float r) {
  vec2 q = abs(p - c) - hs + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
`;

const vert = (s: THREE.WebGLProgramParametersWithUniforms) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vLoc;\nvarying vec3 vCamL;')
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvLoc = position;\nvCamL = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;',
    );
};

/** The two long side walls of a car, with windows. */
export function wallMaterial(color: THREE.ColorRepresentation) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0, emissive: 0x2a1e12 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, view);
    vert(s);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${landscape}`)
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `#include <dithering_fragment>
        {
          float s = sign(vLoc.z);
          float k = clamp(floor((vLoc.x - ${WIN.first.toFixed(3)}) / ${WIN.pitch.toFixed(3)} + 0.5), 0.0, ${(WIN.count - 1).toFixed(1)});
          vec2 c = vec2(${WIN.first.toFixed(3)} + k * ${WIN.pitch.toFixed(3)}, ${((WIN.y0 + WIN.y1) / 2).toFixed(3)});
          float d = rrect(vec2(vLoc.x, vLoc.y), c, vec2(${WIN.hw.toFixed(3)}, ${((WIN.y1 - WIN.y0) / 2).toFixed(3)}), ${WIN.r.toFixed(3)});
          float aa = fwidth(d) * 0.75;
          float glass = 1.0 - smoothstep(-aa, aa, d + 0.035);
          float frame = (1.0 - smoothstep(-aa, aa, d)) - glass;
          vec3 dir = normalize(vLoc - vCamL);
          vec3 inside = outside(dir, s, vCamL);
          // From the model the glass is a dark pane with a soft sheen.
          vec3 pane = mix(vec3(0.05, 0.06, 0.065), vec3(0.24, 0.28, 0.3), smoothstep(${WIN.y0.toFixed(2)}, ${WIN.y1.toFixed(2)}, vLoc.y));
          vec3 g = mix(pane, inside + vec3(0.012), uInside);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.11, 0.115, 0.12), frame);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, g, glass);
        }`,
      );
  };
  m.customProgramCacheKey = () => 'linea-wall';
  return m;
}

/** The ceiling: white coves with a light line on each side and a glass roof down the middle. */
export function ceilingMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xf2efe9, roughness: 0.7 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, view);
    vert(s);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${landscape}`)
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `#include <dithering_fragment>
        {
          float z = abs(vLoc.z);
          float aa = fwidth(z);
          float glass = 1.0 - smoothstep(0.62 - aa, 0.62 + aa, z);
          float rim = exp(-pow((z - 0.6) / 0.025, 2.0));
          float led = exp(-pow((z - 0.78) / 0.018, 2.0));
          vec3 dir = normalize(vLoc - vCamL);
          vec3 g = sky(dir);
          gl_FragColor.rgb += vec3(1.0, 0.93, 0.82) * led * 2.2 * uInside;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, g, glass);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.55, 0.56, 0.57), rim * 0.6);
        }`,
      );
  };
  m.customProgramCacheKey = () => 'linea-ceiling';
  return m;
}

// Decoded off the main thread, then uploaded one per frame so nothing on screen stutters.
let loading: Promise<void> | null = null;
export function loadViews(small: boolean, renderer: THREE.WebGLRenderer) {
  if (loading) return loading;
  const base = import.meta.env.BASE_URL.replace(/^\.\//, '../') + 'linea/';
  const loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const one = (n: string) => loader.loadAsync(`${base}${n}${small ? '-s' : ''}.webp`).then((bmp) => {
    const t = new THREE.Texture(bmp as unknown as HTMLImageElement);
    t.flipY = false;
    const cut = n.startsWith('mid') || n.startsWith('near');
    t.colorSpace = cut ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.wrapS = n.startsWith('mid') ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = n.startsWith('ground') ? 16 : 8;
    if (n.startsWith('ground')) t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    return t;
  });
  loading = (async () => {
    const names = ['north-lake', 'north-mountain', 'south-lake', 'south-valley', 'mid-north', 'mid-south', 'ground-north', 'ground-south', 'near-north', 'near-south'] as const;
    const keys = ['tNL', 'tNM', 'tSL', 'tSM', 'tMN', 'tMS', 'tGN', 'tGS', 'tVN', 'tVS'] as const;
    const texs = await Promise.all(names.map(one));
    for (let i = 0; i < texs.length; i++) {
      await frame();
      renderer.initTexture(texs[i]);
      view[keys[i]].value = texs[i];
    }
  })();
  return loading;
}

/** A 1x1 placeholder so the shaders compile before the panoramas arrive. */
export function placeholderViews() {
  const t = new THREE.DataTexture(new Uint8Array([180, 196, 200, 255]), 1, 1);
  t.needsUpdate = true;
  view.tNL.value = view.tNM.value = view.tSL.value = view.tSM.value = t;
  const clear = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  clear.needsUpdate = true;
  view.tMN.value = view.tMS.value = view.tVN.value = view.tVS.value = clear;
  view.tGN.value = view.tGS.value = t;
}
