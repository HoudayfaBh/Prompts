import * as THREE from 'three';
import { clamp, lerp, smooth, type Layout } from './timeline';
import { COLS, ROWS, PAGE } from './pages';

// The flock: each bird is one folded sheet (a bifolium). Its fold is the spine and points
// where it flies; its two halves are the wings. At dawn the sheets nest into an open book,
// the way a sewn signature is made, with the lapis cover landing first.

const vert = /* glsl */ `
attribute float side;
attribute vec3 iPos; attribute vec4 iQuat; attribute float iScale; attribute vec4 iFold; attribute vec4 iCells; attribute float iShade;
uniform float uMirror, uWaterW;
varying vec2 vPage; varying float vSide; varying vec3 vN; varying vec3 vW; varying vec4 vCells; varying float vShade; varying float vDepth;
vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  float s = side;
  float a = abs(position.x);
  // fold angle from flat, rising toward the fore-edge by the curl, plus a per-half lift (left, right)
  float lift = s < 0. ? iFold.z : iFold.w;
  float th = iFold.x + lift + iFold.y * a;
  float thm = iFold.x + lift + iFold.y * a * .5;
  vec3 lp = vec3(s * a * cos(thm), position.y, a * sin(thm));
  lp.z -= .04 * position.y * position.y * iFold.y; // the paper droops a little toward head and tail
  vec3 n = vec3(-s * sin(th), 0., cos(th));
  vec3 w = rot(iQuat, lp * iScale) + iPos;
  vN = rot(iQuat, n);
  if (uMirror > .5) { w.y = 2. * uWaterW - w.y; vN.y = -vN.y; }
  vW = w;
  vPage = vec2(s > 0. ? a : 1. - a, .5 - position.y / 1.4);
  vSide = s; vCells = iCells; vShade = iShade;
  vec4 mv = viewMatrix * vec4(w, 1.);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const frag = /* glsl */ `
