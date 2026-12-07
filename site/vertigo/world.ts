// The well: ONE ribbon of screens coiling down a void, and nothing else.
// Small screens are a shuffle of every site the studio has made, so no two
// neighbours show the same one. Each of the ten works is a large screen set into
// that same ribbon, in the place of nine small ones. A deck with a man on it
// hangs in front of the work you are at. Everything is placed from one number,
// the level `s`.
import * as THREE from 'three';
import { works, archive, STILLS, TILE } from './data';

export const N = works.length;
const TAU = Math.PI * 2;

/** Sizes in metres. */
export const G = {
  TW: 8, TH: 5,          // a small screen
  GC: 0.8, GR: 0.5,      // gaps between columns and between rows: 3 x 3 small screens are exactly one large one
  COLS: 30,              // small screens per turn
  ROWS: 3,
  PITCH: 23,             // drop per turn
  DCOL: 2,               // how many columns round each work sits from the one above
  FW: 25.6, FH: 16,      // a large screen
  PROUD: 2.3,            // a large screen is flat and the ribbon is round: its middle stands this far in
  POP: 2.4,              // the one you are at comes this much further towards you
  ABOVE: 3.4, BELOW: 2.2,  // turns of ribbon above the first work and below the last
  END_TURN: (50 * Math.PI) / 180,
  R: 0,
};
G.R = (G.COLS * (G.TW + G.GC)) / TAU;
export const BAND = G.ROWS * G.TH + (G.ROWS - 1) * G.GR;
export const DTH = (G.DCOL * TAU) / G.COLS;
export const STEP_U = 1 + G.DCOL / G.COLS;
export const STEP_Y = G.PITCH * STEP_U;
export const U_MIN = -G.ABOVE;
export const U_MAX = (N - 1) * STEP_U + G.BELOW;
export const Y_TOP = -G.PITCH * U_MIN + 34;
export const Y_FLOOR = -G.PITCH * U_MAX - BAND / 2 - 1.2;
/** Where the deck's floor is, measured from the centre of a large screen. */
export const DECK_Y = -G.FH / 2 + 2.5;
const END_DROP = -(N - 1) * STEP_Y - (Y_FLOOR - DECK_Y + 0.25);
const RB = G.R - G.PROUD - G.POP;

/** Height and angle of the rig at level s. Past the last work it sinks to the floor. */
export function levelY(s: number) {
  const e = Math.max(0, s - (N - 1));
  return -Math.min(s, N - 1) * STEP_Y - ease(e) * END_DROP;
}
export function levelPhi(s: number) {
  const e = Math.max(0, s - (N - 1));
  return Math.min(s, N - 1) * DTH + ease(e) * G.END_TURN;
}
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/**
 * The frame the large screen of level s is presented in: origin at its centre
 * once it has come forward, x to the viewer's right, y up, z towards the viewer.
 */
export function frame(s: number, out: THREE.Matrix4) {
  const phi = levelPhi(s), y = levelY(s);
  const c = Math.cos(phi), sn = Math.sin(phi);
  return out.set(
    -sn, 0, -c, c * RB,
    0, 1, 0, y,
    c, 0, -sn, sn * RB,
    0, 0, 0, 1,
  );
}

// ---------------------------------------------------------------- shaders

const FOG = /* glsl */`
uniform float uTop; uniform float uBot; uniform float uDensity;
uniform vec3 uHazeTop; uniform vec3 uHazeMid; uniform vec3 uHazeDeep;
vec3 haze(float y) {
  float h = clamp((y - uBot) / (uTop - uBot), 0., 1.);
  vec3 c = mix(uHazeDeep, uHazeMid, smoothstep(0., .5, h));
  return mix(c, uHazeTop, pow(smoothstep(.62, 1., h), 1.7));
}
vec3 fog(vec3 col, vec3 wp) {
  float T = exp(-distance(wp, cameraPosition) * uDensity);
  return col * T + haze(wp.y) * (1. - T);
}
`;

