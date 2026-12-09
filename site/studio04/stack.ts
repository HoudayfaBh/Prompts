import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// The practice stack: six rounded slabs (a cover, one per discipline, a base) lying in a loose pile.
// Scrolling pulls one slab at a time out of its slot, lifts it and turns it to face you; it slides back
// before the next one comes out. The cursor riffles the pile: slabs near its height swing about a corner pin.
//
// Units: a slab is W x D x T. The pile sits on y = 0, turned a three-quarter view away from the camera.

const W = 3.0, D = 2.0, T = 0.13, R = 0.24, GAP = 0.035;
const PIN = new THREE.Vector3(-W / 2 + 0.3, 0, -D / 2 + 0.3);  // riffle pivot (back-left corner)

export type Slab = { side: string; face: HTMLCanvasElement };

type S = { m: THREE.Mesh; y: number; rest: number; a: number; av: number };

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function slabGeometry() {
  const s = new THREE.Shape();
  const x0 = -W / 2, y0 = -D / 2, x1 = W / 2, y1 = D / 2;
  s.moveTo(x0 + R, y0);
  s.lineTo(x1 - R, y0); s.quadraticCurveTo(x1, y0, x1, y0 + R);
  s.lineTo(x1, y1 - R); s.quadraticCurveTo(x1, y1, x1 - R, y1);
  s.lineTo(x0 + R, y1); s.quadraticCurveTo(x0, y1, x0, y1 - R);
  s.lineTo(x0, y0 + R); s.quadraticCurveTo(x0, y0, x0 + R, y0);
  const uv = {
    generateTopUV: (_g: unknown, v: number[], a: number, b: number, c: number) => [a, b, c].map((i) => new THREE.Vector2((v[i * 3] - x0) / W, (v[i * 3 + 1] - y0) / D)),
    generateSideWallUV: (THREE.ExtrudeGeometry as any).WorldUVGenerator?.generateSideWallUV
      ?? ((_g: unknown, _v: number[], _a: number, _b: number, _c: number, _d: number) => [new THREE.Vector2(), new THREE.Vector2(1, 0), new THREE.Vector2(1, 1), new THREE.Vector2(0, 1)]),
  };
  const g = new THREE.ExtrudeGeometry(s, {
    depth: T - 0.024, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 2,
    curveSegments: 10, UVGenerator: uv as any,
  });
  g.translate(0, 0, 0.012);
  g.rotateX(-Math.PI / 2);   // depth becomes +y (thickness), shape +y goes to -z (the far edge = top of the picture)
  g.computeVertexNormals();
  return g;
}

export class Stack {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  pile = new THREE.Group();
  slabs: S[] = [];
  light: THREE.DirectionalLight;
  w = 1; h = 1;
  target = new THREE.Vector3(0, 0.5, 0);
  // presented pose (world), rebuilt on resize
  pPos = new THREE.Vector3();
  pQuat = new THREE.Quaternion();
  tmpM = new THREE.Matrix4();
  hov = { x: 0, y: 0, k: 0, vx: 0, vy: 0, vk: 0 };   // smoothed hover (card tilt) and riffle strength
  stackRect = { x: 0, y: 0, w: 0, h: 0 };            // pile on screen, px
  constructor(public canvas: HTMLCanvasElement, specs: Slab[], public opts: { phone: boolean }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, opts.phone ? 1.6 : 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pm.dispose();

    const key = this.light = new THREE.DirectionalLight(0xffffff, 1.75);
    key.position.set(-3.5, 9, 5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(opts.phone ? 1024 : 2048, opts.phone ? 1024 : 2048);
    const sc = key.shadow.camera as THREE.OrthographicCamera;
    sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 1; sc.far = 25;
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 6;
    key.target.position.set(0, 0, 0);
    this.scene.add(key, key.target);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb9cdf2, 0.55));

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ color: 0x0b1440, opacity: 0.16 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.002;
    ground.receiveShadow = true;
    this.pile.add(ground);

