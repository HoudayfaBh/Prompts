// TIDELINE drawing kit. Line art is drawn through one screen-wide grid of vertical
// columns (pitch uP, in CSS px), so every drawn subject shares the same strokes.
// A stroke's width follows the subject's tone at the column centre, and its colour
// follows the picture underneath, so detail survives inside the strokes (an engraving,
// not a flat stencil). A per-plate "tide" decides where a picture is a photograph
// (above) and where it is drawn (below); the same fence of strokes is the top edge
// of every plate that rises over the previous one.
import * as THREE from 'three';

export const shared = {
  uView: { value: new THREE.Vector2(1, 1) }, // CSS px
  uDpr: { value: 1 },
  uP: { value: 5 },   // column pitch, CSS px
  uB: { value: 2.5 }, // block height, CSS px
  uTime: { value: 0 },
};

const vert = /* glsl */ `
uniform vec4 uRect; uniform float uRot; uniform vec2 uView;
void main() {
  vec2 q = vec2(uv.x, 1.0 - uv.y);
  vec2 p = uRect.xy + q * uRect.zw;
  vec2 c = uRect.xy + uRect.zw * 0.5, d = p - c;
  float s = sin(uRot), k = cos(uRot);
  p = c + vec2(k * d.x - s * d.y, s * d.x + k * d.y);
  gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
}`;

const common = /* glsl */ `
uniform vec2 uView; uniform float uDpr, uP, uB, uTime;
float hash(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
vec2 frag() { return vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr; }
float swell(float c, float s) {
  float t = uTime;
  return 0.52 * sin(c * 0.043 + t * 0.45 + s) + 0.3 * sin(c * 0.107 - t * 0.7 + s * 2.3) + 0.18 * sin(c * 0.29 + t * 1.3 + s * 5.1);
}
// Coverage of a vertical stroke of width w centred at xc (zero width draws nothing).
float stroke(float x, float xc, float w) { return clamp((w * 0.5 - abs(x - xc)) * uDpr + 0.5, 0.0, 1.0) * clamp(w * uDpr, 0.0, 1.0); }
// A fence edge: below 'edge' is inside; above it, bars thin out over a band of height 'band'.
float fence(vec2 p, float c, float xc, float edge, float band, float seed) {
  if (p.y >= edge) return 1.0;
  float bh = band * (0.25 + 0.75 * hash(c * 1.37 + seed));
  float f = (p.y - (edge - bh)) / bh;
  if (f <= 0.0) return 0.0;
  return stroke(p.x, xc, f * f * uP * 1.08);
}
`;

// ------------------------------------------------------------------ ground plate
const groundFrag = /* glsl */ `
${common}
uniform vec3 uCol; uniform float uTop, uAmp, uBand, uSeed, uDim;
void main() {
  vec2 p = frag();
  float c = floor(p.x / uP), xc = (c + 0.5) * uP;
  float a = fence(p, c, xc, uTop + swell(c, uSeed) * uAmp, uBand, uSeed);
  if (a <= 0.0) discard;
  gl_FragColor = vec4(uCol * (1.0 - uDim), a);
}`;

// ------------------------------------------------------------------ image plate
// tone: 0 darkness, 1 brightness, 2 silhouette (alpha, darker = wider), 3 alpha, 4 positive silhouette (alpha, brighter = wider)
const imageFrag = /* glsl */ `
${common}
uniform sampler2D uTex; uniform vec4 uRect; uniform float uRot; uniform vec4 uUvT; uniform float uLod;
uniform vec3 uInk, uInkLo; uniform vec4 uGround; uniform float uTone; uniform vec2 uLevels; uniform float uGamma, uK, uWob, uDrop;
uniform float uTide, uTideAmp, uBand, uSeed;
uniform vec3 uPool; uniform float uPhoto, uSolid; uniform vec3 uFill; uniform float uAlpha;
uniform float uReveal, uRevealSoft; uniform float uDim;
uniform vec3 uHot;      // cursor ripple: x, y, strength
uniform float uSway;    // the top of the picture sways a little
vec2 rot(vec2 d, float a) { float s = sin(a), k = cos(a); return vec2(k * d.x - s * d.y, s * d.x + k * d.y); }
vec2 toUv(vec2 p) {
  vec2 cen = uRect.xy + uRect.zw * 0.5;
  return (rot(p - cen, -uRot) + cen - uRect.xy) / uRect.zw;
}
vec2 sway(vec2 q) { return q + vec2(uSway * sin(uTime * 0.7 + q.y * 3.0) * pow(1.0 - q.y, 1.6), 0.0); }
void main() {
  vec2 p = frag();
  vec2 q = toUv(p);
  float c = floor(p.x / uP), xc = (c + 0.5) * uP;
  float bi = floor(p.y / uB), by = (bi + 0.5) * uB;

  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) discard;

  // grow-in: each column's stroke rises from the bottom of the picture
  if (uReveal < 1.5) {
    float r = uReveal * (1.0 + uRevealSoft) - hash(c * 3.1 + uSeed) * uRevealSoft;
    if ((1.0 - q.y) > r * 1.3) discard;
  }

  vec4 photo = texture2D(uTex, sway(q) * uUvT.xy + uUvT.zw);
  float Lpix = dot(photo.rgb, vec3(0.299, 0.587, 0.114));
  if (uSolid > 0.5) photo = vec4(uFill, photo.a);

  float lm = fence(p, c, xc, uTide + swell(c, uSeed) * uTideAmp, uBand, uSeed);
  if (uPool.z > 1.0) {
    float d = length(vec2(xc, by) - uPool.xy);
    float rr = uPool.z * (1.0 + 0.05 * sin(c * 0.8 + uTime * 2.2) + 0.04 * sin(bi * 0.21 - uTime * 3.0));
    float f = 1.0 - max(d - rr, 0.0) / (uPool.z * 0.45);
    if (f > 0.0) lm = max(lm, d < rr ? 1.0 : stroke(p.x, xc, f * f * uP * 1.08));
  }

  float ripple = 0.0;
  if (uHot.z > 0.0) {
    float d = length(vec2(xc, by) - uHot.xy);
    ripple = uHot.z * exp(-d * d / 26000.0) * sin(d * 0.07 - uTime * 5.0);
  }
  float wob = (uWob + abs(ripple) * 1.2) * (0.55 * sin(by * 0.045 + uTime * 1.15 + c * 0.7) + 0.45 * sin(by * 0.012 - uTime * 0.6 + c * 0.13)) + ripple * 0.8;
  vec2 sq = sway(clamp(toUv(vec2(xc, by)), 0.0, 1.0));
  vec4 t = textureLod(uTex, sq * uUvT.xy + uUvT.zw, uLod);
  float L = dot(t.rgb, vec3(0.299, 0.587, 0.114));
  float v = uTone < 0.5 ? (1.0 - L) * t.a : uTone < 1.5 ? L * t.a : uTone < 2.5 ? t.a * (0.6 + 0.4 * (1.0 - L)) : uTone < 3.5 ? t.a : t.a * (0.3 + 0.7 * L);
  v = pow(clamp((v - uLevels.x) / (uLevels.y - uLevels.x), 0.0, 1.0), uGamma);
  if (v < hash(c * 7.13 + bi * 0.371 + uSeed) * uDrop) v = 0.0;
  float line = stroke(p.x, xc + wob * uP * 0.3, v * uK * uP * 0.94);
  vec3 ink = mix(uInkLo, uInk, clamp(Lpix * 1.15, 0.0, 1.0));

  vec4 drawn = uGround.a > 0.0 ? vec4(mix(uGround.rgb, ink, line), 1.0) : vec4(ink, line);
  vec4 o = mix(vec4(photo.rgb, photo.a * uPhoto), drawn, lm);
  o.rgb *= 1.0 - uDim;
  o.a *= uAlpha;
  if (o.a <= 0.002) discard;
  gl_FragColor = o;
}`;

