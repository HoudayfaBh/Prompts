// Draws the site. One mesh for every solid (its light is baked), a sheet of water that mirrors it,
// the sky, the wordmark far behind the gate, and a few men for scale. Per frame:
//   mirror image -> main picture -> (desktop) depth and light shafts -> film response on screen.
import * as THREE from 'three';
import { build, SUN, GATE } from './forms';
import * as S from './shaders';

export type Assets = { lightA: THREE.Texture; lightB: THREE.Texture; mat: THREE.Texture; nor: THREE.Texture; men: THREE.Texture[] };
export type Man = { kind: number; x: number; z: number; y?: number; yaw?: number; tall?: number; lit?: number };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const depthTarget = (w: number, h: number) => {
  const rt = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
  rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
  return rt;
};

export class View {
  renderer: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(50, 1, 0.5, 9000);
  scene = new THREE.Scene();
  width = 1; height = 1; scale = 1; quality = 1;

  // what the page sets, every frame
  fog = 1; dim = 0; wake = new Float32Array(8); wordShow = 1; fade = 1; exposure = 1; grain = 0.045;
  reveal = 0; swap = 0; centre = new THREE.Vector2(0.6, 0.5); window = new THREE.Vector4(0, 0, 1, 1);
  shafts = 1; veil = 0; paper = 0; push = 0; lean = new THREE.Vector2();
  /** fov: of the whole screen, top to bottom. sx, sy: how far the view axis sits from the middle of the screen, in half-screens. */
  lens = { fov: 50, sx: 0, sy: 0, near: 0.5, far: 12000 };

