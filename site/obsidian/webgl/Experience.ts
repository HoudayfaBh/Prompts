import * as THREE from 'three';
import { gsap } from 'gsap';
import { CONFIG, type QualitySettings } from '../config';
import { Input } from '../core/input';
import { CameraRig } from './CameraRig';
import { createSharedUniforms, type SharedUniforms } from './uniforms';
import { Formations } from './objects/Formations';
import { Terrain, Sky } from './objects/Terrain';
import { AmbientParticles, EmberSwarm } from './objects/Particles';
import { PostFX } from './post/PostFX';
import { clamp, damp, pathX } from './world';

export interface ExperienceOptions {
  canvas: HTMLCanvasElement;
  quality: QualitySettings;
  reducedMotion: boolean;
  onProgress?: (progress: number) => void;
  onContextLost?: () => void;
}

export class Experience {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly uniforms: SharedUniforms;
  readonly rig: CameraRig;
  readonly input: Input;
  readonly post: PostFX;
  readonly formations: Formations;
  readonly swarm: EmberSwarm;

  /** Transformation state: a critically damped spring → interruptible, no jumps. */
  progress = 0;
  private progressVel = 0;
  private hoverTarget = 0;

  private readonly smoothMouse = new THREE.Vector2(0, -0.25);
  private mouseActive = 0;
  private readonly intro = { fade: 0, particles: 0 };
  private readonly raycaster = new THREE.Raycaster();
  private elapsed = 0;
  private last = 0;

  private pixelRatio: number;
  private frameTimes: number[] = [];
  private adaptAt = 0;
  private running = false;

  constructor(private readonly opts: ExperienceOptions) {
    const { canvas, quality } = opts;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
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

    // --- scene ------------------------------------------------------------
    const d = quality.densityScale;
    const sky = new Sky(this.uniforms);
    const terrain = new Terrain(this.uniforms, quality.terrainSegments);
    this.formations = new Formations(this.uniforms, d);
    const ambient = new AmbientParticles(this.uniforms, Math.round(CONFIG.density.ambientParticles * Math.max(d, 0.5)));
    this.swarm = new EmberSwarm(this.uniforms, this.formations.crystalSets, Math.round(CONFIG.density.crystalEmbers * d));
    this.scene.add(sky.mesh, terrain.mesh, this.formations.group, ambient.points, this.swarm.points);

    this.post = new PostFX(this.renderer, this.scene, this.camera, quality);
    if (opts.reducedMotion) {
      this.post.finish.uniforms.uChromatic.value = 0;
      this.post.finish.uniforms.uGrain.value = CONFIG.post.grain * 0.6;
    }

    this.resize();
    window.addEventListener('resize', this.resize);
    this.updateUniforms(0);
  }

  /** Compile every program up-front so the reveal is not followed by hitches. */
  async init() {
    this.rig.update(0, this.smoothMouse, 0, 0, 0);
    this.updateUniforms(0);
    this.swarm.points.visible = true;
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch {
      /* compileAsync is an optimisation; rendering compiles lazily otherwise */
    }
    this.post.render();
    this.swarm.points.visible = false;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.adaptAt = this.last + 3500;
    gsap.to(this.intro, { fade: 1, duration: this.opts.reducedMotion ? 1.2 : 2.6, ease: 'power2.inOut' });
    gsap.to(this.intro, { particles: 1, duration: 3.5, delay: 0.6, ease: 'power1.inOut' });
    this.renderer.setAnimationLoop(this.tick);
  }

  stop() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  setHover(active: boolean) {
    this.hoverTarget = active ? 1 : 0;
  }