export type U = Record<string, THREE.IUniform>;
const geo = new THREE.PlaneGeometry(1, 1);

function mesh(frag: string, uniforms: U, order: number) {
  const m = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag,
    uniforms: { ...shared, uRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uRot: { value: 0 }, ...uniforms },
    transparent: true, depthTest: false, depthWrite: false,
  });
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  const o = new THREE.Mesh(geo, m);
  o.frustumCulled = false; o.renderOrder = order;
  return o;
}
const col = (h: string) => new THREE.Color(h);

export function ground(color: string, order: number, seed = 0) {
  return mesh(groundFrag, {
    uCol: { value: col(color) }, uTop: { value: 1e5 }, uAmp: { value: 24 }, uBand: { value: 150 }, uSeed: { value: seed }, uDim: { value: 0 },
  }, order);
}

export interface ImageOpts {
  ink?: string; inkLo?: string; ground?: string | null; tone?: number; levels?: [number, number]; gamma?: number; k?: number;
  wob?: number; drop?: number; photo?: boolean; solid?: string | null; seed?: number; band?: number; tideAmp?: number; sway?: number;
}
export function image(tex: THREE.Texture, order: number, o: ImageOpts = {}) {
  const ink = o.ink ?? '#10262d';
  return mesh(imageFrag, {
    uTex: { value: tex }, uUvT: { value: new THREE.Vector4(1, 1, 0, 0) }, uLod: { value: 0 },
    uInk: { value: col(ink) }, uInkLo: { value: col(o.inkLo ?? ink) },
    uGround: { value: o.ground ? new THREE.Vector4(...col(o.ground).toArray(), 1) : new THREE.Vector4(0, 0, 0, 0) },
    uTone: { value: o.tone ?? 0 }, uLevels: { value: new THREE.Vector2(...(o.levels ?? [0.08, 0.92])) },
    uGamma: { value: o.gamma ?? 1 }, uK: { value: o.k ?? 1 }, uWob: { value: o.wob ?? 0 }, uDrop: { value: o.drop ?? 0.18 },
    uTide: { value: -1e5 }, uTideAmp: { value: o.tideAmp ?? 22 }, uBand: { value: o.band ?? 120 }, uSeed: { value: o.seed ?? 0 },
    uPool: { value: new THREE.Vector3(0, 0, 0) }, uPhoto: { value: o.photo === false ? 0 : 1 },
    uSolid: { value: o.solid ? 1 : 0 }, uFill: { value: col(o.solid ?? '#000') }, uAlpha: { value: 1 },
    uReveal: { value: 2 }, uRevealSoft: { value: 0.5 }, uDim: { value: 0 },
    uHot: { value: new THREE.Vector3(0, 0, 0) }, uSway: { value: o.sway ?? 0 },
  }, order);
}

/** Cover-fit a texture of aspect ta into a rect of aspect ra; focus 0..1 picks the crop. */
export function cover(ta: number, ra: number, fx = 0.5, fy = 0.5) {
  if (ra > ta) { const s = ta / ra; return new THREE.Vector4(1, s, 0, (1 - s) * fy); }
  const s = ra / ta; return new THREE.Vector4(s, 1, (1 - s) * fx, 0);
}
