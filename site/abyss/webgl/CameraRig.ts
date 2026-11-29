import * as THREE from 'three';
import { CONFIG } from '../config';
import { clamp, damp, pathX, pathXCurvature, pathY } from './world';

/**
 * Continuous, gently winding flight along the path. Idle drift moves forward;
 * wheel / touch impulses add a boost (positive or negative, so the flight can
 * reverse) that decays back to the idle speed. Hovering the explore button
 * eases the speed to a complete stop. All motion is damped.
 */
export class CameraRig {
  travel = 0;
  speed = 0;
  private boost = 0;
  private hold = 0; // 0 = flying, 1 = stopped for the transformation
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private readonly look = new THREE.Vector3();

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly reducedMotion: boolean,
  ) {}

  addImpulse(amount: number) {
    const C = CONFIG.camera;
    this.boost = clamp(this.boost + amount, -C.maxBoost, C.maxBoost);
  }

  update(dt: number, mouse: THREE.Vector2, mouseActive: number, hovering: boolean, time: number) {
    const C = CONFIG.camera;
    const motion = this.reducedMotion ? 0.35 : 1;

    this.hold = damp(this.hold, hovering ? 1 : 0, C.hoverStopDamping, dt);
    if (hovering && this.hold > 0.999) this.hold = 1;
    this.boost = damp(this.boost, 0, C.boostDecay, dt);
    const free = 1 - this.hold;
    const target = (C.speed * motion + this.boost) * free;
    this.speed = damp(this.speed, target, C.damping, dt);
    if (this.hold === 1 && Math.abs(this.speed) < 1e-3) this.speed = 0; // a genuine stop
    this.travel += this.speed * dt;

    const s = this.travel;
    const bob = this.reducedMotion ? 0 : Math.sin(time * 0.31) * 0.12;
    this.camera.position.set(pathX(s), pathY(s) + bob, -s);
    const ahead = s + C.lookAhead;
    this.look.set(pathX(ahead), pathY(ahead) - 0.6, -ahead);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.look);

    // cursor-driven tilt (gentle, damped) and banking into the curves
    const tilt = this.reducedMotion ? 0.25 : 1;
    this.yaw = damp(this.yaw, -mouse.x * C.tiltYaw * mouseActive * tilt, C.tiltDamping, dt);
    this.pitch = damp(this.pitch, mouse.y * C.tiltPitch * mouseActive * tilt, C.tiltDamping, dt);
    const bank = clamp(pathXCurvature(s + C.lookAhead * 0.5) * C.bank, -0.12, 0.12) * motion;
    this.roll = damp(this.roll, bank + Math.sin(time * 0.17) * 0.012 * motion, 1.2, dt);
    this.camera.rotateY(this.yaw);
    this.camera.rotateX(this.pitch);
    this.camera.rotateZ(this.roll);
    this.camera.updateMatrixWorld();
  }
}
