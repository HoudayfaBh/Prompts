import * as THREE from 'three';
import { CONFIG } from '../config';
import { clamp, damp, pathCurvature, pathX, pathY, smoothstep } from './world';

/**
 * Continuous flight along the winding path. Velocity is damped towards a
 * target made of an idle cruise speed plus a decaying wheel/touch boost; the
 * hover transformation scales everything down to a full stop.
 */
export class CameraRig {
  z = 0;
  velocity = 0;
  private boost = 0;
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private readonly look = new THREE.Vector3();

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly reducedMotion: boolean,
  ) {
    // Start a little back so the intro glides into the first frame.
    this.z = 40;
    this.velocity = reducedMotion ? 0 : CONFIG.camera.speed * 4;
  }

  /** Positive = forward. Called from wheel, touch drag and keys. */
  addImpulse(amount: number) {
    const C = CONFIG.camera;
    const k = this.reducedMotion ? 0.4 : 1;
    this.boost = clamp(this.boost + amount * k, -C.maxBoost, C.maxBoost);
  }

  update(dt: number, mouse: THREE.Vector2, mouseActive: number, transform: number, time: number) {
    const C = CONFIG.camera;
    const motion = this.reducedMotion ? 0.35 : 1;
    const hold = 1 - smoothstep(0.0, 0.75, transform);

    this.boost *= Math.exp(-C.boostDecay * dt);
    const target = (C.speed * motion + this.boost) * hold;
    this.velocity = damp(this.velocity, target, C.damping, dt);
    this.z -= this.velocity * dt;

    const z = this.z;
    const bob = this.reducedMotion ? 0 : Math.sin(time * 0.35) * 0.08 + Math.sin(time * 0.17 + 1.3) * 0.06;
    this.camera.position.set(pathX(z), pathY(z) + C.height + bob, z);

    const lz = z - C.lookAhead;
    this.look.set(pathX(lz), pathY(lz) + C.height - C.lookDip, lz);
    this.camera.lookAt(this.look);

    // gentle cursor-driven tilt and banking into the curves
    const m = mouseActive;
    this.yaw = damp(this.yaw, -mouse.x * C.tiltYaw * m, 2.2, dt);
    this.pitch = damp(this.pitch, mouse.y * C.tiltPitch * m, 2.2, dt);
    const bank = clamp(pathCurvature(z - 8) * C.bank * 3.2, -0.07, 0.07) * motion;
    this.roll = damp(this.roll, bank, 1.2, dt);
    this.camera.rotateY(this.yaw);
    this.camera.rotateX(this.pitch);
    this.camera.rotateZ(this.roll);
  }
}
