import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Dust, sampleSurface } from './dust';
import { TitleDust } from './title';

/*
  Each frame:
  1. dust sim   -> every grain's offset, heat and velocity (dust.ts)
  2. splat      -> where grains are hot, drawn at their homes: the erosion mask
  3. scene      -> two targets. A = (tone, ink, colour flag, coverage), B = (colour, rim)
                   the engraved surface (eroded by the mask), the mirror visor, the grains in flight, motes
  4. title      -> the wordmark's own grains and eroded letters (title.ts)
  5. post       -> a hand-made sky (dot-screen nebula, engraved planet, cross stars), the wordmark, the bust
*/

const SCENE_VS = /* glsl */ `
in vec3 position; in vec3 normal; in vec2 uv;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec3 vObj; out vec3 vWorld; out vec3 vN; out vec2 vUv; out float vDepth;
void main() {
  vObj = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vUv = uv;
  vec4 vv = viewMatrix * w;
  vDepth = vv.z;
  gl_Position = projectionMatrix * vv;
}`;

const SCENE_FS = /* glsl */ `
precision highp float;
in vec3 vObj; in vec3 vWorld; in vec3 vN; in vec2 vUv; in float vDepth;
uniform sampler2D map, cosmos, erode;
uniform mat4 viewMatrix;
uniform vec3 camPos;
uniform mat3 rot;
uniform vec3 visorC; uniform float visorR;
uniform vec3 axis;
uniform float dens, bend, depth0;
uniform vec3 lens;
uniform vec2 res;
uniform float time;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  // where the grains have left, the stone is gone
  float e = texture(erode, gl_FragCoord.xy / res).r;
  if (e > 0.1 + 0.78 * hash(floor(gl_FragCoord.xy * 0.75))) discard;

  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camPos - vWorld);
  vec3 alb = texture(map, vUv).rgb;
  float lum = dot(alb, vec3(0.299, 0.587, 0.114));

  float onSphere = 1.0 - smoothstep(0.012, 0.03, abs(length(vObj - visorC) - visorR));
  float visor = smoothstep(0.24, 0.14, lum) * onSphere;

  // cool key from upper left, an icy rim from behind, and the planet's glow from below
  vec3 L1 = normalize(vec3(-0.82, 0.55, 0.38));
  vec3 L2 = normalize(vec3(0.75, -0.1, 0.5));
  vec3 Lr = normalize(vec3(0.9, 0.35, -0.75));
  float d1 = max(dot(n, L1), 0.0);
  float d2 = max(dot(n, L2) * 0.5 + 0.5, 0.0);
  float nv = max(dot(n, v), 0.0);
  float rim = pow(1.0 - nv, 2.6) * smoothstep(-0.1, 0.6, dot(n, Lr));
  float under = smoothstep(0.1, -0.7, n.y) * 0.22;
  float cav = clamp((lum - 0.2) / 0.6, 0.0, 1.15);
  cav = mix(cav, 1.0, 0.18);
  float tone = cav * (1.18 * pow(d1, 1.25) + 0.07 * d2 + under) + 0.8 * rim;
  tone *= smoothstep(0.0, 0.3, vObj.y);

  // engraving: screen-spaced lines, bowed by depth so they wrap the form; width from the light
  vec3 nv3 = normalize((viewMatrix * vec4(n, 0.0)).xyz);
  float ph = gl_FragCoord.y / dens + bend * (vDepth - depth0) + 0.5 * nv3.y + dot(vObj, axis) * 2.0;
  float fw = fwidth(ph);
  float dl = abs(fract(ph) - 0.5) * 2.0;
  float lw = clamp(pow(tone, 1.15), 0.0, 1.0);
  float ink = 1.0 - smoothstep(lw - fw, lw + fw, dl);
  ink = mix(ink, lw, smoothstep(0.35, 0.9, fw));

  // visor: a sphere mirror of the cosmos, and a small gravitational lens under the cursor
  vec3 nV = normalize(rot * (vObj - visorC));
  vec3 R = reflect(-v, nV);
  vec2 env = vec2(atan(R.x, R.z) / 6.2831853 + 0.5, 0.5 - R.y * 0.42);
  vec2 dpx = (gl_FragCoord.xy - lens.xy) / res.y;
  float r = length(dpx);
  float tE = 0.052 * lens.z;
  vec2 dir = dpx / max(r, 1e-5);
  float beta = r - tE * tE / max(r, 0.004);
  env += dir * (beta - r) * 1.35;
  env.y -= time * 0.0015;
  vec3 sky = texture(cosmos, env).rgb;
  sky = pow(sky, vec3(0.92)) * 1.25;
  float hole = smoothstep(tE * 0.42, tE * 0.6, r);
  float ring = exp(-pow((r - tE * 0.62) / (0.0025 + tE * 0.05), 2.0)) * lens.z;
  sky = sky * mix(1.0, hole, step(0.001, lens.z)) + vec3(0.72, 0.86, 1.0) * ring * 0.55;
  float fres = 0.55 + 0.45 * pow(1.0 - nv, 3.0);
  vec3 H = normalize(L1 + v);
  float spec = pow(max(dot(nV, H), 0.0), 220.0) * 1.4 + pow(max(dot(nV, H), 0.0), 18.0) * 0.06;
  vec3 vcol = sky * fres + vec3(0.85, 0.92, 1.0) * spec;

  oA = vec4(tone, ink, visor, 1.0);
  oB = vec4(vcol, rim);
}`;

