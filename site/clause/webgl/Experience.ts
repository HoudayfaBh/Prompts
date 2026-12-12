import * as THREE from 'three';
import gsap from 'gsap';
import { CONFIG, type Quality } from '../config';
import { CATALOG, ALL_PRODUCTS, CATEGORY_LABEL, type CategoryKey, type Product } from '../data/catalog';
import { MaterialLibrary } from './materials';
import { buildEyewear, type EyewearModel } from './objects/EyewearFactory';
import { Room, fogUniforms } from './objects/Room';
import { Archive } from './objects/Archive';
import { GhostText } from './objects/GhostText';
import { CameraRig, type Shot } from './CameraRig';
import { PostFX } from './post/PostFX';
import { buildEnvironment } from './environment';

export type View = 'loading' | 'intro' | 'overview' | 'collection' | 'inspect';

export interface ExperienceEvents {
  onView(view: View, category: CategoryKey): void;
  onFocus(product: Product | null, index: number): void;
  onInspect(product: Product, index: number, total: number): void;
  onFrame(): void;
}

const tmp = new THREE.Vector3();

export class Experience {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig: CameraRig;
  view: View = 'loading';
  category: CategoryKey = 'solar';
  hovered = -1;

  private mats: MaterialLibrary;
  private models = new Map<string, EyewearModel>();
  private room!: Room;
  private archive!: Archive;
  private ghost!: GhostText;
  private post!: PostFX;
  private keyLight!: THREE.DirectionalLight;
  private focusLight!: THREE.SpotLight;
  private focusLightTarget = new THREE.Object3D();
  private timer = new THREE.Timer();
  private time = 0;
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2(9, 9);
  private pointerInside = false;
  private pointerType = 'mouse';
  private clearTimer = 0;
  private dragging = false;
  private dragMoved = 0;
  private dragLast = new THREE.Vector2();
  private yawVel = 0;
  private idleInspect = 0;
  private manualPan = 0;
  private prevView: 'overview' | 'collection' = 'overview';
  private dpr: number;
  private frameTimes: number[] = [];
  private width = 1;
  private height = 1;
  readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(container: HTMLElement, readonly quality: Quality, private events: ExperienceEvents) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(0x30343a, 1);
    this.dpr = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.75 : quality === 'medium' ? 1.3 : 1);
    this.renderer.setPixelRatio(this.dpr);
    container.appendChild(this.renderer.domElement);
    this.rig = new CameraRig(window.innerWidth / window.innerHeight);
    this.mats = new MaterialLibrary(quality !== 'low');
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      document.documentElement.classList.add('no-webgl');
    });
  }

  // ---------------------------------------------------------------- setup

  async init(progress: (p: number) => void) {
    const yieldFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
    const scene = this.scene;
    scene.environment = buildEnvironment(this.renderer);
    scene.environmentIntensity = 1;
    progress(0.08);
    await yieldFrame();

    this.room = new Room(this.quality === 'high' ? 0.5 : this.quality === 'medium' ? 0.36 : 0.25);
    scene.add(this.room.group);

    this.keyLight = new THREE.DirectionalLight(0xffeedd, 2.15);
    this.keyLight.position.set(CONFIG.room.oculus.x + 1, 9, CONFIG.room.oculus.z + 1.5);
    this.keyLight.target.position.set(0, 1.7, 0);
    scene.add(this.keyLight, this.keyLight.target);
    const fill = new THREE.DirectionalLight(0xd5e0f2, 0.6);
    fill.position.set(-4, 2.5, 8);
    scene.add(fill);
    scene.add(new THREE.HemisphereLight(0xd8e0ec, 0x5a5550, 0.35));
    this.focusLight = new THREE.SpotLight(0xffffff, 0, 0, 0.32, 1, 2);
    this.focusLight.position.set(0.8, 4, 3);
    this.focusLight.target = this.focusLightTarget;
    scene.add(this.focusLight, this.focusLightTarget);
    progress(0.15);

    // Build all 24 frames up front (geometry generation is fast; we yield between them).
    for (let i = 0; i < ALL_PRODUCTS.length; i++) {
      const p = ALL_PRODUCTS[i];
      this.models.set(p.id, buildEyewear(p.spec, this.mats));
      progress(0.15 + (0.55 * (i + 1)) / ALL_PRODUCTS.length);
      if (i % 3 === 2) await yieldFrame();
    }

    this.archive = new Archive(this.mats, CATALOG.solar.length);
    this.archive.setProducts(CATALOG.solar, this.models);
    scene.add(this.archive.group);

    const g = CONFIG.palette.ghost;
    this.ghost = new GhostText(11, 2.9, new THREE.Color(g[0], g[1], g[2]));
    this.ghost.group.position.set(0, 3.5, -2.9);
    scene.add(this.ghost.group);

    this.post = new PostFX(this.renderer, scene, this.rig.camera, this.quality);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.bindInput();

    // Pre-compile every material variant (incl. the optic set, off-stage) to avoid hitches.
    this.rig.set(this.introShot());
    const offstage = new THREE.Group();
    CATALOG.optic.forEach((p, i) => {
      const m = this.models.get(p.id)!;
      const holder = new THREE.Group();
      holder.position.set(i * 0.5, 1.5, -1);
      holder.add(m.root);
      offstage.add(holder);
    });
    scene.add(offstage);
    progress(0.8);
    await this.renderer.compileAsync(scene, this.rig.camera);
    this.archive.update(1 / 60, 0);
    this.rig.update(1 / 60, 0);
    this.post.render(0, 0);
    scene.remove(offstage);
    CATALOG.optic.forEach((p) => {
      const m = this.models.get(p.id)!;
      m.root.removeFromParent();
    });
    progress(1);
  }

  // ---------------------------------------------------------------- shots

  private portrait() {
    return this.width / this.height < 0.9;
  }

  introShot = (): Shot => {
    const p = this.portrait();
    return {
      pos: new THREE.Vector3(p ? -3.4 : -4.3, 1.42, p ? 5.2 : 2.7),
      target: new THREE.Vector3(p ? 0.4 : 1.1, p ? 1.55 : 2.05, -0.9),
      fov: p ? 44 : 36,
      focus: new THREE.Vector3(-1.95, 1.76, 0),
      aperture: 24,
    };
  };

  overviewShot = (): Shot => {
    const p = this.portrait();
    const d = THREE.MathUtils.clamp(this.distFor(p ? 3.6 : CONFIG.camera.overviewWidth), 4, 10.6);
    return {
      pos: new THREE.Vector3(0, 1.92, d),
      target: new THREE.Vector3(0, 1.94, 0),
      fov: CONFIG.camera.fov,
      focus: new THREE.Vector3(0, 1.76, 0),
      aperture: 8,
    };
  };

  collectionShot = (): Shot => {
    const p = this.portrait();
    const d = THREE.MathUtils.clamp(this.distFor(p ? 1.9 : CONFIG.camera.collectionWidth), 3, 9);
    return {
      pos: new THREE.Vector3(0, 1.86, d),
      target: new THREE.Vector3(0, 2.0, 0),
      fov: CONFIG.camera.fov,
      focus: new THREE.Vector3(this.rig.panTarget, 1.76, 0),
      aperture: 13,
    };
  };

  inspectShot = (i: number) => (): Shot => {
    const p = this.portrait();
    const rest = this.archive.restingPoint(i, new THREE.Vector3());
    const off = p ? 0 : 0.42;
    const d = p ? 2.8 : 2.3;
    return {
      pos: new THREE.Vector3(rest.x + off, p ? 1.5 : 1.8, d),
      target: new THREE.Vector3(rest.x + off, p ? 1.5 : 1.75, 0),
      fov: p ? 38 : CONFIG.camera.fov,
      focus: new THREE.Vector3(rest.x, rest.y, 0.22),
      aperture: 34,
    };
  };

  private distFor(width: number) {
    const v = Math.tan(THREE.MathUtils.degToRad(CONFIG.camera.fov) / 2);
    return width / 2 / (v * (this.width / this.height));
  }

  private panRange() {
    if (this.view !== 'collection' && this.view !== 'overview') return 0;
    const shot = this.view === 'collection' ? this.collectionShot() : this.overviewShot();
    const visibleHalf = shot.pos.z * Math.tan(THREE.MathUtils.degToRad(shot.fov) / 2) * (this.width / this.height);
    return Math.max(0, this.archive.halfSpan + 0.55 - visibleHalf);
  }

  // ---------------------------------------------------------------- flow

  /** Put the scene in its pre-reveal state (faded to the loader colour, defocused). */
  prepareReveal() {
    this.ghost.set('clause', 0.85, true);
    const intro = this.introShot();
    this.rig.set({ ...intro, pos: intro.pos.clone().add(new THREE.Vector3(-1.2, 0.35, 1.6)) });
    this.rig.blur = 16;
    this.post.final.uniforms.uFade.value = 0;
  }

  /** Loader gone → fade up, pull focus and settle into the intro shot. */
  reveal() {
    this.view = 'intro';
    this.rig.to(this.introShot, { duration: this.reduced ? 0.8 : 3.4, ease: 'power2.out' });
    this.rig.drift = this.reduced ? 0 : 0.18;
    gsap.to(this.rig, { blur: 0, duration: this.reduced ? 0.6 : 2.8, ease: 'power2.out' });
    gsap.to(this.post.final.uniforms.uFade, { value: 1, duration: 1.6, ease: 'power1.out' });
    this.events.onView('intro', this.category);
  }

  explore() {
    if (this.view !== 'intro') return;
    this.setView('overview');
    this.rig.drift = 0;
    this.ghost.set('archive', 1);
    this.rig.to(this.overviewShot, {
      duration: this.reduced ? 0.9 : 2.7,
      ease: 'power3.inOut',
      via: this.reduced ? undefined : new THREE.Vector3(-3.6, 2.5, 8.2),
    });
    this.pulseBlur(5, 2.2);
  }

  goIntro() {
    this.archive.setFocus(-1, 'none');
    this.setHover(-1);
    this.setView('intro');
    this.ghost.set('clause', 0.85);
    this.rig.panTarget = 0;
    this.rig.to(this.introShot, { duration: this.reduced ? 0.9 : 2.4, ease: 'power3.inOut', via: this.reduced ? undefined : new THREE.Vector3(-4.5, 2.1, 8) });
    this.rig.drift = this.reduced ? 0 : 0.18;
  }

  goOverview() {
    if (this.view === 'inspect') this.closeInspect(false);
    this.setView('overview');
    this.ghost.set('archive', 1);
    this.rig.panTarget = 0;
    this.rig.to(this.overviewShot, { duration: this.reduced ? 0.8 : 1.9, ease: 'power3.inOut' });
  }

  async goCollection(cat: CategoryKey) {
    if (this.archive.swapping) return;
    const wasInspect = this.view === 'inspect';
    if (wasInspect) this.closeInspect(false);
    const changed = cat !== this.category;
    this.category = cat;
    const enter = wasInspect || this.view !== 'collection';
    this.setView('collection');
    this.ghost.set(`${CATEGORY_LABEL[cat].toLowerCase()} /\nframes`, 1);
    if (enter) this.rig.to(this.collectionShot, { duration: this.reduced ? 0.8 : 2.0, ease: 'power3.inOut' });
    if (changed) {
      this.setHover(-1);
      await this.archive.swap(CATALOG[cat], this.models, this.reduced);
    }
  }

  inspect(i: number) {
    if (i < 0 || this.archive.swapping) return;
    if (this.view === 'overview' || this.view === 'collection') this.prevView = this.view;
    this.archive.setFocus(i, 'inspect');
    this.hovered = i;
    this.rig.panTarget = 0;
    this.manualPan = 0;
    this.idleInspect = 0;
    this.yawVel = 0;
    this.view = 'inspect';
    this.rig.to(this.inspectShot(i), { duration: this.reduced ? 0.7 : 1.55, ease: 'power3.inOut' });
    this.events.onView('inspect', this.category);
    this.events.onInspect(this.archive.slots[i].product, i, this.archive.slots.length);
  }

  step(dir: number) {
    if (this.view !== 'inspect') return;
    const n = this.archive.slots.length;
    this.inspect((this.archive.focus + dir + n) % n);
  }

  closeInspect(animate = true) {
    if (this.view !== 'inspect') return;
    const i = this.archive.focus;
    this.archive.setFocus(i, 'hover');
    this.view = this.prevView;
    if (animate) {
      this.rig.to(this.prevView === 'collection' ? this.collectionShot : this.overviewShot, { duration: this.reduced ? 0.7 : 1.5, ease: 'power3.inOut' });
      this.events.onView(this.view, this.category);
    }
    this.hovered = -1;
    this.setHover(i);
  }

  back() {
    if (this.view === 'inspect') this.closeInspect();
    else if (this.view === 'collection') this.goOverview();
    else if (this.view === 'overview') this.goIntro();
  }

  private setView(v: View) {
    this.view = v;
    this.events.onView(v, this.category);
  }

  private pulseBlur(amount: number, duration: number) {
    if (this.reduced) return;
    gsap.timeline()
      .to(this.rig, { blur: amount, duration: duration * 0.4, ease: 'power2.in' })
      .to(this.rig, { blur: 0, duration: duration * 0.6, ease: 'power2.out' });
  }

  // ---------------------------------------------------------------- input

  private canHover() {
    return (this.view === 'overview' || this.view === 'collection') && !this.archive.swapping;
  }

  setHover(i: number) {
    if (i === this.hovered) return;
    this.hovered = i;
    if (this.view !== 'inspect') this.archive.setFocus(i, i >= 0 ? 'hover' : 'none');
    this.events.onFocus(i >= 0 ? this.archive.slots[i].product : null, i);
  }

  /** Keyboard / DOM driven focus (index labels are buttons). */
  focusIndex(i: number) {
    if (!this.canHover()) return;
    this.setHover(THREE.MathUtils.clamp(i, 0, this.archive.slots.length - 1));
  }

  private bindInput() {
    const el = this.renderer.domElement;
    const toNdc = (e: PointerEvent) => {
      this.ndc.set((e.clientX / this.width) * 2 - 1, -(e.clientY / this.height) * 2 + 1);
    };
    window.addEventListener('pointermove', (e) => {
      this.pointerType = e.pointerType;
      toNdc(e);
      this.rig.setPointer(this.ndc.x, this.ndc.y);
      this.archive.pointer.copy(this.ndc);
      this.pointerInside = e.target === el;
      if (this.dragging) {
        const dx = e.clientX - this.dragLast.x;
        const dy = e.clientY - this.dragLast.y;
        this.dragLast.set(e.clientX, e.clientY);
        this.dragMoved += Math.abs(dx) + Math.abs(dy);
        if (this.view === 'inspect') {
          this.archive.userYaw += dx * 0.009;
          this.archive.userPitch = THREE.MathUtils.clamp(this.archive.userPitch + dy * 0.005, -0.55, 0.55);
          this.yawVel = dx * 0.009 * 60;
          this.idleInspect = 0;
        } else if (e.pointerType !== 'mouse') {
          this.manualPan -= dx * 0.006;
        }
      }
    });
    el.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragMoved = 0;
      this.dragLast.set(e.clientX, e.clientY);
      this.pointerType = e.pointerType;
      toNdc(e);
      el.setPointerCapture(e.pointerId);
      if (this.view === 'inspect') el.classList.add('is-grabbing');
    });
    const up = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      el.classList.remove('is-grabbing');
      if (this.dragMoved > 8) return;
      // treat as a tap / click
      toNdc(e);
      if (this.canHover()) {
        const hit = this.pick();
        if (hit >= 0) {
          if (e.pointerType !== 'mouse' && hit !== this.hovered) this.setHover(hit);
          else this.inspect(hit);
        } else if (e.pointerType !== 'mouse') this.setHover(-1);
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', () => (this.dragging = false));
    el.addEventListener('pointerleave', () => {
      this.pointerInside = false;
    });
    window.addEventListener('wheel', (e) => {
      if (this.view === 'collection' || this.view === 'overview') this.manualPan += (e.deltaX + e.deltaY) * 0.0025;
    }, { passive: true });
  }

  private pick(): number {
    this.raycaster.setFromCamera(this.ndc, this.rig.camera);
    const hits = this.raycaster.intersectObjects(this.archive.hitboxes, false);
    if (!hits.length) return -1;
    // prefer the currently focused frame where boxes overlap (hysteresis)
    const ids = hits.map((h) => h.object.userData.slot as number);
    return ids.includes(this.hovered) ? this.hovered : ids[0];
  }

  // ---------------------------------------------------------------- loop

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setSize(this.width, this.height);
    this.rig.camera.aspect = this.width / this.height;
    this.rig.camera.updateProjectionMatrix();
    this.post.setSize(this.width, this.height, this.dpr);
    this.room.setSize(this.width * this.dpr, this.height * this.dpr);
  }

  project(world: THREE.Vector3, out: { x: number; y: number; visible: boolean }) {
    tmp.copy(world).project(this.rig.camera);
    out.x = (tmp.x * 0.5 + 0.5) * this.width;
    out.y = (-tmp.y * 0.5 + 0.5) * this.height;
    out.visible = tmp.z < 1 && tmp.x > -1.2 && tmp.x < 1.2;
    return out;
  }

  vec(x = 0, y = 0, z = 0) {
    return new THREE.Vector3(x, y, z);
  }

  labelPoint(i: number, out: THREE.Vector3) {
    return this.archive.labelPoint(i, out);
  }
  get slotCount() {
    return this.archive.slots.length;
  }
  slotProduct(i: number) {
    return this.archive.slots[i].product;
  }
  get focusIndexValue() {
    return this.archive.focus;
  }

  start() {
    this.timer.connect(document);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private frame() {
    this.timer.update();
    const raw = this.timer.getDelta();
    const dt = Math.min(Math.max(raw, 1e-4), 1 / 30);
    this.time += dt;
    const t = this.time;

    // pan (pointer-driven on desktop, drag/wheel elsewhere)
    const range = this.panRange();
    this.manualPan = THREE.MathUtils.clamp(this.manualPan, -range, range);
    if (this.view === 'collection' || this.view === 'overview') {
      const pointerPan = this.pointerType === 'mouse' ? THREE.MathUtils.clamp(this.ndc.x, -1, 1) * range * 0.9 : 0;
      this.rig.panTarget = THREE.MathUtils.clamp(pointerPan + this.manualPan, -range, range);
    } else this.rig.panTarget = 0;

    // hover
    if (this.canHover()) {
      const hit = this.pointerInside && this.pointerType === 'mouse' ? this.pick() : this.pointerType === 'mouse' ? -1 : this.hovered;
      if (hit >= 0) {
        this.clearTimer = 0;
        this.setHover(hit);
      } else if (this.hovered >= 0 && this.pointerType === 'mouse') {
        this.clearTimer += dt;
        if (this.clearTimer > 0.28) this.setHover(-1);
      }
    }

    // inspect inertia + idle turntable
    if (this.view === 'inspect' && !this.dragging) {
      this.yawVel *= Math.exp(-dt * 3);
      this.archive.userYaw += this.yawVel * dt;
      this.idleInspect += dt;
      if (this.idleInspect > 2.5 && !this.reduced) this.archive.userYaw += dt * 0.32 * Math.min(1, (this.idleInspect - 2.5) / 1.5);
      this.archive.userPitch *= Math.exp(-dt * 0.8);
    }

    this.archive.update(dt, t);
    this.rig.update(dt, t);

    // focus light rides with the focused frame
    const f = this.archive.focus;
    const targetI = f >= 0 ? (this.view === 'inspect' ? 34 : 16) : 0;
    this.focusLight.intensity += (targetI - this.focusLight.intensity) * (1 - Math.exp(-dt * 4));
    if (f >= 0) {
      this.archive.centerPoint(f, tmp);
      this.focusLightTarget.position.lerp(tmp, 1 - Math.exp(-dt * 8));
      this.focusLight.position.set(this.focusLightTarget.position.x + 0.9, 3.9, 3.1);
    }

    const dof = this.post.dof.uniforms;
    dof.uFocus.value = this.rig.focusDistance;
    dof.uAperture.value = this.rig.shot.aperture;
    dof.uBlur.value = this.rig.blur;
    this.room.update(t, this.rig.focusDistance, this.rig.shot.aperture * 0.4, this.dpr * (this.height / 1080));

    this.post.render(dt, t);
    this.events.onFrame();
    this.adapt(raw);
  }

  /** Drop resolution if we keep missing frames. */
  private adapt(dt: number) {
    // Ignore the first seconds (shader warm-up, loader fade) and stalls such as tab switches.
    if (this.time < 4 || dt > 0.25) return;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    if (avg > 1 / 40 && this.dpr > 0.75) {
      this.dpr = Math.max(0.75, this.dpr - 0.2);
      this.renderer.setPixelRatio(this.dpr);
      this.resize();
    }
  }

  /** Live tuning panel (?debug). */
  async debug() {
    const { default: GUI } = await import('lil-gui');
    const gui = new GUI({ title: 'CLAUSE — tuning' });
    const f = this.post.final.uniforms;
    const post = gui.addFolder('Post');
    post.add(f.uExposure, 'value', 0.5, 2, 0.01).name('exposure');
    post.add(f.uGrain, 'value', 0, 0.15, 0.005).name('grain');
    post.add(f.uVignette, 'value', 0, 1, 0.01).name('vignette');
    post.add(f.uAberration, 'value', 0, 0.006, 0.0001).name('aberration');
    post.add(this.post.bloom, 'strength', 0, 1.5, 0.01).name('bloom');
    post.add(this.post.bloom, 'threshold', 0, 2, 0.01).name('bloom threshold');
    const dof = gui.addFolder('Depth of field');
    dof.add(this.post.dof.uniforms.uMaxCoc, 'value', 4, 40, 1).name('max blur px');
    dof.add(this.rig.shot, 'aperture', 0, 60, 0.5).name('aperture (current shot)').listen();
    const fog = gui.addFolder('Atmosphere');
    fog.add(fogUniforms.uFogDensity, 'value', 0, 0.12, 0.001).name('fog density');
    fog.addColor(fogUniforms.uFogColor, 'value').name('fog colour');
    fog.add(this.keyLight, 'intensity', 0, 6, 0.05).name('key light');
    fog.add(this.scene, 'environmentIntensity', 0, 3, 0.05).name('reflections');
    gui.close();
  }
}
