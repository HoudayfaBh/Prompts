import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { fullVert, worldFrag, figVert, figFrag, washFrag, moteVert, moteFrag } from './glsl';

const grey = (t: THREE.Texture, mips = true) => {
  t.colorSpace = THREE.NoColorSpace;
  t.flipY = false; // every shader reads rows top-down
  t.needsUpdate = true;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = mips;
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.anisotropy = 4;
  return t;
};

/** Everything that is drawn: the two worlds, the figure, the motes and the ink in water under the hand. */
export class Stage {
  r: THREE.WebGLRenderer;
  W = 1; H = 1; dpr = 1;
  world: THREE.ShaderMaterial;
  fig: THREE.ShaderMaterial;
  motes: THREE.ShaderMaterial;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private figMesh: THREE.Mesh;
  private washA?: THREE.WebGLRenderTarget;
  private washB?: THREE.WebGLRenderTarget;
  private washMat?: THREE.ShaderMaterial;
  private washScene = new THREE.Scene();
  // him: a real model, lit in a studio and drawn into his own target, then printed onto the painting
  figCam = new THREE.PerspectiveCamera(18, 1, 0.05, 30);
  private figScene = new THREE.Scene();
  private figRT?: THREE.WebGLRenderTarget;
  private model?: THREE.Mesh;
  wordCanvas = document.createElement('canvas');
  wordTex: THREE.CanvasTexture;

  constructor(canvas: HTMLCanvasElement, private lite: boolean) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.r.autoClear = false;
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace; // the shaders already speak in display colours
    const zero = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    zero.needsUpdate = true;

    this.r.shadowMap.enabled = !lite;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.shadowMap.autoUpdate = false; // the statue and the studio lights never move: draw the shadow map once
    this.wordTex = new THREE.CanvasTexture(this.wordCanvas);
    this.wordTex.colorSpace = THREE.NoColorSpace;
    this.wordTex.flipY = false;
    this.wordTex.generateMipmaps = false; this.wordTex.minFilter = THREE.LinearFilter;

