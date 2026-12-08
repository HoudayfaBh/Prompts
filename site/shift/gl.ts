import * as THREE from 'three';
import {
  Bars, barMaterials, mkBar, resolve, morph, sFormation, browserFormation, phoneFormation, systemFormation,
  helixFormation, plateSpecs, INK, GATE, type Bar, type SData,
} from './bars';

// One renderer for the whole page. World units are CSS pixels on the z = 0 plane, origin at the
// screen centre, y up, so DOM rects map straight onto meshes.

export type { SData };
const N = 44;

export class GL {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(26, 1, 10, 20000);
  W = 1; VH = 1;
  key = new THREE.DirectionalLight(0xffffff, 1.6);
  planes: Plane[] = [];

  // stage: the S and the four capability builds
  stage = new THREE.Group();
  spin = new THREE.Group();
  bars: Bars;
  wall: THREE.Mesh;
  sSpecs: ReturnType<typeof sFormation>;
  frames: THREE.Quaternion[];
  stateA: Bar[] = []; stateB: Bar[] = []; out: Bar[] = [];
  push: { x: number; v: number }[] = [];   // per S slab sideways slide (intro + cursor)

  // process: the gear-shift plate
  shifter = new THREE.Group();
  plate: Bars;
  trail: Bars;
  knob: THREE.Mesh;
  ring: THREE.Mesh;
  ground: THREE.Mesh;
  knobPos = new THREE.Vector2(0, 0);
  knobVel = new THREE.Vector2(0, 0);

