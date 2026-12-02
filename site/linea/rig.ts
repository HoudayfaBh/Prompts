// The camera: three kinds of resting pose (the whole train, one car, one seat) and curved flights between them.
import * as THREE from 'three';
import type { Seat } from './data';
import { frames, R } from './layout';

export interface Pose { pos: THREE.Vector3; quat: THREE.Quaternion; fov: number; near: number; focus: number; aperture: number }

const m4 = new THREE.Matrix4();
const look = (pos: THREE.Vector3, target: THREE.Vector3, up: THREE.Vector3, fov: number, near: number, aperture: number): Pose => {
  m4.lookAt(pos, target, up);
  return { pos, quat: new THREE.Quaternion().setFromRotationMatrix(m4), fov, near, focus: pos.distanceTo(target), aperture };
};
const Y = new THREE.Vector3(0, 1, 0);

const onArc = (phi: number, r: number, y: number) => new THREE.Vector3(Math.sin(phi) * r, y, Math.cos(phi) * r);

/** The opening picture: low over the water, outside the curve, the nose closest, the train sweeping away. */
export function overviewPose(aspect: number, light: boolean): Pose {
  if (aspect < 1) {
    // portrait, also found by search: by the front nose, looking back along the train as it climbs the screen
    const fov = 50;
    const pos = onArc(-0.9, 170, 20 * Math.max(1, 0.5 / aspect));
    const toward = onArc(0.3, R, 0).sub(pos);
    const az = Math.atan2(toward.x, toward.z);
    const pitch = -Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * 0.52);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(pitch), Math.sin(pitch), Math.cos(az) * Math.cos(pitch));
    return look(pos, pos.clone().addScaledVector(dir, toward.length()), Y, fov, 2, 0);
  }
  // Found by search (see README): inside the curve, past the front nose, looking back across it. The train wraps round the
  // view like the stands of a stadium with its open side towards you, the nearest cars seen from 20 degrees up,
  // and the horizon sits 28% down so the Alps and the title have the sky.
  const fov = 50;
  const k = Math.max(1, 1.5 / aspect);
  const pos = onArc(-1.26, 90 + (k - 1) * 40, 35 * k);
  const toward = onArc(-0.15, R, 0).sub(pos);
  const az = Math.atan2(toward.x, toward.z);
  const pitch = -Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * 0.44);
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(pitch), Math.sin(pitch), Math.cos(az) * Math.cos(pitch));
  const target = pos.clone().addScaledVector(dir, toward.length());
  return look(pos, target, Y, fov, 2, light ? 0 : 1.3);
}

/** Where the opening flight starts: skimming the water beside the nose. */
export function introPose(aspect: number): Pose {
  const pos = onArc(-0.86, R - 16, 1.4);
  const target = onArc(-0.5, R, 0.6);
  return look(pos, target, Y, aspect < 1 ? 60 : 40, 0.5, 0);
}

export function carPose(ci: number, aspect: number, light: boolean): Pose {
  const f = frames[ci];
  const narrow = aspect < 0.9;
  const fov = narrow ? 42 : 30;
  const toWorld = (v: THREE.Vector3) => v.applyQuaternion(f.quat).add(f.pos);
  if (narrow) {
    // portrait: the car runs up the screen, front at the top
    const h = 24 / Math.tan(THREE.MathUtils.degToRad(fov / 2)) / 2 * 1.5;
    const pos = toWorld(new THREE.Vector3(-2, h, 5.5));
    const target = toWorld(new THREE.Vector3(0.2, 0, 0));
    const up = new THREE.Vector3(1, 0, 0).applyQuaternion(f.quat);
    return look(pos, target, up, fov, 0.5, light ? 0 : 3.2);
  }
  const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect);
  const d = 14.6 / Math.tan(hfov / 2);
  const dir = new THREE.Vector3(0, 0.86, 0.52).normalize();
  const target = toWorld(new THREE.Vector3(0.0, 0.2, -0.25));
  const pos = target.clone().add(dir.applyQuaternion(f.quat).multiplyScalar(d));
  return look(pos, target, Y, fov, 0.5, light ? 0 : 3.6);
}

export function seatPose(ci: number, s: Seat, yaw: number, pitch: number, aspect: number): Pose {
  const f = frames[ci];
  const eye = new THREE.Vector3(s.x - s.facing * 0.16, 1.24, s.z * 0.96);
  const side = Math.sign(s.z);
  const y0 = (s.window ? 0.66 : 0.42) * side * s.facing + yaw;
  const p0 = -0.07 + pitch;
  const dir = new THREE.Vector3(s.facing * Math.cos(y0) * Math.cos(p0), Math.sin(p0), Math.sin(y0) * Math.cos(p0) * s.facing);
  // y0 is measured so that +side turns towards the window whichever way the seat faces
  const pos = eye.clone().applyQuaternion(f.quat).add(f.pos);
  const target = eye.clone().add(dir).applyQuaternion(f.quat).add(f.pos);
  return look(pos, target, Y, aspect < 0.9 ? 74 : 66, 0.03, 0);
}

export const ease = {
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  expo: (t: number) => (t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2),
  quint: (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - Math.pow(-2 * t + 2, 5) / 2),
};

