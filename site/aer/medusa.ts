import * as THREE from 'three';
import { BELL, FILM, NOISE } from './glsl';

// The studio's creature. The bell is a parametric shell drawn twice (its inner
// wall, which refracts the page behind it and carries the colour inside, then
// its outer film); the silk arms and the tentacles are chains simulated here
// on the CPU and drawn as ribbons straight from a float texture.

const TAU = Math.PI * 2;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const pulseAt = (p: number) => { p -= Math.floor(p); return p < 0.26 ? sstep(0, 0.26, p) : 1 - sstep(0.26, 0.98, p); };

/** The same shape as bellPos in glsl.ts. */
export function bellLocal(u: number, v: number, phase: number, amp: number, t: number, out = new THREE.Vector3()) {
  const a = u * TAU;
  const c = pulseAt(phase - v * 0.16) * amp;
  const phi = v * 1.66;
  let r = Math.sin(phi) * (1 + 0.12 * v * v);
  let y = Math.cos(phi) * 0.8;
  const m = sstep(0.8, 1, v);
  r -= 0.09 * m * m;
  y -= 0.05 * m;
  let lobe = Math.cos(a * 8); lobe *= lobe;
  r += 0.028 * m * lobe;
  y -= 0.03 * m * (1 - lobe);
  const cv = c * sstep(0.1, 1, v);
  r *= 1 - 0.2 * cv;
  y += 0.07 * c * (1 - v) - 0.06 * cv;
  const wob = 0.022 * Math.sin(a * 3 + t * 0.55 + v * 2.2) + 0.014 * Math.sin(a * 5 - t * 0.37 + 1.3);
  r *= 1 + wob * v;
  return out.set(r * Math.cos(a), y, r * Math.sin(a));
}

function bellGeometry(nu: number, nv: number) {
  const g = new THREE.BufferGeometry();
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2);
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3); // placeholder for bounds
  let k = 0;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    // denser towards the margin, where the shape moves most
    const v = 1 - Math.pow(1 - j / nv, 1.35);
    uv[k * 2] = i / nu; uv[k * 2 + 1] = v; k++;
  }
  const idx: number[] = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
  return g;
}

const BELL_VERT = /* glsl */ `
${BELL}
uniform float uPhase, uAmp, uTime;
attribute vec2 aUV;
varying vec3 vN, vV, vL;
varying vec2 vUV;
void main(){
  vec3 p = bellPos(aUV.x, aUV.y, uPhase, uAmp, uTime);
  vec3 pu = bellPos(aUV.x + 0.002, aUV.y, uPhase, uAmp, uTime) - p;
  vec3 pv = bellPos(aUV.x, aUV.y + 0.002, uPhase, uAmp, uTime) - p;
  vec3 n = aUV.y < 0.0005 ? vec3(0.0, 1.0, 0.0) : normalize(cross(pu, pv));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * n);
  vV = normalize(-mv.xyz);
  vL = p;
  vUV = aUV;
  gl_Position = projectionMatrix * mv;
}`;

