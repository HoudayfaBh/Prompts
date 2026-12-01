import * as THREE from 'three';
import { BODY, U, VERT, depthMat, quality } from './metal';
import { TAU, clamp, lerp } from './util';

/**
 * The dial is steel. It is engine-turned, then heated until the oxide on it is thick enough to have a colour:
 * no paint. `heat` is the only thing that colours it.
 */
export const DIAL = 16.6, TRACK = 14.15;
/** Tempering colours of steel, by temperature. */
export const TEMPER: [number, string, string][] = [
  [180, '#babdbe', 'bare steel'], [206, '#d6cfac', 'pale straw'], [222, '#e2c987', 'straw'], [237, '#d6a24a', 'dark straw'], [251, '#b3702d', 'bronze'], [262, '#8d4232', 'brown'], [272, '#6f2744', 'purple'],
  [282, '#4e2275', 'dark purple'], [291, '#2b2f9c', 'violet blue'], [301, '#1a4dba', 'blue'], [314, '#2a7bcb', 'cornflower'], [328, '#5f9fca', 'pale blue'], [344, '#93adb9', 'grey blue'], [360, '#a5aaab', 'grey'],
];
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function temper(t: number): [number, number, number] {
  const T = TEMPER; let i = 0; while (i < T.length - 2 && T[i + 1][0] < t) i++; const u = clamp((t - T[i][0]) / (T[i + 1][0] - T[i][0])), a = hex(T[i][1]), b = hex(T[i + 1][1]);
  return [0, 1, 2].map((k) => Math.round(lerp(a[k], b[k], u))) as [number, number, number];
}
export const temperName = (t: number) => TEMPER.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a))[2];
function lut() {
  const d = new Float32Array(256 * 4); for (let i = 0; i < 256; i++) { const c = new THREE.Color().setRGB(...(temper(180 + (i / 255) * 180).map((v) => v / 255) as [number, number, number]), THREE.SRGBColorSpace); d.set([c.r, c.g, c.b, 1], i * 4); }
  const t = new THREE.DataTexture(d, 256, 1, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export type Model = 0 | 1 | 2 | 3;
/** Small dials: centre, radius, scale. */
export const SUB: Record<Model, [number, number, number, number][]> = { 0: [], 1: [], 2: [[0, -6.2, 4.15, 60]], 3: [[0, -6.2, 4.15, 60], [-6.6, 1.2, 3.5, 5]] };

/** The printing: minute track, name, small scales. */
function print(m: Model) {
  const S = 1536, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true })!, k = S / (DIAL * 2); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.translate(S / 2, S / 2); g.scale(k, k); g.fillStyle = g.strokeStyle = '#fff';
  const tick = (x: number, y: number, a: number, r0: number, r1: number, w: number) => { g.lineWidth = w; g.beginPath(); g.moveTo(x + Math.sin(a) * r0, y - Math.cos(a) * r0); g.lineTo(x + Math.sin(a) * r1, y - Math.cos(a) * r1); g.stroke(); };
  const n = m === 0 ? 144 : 60; for (let i = 0; i < n; i++) { const five = i % (m === 0 ? 12 : 5) === 0, half = m === 0 && i % 6 === 0; tick(0, 0, (i / n) * TAU, 14.55, five ? 15.35 : half ? 15.2 : 15.05, five ? 0.15 : 0.07); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.scale(0.1, 0.1); g.font = '400 18.5px "Imbue Variable", serif'; g.letterSpacing = '2.6px'; g.fillText('CHRONOS', 1.3, -71); g.restore();
  for (const [x, y, r, s] of SUB[m]) {
    const sub = s === 60 ? 60 : 25; for (let i = 0; i < sub; i++) { const big = s === 60 ? i % 15 === 0 : i % 5 === 0, mid = s === 60 && i % 5 === 0; tick(x, -y, (i / sub) * TAU, r - (big ? 0.95 : mid ? 0.7 : 0.48), r - 0.18, big ? 0.12 : 0.055); }
    g.save(); g.scale(0.1, 0.1); g.font = '500 6.4px "Host Grotesk Variable", sans-serif'; if (s === 5) for (let i = 1; i <= 5; i++) { const a = (i / 5) * TAU; g.fillText(String(i), (x + Math.sin(a) * (r - 1.45)) * 10, (-y - Math.cos(a) * (r - 1.45)) * 10); } else for (const i of [15, 30, 45, 60]) { const a = (i / 60) * TAU; g.fillText(String(i), (x + Math.sin(a) * (r - 1.5)) * 10, (-y - Math.cos(a) * (r - 1.5)) * 10); } g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
/** The line at six: the temperature this dial was taken to. */
function plateText() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const g = c.getContext('2d', { willReadFrequently: true })!, t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; let was = '';
  return { t, set(s: string) { if (s === was) return; was = s; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 64); g.fillStyle = '#fff'; g.font = '500 46px "Host Grotesk Variable", sans-serif'; g.letterSpacing = '9px'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 512, 34); t.needsUpdate = true; } };
}

