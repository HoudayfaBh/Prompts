import * as THREE from 'three';

// One brushstroke: a ribbon along a spline whose shader paints bristles, ink running out
// (dry-brush kasure), a wet rounded head at the drawing front, and pigment pooling at the edges.
// World units are screen heights, y down. The same stroke can be ink, colour, or a window onto a picture.

export type StrokeSpec = {
  pts: [number, number][];   // control points (world)
  width: number[];            // full width at evenly spaced stations along the stroke
  seed?: number;
  dry?: number;               // how fast the brush runs out (0 wet .. 1 very dry)
  bristles?: number;          // bristle count across the brush
  split?: number;             // how much the tail fans into separate streaks
};

const catmull = (p: [number, number][], t: number): [number, number] => {
  const n = p.length - 1, f = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(f), u = f - i;
  const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
  const q = (k: 0 | 1) => 0.5 * (2 * b[k] + (-a[k] + c[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * u * u * u);
  return [q(0), q(1)];
};
const sampleWidth = (w: number[], t: number) => {
  const f = Math.min(w.length - 1 - 1e-6, Math.max(0, t * (w.length - 1))), i = Math.floor(f), u = f - i, s = u * u * (3 - 2 * u);
  return w[i] * (1 - s) + w[i + 1] * s;
};

export function strokeGeometry(spec: StrokeSpec, seg = 220) {
  // resample by arc length so u is proportional to distance travelled by the brush
  const raw: [number, number][] = [];
  for (let i = 0; i <= seg * 4; i++) raw.push(catmull(spec.pts, i / (seg * 4)));
  const acc = [0];
  for (let i = 1; i < raw.length; i++) acc.push(acc[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const len = acc[acc.length - 1];
  const P: [number, number][] = [];
  for (let i = 0, j = 0; i <= seg; i++) {
    const d = (i / seg) * len;
    while (j < acc.length - 2 && acc[j + 1] < d) j++;
    const u = (d - acc[j]) / Math.max(1e-9, acc[j + 1] - acc[j]);
    P.push([raw[j][0] + (raw[j + 1][0] - raw[j][0]) * u, raw[j][1] + (raw[j + 1][1] - raw[j][1]) * u]);
  }
  const pos = new Float32Array((seg + 1) * 2 * 3), uv = new Float32Array((seg + 1) * 2 * 2), hw = new Float32Array((seg + 1) * 2);
  let maxW = 0;
  for (let i = 0; i <= seg; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(seg, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const w = sampleWidth(spec.width, i / seg) * 0.5; maxW = Math.max(maxW, w);
    // a little extra margin across, so the feathered edge has room
    const m = w * 1.12;
    for (let s = 0; s < 2; s++) {
      const sg = s ? 1 : -1, k = (i * 2 + s);
      pos[k * 3] = P[i][0] - ty * m * sg; pos[k * 3 + 1] = -(P[i][1] + tx * m * sg); pos[k * 3 + 2] = 0;
      uv[k * 2] = i / seg; uv[k * 2 + 1] = sg * 1.12;
      hw[k] = w;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aHW', new THREE.BufferAttribute(hw, 1));
  g.setIndex(idx);
  return { geometry: g, length: len, maxW, points: P };
}

export const NOISE = /* glsl */ `
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float vn1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(h11(i), h11(i+1.), f); }
`;

// The bristle model, shared by every stroke material. Returns coverage (0..1) and wetness.
export const BRUSH = /* glsl */ `
uniform float uP;      // how far the brush has travelled (0..1)
uniform float uLen;    // stroke length (world)
uniform float uSeed;
uniform float uDry;
uniform float uBristles;
uniform float uSplit;
uniform float uFill;   // 0 = as painted, 1 = every dry gap closed (hover)
varying vec2 vUv;
varying float vHW;
varying vec2 vW;
// x: coverage, y: wet (fresh ink near the head), z: edge pooling
vec3 brush(){
  float u = vUv.x, v = vUv.y;
  float av = abs(v);
  float travel = u * uLen;
  float d = travel - uP * uLen;                    // distance past the brush head (world)
  float x = v * .5 + .5;
  // bristles gather in clumps of different widths; each clump carries its own load
  float cx = x * uBristles * .09 + vn1(x * 7. + uSeed) * 2.;
  float clump = vn1(cx + uSeed * 5.) * .7 + vn1(cx * 2.7 - uSeed) * .3;
  float cap = sqrt(max(0., 1. - min(av, 1.) * min(av, 1.)));
  // the head: a wet, blunt tip whose bristles are of uneven length
  float tips = (clump - .5) * .8 + (vn1(x * uBristles * .35 + uSeed * 2.) - .5) * .35;
  float head = vHW * ((cap - 1.) * .45 + tips * .5 - .05);
  float ahead = smoothstep(head + vHW * .04, head - vHW * .02, d);
  // the start: the brush lands at a slant, pressed flat, with a ragged edge
  float startEdge = vHW * ((1. - cap) * .3 + v * .32 + .26 + (vn1(v * 5. + uSeed * 3.) - .5) * .22 + (vn1(v * 23. + uSeed) - .5) * .06);
  float start = smoothstep(startEdge - vHW * .02, startEdge + vHW * .04, travel);
  if (ahead * start <= 0.) return vec3(0.);
  float load = clump * .86 + .14 * vn(vec2(x * uBristles * .45, travel * .9 + uSeed));
  load += (fbm(vec2(travel * 1.1, x * 3.) + uSeed) - .5) * .35;
  // paper grain: where the brush is getting dry it skips over the fibres
  float grain = vn(vW * 330.) * .6 + vn(vW * 95. + 3.) * .4;
  // the brush runs dry along the stroke, at its edges first
  float spent = pow(u, 1.25) * (.55 + uDry * .9) + av * av * (.25 + uDry * .3) - .18;
  spent -= uFill * .8;
  load += (grain - .5) * .34 * smoothstep(-.25, .25, spent);
  float cov = smoothstep(spent - .09, spent + .1, load);
  // the tail opens into separate clumps
  float fan = uSplit * smoothstep(.8, 1., u) * smoothstep(.45, .6, 1. - clump);
  cov *= 1. - fan;
  // outline: wobbling, fibrous, with a faint bleed into the paper
  float wob = (fbm(vec2(travel * 2.4, v * 1.5) + uSeed * 7.) - .5) * .2 + (vn(vec2(travel * 22., v * 3.)) - .5) * .04;
  float edge = 1. - av + wob + (grain - .5) * .05;
  float inside = smoothstep(-.01, .035, edge);
  float bleed = smoothstep(-.07, .0, edge) * (1. - inside) * .35 * vn(vec2(travel * 60., v * 12.)) * (1. - u * .8);
  cov = cov * inside + bleed;
  cov *= ahead * start;
  float wet = exp(-max(0., -d) / max(.02, vHW * 1.8)) * ahead;
  float pool = smoothstep(.14, .0, edge) * inside;
  return vec3(clamp(cov, 0., 1.), wet, pool);
}
`;

export const STROKE_VERT = /* glsl */ `
attribute float aHW;
varying vec2 vUv;
varying float vHW;
varying vec2 vW;
void main(){
  vUv = uv; vHW = aHW; vW = vec2(position.x, -position.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;
