import * as THREE from 'three';
import { gsap } from 'gsap';
import { CONFIG, type QualitySettings } from '../config';
import { Input } from '../core/input';
import { CameraRig } from './CameraRig';
import { CursorField } from './CursorField';
import { createSharedUniforms, type SharedUniforms } from './uniforms';
import { Jellyfish, buildGiants } from './objects/Jellyfish';
import { Plankton } from './objects/Plankton';
import { Siphonophores } from './objects/Siphonophores';
import { PostFX } from './post/PostFX';
import { clamp, damp } from './world';

export interface ExperienceOptions {
  canvas: HTMLCanvasElement;
  quality: QualitySettings;
  reducedMotion: boolean;
  onProgress?: (progress: number) => void;
  /** the colour of the water the camera is in (sRGB hex), for the interface accent */
  onZoneColor?: (hex: string) => void;
  onContextLost?: () => void;
}

export class Experience {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly uniforms: SharedUniforms;
  readonly rig: CameraRig;
  readonly input: Input;
  readonly field: CursorField;
  readonly post: PostFX;
  readonly jellyfish: Jellyfish;
  readonly giants: Jellyfish;
  readonly siphonophores: Siphonophores;
  readonly plankton: Plankton;
  readonly motes: Plankton;

  /** Transformation state: a critically damped spring → interruptible, never jumps. */
  progress = 0;
  private progressVel = 0;
  private hovering = false;

  private readonly smoothMouse = new THREE.Vector2(0, -0.25);
  private mouseActive = 0;
  private readonly intro = { fade: 0, organisms: 0 };
  private elapsed = 0;
  private last = 0;

  private baseFov: number = CONFIG.camera.fov;
  private readonly zoneColor = new THREE.Color();
  private readonly zoneTmp = new THREE.Color();
  private lastZoneHex = '';
  private zoneAt = 0;

  private pixelRatio: number;
  private frameTimes: number[] = [];
  private adaptAt = 0;
  private prCeiling = Infinity;
  private goodWindows = 0;
  private running = false;