const QUAD_VS = /* glsl */ `
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const POST_FS = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tA, tB, titleL;
uniform vec2 res;
uniform float time, dpr, skyAmt;
uniform vec2 glowAt, par;
uniform vec3 planet;       // centre (device px, from bottom-left) and radius
out vec4 o;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
float bayer2(vec2 p) { p = mod(p, 2.0); return p.x < 1.0 ? (p.y < 1.0 ? 0.0 : 0.5) : (p.y < 1.0 ? 0.75 : 0.25); }
float bayer4(vec2 p) { return bayer2(floor(p * 0.5)) * 0.25 + bayer2(p) ; }

const vec3 SILVER = vec3(0.88, 0.90, 0.94);
const vec3 ICE = vec3(0.62, 0.82, 1.0);

vec3 sky(vec2 uv, vec2 px) {
  float a = res.x / res.y;
  vec2 cp = px / dpr;                                   // css px
  // ground: a deep night with a cold glow behind the figure
  vec3 c = mix(vec3(0.016, 0.026, 0.06), vec3(0.04, 0.065, 0.14), smoothstep(1.0, 0.25, uv.y));
  vec2 g = (uv - glowAt) * vec2(a, 1.0);
  c += vec3(0.035, 0.06, 0.13) * exp(-dot(g, g) * 2.6);

  // a nebula drawn as a dot screen: ordered dither of an fbm cloud lying along a diagonal band
  vec2 q = uv * vec2(a, 1.0) + par * vec2(0.03, 0.02);
  float band = exp(-pow((q.y - 0.42 * q.x + 0.02) / 0.2, 2.0));
  float f = fbm(q * 2.4 + vec2(time * 0.006, -time * 0.003));
  float f2 = fbm(q * 6.0 - 3.0);
  float dens = clamp((f * 1.3 - 0.5) * band * 1.7 + (f2 - 0.55) * 0.3 * band, 0.0, 1.0);
  vec2 cell = floor(cp / 2.6);
  vec2 inC = fract(cp / 2.6) - 0.5;
  float dotOn = step(bayer4(cell), dens * 0.95) * smoothstep(0.42, 0.28, length(inC));
  c += mix(ICE, SILVER, f2) * dotOn * (0.1 + 0.2 * dens);

  // stars: fine dots on a slow layer, and engraved crosses on a nearer one
  vec2 sp = cp + par * 10.0;
  vec2 sc = floor(sp / 5.0);
  float h = hash(sc);
  if (h > 0.986) {
    float s = smoothstep(0.55, 0.0, length(fract(sp / 5.0) - 0.5));
    c += SILVER * s * (0.25 + 0.5 * hash(sc + 2.0)) * (0.65 + 0.35 * sin(time * (0.5 + h * 2.0) + h * 40.0));
  }
  vec2 xp = cp + par * 22.0;
  vec2 xc = floor(xp / 34.0);
  float hx = hash(xc + 9.0);
  if (hx > 0.93) {
    vec2 l = (fract(xp / 34.0) - 0.5) * 34.0 + (vec2(hash(xc), hash(xc + 4.0)) - 0.5) * 18.0;
    float arm = 2.5 + 4.0 * hash(xc + 1.0);
    float cr = max(step(abs(l.x), 0.5) * step(abs(l.y), arm), step(abs(l.y), 0.5) * step(abs(l.x), arm));
    float tw = 0.55 + 0.45 * sin(time * (0.7 + hx) + hx * 60.0);
    c += mix(SILVER, ICE, hash(xc + 5.0)) * cr * 0.6 * tw;
  }

  // the planet below: the same engraving as the bust, lit only along the far rim
  vec2 d = (px - planet.xy) / planet.z;
  float r = length(d);
  if (r < 1.0) {
    vec3 n = vec3(d, sqrt(1.0 - r * r));
    // lit from behind: a hairline of light on the rim, then the night side in faint engraved lines
    float depth = (1.0 - r) * planet.z / dpr;              // css px below the horizon
    float tone = 1.25 * exp(-depth / 3.5) + 0.32 * exp(-depth / 38.0) + 0.05;
    tone *= 0.75 + 0.25 * smoothstep(-0.6, 0.4, d.x / r + 0.2);
    float ph = px.y / (2.7 * dpr) + n.z * 24.0;
    float dl = abs(fract(ph) - 0.5) * 2.0;
    float lw = clamp(tone, 0.0, 1.0);
    float fw = fwidth(ph);
    float line = 1.0 - smoothstep(lw - fw, lw + fw, dl);
    c = mix(vec3(0.01, 0.016, 0.036), mix(ICE, SILVER, clamp(tone - 0.3, 0.0, 1.0)), line * 0.92);
  } else {
    float above = (r - 1.0) * planet.z / dpr;
    c += ICE * (exp(-above / 5.0) * 0.5 + exp(-above / 60.0) * 0.12) * smoothstep(-0.3, 0.95, d.y / r);
  }
  return c * skyAmt;
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = vUv;
  vec4 A = texture(tA, uv);
  vec4 B = texture(tB, uv);
  vec3 col = sky(uv, px);

  // the wordmark, made of stardust, behind the bust
  float tt = texture(titleL, uv).r;
  col = mix(col, mix(vec3(0.95, 0.96, 0.98), ICE, 0.12), tt * (1.0 - A.w * 0.97));

  // the bust: engraved silver, icy where the rim light falls, colour where the cosmos shows
  vec3 inkCol = mix(SILVER, ICE, clamp(B.w * 1.6, 0.0, 1.0));
  col = mix(col, col * 0.55, A.w * (1.0 - A.z) * 0.6);
  col = mix(col, inkCol, A.y * (1.0 - A.z));
  col = mix(col, B.rgb, A.z);

  vec2 q = uv - 0.5;
  col *= 1.0 - dot(q, q) * 0.5;
  col += (hash(px + fract(time) * 91.0) - 0.5) * 0.016;
  o = vec4(col, 1.0);
}`;

