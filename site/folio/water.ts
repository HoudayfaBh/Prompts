import { Color, Vector4, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, OneFactor, OneMinusSrcAlphaFactor, CustomBlending, PerspectiveCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, TextureLoader, Vector2, WebGLRenderTarget, WebGLRenderer, type IUniform } from 'three';
import { featured } from './content';
import { Fish } from './fish';
import { BLUR_FS, CARD_FS, CARD_VS, QUAD_VS, SHADE_FS } from './glsl';
import { clamp, cover, damp, mix, ss } from './util';

const FOV = 26, R = 6.4, GAP = .985;

/** Everything in three dimensions: the fish, its shadow on the paper, and the drum of projects. */
export class Water {
  gl: WebGLRenderer; cam = new PerspectiveCamera(FOV, 1, .5, 120); scene = new Scene(); fish: Fish;
  asp = 1; shade = 0; cut = new Vector4(); private res = new Vector2(); dark = 1; drum = new Group(); hover = 0;
  private cards: ShaderMaterial[] = []; private meshes: Mesh[] = []; private w = 8; private h = 5; private at = 0; private rush = 0;
  private rtA = new WebGLRenderTarget(4, 4, { format: RGBAFormat, depthBuffer: false, minFilter: LinearFilter }); private rtB = this.rtA.clone();
  private quad = new Mesh(new PlaneGeometry(2, 2)); private flat = new Scene(); private blur: ShaderMaterial; private shadow: ShaderMaterial;

  constructor(el: HTMLCanvasElement, private lite: boolean) {
    this.gl = new WebGLRenderer({ canvas: el, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.gl.setClearColor(0, 0); this.gl.autoClear = false; this.gl.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.5 : 2));
    this.cam.position.z = 5 / Math.tan((FOV * Math.PI) / 360);
    this.fish = new Fish(this.gl); this.scene.add(this.drum, this.fish.group);
    const geo = new PlaneGeometry(1, 1, 24, 32), loader = new TextureLoader();
    featured.forEach((p, i) => {
      const map = loader.load(cover(p.slug, lite), (t) => { m.uniforms.uRatio.value = t.image.width / t.image.height; this.gl.initTexture(t); });
      map.minFilter = LinearMipmapLinearFilter; map.anisotropy = lite ? 2 : 8;
      const m = new ShaderMaterial({ vertexShader: CARD_VS, fragmentShader: CARD_FS, transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
        uniforms: { uMap: { value: map }, uR: { value: R }, uA: { value: 0 }, uW: { value: 8 }, uH: { value: 5 }, uRush: { value: 0 }, uGrow: { value: 1 }, uShow: { value: 1 }, uRatio: { value: 1.6 }, uPar: { value: 0 }, uTint: { value: new Color(p.tint[0]) }, uCut: { value: this.cut }, uRes: { value: this.res } } });
      const c = new Mesh(geo, m); c.renderOrder = i; c.frustumCulled = false; this.cards.push(m); this.meshes.push(c); this.drum.add(c);
    });
    const q = (fs: string, u: Record<string, IUniform>) => new ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, blending: NoBlending });
    this.blur = q(BLUR_FS, { uMap: { value: null }, uStep: { value: new Vector2() } });
    this.shadow = q(SHADE_FS, { uMap: { value: this.rtA.texture }, uOff: { value: new Vector2() }, uInk: { value: new Color('#2a0a3a') }, uK: { value: 0 } });
    this.shadow.blending = CustomBlending; this.shadow.blendSrc = OneFactor; this.shadow.blendDst = OneMinusSrcAlphaFactor; this.shadow.transparent = true;
    this.quad.frustumCulled = false; this.flat.add(this.quad);
  }

  resize(w: number, h: number) {
    this.gl.setSize(w, h, false); this.gl.getDrawingBufferSize(this.res); this.asp = w / h; this.cam.aspect = this.asp; this.cam.updateProjectionMatrix();
    const k = 220 / h; this.rtA.setSize(Math.round(w * k), 220); this.rtB.setSize(Math.round(w * k), 220);
    this.w = this.asp < .86 ? 10 * this.asp * .86 : Math.min(10 * this.asp * .5, 8.6); this.h = this.w / 1.6;
    for (const c of this.cards) { c.uniforms.uW.value = this.w; c.uniforms.uH.value = this.h; }
  }

  /** `f` which project faces you, `lift` how far the room itself is scrolled (viewports), `seen` whether it is on screen. */
  drumTo(f: number, lift: number, seen: boolean, dt: number) {
    this.drum.visible = seen; if (!seen) { this.at = f; this.rush = 0; return; }
    const was = this.at; this.at = damp(this.at, f, 9, dt); this.rush = damp(this.rush, clamp((this.at - was) / Math.max(dt, .001) * .35, -1, 1), 6, dt);
    this.drum.position.y = lift * 10;
    // The fish is behind the cards because they are painted after it, not because of depth: its tail
    // swings further than the gap, and would come through them. Only a page turn brings it in front.
    const over = this.cut.z ? 0 : 40;
    const gap = Math.max(GAP, this.h / R + .18);
    this.cards.forEach((m, i) => {
      const a = (i - this.at) * gap * (this.asp < .86 ? .8 : 1), u = m.uniforms;
      u.uA.value = a; u.uRush.value = this.rush; u.uPar.value = clamp(a, -1, 1); u.uGrow.value = mix(1, 1.025, this.hover * ss(.3, 0, Math.abs(a)));
      this.meshes[i].visible = Math.abs(a) < 1.7; this.meshes[i].renderOrder = over + 8 - Math.round(Math.abs(a) * 4);
    });
  }

  project(): [number, number] { const d = this.cam.position.z, k = d / (d - this.fish.z); return [.5 + (this.fish.x * k) / (10 * this.asp), .5 - (this.fish.y * k) / 10]; }

  frame(dt: number) {
    const { gl, fish } = this, S = fish.shared; S.uDark.value = damp(S.uDark.value, this.dark, 5, dt);
    for (const n of fish.nets) n.visible = S.uWire.value > .01;
    const [x, y] = this.project(), reach = (fish.size / 10) * .62, on = x * this.asp > -reach && (x - 1) * this.asp < reach && y > -reach && y < 1 + reach;
    fish.group.visible = on;
    gl.setRenderTarget(null); gl.clear();
    if (!on && !this.drum.visible) return;
    const k = this.lite ? 0 : this.shade; this.shadow.uniforms.uK.value = damp(this.shadow.uniforms.uK.value, k, 5, dt);
    if (on && this.shadow.uniforms.uK.value > .004) {
      const d = this.drum.visible; this.drum.visible = false; S.uShadow.value = 1;
      gl.setRenderTarget(this.rtA); gl.clear(); gl.render(this.scene, this.cam); S.uShadow.value = 0; this.drum.visible = d;
      const soft = .9 + fish.size * .13;
      for (const [from, to, dx, dy] of [[this.rtA, this.rtB, 1, 0], [this.rtB, this.rtA, 0, 1]] as const) {
        this.blur.uniforms.uMap.value = from.texture; this.blur.uniforms.uStep.value.set((dx * soft) / this.rtA.width, (dy * soft) / this.rtA.height);
        this.quad.material = this.blur; gl.setRenderTarget(to); gl.render(this.flat, this.cam);
      }
      gl.setRenderTarget(null);
      this.shadow.uniforms.uOff.value.set(.006 * fish.size / this.asp, -.0125 * fish.size); this.quad.material = this.shadow; gl.render(this.flat, this.cam);
    }
    gl.render(this.scene, this.cam);
  }
}