// The inner wall: the page seen through the body, and the colour it carries.
const INNER_FRAG = /* glsl */ `
${NOISE}
uniform sampler2D uBack;
uniform vec2 uRes;
uniform float uTime, uInk, uSwirl, uHiInk, uHiBell, uFade, uNight;
uniform vec3 uInkA, uInkB, uInkC, uDeep;
varying vec3 vN, vV, vL;
varying vec2 vUV;
void main(){
  vec3 n = normalize(vN);
  if (gl_FrontFacing) n = -n;
  float ct = abs(dot(n, normalize(vV)));
  vec2 suv = gl_FragCoord.xy / uRes;
  vec2 off = n.xy * (0.01 + 0.032 * (1.0 - ct));
  float lod = 2.0 + 2.6 * (1.0 - ct);
  vec3 refr;
  refr.r = textureLod(uBack, suv - off * 1.00, lod).r;
  refr.g = textureLod(uBack, suv - off * 1.10, lod).g;
  refr.b = textureLod(uBack, suv - off * 1.22, lod).b;
  vec3 col = refr * vec3(0.975, 0.98, 1.0) + 0.018;

  // colour within: a slow, folded wash, densest under the dome
  float tt = uTime * (0.06 + 0.14 * uSwirl);
  vec3 q = vL * 1.25 + vec3(0.0, tt, 0.0);
  vec3 w = q + 0.75 * vec3(snoise(q * 1.1 + vec3(0.0, 0.0, tt)), snoise(q * 1.1 + vec3(7.1, -tt, 0.0)), snoise(q * 1.1 + vec3(3.7, 1.3, tt)));
  float n1 = snoise(w * 1.6) * 0.5 + 0.5;
  float n2 = snoise(w * 2.9 + 11.0) * 0.5 + 0.5;
  vec3 ink = mix(uInkA, uInkB, smoothstep(0.2, 0.8, n1));
  ink = mix(ink, uInkC, smoothstep(0.5, 0.92, n2) * 0.85);
  float dome = 1.0 - smoothstep(0.12, 0.92, vUV.y);
  float m = dome * (0.45 + 0.55 * smoothstep(0.15, 0.7, n1 * 0.6 + n2 * 0.5)) * uInk;
  m = clamp(m * (1.0 + 0.6 * uHiInk), 0.0, 0.97);
  col = mix(col, ink, m);

  // four horseshoe gonads, seen through the dome
  vec2 xz = vL.xz;
  float g = 0.0;
  for (int k = 0; k < 4; k++){
    float a = float(k) * 1.5708 + 0.7854;
    vec2 c = 0.24 * vec2(cos(a), sin(a));
    vec2 d = xz - c;
    float ring = exp(-pow((length(d) - 0.12) / 0.03, 2.0));
    ring *= smoothstep(-0.55, 0.2, -dot(normalize(d + 1e-4), normalize(c)));
    g = max(g, ring);
  }
  g *= 1.0 - smoothstep(0.25, 0.55, vUV.y);
  col = mix(col, uDeep, g * (0.55 + 0.3 * uHiInk) * uInk);

  // radial canals and the ring canal, faint and pale
  float rc = fract(vUV.x * 16.0 + 0.5) - 0.5;
  float canal = exp(-pow(rc / 0.035, 2.0)) * smoothstep(0.2, 0.6, vUV.y) * (1.0 - smoothstep(0.9, 0.96, vUV.y));
  canal += exp(-pow((vUV.y - 0.9) / 0.012, 2.0));
  col = mix(col, vec3(1.0), canal * 0.22);
  col = mix(col, col * 0.86 + uDeep * 0.1, (1.0 - ct) * 0.35 * (1.0 - uNight));
  // in the dark it lights itself
  col += uNight * (ink * (0.18 + 0.6 * m) + canal * 0.25 + g * vec3(0.7, 0.75, 1.0) * 0.35 + pow(1.0 - ct, 2.0) * vec3(0.35, 0.4, 0.8));
  gl_FragColor = vec4(col, uFade);
}`;

// The outer film: sheen, iridescence and a darker edge so it reads on pearl.
const OUTER_FRAG = /* glsl */ `
${NOISE}
${FILM}
uniform float uTime, uHiBell, uFade;
uniform vec3 uDeep;
varying vec3 vN, vV, vL;
varying vec2 vUV;
void main(){
  vec3 n = normalize(vN);
  vec3 V = normalize(vV);
  float ct = clamp(dot(n, V), 0.0, 1.0);
  float F = pow(1.0 - ct, 2.6);
  float th = 0.35 + 0.55 * vUV.y + 0.22 * snoise(vL * 1.7 + vec3(0.0, uTime * 0.08, 0.0));
  vec3 ir = film(th * 1.4 + ct * 0.7);
  ir = mix(vec3(1.0), ir, 0.62 + 0.25 * uHiBell);
  // a tall studio window reflected in the film, instead of a point light
  vec3 Rv = reflect(-V, n);
  vec2 wq = (Rv.xy - vec2(-0.42, 0.5)) / vec2(0.16, 0.3);
  float win = (1.0 - smoothstep(0.75, 1.0, abs(wq.x))) * (1.0 - smoothstep(0.7, 1.0, abs(wq.y))) * step(0.0, Rv.z);
  float bar = 1.0 - smoothstep(0.05, 0.12, abs(wq.y + 0.05));
  float spec = win * (0.32 - 0.22 * bar) + pow(max(dot(n, normalize(vec3(-0.45, 0.85, 0.55) + V)), 0.0), 18.0) * 0.05;
  float edge = smoothstep(0.55, 0.97, F);
  vec3 col = mix(ir, uDeep, edge * 0.55);
  float margin = smoothstep(0.86, 1.0, vUV.y);
  float alpha = 0.05 + F * (0.5 + 0.3 * uHiBell) + margin * 0.12;
  alpha = clamp(alpha, 0.0, 0.92) * uFade;
  gl_FragColor = vec4(col * alpha + spec * uFade, alpha);
}`;

