// OFFPISTE: the world. A whiteout snowfield with snow falling. Along the top,
// every board and pair of skis hangs by its nose from a lift cable, base out,
// swinging on its clip when the cable moves or the pointer knocks it. The
// chosen one has come off its clip and floats over the snow in front of you,
// turned round to its artwork and slowly turning, its shadow on the snow.
// Moving along the cable sends it back up and brings the next one down, each
// turning over like a coin on the way.
//
// Dropping in: the board lies down flat on the snow in a puff of powder while
// the camera cranes up to look straight down at it. That top-down view is the
// product page.
import * as THREE from 'three';
import type { Product } from './data';
import { type Outline, halfWidth, notch, rise, planks, span } from './shapes';

export const ROW_Z = -1.8;      // the cable's depth
export const ROW_S = 0.5;      // hanging products are drawn at this scale
export const GAP = 0.075;       // between products on the cable (before scaling)
const CLIP = 0.075;             // clip length above a nose
const FLOAT = 0.15;             // the chosen one hovers this far over the snow
const COPIES = 4, REACH = 17;   // instances per product, and either side of the middle
const SKY = new THREE.Color('#e6ebf0');   // the horizon; the sky above is a CSS gradient

// ---------------------------------------------------------------- geometry

/** One plank (board or ski) as top sheet, base and sidewall. */
function plankGeometry(s: Outline, dx: number): THREE.BufferGeometry {
  const W = span(s), t = s.thick;
  const P: number[] = [], N: number[] = [], U: number[] = [], Z: number[] = [], I: number[] = [];
  const n = 150;
  const ys = Array.from({ length: n + 1 }, (_, i) => -s.L / 2 + s.L * (0.5 - 0.5 * Math.cos((Math.PI * i) / n)));
  const slope = (y: number) => (rise(s, y + 1e-3) - rise(s, y - 1e-3)) / 2e-3;
  const vert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, zone: number) => {
    P.push(x + dx, y, z); const l = Math.hypot(nx, ny, nz) || 1; N.push(nx / l, ny / l, nz / l);
    U.push((x + dx + W / 2) / W, (y + s.L / 2) / s.L); Z.push(zone);
    return P.length / 3 - 1;
  };
  const ladder = (rows: { y: number; x0: number; x1: number }[]) => {
    for (const face of [1, -1]) {
      const zone = face > 0 ? 0 : 1;
      const ids = rows.map((r) => {
        const z = rise(s, r.y) + (face * t) / 2, k = slope(r.y);
        return [vert(r.x0, r.y, z, 0, -k * face, face, zone), vert(r.x1, r.y, z, 0, -k * face, face, zone)];
      });
      for (let i = 0; i < ids.length - 1; i++) {
        const [a, b] = ids[i], [d, c] = ids[i + 1];
        if (face > 0) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c);
      }
    }
    for (const sideOf of [0, 1]) {
      const sign = sideOf ? 1 : -1;
      const ids = rows.map((r, i) => {
        const x = sideOf ? r.x1 : r.x0;
        const j = Math.min(i + 1, rows.length - 1), h = Math.max(i - 1, 0);
        const xn = sideOf ? rows[j].x1 : rows[j].x0, xp = sideOf ? rows[h].x1 : rows[h].x0;
        const dxdy = (xn - xp) / ((rows[j].y - rows[h].y) || 1);
        const z = rise(s, r.y);
        return [vert(x, r.y, z + t / 2, sign, -sign * dxdy, 0, 2), vert(x, r.y, z - t / 2, sign, -sign * dxdy, 0, 2)];
      });
      for (let i = 0; i < ids.length - 1; i++) {
        const [a, b] = ids[i], [d, c] = ids[i + 1];
        if (sideOf) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c);
      }
    }
  };
  if (!s.swallow) {
    ladder(ys.map((y) => { const h = halfWidth(s, y); return { y, x0: -h, x1: h }; }));
  } else {
    const top = -s.L / 2 + s.swallow.depth;
    const lo = ys.filter((y) => y < top).concat([top]);
    const hi = [top].concat(ys.filter((y) => y > top));
    ladder(hi.map((y) => { const h = halfWidth(s, y); return { y, x0: -h, x1: h }; }));
    ladder(lo.map((y) => { const h = halfWidth(s, y), m = Math.min(notch(s, y), h); return { y, x0: -h, x1: -m }; }));
    ladder(lo.map((y) => { const h = halfWidth(s, y), m = Math.min(notch(s, y), h); return { y, x0: m, x1: h }; }));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('zone', new THREE.Float32BufferAttribute(Z, 1));
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
}