  constructor(canvas: HTMLCanvasElement, data: SData, light: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, light ? 1.5 : 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // violet studio for reflections: violet walls, white softboxes, one lime bounce card
    const pm = new THREE.PMREMGenerator(this.renderer);
    const room = new THREE.Scene();
    room.add(new THREE.Mesh(new THREE.BoxGeometry(12, 12, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#2a1670'), side: THREE.BackSide })));
    const card = (c: THREE.Color, s: number, w: number, h: number, p: [number, number, number]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(s), side: THREE.DoubleSide }));
      m.position.set(...p); m.lookAt(0, 0, 0); room.add(m);
    };
    card(new THREE.Color('#ffffff'), 7, 5, 3.4, [-3.6, 3.8, 3.8]);
    card(new THREE.Color('#f1ebff'), 2.6, 1.2, 7, [5.4, 0.8, 1.2]);
    card(new THREE.Color('#ffffff'), 4, 8, 2.2, [0, 5.8, 0.5]);
    card(INK.lime, 1.7, 4.5, 1.6, [0.5, -5.2, 2.2]);
    card(new THREE.Color('#7b52ff'), 1.4, 6, 4, [0, 0.5, -5.6]);
    card(new THREE.Color('#ffffff'), 2.2, 3, 3, [3.5, -1.5, 4.5]);
    this.scene.environment = pm.fromScene(room, 0.035).texture;
    pm.dispose();

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(light ? 1024 : 2048, light ? 1024 : 2048);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.6;
    this.key.shadow.radius = 5;
    this.scene.add(this.key, this.key.target);

    const mats = barMaterials();

    // ---- stage ----
    this.bars = new Bars(N, mats);
    this.spin.add(this.bars.mesh);
    this.stage.add(this.spin);
    this.scene.add(this.stage);
    this.sSpecs = sFormation(data);
    const q = (x: number, y: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, 0));
    this.frames = [q(0.17, 0), q(0.16, -0.42), q(0.12, 0.44), q(0.62, -0.12), q(0.26, 0)];
    for (let i = 0; i < N; i++) { this.stateA.push(mkBar()); this.stateB.push(mkBar()); this.out.push(mkBar()); }
    this.push = this.sSpecs.specs.map((_, i) => ({ x: (i % 2 ? 1 : -1) * (1.1 + (i % 3) * 0.15), v: 0 }));
    // the back wall only catches shadows: the page colour behind stays the page colour
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: new THREE.Color('#1d0677'), opacity: 0.3 }));
    this.wall.receiveShadow = true;
    this.scene.add(this.wall);

    // ---- process ----
    this.plate = new Bars(plateSpecs().length + 1, mats);  // + the shaft
    this.trail = new Bars(GATE.length - 1, mats);
    this.trail.mesh.castShadow = false;
    const plateSpecsArr = plateSpecs();
    const tmp: Bar[] = plateSpecsArr.map(() => mkBar());
    resolve(plateSpecsArr, new THREE.Quaternion(), 1, plateSpecsArr.length, tmp);
    tmp.forEach((b, i) => this.plate.set(i, b));
    this.plate.commit();
    this.knob = new THREE.Mesh(new THREE.SphereGeometry(0.085, 48, 32), new THREE.MeshPhysicalMaterial({ color: INK.ink, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }));
    this.knob.castShadow = true;
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.012, 16, 64), new THREE.MeshPhysicalMaterial({ color: INK.lime, emissive: INK.lime, emissiveIntensity: 0.45, roughness: 0.35 }));
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.ShadowMaterial({ color: new THREE.Color('#2a1280'), opacity: 0.22 }));
    this.ground.position.z = -0.2;
    this.ground.receiveShadow = true;
    this.shifter.add(this.plate.mesh, this.trail.mesh, this.knob, this.ring, this.ground);
    this.shifter.visible = false;
    this.scene.add(this.shifter);
  }

  addPlane(tex: Promise<THREE.Texture>) {
    const p = new Plane(tex);
    this.planes.push(p);
    this.scene.add(p.mesh);
    return p;
  }

  resize(W: number, VH: number) {
    this.W = W; this.VH = VH;
    this.renderer.setSize(W, VH, false);
    this.camera.aspect = W / VH;
    this.camera.position.set(0, 0, (VH / 2) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.camera.near = this.camera.position.z * 0.2;
    this.camera.far = this.camera.position.z * 4;
    this.camera.updateProjectionMatrix();
    this.wall.scale.set(W * 3, VH * 3, 1);
  }

  /** aim the one shadow-casting light at whatever is on screen */
  light(x: number, y: number, z: number, size: number) {
    this.key.target.position.set(x, y, z);
    this.key.position.set(x - 0.42 * 4000, y + 0.62 * 4000, z + 1 * 4000);
    const c = this.key.shadow.camera;
    c.left = -size; c.right = size; c.top = size; c.bottom = -size;
    c.near = 1000; c.far = 9000;
    c.updateProjectionMatrix();
  }

  /**
   * The stage. P runs 0 (the S) .. 4 (the spiral); px places the group, h is its height in px.
   * cursor: slab index under the pointer and how hard it pushes (-1..1), w its weight.
   */
  updateStage(P: number, x: number, y: number, h: number, time: number, dt: number, intro: boolean,
    cur: { y: number; dx: number; w: number }, ease: (t: number) => number) {
    this.stage.position.set(x - this.W / 2, this.VH / 2 - y, 0);
    this.stage.scale.setScalar(h);
    this.wall.position.set(0, this.VH / 2 - y, -h * 0.62);
    this.light(x - this.W / 2, this.VH / 2 - y, 0, Math.max(h * 1.4, 300));

    const k = Math.min(3, Math.floor(P));
    const T = P - k;
    const form = (i: number, out: Bar[]) => {
      const f = this.frames[i];
      if (i === 0) {
        resolve(this.sSpecs.specs, f, 1, N, out);
        // slabs slide sideways: on arrival they come in from both sides, the cursor pushes them
        const ns = this.sSpecs.floaters[0];
        const side = new THREE.Vector3();
        for (let j = 0; j < ns; j++) {
          const s = this.push[j];
          const target = cur.dx * 0.24 * Math.exp(-(((this.sSpecs.specs[j].p[1] - cur.y) / 0.13) ** 2)) * cur.w + Math.sin(time * 0.8 + j * 0.55) * 0.006;
          if (intro) { const kS = 34, c = 2 * Math.sqrt(kS) * 0.62; s.v += (kS * (target - s.x) - c * s.v) * dt; s.x += s.v * dt; }
          side.set(s.x, 0, 0).applyQuaternion(f);
          out[j].p.add(side);
        }
        // the floating pieces bob slowly
        this.sSpecs.floaters.forEach((fi, n) => {
          out[fi].p.y += Math.sin(time * 0.6 + n * 1.7) * 0.025;
          out[fi].q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(time * 0.2 + n, time * 0.3, 0)));
          if (!intro) out[fi].h.multiplyScalar(0);
        });
        return;
      }
      if (i === 1) resolve(browserFormation(), f, 1, N, out);
      if (i === 2) resolve(phoneFormation(), f, 1, N, out);
      if (i === 3) resolve(systemFormation(), f, 1, N, out);
      if (i === 4) resolve(helixFormation(time), f, 1, N, out);
    };
    form(k, this.stateA);
    if (T > 0.0001) {
      form(k + 1, this.stateB);
      morph(this.stateA, this.stateB, T, this.out, ease);
      for (let i = 0; i < N; i++) this.bars.set(i, this.out[i]);
    } else {
      for (let i = 0; i < N; i++) this.bars.set(i, this.stateA[i]);
    }
    this.bars.commit();
  }

  /**
   * The gear shift. g: target point on the gate (plate units), L: lit length of the path.
   * Placed at x,y px with the plate w px wide.
   */
  updateShifter(gx: number, gy: number, L: number, x: number, y: number, w: number, dt: number, tilt: number) {
    this.shifter.position.set(x - this.W / 2, this.VH / 2 - y, 0);
    this.shifter.scale.setScalar(w);
    this.shifter.rotation.set(-tilt, 0, 0);
    this.light(x - this.W / 2, this.VH / 2 - y, 0, w * 0.75);

    // the knob is sprung: it overshoots a little into each gear and settles
    const kS = 150, c = 2 * Math.sqrt(kS) * 0.5;
    this.knobVel.x += (kS * (gx - this.knobPos.x) - c * this.knobVel.x) * dt;
    this.knobVel.y += (kS * (gy - this.knobPos.y) - c * this.knobVel.y) * dt;
    this.knobPos.addScaledVector(this.knobVel, dt);
    const pivot = new THREE.Vector3(0, 0, -0.75);
    const dir = new THREE.Vector3(this.knobPos.x, this.knobPos.y, 0).sub(pivot).normalize();
    const top = pivot.clone().addScaledVector(dir, 1.0);
    const bot = pivot.clone().addScaledVector(dir, 0.7);
    this.knob.position.copy(top);
    this.ring.position.copy(top);
    this.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const shaft = mkBar();
    shaft.p.copy(top).add(bot).multiplyScalar(0.5);
    shaft.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    shaft.h.set(0.017, top.distanceTo(bot) / 2, 0.017);
    shaft.r = 0.017;
    shaft.c.copy(INK.pearl);
    this.plate.set(this.plate.n - 1, shaft);
    this.plate.commit();

    // the lit path along the slot floor
    let left = L;
    for (let i = 1; i < GATE.length; i++) {
      const a = GATE[i - 1], b = GATE[i];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const f = Math.max(0, Math.min(1, left / len));
      left -= len;
      const t = mkBar();
      const ex = a[0] + (b[0] - a[0]) * f, ey = a[1] + (b[1] - a[1]) * f;
      t.p.set((a[0] + ex) / 2, (a[1] + ey) / 2, -0.012);
      const horiz = Math.abs(b[0] - a[0]) > 0.001;
      const half = Math.hypot(ex - a[0], ey - a[1]) / 2;
      t.h.set(horiz ? half + 0.012 : 0.012, horiz ? 0.012 : half + 0.012, 0.01);
      if (f <= 0) t.h.set(0, 0, 0);
      t.r = Math.min(0.01, t.h.x, t.h.y);
      t.c.copy(INK.lime); t.glow = 1.4;
      this.trail.set(i - 1, t);
    }
    this.trail.commit();
  }

  render() { this.renderer.render(this.scene, this.camera); }
  warm() { this.renderer.compile(this.scene, this.camera); }
}