/** Orbits around the figure: hairline rings in 3D, some dashed, passing behind and in front of it. */
const RING_VS = /* glsl */ `
in vec3 position;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out float vAng;
void main() {
  vAng = atan(position.z, position.x);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}`;
const RING_FS = /* glsl */ `
precision highp float;
in float vAng;
uniform float dash, bright;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
void main() {
  if (dash > 0.0 && fract(vAng / 6.2831853 * dash) > 0.55) discard;
  oA = vec4(0.0, bright, 0.0, 0.0);
  oB = vec4(0.0, 0.0, 0.0, 0.7);
}`;
const BODY_VS = /* glsl */ `
in vec3 position;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform float uDpr;
void main() {
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  gl_PointSize = 4.5 * uDpr;
}`;
const BODY_FS = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float r = length(q);
  if (r > 0.5) discard;
  float ring = step(0.3, r);          // a small open circle, like a mark on a chart
  oA = vec4(0.0, 0.9 * ring + 0.9 * step(r, 0.12), 0.0, 0.0);
  oB = vec4(0.0, 0.0, 0.0, 1.0);
}`;

export type Bust = {
  height: number;
  visorC: THREE.Vector3;
  visorR: number;
  anchors: Record<string, THREE.Vector3>;
};

export class Renderer {
  gl: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(19, 1, 0.1, 30);
  scene = new THREE.Scene();
  pivot = new THREE.Group();
  mesh?: THREE.Mesh;
  bust?: Bust;
  dust?: Dust;
  A: THREE.WebGLRenderTarget;
  E: THREE.WebGLRenderTarget;
  titleTex: THREE.CanvasTexture;
  titleCanvas = document.createElement('canvas');
  title: TitleDust;
  rings = new THREE.Group();
  bodies: THREE.Points;
  private orbits: { ring: THREE.Object3D; r: number; speed: number; phase: number }[] = [];
  sceneMat: THREE.RawShaderMaterial;
  postMat: THREE.RawShaderMaterial;
  quadScene = new THREE.Scene();
  splatScene = new THREE.Scene();
  ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  w = 1; h = 1; dpr = 1;

  constructor(canvas: HTMLCanvasElement, public lite: boolean) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.dpr = Math.min(devicePixelRatio || 1, lite ? 1.5 : 2);
    this.A = new THREE.WebGLRenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.E = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.titleTex = new THREE.CanvasTexture(this.titleCanvas);
    this.titleTex.minFilter = THREE.LinearFilter;
    this.titleTex.generateMipmaps = false;

    this.sceneMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: SCENE_VS, fragmentShader: SCENE_FS, side: THREE.DoubleSide,
      uniforms: {
        map: { value: null }, cosmos: { value: null }, erode: { value: this.E.texture }, camPos: { value: new THREE.Vector3() },
        rot: { value: new THREE.Matrix3() }, visorC: { value: new THREE.Vector3() }, visorR: { value: 0.2 },
        axis: { value: new THREE.Vector3(0, 1, 0.42).normalize() }, dens: { value: 5.2 }, bend: { value: 16 }, depth0: { value: -3 },
        lens: { value: new THREE.Vector3(-1e4, -1e4, 0) }, res: { value: new THREE.Vector2(1, 1) }, time: { value: 0 },
      },
    });
    this.postMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: QUAD_VS, fragmentShader: POST_FS, depthTest: false, depthWrite: false,
      uniforms: {
        tA: { value: this.A.textures[0] }, tB: { value: this.A.textures[1] }, titleL: { value: null },
        res: { value: new THREE.Vector2() }, time: { value: 0 }, dpr: { value: 1 }, skyAmt: { value: 0 },
        glowAt: { value: new THREE.Vector2(0.5, 0.6) }, par: { value: new THREE.Vector2() }, planet: { value: new THREE.Vector3(0, -1e5, 1) },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMat);
    quad.frustumCulled = false;
    this.quadScene.add(quad);
    this.scene.add(this.pivot);

    this.title = new TitleDust(this.gl, lite ? 160 : 256, this.titleTex);
    this.postMat.uniforms.titleL.value = this.title.layer.texture;

    // three orbits around the figure, one dashed, each carrying a small body
    const circle = (n: number) => {
      const p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; p[i * 3] = Math.cos(a); p[i * 3 + 2] = Math.sin(a); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      return g;
    };
    const geo = circle(360);
    const spec = [
      { r: 0.78, tx: 0.3, tz: 0.16, dash: 0, bright: 0.5, speed: 0.11, y: 0.66 },
      { r: 1.08, tx: -0.22, tz: -0.32, dash: 90, bright: 0.42, speed: -0.07, y: 0.58 },
      { r: 1.55, tx: 0.4, tz: 0.55, dash: 0, bright: 0.26, speed: 0.045, y: 0.5 },
    ];
    for (const o of spec) {
      const tilt = new THREE.Group();
      tilt.position.y = o.y;
      tilt.rotation.set(o.tx, 0, o.tz);
      const ring = new THREE.LineLoop(geo, new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: RING_VS, fragmentShader: RING_FS,
        uniforms: { dash: { value: o.dash }, bright: { value: o.bright } },
      }));
      ring.scale.setScalar(o.r);
      ring.frustumCulled = false;
      tilt.add(ring);
      this.rings.add(tilt);
      this.orbits.push({ ring: tilt, r: o.r, speed: o.speed, phase: Math.random() * 6.28 });
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(spec.length * 3), 3));
    this.bodies = new THREE.Points(bg, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: BODY_VS, fragmentShader: BODY_FS, uniforms: { uDpr: { value: 1 } },
    }));
    this.bodies.frustumCulled = false;
    this.scene.add(this.rings, this.bodies);
  }

  async load(base: string, onProgress: (p: number) => void) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const tl = new THREE.TextureLoader();
    let pm = 0, pt = 0;
    const tick = () => onProgress(pm * 0.8 + pt * 0.2);
    const [gltf, cosmos] = await Promise.all([
      loader.loadAsync(`${base}unknown/bust.glb`, (e) => { if (e.total) { pm = e.loaded / e.total; tick(); } }),
      tl.loadAsync(`${base}unknown/cosmos.webp`).then((t) => { pt = 1; tick(); return t; }),
    ]);
    cosmos.colorSpace = THREE.NoColorSpace;
    cosmos.anisotropy = 4;
    cosmos.wrapS = cosmos.wrapT = THREE.MirroredRepeatWrapping;

    let mesh: THREE.Mesh | undefined;
    gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !mesh) mesh = o as THREE.Mesh; });
    if (!mesh) throw new Error('no mesh');
    // quantised attributes (int16, normalised) can't hold transformed values: copy to float first
    const src = mesh.geometry as THREE.BufferGeometry;
    const geo = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const a = src.getAttribute(name) as THREE.BufferAttribute;
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k);
      geo.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
    }
    geo.setIndex(src.index);
    mesh.updateWorldMatrix(true, false);
    geo.applyMatrix4(mesh.matrixWorld);
    const map = (mesh.material as THREE.MeshStandardMaterial).map!;
    map.colorSpace = THREE.NoColorSpace;
    map.anisotropy = 4;

    const { bust, lumAt } = this.measure(geo, map);
    this.bust = bust;
    const m = new THREE.Mesh(geo, this.sceneMat);
    m.frustumCulled = false;
    m.renderOrder = 0;
    this.mesh = m;
    this.pivot.add(m);
    const u = this.sceneMat.uniforms;
    u.map.value = map;
    u.cosmos.value = cosmos;
    u.visorC.value.copy(bust.visorC);
    u.visorR.value = bust.visorR;

    // the grains
    const size = this.lite ? 256 : 512;
    const { visorC, visorR } = bust;
    const s = sampleSurface(geo, lumAt, size, (p, lum) => lum < 0.16 && Math.abs(p.distanceTo(visorC) - visorR) < 0.03);
    this.dust = new Dust(this.gl, size, s.home, s.nrm, cosmos, this.lite ? 1800 : 5000);
    this.dust.points.renderOrder = 1;
    this.pivot.add(this.dust.points);
    this.scene.add(this.dust.motes);
    const splatPivot = new THREE.Group();
    splatPivot.add(this.dust.splat);
    this.splatScene.add(splatPivot);
    this.splatPivot = splatPivot;
    this.resize(this.w, this.h);
  }
  splatPivot?: THREE.Group;

  /** Finds the visor (dark texels on the front) and fits a sphere to it; picks anchor points for the tags. */
  measure(geo: THREE.BufferGeometry, map: THREE.Texture) {
    const img = map.image as CanvasImageSource & { width: number; height: number };
    const S = 512;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const cx = cv.getContext('2d', { willReadFrequently: true })!;
    cx.drawImage(img, 0, 0, S, S);
    const px = cx.getImageData(0, 0, S, S).data;
    const lumAt = (u: number, v: number) => {
      const k = (Math.min(S - 1, Math.max(0, Math.floor(v * S))) * S + Math.min(S - 1, Math.max(0, Math.floor(u * S)))) * 4;
      return (px[k] * 0.299 + px[k + 1] * 0.587 + px[k + 2] * 0.114) / 255;
    };
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const nor = geo.attributes.normal as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const bb = new THREE.Box3();
    const idx = geo.index!;
    const q = new THREE.Vector3();
    for (let i = 0; i < idx.count; i += 7) bb.expandByPoint(q.fromBufferAttribute(pos, idx.getX(i)));
    const height = bb.max.y - bb.min.y;
    const M = new Float64Array(16), V = new Float64Array(4);
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      if (nor.getZ(i) < 0.15) continue;
      if (lumAt(uv.getX(i), uv.getY(i)) > 0.13) continue;
      p.fromBufferAttribute(pos, i);
      if (p.y < bb.min.y + height * 0.55) continue;
      const row = [p.x, p.y, p.z, 1], rhs = -(p.x * p.x + p.y * p.y + p.z * p.z);
      for (let a = 0; a < 4; a++) { V[a] += row[a] * rhs; for (let b = 0; b < 4; b++) M[a * 4 + b] += row[a] * row[b]; }
    }
    const sol = solve4(M, V);
    const visorC = new THREE.Vector3(-sol[0] / 2, -sol[1] / 2, -sol[2] / 2);
    const visorR = Math.sqrt(Math.max(1e-6, visorC.lengthSq() - sol[3]));

    const ray = new THREE.Raycaster();
    const tmp = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const hitAt = (x: number, y: number) => {
      ray.set(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1));
      const h = ray.intersectObject(tmp, false)[0];
      return h ? h.point.clone() : new THREE.Vector3(x, y, 0);
    };
    const W = bb.max.x - bb.min.x;
    const anchors = {
      visor: hitAt(visorC.x + visorR * 0.62, visorC.y + visorR * 0.5),
      seal: hitAt(bb.min.x + W * 0.67, bb.min.y + height * 0.535),
      suit: hitAt(bb.min.x + W * 0.14, bb.min.y + height * 0.42),
    };
    return { bust: { height, visorC, visorR, anchors }, lumAt };
  }

  resize(w: number, h: number) {
    this.w = w; this.h = h;
    const W = Math.round(w * this.dpr), H = Math.round(h * this.dpr);
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(w, h, false);
    this.A.setSize(W, H);
    this.E.setSize(Math.round(W / 2), Math.round(H / 2));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.postMat.uniforms.res.value.set(W, H);
    this.postMat.uniforms.dpr.value = this.dpr;
    this.sceneMat.uniforms.res.value.set(W, H);
    this.sceneMat.uniforms.dens.value = 2.7 * this.dpr;
    if (this.dust) {
      // grains a little over one css pixel; splats big enough to close the gaps between neighbours
      const pm = (this.dust.points.material as THREE.RawShaderMaterial).uniforms;
      pm.uDpr.value = this.dpr;
      pm.uSize.value = this.lite ? 2.0 : 1.55;
      (this.dust.splat.material as THREE.RawShaderMaterial).uniforms.uSplat.value = Math.max(3, Math.round((this.lite ? 5 : 3.2) * this.dpr * 0.5 * 2));
      (this.dust.motes.material as THREE.RawShaderMaterial).uniforms.uDpr.value = this.dpr;
    }
  }

  /**
   * The wordmark as a white mask: Michroma, thickened with a round stroke and widened, so it reads
   * heavy and extended. Fitted to `width`, cap height at most `maxCap`. Returns its box in css px.
   */
  drawWordmark(text: string, font: string, x: number, top: number, width: number, maxCap: number, track = 0.02) {
    const W = Math.round(this.w * this.dpr), H = Math.round(this.h * this.dpr);
    const c = this.titleCanvas;
    c.width = W; c.height = H;
    const cx = c.getContext('2d')!;
    const SX = 1.2, STROKE = 0.085, CAP = 0.705;
    cx.font = `100px ${font}`;
    let nat = 0;
    for (const ch of text) nat += cx.measureText(ch).width + track * 100;
    nat -= track * 100;
    let size = width / ((nat / 100) * SX + STROKE * SX);
    size = Math.min(size, maxCap / (CAP + STROKE));
    const real = ((nat / 100) * SX + STROKE * SX) * size;
    const x0 = x + (width - real) / 2;
    const base = top + (CAP + STROKE / 2) * size;
    cx.clearRect(0, 0, W, H);
    cx.save();
    cx.scale(this.dpr, this.dpr);
    cx.translate(x0 + (STROKE * SX * size) / 2, base);
    cx.scale(SX, 1);
    cx.font = `${size}px ${font}`;
    cx.fillStyle = cx.strokeStyle = '#fff';
    cx.lineJoin = 'round';
    cx.lineWidth = STROKE * size;
    let px = 0;
    for (const ch of text) {
      cx.fillText(ch, px, 0);
      cx.strokeText(ch, px, 0);
      px += cx.measureText(ch).width + track * size;
    }
    cx.restore();
    this.titleTex.needsUpdate = true;
    this.title.resample(c, this.w, this.h, this.dpr);
    return { x: x0, top, width: real, bottom: base + (STROKE / 2) * size, size };
  }

  titleShow = 0;
  titleLetters = 0;

  render(time: number, dt: number) {
    const gl = this.gl;
    const dust = this.dust!;
    this.pivot.updateMatrixWorld(true);
    this.camera.updateMatrixWorld();
    const model = this.mesh!.matrixWorld;

    dust.step(dt, time, model, this.camera, this.w / this.h);

    // erosion mask: hot grains at their homes
    this.splatPivot!.matrix.copy(model);
    this.splatPivot!.matrixAutoUpdate = false;
    this.splatPivot!.matrixWorldNeedsUpdate = true;
    gl.setRenderTarget(this.E);
    gl.setClearColor(0x000000, 0);
    gl.clear();
    gl.render(this.splatScene, this.camera);

    const su = this.sceneMat.uniforms;
    su.camPos.value.copy(this.camera.position);
    su.rot.value.setFromMatrix4(model);
    su.depth0.value = -this.camera.position.distanceTo(new THREE.Vector3(0, 0.55, 0));
    su.time.value = time;
    const pm = (dust.points.material as THREE.RawShaderMaterial).uniforms;
    pm.camPos.value.copy(this.camera.position);
    pm.uTime.value = time;
    (dust.motes.material as THREE.RawShaderMaterial).uniforms.uTime.value = time;
    // the orbits turn slowly; each carries its body round
    const bp = this.bodies.geometry.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    this.orbits.forEach((o, i) => {
      o.ring.rotation.y = time * o.speed * 0.3;
      const a = o.phase + time * o.speed * 2.2;
      v.set(Math.cos(a) * o.r, 0, Math.sin(a) * o.r);
      o.ring.updateMatrixWorld(true);
      v.applyMatrix4(o.ring.matrixWorld);
      bp.setXYZ(i, v.x, v.y, v.z);
    });
    bp.needsUpdate = true;
    (this.bodies.material as THREE.RawShaderMaterial).uniforms.uDpr.value = this.dpr;
    gl.setRenderTarget(this.A);
    gl.clear();
    gl.render(this.scene, this.camera);

    this.title.step(dt, time, this.titleShow, this.titleLetters);

    const pu = this.postMat.uniforms;
    pu.time.value = time;
    gl.setRenderTarget(null);
    gl.render(this.quadScene, this.ortho);
  }
}

function solve4(M: Float64Array, V: Float64Array) {
  const a = Array.from({ length: 4 }, (_, i) => [M[i * 4], M[i * 4 + 1], M[i * 4 + 2], M[i * 4 + 3], V[i]]);
  for (let c = 0; c < 4; c++) {
    let piv = c;
    for (let r = c + 1; r < 4; r++) if (Math.abs(a[r][c]) > Math.abs(a[piv][c])) piv = r;
    [a[c], a[piv]] = [a[piv], a[c]];
    for (let r = 0; r < 4; r++) {
      if (r === c) continue;
      const k = a[r][c] / a[c][c];
      for (let j = c; j < 5; j++) a[r][j] -= k * a[c][j];
    }
  }
  return a.map((row, i) => row[4] / row[i]);
}