// ---------------------------------------------------------------- shaders

const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= .5; } return s; }
`;

const plankVert = /* glsl */ `
  attribute float zone;
  varying vec2 vUv; varying float vZone; varying vec3 vN; varying vec3 vW;
  void main() {
    vUv = uv; vZone = zone;
    vec4 w = modelMatrix * vec4(position, 1.);
    vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

// Lit like snow light: soft and cool from the sky, a warmer lift from below
// where the snow bounces it back. Face-on to the camera the print stays true.
const plankFrag = /* glsl */ `
  uniform sampler2D topMap, baseMap;
  uniform vec3 side;
  uniform float frost;
  varying vec2 vUv; varying float vZone; varying vec3 vN; varying vec3 vW;
  ${NOISE}
  void main() {
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(cameraPosition - vW);
    vec3 alb; float gloss;
    if (vZone < .5)      { alb = texture2D(topMap, vUv).rgb; gloss = .5; }
    else if (vZone < 1.5){ alb = texture2D(baseMap, vec2(1. - vUv.x, vUv.y)).rgb; gloss = .22; }
    else                 { alb = side; gloss = .3; }
    float facing = clamp(dot(n, v), 0., 1.);
    float sky = clamp(n.y * .5 + .5, 0., 1.);
    vec3 light = mix(vec3(.93, .95, 1.), vec3(1.), pow(facing, .5)) * mix(.62, 1., pow(facing, .6));
    light *= .96 + .06 * sky;
    vec3 col = alb * light;
    vec3 r = reflect(-v, n);
    float strip = smoothstep(.93, 1., dot(r, normalize(vec3(.5, .35, 1.))));
    col += gloss * strip * .45 + gloss * .12 * pow(1. - facing, 4.) * vec3(.85, .92, 1.);
    // a little rime on what hangs outside: whiter towards the top edge
    col = mix(col, vec3(.97, .98, 1.), frost * smoothstep(.9, 1., vUv.y) * .5);
    gl_FragColor = vec4(col, 1.);
    #include <colorspace_fragment>
  }
`;

const groundVert = /* glsl */ `
  varying vec3 vW;
  void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;
const groundFrag = /* glsl */ `
  uniform vec3 snow, sky, shade;
  uniform vec2 sC, sH;
  uniform float sB, sA, sAng, fogN, fogF, imprint;
  varying vec3 vW;
  ${NOISE}
  float sdBox(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
  void main() {
    vec2 p = vW.xz;
    // wind-shaped drifts, very soft
    float drift = fbm(p * vec2(.22, .5) + vec2(0., 3.)) * .7 + fbm(p * 1.4) * .3;
    vec3 c = snow * (.96 + .06 * drift);
    c = mix(c, shade, (1. - drift) * .16);
    // the field dims a touch into the distance before the whiteout takes it
    float far = smoothstep(2., 12., length(vW.xz - cameraPosition.xz));
    c = mix(c, shade * 1.12, far * .1);
    // the board's shadow, cool blue, soft when it floats and tight when it lies
    vec2 q = p - sC; float ca = cos(sAng), sa = sin(sAng); q = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y);
    float d = sdBox(q, sH, min(sH.x, sH.y) * .85);
    float sh = 1. - smoothstep(-sB * .5, sB, d);
    c = mix(c, shade * .86, sh * sA);
    // where it lay down: a pressed rim of snow just outside the outline
    float rim = smoothstep(.07, .0, abs(d - .03)) * imprint;
    c = mix(c, snow * 1.02, rim * .5);
    // glints
    vec2 cell = floor(p * 70.); float h = hash(cell);
    float dot_ = smoothstep(.22, .0, length(fract(p * 70.) - .5 - (vec2(hash(cell + 3.), hash(cell + 7.)) - .5) * .5));
    float glint = step(.993, h) * dot_ * pow(max(0., sin(h * 91. + (cameraPosition.x + cameraPosition.y * 1.7 + cameraPosition.z) * 9.)), 4.);
    c += glint * .35 * (1. - smoothstep(fogN * .6, fogN, length(vW - cameraPosition)));
    c = mix(c, sky, smoothstep(fogN, fogF, length(vW - cameraPosition)));
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
  }
`;

const flakeVert = /* glsl */ `
  attribute vec4 seed;
  uniform float time, wind, px;
  uniform vec3 box, mid;
  varying float vA;
  void main() {
    vec3 p = seed.xyz * box;
    p.y = mod(p.y - time * (.35 + seed.w * .45), box.y);
    p.x += sin(time * (.6 + seed.w) + seed.w * 40.) * .18 + wind * (.4 + seed.w);
    p.x = mod(p.x + box.x * .5, box.x) - box.x * .5;
    p.z += cos(time * .7 + seed.w * 23.) * .12;
    p += mid - vec3(0., box.y * .5, 0.);
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    float size = (.012 + seed.w * .02);
    gl_PointSize = clamp(size * px / -mv.z, 1., 13.);
    vA = smoothstep(.6, 2.2, -mv.z) * (.6 + seed.w * .4);
  }
`;
const flakeFrag = /* glsl */ `
  uniform vec3 tint;
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - .5);
    float a = smoothstep(.5, .2, d) * vA;
    vec3 c = mix(vec3(1.), tint, smoothstep(.12, .42, d));
    gl_FragColor = vec4(c, a);
    #include <colorspace_fragment>
  }