const CHAIN_VERT_HEAD = /* glsl */ `
uniform sampler2D uChain;
uniform float uN;
attribute float aS, aRow;
vec3 pt(int i){ i = clamp(i, 0, int(uN) - 1); return texelFetch(uChain, ivec2(i, int(aRow)), 0).xyz; }
void spline(float s, out vec3 P, out vec3 T){
  float x = s * (uN - 1.0);
  int i = int(min(floor(x), uN - 2.0)); float f = x - float(i);
  vec3 p0 = pt(i - 1), p1 = pt(i), p2 = pt(i + 1), p3 = pt(i + 2);
  vec3 a = 2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3;
  vec3 b = -p0 + 3.0 * p1 - 3.0 * p2 + p3;
  P = 0.5 * (2.0 * p1 + (p2 - p0) * f + a * f * f + b * f * f * f);
  T = 0.5 * ((p2 - p0) + 2.0 * a * f + 3.0 * b * f * f);
}`;

const TENTACLE_VERT = /* glsl */ `
${CHAIN_VERT_HEAD}
uniform vec2 uHalf;
uniform float uWidth;
attribute float aSide;
varying float vS, vSide, vRow;
void main(){
  vec3 P, T; spline(aS, P, T);
  vec4 c0 = projectionMatrix * viewMatrix * vec4(P, 1.0);
  vec4 c1 = projectionMatrix * viewMatrix * vec4(P + normalize(T + 1e-5) * 6.0, 1.0);
  vec2 d = (c1.xy / c1.w - c0.xy / c0.w) * uHalf;
  vec2 dir = normalize(d + 1e-6);
  vec2 nrm = vec2(-dir.y, dir.x);
  float w = uWidth * mix(1.0, 0.35, aS);
  c0.xy += nrm * aSide * w / uHalf * c0.w;
  gl_Position = c0;
  vS = aS; vSide = aSide; vRow = aRow;
}`;

const TENTACLE_FRAG = /* glsl */ `
${FILM}
uniform float uAlpha, uHiReach, uTime;
uniform vec3 uDeep;
varying float vS, vSide, vRow;
void main(){
  float a = (1.0 - vSide * vSide) * (1.0 - smoothstep(0.55, 1.0, vS)) * smoothstep(0.0, 0.04, vS);
  vec3 ir = film(vS * 1.3 + vRow * 0.13 + uTime * 0.05);
  vec3 col = mix(uDeep, ir, 0.35 + 0.35 * uHiReach);
  a *= uAlpha * (0.42 + 0.4 * uHiReach);
  gl_FragColor = vec4(col * a, a);
}`;

const ARM_VERT = /* glsl */ `
${CHAIN_VERT_HEAD}
uniform float uR, uTime;
attribute float aW;
varying float vS, vW, vPh;
varying vec3 vNw, vPos;
void main(){
  vec3 P, T; spline(aS, P, T);
  vec3 Tn = normalize(T + vec3(0.0, -1e-4, 0.0));
  vec3 V = normalize(cameraPosition - P);
  vec3 S0 = normalize(cross(Tn, V) + vec3(1e-5, 0.0, 0.0));
  vec3 N0 = cross(S0, Tn);
  float th = aS * 1.4 + sin(uTime * 0.35 + aRow * 1.9) * 0.7 + aRow * 0.8;
  vec3 S = S0 * cos(th) + N0 * sin(th);
  vec3 N = cross(S, Tn);
  float w = uR * (0.25 * pow(1.0 - aS, 0.45) * (0.8 + 0.2 * sin(aS * 9.0 + aRow + uTime * 0.6)) + 0.025);
  float ph = aS * 30.0 + aW * 1.2 - uTime * 2.4 + aRow * 2.0;
  float amp = uR * 0.08 * (0.4 + aS);
  float fr = amp * aW * aW * sin(ph);
  float dfr = amp * 2.0 * aW * sin(ph) / max(w, 1.0);
  vec3 pos = P + S * aW * w + N * fr;
  vNw = normalize(N - S * dfr);
  vPos = pos;
  vS = aS; vW = aW; vPh = ph;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}`;

