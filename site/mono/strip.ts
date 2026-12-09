import * as THREE from 'three';

// The folding strip. In the hero it lies flat as a frieze of twelve tiles (six panels, two tiles each),
// seen from its "front" side. Scrolling lifts it, turns it over and folds it into a leporello whose back
// is printed with three spreads, one per discipline; each spread opens flat in turn.
//
// World units are CSS pixels at z = 0 (the camera distance is set so), origin at the screen centre, y up.
// Local strip units: a panel is 1 wide and 2 tall; the root scale turns that into pixels.

export const N = 6;

export type Tile = {
  bg: string;     // tile ground
  fg: string;     // shape colour (ignored by photo tiles)
  shape: number;  // 0 none · 1 circle · 2 quarter · 3 half disc · 4 arch · 5 diagonal · 6 ring · 7 leaf
  rot: number;    // resting quarter turns
  photo?: HTMLImageElement | null;
};

export type Pose = {
  x: number; y: number; s: number;  // centre (px), px per local unit
  psi: number; phi: number;          // turn about y, tilt about x
  beta: number[];                    // fold per spread (radians), 3 entries
  lift: number;                      // how much hovered panels lift (0 in the hero)
  shadow: number;                    // drop shadow strength on the wall behind
};

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

// front: two tiles per panel, drawn as signed distance shapes so they stay crisp at any size and can turn
const FRONT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec4 uA; uniform vec4 uB;          // shape, angle, bloom, hasPhoto
  uniform vec3 uBgA; uniform vec3 uFgA; uniform vec3 uBgB; uniform vec3 uFgB;
  uniform sampler2D uPhA; uniform sampler2D uPhB; uniform vec2 uAspA; uniform vec2 uAspB;
  uniform vec3 uPage; uniform float uShade; uniform float uAO; uniform float uAOSide; uniform float uCorner;
  uniform float uPx;                          // local units per screen pixel (for anti-aliasing)

  mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  float shape(float k, vec2 q) {
    if (k < 0.5) return 1.0;
    if (k < 1.5) return length(q) - 0.8;
    if (k < 2.5) return length(q - vec2(-1.0)) - 2.0;
    if (k < 3.5) return length(q - vec2(0.0, -1.0)) - 1.0;
    if (k < 4.5) return q.y < 0.15 ? max(abs(q.x) - 0.78, -(q.y + 1.0)) : length(q - vec2(0.0, 0.15)) - 0.78;
    if (k < 5.5) return (q.x + q.y) * 0.7071;
    if (k < 6.5) return abs(length(q) - 0.6) - 0.14;
    return max(length(q - vec2(1.0, -1.0)) - 2.0, length(q - vec2(-1.0, 1.0)) - 2.0); // leaf
  }
  vec3 tile(vec2 t, vec4 P, vec3 bg, vec3 fg, sampler2D ph, vec2 asp, float corner) {
    vec2 q = t * 2.0 - 1.0;
    vec2 r = rot(P.y) * q;
    float d = shape(P.x, r);
    float aa = uPx * 2.0 * 1.2;
    float m = 1.0 - smoothstep(-aa, aa, d);
    vec3 ink = fg;
    if (P.w > 0.5) {
      vec2 u = (t - 0.5) * asp + 0.5;
      ink = texture2D(ph, vec2(u.x, u.y)).rgb;
      if (P.x < 0.5) m = 1.0;
    }
    vec3 col = mix(bg, ink, m);
    // the intro: each tile blooms open from one corner
    vec2 c = corner > 0.5 ? vec2(1.0, 0.0) : vec2(0.0, 0.0);
    float b = length(t - c) / 1.4142;
    float open = 1.0 - smoothstep(P.z - 0.02, P.z, b);
    return mix(uPage, col, open);
  }
  void main() {
    vec2 uv = vUv;
    vec3 col = uv.y > 0.5
      ? tile(vec2(uv.x, (uv.y - 0.5) * 2.0), uA, uBgA, uFgA, uPhA, uAspA, uCorner)
      : tile(vec2(uv.x, uv.y * 2.0), uB, uBgB, uFgB, uPhB, uAspB, 1.0 - uCorner);
    float e = uAOSide > 0.0 ? 1.0 - uv.x : uv.x;
    float ao = 1.0 - uAO * (1.0 - smoothstep(0.0, 0.55, e));
    gl_FragColor = vec4(col * uShade * ao, 1.0);
    #include <colorspace_fragment>
  }