`;

const puffVert = /* glsl */ `
  attribute vec3 from;
  attribute vec4 vel;
  uniform float t, px;
  varying float vA;
  void main() {
    float k = 1. - exp(-t * 3.2);
    vec3 p = from + vel.xyz * k * .45 + vec3(0., -.35, 0.) * t * t;
    p.y = max(p.y, .004);
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp((.03 + vel.w * .07) * (1. + t * 1.6) * px / -mv.z, 1., 90.);
    vA = (1. - smoothstep(.25, 1.5, t)) * smoothstep(0., .04, t) * (.35 + vel.w * .5);
  }
`;
const puffFrag = /* glsl */ `
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - .5);
    gl_FragColor = vec4(vec3(.985, .99, 1.), smoothstep(.5, 0., d) * vA);
    #include <colorspace_fragment>
  }
`;

// ---------------------------------------------------------------- the world

interface Item { key: string; p: number; group: THREE.Group; planks: THREE.Mesh[]; clip: THREE.Group; th: number; om: number; k: number }

export interface Open { lay: number; crane: number; flip: number }
export interface Look { s: number; t: number; open: Open; knock: { x: number; y: number; vx: number } | null; portrait: boolean }

export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(24, 1, 0.05, 80);
  vw = 1; vh = 1;
  private items = new Map<string, Item>();
  private geos: THREE.BufferGeometry[][] = [];
  private mats: THREE.ShaderMaterial[] = [];
  private prefix: number[] = [];
  private total = 0;
  private ground: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private flakes: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private puff: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private cable: THREE.Mesh;
  private front = { pos: new THREE.Vector3(), target: new THREE.Vector3() };
  private top = { pos: new THREE.Vector3(), target: new THREE.Vector3() };
  cableY = 3;
  private lastX = 0; private velX = 0; private accX = 0;
  private puffAt = -1;
  stageRect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(canvas: HTMLCanvasElement, public products: Product[], lite: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.6 : 2));
    this.renderer.setClearColor(0x000000, 0);

    let acc = 0;
    const clipMat = new THREE.MeshBasicMaterial({ color: '#1a1b1e' });
    const clipGeo = new THREE.BoxGeometry(0.05, 0.07, 0.03);
    const hookGeo = new THREE.TorusGeometry(0.022, 0.005, 6, 16);
    products.forEach((p, i) => {
      this.prefix[i] = acc; acc += span(p.shape) + GAP;
      this.geos[i] = planks(p.shape).map((dx) => plankGeometry(p.shape, dx));
      this.mats[i] = new THREE.ShaderMaterial({
        vertexShader: plankVert, fragmentShader: plankFrag,
        uniforms: { topMap: { value: null }, baseMap: { value: null }, side: { value: new THREE.Color('#17181b') }, frost: { value: 1 } },
      });
      for (let c = 0; c < COPIES; c++) {
        const group = new THREE.Group();
        const meshes = this.geos[i].map((g) => new THREE.Mesh(g, this.mats[i]));
        meshes.forEach((m) => group.add(m));
        const clip = new THREE.Group();
        const body = new THREE.Mesh(clipGeo, clipMat); body.position.y = -0.035;
        const hook = new THREE.Mesh(hookGeo, clipMat); hook.position.y = 0.018;
        clip.add(body, hook);
        group.visible = clip.visible = false;
        this.scene.add(group, clip);
        this.items.set(`${i}:${c}`, { key: `${i}:${c}`, p: i, group, planks: meshes, clip, th: 0, om: 0, k: 0 });
      }
    });
    this.total = acc;

    this.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 60, 8), new THREE.MeshBasicMaterial({ color: '#202226' }));
    this.cable.rotation.z = Math.PI / 2;
    this.scene.add(this.cable);

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.ShaderMaterial({
        vertexShader: groundVert, fragmentShader: groundFrag,
        uniforms: {
          snow: { value: new THREE.Color('#fbfcfd') }, sky: { value: SKY.clone() }, shade: { value: new THREE.Color('#9fb2cc') },
          sC: { value: new THREE.Vector2() }, sH: { value: new THREE.Vector2(0.1, 0.05) }, sB: { value: 0.3 }, sA: { value: 0.3 },
          sAng: { value: 0 }, fogN: { value: 7 }, fogF: { value: 26 }, imprint: { value: 0 },
        },
      }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.scene.add(this.ground);

    // falling snow, in a box that follows the camera's view
    const F = lite ? 700 : 1600;
    const seed = new Float32Array(F * 4);
    for (let i = 0; i < F; i++) { seed[i * 4] = Math.random() - 0.5; seed[i * 4 + 1] = Math.random(); seed[i * 4 + 2] = Math.random() - 0.5; seed[i * 4 + 3] = Math.random(); }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(F * 3), 3));
    fg.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    this.flakes = new THREE.Points(fg, new THREE.ShaderMaterial({
      vertexShader: flakeVert, fragmentShader: flakeFrag, transparent: true, depthWrite: false,
      uniforms: { time: { value: 0 }, wind: { value: 0 }, px: { value: 800 }, box: { value: new THREE.Vector3(12, 5.5, 9) }, mid: { value: new THREE.Vector3(0, 2.75, -1) }, tint: { value: new THREE.Color('#b9c4d2') } },
    }));
    this.flakes.frustumCulled = false;
    this.scene.add(this.flakes);

    // the powder puff when a board lands
    const P = lite ? 260 : 620;
    const from = new Float32Array(P * 3), vel = new Float32Array(P * 4);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P * 3), 3));
    pg.setAttribute('from', new THREE.BufferAttribute(from, 3));
    pg.setAttribute('vel', new THREE.BufferAttribute(vel, 4));
    this.puff = new THREE.Points(pg, new THREE.ShaderMaterial({
      vertexShader: puffVert, fragmentShader: puffFrag, transparent: true, depthWrite: false,
      uniforms: { t: { value: 9 }, px: { value: 800 } },
    }));
    this.puff.frustumCulled = false;
    this.scene.add(this.puff);
  }

  setMaps(p: number, top: THREE.Texture, base: THREE.Texture) {
    this.mats[p].uniforms.topMap.value = top; this.mats[p].uniforms.baseMap.value = base;
  }

  resize(vw: number, vh: number, portrait: boolean) {
    this.vw = vw; this.vh = vh;
    this.renderer.setSize(vw, vh, false);
    const cam = this.camera, tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    cam.aspect = vw / vh;
    // front: the chosen board (about 1.6 m) fills about half the height, low and centred
    const Hz = portrait ? 4.3 : 3.4;               // visible height on the board's plane
    const D = Hz / 2 / tan;
    const boardMid = FLOAT + 0.78;
    const camH = boardMid + Hz * (portrait ? 0.04 : 0.095);
    this.front.pos.set(0, camH, D); this.front.target.set(0, camH, 0);
    // the cable: near the top of the screen
    const Hr = 2 * (D - ROW_Z) * tan;
    this.cableY = camH + Hr * (portrait ? 0.39 : 0.4);
    this.cable.position.set(0, this.cableY + 0.004, ROW_Z - 0.005);
    // top: straight down on the board lying across the screen (along it, on phones)
    const along = portrait ? 1.6 / 0.5 : 1.6 / 0.64;   // the screen's long side must hold the board
    const Hv = portrait ? along : along / cam.aspect;
    const H = Hv / 2 / tan;
    this.top.pos.set(0, H, portrait ? -Hv * 0.02 : -Hv * 0.06); this.top.target.set(0, 0, this.top.pos.z);
    (this.flakes.material.uniforms.px.value as number) = vh * this.renderer.getPixelRatio() / (2 * tan);
    this.flakes.material.uniforms.px.value = vh * this.renderer.getPixelRatio() / (2 * tan);
    this.puff.material.uniforms.px.value = vh * this.renderer.getPixelRatio() / (2 * tan);
    cam.updateProjectionMatrix();
  }

  /** Cable position of instance k (metres, before scaling). */
  X(k: number) {
    const N = this.products.length, p = ((k % N) + N) % N;
    return Math.floor(k / N) * this.total + this.prefix[p] + (span(this.products[p].shape) + GAP) / 2;
  }
  Xs(s: number) { const f = Math.floor(s); return this.X(f) + (this.X(f + 1) - this.X(f)) * (s - f); }
  slotPx() { return ((this.X(this.products.length) - this.X(0)) / this.products.length) * ROW_S * this.ppmAt(ROW_Z); }
  ppmAt(z: number) { return this.vh / (2 * (this.front.pos.z - z) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))); }

  update(look: Look, dt: number) {
    const N = this.products.length, { s, t, open } = look;
    const c0 = Math.round(s), xs = this.Xs(s);
    const cam = this.camera;

    // the camera: front, craning up to straight down
    const c = smoother(open.crane);
    const pos = this.front.pos.clone().lerp(this.top.pos, c);
    pos.y += Math.sin(c * Math.PI) * 0.35;
    pos.z += Math.sin(c * Math.PI) * 0.6;
    const target = this.front.target.clone().lerp(this.top.target, smoother(Math.min(1, open.crane * 1.25)));
    cam.position.copy(pos);
    cam.up.set(0, 1, 0).lerp(new THREE.Vector3(0, 0, -1), smoother(Math.min(1, open.crane * 1.4))).normalize();
    cam.lookAt(target);

    // the cable's motion, for the swing
    const x = xs * ROW_S;
    const v = dt > 0 ? (x - this.lastX) / dt : 0;
    this.accX += ((dt > 0 ? (v - this.velX) / dt : 0) - this.accX) * Math.min(1, dt * 18);
    this.velX = v; this.lastX = x;
    this.flakes.material.uniforms.wind.value += (-v * 0.08 - this.flakes.material.uniforms.wind.value) * Math.min(1, dt * 2);
    this.flakes.material.uniforms.time.value = t;

    const rowOn = open.crane < 0.55;
    this.cable.visible = rowOn;
    for (const it of this.items.values()) { it.group.visible = false; it.clip.visible = false; }

    const knockW = look.knock ? this.unproject(look.knock.x, look.knock.y, ROW_Z) : null;

    for (let k = c0 - REACH; k <= c0 + REACH; k++) {
      const p = ((k % N) + N) % N, copy = ((Math.floor(k / N) % COPIES) + COPIES) % COPIES;
      const it = this.items.get(`${p}:${copy}`)!;
      if (it.k !== k) { it.k = k; it.th = 0; it.om = 0; }
      const sh = this.products[p].shape;
      const d = k - s, ad = Math.min(Math.abs(d), 1), sd = Math.sign(d) || 1;
      const w = smooth(1 - ad);
      const isPick = Math.abs(d) < 0.5;

      // the swing: a damped pendulum driven by the cable's acceleration
      const len = (CLIP + sh.L / 2) * ROW_S;
      const px = this.X(k) * ROW_S - x;
      if (knockW && Math.abs(knockW.x - px) < span(sh) * ROW_S * 0.6 && knockW.y < this.cableY && knockW.y > this.cableY - sh.L * ROW_S) {
        it.om += THREE.MathUtils.clamp(look.knock!.vx, -3, 3) * 0.55 * dt * 8;
      }
      const g = 9.8;
      const a = -(g / len) * Math.sin(it.th) - 1.5 * it.om - THREE.MathUtils.clamp(this.accX, -40, 40) * 0.3 / len * Math.cos(it.th);
      it.om += a * dt; it.th += it.om * dt;
      it.th = THREE.MathUtils.clamp(it.th, -0.7, 0.7);

      // the clip stays on the cable
      it.clip.visible = rowOn;
      it.clip.position.set(px, this.cableY, ROW_Z);
      it.clip.rotation.set(0, 0, it.th);
      it.clip.scale.setScalar(ROW_S);

      // hanging pose
      const r = len + 0.0;
      const hang = new THREE.Vector3(px + r * Math.sin(it.th), this.cableY - r * Math.cos(it.th) - 0.03 * ROW_S, ROW_Z);
      // stage pose
      const bob = Math.sin(t * 1.1 + p) * 0.025;
      const stage = new THREE.Vector3(0, FLOAT + sh.L / 2 + bob, 0);
      const e = w;
      const P = hang.clone().lerp(stage, e);
      P.x += sd * Math.sin(Math.PI * e) * 0.5;
      P.z += Math.sin(Math.PI * e) * 0.25;
      const sc = THREE.MathUtils.lerp(ROW_S, 1, e);

      // turn: base out on the cable, art out in front, always the way the cable moves
      let ry = -Math.PI * smoothOdd(THREE.MathUtils.clamp(d, -1, 1));
      ry += e * (Math.sin(t * 0.55) * 0.42 + Math.sin(t * 1.3) * 0.05);
      const rz = THREE.MathUtils.lerp(it.th, -0.04, e);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz, 'ZYX'));

      if (isPick) {
        // lie down on the snow: nose to the right (up the screen on phones), top sheet up
        const L = open.lay, el = smoother(L);
        const lie = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
        if (!look.portrait) lie.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2));
        lie.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * smoother(open.flip)));
        q.slerp(lie, el);
        const down = new THREE.Vector3(0, sh.thick / 2 + 0.006 + Math.sin(Math.PI * open.flip) * 0.18 + smoother(open.flip) * (Math.max(...sh.kick) + 0.004), 0);
        P.lerp(down, el);
        P.y += Math.sin(Math.PI * el) * 0.32;
        if (L >= 0.999 && this.puffAt < 0) this.burst(sh, look.portrait, t);
        if (L < 0.9) this.puffAt = -1;

        // shadow on the snow
        const u = this.ground.material.uniforms;
        const hgt = Math.max(0, P.y - sh.L / 2 * (1 - el));
        u.sC.value.set(P.x, P.z);
        const stand = new THREE.Vector2(span(sh) * 0.42, 0.16);
        const flat = look.portrait ? new THREE.Vector2(span(sh) / 2 - 0.02, sh.L / 2 - 0.05) : new THREE.Vector2(sh.L / 2 - 0.05, span(sh) / 2 - 0.02);
        u.sH.value.copy(stand.lerp(flat, el));
        u.sB.value = THREE.MathUtils.lerp(0.22 + hgt * 0.25, 0.035, el);
        u.sA.value = THREE.MathUtils.lerp(0.6 * e, 0.55, el);
        u.sAng.value = 0;
        u.imprint.value = Math.max(0, (L - 0.9) * 10);
        // where the cursor can find it
        const pr = (v3: THREE.Vector3) => { const o = v3.clone().project(cam); return { x: (o.x + 1) / 2 * this.vw, y: (1 - o.y) / 2 * this.vh }; };
        const a1 = pr(new THREE.Vector3(stage.x - span(sh) / 2, stage.y - sh.L / 2, 0)), a2 = pr(new THREE.Vector3(stage.x + span(sh) / 2, stage.y + sh.L / 2, 0));
        this.stageRect = { x: a1.x, y: a2.y, w: a2.x - a1.x, h: a1.y - a2.y };
      }

      const gr = it.group;
      gr.visible = rowOn || isPick;
      gr.position.copy(P);
      gr.quaternion.copy(q);
      gr.scale.setScalar(sc);
      this.mats[p].uniforms.frost.value = 1;

      // skis: the pair turns a beat apart
      if (it.planks.length === 2) {
        const pl = planks(sh);
        it.planks.forEach((m, i) => {
          const off = (i ? -1 : 1) * 0.07;
          const local = (-Math.PI * smoothOdd(THREE.MathUtils.clamp(d + off, -1, 1)) + Math.PI * smoothOdd(THREE.MathUtils.clamp(d, -1, 1))) * (1 - smoother(open.lay));
          const sx = pl[i];
          m.rotation.set(0, local, 0);
          m.position.set(sx - sx * Math.cos(local), 0, sx * Math.sin(local));
        });
      }
    }

    this.puff.material.uniforms.t.value = this.puffAt < 0 ? 9 : t - this.puffAt;
  }

  /** Powder thrown up along the outline as a board lands flat. */
  private burst(sh: Outline, portrait: boolean, t: number) {
    this.puffAt = t;
    const g = this.puff.geometry, from = g.getAttribute('from') as THREE.BufferAttribute, vel = g.getAttribute('vel') as THREE.BufferAttribute;
    const n = from.count, hl = sh.L / 2, hw = span(sh) / 2;
    for (let i = 0; i < n; i++) {
      // a point on the outline's box, pushed outwards
      const side = Math.random();
      let ax: number, az: number, nx: number, nz: number;
      if (side < 0.72) { ax = (Math.random() * 2 - 1) * hl; az = (Math.random() < 0.5 ? -1 : 1) * hw; nx = 0; nz = Math.sign(az); }
      else { az = (Math.random() * 2 - 1) * hw; ax = (Math.random() < 0.5 ? -1 : 1) * hl; nx = Math.sign(ax); nz = 0; }
      const [x, z, vx, vz] = portrait ? [az, -ax, nz, -nx] : [ax, az, nx, nz];
      from.setXYZ(i, x, 0.02, z);
      const sp = 0.4 + Math.random() * 1.3;
      vel.setXYZW(i, vx * sp + (Math.random() - 0.5) * 0.5, 0.35 + Math.random() * 0.9, vz * sp + (Math.random() - 0.5) * 0.5, Math.random());
    }
    from.needsUpdate = vel.needsUpdate = true;
  }

  private unproject(px: number, py: number, z: number) {
    const v = new THREE.Vector3((px / this.vw) * 2 - 1, -(py / this.vh) * 2 + 1, 0.5).unproject(this.camera);
    const dir = v.sub(this.camera.position).normalize();
    const k = (z - this.camera.position.z) / dir.z;
    return this.camera.position.clone().add(dir.multiplyScalar(k));
  }

  /** Instance under the pointer on the cable, or the chosen one in front. */
  pick(px: number, py: number, s: number): number | null {
    const r = this.stageRect;
    if (px > r.x - 10 && px < r.x + r.w + 10 && py > r.y - 10 && py < r.y + r.h + 10) return Math.round(s);
    const w = this.unproject(px, py, ROW_Z);
    let best: number | null = null, bd = 1e9;
    for (const it of this.items.values()) {
      if (!it.group.visible || Math.abs(it.k - s) < 0.5) continue;
      const sh = this.products[it.p].shape;
      const cx = it.clip.position.x;
      const dx = Math.abs(w.x - cx);
      if (dx < (span(sh) / 2 + GAP / 2) * ROW_S && w.y < this.cableY + 0.05 && w.y > this.cableY - (sh.L + CLIP + 0.05) * ROW_S && dx < bd) { bd = dx; best = it.k; }
    }
    return best;
  }

  render() { this.renderer.render(this.scene, this.camera); }
}

const smooth = (x: number) => x * x * (3 - 2 * x);
const smoother = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10); };
const smoothOdd = (d: number) => Math.sign(d) * smooth(Math.abs(d));