    const geo = slabGeometry();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const rests = [0.03, -0.05, 0.06, -0.025, 0.045, -0.015];
    specs.forEach((sp, i) => {
      const tex = new THREE.CanvasTexture(sp.face);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, maxAniso);
      const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0 });
      const side = new THREE.MeshStandardMaterial({ color: new THREE.Color(sp.side), roughness: 0.48, metalness: 0 });
      const m = new THREE.Mesh(geo, [face, side]);
      m.castShadow = true; m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      const y = (specs.length - 1 - i) * (T + GAP);
      this.scene.add(m);   // poses are composed in world space
      this.slabs.push({ m, y, rest: rests[i % rests.length], a: 0, av: 0 });
    });
    this.pile.rotation.y = -0.85;
    this.scene.add(this.pile);
    this.target.y = (specs.length * (T + GAP)) * 0.5;
  }

  /** compile shaders and upload textures off-screen, so the first visible frame does no work */
  warm() {
    this.renderer.compile(this.scene, this.camera);
    for (const s of this.slabs) {
      const mats = s.m.material as THREE.MeshStandardMaterial[];
      if (mats[0].map) this.renderer.initTexture(mats[0].map);
    }
  }

  setSize(w: number, h: number) {
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.aspect = w / h;
    // frame the pile: its projected width ~ 30% of the screen on desktop, wider on phones
    const portrait = w < h;
    const frac = portrait ? 0.6 : 0.34;
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const visW = (d: number) => 2 * d * tanH * cam.aspect;
    const pileW = 3.5;
    const dist = pileW / (frac * visW(1));
    const elev = THREE.MathUtils.degToRad(portrait ? 30 : 26);
    const look = this.target.clone();
    cam.position.set(0, look.y + Math.sin(elev) * dist, Math.cos(elev) * dist);
    cam.lookAt(look);
    // the pile sits low on the screen (its middle at pileY), leaving the upper middle for the presented slab
    const pileY = portrait ? 0.57 : 0.66;
    cam.setViewOffset(w, h, 0, -(pileY - 0.5) * h, w, h);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    // presented pose: at screen point (0.5, cardY), facing the camera, `want` of the screen wide
    const want = portrait ? 0.78 : 0.33;
    const cardY = portrait ? 0.37 : 0.44, cardX = portrait ? 0.5 : 0.545;
    const pd = W / (want * visW(1));
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    const ray = new THREE.Vector3(2 * cardX - 1, 1 - 2 * cardY, 0.5).unproject(cam).sub(cam.position).normalize();
    this.pPos.copy(cam.position).addScaledVector(ray, pd / ray.dot(dir));
    const toCam = dir.clone().negate();
    // local x -> right, local y (face normal) -> toward camera, local z -> down the screen
    const m = new THREE.Matrix4().makeBasis(right, toCam, up.clone().negate());
    this.pQuat.setFromRotationMatrix(m);
    this.pQuat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.035));

    // pile rectangle on screen (for the riffle)
    this.pile.updateMatrixWorld();
    const pts: THREE.Vector3[] = [];
    const top = this.slabs.length * (T + GAP);
    for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) for (const y of [0, top]) pts.push(new THREE.Vector3(x, y, z).applyMatrix4(this.pile.matrixWorld).project(cam));
    const xs = pts.map((p) => (p.x * 0.5 + 0.5) * w), ys = pts.map((p) => (-p.y * 0.5 + 0.5) * h);
    this.stackRect = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }

  /** screen y (px) of slab i's middle, for the riffle */
  slabScreenY(i: number) {
    const n = this.slabs.length;
    const r = this.stackRect;
    // the pile's front edge runs down the lower part of its rectangle; interpolate there
    const f = (i + 0.5) / n;
    return r.y + r.h * (0.42 + 0.5 * f);
  }

  /**
   * out[i] = 0..1, how far slab i is out of the pile (1 = presented)
   * pointer in px relative to the canvas, or null; dt in seconds
   */
  update(out: number[], pointer: { x: number; y: number } | null, dt: number, wave: number) {
    const cam = this.camera;
    this.pile.updateMatrixWorld();
    const G = this.pile.matrixWorld;
    // pointer -> riffle strength + card tilt
    let tk = 0, tx = 0, ty = 0;
    if (pointer) {
      const r = this.stackRect;
      const dx = Math.max(0, r.x - pointer.x, pointer.x - (r.x + r.w));
      const dy = Math.max(0, r.y - pointer.y, pointer.y - (r.y + r.h));
      tk = Math.exp(-((dx * dx + dy * dy) / (160 * 160)));
      tx = Math.max(-1, Math.min(1, (pointer.x / this.w) * 2 - 1));
      ty = Math.max(-1, Math.min(1, (pointer.y / this.h) * 2 - 1));
    }
    const h = this.hov;
    const spring = (x: number, v: number, to: number, k: number, c: number) => { v += ((to - x) * k - v * c) * dt; return [x + v * dt, v]; };
    [h.k, h.vk] = spring(h.k, h.vk, tk, 60, 13);
    [h.x, h.vx] = spring(h.x, h.vx, tx, 40, 11);
    [h.y, h.vy] = spring(h.y, h.vy, ty, 40, 11);

    const py = pointer ? pointer.y : -1e4;
    const n = this.slabs.length;
    const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), sc = new THREE.Vector3();
    const tilt = new THREE.Quaternion();
    const L = new THREE.Matrix4(), M = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const s = this.slabs[i];
      const u = out[i] ?? 0;
      // riffle: slabs near the pointer's height swing about the pin, more the closer they are
      const sy = this.slabScreenY(i);
      const g = Math.exp(-((sy - py) * (sy - py)) / (2 * 34 * 34));
      const waveA = wave > 0 && wave < 1 ? Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, wave * 1.6 - (i / n) * 0.6)))) : 0;
      const ta = (0.5 * g * h.k + 0.42 * waveA) * (1 - smooth(0, 0.2, u));
      const [a, av] = spring(s.a, s.av, ta, 110, 12);
      s.a = a; s.av = av;

      // slot pose (in the pile): pin rotation about the corner
      L.makeTranslation(PIN.x, s.y, PIN.z)
        .multiply(M.makeRotationY(s.rest + s.a))
        .multiply(new THREE.Matrix4().makeTranslation(-PIN.x, 0, -PIN.z));
      const slot = new THREE.Matrix4().multiplyMatrices(G, L);
      slot.decompose(p0, q0, sc);
      if (u <= 0.0001) { s.m.matrix.copy(slot); s.m.matrixWorldNeedsUpdate = true; continue; }

      // level pose: slid forward out of the pile, a small swivel
      L.makeTranslation(0.12, s.y + 0.01, D * 1.12).multiply(M.makeRotationY(-0.12));
      new THREE.Matrix4().multiplyMatrices(G, L).decompose(p1, q1, sc);
      // presented pose, plus the cursor tilt
      p2.copy(this.pPos);
      tilt.setFromEuler(new THREE.Euler(h.y * 0.1, h.x * 0.18, 0));
      q2.copy(cam.quaternion).multiply(tilt).multiply(cam.quaternion.clone().invert()).multiply(this.pQuat);

      const a1 = smooth(0, 0.5, u), b1 = smooth(0.45, 1, u);
      const pos = p0.clone().lerp(p1, a1);
      const arc = Math.sin(Math.PI * b1) * 0.35;
      pos.lerp(p2, b1).y += arc;
      const quat = q0.clone().slerp(q1, a1).slerp(q2, b1);
      s.m.matrix.compose(pos, quat, new THREE.Vector3(1, 1, 1));
      s.m.matrixWorldNeedsUpdate = true;
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