export const dialU = { uTemper: { value: null as THREE.Texture | null }, uPrintA: { value: null as THREE.Texture | null }, uPrintB: { value: null as THREE.Texture | null }, uLine: { value: null as THREE.Texture | null }, uHeat: { value: 300 }, uFall: { value: 34 }, uA: { value: 2 }, uB: { value: 2 }, uWipe: { value: 1 }, uCut: { value: 1 }, uInk: { value: 1 }, uSubA: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uSubB: { value: [new THREE.Vector4(), new THREE.Vector4()] } };

export class Dial {
  mat: THREE.ShaderMaterial; private prints = new Map<Model, THREE.Texture>(); private line = plateText(); model: Model = 2;
  constructor() {
    dialU.uTemper.value = lut(); dialU.uLine.value = this.line.t; const uniforms = { ...U, ...dialU };
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: BODY + FRAG, uniforms, defines: { TAPS: quality.taps } }); this.mat.userData.depth = depthMat({}, uniforms);
    this.set(2, 1); this.text(300);
  }
  /** Shows model m; below 1, `wipe` is how far the new pattern has been cut. */
  set(m: Model, wipe: number) {
    const get = (k: Model) => { if (!this.prints.has(k)) this.prints.set(k, print(k)); return this.prints.get(k)!; }, sub = (k: Model) => [0, 1].map((i) => { const s = SUB[k][i]; return s ? new THREE.Vector4(s[0], s[1], s[2], 1) : new THREE.Vector4(); });
    if (m !== this.model) { dialU.uA.value = this.model; dialU.uPrintA.value = get(this.model); dialU.uSubA.value = sub(this.model); this.model = m; }
    if (!dialU.uPrintA.value) { dialU.uA.value = m; dialU.uPrintA.value = get(m); dialU.uSubA.value = sub(m); }
    dialU.uB.value = m; dialU.uPrintB.value = get(m); dialU.uSubB.value = sub(m); dialU.uWipe.value = wipe;
  }
  /** Draws and uploads the other dials before the page opens, one a frame, so that choosing one does not stutter. */
  async prepare(r: THREE.WebGLRenderer) { for (const m of [0, 1, 3] as Model[]) { if (!this.prints.has(m)) { const t = print(m); this.prints.set(m, t); r.initTexture(t); } await new Promise((ok) => requestAnimationFrame(ok)); } }
  text(t: number) { this.line.set(`TEMPERED AT ${Math.round(t)} °C`); }
}