const ARM_FRAG = /* glsl */ `
${FILM}
uniform vec3 uSilkA, uSilkB, uDeep;
uniform float uAlpha, uTime, uHiInk;
varying float vS, vW, vPh;
varying vec3 vNw, vPos;
void main(){
  vec3 n = normalize(vNw);
  if (!gl_FrontFacing) n = -n;
  vec3 V = normalize(cameraPosition - vPos);
  float ct = abs(dot(n, V));
  float sheen = pow(1.0 - ct, 2.2);
  vec3 L = normalize(vec3(-0.4, 0.9, 0.5));
  float lit = 0.75 + 0.25 * dot(n, L);
  vec3 base = mix(uSilkA, uSilkB, smoothstep(0.0, 0.9, vS + vW * 0.15));
  vec3 ir = film(ct * 1.1 + vS * 0.9 + uTime * 0.03);
  float band = pow(0.5 + 0.5 * sin(vPh + 1.1), 6.0) * abs(vW);
  vec3 col = mix(base, ir, 0.38) * lit + sheen * 0.3 + band * 0.35;
  col = mix(col, uDeep, 0.16 * (1.0 - sheen) * (1.0 - band));
  float a = (0.42 + 0.4 * sheen + 0.2 * band) * (1.0 - smoothstep(0.86, 1.0, abs(vW))) * (1.0 - smoothstep(0.7, 1.0, vS)) * smoothstep(0.0, 0.05, vS);
  a *= uAlpha * (1.0 + 0.3 * uHiInk);
  gl_FragColor = vec4(col * a, a);
}`;

const EPHYRA_VERT = /* glsl */ `
${BELL}
uniform float uTime;
attribute vec2 aUV;
attribute vec2 aSeed;
varying vec3 vN, vV, vL;
varying vec2 vUV;
varying float vSeed;
void main(){
  float ph = uTime * (0.32 + 0.12 * aSeed.y) + aSeed.x;
  vec3 p = bellPos(aUV.x, aUV.y, ph, 1.0, uTime + aSeed.x * 10.0);
  vec3 pu = bellPos(aUV.x + 0.004, aUV.y, ph, 1.0, uTime + aSeed.x * 10.0) - p;
  vec3 pv = bellPos(aUV.x, aUV.y + 0.004, ph, 1.0, uTime + aSeed.x * 10.0) - p;
  vec3 n = aUV.y < 0.0005 ? vec3(0.0, 1.0, 0.0) : normalize(cross(pu, pv));
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * mat3(instanceMatrix) * n);
  vV = normalize(-mv.xyz);
  vL = p; vUV = aUV; vSeed = aSeed.x;
  gl_Position = projectionMatrix * mv;
}`;

const EPHYRA_FRAG = /* glsl */ `
${FILM}
uniform vec3 uInkA, uInkB, uInkC, uDeep;
uniform float uAlpha, uNight;
varying vec3 vN, vV, vL;
varying vec2 vUV;
varying float vSeed;
void main(){
  vec3 n = normalize(vN);
  float ct = abs(dot(n, normalize(vV)));
  float F = pow(1.0 - ct, 2.0);
  float k = fract(vSeed * 0.37);
  vec3 ink = k < 0.33 ? uInkA : (k < 0.66 ? uInkB : uInkC);
  float dome = 1.0 - smoothstep(0.1, 0.95, vUV.y);
  vec3 col = mix(vec3(0.97, 0.97, 0.99), ink, dome * 0.85);
  vec3 ir = film(F * 1.2 + vUV.y * 0.6 + vSeed);
  col = mix(col, mix(ir, uDeep, 0.45), F * 0.75);
  float rim = smoothstep(0.86, 0.97, vUV.y);
  col = mix(col, uDeep, rim * 0.5);
  col = mix(col, ink * (0.35 + 0.55 * dome) + F * vec3(0.55, 0.6, 1.0), uNight);
  float a = (0.1 + 0.45 * F + dome * 0.3 + rim * 0.22) * (gl_FrontFacing ? 1.0 : 0.5) * uAlpha * (1.0 - 0.35 * uNight);
  gl_FragColor = vec4(col * a, a);
}`;