const SCREEN = /* glsl */`
uniform highp sampler2DArray uArr;
uniform float uFocus; uniform float uBlur; uniform float uSmear;
/** one screen's picture, softened by how far it is from the plane in focus */
vec3 picture(vec2 uv, float layer, float dist) {
  float near = max(uFocus - dist, 0.) / uFocus, far = max(dist - uFocus * 1.25, 0.) / (uFocus * 4.);
  float b = uBlur * (near * 2.6 + min(far, 1.) * .8);
  vec2 q = vec2(uv.x, 1. - uv.y);
  if (uSmear < .0006) return texture(uArr, vec3(q, layer), b).rgb;
  vec3 c = vec3(0.);
  for (int i = 0; i < 5; i++) c += texture(uArr, vec3(q + vec2(0., (float(i) - 2.) * uSmear), layer), b + 1.).rgb;
  return c * .2;
}
/** rounded rectangle, in metres */
float box(vec2 p, vec2 hs, float r) { vec2 q = abs(p) - (hs - r); return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
`;

const tileVert = /* glsl */`
uniform float uR; uniform vec2 uTile;
in float aPhi; in float aY; in float aLayer; in float aRnd; in float aU;
out vec2 vUv; out vec3 vW; out vec3 vN; out float vLayer; out float vRnd; out float vU;
void main() {
  float c = cos(aPhi), s = sin(aPhi);
  vec3 w = vec3(c * uR, aY, s * uR) + vec3(-s, 0., c) * position.x * uTile.x + vec3(0., position.y * uTile.y, 0.);
  vUv = uv; vW = w; vN = vec3(-c, 0., -s); vLayer = aLayer; vRnd = aRnd; vU = aU;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;

const tileFrag = /* glsl */`
${FOG}
${SCREEN}
uniform vec2 uTile; uniform float uPower; uniform float uPowerAt; uniform float uGain; uniform float uWall;
in vec2 vUv; in vec3 vW; in vec3 vN; in float vLayer; in float vRnd; in float vU;
void main() {
  vec2 p = (vUv - .5) * uTile;
  float sd = box(p, uTile * .5, .14);
  float aa = max(fwidth(sd), 1e-4);
  float alpha = 1. - smoothstep(-aa, aa, sd);
  if (alpha < .01) discard;
  float dist = distance(vW, cameraPosition);
  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1. - max(dot(vN, V), 0.), 3.);
  vec3 col = picture(vUv, vLayer, dist) * uGain;
  // the wave that switches the ribbon on, running out from the first work
  float du = abs(vU - uPowerAt);
  float on = 1. - smoothstep(uPower - .35, uPower, du);
  col = col * on + vec3(1., .86, .66) * exp(-pow((du - uPower) / .12, 2.)) * .5;
  col *= uWall * mix(.84, 1., vRnd);
  col = col * mix(1., .62, fres) + haze(vW.y + 20.) * fres * .16; // glass at a grazing angle
  col *= mix(1., .1, smoothstep(-.14, -.05, sd));               // bezel
  gl_FragColor = vec4(fog(col, vW), alpha);
}`;

const bigVert = /* glsl */`
out vec2 vUv; out vec3 vW; out vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vUv = uv; vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const bigFrag = /* glsl */`
${FOG}
${SCREEN}
uniform sampler2D uStill; uniform sampler2D uFilm;
uniform float uLayer; uniform float uStillMix; uniform float uFilmMix; uniform vec2 uSize;
uniform float uGlow; uniform float uLit; uniform float uGain; uniform float uEdge; uniform vec3 uRail;
in vec2 vUv; in vec3 vW; in vec3 vN;
vec3 sharp(sampler2D t, vec2 uv) {
  if (uSmear < .0006) return texture(t, uv).rgb;
  vec3 c = vec3(0.);
  for (int i = 0; i < 5; i++) c += texture(t, uv + vec2(0., (float(i) - 2.) * uSmear)).rgb;
  return c * .2;
}
void main() {
  vec2 p = (vUv - .5) * uSize;
  float sd = box(p, uSize * .5, .22);
  float aa = max(fwidth(sd), 1e-4);
  float alpha = 1. - smoothstep(-aa, aa, sd);
  if (alpha < .01) discard;
  float dist = distance(vW, cameraPosition);
  vec3 col = picture(vUv, uLayer, dist);
  if (uStillMix > .001) col = mix(col, sharp(uStill, vUv), uStillMix);
  if (uFilmMix > .001) col = mix(col, sharp(uFilm, vUv), uFilmMix);
  col *= uGain * uLit * (1. + uGlow * .08);
  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1. - max(dot(vN, V), 0.), 3.);
  col = col * mix(1., .74, fres) + haze(vW.y + 20.) * fres * .14;
  // its frame: dark at rest, a lit line when this is the work you are at
  float lw = max(.09, 1.7 * aa);                    // never thinner than a line you can see from across the well
  float bz = smoothstep(-.08 - lw, -.08, sd);
  col = mix(col, mix(col * .08, uRail * (.8 + .3 * uGlow), uEdge), bz);
  gl_FragColor = vec4(fog(col, vW), alpha);
}`;