interface Flight {
  from: Pose; to: () => Pose; t: number; dur: number;
  lift: number;                 // how far the middle of the path rises (m)
  bend: (a: Pose, b: Pose) => [THREE.Vector3, THREE.Vector3];
  easing: (t: number) => number;
  turnLate: number;             // > 1 delays the turn of the head
  done?: () => void;
}

export class Rig {
  cam: THREE.PerspectiveCamera;
  rest: () => Pose;
  flight: Flight | null = null;
  sway = new THREE.Vector2();       // -1..1, from the pointer
  swayNow = new THREE.Vector2();
  swayAmount = 1;
  current: Pose;
  constructor(cam: THREE.PerspectiveCamera, rest: () => Pose) {
    this.cam = cam;
    this.rest = rest;
    this.current = rest();
  }
  get busy() { return !!this.flight; }

  fly(to: () => Pose, o: Partial<Omit<Flight, 'from' | 'to' | 't'>> = {}) {
    const from = this.snapshot();
    this.rest = to;
    this.flight = {
      from, to, t: 0, dur: o.dur ?? 1.6, lift: o.lift ?? 0, easing: o.easing ?? ease.quint, turnLate: o.turnLate ?? 1,
      bend: o.bend ?? ((a, b) => {
        const up = new THREE.Vector3(0, (o.lift ?? 0), 0);
        return [a.pos.clone().lerp(b.pos, 0.33).add(up), a.pos.clone().lerp(b.pos, 0.66).add(up)];
      }),
      done: o.done,
    };
  }
  snapshot(): Pose {
    return { pos: this.cam.position.clone(), quat: this.cam.quaternion.clone(), fov: this.cam.fov, near: this.cam.near, focus: this.current.focus, aperture: this.current.aperture };
  }

  update(dt: number) {
    const k = 1 - Math.exp(-dt * 3.2);
    this.swayNow.lerp(this.sway, k);
    let p: Pose;
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.dur);
      const e = f.easing(f.t);
      const b = f.to();
      const [c1, c2] = f.bend(f.from, b);
      const u = 1 - e;
      const pos = new THREE.Vector3()
        .addScaledVector(f.from.pos, u * u * u)
        .addScaledVector(c1, 3 * u * u * e)
        .addScaledVector(c2, 3 * u * e * e)
        .addScaledVector(b.pos, e * e * e);
      const qt = Math.pow(e, f.turnLate);
      const quat = f.from.quat.clone().slerp(b.quat, qt);
      p = {
        pos, quat,
        fov: THREE.MathUtils.lerp(f.from.fov, b.fov, e),
        near: Math.exp(THREE.MathUtils.lerp(Math.log(f.from.near), Math.log(b.near), e)),
        focus: THREE.MathUtils.lerp(f.from.focus, b.focus, e),
        aperture: THREE.MathUtils.lerp(f.from.aperture, b.aperture, e),
      };
      if (f.t >= 1) { this.flight = null; f.done?.(); }
    } else {
      p = this.rest();
    }
    this.current = p;
    // pointer sway: orbit a little around the point being looked at
    const sw = this.flight ? 0 : this.swayAmount;
    const orbit = new THREE.Quaternion().setFromEuler(new THREE.Euler(-this.swayNow.y * 0.035 * sw, -this.swayNow.x * 0.06 * sw, 0, 'YXZ'));
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(p.quat);
    const pivot = p.pos.clone().addScaledVector(fwd, p.focus);
    const off = p.pos.clone().sub(pivot);
    const worldOrbit = p.quat.clone().multiply(orbit).multiply(p.quat.clone().invert());
    off.applyQuaternion(worldOrbit);
    this.cam.position.copy(pivot).add(off);
    this.cam.quaternion.copy(worldOrbit).multiply(p.quat);
    if (this.cam.fov !== p.fov || this.cam.near !== p.near) {
      this.cam.fov = p.fov; this.cam.near = p.near; this.cam.far = Math.max(1200, p.near * 20000);
      this.cam.updateProjectionMatrix();
    }
    this.cam.updateMatrixWorld();
  }
}

/** After holding a seat: three quarters of the car, the seat left of centre, the ticket on the right. */
export function holdPose(ci: number, s: Seat, aspect: number, light: boolean): Pose {
  const f = frames[ci];
  const toWorld = (v: THREE.Vector3) => v.applyQuaternion(f.quat).add(f.pos);
  const seat = toWorld(new THREE.Vector3(s.x, 0.7, s.z));
  if (aspect < 0.9) {
    const pos = toWorld(new THREE.Vector3(s.x - 5.5, 15, 7));
    const target = toWorld(new THREE.Vector3(s.x + 1.5, 0, 0.4));
    return look(pos, target, Y, 44, 0.3, light ? 0 : 3);
  }
  const off = new THREE.Vector3(-6.8, 10.8, 8.6).applyQuaternion(f.quat);
  const pos = seat.clone().add(off);
  m4.lookAt(pos, seat, Y);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(m4));
  const shift = Math.min(4.2, 2.2 * aspect);
  return look(pos.clone().addScaledVector(right, shift), seat.clone().addScaledVector(right, shift), Y, 36, 0.3, light ? 0 : 3.4);
}
