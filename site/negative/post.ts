import * as THREE from 'three';
import { fullVert, brightFrag, blurFrag, raysFrag, finalFrag } from './shaders';
import type { World } from './world';

/** The picture after the lens: halation, shafts of light, type that inverts, the burn to white, grain. */
export class Post {
  private scene: THREE.WebGLRenderTarget;
  private mask: THREE.WebGLRenderTarget;
  private a: THREE.WebGLRenderTarget;
  private b: THREE.WebGLRenderTarget;
  private c: THREE.WebGLRenderTarget;
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private stage = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private bright: THREE.ShaderMaterial;
  private blur: THREE.ShaderMaterial;
  private rays: THREE.ShaderMaterial;
  final: THREE.ShaderMaterial;
  private black = new THREE.Color(0, 0, 0);

  constructor(private renderer: THREE.WebGLRenderer, private lite: boolean) {
    const float = !lite && renderer.capabilities.isWebGL2 && !!renderer.extensions.get('EXT_color_buffer_float');
    const type = float ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const opt = { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true, samples: lite ? 0 : 2 });
    this.mask = new THREE.WebGLRenderTarget(4, 4, { ...opt, type: THREE.UnsignedByteType });
    this.a = new THREE.WebGLRenderTarget(4, 4, opt);
    this.b = new THREE.WebGLRenderTarget(4, 4, opt);
    this.c = new THREE.WebGLRenderTarget(4, 4, opt);
    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader: fullVert, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.bright = mat(brightFrag, { uScene: { value: this.scene.texture }, uTexel: { value: new THREE.Vector2() } });
    this.blur = mat(blurFrag, { uSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.rays = mat(raysFrag, { uSrc: { value: this.a.texture }, uLight: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 } });
    this.final = mat(finalFrag, {
      uScene: { value: this.scene.texture }, uGlow: { value: this.c.texture }, uRays: { value: this.b.texture }, uMask: { value: this.mask.texture },
      uHasMask: { value: 0 }, uInk: { value: 1 }, uRayK: { value: 0.4 }, uGlowK: { value: 0.5 }, uWhite: { value: 0 }, uReveal: { value: 1 },
      uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uVig: { value: 1 },
    });
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
  }

  resize(w: number, h: number) {
    this.scene.setSize(w, h);
    this.mask.setSize(w, h);
    const qw = Math.max(2, Math.round(w / 4)), qh = Math.max(2, Math.round(h / 4));
    for (const t of [this.a, this.b, this.c]) t.setSize(qw, qh);
    (this.bright.uniforms.uTexel.value as THREE.Vector2).set(1 / w, 1 / h);
    (this.final.uniforms.uRes.value as THREE.Vector2).set(w, h);
    this.rays.uniforms.uAspect.value = w / h;
  }

  private pass(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.stage, this.cam);
  }

  render(world: World, time: number, white: number, reveal: number) {
    const r = this.renderer;
    r.setClearColor(this.black, 1);
    r.setRenderTarget(this.scene);
    r.clear();
    r.render(world.scene, world.camera);

    this.final.uniforms.uHasMask.value = world.typeOn ? 1 : 0;
    this.final.uniforms.uInk.value = world.inDark ? 0 : 1;
    if (world.typeOn) {
      r.setRenderTarget(this.mask);
      r.clear();
      r.render(world.typeScene, world.camera);
    }

    const qw = this.a.width, qh = this.a.height;
    this.pass(this.bright, this.a);
    const blur = (src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, x: number, y: number) => {
      this.blur.uniforms.uSrc.value = src.texture;
      (this.blur.uniforms.uDir.value as THREE.Vector2).set(x / qw, y / qh);
      this.pass(this.blur, dst);
    };
    blur(this.a, this.b, 1, 0); blur(this.b, this.c, 0, 1);
    blur(this.c, this.b, 2.4, 0); blur(this.b, this.c, 0, 2.4);
    const rayK = this.lite ? 0 : world.light.on * 0.42;
    if (rayK > 0.001) {
      (this.rays.uniforms.uLight.value as THREE.Vector2).copy(world.light.uv);
      this.pass(this.rays, this.b);
    }
    const u = this.final.uniforms;
    u.uRayK.value = rayK;
    u.uGlowK.value = 0.55;
    u.uWhite.value = white;
    u.uReveal.value = reveal;
    u.uTime.value = time;
    this.pass(this.final, null);
  }
}