type Chain = { p: Float32Array; q: Float32Array; n: number; seg: number; u: number; seed: number };

const premult = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation } as const;

export class Medusa {
  readonly bell = new THREE.Object3D();
  readonly group = new THREE.Group();
  readonly inner: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly outer: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly tentacles: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly arms: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly ephyrae: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  // body state, in CSS px with y up, origin at the centre of the screen
  pos = new THREE.Vector3(0, -900, 0);
  vel = new THREE.Vector3();
  R = 140;
  tiltZ = 0; tiltX = 0.28; spin = 0;
  phase = 0; rate = 0.38; amp = 1;
  bob = 0; bobV = 0;
  private lastC = 0;

  private tChains: Chain[] = [];
  private aChains: Chain[] = [];
  private tTex: THREE.DataTexture;
  private aTex: THREE.DataTexture;
  readonly nT: number;
  readonly nA = 4;
  private readonly NT = 40;
  private readonly NA = 30;
  readonly ephyraCount: number;

  readonly shared = {
    uTime: { value: 0 },
    uPhase: { value: 0 },
    uAmp: { value: 1 },
    uInkA: { value: new THREE.Color('#ffb59a') },
    uInkB: { value: new THREE.Color('#b9a8ff') },
    uInkC: { value: new THREE.Color('#ff7fb0') },
    uDeep: { value: new THREE.Color('#3b2f86') },
    uHiBell: { value: 0 }, uHiInk: { value: 0 }, uHiReach: { value: 0 },
    uFade: { value: 1 }, uNight: { value: 0 },
  };