// ---------- work frame behind fluted lenticular glass ----------
const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const frag = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D uMap;
uniform float uReady, uFlip, uHover, uRibs, uR, uTime;
uniform vec2 uMouse, uSize;

vec3 ink(float l) {
  vec3 a = vec3(.066, .031, .157), b = vec3(.357, .176, .961), c = vec3(.95, .93, 1.);
  return l < .52 ? mix(a, b, smoothstep(.0, .52, l)) : mix(b, c, smoothstep(.52, 1., l));
}
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }

void main() {
  vec2 px = (vUv - .5) * uSize;
  float d = box(px, uSize * .5, uR);
  float edge = 1. - smoothstep(-.75, .75, d);
  if (edge <= 0.) discard;

  float rx = vUv.x * uRibs;
  float id = floor(rx);
  float r = fract(rx);

  // cursor lens: the glass shows itself around the pointer
  vec2 m = (vUv - uMouse) * vec2(uSize.x / uSize.y, 1.);
  float lens = uHover * (1. - smoothstep(.08, .46, length(m)));

  // per-rib viewing angle: the flip sweeps from left to right as the frame rises
  float a = uFlip * 1.25 - (id / uRibs - .5) * .9;
  float st = max(1. - smoothstep(.55, 1.05, abs(a)), lens);
  float ha = mix(a, (vUv.x - uMouse.x) * 2.2, lens);

  // inside a rib the lens compresses the print beneath it
  vec2 uv = vUv;
  uv.x += (r - .5) * (-1.1 / uRibs) * st - (r - .5) * (1.4 / uRibs) * lens;
  uv.y += (r - .5) * .006 * st;
  vec3 col = texture2D(uMap, uv).rgb;
  float l = pow(dot(col, vec3(.2126, .7152, .0722)), 1. / 2.2);
  vec3 vio = pow(ink(l), vec3(2.2));

  float w = fwidth(r) * 1.5;
  float showA = smoothstep(-w, w, (.5 + a * .62) - r);   // the violet print sits on the left of each rib
  showA = a > 1.05 ? 1. : a < -1.05 ? 0. : showA;
  vec3 c = mix(col, vio, showA);

  float nx = (r - .5) * 2.;
  float spec = pow(max(0., 1. - abs(nx + ha * .7)), 16.) * .32 * st;
  c = mix(c, c * vec3(.62, .5, 1.), lens * .35);
  c *= 1. - .26 * st * nx * nx;
  c += spec;
  c = mix(vec3(.0103, .0044, .0482), c, uReady);
  gl_FragColor = vec4(c * edge, edge);
  #include <colorspace_fragment>
}`;

export class Plane {
  mesh: THREE.Mesh;
  u: Record<string, THREE.IUniform>;
  constructor(tex: Promise<THREE.Texture>) {
    this.u = {
      uMap: { value: null }, uReady: { value: 0 }, uFlip: { value: 1 }, uHover: { value: 0 },
      uRibs: { value: 64 }, uR: { value: 18 }, uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(.5, .5) }, uSize: { value: new THREE.Vector2(100, 100) },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: false, toneMapped: false });
    mat.premultipliedAlpha = true;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
    tex.then((t) => { this.u.uMap.value = t; });
  }
  set(W: number, VH: number, left: number, top: number, w: number, h: number) {
    this.mesh.position.set(left + w / 2 - W / 2, VH / 2 - (top + h / 2), 0);
    this.mesh.scale.set(w, h, 1);
    (this.u.uSize.value as THREE.Vector2).set(w, h);
    this.u.uRibs.value = Math.max(28, Math.round(w / 15));
  }
}

export function loadTexture(renderer: THREE.WebGLRenderer, url: string) {
  return new Promise<THREE.Texture>((res, rej) => {
    new THREE.TextureLoader().load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      renderer.initTexture(t);
      res(t);
    }, undefined, rej);
  });
}