  constructor(private readonly opts: ExperienceOptions) {
    const { canvas, quality } = opts;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
      depth: false,
      alpha: false,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = CONFIG.post.exposure;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 1);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio);
    this.renderer.setPixelRatio(this.pixelRatio);

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.stop();
      opts.onContextLost?.();
    });

    const C = CONFIG.camera;
    this.camera = new THREE.PerspectiveCamera(C.fov, innerWidth / innerHeight, C.near, C.far);
    this.uniforms = createSharedUniforms();
    this.rig = new CameraRig(this.camera, opts.reducedMotion);
    this.input = new Input((amount) => this.rig.addImpulse(amount));
    this.field = new CursorField(quality.fieldSize);

    // --- scene ------------------------------------------------------------
    const W = CONFIG.world;
    const P = CONFIG.plankton;
    this.jellyfish = new Jellyfish(this.uniforms, quality);
    this.giants = new Jellyfish(this.uniforms, quality, {
      population: buildGiants(CONFIG.density.giantsPerZone, W.behind),
      window: CONFIG.zoneLength * CONFIG.zones.length,
      dustPer: Math.round(900 * (0.5 + 0.5 * quality.particleScale)),
      hero: true,
    });
    this.siphonophores = new Siphonophores(this.uniforms, quality);
    this.plankton = new Plankton(this.uniforms, {
      count: Math.round(CONFIG.density.plankton * quality.particleScale),
      window: W.window,
      behind: W.behind,
      inner: W.tubeInner * 0.75,
      outer: W.tubeOuter * 1.15,
      size: P.size,
      brightness: P.glow,
      mask: 0.7,
      seed: 4127,
      clustered: true,
    });
    this.motes = new Plankton(this.uniforms, {
      count: Math.round(CONFIG.density.motes * Math.max(quality.particleScale, 0.5)),
      window: 15,
      behind: 1.5,
      inner: 1.6,
      outer: 9,
      size: P.moteSize,
      brightness: P.moteGlow,
      mask: 1,
      seed: 911,
      clustered: false,
    });
    this.scene.add(this.plankton.points, this.siphonophores.points, this.jellyfish.group, this.giants.group, this.motes.points);

    this.post = new PostFX(this.renderer, this.scene, this.camera, quality);
    if (opts.reducedMotion) {
      this.post.finish.uniforms.uChromatic.value = 0;
      this.post.finish.uniforms.uGrain.value = CONFIG.post.grain * 0.6;
    }

    this.resize();
    window.addEventListener('resize', this.resize);
    this.updateUniforms();
  }

  /** Compile every program up-front so the reveal is not followed by hitches. */
  async init() {
    this.rig.update(0, this.smoothMouse, 0, false, 0);
    this.updateUniforms();
    this.jellyfish.dust.visible = true;
    this.giants.dust.visible = true;
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch {
      /* compileAsync is an optimisation; rendering compiles lazily otherwise */
    }
    this.field.update(this.renderer, this.smoothMouse, 0, 0, this.camera.aspect);
    this.post.render();
    this.jellyfish.dust.visible = false;
    this.giants.dust.visible = false;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.adaptAt = this.last + 3500;
    const rm = this.opts.reducedMotion;
    gsap.to(this.intro, { fade: 1, duration: rm ? 1.2 : 2.8, ease: 'power2.inOut' });
    gsap.to(this.intro, { organisms: 1, duration: rm ? 1.5 : 4.2, delay: rm ? 0 : 0.3, ease: 'power1.inOut' });
    this.renderer.setAnimationLoop(this.tick);
  }

  stop() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  setHover(active: boolean) {
    this.hovering = active;
  }

  private resize = () => {
    const w = innerWidth;
    const h = innerHeight;
    const aspect = w / h;
    const C = CONFIG.camera;
    // keep a generous horizontal field of view on portrait screens
    let fov = C.fov;
    if (aspect < 1.1) {
      const hFov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(C.fov) / 2) * 1.1);
      fov = Math.min(78, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hFov / 2) / aspect)));
    }
    this.baseFov = fov;
    this.camera.fov = fov;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h);
    this.post.setSize(w, h, this.pixelRatio);
    this.field.resize(aspect);

    const bufferH = Math.floor(h * this.pixelRatio);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
    const u = this.uniforms;
    u.uAspect.value = aspect;
    u.uTanHalfFov.value = tanHalf;
    u.uProjScale.value = bufferH / (2 * tanHalf);
    u.uPxScale.value = bufferH / 1080;
  };

  private tick = (now: number) => {
    const dt = clamp((now - this.last) / 1000, 0, 1 / 20);
    this.last = now;
    this.elapsed += dt;
    this.adapt(now, dt);

    // transformation spring (critically damped) — reversible from any state
    const target = this.hovering ? 1 : 0;
    const w = CONFIG.transform.frequency * (this.opts.reducedMotion ? 0.7 : 1);
    const acc = w * w * (target - this.progress) - 2 * w * this.progressVel;
    this.progressVel += acc * dt;
    this.progress = clamp(this.progress + this.progressVel * dt, 0, 1);
    if (Math.abs(target - this.progress) < 1e-4 && Math.abs(this.progressVel) < 1e-3) {
      this.progress = target;
      this.progressVel = 0;
    }

    // cursor smoothing
    const md = CONFIG.interaction.mouseDamping;
    this.smoothMouse.x = damp(this.smoothMouse.x, this.input.mouse.x, md, dt);
    this.smoothMouse.y = damp(this.smoothMouse.y, this.input.mouse.y, md, dt);
    this.mouseActive = damp(this.mouseActive, this.input.isActive(now) ? 1 : 0, 3, dt);

    this.rig.update(dt, this.smoothMouse, this.mouseActive, this.hovering, this.elapsed);
    const rush = this.applySpeedFov();
    this.field.update(this.renderer, this.smoothMouse, this.mouseActive * this.intro.fade, dt, this.camera.aspect);
    this.updateUniforms();
    this.jellyfish.update(this.progress);
    this.giants.update(this.progress);
    this.updateZone(now);
    this.post.update(this.camera, this.elapsed, this.progress, this.intro.fade, rush, this.zoneColor);
    this.post.render();
    this.opts.onProgress?.(this.progress);
  };

  /** Widen the view a little at scroll speed, so a burst of scrolling feels like travel. */
  private applySpeedFov() {
    const C = CONFIG.camera;
    const rush = clamp((Math.abs(this.rig.speed) - C.speed) / (C.maxBoost * 0.7), 0, 1);
    const eased = rush * rush * (3 - 2 * rush);
    const fov = this.baseFov + eased * C.speedFov * (this.opts.reducedMotion ? 0.3 : 1);
    if (Math.abs(fov - this.camera.fov) > 0.005) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
      this.uniforms.uTanHalfFov.value = tanHalf;
      this.uniforms.uProjScale.value = this.renderer.getDrawingBufferSize(new THREE.Vector2()).y / (2 * tanHalf);
    }
    return eased;
  }

  /** The colour of the water at the camera (mirrors zoneAt() in GLSL). */
  private updateZone(now: number) {
    const u = this.uniforms;
    const z = (this.rig.travel + 20) / CONFIG.zoneLength;
    const n = CONFIG.zones.length;
    const fz = Math.floor(z);
    const i = ((fz % n) + n) % n;
    const j = (i + 1) % n;
    const f = z - fz;
    const t = f < 0.62 ? 0 : ((f - 0.62) / 0.38) ** 2 * (3 - 2 * ((f - 0.62) / 0.38));
    this.zoneColor.copy(u.uZoneA.value[i]).lerp(this.zoneTmp.copy(u.uZoneA.value[j]), t);
    if (now < this.zoneAt) return;
    this.zoneAt = now + 250;
    const hex = '#' + this.zoneColor.getHexString(); // getHexString converts to sRGB itself
    if (hex !== this.lastZoneHex) {
      this.lastZoneHex = hex;
      this.opts.onZoneColor?.(hex);
    }
  }

  private updateUniforms() {
    const u = this.uniforms;
    u.uTime.value = this.elapsed;
    u.uTravel.value = this.rig.travel;
    u.uProgress.value = this.progress;
    u.uIntro.value = this.intro.organisms;
    u.uField.value = this.field.texture;
    const e = this.camera.matrixWorld.elements;
    u.uCamRight.value.set(e[0], e[1], e[2]);
    u.uCamUp.value.set(e[4], e[5], e[6]);
    // the ambient current slowly veers so trailing tentacles never look frozen
    const t = this.elapsed;
    u.uCurrent.value.set(Math.sin(t * 0.05) * 0.45, 0.18 + Math.sin(t * 0.07) * 0.08, 0.3 + Math.cos(t * 0.04) * 0.2);
  }

  /** Dynamic resolution: trade pixel ratio for frame rate, within the tier's bounds. */
  private adapt(now: number, dt: number) {
    this.frameTimes.push(dt);
    if (now < this.adaptAt) return;
    this.adaptAt = now + 2000;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / Math.max(this.frameTimes.length, 1);
    this.frameTimes = [];
    const { minPixelRatio, maxPixelRatio } = this.opts.quality;
    const cap = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
    let next = this.pixelRatio;
    if (avg > 1 / 50) {
      // too slow: step down, and never climb back to the level that struggled
      next = Math.max(minPixelRatio, this.pixelRatio - 0.15);
      this.prCeiling = this.pixelRatio - 0.05;
      this.goodWindows = 0;
    } else if (avg < 1 / 58) {
      // only raise after a sustained run of smooth frames
      if (++this.goodWindows >= 3) {
        next = Math.min(cap, this.prCeiling, this.pixelRatio + 0.1);
        this.goodWindows = 0;
      }
    } else this.goodWindows = 0;
    if (Math.abs(next - this.pixelRatio) > 0.01) {
      this.pixelRatio = next;
      this.resize();
    }
  }

  /** Live tuning panel (open the page with ?debug). */
  async enableDebug() {
    const { default: GUI } = await import('lil-gui');
    const gui = new GUI({ title: 'ABYSS' });
    const u = this.uniforms;

    const cam = gui.addFolder('Camera');
    cam.add(CONFIG.camera, 'speed', -4, 14, 0.1);
    cam.add(CONFIG.camera, 'damping', 0.2, 6, 0.1);
    cam.add(CONFIG.camera, 'wheelStrength', 0, 0.08, 0.001);
    cam.add(CONFIG.camera, 'tiltYaw', 0, 0.3, 0.005);
    cam.add(CONFIG.camera, 'tiltPitch', 0, 0.3, 0.005);
    cam.add(CONFIG.camera, 'hoverStopDamping', 0.3, 6, 0.1).name('hover stop');

    const org = gui.addFolder('Organisms');
    org.add(u.uGlow, 'value', 0, 3, 0.01).name('glow');
    org.add(u.uRim, 'value', 0, 2, 0.01).name('rim');
    org.add(u.uMargin, 'value', 0, 3, 0.01).name('margin');
    org.add(u.uBody, 'value', 0, 0.4, 0.005).name('body');
    org.add(u.uTentacleGlow, 'value', 0, 2, 0.01).name('tentacles');
    org.add(u.uTentacleWidth, 'value', 0.005, 0.08, 0.001).name('tentacle width');
    org.add(this.plankton.material.uniforms.uBright, 'value', 0, 4, 0.01).name('plankton');
    org.add(this.motes.material.uniforms.uBright, 'value', 0, 3, 0.01).name('foreground motes');
    org.add({ count: this.jellyfish.count }, 'count').name('jellyfish (reload: ?quality=)').disable();

    const zones = gui.addFolder('Coloured waters');
    zones.add(u.uZoneLength, 'value', 40, 400, 5).name('zone length');
    zones.add({ jump: () => this.rig.addImpulse(CONFIG.camera.maxBoost) }, 'jump').name('rush to the next water');
    CONFIG.zones.forEach((z, i) => {
      const f = zones.addFolder(z.name);
      const hex = (c: THREE.Color) => '#' + c.getHexString(THREE.SRGBColorSpace);
      (['uZoneA', 'uZoneB', 'uZoneC'] as const).forEach((key, k) => {
        const c = u[key].value[i];
        f.addColor({ v: hex(c) }, 'v').name(['primary', 'secondary', 'accent'][k]).onChange((v: string) => c.set(v));
      });
      f.add(u.uZoneScale.value as unknown as Record<string, number>, String(i), 0.4, 2, 0.05).name('size');
      f.close();
    });

    const inter = gui.addFolder('Interaction');
    inter.add(CONFIG.interaction, 'radius', 0.05, 0.8, 0.01);
    inter.add(u.uPush, 'value', 0, 1.5, 0.01).name('push');
    inter.add(u.uProxGlow, 'value', 0, 8, 0.1).name('glow');
    inter.add(CONFIG.interaction, 'decay', 0.1, 3, 0.05).name('settle (s)');
    inter.add(CONFIG.interaction, 'wake', 0, 2, 0.05);

    const tr = gui.addFolder('Transformation');
    tr.add(CONFIG.transform, 'frequency', 0.4, 6, 0.05).name('spring');
    tr.add(u.uDisperse, 'value', 0, 3, 0.05).name('disperse');
    tr.add(u.uDrift, 'value', 0, 3, 0.05).name('drift');
    tr.add(u.uTransformGlow, 'value', 0, 3, 0.05).name('glow');
    tr.add({ hold: false }, 'hold').name('force transform').onChange((v: boolean) => this.setHover(v));

    const atm = gui.addFolder('Atmosphere');
    atm.add(u.uFogDensity, 'value', 0, 0.08, 0.001).name('fog');
    atm.add(u.uCenterClear, 'value', 0, 1, 0.01).name('centre clear');
    atm.add(this.post.atmosphere.uniforms.uRays, 'value', 0, 0.3, 0.005).name('light rays');
    atm.add(this.post.atmosphere.uniforms.uScatter, 'value', 0, 0.5, 0.005).name('scatter');

    const post = gui.addFolder('Post');
    post.add(CONFIG.post, 'bloomStrength', 0, 2, 0.01);
    post.add(CONFIG.post, 'bloomHover', 0, 2, 0.01);
    post.add(this.post.bloom, 'threshold', 0, 2, 0.01);
    post.add(u.uFocus, 'value', 2, 60, 0.5).name('focus');
    post.add(u.uFocusRange, 'value', 1, 60, 0.5).name('focus range');
    post.add(u.uBokeh, 'value', 0, 40, 0.5).name('bokeh');
    post.add(this.post.lens.uniforms.uEdgeBlur, 'value', 0, 1.5, 0.01).name('edge blur');
    post.add(this.post.finish.uniforms.uGrain, 'value', 0, 0.2, 0.001).name('grain');
    post.add(this.post.finish.uniforms.uChromatic, 'value', 0, 0.02, 0.0005).name('chromatic');
    post.add(this.post.finish.uniforms.uVignette, 'value', 0, 1, 0.01).name('vignette');
    post.add(this.renderer, 'toneMappingExposure', 0.3, 2.5, 0.01).name('exposure');
    gui.close();
  }
}