  constructor(back: THREE.Texture, lite: boolean) {
    this.nT = lite ? 14 : 26;
    this.ephyraCount = lite ? 9 : 18;
    const S = this.shared;
    const geo = bellGeometry(lite ? 72 : 112, lite ? 30 : 44);
    const res = { value: new THREE.Vector2(1, 1) };
    this.inner = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: BELL_VERT, fragmentShader: INNER_FRAG, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { ...S, uBack: { value: back }, uRes: res, uInk: { value: 1 }, uSwirl: { value: 0 } },
    }));
    this.outer = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: BELL_VERT, fragmentShader: OUTER_FRAG, side: THREE.FrontSide, transparent: true, depthTest: false, depthWrite: false, ...premult,
      uniforms: { ...S },
    }));
    this.inner.renderOrder = 10; this.outer.renderOrder = 13;
    this.bell.add(this.inner, this.outer);

    // chains
    const mk = (n: number, count: number) => {
      const t = new THREE.DataTexture(new Float32Array(n * count * 4), n, count, THREE.RGBAFormat, THREE.FloatType);
      t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
    };
    this.tTex = mk(this.NT, this.nT);
    this.aTex = mk(this.NA, this.nA);
    for (let i = 0; i < this.nT; i++) {
      const len = 2.3 + 1.2 * ((i * 0.618) % 1);
      this.tChains.push({ p: new Float32Array(this.NT * 3), q: new Float32Array(this.NT * 3), n: this.NT, seg: len / (this.NT - 1), u: (i + 0.5) / this.nT + 0.01 * Math.sin(i * 7.3), seed: i * 1.37 });
    }
    for (let i = 0; i < this.nA; i++) {
      this.aChains.push({ p: new Float32Array(this.NA * 3), q: new Float32Array(this.NA * 3), n: this.NA, seg: (2.3 + 0.5 * ((i * 0.37) % 1)) / (this.NA - 1), u: (i + 0.5) / this.nA, seed: 10 + i * 2.1 });
    }

    // tentacle strips
    {
      const SUB = 110;
      const s: number[] = [], side: number[] = [], row: number[] = [], idx: number[] = [];
      for (let r = 0; r < this.nT; r++) {
        const b = s.length;
        for (let k = 0; k <= SUB; k++) for (const sd of [-1, 1]) { s.push(k / SUB); side.push(sd); row.push(r); }
        for (let k = 0; k < SUB; k++) { const a = b + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.length * 3), 3));
      g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 1));
      g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
      g.setAttribute('aRow', new THREE.Float32BufferAttribute(row, 1));
      g.setIndex(idx);
      this.tentacles = new THREE.Mesh(g, new THREE.ShaderMaterial({
        vertexShader: TENTACLE_VERT, fragmentShader: TENTACLE_FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...premult,
        uniforms: { ...S, uChain: { value: this.tTex }, uN: { value: this.NT }, uHalf: { value: new THREE.Vector2(1, 1) }, uWidth: { value: 1.1 }, uAlpha: { value: 1 } },
      }));
      this.tentacles.frustumCulled = false; this.tentacles.renderOrder = 11;
    }
    // silk arms
    {
      const SUB = 96, WS = 8;
      const s: number[] = [], w: number[] = [], row: number[] = [], idx: number[] = [];
      for (let r = 0; r < this.nA; r++) {
        const b = s.length;
        for (let k = 0; k <= SUB; k++) for (let j = 0; j <= WS; j++) { s.push(k / SUB); w.push(j / WS * 2 - 1); row.push(r); }
        for (let k = 0; k < SUB; k++) for (let j = 0; j < WS; j++) {
          const a = b + k * (WS + 1) + j, c = a + WS + 1;
          idx.push(a, a + 1, c, a + 1, c + 1, c);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.length * 3), 3));
      g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 1));
      g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1));
      g.setAttribute('aRow', new THREE.Float32BufferAttribute(row, 1));
      g.setIndex(idx);
      this.arms = new THREE.Mesh(g, new THREE.ShaderMaterial({
        vertexShader: ARM_VERT, fragmentShader: ARM_FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...premult,
        uniforms: { ...S, uChain: { value: this.aTex }, uN: { value: this.NA }, uR: { value: 100 }, uAlpha: { value: 1 },
          uSilkA: { value: new THREE.Color('#f6c6d2') }, uSilkB: { value: new THREE.Color('#c9c1ff') } },
      }));
      this.arms.frustumCulled = false; this.arms.renderOrder = 12;
    }
    // the bloom of small ones
    {
      const g = bellGeometry(28, 10);
      const seeds = new Float32Array(this.ephyraCount * 2);
      for (let i = 0; i < this.ephyraCount; i++) { seeds[i * 2] = i * 0.618 + 0.3; seeds[i * 2 + 1] = ((i * 0.37) % 1); }
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 2));
      this.ephyrae = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
        vertexShader: EPHYRA_VERT, fragmentShader: EPHYRA_FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...premult,
        uniforms: { uTime: S.uTime, uInkA: S.uInkA, uInkB: S.uInkB, uInkC: S.uInkC, uDeep: S.uDeep, uNight: S.uNight, uAlpha: { value: 1 } },
      }), this.ephyraCount);
      this.ephyrae.frustumCulled = false; this.ephyrae.renderOrder = 14;
      this.ephyrae.count = 0;
    }
    this.group.add(this.bell, this.tentacles, this.arms, this.ephyrae);
    this.innerRes = res;
  }
  private innerRes: { value: THREE.Vector2 };

  resize(devW: number, devH: number, W: number, H: number) {
    this.innerRes.value.set(devW, devH);
    this.tentacles.material.uniforms.uHalf.value.set(W / 2, H / 2);
  }

  private v = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private placed = false;

  /**
   * One step. target: where the body should be (world px) and its radius.
   * flow: an outside current (world px/s), from the scroll.
   */
  update(dt: number, t: number, target: { x: number; y: number; R: number }, cursor: { x: number; y: number; vx: number; vy: number; on: number }, flow: number, excite: number) {
    const S = this.shared;
    S.uTime.value = t;
    // swimming rhythm
    const speed = this.vel.length();
    const want = 0.36 + Math.min(0.5, speed / 900) + Math.min(0.4, Math.abs(flow) / 3000) + 0.35 * excite + 0.55 * this.hiPulse;
    this.rate += (want - this.rate) * (1 - Math.exp(-2 * dt));
    this.phase += this.rate * dt;
    this.amp = 1 + 0.3 * this.hiPulse;
    S.uPhase.value = this.phase; S.uAmp.value = this.amp;
    const c = pulseAt(this.phase) * this.amp;
    const dc = c - this.lastC; this.lastC = c;
    if (dc > 0) this.bobV += dc * this.R * 0.9;
    this.bobV *= Math.exp(-2.4 * dt);
    this.bob += this.bobV * dt;
    this.bob *= Math.exp(-0.9 * dt);

    // body follows its target on a soft spring
    const w = 2.1;
    const ax = w * w * (target.x - this.pos.x) - 2 * w * this.vel.x;
    const ay = w * w * (target.y - this.pos.y) - 2 * w * this.vel.y;
    this.vel.x += ax * dt; this.vel.y += ay * dt;
    this.pos.x += this.vel.x * dt; this.pos.y += this.vel.y * dt;
    this.R += (target.R - this.R) * (1 - Math.exp(-2.2 * dt));

    // lean into the direction of travel, bell first
    const tz = clamp(-this.vel.x * 0.0011, -0.5, 0.5) + 0.05 * Math.sin(t * 0.43);
    const tx = 0.3 + clamp(-this.vel.y * 0.0004, -0.15, 0.2) + 0.04 * Math.sin(t * 0.31 + 1);
    this.tiltZ += (tz - this.tiltZ) * (1 - Math.exp(-3 * dt));
    this.tiltX += (tx - this.tiltX) * (1 - Math.exp(-3 * dt));
    this.spin += dt * 0.06;

    const axis = this.v.set(-Math.sin(this.tiltZ), Math.cos(this.tiltZ), 0);
    this.bell.position.set(this.pos.x + axis.x * this.bob, this.pos.y + axis.y * this.bob, 0);
    this.bell.rotation.set(this.tiltX, this.spin, this.tiltZ, 'ZXY');
    this.bell.scale.setScalar(this.R);
    this.bell.updateMatrixWorld(true);
    this.m.copy(this.bell.matrixWorld);
    const R = this.R;
    this.arms.material.uniforms.uR.value = R;

    const sub = dt > 1 / 45 ? 2 : 1;
    const h = dt / sub;
    for (let k = 0; k < sub; k++) {
      this.stepChains(this.tChains, h, t, R, cursor, flow, false);
      this.stepChains(this.aChains, h, t, R, cursor, flow, true);
    }
    this.pack(this.tChains, this.tTex);
    this.pack(this.aChains, this.aTex);
    this.placed = true;
  }

  hiPulse = 0;

  private stepChains(list: Chain[], dt: number, t: number, R: number, cursor: { x: number; y: number; vx: number; vy: number; on: number }, flow: number, arm: boolean) {
    const a = this.v;
    const damp = Math.pow(arm ? 0.9 : 0.93, dt * 60);
    const grav = arm ? 520 : 420;
    const reach = this.shared.uHiReach.value;
    const cr = 130 * (0.6 + R / 260);
    for (const c of list) {
      if (arm) {
        const ang = c.u * TAU + this.spin;
        a.set(Math.cos(ang) * 0.11, 0.0, Math.sin(ang) * 0.11).applyMatrix4(this.m);
      } else {
        bellLocal(c.u, 0.985, this.phase, this.amp, this.shared.uTime.value, a).applyMatrix4(this.m);
      }
      const p = c.p, q = c.q, n = c.n, seg = c.seg * R;
      if (!this.placed) {
        for (let j = 0; j < n; j++) { p[j * 3] = q[j * 3] = a.x; p[j * 3 + 1] = q[j * 3 + 1] = a.y - j * seg; p[j * 3 + 2] = q[j * 3 + 2] = a.z; }
      }
      p[0] = a.x; p[1] = a.y; p[2] = a.z;
      for (let j = 1; j < n; j++) {
        const i = j * 3;
        const x = p[i], y = p[i + 1], z = p[i + 2];
        const f = j / (n - 1);
        let fx = Math.sin(y * 0.011 + t * 0.8 + c.seed) * 70 * f + Math.sin(t * 0.37 + c.seed * 3) * 40 * f;
        let fy = -grav + flow * 1.1 * f;
        let fz = Math.cos(x * 0.01 - t * 0.6 + c.seed) * 50 * f;
        if (!arm && reach > 0.001) { fx += reach * 520 * f; fy += reach * 300 * f; }
        if (arm) { const ang = c.u * TAU + this.spin; fx += Math.cos(ang) * 150 * f + Math.sin(t * 0.5 + c.seed) * 90 * f; fz += Math.sin(ang) * 150 * f; }
        if (cursor.on > 0.001) {
          const dx = x - cursor.x, dy = y - cursor.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < cr * cr) {
            const d = Math.sqrt(d2) + 1e-3;
            const k = (1 - d / cr); const kk = k * k * cursor.on;
            const g = arm ? 0.55 : 1;
            fx += (dx / d * kk * 4200 + cursor.vx * kk * 5) * g;
            fy += (dy / d * kk * 4200 + cursor.vy * kk * 5) * g;
          }
        }
        const nx = x + (x - q[i]) * damp + fx * dt * dt;
        const ny = y + (y - q[i + 1]) * damp + fy * dt * dt;
        const nz = z + (z - q[i + 2]) * damp + fz * dt * dt;
        q[i] = x; q[i + 1] = y; q[i + 2] = z;
        p[i] = nx; p[i + 1] = ny; p[i + 2] = nz;
      }
      // follow the leader: keep every segment its length
      for (let j = 1; j < n; j++) {
        const i = j * 3, o = i - 3;
        let dx = p[i] - p[o], dy = p[i + 1] - p[o + 1], dz = p[i + 2] - p[o + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
        const k = seg / d;
        dx *= k; dy *= k; dz *= k;
        const nx = p[o] + dx, ny = p[o + 1] + dy, nz = p[o + 2] + dz;
        // carry the correction into the velocity a little less, so it stays calm
        q[i] += (nx - p[i]) * 0.9; q[i + 1] += (ny - p[i + 1]) * 0.9; q[i + 2] += (nz - p[i + 2]) * 0.9;
        p[i] = nx; p[i + 1] = ny; p[i + 2] = nz;
      }
    }
  }

  private pack(list: Chain[], tex: THREE.DataTexture) {
    const d = tex.image.data as Float32Array;
    const W = tex.image.width;
    list.forEach((c, r) => {
      for (let j = 0; j < c.n; j++) {
        const o = (r * W + j) * 4;
        d[o] = c.p[j * 3]; d[o + 1] = c.p[j * 3 + 1]; d[o + 2] = c.p[j * 3 + 2]; d[o + 3] = 1;
      }
    });
    tex.needsUpdate = true;
  }

  /** A point on a tentacle, for the leader lines. */
  tentaclePoint(i: number, s: number, out: THREE.Vector3) {
    const c = this.tChains[(i + this.nT) % this.nT];
    const j = Math.min(c.n - 1, Math.round(s * (c.n - 1)));
    return out.set(c.p[j * 3], c.p[j * 3 + 1], c.p[j * 3 + 2]);
  }
  /** The tentacle whose root is furthest to the right on screen. */
  rightmostTentacle() {
    let best = 0, bx = -Infinity;
    this.tChains.forEach((c, i) => { const x = c.p[Math.floor(c.n * 0.4) * 3]; if (x > bx) { bx = x; best = i; } });
    return best;
  }
  /** A point of the bell in world px. */
  bellPoint(u: number, v: number, out: THREE.Vector3) {
    return bellLocal(u, v, this.phase, this.amp, this.shared.uTime.value, out).applyMatrix4(this.m);
  }
  localPoint(x: number, y: number, z: number, out: THREE.Vector3) {
    return out.set(x, y, z).applyMatrix4(this.m);
  }
}
