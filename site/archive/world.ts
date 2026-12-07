// THE ARCHIVE, drawn: stone and bronze, every panel in its niche, the sun through the roof, the floor's reflection and the air.
import * as THREE from 'three';
import { build, trace, CELLS, SHELLS, PW, PH, PITCH, SLAB_T, SLAB_IN, SUN_AZ, SUN_EL, SUN_COL, SKY_HOR, SKY_ZEN, DRUM, ROOF_Y, SLOTS, type Cell } from './forms';
import * as G from './shaders';

const RAD = Math.PI / 180;
export const THUMB_W = 384, THUMB_H = 240;

export interface Loose { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; u: Record<string, THREE.IUniform> }
export interface Look { exposure: number; bloom: number; blur: number; vignette: number; dim: number; focus: number; dof: number; focusZ: number }

export class World {
  renderer: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(42, 1, 0.5, 1400);
  scene = new THREE.Scene();
  look: Look = { exposure: 0.9, bloom: 0.12, blur: 0, vignette: 0.34, dim: 1, focus: 0, dof: 0, focusZ: 22 };
  sun = new THREE.Vector3();
  /** Two panels that can leave the wall: one coming out to meet you while the last goes home. */
  loose: Loose[] = [];
  ready = 0;                       // 0..1, pictures fading on to the glass
  lite: boolean;
  scale = 1;                       // drawing scale against CSS pixels

  private U: Record<string, THREE.IUniform>;
  private arch: THREE.Mesh; private archMat: THREE.ShaderMaterial;
  private slabs: THREE.InstancedMesh; private slabMat: THREE.ShaderMaterial;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private men?: THREE.Mesh; private menShade?: THREE.Mesh; private menMat?: THREE.ShaderMaterial; private menShadeMat?: THREE.ShaderMaterial;
  private push: Float32Array; private hide: Float32Array; private layer: Float32Array; private amb: Float32Array; private lit: Float32Array; private litAttr: THREE.InstancedBufferAttribute;
  private pushAttr: THREE.InstancedBufferAttribute; private hideAttr: THREE.InstancedBufferAttribute; private layerAttr: THREE.InstancedBufferAttribute;
  private arr: THREE.DataArrayTexture; private arrData: Uint8Array;
  private pending: number[] = [];
  private scratch: HTMLCanvasElement; private sctx: CanvasRenderingContext2D;

  private rtMain!: THREE.WebGLRenderTarget; private rtMirror!: THREE.WebGLRenderTarget; private rtMirA!: THREE.WebGLRenderTarget; private rtMirB!: THREE.WebGLRenderTarget;
  private rtShaft!: THREE.WebGLRenderTarget; private rtShaftB!: THREE.WebGLRenderTarget; private rtHalf!: THREE.WebGLRenderTarget; private rtHalfB!: THREE.WebGLRenderTarget;
  private rtBright!: THREE.WebGLRenderTarget; private rtBloomA!: THREE.WebGLRenderTarget; private rtBloomA2!: THREE.WebGLRenderTarget; private rtBloomB!: THREE.WebGLRenderTarget; private rtBloomB2!: THREE.WebGLRenderTarget;
  private rtShadow: THREE.WebGLRenderTarget; private shadowCam = new THREE.OrthographicCamera();
  private shadowDirty = true;
  private quad: THREE.Mesh; private quadScene = new THREE.Scene(); private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private shaftMat: THREE.ShaderMaterial; private blurMat: THREE.ShaderMaterial; private brightMat: THREE.ShaderMaterial; private finalMat: THREE.ShaderMaterial;
  private depthMat: THREE.ShaderMaterial;
  private invVP = new THREE.Matrix4();

