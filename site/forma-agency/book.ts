// A wire-bound portfolio book, bound along its top edge. Pages turn upward over the binding, so a turned
// page stands above the wire and the open book is a tall spread: picture above, words below.
// World units are CSS pixels at z = 0; the camera is set so that holds for any viewport.
import * as THREE from 'three';
import type { Leaf } from './pages';

const VERT = /* glsl */ `
uniform float uW, uH, uTheta, uBend, uTwist, uPeel, uZ;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vWorld;
// the page as a strip of paper hanging from the binding: each row turned by its own angle
vec3 P(vec2 q) {
  float s = sin(uTheta);
  float th = uTheta + uTwist * s * (q.x - 0.5) + uPeel * 0.25 * (q.x - 0.5);
  const int N = 20;
  float dv = q.y / float(N);
  float y = 0.0, z = 0.0;
  for (int i = 0; i < N; i++) {
    float v = (float(i) + 0.5) * dv;
    float pe = uPeel * pow(max(v - 0.45, 0.0) / 0.55, 2.0);
    float phi = th - uBend * s * v + pe;
    y -= cos(phi) * dv * uH;
    z += sin(phi) * dv * uH;
  }
  return vec3((q.x - 0.5) * uW, y, z + uZ);
}
void main() {
  vec2 q = vec2(uv.x, 1.0 - uv.y);
  vUv = q;
  vec3 p = P(q);
  float e = 0.004;
  vec3 du = P(q + vec2(e, 0.0)) - P(q - vec2(e, 0.0));
  vec3 dv = P(vec2(q.x, q.y + e)) - P(vec2(q.x, max(q.y - e, 0.0)));
  vN = normalize(normalMatrix * normalize(cross(dv, du)));
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
uniform sampler2D uFront, uBack;
uniform float uW, uH, uHasBack, uShade, uHoles, uGloss, uHoleW;
uniform vec3 uL, uEdge;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vWorld;
void main() {
  // punched holes for the wire
  float pitch = uHoleW / uHoles;
  float wx = (vUv.x - 0.5) * uW + uHoleW * 0.5;
  float hx = (fract(wx / pitch) - 0.5) * pitch;
  float hy = vUv.y * uH - 9.0;
  if (hx * hx * 1.0 + hy * hy * 2.2 < 13.0) discard;
  bool front = gl_FrontFacing;
  vec3 n = normalize(vN);
  if (!front) n = -n;
  vec4 tex = front ? texture2D(uFront, vec2(vUv.x, 1.0 - vUv.y)) : texture2D(uBack, vec2(vUv.x, vUv.y));
  vec3 base = (front || uHasBack > 0.5) ? tex.rgb : uEdge;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(uL);
  float d = max(dot(n, L), 0.0);
  float rim = 1.0 - max(dot(n, V), 0.0);
  vec3 col = base * (0.58 + 0.5 * d) * uShade;
  vec3 h = normalize(L + V);
  col += vec3(1.0, 0.97, 0.9) * pow(max(dot(n, h), 0.0), 70.0) * uGloss;
  col *= 1.0 - rim * 0.18;
  // the paper edge darkens a hair, so stacked sheets read as sheets
  float edge = min(min(vUv.x, 1.0 - vUv.x) * uW, (1.0 - vUv.y) * uH);
  col *= mix(0.9, 1.0, smoothstep(0.0, 2.2, edge));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export type BookState = {
  x: number; y: number; scale: number;
  rx: number; ry: number; rz: number;
  flips: number[];      // 0..1 per turning leaf
  peel: number;         // hover lift of the top lower page
  shadow: number;       // 0..1
};

type LeafMesh = { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; rigid: boolean; w: number; h: number };

export class Book {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, 50, 8000);
  group = new THREE.Group();
  leaves: LeafMesh[] = [];
  board?: LeafMesh;
  rings?: THREE.InstancedMesh;
  shUp: THREE.Mesh; shLo: THREE.Mesh;
  W = 520; H = 347;
  vw = 1; vh = 1;
  geo = new THREE.PlaneGeometry(1, 1, 28, 44);
  light = new THREE.Vector3(-0.42, 0.5, 0.76);
  edge: THREE.Color;
  constructor(public canvas: HTMLCanvasElement, opts: { phone: boolean; edge: string; ink: string }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, opts.phone ? 1.75 : 2));
    this.renderer.setClearColor(0x000000, 0);
    this.edge = new THREE.Color(opts.edge);
    this.scene.add(this.group);
    // soft contact shadow behind each half of the spread
    const sc = document.createElement('canvas');
    sc.width = sc.height = 128;
    const g = sc.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    r.addColorStop(0, 'rgba(0,0,0,0.9)'); r.addColorStop(0.55, 'rgba(0,0,0,0.42)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    const st = new THREE.CanvasTexture(sc);
    const smat = () => new THREE.MeshBasicMaterial({ map: st, color: new THREE.Color(opts.ink), transparent: true, opacity: 0, depthWrite: false });
    this.shUp = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), smat());
    this.shLo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), smat());
    this.shUp.renderOrder = this.shLo.renderOrder = -1;
    this.group.add(this.shUp, this.shLo);
    const amb = new THREE.AmbientLight(0xffffff, 1.1);
    const dir = new THREE.DirectionalLight(0xffffff, 2.2);
    dir.position.set(-0.5, 0.8, 1);
    this.scene.add(amb, dir);
  }

  resize(vw: number, vh: number, pageW: number) {
    this.vw = vw; this.vh = vh;
    this.renderer.setSize(vw, vh, false);
    this.camera.aspect = vw / vh;
    this.camera.position.set(0, 0, (vh / 2) / Math.tan(THREE.MathUtils.degToRad(15)));
    this.camera.updateProjectionMatrix();
    this.W = pageW; this.H = pageW / 1.5;
    for (const l of [...this.leaves, ...(this.board ? [this.board] : [])]) this.sizeLeaf(l);
    this.buildRings();
  }

  private sizeLeaf(l: LeafMesh) {
    const big = l.rigid ? 1 : 0;
    l.w = this.W + big * 14; l.h = this.H + big * 9;
    l.mat.uniforms.uW.value = l.w;
    l.mat.uniforms.uH.value = l.h;
    l.mat.uniforms.uHoles.value = Math.max(10, Math.round(this.W / 21));
    l.mat.uniforms.uHoleW.value = this.W;
  }

  private material(front: THREE.Texture, back: THREE.Texture | null, gloss: number) {
    return new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
      uniforms: {
        uFront: { value: front }, uBack: { value: back ?? front }, uHasBack: { value: back ? 1 : 0 },
        uW: { value: 1 }, uH: { value: 1 }, uTheta: { value: 0 }, uBend: { value: 0 }, uTwist: { value: 0 }, uPeel: { value: 0 },
        uZ: { value: 0 }, uShade: { value: 1 }, uHoles: { value: 24 }, uHoleW: { value: 1 }, uGloss: { value: gloss },
        uL: { value: this.light }, uEdge: { value: this.edge },
      },
    });
  }

  private tex(c: HTMLCanvasElement) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }

  setLeaves(leaves: Leaf[], board: HTMLCanvasElement) {
    leaves.forEach((lf) => {
      const mat = this.material(this.tex(lf.front), lf.back ? this.tex(lf.back) : null, lf.rigid ? 0.05 : 0.12);
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.frustumCulled = false;
      const l: LeafMesh = { mesh, mat, rigid: !!lf.rigid, w: 0, h: 0 };
      this.sizeLeaf(l);
      this.group.add(mesh);
      this.leaves.push(l);
    });
    const bm = this.material(this.tex(board), null, 0.04);
    const bmesh = new THREE.Mesh(this.geo, bm);
    bmesh.frustumCulled = false;
    this.board = { mesh: bmesh, mat: bm, rigid: true, w: 0, h: 0 };
    this.sizeLeaf(this.board);
    this.group.add(bmesh);
    this.buildRings();
  }

  private buildRings() {
    if (!this.leaves.length) return;
    if (this.rings) { this.group.remove(this.rings); this.rings.geometry.dispose(); }
    const n = Math.max(10, Math.round(this.W / 21));
    // twin-loop wire: each loop a C-shaped torus round the binding axis
    const geo = new THREE.TorusGeometry(9.4, 1.15, 8, 28, Math.PI * 1.7);
    geo.rotateZ(Math.PI * 0.15);
    geo.rotateY(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x34382f, metalness: 0.25, roughness: 0.42 });
    const rings = new THREE.InstancedMesh(geo, mat, n * 2);
    const m = new THREE.Matrix4();
    const pitch = this.W / n;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * pitch - this.W / 2;
      m.makeTranslation(x - 2.2, 0, -2); rings.setMatrixAt(i * 2, m);
      m.makeTranslation(x + 2.2, 0, -2); rings.setMatrixAt(i * 2 + 1, m);
    }
    rings.instanceMatrix.needsUpdate = true;
    rings.frustumCulled = false;
    this.rings = rings;
    this.group.add(rings);
  }

  update(s: BookState) {
    const g = this.group;
    g.position.set(s.x, s.y, 0);
    g.scale.setScalar(s.scale);
    g.rotation.set(s.rx, s.ry, s.rz);
    const L = this.leaves.length;
    const gap = 1.25;
    let moving = 0, movingAt = -1;
    this.leaves.forEach((l, k) => {
      const f = k < s.flips.length ? s.flips[k] : 0;
      const th = f * (Math.PI - 0.012 * (k + 1));
      const u = l.mat.uniforms;
      u.uTheta.value = th;
      u.uBend.value = l.rigid ? 0 : 0.95;
      u.uTwist.value = l.rigid ? 0.05 : 0.32;
      u.uZ.value = THREE.MathUtils.lerp(-gap * k, -gap * (L - k), f);
      // only the top lower page lifts under the cursor
      const top = f === 0 && k < s.flips.length && (k === 0 || s.flips[k - 1] >= 1);
      u.uPeel.value = top && !l.rigid ? s.peel : 0;
      if (top && l.rigid) u.uTheta.value = s.peel * 0.16;
      if (f > 0 && f < 1 && Math.sin(th) > moving) { moving = Math.sin(th); movingAt = k; }
      l.mesh.renderOrder = f > 0 && f < 1 ? 10 : f >= 1 ? k : L - k;
    });
    // the turning page shades whatever it passes over
    this.leaves.forEach((l, k) => {
      const f = k < s.flips.length ? s.flips[k] : 0;
      const under = movingAt >= 0 && k !== movingAt && (f === 0 || f === 1);
      l.mat.uniforms.uShade.value = under ? 1 - 0.2 * moving : 1;
    });
    if (this.board) {
      const u = this.board.mat.uniforms;
      u.uZ.value = -gap * (L + 1) - 2.5;
    }
    const W = this.W, H = this.H;
    const open = s.flips[0] ?? 0;
    this.shLo.position.set(10, -H / 2 - 16, -26);
    this.shLo.scale.set(W * 1.35, H * 1.45, 1);
    (this.shLo.material as THREE.MeshBasicMaterial).opacity = 0.24 * s.shadow;
    this.shUp.position.set(10, H / 2 - 10, -26);
    this.shUp.scale.set(W * 1.35, H * 1.45, 1);
    (this.shUp.material as THREE.MeshBasicMaterial).opacity = 0.2 * s.shadow * Math.pow(open, 4);
  }

  /** screen rect of the lower page, for the hover lift */
  lowerRect() {
    const v = new THREE.Vector3();
    const pts = [[-this.W / 2, 0], [this.W / 2, 0], [-this.W / 2, -this.H], [this.W / 2, -this.H]].map(([x, y]) => {
      v.set(x, y, 0).applyMatrix4(this.group.matrixWorld).project(this.camera);
      return [(v.x * 0.5 + 0.5) * this.vw, (0.5 - v.y * 0.5) * this.vh];
    });
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
  }

  warm() {
    this.renderer.compile(this.scene, this.camera);
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m) return;
      const sm = m as THREE.ShaderMaterial;
      for (const k of ['uFront', 'uBack']) { const t = sm.uniforms?.[k]?.value; if (t) this.renderer.initTexture(t); }
      const mb = m as THREE.MeshBasicMaterial;
      if (mb.map) this.renderer.initTexture(mb.map);
    });
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