    const common = {
      uView: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uTime: { value: 0 },
      uCutA: { value: new THREE.Vector2() }, uCutB: { value: new THREE.Vector2() }, uCut: { value: new THREE.Vector2() },
    };
    this.world = new THREE.ShaderMaterial({
      vertexShader: fullVert, fragmentShader: worldFrag, depthTest: false, depthWrite: false,
      uniforms: {
        ...common,
        uWash: { value: zero }, uWashOn: { value: 0 },
        uPaper: { value: zero }, uFar: { value: zero }, uNear: { value: zero }, uKanji: { value: zero }, uEnso: { value: zero },
        uWord: { value: this.wordTex },
        uOrbit: { value: 0 }, uCam: { value: new THREE.Vector3(1, 0, 0) },
        uK0: { value: new THREE.Vector4() }, uK1: { value: new THREE.Vector4() }, uKs: { value: new THREE.Vector4() },
        uEnsoP: { value: new THREE.Vector4() },
        uWordDay: { value: new THREE.Vector4() }, uWordDusk: { value: new THREE.Vector4() },
        uSunX: { value: 0 },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.world);
    quad.frustumCulled = false; quad.renderOrder = 0;
    this.scene.add(quad);

    // motes on a cylinder round him, drawn twice: behind him, then in front
    const N = lite ? 90 : 320;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3), mote = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const r = 0.7 + Math.pow(Math.random(), 0.7) * 2.6;
      mote.set([r, Math.random() * Math.PI * 2, Math.random() * 3.2 - 1.6, Math.random()], i * 4);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aMote', new THREE.BufferAttribute(mote, 4));
    this.motes = new THREE.ShaderMaterial({
      vertexShader: moteVert, fragmentShader: moteFrag, transparent: true, depthTest: false, depthWrite: false,
      uniforms: {
        uView: common.uView, uDpr: common.uDpr, uTime: common.uTime,
        uOrbit: { value: 0 }, uSide: { value: 1 }, uCenter: { value: new THREE.Vector3() }, uDusk: { value: 0 },
      },
    });
    const back = new THREE.Points(g, this.motes);
    back.frustumCulled = false; back.renderOrder = 1;
    back.onBeforeRender = () => { this.motes.uniforms.uSide.value = 1; };
    this.scene.add(back);

    this.fig = new THREE.ShaderMaterial({
      vertexShader: figVert, fragmentShader: figFrag, transparent: true, depthTest: false, depthWrite: false,
      uniforms: {
        ...common,
        uView: common.uView,
        uRect: { value: new THREE.Vector4() },
        uA: { value: zero }, uFoot: { value: new THREE.Vector2(-1, 0) },
        uTexel: { value: new THREE.Vector2(1 / 900, 1 / 1080) },
        uInkAll: { value: -1 }, uInkHold: { value: 0 }, uSun: { value: 0 },
      },
    });
    // the figure quad is in 0..1; the vertex shader places it
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3));
    fg.setIndex([0, 2, 1, 1, 2, 3]);
    this.figMesh = new THREE.Mesh(fg, this.fig);
    this.figMesh.frustumCulled = false; this.figMesh.renderOrder = 2; this.figMesh.visible = false;
    this.scene.add(this.figMesh);

    const front = new THREE.Points(g, this.motes);
    front.frustumCulled = false; front.renderOrder = 3;
    front.onBeforeRender = () => { this.motes.uniforms.uSide.value = -1; };
    this.scene.add(front);

    if (!lite) {
      this.washMat = new THREE.ShaderMaterial({
        vertexShader: fullVert, fragmentShader: washFrag, depthTest: false, depthWrite: false,
        uniforms: {
          uPrev: { value: zero }, uSize: { value: new THREE.Vector2() }, uScale: { value: 1 },
          uM0: { value: new THREE.Vector2(-999, -999) }, uM1: { value: new THREE.Vector2(-999, -999) },
          uVel: { value: new THREE.Vector2() }, uStrength: { value: 0 }, uDt: { value: 1 / 60 },
        },
      });
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.washMat);
      q.frustumCulled = false;
      this.washScene.add(q);
    }
  }

  async load(base: string) {
    const L = new THREE.TextureLoader();
    const get = (f: string, mips = true) => L.loadAsync(base + f).then((t) => grey(t, mips));
    const [paper, far, near, kanji, enso] = await Promise.all([
      get('paper.jpg'), get('far.jpg'), get('near.jpg'), get('kanji.jpg'), get('enso.jpg'),
    ]);
    paper.wrapT = THREE.RepeatWrapping;
    kanji.wrapS = THREE.ClampToEdgeWrapping; enso.wrapS = THREE.ClampToEdgeWrapping;
    const u = this.world.uniforms;
    u.uPaper.value = paper; u.uFar.value = far; u.uNear.value = near; u.uKanji.value = kanji; u.uEnso.value = enso;
    for (const t of [paper, far, near, kanji, enso]) this.r.initTexture(t);
  }

  resize(W: number, H: number) {
    this.W = W; this.H = H;
    // full density on desktops: a 1.6x canvas stretched to a 2x screen softens him and the paper
    this.dpr = Math.min(devicePixelRatio || 1, this.lite ? 1.5 : 2);
    this.r.setPixelRatio(this.dpr);
    this.r.setSize(W, H, false);
    this.world.uniforms.uView.value.set(W, H);
    this.world.uniforms.uDpr.value = this.dpr;
    const rw = Math.round(W * this.dpr), rh = Math.round(H * this.dpr);
    this.figRT?.dispose();
    this.figRT = new THREE.WebGLRenderTarget(rw, rh, {
      samples: this.lite ? 0 : 4, type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true,
      generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
    this.fig.uniforms.uA.value = this.figRT.texture;
    this.fig.uniforms.uTexel.value.set(1 / rw, 1 / rh);
    this.fig.uniforms.uRect.value.set(0, 0, W, H);
    this.figCam.aspect = W / H;
    if (this.washMat) {
      // a quarter of the css size: soft by nature and cheap
      const sc = 0.25, tw = Math.max(2, Math.round(W * sc)), th = Math.max(2, Math.round(H * sc));
      const mk = () => new THREE.WebGLRenderTarget(tw, th, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      this.washA?.dispose(); this.washB?.dispose();
      this.washA = mk(); this.washB = mk();
      for (const t of [this.washA, this.washB]) { this.r.setRenderTarget(t); this.r.setClearColor(0x000000, 1); this.r.clear(); }
      this.r.setRenderTarget(null);
      this.washMat.uniforms.uSize.value.set(tw, th);
      this.washMat.uniforms.uScale.value = sc;
      this.world.uniforms.uWashOn.value = 0;
    }
  }

  /** Draw the wordmark into its texture (white on transparent), exactly `w` css px wide.
   *  `font` has a `$` where the size goes. Returns the ink height in css px. */
  drawWord(font: string, text: string, w: number, tracking = 0) {
    const c = this.wordCanvas, d = Math.min(this.dpr, 2);
    const g = c.getContext('2d')!;
    const measure = (size: number) => {
      g.font = font.replace('$', String(size));
      (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${tracking * size}px`;
      return g.measureText(text);
    };
    let m = measure(100);
    const size = 100 * (w * d) / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft);
    m = measure(size);
    const ink = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    c.width = Math.round(w * d); c.height = Math.ceil(ink + 2);
    m = measure(size); // resizing the canvas resets the context
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff';
    g.textBaseline = 'alphabetic';
    g.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent + 1);
    this.wordTex.needsUpdate = true;
    return c.height / d;
  }

  /** Put him in the studio: geometry from model.ts, textures from Tripo. */
  setModel(g: THREE.BufferGeometry, color: THREE.Texture, normal: THREE.Texture, rough: THREE.Texture) {
    color.colorSpace = THREE.SRGBColorSpace;
    for (const t of [color, normal, rough]) { t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; }
    const mat = new THREE.MeshStandardMaterial({
      map: color, normalMap: normal, normalScale: new THREE.Vector2(1, 1), roughnessMap: rough,
      roughness: 0.92, metalness: 0.0, envMapIntensity: 0.4,
    });
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = !this.lite;
    this.model = m;
    const sc = this.figScene;
    sc.add(m);
    // a quiet studio: warm soft key high on his right, cooler fill, two kickers behind, a white room for the lacquer to reflect
    const pm = new THREE.PMREMGenerator(this.r);
    sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    sc.add(new THREE.HemisphereLight(0xf3e9d6, 0x1c1c17, 0.32));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.1);
    key.position.set(-1.6, 2.6, 2.2); key.target.position.set(0, 0.5, 0);
    sc.add(key, key.target);
    if (!this.lite) {
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      const sh = key.shadow.camera as THREE.OrthographicCamera;
      sh.left = -0.6; sh.right = 0.6; sh.top = 0.7; sh.bottom = -0.7; sh.near = 0.5; sh.far = 6;
      key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 3;
    }
    const fill = new THREE.DirectionalLight(0xd9e0e6, 0.3); fill.position.set(2.2, 1.0, 1.4); sc.add(fill);
    const k1 = new THREE.DirectionalLight(0xfff4e4, 1.3); k1.position.set(1.8, 1.8, -2.2); sc.add(k1);
    const k2 = new THREE.DirectionalLight(0xfff4e4, 0.9); k2.position.set(-2.2, 1.2, -1.6); sc.add(k2);
    this.r.shadowMap.needsUpdate = true;
    this.figMesh.visible = true;
  }

  /** Where a point on him (model units, he is 1 tall) lands on screen, css px. */
  project(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, z).project(this.figCam);
    return { x: (v.x * 0.5 + 0.5) * this.W, y: (0.5 - v.y * 0.5) * this.H };
  }

  /** Step the ink-in-water field: m0 -> m1 is this frame's hand movement (css px). */
  wash(m0: { x: number; y: number }, m1: { x: number; y: number }, vel: { x: number; y: number }, strength: number, dt: number) {
    if (!this.washMat || !this.washA || !this.washB) return;
    const u = this.washMat.uniforms;
    u.uPrev.value = this.washA.texture;
    u.uM0.value.set(m0.x, m0.y); u.uM1.value.set(m1.x, m1.y);
    u.uVel.value.set(vel.x, vel.y);
    u.uStrength.value = strength; u.uDt.value = Math.max(1 / 240, dt);
    this.r.setRenderTarget(this.washB);
    this.r.render(this.washScene, this.cam);
    this.r.setRenderTarget(null);
    const t = this.washA; this.washA = this.washB; this.washB = t;
    this.world.uniforms.uWash.value = this.washA.texture;
    this.world.uniforms.uWashOn.value = 1;
  }

  render() {
    if (this.model && this.figRT) {
      this.r.setRenderTarget(this.figRT);
      this.r.setClearColor(0x000000, 0);
      this.r.clear(true, true, false);
      this.r.render(this.figScene, this.figCam);
    }
    this.r.setRenderTarget(null);
    this.r.render(this.scene, this.cam);
  }

  /** Compile and upload everything before the page is shown. */
  warm() { this.r.compile(this.scene, this.cam); this.r.compile(this.figScene, this.figCam); }
}
