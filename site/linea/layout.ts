// Where each car sits: the train lies on a wide curve across the lake, on a low bridge.
// Car-local axes: +x = direction of travel, +y = up (floor at 0), +z = right of travel (the 'lake side' seats).
import * as THREE from 'three';
import { cars, CAR_HALF } from './data';

export const R = 150;           // radius of the curve
export const GAP = 0.9;         // between car bodies
export const NOSE = 6.5;        // extra length of the two driving cars
export const RAIL_Y = -1.15;    // top of rail, relative to the floor
export const GROUND_Y = -1.32;  // top of the land

export interface Frame {
  n: number;
  phi: number;                  // angle of the car on the curve
  pos: THREE.Vector3;           // centre of the passenger body, floor level
  quat: THREE.Quaternion;
  matrix: THREE.Matrix4;        // car-local -> world, without lift
}

const span = (c: (typeof cars)[number]) => CAR_HALF * 2 + (c.nose ? NOSE : 0);
const ang = (len: number) => 2 * Math.asin(len / 2 / R);

export const frames: Frame[] = (() => {
  const total = cars.reduce((a, c) => a + ang(span(c)), 0) + ang(GAP) * (cars.length - 1);
  // car 1, the front, at the low-angle end; the train runs towards decreasing angle
  let phi = -total / 2;
  return cars.map((c) => {
    const a = ang(span(c));
    const mid = phi + a / 2;
    phi += a + ang(GAP);
    const chord = new THREE.Vector3(Math.sin(mid), 0, Math.cos(mid)).multiplyScalar(R * Math.cos(a / 2));
    const quat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), mid + Math.PI);
    const xAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(quat);
    // A nose sticks out beyond the body: shift the body away from it along the chord.
    const shift = c.nose === 'front' ? -NOSE / 2 : c.nose === 'rear' ? NOSE / 2 : 0;
    const pos = chord.addScaledVector(xAxis, shift);
    const matrix = new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(1, 1, 1));
    return { n: c.n, phi: mid, pos, quat, matrix };
  });
})();

export const trainHalfAngle = (() => {
  const total = cars.reduce((a, c) => a + ang(span(c)), 0) + ang(GAP) * (cars.length - 1);
  return total / 2;
})();

/** Track centre line: the curve plus long straights leaving each end. */
export const TRACK_ARC = trainHalfAngle + 0.12;
export const TRACK_STRAIGHT = 1400;

export function trackPoints(step = 1): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const a0 = -TRACK_ARC, a1 = TRACK_ARC;
  const t0 = new THREE.Vector3(-Math.cos(a0), 0, Math.sin(a0)); // direction backwards from the rear end
  const p0 = new THREE.Vector3(Math.sin(a0), 0, Math.cos(a0)).multiplyScalar(R);
  for (let d = TRACK_STRAIGHT; d > 0; d -= step) pts.push(p0.clone().addScaledVector(t0, d));
  const n = Math.ceil(((a1 - a0) * R) / step);
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push(new THREE.Vector3(Math.sin(a) * R, 0, Math.cos(a) * R));
  }
  const t1 = new THREE.Vector3(Math.cos(a1), 0, -Math.sin(a1));
  const p1 = new THREE.Vector3(Math.sin(a1), 0, Math.cos(a1)).multiplyScalar(R);
  for (let d = step; d <= TRACK_STRAIGHT; d += step) pts.push(p1.clone().addScaledVector(t1, d));
  return pts;
}

/** Distance from (x, z) to the track centre line. */
export function trackDistance(x: number, z: number) {
  const r = Math.hypot(x, z);
  const a = Math.atan2(x, z);
  if (Math.abs(a) <= TRACK_ARC) return Math.abs(r - R);
  const s = Math.sign(a);
  const pa = s * TRACK_ARC;
  const p = new THREE.Vector2(Math.sin(pa) * R, Math.cos(pa) * R);
  const t = new THREE.Vector2(s * Math.cos(pa), -s * Math.sin(pa));
  const dx = x - p.x, dz = z - p.y;
  const along = THREE.MathUtils.clamp(dx * t.x + dz * t.y, 0, TRACK_STRAIGHT);
  return Math.hypot(dx - t.x * along, dz - t.y * along);
}