const FRAG = /* glsl */`
uniform sampler2D uTemper, uPrintA, uPrintB, uLine; uniform float uHeat, uFall, uA, uB, uWipe, uCut, uInk; uniform vec4 uSubA[2], uSubB[2];
float h1(vec2 v) { return fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
// One cut of the engine: which way it leans, which way it runs, and how well it can be seen.
void cutAt(vec2 p, float m, vec4 subs[2], out vec2 lean, out vec2 run, out float far, out float edge, out float flatness) {
  float r = length(p), a = atan(p.y, p.x); vec2 er = p / max(r, 1e-4), et = vec2(-er.y, er.x); flatness = 0.; edge = 0.; far = 0.;
  for (int i = 0; i < 2; i++) { vec2 q = p - subs[i].xy; float d = length(q); if (subs[i].w > .5 && d < subs[i].z) {
    vec2 u = q / max(d, 1e-4); float f = d / .11, fw = fwidth(f); lean = u * (fract(f) < .5 ? -.16 : .16); run = vec2(-u.y, u.x); far = smoothstep(.25, .8, fw); edge = smoothstep(subs[i].z - .12, subs[i].z, d); lean -= u * edge * .7; flatness = .35; if (d > subs[i].z - 1.15) { lean = -u * edge * .6; far = 1.; flatness = 1.; } return; } }
  if (r > ${TRACK.toFixed(2)}) { lean = er * smoothstep(${(TRACK + 0.14).toFixed(2)}, ${TRACK.toFixed(2)}, r) * .6; run = et; far = 1.; flatness = 1.; return; }
  { vec2 q = abs(p - vec2(0., 7.15)) - vec2(3.35, .62); float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .42; if (d < 0.) { lean = vec2(0); run = vec2(1, 0); far = 1.; flatness = 1.; edge = smoothstep(-.10, 0., d) * 1.4; return; } }
  float slope = .24;
  if (m < .5) { // Sunburst, waved.
    float N = 132., f = a * N / TAU + .62 * sin(r * 1.9), fw = fwidth(f); if (fw > 3.) fw = 0.; float d = 1.9 * .62 * cos(r * 1.9); vec2 g = normalize(et * N / TAU / max(r, .4) + er * d); lean = g * (fract(f) < .5 ? -slope : slope); run = vec2(-g.y, g.x); far = smoothstep(.22, .7, N / TAU / max(r, .4) * fwidth(p.x) * 1.4);
  } else if (m < 1.5) { // Barleycorn.
    float pitch = .40, amp = .15, N = 96., k0 = floor(r / pitch), best = 9., bk = 0.; for (float j = -1.; j <= 2.; j++) { float k = k0 + j, d = r - k * pitch - amp * cos(N * a + 3.14159 * k); if (abs(d) < abs(best)) { best = d; bk = k; } }
    float s = amp * N * sin(N * a + 3.14159 * bk) / max(r, .5); vec2 g = normalize(er + et * s); lean = g * (best > 0. ? -slope : slope) * 1.1; run = vec2(-g.y, g.x); far = smoothstep(.25, .8, fwidth(p.x) / pitch * 1.6);
  } else if (m < 2.5) { // Hobnail.
    vec2 q = vec2(p.x + p.y, p.y - p.x) * .70711 / .46, f = fract(q) - .5; bool x = abs(f.x) > abs(f.y); vec2 g = (x ? vec2(sign(f.x), 0) : vec2(0, sign(f.y))); g = vec2(g.x - g.y, g.x + g.y) * .70711; lean = g * .30; run = vec2(-g.y, g.x); far = smoothstep(.16, .62, fwidth(q.x) * 1.6);
  } else { // Vortex.
    float N = 72., f = a * N / TAU + r * .95; vec2 g = normalize(et * N / TAU / max(r, .4) + er * .95); float w = fract(f); lean = g * (w < .78 ? .16 : -.46); run = vec2(-g.y, g.x); far = smoothstep(.25, .8, N / TAU / max(r, .4) * fwidth(p.x) * 1.4);
  }
  far = max(far, smoothstep(1.4, .5, r));
}
vec3 temperAt(vec2 p, float r, float nv) {
  float t = uHeat - uFall * pow(r / ${DIAL.toFixed(1)}, 2.2) + (n2(p * .42) - .5) * 7. + (n2(p * 1.7) - .5) * 2.2 - 30. * (1. - nv);
  t = min(t, uHeat + 4.); return textureLod(uTemper, vec2((t - 180.) / 180., .5), 0.).rgb;
}
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), col; vec2 p = vO.xy; float r = length(p), zone = floor(vZ + .5), nv = clamp(dot(N, V), 0., 1.);
  vec3 F0 = temperAt(p, r, nv);
  if (zone > .5) { col = light(reflect(-V, N), zone > 2.5 ? 3.4 : zone < 1.5 ? .4 : 2.4) * (zone > 2.5 ? vec3(.5) : F0); }
  else {
    float uses = step(r, uWipe * 17.2), cut = step(r, uCut * 17.); bool B = uses > .5; vec2 lean, run; float far, edge, fl;
    if (B) cutAt(p, uB, uSubB, lean, run, far, edge, fl); else cutAt(p, uA, uSubA, lean, run, far, edge, fl);
    vec2 er = p / max(r, 1e-4); if (cut < .5) { lean = vec2(0); run = vec2(-er.y, er.x); far = 1.; fl = 1.; edge = 0.; }
    vec3 T = vX * run.x + vY * run.y; float ln = lines(fl > .5 ? r * .6 : dot(p, vec2(-run.y, run.x)) * .5, dot(p, run) * .01);
    if (fl > .9) { vec3 n = normalize(N + (vX * lean.x + vY * lean.y) + (vX * er.x + vY * er.y) * ln * .10); col = brushed(n, V, normalize(T - n * dot(T, n)), .24, 3.3) * F0; }
    else {
      vec3 w = vX * lean.x + vY * lean.y, s = vec3(0); vec3 n1 = normalize(N + w), n2_ = normalize(N - w); float lod = mix(1.9, 3.6, far);
      for (int i = -2; i <= 2; i++) { vec3 d = T * float(i) * .055; float k = exp(-float(i * i) * .35); s += (light(reflect(-V, normalize(n1 + d + w * ln * .3)), lod) * mix(1., .5, far) + (far > .02 ? light(reflect(-V, normalize(n2_ + d)), lod) * .5 * far : vec3(0))) * k; }
      col = s / (1. + 2. * exp(-.35) + 2. * exp(-1.4)) * F0 * mix(.96, 1., far);
    }
    col *= 1. - edge * .25;
    float wipeEdge = exp(-abs(r - uWipe * 17.2) * 9.) * step(uWipe, .985) + exp(-abs(r - uCut * 17.) * 7.) * step(uCut, .985) * step(.004, uCut); col += wipeEdge * vec3(1.5, 1.35, 1.1);
    vec2 q = p / ${(DIAL * 2).toFixed(1)} + .5; float ink = B ? texture(uPrintB, q).r : texture(uPrintA, q).r;
    float ang = atan(p.x, -p.y); vec2 lq = vec2(.5 + ang * 15.72 / 8.8, (16.02 - r) / .55); if (all(greaterThan(lq, vec2(0))) && all(lessThan(lq, vec2(1)))) ink = max(ink, textureGrad(uLine, vec2(lq.x, lq.y), dFdx(p) / 8.8, dFdy(p) / 8.8).r);
    float pale = smoothstep(.22, .42, dot(F0, vec3(.3, .55, .15))); vec3 inkCol = mix(vec3(1.25, 1.22, 1.16), vec3(.02, .025, .04), pale);
    col = mix(col, inkCol * (light(N, 5.2) * .55 + light(reflect(-V, N), 3.) * .06), clamp(ink, 0., 1.) * uInk * step(r, uCut * 17.));
  }
  col *= mix(.30, 1., keylight(vW, normalize(vN)));
  gl_FragColor = vec4(col, 1.);
}`;