  constructor(canvas: HTMLCanvasElement, opts: { lite: boolean; layers: number; stone: THREE.Texture; stoneAvg: THREE.Vector3; marks: THREE.Texture; markAt: THREE.Vector4[] }) {
    this.lite = opts.lite;
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    renderer.autoClear = false;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setPixelRatio(1);

    const SM = opts.lite ? 2048 : 4096;
    this.rtShadow = new THREE.WebGLRenderTarget(SM, SM, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const dt = this.rtShadow.depthTexture = new THREE.DepthTexture(SM, SM, THREE.UnsignedIntType);
    dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;

    // the pictures: one texture with a layer for each still
    const tw = opts.lite ? THUMB_W / 2 : THUMB_W, th = opts.lite ? THUMB_H / 2 : THUMB_H;
    this.arrData = new Uint8Array(tw * th * 4 * opts.layers).fill(80);
    const arr = this.arr = new THREE.DataArrayTexture(this.arrData, tw, th, opts.layers);
    arr.format = THREE.RGBAFormat; arr.type = THREE.UnsignedByteType; arr.colorSpace = THREE.NoColorSpace;
    arr.minFilter = THREE.LinearMipmapLinearFilter; arr.magFilter = THREE.LinearFilter; arr.generateMipmaps = true;
    arr.anisotropy = opts.lite ? 2 : 8; arr.needsUpdate = true;
    this.scratch = document.createElement('canvas'); this.scratch.width = tw; this.scratch.height = th;
    this.sctx = this.scratch.getContext('2d', { willReadFrequently: true })!;

    const U = this.U = {
      uSun: { value: this.sun }, uSunCol: { value: new THREE.Vector3(...SUN_COL) },
      uSkyZen: { value: new THREE.Vector3(...SKY_ZEN) }, uSkyHor: { value: new THREE.Vector3(...SKY_HOR) },
      uShadowMat: { value: new THREE.Matrix4() }, uShadow: { value: dt }, uShadowD: { value: this.rtShadow.texture }, uShadowPx: { value: new THREE.Vector2(1 / SM, 1) },
      uMirror: { value: 1 }, uTime: { value: 0 }, uFocus: { value: 0 }, uSkyGain: { value: 1.45 }, uGI: { value: 1.25 }, uPanel: { value: 0.62 },
      uEnv: { value: new THREE.Vector3(0.2, 0.165, 0.125) }, uHaze: { value: new THREE.Vector3(0.36, 0.3, 0.225) },
      uSunH: { value: new THREE.Vector2(1, 0) }, uDrumC: { value: new THREE.Vector2(DRUM.cx, DRUM.cz) },
      uFog: { value: new THREE.Vector4(0.0011, 0.004, 0.45, 0.9) },
      uSlabC: { value: new THREE.Vector3() }, uSlabX: { value: new THREE.Vector3(1, 0, 0) }, uSlabY: { value: new THREE.Vector3(0, 1, 0) }, uSlabN: { value: new THREE.Vector3(0, 0, 1) }, uSlabOn: { value: 0 },
    };

    // the cuts through the roof, for the picture and for the roof's shadow
    const cuts = {
      uSlotC: { value: SLOTS.map((c) => new THREE.Vector4(c.cx, c.cz, c.r0, c.r1)) }, uSlotA: { value: SLOTS.map((c) => new THREE.Vector4(c.a0 * RAD, c.a1 * RAD, 0, 0)) },
    };

    // ---- stone, bronze, floor, drum and roof
    const m = build();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
    geo.setAttribute('aLocal', new THREE.BufferAttribute(m.local, 4));
    geo.setAttribute('aRecess', new THREE.BufferAttribute(m.recess, 3));
    geo.setAttribute('aFace', new THREE.BufferAttribute(m.giN, 3));
    const gi = new Float32Array(m.position.length);
    for (let i = 0; i < gi.length; i += 3) { const up = m.normal[i + 1] * 0.5 + 0.5; gi[i] = 0.5 + 0.5 * up; gi[i + 1] = 0.5 + 0.5 * up; gi[i + 2] = 0.5 + 0.55 * up; }
    geo.setAttribute('aGI', new THREE.BufferAttribute(gi, 3));
    geo.setIndex(new THREE.BufferAttribute(m.index, 1));
    this.archMat = new THREE.ShaderMaterial({
      vertexShader: G.ARCH_VERT, fragmentShader: G.ARCH_FRAG,
      uniforms: {
        ...U, ...cuts, uCut: { value: 0.02 }, uStone: { value: opts.stone }, uStoneAvg: { value: opts.stoneAvg }, uMirrorTex: { value: null }, uMirrorBlur: { value: null }, uRes: { value: new THREE.Vector2(2, 2) },
        uMarks: { value: opts.marks }, uMarkAt: { value: opts.markAt }, uHot: { value: [new THREE.Vector4(-1, 0, 0, 0), new THREE.Vector4(-1, 0, 0, 0)] }, uHotK: { value: [0, 0] },
        uShellA: { value: SHELLS.map((s) => new THREE.Vector4(s.cx, s.cz, s.R, s.T)) }, uShellB: { value: SHELLS.map((s) => new THREE.Vector4(s.a0 * RAD, s.a1 * RAD, s.H, s.tanL)) },
        uShellC: { value: SHELLS.map((s) => new THREE.Vector4(s.da * RAD * s.R, s.slant, 0, 0)) },
      },
    });
    this.archMat.alphaToCoverage = !opts.lite;                 // the edges of the roof's cuts are softened by the multisampling
    this.arch = new THREE.Mesh(geo, this.archMat); this.arch.frustumCulled = false;

    // ---- the panels
    const box = new THREE.BoxGeometry(PW, PH, SLAB_T);
    const n = CELLS.length;
    this.push = new Float32Array(n); this.hide = new Float32Array(n); this.layer = new Float32Array(n); this.amb = new Float32Array(n * 3).fill(0.8); this.lit = new Float32Array(n).fill(1);
    const ig = new THREE.InstancedBufferGeometry().copy(box as unknown as THREE.InstancedBufferGeometry);
    ig.instanceCount = n;
    ig.setAttribute('aPush', this.pushAttr = new THREE.InstancedBufferAttribute(this.push, 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute);
    ig.setAttribute('aHide', this.hideAttr = new THREE.InstancedBufferAttribute(this.hide, 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute);
    ig.setAttribute('aLit', this.litAttr = new THREE.InstancedBufferAttribute(this.lit, 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute);
    ig.setAttribute('aLayer', this.layerAttr = new THREE.InstancedBufferAttribute(this.layer, 1));
    ig.setAttribute('aAmb', new THREE.InstancedBufferAttribute(this.amb, 3));
    this.slabMat = new THREE.ShaderMaterial({ vertexShader: G.SLAB_VERT, fragmentShader: G.SLAB_FRAG, uniforms: { ...U, uArr: { value: arr }, uDim: { value: 1 }, uReady: { value: 0 } } });
    this.slabs = new THREE.InstancedMesh(ig, this.slabMat, n); this.slabs.frustumCulled = false;
    const mat = new THREE.Matrix4();
    for (const c of CELLS) { World.cellMatrix(c, mat); this.slabs.setMatrixAt(c.id, mat); }
    this.slabs.instanceMatrix.needsUpdate = true;

    // ---- the panels that come out
    const grey = new THREE.DataTexture(new Uint8Array([84, 74, 64, 255]), 1, 1); grey.needsUpdate = true;
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: G.HERO_VERT, fragmentShader: G.HERO_FRAG,
        uniforms: { ...U, uArr: { value: arr }, uMap: { value: grey }, uLayer: { value: 0 }, uMix: { value: 0 }, uGlow: { value: 1 }, uDim: { value: 1 }, uSheen: { value: 0 }, uAmb: { value: new THREE.Vector3(0.8, 0.8, 0.8) }, uPointer: { value: new THREE.Vector2(0.5, 0.5) } },
      });
      const mesh = new THREE.Mesh(box, mat); mesh.visible = false; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
      this.loose.push({ mesh, mat, u: mat.uniforms });
    }

    // ---- sky
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.skyMat = new THREE.ShaderMaterial({ vertexShader: G.SKY_VERT, fragmentShader: G.SKY_FRAG, uniforms: { ...U, uInvVP: { value: this.invVP } }, depthTest: false, depthWrite: false });
    this.sky = new THREE.Mesh(tri, this.skyMat); this.sky.frustumCulled = false; this.sky.renderOrder = -10;

    this.scene.add(this.sky, this.arch, this.slabs, this.loose[0].mesh, this.loose[1].mesh);

    // ---- passes
    this.depthMat = new THREE.ShaderMaterial({ vertexShader: G.DEPTH_VERT, fragmentShader: G.DEPTH_FRAG, uniforms: { ...cuts }, side: THREE.BackSide });
    const pass = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: G.QUAD_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.shaftMat = pass(G.SHAFT_FRAG, { uDepth: { value: null }, uShadowD: U.uShadowD, uInvVP: { value: this.invVP }, uShadowMat: U.uShadowMat, uEye: { value: new THREE.Vector3() }, uSun: U.uSun, uSunCol: U.uSunCol, uAir: { value: new THREE.Vector4(0.0025, 0.003, 0.5, 440) }, uTime: U.uTime, uRoofY: { value: ROOF_Y } });
    this.shaftMat.defines = { STEPS: opts.lite ? 24 : 44 };
    this.blurMat = pass(G.BLUR_FRAG, { uTex: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.brightMat = pass(G.BRIGHT_FRAG, { uTex: { value: null }, uKnee: { value: 1.15 } });
    this.finalMat = pass(G.FINAL_FRAG, { uScene: { value: null }, uBloomA: { value: null }, uBloomB: { value: null }, uShafts: { value: null }, uSoft: { value: null }, uDepth: { value: null }, uNF: { value: new THREE.Vector2(0.5, 14000) }, uDof: { value: new THREE.Vector2(22, 0) }, uExposure: { value: 1 }, uTime: U.uTime, uBloom: { value: 0.1 }, uBlur: { value: 0 }, uVig: { value: 0.3 }, uRes: { value: new THREE.Vector2(2, 2) } });
    this.quad = new THREE.Mesh(tri, this.blurMat); this.quad.frustumCulled = false; this.quadScene.add(this.quad);

    this.setSun(SUN_AZ, SUN_EL);
  }

  static cellMatrix(c: Cell, out: THREE.Matrix4, lift = 0) {
    const d = -(SLAB_IN + SLAB_T / 2) + lift;
    out.set(c.t[0], c.s[0], c.n[0], c.o[0] + c.n[0] * d, c.t[1], c.s[1], c.n[1], c.o[1] + c.n[1] * d, c.t[2], c.s[2], c.n[2], c.o[2] + c.n[2] * d, 0, 0, 0, 1);
    return out;
  }

  /** Where the sun stands: compass angle it shines from, and height, in degrees. */
  setSun(az: number, el: number) {
    this.sun.set(Math.cos(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.sin(az * RAD) * Math.cos(el * RAD)).normalize();
    (this.U.uSunH.value as THREE.Vector2).set(Math.cos(az * RAD), Math.sin(az * RAD));
    // the whole drum, seen from the sun
    const cam = this.shadowCam, span = 200, mid = new THREE.Vector3(DRUM.cx, ROOF_Y / 2, DRUM.cz);
    cam.position.copy(this.sun).multiplyScalar(600).add(mid); cam.up.set(0, 1, 0); cam.lookAt(mid);
    cam.left = -span; cam.right = span; cam.top = span; cam.bottom = -span; cam.near = 390; cam.far = 810;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    (this.U.uShadowMat.value as THREE.Matrix4).set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    (this.U.uShadowPx.value as THREE.Vector2).y = cam.far - cam.near;
    this.shadowDirty = true;
  }
  uniform(name: string) { return this.U[name]; }

  /** Baked light of the hall: three values for every vertex of the stone, then three for every cell. */
  setLight(bytes: Uint16Array, max: number) {
    const gi = this.arch.geometry.getAttribute('aGI') as THREE.BufferAttribute, a = gi.array as Float32Array;
    if (bytes.length < a.length + this.amb.length) { console.warn('light.bin does not match the geometry'); return; }
    for (let i = 0; i < a.length; i++) { const v = bytes[i] / 65535; a[i] = v * v * max; }
    for (let i = 0; i < this.amb.length; i++) { const v = bytes[a.length + i] / 65535; this.amb[i] = v * v * max; }
    gi.needsUpdate = true;
    (this.slabs.geometry.getAttribute('aAmb') as THREE.BufferAttribute).needsUpdate = true;
  }
  cellLight(id: number, out: THREE.Vector3) { return out.set(this.amb[id * 3], this.amb[id * 3 + 1], this.amb[id * 3 + 2]); }

  setMen(tex: THREE.Texture, count: number, at: Float32Array, turn: Float32Array) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('aTurn', new THREE.InstancedBufferAttribute(turn, 1));
    g.instanceCount = at.length / 4;
    const uniforms = { ...this.U, uMen: { value: tex }, uCount: { value: count }, uAmbient: { value: new THREE.Vector3(0.44, 0.39, 0.33) } };
    this.menMat = new THREE.ShaderMaterial({ vertexShader: G.MAN_VERT, fragmentShader: G.MAN_FRAG, uniforms: { ...uniforms, uShade: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.menShadeMat = new THREE.ShaderMaterial({ vertexShader: G.MAN_VERT, fragmentShader: G.MAN_FRAG, uniforms: { ...uniforms, uShade: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.men = new THREE.Mesh(g, this.menMat); this.menShade = new THREE.Mesh(g, this.menShadeMat);
    this.men.frustumCulled = this.menShade.frustumCulled = false; this.menShade.renderOrder = 5; this.men.renderOrder = 6;
    this.scene.add(this.menShade, this.men);
  }

  // ---- pictures
  setCellLayer(id: number, layer: number) { this.layer[id] = layer; this.layerAttr.needsUpdate = true; }
  /** Copy one still (a region of a sheet) on to its layer. Uploads are batched in flush(). */
  setLayer(layer: number, img: CanvasImageSource, sx: number, sy: number, sw: number, sh: number) {
    const { width: w, height: h } = this.scratch, g = this.sctx;
    g.setTransform(1, 0, 0, -1, 0, h); g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    this.arrData.set(g.getImageData(0, 0, w, h).data, layer * w * h * 4);
    this.pending.push(layer);
  }
  flush() {
    if (!this.pending.length) return;
    for (const l of this.pending) this.arr.addLayerUpdate(l);
    this.pending.length = 0; this.arr.needsUpdate = true;
  }

  // ---- the wall under the hand
  setPush(id: number, v: number) { this.push[id] = v; }
  setLit(id: number, v: number) { this.lit[id] = v; }
  /** Light one bay of a wall: which shell and column, and from where to where up its slope. */
  setHot(i: number, shell: number, col: number, y0: number, y1: number, k: number) {
    (this.archMat.uniforms.uHot.value as THREE.Vector4[])[i].set(shell, col, y0, y1); (this.archMat.uniforms.uHotK.value as number[])[i] = k;
  }
  commitLit() { this.litAttr.needsUpdate = true; }
  setHidden(id: number, v: boolean) { this.hide[id] = v ? 1 : 0; this.hideAttr.needsUpdate = true; }
  commitPush() { this.pushAttr.needsUpdate = true; }

  /** Tell the walls and floor where a loose panel is, so it can throw its shadow. */
  slabShadow(l: Loose, on: number) {
    const e = l.mesh.matrixWorld.elements, U = this.U;
    (U.uSlabX.value as THREE.Vector3).set(e[0], e[1], e[2]).multiplyScalar(PW / 2);
    (U.uSlabY.value as THREE.Vector3).set(e[4], e[5], e[6]).multiplyScalar(PH / 2);
    (U.uSlabN.value as THREE.Vector3).set(e[8], e[9], e[10]).normalize();
    (U.uSlabC.value as THREE.Vector3).set(e[12], e[13], e[14]);
    U.uSlabOn.value = on;
  }

  resize(cssW: number, cssH: number, dpr: number) {
    const cap = this.lite ? 1.6e6 : 3.9e6;
    let s = Math.min(dpr, this.lite ? 2 : 2);
    if (cssW * cssH * s * s > cap) s = Math.sqrt(cap / (cssW * cssH));
    this.scale = s;
    const w = Math.max(2, Math.round(cssW * s)), h = Math.max(2, Math.round(cssH * s));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = cssW / cssH; this.camera.updateProjectionMatrix();
    const hdr = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false };
    const make = (old: THREE.WebGLRenderTarget | undefined, ww: number, hh: number, o: THREE.RenderTargetOptions = {}) => { old?.dispose(); return new THREE.WebGLRenderTarget(Math.max(2, Math.round(ww)), Math.max(2, Math.round(hh)), { ...hdr, ...o }); };
    this.rtMain?.depthTexture?.dispose();
    this.rtMain = make(this.rtMain, w, h, { depthBuffer: true, samples: this.lite ? 0 : 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    const mk = this.lite ? 0.4 : 0.5;
    this.rtMirror = make(this.rtMirror, w * mk, h * mk, { depthBuffer: true });
    this.rtMirA = make(this.rtMirA, w * mk * 0.5, h * mk * 0.5); this.rtMirB = make(this.rtMirB, w * mk * 0.5, h * mk * 0.5);
    this.rtShaft = make(this.rtShaft, w * 0.5, h * 0.5); this.rtShaftB = make(this.rtShaftB, w * 0.5, h * 0.5);
    this.rtHalf = make(this.rtHalf, w * 0.5, h * 0.5); this.rtHalfB = make(this.rtHalfB, w * 0.25, h * 0.25);
    this.rtBright = make(this.rtBright, w * 0.5, h * 0.5);
    this.rtBloomA = make(this.rtBloomA, w * 0.25, h * 0.25); this.rtBloomA2 = make(this.rtBloomA2, w * 0.25, h * 0.25);
    this.rtBloomB = make(this.rtBloomB, w * 0.0625, h * 0.0625); this.rtBloomB2 = make(this.rtBloomB2, w * 0.0625, h * 0.0625);
    (this.archMat.uniforms.uRes.value as THREE.Vector2).set(w, h);
    (this.finalMat.uniforms.uRes.value as THREE.Vector2).set(w, h);
  }

  private run(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat; this.renderer.setRenderTarget(target); this.renderer.render(this.quadScene, this.quadCam);
  }
  private blur(src: THREE.Texture, a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, spread = 1) {
    const u = this.blurMat.uniforms;
    u.uTex.value = src; (u.uDir.value as THREE.Vector2).set(spread / a.width, 0); this.run(this.blurMat, a);
    u.uTex.value = a.texture; (u.uDir.value as THREE.Vector2).set(0, spread / b.height); this.run(this.blurMat, b);
  }

  render(time: number) {
    const r = this.renderer, U = this.U, cam = this.camera, L = this.look;
    cam.updateMatrixWorld(true);
    U.uTime.value = time; U.uFocus.value = L.focus;
    this.slabMat.uniforms.uDim.value = L.dim; this.slabMat.uniforms.uReady.value = this.ready;

    if (this.shadowDirty) {
      this.shadowDirty = false;
      const keep = [this.sky.visible, this.slabs.visible, this.loose[0].mesh.visible, this.loose[1].mesh.visible];
      this.sky.visible = this.slabs.visible = this.loose[0].mesh.visible = this.loose[1].mesh.visible = false;
      if (this.men) this.men.visible = this.menShade!.visible = false;
      this.scene.overrideMaterial = this.depthMat;
      r.setRenderTarget(this.rtShadow); r.setClearColor(0xffffff, 1); r.clear();
      r.render(this.scene, this.shadowCam);
      this.scene.overrideMaterial = null;
      [this.sky.visible, this.slabs.visible, this.loose[0].mesh.visible, this.loose[1].mesh.visible] = keep;
      if (this.men) this.men.visible = this.menShade!.visible = true;
    }

    this.invVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();

    // the floor's reflection: the same world, upside down
    U.uMirror.value = -1; this.archMat.uniforms.uCut.value = 0.5;
    this.archMat.side = this.slabMat.side = this.loose[0].mat.side = this.loose[1].mat.side = THREE.BackSide;
    if (this.menShade) this.menShade.visible = false;
    r.setRenderTarget(this.rtMirror); r.clear();
    r.render(this.scene, cam);
    if (this.menShade) this.menShade.visible = true;
    this.blur(this.rtMirror.texture, this.rtMirA, this.rtMirB, 1.6);

    U.uMirror.value = 1; this.archMat.uniforms.uCut.value = this.lite ? 0.5 : 0.02;
    this.archMat.side = this.slabMat.side = this.loose[0].mat.side = this.loose[1].mat.side = THREE.FrontSide;
    this.archMat.uniforms.uMirrorTex.value = this.rtMirror.texture; this.archMat.uniforms.uMirrorBlur.value = this.rtMirB.texture;
    r.setRenderTarget(this.rtMain); r.clear();
    r.render(this.scene, cam);
    this.archMat.uniforms.uMirrorTex.value = null; this.archMat.uniforms.uMirrorBlur.value = null;

    // air
    const s = this.shaftMat.uniforms;
    s.uDepth.value = this.rtMain.depthTexture; (s.uEye.value as THREE.Vector3).copy(cam.position);
    this.run(this.shaftMat, this.rtShaft);
    this.blur(this.rtShaft.texture, this.rtShaftB, this.rtShaft, 1.2);

    // glow, and a softened copy for when one panel has the eye
    this.brightMat.uniforms.uTex.value = this.rtMain.texture; this.run(this.brightMat, this.rtBright);
    this.blur(this.rtBright.texture, this.rtBloomA2, this.rtBloomA, 1.5);
    this.blur(this.rtBloomA.texture, this.rtBloomB2, this.rtBloomB, 1.5);
    if (L.blur > 0.004 || L.dof > 0.004) this.blur(this.rtMain.texture, this.rtHalf, this.rtHalfB, 1.4);

    const f = this.finalMat.uniforms;
    f.uScene.value = this.rtMain.texture; f.uBloomA.value = this.rtBloomA.texture; f.uBloomB.value = this.rtBloomB.texture; f.uShafts.value = this.rtShaft.texture; f.uSoft.value = this.rtHalfB.texture;
    f.uDepth.value = this.rtMain.depthTexture; (f.uNF.value as THREE.Vector2).set(cam.near, cam.far); (f.uDof.value as THREE.Vector2).set(L.focusZ, L.dof);
    f.uExposure.value = L.exposure; f.uBloom.value = L.bloom; f.uBlur.value = L.blur; f.uVig.value = L.vignette;
    this.run(this.finalMat, null);
  }

  /** The cell under a point of the screen (-1..1), or -1. Walls in front hide the ones behind. */
  pick(nx: number, ny: number, ray = new THREE.Ray()) {
    const cam = this.camera;
    ray.origin.setFromMatrixPosition(cam.matrixWorld);
    ray.direction.set(nx, ny, 0.5).unproject(cam).sub(ray.origin).normalize();
    const o = ray.origin, d = ray.direction;
    let best = -1, bt = Infinity;
    for (const c of CELLS) {
      const dn = d.x * c.n[0] + d.y * c.n[1] + d.z * c.n[2];
      if (dn > -0.02) continue;                                  // seen from behind, or edge on
      const t = ((c.o[0] - o.x) * c.n[0] + (c.o[1] - o.y) * c.n[1] + (c.o[2] - o.z) * c.n[2]) / dn;
      if (t < 1 || t > bt) continue;
      const px = o.x + d.x * t - c.o[0], py = o.y + d.y * t - c.o[1], pz = o.z + d.z * t - c.o[2];
      const x = px * c.t[0] + py * c.t[1] + pz * c.t[2], y = px * c.s[0] + py * c.s[1] + pz * c.s[2];
      if (Math.abs(x) > PW / 2 + 1.15 || Math.abs(y) > PITCH / 2) continue;   // the stone between two panels belongs to the nearer one
      best = c.id; bt = t;
    }
    if (best >= 0 && trace(o.x, o.y, o.z, d.x, d.y, d.z) < bt - 3) best = -1;
    return { id: best, t: bt };
  }
}