`;

const BACK = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uMap; uniform float uShade; uniform float uAO; uniform float uAOSide;
  void main() {
    vec3 col = texture2D(uMap, vUv).rgb;
    float e = uAOSide > 0.0 ? 1.0 - vUv.x : vUv.x;
    float ao = 1.0 - uAO * (1.0 - smoothstep(0.0, 0.55, e));
    gl_FragColor = vec4(col * uShade * ao, 1.0);
    #include <colorspace_fragment>
  }
`;

// soft shadow the strip throws on the wall of type behind it
const SHADOW = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec2 uSize; uniform float uK; uniform vec3 uCol;
  float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main() {
    vec2 p = (vUv - 0.5) * uSize;
    float d = box(p, uSize * 0.5 - vec2(90.0), 40.0);
    float a = 1.0 - smoothstep(-60.0, 70.0, d);
    gl_FragColor = vec4(uCol, a * uK);
  }
`;

const L = new THREE.Vector3(-0.42, 0.38, 1).normalize();
const Z = new THREE.Vector3(0, 0, 1);
const LZ = L.dot(Z);

type Spring = { x: number; v: number; to: number };
const spring = (s: Spring, dt: number, w = 10, z = 1) => {
  const a = -w * w * (s.x - s.to) - 2 * z * w * s.v;
  s.v += a * dt; s.x += s.v * dt;
};

export class Strip {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, 10, 20000);
  root = new THREE.Group();
  chain = new THREE.Group();
  hinges: THREE.Group[] = [];
  fronts: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  backs: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  w = 1; h = 1;
  ray = new THREE.Raycaster();
  mouse = new THREE.Vector2(9, 9);
  hasMouse = false;
  // per tile: [panel][0 top | 1 bottom]
  turn: Spring[][] = [];
  touched: number[][] = [];
  lastTile = '';
  lifts: Spring[] = [];
  bloom = 0;
  pose!: Pose;
  private tmpQ = new THREE.Quaternion();
  private tmpN = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, opts: { phone: boolean; page: string; ink: string }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, opts.phone ? 1.5 : 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    const sh = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: SHADOW, transparent: true, depthWrite: false,
      uniforms: { uSize: { value: new THREE.Vector2(100, 100) }, uK: { value: 0 }, uCol: { value: new THREE.Color(opts.ink) } },
    });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sh);
    this.shadow.renderOrder = -1;
    this.scene.add(this.shadow);

    this.scene.add(this.root);
    this.root.add(this.chain);
    for (let i = 0; i < N; i++) {
      const hinge = new THREE.Group();
      const fg = new THREE.PlaneGeometry(1, 2); fg.rotateX(Math.PI); fg.translate(0.5, 0, 0);
      const bg = new THREE.PlaneGeometry(1, 2); bg.translate(0.5, 0, 0);
      const page = new THREE.Color(opts.page);
      const front = new THREE.Mesh(fg, new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRONT, side: THREE.FrontSide,
        uniforms: {
          uA: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector4() },
          uBgA: { value: new THREE.Color() }, uFgA: { value: new THREE.Color() }, uBgB: { value: new THREE.Color() }, uFgB: { value: new THREE.Color() },
          uPhA: { value: null }, uPhB: { value: null }, uAspA: { value: new THREE.Vector2(1, 1) }, uAspB: { value: new THREE.Vector2(1, 1) },
          uPage: { value: page }, uShade: { value: 1 }, uAO: { value: 0 }, uAOSide: { value: 0 }, uCorner: { value: i % 2 }, uPx: { value: 0.004 },
        },
      }));
      const back = new THREE.Mesh(bg, new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: BACK, side: THREE.FrontSide,
        uniforms: { uMap: { value: null }, uShade: { value: 1 }, uAO: { value: 0 }, uAOSide: { value: 0 } },
      }));
      front.userData = { panel: i, side: 'front' };
      back.userData = { panel: i, side: 'back' };
      hinge.add(front, back);
      this.chain.add(hinge);
      this.hinges.push(hinge); this.fronts.push(front); this.backs.push(back);
      this.turn.push([{ x: 0, v: 0, to: 0 }, { x: 0, v: 0, to: 0 }]);
      this.touched.push([0, 0]);
      this.lifts.push({ x: 0, v: 0, to: 0 });
    }
  }

  /** frieze column c (left to right) = panel c; the hero sees the strip tumbled over about x, so the front faces are stored upside down */
  setFront(cols: [Tile, Tile][]) {
    cols.forEach((pair, c) => {
      const u = this.fronts[c].material.uniforms;
      pair.forEach((t, k) => {
        const s = k === 0 ? 'A' : 'B';
        (u[`uBg${s}`].value as THREE.Color).set(t.bg);
        (u[`uFg${s}`].value as THREE.Color).set(t.fg);
        const v = u[`u${s}`].value as THREE.Vector4;
        v.set(t.shape, (t.rot * Math.PI) / 2, 0, t.photo ? 1 : 0);
        this.turn[c][k].x = this.turn[c][k].to = t.rot;
        if (t.photo) {
          const tex = new THREE.Texture(t.photo);
          tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
          tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
          u[`uPh${s}`].value = tex;
          const a = t.photo.naturalWidth / t.photo.naturalHeight; // cover a square tile
          (u[`uAsp${s}`].value as THREE.Vector2).set(a > 1 ? 1 / a : 1, a > 1 ? 1 : a);
        }
      });
    });
    this.base = cols.map((p) => p.map((t) => t.rot));
  }
  base: number[][] = [];

  /** back of local panel i (left to right in the practice view) */
  setBacks(maps: HTMLCanvasElement[]) {
    maps.forEach((cv, i) => {
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
      this.backs[i].material.uniforms.uMap.value = tex;
    });
  }

  resize(w: number, h: number) {
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.position.set(0, 0, h / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.camera.near = 10; this.camera.far = this.camera.position.z * 4;
    this.camera.updateProjectionMatrix();
  }

  pointer(cx: number, cy: number, inside: boolean) {
    this.hasMouse = inside;
    this.mouse.set((cx / this.w) * 2 - 1, -(cy / this.h) * 2 + 1);
  }

  /** fold the chain: panel i runs from hinge P_i in direction theta_i */
  private fold(beta: number[]) {
    let x = 0, z = 0, minX = 0, maxX = 0, sz = 0;
    const th: number[] = [];
    for (let i = 0; i < N; i++) {
      const b = beta[i >> 1];
      const t = i % 2 === 0 ? -b : b;
      th.push(t);
      const hg = this.hinges[i];
      hg.position.set(x, 0, z);
      hg.rotation.y = -t;
      sz += z + Math.sin(t) / 2;
      x += Math.cos(t); z += Math.sin(t);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    }
    this.chain.position.set(-(minX + maxX) / 2, 0, -sz / N);
    return th;
  }

  update(p: Pose, dt: number, time: number) {
    this.pose = p;
    const th = this.fold(p.beta);
    this.root.position.set(p.x, p.y, 0);
    this.root.scale.setScalar(p.s);
    this.root.rotation.set(p.phi, p.psi, 0, 'YXZ');
    this.root.updateMatrixWorld(true);

    // hover: in the hero a tile turns a quarter when the cursor arrives on it; later a panel lifts
    let hit: THREE.Intersection | null = null;
    if (this.hasMouse) {
      this.ray.setFromCamera(this.mouse, this.camera);
      const list = this.ray.intersectObjects([...this.fronts, ...this.backs], false);
      hit = list[0] ?? null;
    }
    const heroish = Math.cos(p.phi) < -0.96 && p.lift < 0.05;
    let tileKey = '';
    if (hit && heroish && hit.object.userData.side === 'front' && hit.uv) {
      const i = hit.object.userData.panel as number;
      const k = hit.uv.y > 0.5 ? 0 : 1;
      tileKey = `${i}:${k}`;
      if (tileKey !== this.lastTile) {
        const s = this.turn[i][k];
        s.to = Math.round(s.to) + 1;
        this.touched[i][k] = time;
      }
    }
    this.lastTile = tileKey;
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < 2; k++) {
        const s = this.turn[i][k];
        const b = this.base[i]?.[k] ?? 0;
        // after a while untouched, each tile finds its way back to the composition, still turning forwards
        if (s.to !== b && time - this.touched[i][k] > 2.6 + ((i * 2 + k) % 5) * 0.22) {
          const lap = Math.ceil((s.to - b) / 4) * 4;
          s.to = b + lap; this.touched[i][k] = Infinity;
        }
        spring(s, dt, 10, 0.62);
        if (Math.abs(s.x - s.to) < 1e-4 && Math.abs(s.v) < 1e-4 && s.to - b !== 0 && this.touched[i][k] === Infinity) { s.x = s.to = b; s.v = 0; }
        const u = this.fronts[i].material.uniforms;
        (k === 0 ? u.uA.value : u.uB.value as THREE.Vector4).y = (s.x * Math.PI) / 2;
      }
      const ls = this.lifts[i];
      ls.to = hit && !heroish && hit.object.userData.panel === i ? 1 : 0;
      spring(ls, dt, 11);
    }

    // shading per face from its world normal; valley folds darken near their inner hinge
    const pxScale = 1 / Math.max(1, p.s); // local units per px
    for (let i = 0; i < N; i++) {
      const lift = this.lifts[i].x * p.lift;
      this.fronts[i].position.z = -lift * 0.09;
      this.backs[i].position.z = lift * 0.09;
      this.hinges[i].getWorldQuaternion(this.tmpQ);
      const n = this.tmpN.set(0, 0, 1).applyQuaternion(this.tmpQ);
      const dBack = n.dot(L) / LZ;
      const dFront = -n.dot(L) / LZ;
      const sb = 0.8 + 0.2 * Math.min(1.08, Math.max(0, dBack)) + lift * 0.04;
      const sf = 0.8 + 0.2 * Math.min(1.08, Math.max(0, dFront));
      const b = Math.abs(th[i]);
      const ao = 0.22 * Math.sin(Math.min(Math.PI / 2, b * 1.4));
      // inner edge of a spread: right edge of an even panel, left edge of an odd one
      const side = i % 2 === 0 ? 1 : -1;
      const bu = this.backs[i].material.uniforms, fu = this.fronts[i].material.uniforms;
      bu.uShade.value = sb; bu.uAO.value = ao; bu.uAOSide.value = side;
      fu.uShade.value = sf; fu.uAO.value = ao * 0.6; fu.uAOSide.value = side;
      fu.uPx.value = pxScale;
      const bl = this.bloom;
      (fu.uA.value as THREE.Vector4).z = Math.min(1.02, Math.max(0, bl * 1.6 - (i * 2) * 0.05)) * 1.02;
      (fu.uB.value as THREE.Vector4).z = Math.min(1.02, Math.max(0, bl * 1.6 - (i * 2 + 1) * 0.05 - 0.08)) * 1.02;
    }

    // drop shadow: a soft rectangle on the wall behind, offset down and right
    const sh = this.shadow;
    const wpx = Math.max(1, (this.extentX(th) + 0.3) * p.s), hpx = 2.3 * p.s;
    sh.scale.set(wpx + 260, hpx + 260, 1);
    sh.position.set(p.x + 34, p.y - 46, -260);
    sh.material.uniforms.uSize.value.set(wpx + 260, hpx + 260);
    sh.material.uniforms.uK.value = p.shadow;
    sh.visible = p.shadow > 0.002;
  }

  private extentX(th: number[]) {
    let x = 0, mn = 0, mx = 0;
    for (const t of th) { x += Math.cos(t); mn = Math.min(mn, x); mx = Math.max(mx, x); }
    return (mx - mn) * Math.abs(Math.cos(this.pose.psi));
  }

  /** which panel (practice order) is under the cursor, for the cursor label */
  hovered() {
    return this.lifts.findIndex((l) => l.to > 0.5);
  }

  warm() {
    for (const m of [...this.fronts, ...this.backs]) {
      for (const u of Object.values(m.material.uniforms)) if (u.value instanceof THREE.Texture) this.renderer.initTexture(u.value);
    }
    this.renderer.compile(this.scene, this.camera);
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
