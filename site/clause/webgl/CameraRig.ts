import * as THREE from 'three';
import gsap from 'gsap';
import { CONFIG } from '../config';

/**
 * Cinematic camera. A "shot" is (position, look target, fov, focus point,
 * aperture). `to()` travels between shots along a curved path (optional via
 * point) with GSAP; goals can be functions so moving targets (a frame that
 * is still sliding along the rail) are tracked while travelling.
 * On top of the shot sit springs for pointer parallax and horizontal pan.
 */
export interface Shot {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
  focus: THREE.Vector3;
  aperture: number;
}

type ShotSource = Shot | (() => Shot);

const resolve = (s: ShotSource) => (typeof s === 'function' ? s() : s);
const cloneShot = (s: Shot): Shot => ({ pos: s.pos.clone(), target: s.target.clone(), fov: s.fov, focus: s.focus.clone(), aperture: s.aperture });

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  readonly shot: Shot;
  private goal: ShotSource | null = null;
  private tween: gsap.core.Tween | null = null;
  private follow = 0;

  /** Pointer in −1..1, smoothed. */
  private pointer = new THREE.Vector2();
  private pointerS = new THREE.Vector2();
  parallax = 1;
  /** Horizontal pan, set by the experience, smoothed here. */
  panTarget = 0;
  private pan = 0;
  /** Idle drift amplitude (intro). */
  drift = 0;
  focusDistance = 5;
  blur = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, aspect, 0.05, 80);
    this.shot = {
      pos: new THREE.Vector3(0, 1.8, 9),
      target: new THREE.Vector3(0, 1.8, 0),
      fov: CONFIG.camera.fov,
      focus: new THREE.Vector3(0, 1.8, 0),
      aperture: 10,
    };
  }

  setPointer(x: number, y: number) {
    this.pointer.set(x, y);
  }

  /** Jump instantly. */
  set(s: ShotSource) {
    this.tween?.kill();
    const r = resolve(s);
    Object.assign(this.shot, cloneShot(r));
    this.goal = s;
    this.follow = 1;
  }

  to(s: ShotSource, opts: { duration?: number; ease?: string; via?: THREE.Vector3; delay?: number } = {}) {
    this.tween?.kill();
    const from = cloneShot(this.shot);
    const p = { t: 0 };
    const via = opts.via;
    this.goal = s;
    this.follow = 0;
    const tmp = new THREE.Vector3();
    this.tween = gsap.to(p, {
      t: 1,
      duration: opts.duration ?? 1.8,
      ease: opts.ease ?? 'power3.inOut',
      delay: opts.delay ?? 0,
      onUpdate: () => {
        const g = resolve(s);
        const t = p.t;
        if (via) {
          // quadratic Bézier from → via → goal
          const a = (1 - t) * (1 - t);
          const b = 2 * (1 - t) * t;
          const c = t * t;
          this.shot.pos.copy(from.pos).multiplyScalar(a).add(tmp.copy(via).multiplyScalar(b)).add(tmp.copy(g.pos).multiplyScalar(c));
        } else this.shot.pos.lerpVectors(from.pos, g.pos, t);
        this.shot.target.lerpVectors(from.target, g.target, t);
        this.shot.focus.lerpVectors(from.focus, g.focus, t);
        this.shot.fov = THREE.MathUtils.lerp(from.fov, g.fov, t);
        this.shot.aperture = THREE.MathUtils.lerp(from.aperture, g.aperture, t);
      },
      onComplete: () => {
        this.follow = 1;
      },
    });
    return this.tween;
  }

  update(dt: number, time: number) {
    // After arriving, keep tracking a moving goal smoothly.
    if (this.follow > 0 && this.goal) {
      const g = resolve(this.goal);
      const k = 1 - Math.exp(-dt * 5);
      this.shot.pos.lerp(g.pos, k);
      this.shot.target.lerp(g.target, k);
      this.shot.focus.lerp(g.focus, k);
      this.shot.fov += (g.fov - this.shot.fov) * k;
      this.shot.aperture += (g.aperture - this.shot.aperture) * k;
    }

    const kp = 1 - Math.exp(-dt * 2.6);
    this.pointerS.lerp(this.pointer, kp);
    this.pan += (this.panTarget - this.pan) * (1 - Math.exp(-dt * 3.2));

    const cam = this.camera;
    const P = CONFIG.camera.parallax * this.parallax;
    const fwd = new THREE.Vector3().subVectors(this.shot.target, this.shot.pos).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, cam.up).normalize();
    const dx = this.pointerS.x * P + Math.sin(time * 0.13) * this.drift;
    const dy = this.pointerS.y * P * 0.45 + Math.sin(time * 0.21 + 1) * this.drift * 0.35;
    cam.position.copy(this.shot.pos).addScaledVector(right, dx + this.pan).y += dy;
    const look = this.shot.target.clone().addScaledVector(right, dx * 0.35 + this.pan);
    look.y += dy * 0.3;
    cam.lookAt(look);
    if (Math.abs(cam.fov - this.shot.fov) > 1e-3) {
      cam.fov = this.shot.fov;
      cam.updateProjectionMatrix();
    }
    this.focusDistance = cam.position.distanceTo(this.shot.focus);
  }

  /** Camera distance needed to show `width` world units horizontally. */
  distanceForWidth(width: number) {
    const v = Math.tan(THREE.MathUtils.degToRad(this.shot.fov) / 2);
    return width / 2 / (v * this.camera.aspect);
  }
}