uniform sampler2D tPages;
uniform vec3 uKeyDir, uKeyCol, uAmb, uBack, uFog;
uniform float uFogK, uMirror, uWaterScreen, uResY, uDim;
varying vec2 vPage; varying float vSide; varying vec3 vN; varying vec3 vW; varying vec4 vCells; varying float vShade; varying float vDepth;
void main() {
  bool front = gl_FrontFacing;
  if (uMirror > .5) { front = !front; if ((uResY - gl_FragCoord.y) / uResY < uWaterScreen) discard; }
  vec3 N = normalize(vN) * (front ? 1. : -1.);
  float cell = front ? (vSide < 0. ? vCells.x : vCells.y) : (vSide < 0. ? vCells.z : vCells.w);
  vec2 pu = vPage; if (!front) pu.x = 1. - pu.x;
  pu = clamp(pu, .004, .996);
  vec2 cr = vec2(mod(cell, ${COLS}.), floor(cell / ${COLS}.));
  vec3 paper = texture2D(tPages, (cr + pu) / vec2(${COLS}., ${ROWS}.)).rgb;
  float L = dot(N, uKeyDir);
  float diff = max(L, 0.) * .8 + .2;
  float lum = dot(paper, vec3(.33));
  vec3 trans = uBack * max(-L, 0.) * (.35 + .65 * lum);
  vec3 c = paper * (uAmb + uKeyCol * diff) + trans * vec3(1., .86, .7);
  // the fore-edge and head catch a little shade, so each leaf reads as a leaf
  float e = min(min(vPage.x, 1. - vPage.x) * 1.4, min(vPage.y, 1. - vPage.y));
  c *= mix(.82, 1., smoothstep(0., .03, e));
  c *= vShade;
  c = mix(c, uFog, clamp((vDepth - 8.5) * uFogK, 0., .7));
  if (uMirror > .5) c = mix(vec3(.03, .04, .1), c * vec3(.62, .68, .9), .55);
  gl_FragColor = vec4(c * uDim, 1.);
}`;

type Bird = {
  p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; phase: number; burst: number; gl: number; scale: number; off: THREE.Vector3; seed: number;
  hero: number;        // index into HEROES, or -1
  park: THREE.Vector3; // off-screen, where a sheet waits until the flock gathers (screen heights; x as a fraction of the width)
  rank: number;        // 0..1, the order in which the waiting sheets join
  hold: number;        // 0..1, a hero sheet held still by the hand
  clk: number;         // a hero sheet's own clock, which stops while it is held
};

// The four sheets of the dusk sky, each holding its place like a bird on the wind.
// x as a fraction of the width, y in screen heights, z depth, s size, dir heading (+1 to the right).
const HEROES = [
  { x: 0.16, y: 0.17, z: 0.5, s: 1.2, dir: 1 },
  { x: 0.85, y: 0.21, z: -0.8, s: 0.95, dir: -1 },
  { x: 0.11, y: 0.6, z: 0.2, s: 1.05, dir: 1 },
  { x: 0.75, y: 0.66, z: 1.3, s: 1.3, dir: -1 },
];
const HEROES_LITE = [
  { x: 0.2, y: 0.13, z: 0.2, s: 1.1, dir: 1 },
  { x: 0.2, y: 0.52, z: -0.4, s: 1.0, dir: 1 },
  { x: 0.78, y: 0.66, z: 1.0, s: 1.2, dir: -1 },
];

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Flock {
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  readonly scene = new THREE.Scene();
  readonly n: number;
  private birds: Bird[] = [];
  private attr: Record<string, THREE.InstancedBufferAttribute> = {};
  private mat: THREE.ShaderMaterial;
  private mirrorMat: THREE.ShaderMaterial;
  private U = 1; // world units per screen height (at z = 0)
  private asp = 1;
  private book = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.32);
  private bookN = new THREE.Vector3(0, 0, 1).applyQuaternion(this.book);
  /** Where the cursor is, in screen heights, or null. */
  pointer: { x: number; y: number } | null = null;
  bookHover = new THREE.Vector2(); // -1..1 over the open book, smoothed
  bookRect = { x: 0, y: 0, w: 0, h: 0 }; // screen heights
  gather = 0;
  private heroes: typeof HEROES;

  constructor(pages: THREE.Texture, lite: boolean) {
    this.n = lite ? 16 : 30;
    this.heroes = lite ? HEROES_LITE : HEROES;
    this.camera.position.set(0, 0, 10);
    const geo = new THREE.InstancedBufferGeometry();
    // Two halves, each with its own row of vertices at the spine (a shared row made the last strip
    // of the left page sample its texture backwards: the whole page squeezed, mirrored, into the gutter).
    const segX = lite ? 6 : 11, segY = 4, pos: number[] = [], side: number[] = [], idx: number[] = [];
    for (const sd of [-1, 1]) {
      const base = pos.length / 3;
      for (let j = 0; j <= segY; j++) for (let i = 0; i <= segX; i++) { pos.push(sd * (i / segX), 0.7 - (1.4 * j) / segY, 0); side.push(sd); }
      for (let j = 0; j < segY; j++) for (let i = 0; i < segX; i++) {
        const a = base + j * (segX + 1) + i, b = a + 1, c = a + segX + 1, d = c + 1;
        if (sd > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); // both halves face +z
      }
    }
    geo.setIndex(idx);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('side', new THREE.Float32BufferAttribute(side, 1));
    geo.instanceCount = this.n;
    const add = (name: string, size: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.n * size), size); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); this.attr[name] = a; };
    add('iPos', 3); add('iQuat', 4); add('iScale', 1); add('iFold', 4); add('iCells', 4); add('iShade', 1);
    const uniforms = {
      tPages: { value: pages }, uKeyDir: { value: new THREE.Vector3(0, 0.2, -1).normalize() }, uKeyCol: { value: new THREE.Color() },
      uAmb: { value: new THREE.Color() }, uBack: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uFogK: { value: 0.12 },
      uMirror: { value: 0 }, uWaterW: { value: 0 }, uWaterScreen: { value: 2 }, uResY: { value: 1 }, uDim: { value: 1 },
    };
    this.mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, side: THREE.DoubleSide });
    this.mirrorMat = this.mat.clone();
    this.mirrorMat.uniforms = { ...uniforms, uMirror: { value: 1 }, uWaterW: { value: 0 }, uWaterScreen: { value: 2 }, uResY: uniforms.uResY, uDim: { value: 1 } };
    const mirror = new THREE.Mesh(geo, this.mirrorMat); mirror.frustumCulled = false; mirror.renderOrder = 0;
    const mesh = new THREE.Mesh(geo, this.mat); mesh.frustumCulled = false; mesh.renderOrder = 1;
    this.scene.add(mirror, mesh);

    // Page faces: the cover is lapis cloth outside, marbled inside; the top sheet carries the title spread.
    const faces = [PAGE.text, PAGE.chapter, PAGE.poem, PAGE.text, PAGE.plateA, PAGE.poem, PAGE.text, PAGE.plateB, PAGE.chapter, PAGE.title];
    let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < this.n; i++) {
      const cover = i === 0, top = i === this.n - 1;
      const cells = cover ? [PAGE.endpaper, PAGE.endpaper, PAGE.cloth, PAGE.cloth]
        : top ? [PAGE.plateA, PAGE.title, PAGE.text, PAGE.chapter]
        : [faces[(i * 3) % 10], faces[(i * 7 + 1) % 10], faces[(i * 3 + 2) % 10], faces[(i + 5) % 10]];
      this.attr.iCells.setXYZW(i, cells[0], cells[1], cells[2], cells[3]);
      const hero = i >= 1 && i <= this.heroes.length ? i - 1 : -1;
      const side = i % 2 ? 1 : -1;
      this.birds.push({
        p: new THREE.Vector3(side * 12, 1 + r() * 2, (r() - 0.5) * 3), v: new THREE.Vector3(-side * (1 + r()), (r() - 0.5) * 0.3, (r() - 0.5) * 0.4),
        q: new THREE.Quaternion(), phase: r() * 6.28, burst: r() * 3, gl: 0, scale: cover ? 1.3 : 0.8 + r() * 0.45,
        off: new THREE.Vector3((r() - 0.5) * 3.8, (r() - 0.5) * 1.5, (r() - 0.5) * 3), seed: r(),
        hero, park: new THREE.Vector3(side < 0 ? -0.5 : 1.5, 0.15 + r() * 0.6, -1.5 + r() * 2), rank: 0, hold: 0, clk: 0,
      });
    }
    this.attr.iCells.needsUpdate = true;
    // the waiting sheets join in a shuffled order, the cover among the first
    const wait = this.birds.filter((b) => b.hero < 0);
    wait.forEach((b, k) => { b.rank = b === this.birds[0] ? 0.08 : ((k * 7) % wait.length) / wait.length; });
  }

  /** A point given in screen heights that lands on the same screen point at depth z. */
  private at(x: number, y: number, z: number, out = new THREE.Vector3()) {
    const k = (10 - z) / 10;
    return out.set((x - this.asp / 2) * this.U * k, (0.5 - y) * this.U * k, z);
  }

  resize(asp: number, h: number) {
    this.asp = asp; this.camera.aspect = asp; this.camera.updateProjectionMatrix();
    this.U = 2 * Math.tan(THREE.MathUtils.degToRad(15)) * 10;
    this.mat.uniforms.uResY.value = h;
  }
  /** Screen heights -> world at z = 0. */
  w(x: number, y: number, z = 0, out = new THREE.Vector3()) { return out.set((x - this.asp / 2) * this.U, (0.5 - y) * this.U, z); }

  /** The lighting of the hour: 0 dusk, 1 night, 2 dawn (fractional between). */
  light(hour: number) {
    const u = this.mat.uniforms;
    const pick = (a: number[], b: number[], c: number[]) => {
      const t = hour < 1 ? hour : hour - 1, A = hour < 1 ? a : b, B = hour < 1 ? b : c;
      return [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)] as [number, number, number];
    };
    u.uKeyDir.value.set(...pick([0.1, 0.25, -1], [0.55, 0.7, 0.45], [0.05, 0.3, 1])).normalize();
    u.uKeyCol.value.setRGB(...pick([0.42, 0.36, 0.38], [0.62, 0.68, 0.92], [0.42, 0.38, 0.32]));
    u.uAmb.value.setRGB(...pick([0.66, 0.6, 0.7], [0.36, 0.39, 0.58], [0.8, 0.75, 0.7]));
    u.uBack.value.setRGB(...pick([0.95, 0.8, 0.62], [0.4, 0.44, 0.7], [0.9, 0.72, 0.5]));
    u.uFog.value.setRGB(...pick([0.6, 0.42, 0.6], [0.3, 0.33, 0.56], [0.92, 0.72, 0.66]));
  }

  update(L: Layout, C: number, t: number, dt: number, scrollV: number, waterScreen: number) {
    dt = Math.min(dt, 1 / 30);
    const asp = L.asp, n = this.n;
    // where the flock wants to be, by the hour
    const sx = (f: number) => asp * (0.5 + f);
    const hero = [sx(0.3 * Math.sin(t * 0.13)), 0.26 + 0.06 * Math.sin(t * 0.21 + 1.3), -0.6 + 1.4 * Math.sin(t * 0.09)];
    const night = [sx(0.4 * Math.sin(t * 0.1 + 2)), 0.42 + 0.22 * Math.sin(t * 0.17), -1.4 + Math.sin(t * 0.13)];
    const arc = [sx(0.38 * Math.sin(t * 0.12)), 0.1, -3.2];
    const water = [sx(0.36 * Math.sin(t * 0.11 + 1)), 0.62 + 0.05 * Math.sin(t * 0.3), 0.6];
    const mist = [sx(0.25 * Math.sin(t * 0.15)), 0.42, -0.5];
    const ws = [1 - smooth(1.1, 1.7, C), smooth(1.1, 1.7, C) * (1 - smooth(L.ARC_FRAME - 0.7, L.ARC_FRAME - 0.3, C)),
      smooth(L.ARC_FRAME - 0.7, L.ARC_FRAME - 0.3, C) * (1 - smooth(L.WATER_Y - 0.6, L.WATER_Y - 0.1, C)),
      smooth(L.WATER_Y - 0.6, L.WATER_Y - 0.1, C) * (1 - smooth(L.MIST_Y - 0.4, L.MIST_Y + 0.2, C)), smooth(L.MIST_Y - 0.4, L.MIST_Y + 0.2, C)];
    const T = [0, 0, 0];
    [hero, night, arc, water, mist].forEach((p, k) => { T[0] += p[0] * ws[k]; T[1] += p[1] * ws[k]; T[2] += p[2] * ws[k]; });
    const target = this.w(T[0], T[1], T[2]);

    // the open book at dawn
    const bw = Math.min(L.narrow ? asp * 0.86 : 0.62, asp * 0.6);
    const bookC = this.w(asp / 2, L.narrow ? 0.58 : 0.64, 0);
    const bookScale = (bw / 2) * this.U;
    const bh = (bw / 2) * 1.4 * Math.cos(0.32);
    this.bookRect = { x: asp / 2 - bw / 2, y: (L.narrow ? 0.58 : 0.64) - bh / 2, w: bw, h: bh };
    const g0 = smooth(L.MIST_Y + L.hMist * 0.5, L.END - 0.05, C);
    this.gather = g0;

    const cur = this.pointer ? this.w(this.pointer.x, this.pointer.y) : null;
    const tmp = new THREE.Vector3(), acc = new THREE.Vector3(), ali = new THREE.Vector3(), coh = new THREE.Vector3();
    const A = this.attr;

    const anchored = 1 - smooth(0.3, 1.1, C); // the hero sheets keep their places until the night
    const heroQ = new THREE.Quaternion(), heroP = new THREE.Vector3(), heroV = new THREE.Vector3();
    const myTarget = new THREE.Vector3(), park = new THREE.Vector3();

    for (let i = 0; i < n; i++) {
      const b = this.birds[i];
      const H = b.hero >= 0 ? this.heroes[b.hero] : null;
      // a waiting sheet circles off-screen until its turn to join, then flies in
      const join = H ? 1 : smooth(0.45 + b.rank * 0.9, 0.8 + b.rank * 0.9, C);
      this.at(b.park.x * asp, b.park.y, b.park.z, park);

      // ---- a hero sheet: its place, a slow drift, slow wingbeats; under the hand it stops, wings open
      if (H) {
        const ph = b.seed * 6.28, tc = b.clk;
        const hx = H.x * asp + 0.022 * asp * Math.sin(tc * 0.19 + ph) + 0.01 * Math.sin(tc * 0.47 + ph * 2);
        const hy = H.y + 0.016 * Math.sin(tc * 0.26 + ph) - 0.008 * b.gl * Math.sin(b.phase);
        let over = false;
        if (this.pointer && anchored > 0.5) {
          const zk = (10 - H.z) / 10; // a nearer sheet looks bigger: reach a little further
          over = Math.hypot(hx - this.pointer.x, hy - this.pointer.y) < (b.hold > 0.5 ? 0.11 : 0.08) * H.s / zk;
        }
        b.hold = lerp(b.hold, over ? 1 : 0, 1 - Math.exp(-dt * (over ? 4 : 1.6)));
        b.clk += dt * (1 - b.hold);
        this.at(hx, hy, H.z, heroP);
        // heading: across the sky, a little toward us so the wings read; nose up on the downstroke
        heroV.set(H.dir * 0.66, 0.12 + 0.06 * b.gl * Math.sin(b.phase + 1.2) + 0.05 * Math.sin(tc * 0.26 + ph), 0.72).normalize();
        Y.copy(heroV);
        X.crossVectors(Y, tmp.set(0.08 * H.dir * Math.sin(tc * 0.31 + ph), 1, 0.12).normalize()).normalize(); Z.crossVectors(X, Y);
        tmpM.makeBasis(X, Y, Z); heroQ.setFromRotationMatrix(tmpM);
        if (anchored > 0.999) { b.p.copy(heroP); b.v.copy(heroV).multiplyScalar(1.3); b.q.copy(heroQ); }
      }

      // ---- flight
      acc.set(0, 0, 0); ali.set(0, 0, 0); coh.set(0, 0, 0); let cnt = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const o = this.birds[j]; tmp.subVectors(b.p, o.p); const d2 = tmp.lengthSq();
        if (d2 < 1.6) { ali.add(o.v); coh.add(o.p); cnt++; if (d2 < 0.22) acc.addScaledVector(tmp, 0.9 / (d2 + 0.03)); }
      }
      if (cnt) { ali.divideScalar(cnt).sub(b.v).multiplyScalar(0.6); coh.divideScalar(cnt).sub(b.p).multiplyScalar(0.15); acc.add(ali).add(coh); }
      myTarget.copy(target).addScaledVector(b.off, 1 + 0.4 * Math.sin(t * 0.3 + b.seed * 6));
      myTarget.lerp(park, 1 - join);
      tmp.copy(myTarget).sub(b.p);
      acc.addScaledVector(tmp, 0.75);
      if (cur && join > 0.9) {
        // the hand: sheets veer away from it like startled birds
        tmp.subVectors(b.p, cur); tmp.z *= 0.35; const d = tmp.length();
        if (d < 1.25) { const k = (1.25 - d) / 1.25; acc.addScaledVector(tmp.normalize(), 26 * k * k); b.burst = Math.max(b.burst, 0.9); }
      }
      acc.y += -scrollV * 1.6; // the world moving up past them
      if (!(H && anchored > 0.999)) {
        b.v.addScaledVector(acc, dt);
        const sp = b.v.length(), lo = 1.1, hi = 3.2;
        if (sp > hi) b.v.multiplyScalar(hi / sp); else if (sp < lo) b.v.multiplyScalar(lo / Math.max(sp, 1e-3));
        b.p.addScaledVector(b.v, dt);
        b.p.z = clamp(b.p.z, -5, 3);
      }

      // ---- orientation: spine along the flight, banking into turns
      Y.copy(b.v).normalize();
      const bank = clamp(acc.dot(X.crossVectors(Y, UP).normalize()) * 0.08, -0.7, 0.7);
      const up = tmp.copy(UP).addScaledVector(X, bank).normalize();
      X.crossVectors(Y, up).normalize(); Z.crossVectors(X, Y);
      tmpM.makeBasis(X, Y, Z); tmpQ.setFromRotationMatrix(tmpM);
      if (!(H && anchored > 0.999)) b.q.slerp(tmpQ, 1 - Math.exp(-dt * 7));

      // ---- wings: bursts of flapping, then glides (the hero sheets beat slowly and glide long)
      b.burst -= dt; if (b.burst < (H ? -3.5 - b.seed * 3 : -2.2 - b.seed * 2)) b.burst = H ? 1.4 + b.seed : 0.8 + b.seed;
      // a hero sheet in its place beats on and on, slowly, and only rests while the hand holds it
      const flapping = H && anchored > 0.5 ? 1 - b.hold : b.burst > 0 ? 1 : 0;
      b.gl = lerp(b.gl, flapping, 1 - Math.exp(-dt * (H ? 3 : 4)));
      const cover = i === 0;
      const beat = H ? lerp(10 + b.seed * 3, 4.2 + b.seed * 0.8, anchored) : cover ? 7 : 10 + b.seed * 3;
      b.phase += dt * beat * (0.35 + 0.65 * b.gl) * (1 - b.hold); // held: every motion stops
      let fold = 0.36 + b.gl * 0.6 * Math.sin(b.phase) + (1 - b.gl) * 0.08 * Math.sin(b.phase * 0.5);
      let curl = 0.18 + 0.32 * b.gl * Math.sin(b.phase - 0.9);
      let pos = b.p, q = b.q, scale = b.scale * 0.14 * (1 + Math.max(0, b.p.z) * 0.05);
      let liftL = 0, liftR = 0;
      if (H && anchored > 0) {
        const e = anchored * anchored * (3 - 2 * anchored);
        pos = b.p.clone().lerp(heroP, e); q = b.q.clone().slerp(heroQ, e);
        scale = lerp(scale, 0.27 * H.s, e);
        fold += 0.14 * e; curl += 0.08 * e; // wings held higher, like a gliding bird
      }

      // ---- landing in the book
      const order = cover ? 0 : i === n - 1 ? 1 : 0.06 + (0.9 * i) / n;
      const e = smooth(order * 0.62, order * 0.62 + 0.38, g0);
      if (e > 0) {
        const k = cover ? -1 : i - 1; // stack index: cover underneath, then outer to inner sheets
        // nested along the book's normal, a paper's thickness apart
        const bt = bookC.clone().addScaledVector(this.bookN, (k + 1) * 0.0045 * bookScale);
        const lift = Math.sin(Math.PI * e) * 0.6 * (1 - order * 0.5);
        pos = new THREE.Vector3(lerp(b.p.x, bt.x, e), lerp(b.p.y, bt.y, e) + lift, lerp(b.p.z, bt.z, e));
        q = b.q.clone().slerp(this.book, Math.pow(e, 0.8));
        scale = lerp(scale, bookScale * (cover ? 1.035 : 1), e * e * (3 - 2 * e));
        // every page rests in the same shape, only lifted a paper's thickness: the top page hides the rest
        // (different shapes per page let lower pages peek out at the gutter)
        const fb = cover ? 0.02 : 0.18, cb = cover ? 0 : -0.16;
        fold = lerp(fold, fb, e); curl = lerp(curl, cb, e);
        if (i === n - 1 && e > 0.98) {
          // the top sheet: a page lifts toward the hand, as if it wanted to fly again
          liftL = Math.max(0, -this.bookHover.x) * 0.55; liftR = Math.max(0, this.bookHover.x) * 0.55;
        }
      }
      A.iPos.setXYZ(i, pos.x, pos.y, pos.z);
      A.iQuat.setXYZW(i, q.x, q.y, q.z, q.w);
      A.iScale.setX(i, scale);
      A.iFold.setXYZW(i, fold, curl, liftL, liftR);
      A.iShade.setX(i, cover ? 1 : 0.93 + b.seed * 0.07);
    }
    for (const k of ['iPos', 'iQuat', 'iScale', 'iFold', 'iShade']) A[k].needsUpdate = true;

    // the mirrored flock over the water
    const mu = this.mirrorMat.uniforms;
    mu.uWaterScreen.value = waterScreen;
    mu.uWaterW.value = (0.5 - waterScreen) * this.U;
    this.mirrorMat.visible = waterScreen > -0.2 && waterScreen < 1;
  }
}