const solidVert = /* glsl */`
out vec3 vW; out vec3 vN; out vec3 vL; out vec2 vUv;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vL = position; vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** Dark built things: the body of a large screen, the deck. */
const solidFrag = /* glsl */`
${FOG}
uniform vec3 uColor; uniform vec3 uKey; uniform vec3 uRail; uniform float uKind; uniform float uRadius;
uniform vec3 uShadow; uniform float uLit;
in vec3 vW; in vec3 vN; in vec3 vL; in vec2 vUv;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float up = vN.y * .5 + .5;
  vec3 col = uColor * (.55 + .7 * up) + haze(vW.y + 40.) * pow(1. - abs(dot(vN, V)), 3.) * .3;
  if (uKind > .5) {                                       // the deck
    float r = length(vL.xz) / uRadius;
    if (vN.y > .5) {
      vec2 q = vL.xz - uShadow.xz;
      float pool = exp(-(q.x * q.x * .09 + pow(vL.z + 1.4, 2.) * .16));
      col += uKey * pool * .34 * uLit;
      col *= 1. - .72 * exp(-dot(q, q) / .5);
      col += uRail * smoothstep(.955, .972, r) * .9;
    } else if (abs(vN.y) < .5) {
      col += uRail * (1. - smoothstep(.0, .03, abs(vL.y - .06))) * .8;
    }
  }
  gl_FragColor = vec4(fog(col, vW), 1.);
}`;

const manFrag = /* glsl */`
${FOG}
uniform sampler2D uMap; uniform vec3 uKey; uniform float uLit;
in vec3 vW; in vec2 vUv;
void main() {
  vec4 t = texture(uMap, vUv);
  if (t.a < .01) discard;
  float l = dot(t.rgb, vec3(.3, .6, .1));
  vec3 key = mix(vec3(1.), uKey * 1.5, .7);
  vec3 col = t.rgb * mix(vec3(.5, .58, .62), key * 1.25, smoothstep(.2, .7, l)) * (.35 + .65 * uLit);
  gl_FragColor = vec4(fog(col, vW) * t.a, t.a);
}`;

/** The air the ribbon hangs in: light at the top of the well, dark at the bottom. */
const airFrag = /* glsl */`
${FOG}
uniform float uAir;
in vec3 vW;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 col = haze(vW.y) * uAir + (hash(gl_FragCoord.xy) - .5) / 255.;
  gl_FragColor = vec4(col, 1.);
}`;

const floorFrag = /* glsl */`
${FOG}
uniform float uRadius; uniform vec3 uKey;
in vec3 vW; in vec3 vL;
void main() {
  float r = length(vW.xz);
  float rings = 1. - smoothstep(.0, .06 + fwidth(r), abs(fract(r / 4.) - .5) * 4. - 1.9);
  vec3 col = vec3(.012, .026, .034) + vec3(.03, .06, .07) * rings * .5;
  col += uKey * exp(-abs(uRadius - r) / 7.) * .18;
  col *= 1. - smoothstep(uRadius + 4., uRadius + 30., r);
  gl_FragColor = vec4(fog(col, vW), 1.);
}`;

// ---------------------------------------------------------------- the world

export type Pick = { k: number; front: boolean } | null;

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(48, 1, 0.5, 1200);
  lite: boolean;
  shared: Record<string, THREE.IUniform>;
  private arr!: THREE.DataArrayTexture;
  private tw: number; private th: number;
  private layers: number;
  private tiles!: THREE.Mesh;
  private tileMat!: THREE.ShaderMaterial;
  /** the large screens, one per work */
  screens: { group: THREE.Group; mat: THREE.ShaderMaterial; inv: THREE.Matrix4; pop: number }[] = [];
  private deck!: THREE.Mesh; private deckMat!: THREE.ShaderMaterial;
  private man!: THREE.Mesh; private manMat!: THREE.ShaderMaterial;
  private cables!: THREE.LineSegments;
  private floorMat!: THREE.ShaderMaterial;
  /** mean colour of every layer, 0..1 */
  avg: Float32Array;
  private m = new THREE.Matrix4(); private m2 = new THREE.Matrix4(); private v = new THREE.Vector3(); private v2 = new THREE.Vector3();
  private ray = new THREE.Ray(); private key = new THREE.Color(); private key2 = new THREE.Color();
  manAt = new THREE.Vector3(2.4, DECK_Y, 10.6);

  constructor(canvas: HTMLCanvasElement, lite: boolean) {
    this.lite = lite;
    this.tw = lite ? TILE.w / 2 : TILE.w; this.th = lite ? TILE.h / 2 : TILE.h;
    this.layers = N * STILLS + archive.length;
    this.avg = new Float32Array(this.layers * 3).fill(0.1);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x03090c, 1);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // the shaders write display values themselves

    this.shared = {
      uTop: { value: Y_TOP }, uBot: { value: Y_FLOOR }, uDensity: { value: 0.004 },
      uHazeTop: { value: new THREE.Color(0.4, 0.58, 0.62) },
      uHazeMid: { value: new THREE.Color(0.026, 0.066, 0.084) },
      uHazeDeep: { value: new THREE.Color(0.006, 0.016, 0.022) },
      uArr: { value: null }, uFocus: { value: 24 }, uBlur: { value: 1 }, uSmear: { value: 0 },
      uPower: { value: 0 }, uPowerAt: { value: 0 }, uAir: { value: 1 }, uGain: { value: 1 }, uLit: { value: 0 }, uWall: { value: 1 },
      uRail: { value: new THREE.Color(1.0, 0.8, 0.52) },
      uKey: { value: new THREE.Color(0.5, 0.5, 0.5) },
    };
    this.build();
  }

  private mat(vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}, extra: THREE.ShaderMaterialParameters = {}) {
    return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...this.shared, ...uniforms }, ...extra });
  }

  private build() {
    const gl = this.renderer;
    // ---- the array of pictures
    this.arr = new THREE.DataArrayTexture(null, this.tw, this.th, this.layers);
    this.arr.format = THREE.RGBAFormat; this.arr.type = THREE.UnsignedByteType;
    this.arr.minFilter = THREE.LinearMipmapLinearFilter; this.arr.magFilter = THREE.LinearFilter;
    this.arr.generateMipmaps = true; this.arr.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    this.arr.needsUpdate = true;
    this.shared.uArr.value = this.arr;

    // ---- the ribbon. Every picture goes into one long order in which a site's own pages are kept far apart;
    // the order is then laid along the ribbon on a slant, so no screen shows the same site as a neighbour
    // and the same picture only comes round again on the far side of the well.
    const jMin = Math.ceil(U_MIN * G.COLS), jMax = Math.floor(U_MAX * G.COLS);
    const turn = G.COLS + G.DCOL, PER = STILLS - 1;
    /** the work whose large screen is within `reach` columns of column j, or -1 */
    const workAt = (j: number, reach: number) => { const k = Math.round(j / turn); return k >= 0 && k < N && Math.abs(j - k * turn) <= reach ? k : -1; };
    const siteOf = (l: number) => (l < N * STILLS ? Math.floor(l / STILLS) : N + l - N * STILLS);
    const order: number[] = [];
    let dealt = 0;
    for (let m = 0; m < PER; m++) {
      const until = Math.round(((m + 1) * archive.length) / PER);
      for (let f = 0; f < N; f++) {
        const site = (f + m * 3) % N;
        order.push(site * STILLS + 1 + ((m + site * 2) % PER));          // a work's opening picture is kept for its large screen
        if ((f % 2 === 1 || f === N - 1) && dealt < until) order.push(N * STILLS + dealt++);
      }
    }
    while (dealt < archive.length) order.push(N * STILLS + dealt++);
    const P = order.length, at = (n: number) => order[((n % P) + P) % P];
    // the slant: how far along the order each row is shifted. Picked so that neighbours never share a site
    // and a repeated picture is as far away as it can be.
    let slant = 1, best = -1;
    for (let B = 3; B < P - 3; B++) {
      let ok = true;
      for (let n = 0; n < P && ok; n++) for (const d of [1, 2, B - 1, B, B + 1]) if (siteOf(at(n)) === siteOf(at(n + d))) { ok = false; break; }
      if (!ok) continue;
      let near = Infinity;
      for (let dr = -(G.ROWS - 1); dr < G.ROWS; dr++) for (let c = -3; c <= 3; c++) {
        const di = -dr * B + c * P;
        if (di === 0 && dr === 0) continue;
        const across = 2 * G.R * Math.abs(Math.sin((di * Math.PI) / G.COLS)), down = (G.PITCH * di) / G.COLS + dr * (G.TH + G.GR);
        near = Math.min(near, Math.hypot(across, down));
      }
      if (near > best) { best = near; slant = B; }
    }
    const rand = rng(20261207);
    const aPhi: number[] = [], aY: number[] = [], aLayer: number[] = [], aRnd: number[] = [], aU: number[] = [];
    const prev = new Int16Array(G.ROWS).fill(-1), here = new Int16Array(G.ROWS).fill(-1);
    const lately: number[] = [];
    for (let j = jMin; j <= jMax; j++) {
      if (workAt(j, 1) >= 0) { prev.fill(-1); continue; }
      const u = j / G.COLS, own = workAt(j, 3);
      for (let row = 0; row < G.ROWS; row++) {
        let n = j + row * slant, layer = at(n);
        if (own >= 0) {
          // beside a work's large screen none of that work's own pages: step along the order to the next that fits
          const taken = (l: number) => {
            const st = siteOf(l);
            if (st === own || lately.includes(l)) return true;
            for (let r = 0; r < G.ROWS; r++) {
              if ((prev[r] >= 0 && siteOf(prev[r]) === st) || (r < row && siteOf(here[r]) === st)) return true;
              for (let a = 1; a <= 9; a++) if (at(j + a + r * slant) === l) return true;   // nor one that is about to come up
            }
            return false;
          };
          for (let tries = 0; tries < P && taken(layer); tries++) layer = at(n += 17);
        }
        here[row] = layer;
        lately.push(layer); if (lately.length > 36) lately.shift();
        aPhi.push(u * TAU); aU.push(u);
        aY.push(-G.PITCH * u + (1 - row) * (G.TH + G.GR));
        aLayer.push(layer); aRnd.push(rand());
      }
      prev.set(here);
    }
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index; geo.setAttribute('position', quad.getAttribute('position')); geo.setAttribute('uv', quad.getAttribute('uv'));
    for (const [name, data] of Object.entries({ aPhi, aY, aLayer, aRnd, aU })) geo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), 1));
    geo.instanceCount = aPhi.length;
    this.tileMat = this.mat(tileVert, tileFrag, { uR: { value: G.R }, uTile: { value: new THREE.Vector2(G.TW, G.TH) } }, { alphaToCoverage: true });
    this.tiles = new THREE.Mesh(geo, this.tileMat);
    this.tiles.frustumCulled = false;
    this.scene.add(this.tiles);

    // ---- the air around it, the floor at the bottom, the light at the top
    const height = Y_TOP - Y_FLOOR + 500;
    const air = new THREE.Mesh(new THREE.CylinderGeometry(150, 150, height, 64, 1, true), this.mat(solidVert, airFrag, {}, { side: THREE.BackSide, depthWrite: false }));
    air.position.y = Y_FLOOR - 120 + height / 2; air.frustumCulled = false; air.renderOrder = -10;
    this.scene.add(air);
    const lid = new THREE.Mesh(new THREE.CircleGeometry(152, 48), this.mat(solidVert, airFrag, {}, { depthWrite: false }));
    lid.rotation.x = Math.PI / 2; lid.position.y = Y_FLOOR - 120 + height; lid.renderOrder = -10;
    this.scene.add(lid);
    const pit = new THREE.Mesh(new THREE.CircleGeometry(152, 48), this.mat(solidVert, airFrag, {}, { depthWrite: false }));
    pit.rotation.x = -Math.PI / 2; pit.position.y = Y_FLOOR - 120; pit.renderOrder = -10;
    this.scene.add(pit);
    this.floorMat = this.mat(solidVert, floorFrag, { uRadius: { value: G.R } });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(G.R + 32, 96), this.floorMat);
    floor.rotation.x = -Math.PI / 2; floor.position.y = Y_FLOOR;
    this.scene.add(floor);

    // ---- the ten works: large screens in the ribbon
    const face = new THREE.PlaneGeometry(G.FW, G.FH);
    const slab = new THREE.BoxGeometry(G.FW + 0.3, G.FH + 0.3, 0.6);
    const dark = new THREE.Color(0.03, 0.05, 0.058);
    const body = this.mat(solidVert, solidFrag, { uColor: { value: dark }, uKind: { value: 0 }, uRadius: { value: 1 }, uShadow: { value: new THREE.Vector3() } });
    for (let k = 0; k < N; k++) {
      const group = new THREE.Group();
      group.matrixAutoUpdate = false;
      const mat = this.mat(bigVert, bigFrag, {
        uStill: { value: null }, uFilm: { value: null }, uLayer: { value: k * STILLS },
        uStillMix: { value: 0 }, uFilmMix: { value: 0 }, uSize: { value: new THREE.Vector2(G.FW, G.FH) },
        uGlow: { value: 0 }, uLit: { value: 0 }, uEdge: { value: 0 },
      }, { alphaToCoverage: true });
      const back = new THREE.Mesh(slab, body);
      back.position.z = -0.34;
      group.add(new THREE.Mesh(face, mat), back);
      this.scene.add(group);
      this.screens.push({ group, mat, inv: new THREE.Matrix4(), pop: -1 });
      this.setPop(k, 0);
    }

    // ---- the deck, its cables and the man
    this.deckMat = this.mat(solidVert, solidFrag, { uColor: { value: new THREE.Color(0.035, 0.055, 0.062) }, uKind: { value: 1 }, uRadius: { value: 3.3 }, uShadow: { value: new THREE.Vector3() } });
    this.deck = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 0.24, 72), this.deckMat);
    this.deck.matrixAutoUpdate = false;
    this.scene.add(this.deck);
    const lines = new Float32Array(3 * 6);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; lines.set([Math.cos(a) * 3.1, 0.1, Math.sin(a) * 3.1, Math.cos(a) * 3.1, 900, Math.sin(a) * 3.1], i * 6); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lines, 3));
    this.cables = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color(0.55, 0.66, 0.68), transparent: true, opacity: 0.24 }));
    this.cables.matrixAutoUpdate = false; this.cables.frustumCulled = false;
    this.scene.add(this.cables);

    this.manMat = this.mat(solidVert, manFrag, { uMap: { value: null } }, { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const mg = new THREE.PlaneGeometry(1, 1); mg.translate(0, 0.5, 0);
    this.man = new THREE.Mesh(mg, this.manMat);
    this.man.matrixAutoUpdate = false; this.man.renderOrder = 10; this.man.visible = false;
    this.scene.add(this.man);
  }

  /** How far forward work k's screen stands: 0 in the ribbon, 1 presented. */
  setPop(k: number, pop: number) {
    const sc = this.screens[k];
    if (Math.abs(sc.pop - pop) < 1e-4) return;
    sc.pop = pop;
    frame(k, sc.group.matrix);
    sc.group.matrix.multiply(this.m2.makeTranslation(0, 0, -G.POP * (1 - pop)));
    sc.group.matrixWorldNeedsUpdate = true;
    sc.inv.copy(sc.group.matrix).invert();
  }

  // ---------------------------------------------------------------- pictures

  /** Puts one picture into a layer of the array, and keeps its mean colour. */
  private scratch = (() => { const c = document.createElement('canvas'); c.width = 8; c.height = 5; return c.getContext('2d', { willReadFrequently: true })!; })();
  upload(layer: number, bmp: ImageBitmap) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    this.renderer.initTexture(this.arr);
    const handle = (this.renderer.properties.get(this.arr) as { __webglTexture: WebGLTexture }).__webglTexture;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, handle);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, this.tw, this.th, 1, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    this.renderer.resetState();
    this.scratch.drawImage(bmp, 0, 0, 8, 5);
    const d = this.scratch.getImageData(0, 0, 8, 5).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    this.avg.set([r / 10200, g / 10200, b / 10200], layer * 3);
  }

  /** Cuts a sheet of pictures into layers, starting at `first`. */
  async sheet(img: HTMLImageElement, first: number, n: number, cols: number) {
    const cw = img.naturalWidth / cols, ch = cw * (TILE.h / TILE.w);
    for (let i = 0; i < n; i++) {
      const bmp = await createImageBitmap(img, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch,
        { resizeWidth: this.tw, resizeHeight: this.th, resizeQuality: 'high' });
      this.upload(first + i, bmp);
      bmp.close();
    }
  }

  /** Once every layer is in: mipmaps. */
  finish() {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const handle = (this.renderer.properties.get(this.arr) as { __webglTexture: WebGLTexture }).__webglTexture;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, handle);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    this.renderer.resetState();
  }

  /** During the opening shot: how much of the air's light and of the deck's cables to show, 0..1. */
  setIntro(k: number) {
    this.shared.uAir.value = 0.22 + 0.78 * k;
    (this.cables.material as THREE.LineBasicMaterial).opacity = 0.24 * k * k;
  }

  setMan(tex: THREE.Texture, aspect: number) {
    this.manMat.uniforms.uMap.value = tex;
    this.man.userData.aspect = aspect; this.man.visible = true;
  }

  /** The colour a work throws on the deck and the man. */
  keyOf(k: number, out: THREE.Color) {
    const l = Math.min(N - 1, Math.max(0, k)) * STILLS * 3;
    const r = this.avg[l], g = this.avg[l + 1], b = this.avg[l + 2], m = Math.max(r, g, b, 0.001);
    return out.setRGB(0.25 + 0.75 * r / m, 0.25 + 0.75 * g / m, 0.25 + 0.75 * b / m);
  }

  // ---------------------------------------------------------------- each frame

  resize(w: number, h: number, dpr: number) {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
  }

  /** Places the deck, the man and the light for level s; the camera is set by the caller. */
  place(s: number) {
    frame(s, this.m);
    const p = this.manAt;
    // deck
    this.deck.matrix.copy(this.m).multiply(this.m2.makeTranslation(p.x, p.y - 0.12, p.z));
    this.deck.matrixWorldNeedsUpdate = true;
    this.cables.matrix.copy(this.deck.matrix); this.cables.matrixWorldNeedsUpdate = true;
    this.deckMat.uniforms.uShadow.value.set(0, 0, 0.1);
    // man: an upright card that turns to the camera
    const foot = this.v.set(p.x, p.y, p.z).applyMatrix4(this.m);
    const to = this.v2.copy(this.camera.position).sub(foot); to.y = 0; to.normalize();
    const h = 1.84, w = h * (this.man.userData.aspect ?? 0.66);
    this.man.matrix.set(
      to.z * w, 0, to.x, foot.x,
      0, h, 0, foot.y,
      -to.x * w, 0, to.z, foot.z,
      0, 0, 0, 1,
    );
    this.man.matrixWorldNeedsUpdate = true;
    // light from the nearest two works
    const k0 = Math.floor(Math.min(N - 1, Math.max(0, s))), f = Math.min(1, Math.max(0, s - k0));
    const a = this.keyOf(k0, this.key), b = this.keyOf(k0 + 1, this.key2);
    (this.shared.uKey.value as THREE.Color).copy(a).lerp(b, f);
  }

  render() { this.renderer.render(this.scene, this.camera); }

  /** Which large screen is under a point of the window (-1..1). */
  pick(nx: number, ny: number): Pick {
    this.camera.updateMatrixWorld();
    this.ray.origin.setFromMatrixPosition(this.camera.matrixWorld);
    this.ray.direction.set(nx, ny, 0.5).unproject(this.camera).sub(this.ray.origin).normalize();
    let best: Pick = null, bestT = Infinity;
    for (let k = 0; k < N; k++) {
      const o = this.v.copy(this.ray.origin).applyMatrix4(this.screens[k].inv);
      const d = this.v2.copy(this.ray.direction).transformDirection(this.screens[k].inv);
      if (Math.abs(d.z) < 1e-5) continue;
      const t = -o.z / d.z;
      if (t <= 0 || t >= bestT) continue;
      const x = o.x + d.x * t, y = o.y + d.y * t;
      if (Math.abs(x) <= G.FW / 2 && Math.abs(y) <= G.FH / 2) { bestT = t; best = { k, front: d.z < 0 }; }
    }
    return best;
  }
}