  private resize = () => {
    const w = innerWidth;
    const h = innerHeight;
    const aspect = w / h;
    const C = CONFIG.camera;
    // keep the horizontal field of view generous on portrait screens
    let fov = C.fov;
    if (aspect < 1.2) {
      const hFov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(C.fov) / 2) * 1.2);
      fov = Math.min(74, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hFov / 2) / aspect)));
    }
    this.camera.fov = fov;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h);
    this.post.setSize(w, h, this.pixelRatio);

    const bufferH = Math.floor(h * this.pixelRatio);
    this.uniforms.uAspect.value = aspect;
    this.uniforms.uPixelRatio.value = this.pixelRatio;
    this.uniforms.uViewportH.value = bufferH;
    this.uniforms.uResolution.value.set(Math.floor(w * this.pixelRatio), bufferH);
    this.uniforms.uProjScale.value = bufferH / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
  };

  private tick = (now: number) => {
    const dt = clamp((now - this.last) / 1000, 0, 1 / 20);
    this.last = now;
    this.elapsed += dt;
    this.adapt(now, dt);

    // transformation spring (critically damped)
    const w = CONFIG.transform.frequency;
    const acc = w * w * (this.hoverTarget - this.progress) - 2 * w * this.progressVel;
    this.progressVel += acc * dt;
    this.progress = clamp(this.progress + this.progressVel * dt, 0, 1);
    if ((this.progress === 0 || this.progress === 1) && Math.abs(this.hoverTarget - this.progress) < 1e-4) this.progressVel = 0;

    // cursor smoothing
    const md = CONFIG.interaction.mouseDamping;
    this.smoothMouse.x = damp(this.smoothMouse.x, this.input.mouse.x, md, dt);
    this.smoothMouse.y = damp(this.smoothMouse.y, this.input.mouse.y, md, dt);
    this.mouseActive = damp(this.mouseActive, this.input.isActive(now) ? 1 : 0, 2.6, dt);

    this.rig.update(dt, this.smoothMouse, this.mouseActive, this.progress, this.elapsed);
    this.updateUniforms(dt);
    this.swarm.update(this.progress);
    this.post.update(this.elapsed, this.progress, this.intro.fade);
    this.post.render();
    this.opts.onProgress?.(this.progress);
  };

  private updateUniforms(_dt: number) {
    const u = this.uniforms;
    u.uTime.value = this.elapsed;
    u.uCamZ.value = this.rig.z;
    u.uProgress.value = this.progress;
    u.uIntro.value = this.intro.particles;
    u.uMouse.value.copy(this.smoothMouse);
    u.uMouseActive.value = this.mouseActive * this.intro.fade;
    u.uCursorLight.value = CONFIG.interaction.lightIntensity * this.mouseActive * this.intro.fade * (1 - this.progress * 0.5);

    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.smoothMouse, this.camera);
    u.uCursorWorld.value.copy(this.raycaster.ray.origin).addScaledVector(this.raycaster.ray.direction, 9);

    const z = this.rig.z;
    const ahead = 120;
    u.uGlowDir.value.set(pathX(z - ahead) - pathX(z), 0, -ahead).normalize();
    u.uGlowStrength.value = CONFIG.glow.horizon * (1 + this.progress * 0.8);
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
    if (avg > 1 / 45) next = Math.max(minPixelRatio, this.pixelRatio - 0.2);
    else if (avg < 1 / 58) next = Math.min(cap, this.pixelRatio + 0.1);
    if (Math.abs(next - this.pixelRatio) > 0.01) {
      this.pixelRatio = next;
      this.resize();
    }
  }

  /** Live tuning panel (open the page with ?debug). */
  async enableDebug() {
    const { default: GUI } = await import('lil-gui');
    const gui = new GUI({ title: 'OBSIDIAN' });
    const u = this.uniforms;
    const cam = gui.addFolder('Camera');
    cam.add(CONFIG.camera, 'speed', 0, 12, 0.1);
    cam.add(CONFIG.camera, 'damping', 0.2, 6, 0.1);
    cam.add(CONFIG.camera, 'wheelStrength', 0, 0.08, 0.001);
    cam.add(CONFIG.camera, 'tiltYaw', 0, 0.3, 0.005);
    cam.add(CONFIG.camera, 'tiltPitch', 0, 0.3, 0.005);
    const inter = gui.addFolder('Interaction');
    inter.add(u.uRadius, 'value', 0.05, 1, 0.01).name('radius');
    inter.add(u.uPush, 'value', 0, 4, 0.05).name('push');
    inter.add(u.uProxGlow, 'value', 0, 8, 0.1).name('glow');
    inter.add(CONFIG.interaction, 'lightIntensity', 0, 8, 0.1).name('cursor light');
    const tr = gui.addFolder('Transformation');
    tr.add(CONFIG.transform, 'frequency', 0.5, 6, 0.1).name('spring');
    tr.add(u.uDisperse, 'value', 0, 3, 0.05).name('disperse');
    tr.add(u.uStagger, 'value', 0, 1.5, 0.05).name('stagger');
    tr.add({ hold: false }, 'hold').name('force transform').onChange((v: boolean) => this.setHover(v));
    const glow = gui.addFolder('Glow');
    glow.add(u.uEdgeGlow, 'value', 0, 1.5, 0.01).name('edge');
    glow.add(u.uBaseGlow, 'value', 0, 2, 0.01).name('fissures');
    glow.add(u.uEmberGlow, 'value', 0, 6, 0.05).name('embers');
    glow.add(CONFIG.glow, 'horizon', 0, 3, 0.05);
    glow.addColor({ amber: '#' + u.uAmber.value.getHexString() }, 'amber').onChange((v: string) => u.uAmber.value.set(v));
    const post = gui.addFolder('Post');
    post.add(CONFIG.post, 'bloomStrength', 0, 2, 0.01);
    post.add(CONFIG.post, 'bloomHover', 0, 2, 0.01);
    post.add(this.post.bloom, 'threshold', 0, 2, 0.01);
    post.add(this.post.lens.material.uniforms.uFocus, 'value', 2, 40, 0.1).name('focus').onChange((v: number) => (u.uFocus.value = v));
    post.add(this.post.lens.material.uniforms.uEdgeBlur, 'value', 0, 1, 0.01).name('edge blur');
    post.add(this.post.finish.uniforms.uGrain, 'value', 0, 0.2, 0.001).name('grain');
    post.add(this.post.finish.uniforms.uChromatic, 'value', 0, 0.02, 0.0005).name('chromatic');
    post.add(this.post.finish.uniforms.uVignette, 'value', 0, 1, 0.01).name('vignette');
    post.add(this.renderer, 'toneMappingExposure', 0.3, 2.5, 0.01).name('exposure');
    gui.close();
  }
}