  private shared = { uFog: { value: 1 }, uTime: { value: 0 }, uEye: { value: V() }, uVeil: { value: 0 } };
  private world: THREE.Mesh; private water: THREE.Mesh; private sky: THREE.Mesh; private word: THREE.Mesh; private men: THREE.Mesh[] = [];
  private concrete: THREE.ShaderMaterial; private concreteMirror: THREE.ShaderMaterial;
  private depthMat = new THREE.ShaderMaterial({ vertexShader: S.depthVert, fragmentShader: S.depthFrag, side: THREE.DoubleSide, colorWrite: false });
  private sceneRT!: THREE.WebGLRenderTarget; private mirrorRT!: THREE.WebGLRenderTarget; private depthRT!: THREE.WebGLRenderTarget; private airRT!: THREE.WebGLRenderTarget;
  private shadowFar: THREE.WebGLRenderTarget; private shadowNear: THREE.WebGLRenderTarget | null = null;
  private sunCam = new THREE.OrthographicCamera(); private nearCam = new THREE.OrthographicCamera();
  private farM = new THREE.Matrix4(); private nearM = new THREE.Matrix4(); private nearAt = V(1e9, 0, 0);
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private quadScene = new THREE.Scene(); private quadCam = new THREE.Camera();
  private shaftMat: THREE.ShaderMaterial; private finalMat: THREE.ShaderMaterial;
  private unproject = new THREE.Matrix4();
  private blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);

  constructor(canvas: HTMLCanvasElement, a: Assets, public lite: boolean) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    r.autoClear = false;
    this.blank.needsUpdate = true;
    const { geometry } = build(4096);
    const sh = this.shared;

    const concrete = (mirror: boolean) => new THREE.ShaderMaterial({
      uniforms: { ...sh, uLightA: { value: a.lightA }, uLightB: { value: a.lightB }, uMat: { value: a.mat }, uNor: { value: a.nor }, uMirror: { value: mirror ? 1 : 0 }, uShare: { value: 1 }, uDim: { value: 0 }, uWake: { value: this.wake } },
      vertexShader: S.concreteVert, fragmentShader: S.concreteFrag, side: mirror ? THREE.BackSide : THREE.FrontSide,
    });
    this.concrete = concrete(false); this.concreteMirror = concrete(true);
    this.world = new THREE.Mesh(geometry, this.concrete);

    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { ...sh, uUnproject: { value: this.unproject }, uMirror: { value: 0 } }, vertexShader: S.skyVert, fragmentShader: S.skyFrag, depthTest: false, depthWrite: false,
    }));
    this.sky.renderOrder = -10;

    this.water = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { ...sh, uMirrorTex: { value: null }, uShadow: { value: null }, uShadowM: { value: this.farM }, uRes: { value: new THREE.Vector2() }, uShare: { value: 1 }, uDim: { value: 0 }, uPaper: { value: 0 } },
      vertexShader: S.waterVert, fragmentShader: S.waterFrag, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
    }));
    this.water.scale.set(24000, 1, 24000); this.water.position.set(0, 0, -200);

    this.word = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { ...sh, uWord: { value: this.blank }, uShow: { value: 1 }, uGateZ: { value: GATE.d / 2 }, uTone: { value: V(0.105, 0.112, 0.128) }, uMirror: { value: 0 }, uShare: { value: 1 } },
      vertexShader: S.wordVert, fragmentShader: S.wordFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.word.visible = false;

    for (const m of [this.world, this.sky, this.water, this.word]) { m.frustumCulled = false; this.scene.add(m); }

    // The sun's own view of the whole site, drawn once; and (desktop) a sharper one that follows you, for the shafts.
    const size = lite ? 2048 : 4096;
    this.shadowFar = depthTarget(size, size);
    this.fitSun(this.sunCam, V(8, 0, -400), 800);
    this.farM.multiplyMatrices(this.sunCam.projectionMatrix, this.sunCam.matrixWorldInverse);
    this.drawDepth(this.shadowFar, this.sunCam);
    (this.water.material as THREE.ShaderMaterial).uniforms.uShadow.value = this.shadowFar.depthTexture;
    if (!lite) this.shadowNear = depthTarget(2048, 2048);

    this.quad.frustumCulled = false; this.quadScene.add(this.quad);
    this.shaftMat = new THREE.ShaderMaterial({
      uniforms: { ...sh, uDepth: { value: null }, uShadow: { value: this.shadowFar.depthTexture }, uNear: { value: this.shadowNear?.depthTexture ?? null }, uUnproject: { value: this.unproject }, uShadowM: { value: this.farM }, uNearM: { value: this.nearM }, uRes: { value: new THREE.Vector2() } },
      vertexShader: S.quadVert, fragmentShader: S.shaftFrag, depthTest: false, depthWrite: false,
    });
    this.finalMat = new THREE.ShaderMaterial({
      uniforms: {
        uScene: { value: null }, uAir: { value: null }, uPhoto: { value: this.blank }, uPhotoB: { value: this.blank }, uRes: { value: new THREE.Vector2() }, uAirRes: { value: new THREE.Vector2() },
        uCentre: { value: this.centre }, uWindow: { value: this.window }, uTime: sh.uTime, uShafts: { value: 0 }, uReveal: { value: 0 }, uSwap: { value: 0 }, uExposure: { value: 1 }, uGrain: { value: 0.04 }, uFade: { value: 1 }, uPush: { value: 0 }, uLean: { value: this.lean },
      },
      vertexShader: S.quadVert, fragmentShader: S.finalFrag, depthTest: false, depthWrite: false,
    });
  }

  private fitSun(cam: THREE.OrthographicCamera, centre: THREE.Vector3, radius: number) {
    cam.left = cam.bottom = -radius; cam.right = cam.top = radius; cam.near = 1; cam.far = radius * 2 + 2400;
    cam.position.copy(centre).addScaledVector(SUN, radius + 1200); cam.up.set(0, 1, 0); cam.lookAt(centre);
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  }
  private drawDepth(rt: THREE.WebGLRenderTarget, cam: THREE.Camera) {
    const r = this.renderer, hidden = [this.sky, this.water, this.word, ...this.men].map((m) => [m, m.visible] as const);
    for (const [m] of hidden) m.visible = false;
    this.scene.overrideMaterial = this.depthMat;
    r.setRenderTarget(rt); r.clear(); r.render(this.scene, cam);
    this.scene.overrideMaterial = null;
    for (const [m, v] of hidden) m.visible = v;
  }

  project() {
    const { fov, sx, sy, near, far } = this.lens, cam = this.camera;
    const h = near * Math.tan((fov * Math.PI) / 360), w = (h * this.width) / this.height;
    cam.projectionMatrix.makePerspective((sx - 1) * w, (sx + 1) * w, (sy + 1) * h, (sy - 1) * h, near, far);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }

  /** The wordmark: a sheet of letters (red channel), placed by a matrix so that it can face the camera of the opening. */
  setWord(tex: THREE.Texture, m: THREE.Matrix4) {
    (this.word.material as THREE.ShaderMaterial).uniforms.uWord.value = tex;
    this.word.matrixAutoUpdate = false; this.word.matrix.copy(m); this.word.matrixWorldNeedsUpdate = true; this.word.visible = true;
  }
  setMen(list: Man[], textures: THREE.Texture[], aspects: number[]) {
    for (const m of list) {
      const tall = m.tall ?? 1.8;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(tall * aspects[m.kind], tall).translate(0, tall / 2, 0), new THREE.ShaderMaterial({
        uniforms: { ...this.shared, uMan: { value: textures[m.kind] }, uShare: { value: 1 }, uLit: { value: m.lit ?? 0 }, uMirror: { value: 0 } },
        vertexShader: S.manVert, fragmentShader: S.manFrag, side: THREE.DoubleSide,
      }));
      mesh.position.set(m.x, m.y ?? 0.14, m.z); mesh.rotation.y = m.yaw ?? 0;
      this.men.push(mesh); this.scene.add(mesh);
    }
  }
  setPhotos(a: THREE.Texture | null, b: THREE.Texture | null = null) {
    this.finalMat.uniforms.uPhoto.value = a ?? this.blank; this.finalMat.uniforms.uPhotoB.value = b ?? a ?? this.blank;
  }
  showMen(on: boolean) { for (const m of this.men) m.visible = on; }

  resize(w: number, h: number, dpr: number) {
    this.scale = Math.min(dpr, this.lite ? 1.5 : 1.5) * this.quality;
    const W = Math.round(w * this.scale), H = Math.round(h * this.scale);
    if (W === this.width && H === this.height) return;
    this.width = W; this.height = H;
    this.renderer.setSize(W, H, false);
    this.camera.aspect = W / H;
    for (const rt of [this.sceneRT, this.mirrorRT, this.depthRT, this.airRT]) rt?.dispose();
    const half = this.lite ? 0.4 : 0.5, hw = Math.round(W * half), hh = Math.round(H * half);
    this.sceneRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.lite ? 0 : 4, depthBuffer: true });
    this.mirrorRT = new THREE.WebGLRenderTarget(hw, hh, { type: THREE.HalfFloatType, depthBuffer: true });
    if (!this.lite) {
      this.depthRT = depthTarget(hw, hh);
      this.airRT = new THREE.WebGLRenderTarget(hw, hh, { type: THREE.HalfFloatType, depthBuffer: false });
    }
    (this.water.material as THREE.ShaderMaterial).uniforms.uRes.value.set(W, H);
    this.finalMat.uniforms.uRes.value.set(W, H); this.finalMat.uniforms.uAirRes.value.set(hw, hh);
  }

  render(time: number) {
    const r = this.renderer, cam = this.camera, sh = this.shared;
    cam.updateMatrixWorld(); this.project();
    this.unproject.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    sh.uTime.value = time; sh.uFog.value = this.fog; sh.uVeil.value = this.veil;
    const useShafts = !this.lite && this.shafts > 0.01 && this.fog > 0.02;
    const set = (m: THREE.Mesh, k: string, v: number) => { (m.material as THREE.ShaderMaterial).uniforms[k].value = v; };

    // 1 the mirror image: the same scene, upside down, seen from under the water
    this.water.visible = false;
    this.world.material = this.concreteMirror;
    for (const m of [this.sky, this.word, ...this.men]) set(m, 'uMirror', 1);
    set(this.word, 'uShow', this.wordShow); set(this.word, 'uShare', 1); set(this.water, 'uPaper', this.paper);
    this.concreteMirror.uniforms.uDim.value = this.dim;
    sh.uEye.value.set(cam.position.x, -cam.position.y, cam.position.z);
    r.setRenderTarget(this.mirrorRT); r.clear(); r.render(this.scene, cam);

    // 2 the picture
    this.water.visible = true;
    this.world.material = this.concrete;
    for (const m of [this.sky, this.word, ...this.men]) set(m, 'uMirror', 0);
    const share = useShafts ? 0 : 1;
    this.concrete.uniforms.uShare.value = share; this.concrete.uniforms.uDim.value = this.dim;
    set(this.water, 'uShare', share); set(this.water, 'uDim', this.dim); set(this.word, 'uShare', share);
    for (const m of this.men) set(m, 'uShare', share);
    (this.water.material as THREE.ShaderMaterial).uniforms.uMirrorTex.value = this.mirrorRT.texture;
    sh.uEye.value.copy(cam.position);
    r.setRenderTarget(this.sceneRT); r.clear(); r.render(this.scene, cam);

    // 3 shafts
    if (useShafts) {
      const focus = V(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(45).add(cam.position);
      focus.set(Math.round(focus.x / 10) * 10, 0, Math.round(focus.z / 10) * 10);
      if (focus.distanceToSquared(this.nearAt) > 1) {
        this.nearAt.copy(focus);
        this.fitSun(this.nearCam, focus, 110);
        this.nearM.multiplyMatrices(this.nearCam.projectionMatrix, this.nearCam.matrixWorldInverse);
        this.drawDepth(this.shadowNear!, this.nearCam);
      }
      this.drawDepth(this.depthRT, cam);
      this.shaftMat.uniforms.uDepth.value = this.depthRT.depthTexture;
      this.quad.material = this.shaftMat;
      r.setRenderTarget(this.airRT); r.render(this.quadScene, this.quadCam);
    }

    // 4 the frame
    const f = this.finalMat.uniforms;
    f.uScene.value = this.sceneRT.texture; f.uAir.value = useShafts ? this.airRT.texture : this.blank; f.uShafts.value = useShafts ? this.shafts : 0;
    f.uReveal.value = this.reveal; f.uSwap.value = this.swap; f.uExposure.value = this.exposure; f.uGrain.value = this.grain; f.uFade.value = this.fade; f.uPush.value = this.push;
    this.quad.material = this.finalMat;
    r.setRenderTarget(null); r.render(this.quadScene, this.quadCam);
  }
}
