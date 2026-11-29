import * as THREE from 'three';
import gsap from 'gsap';
import { CONFIG } from '../../config';
import type { Product } from '../../data/catalog';
import type { EyewearModel } from './EyewearFactory';
import type { MaterialLibrary } from '../materials';

/**
 * A steel rail with frames hanging from V-shaped wires. Each frame rides on a
 * small runner, so when one is focused its neighbours physically slide apart
 * along the rail and swing on their wires (a damped pendulum fed by the
 * runner's acceleration).
 *
 * Hierarchy per slot:  pivot (on the rail, swings) → hang (wire length) →
 * body (forward offset + scale; holds the hit box) → spin (yaw/pitch) → model
 */

const C = CONFIG.rail;
export type FocusMode = 'none' | 'hover' | 'inspect';

class Spring {
  v = 0;
  constructor(public x: number, public k: number, public zeta: number) {}
  step(target: number, dt: number) {
    const c = 2 * Math.sqrt(this.k) * this.zeta;
    this.v += (this.k * (target - this.x) - c * this.v) * dt;
    this.x += this.v * dt;
    return this.x;
  }
}

class Slot {
  readonly pivot = new THREE.Group();
  readonly hang = new THREE.Group();
  readonly body = new THREE.Group();
  readonly spin = new THREE.Group();
  readonly runner: THREE.Mesh;
  readonly wires: THREE.Mesh[] = [];
  readonly beads: THREE.Mesh[] = [];
  readonly hitbox: THREE.Mesh;
  model: EyewearModel | null = null;
  product!: Product;

  baseX = 0;
  x: Spring;
  z = new Spring(0, 60, 0.8);
  yaw = new Spring(C.idleYaw, 38, 0.62);
  pitch = new Spring(0, 40, 0.8);
  scale = new Spring(1, 80, 0.72);
  swing = 0;
  swingV = 0;
  prevVx = 0;
  lift = 0;
  phase = Math.random() * Math.PI * 2;

  constructor(public index: number, x: number, wireGeo: THREE.BufferGeometry, beadGeo: THREE.BufferGeometry, runnerGeo: THREE.BufferGeometry, mats: MaterialLibrary, hitMat: THREE.Material) {
    this.baseX = x;
    this.x = new Spring(x, 70, 0.62);
    this.pivot.position.set(x, C.y - 0.02, C.z);
    this.hang.position.y = -C.hang;
    this.pivot.add(this.hang);
    this.hang.add(this.body);
    this.body.add(this.spin);
    this.hitbox = new THREE.Mesh(new THREE.BoxGeometry(C.spacing * 0.92, 0.46, 0.5), hitMat);
    this.hitbox.position.y = -0.05;
    this.hitbox.visible = false;
    this.hitbox.userData.slot = index;
    this.body.add(this.hitbox);
    this.runner = new THREE.Mesh(runnerGeo, mats.steel);
    for (let i = 0; i < 2; i++) {
      this.wires.push(new THREE.Mesh(wireGeo, mats.wire));
      this.beads.push(new THREE.Mesh(beadGeo, mats.steel));
    }
  }

  setModel(model: EyewearModel, product: Product) {
    if (this.model) this.spin.remove(this.model.root);
    this.model = model;
    this.product = product;
    model.root.scale.setScalar(CONFIG.displayScale);
    this.spin.add(model.root);
  }
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _m = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export class Archive {
  readonly group = new THREE.Group();
  readonly slots: Slot[] = [];
  readonly hitboxes: THREE.Object3D[] = [];
  readonly halfSpan: number;
  focus = -1;
  mode: FocusMode = 'none';
  /** Inspect rotation driven by drag (radians), and a gentle hover look-at. */
  userYaw = 0;
  userPitch = 0;
  pointer = new THREE.Vector2();
  swapping = false;

  constructor(mats: MaterialLibrary, count: number) {
    const n = count;
    this.halfSpan = ((n - 1) / 2) * C.spacing;
    const railLen = this.halfSpan * 2 + 1.5;

    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, railLen, 24), mats.steel);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, C.y, C.z);
    this.group.add(rail);
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 12), mats.steel);
      cap.position.set((s * railLen) / 2, C.y, C.z);
      this.group.add(cap);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 6, 8), mats.steel);
      rod.position.set(s * (railLen / 2 - 0.25), C.y + 3, C.z);
      this.group.add(rod);
    }

    const wireGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
    const beadGeo = new THREE.SphereGeometry(0.0085, 12, 8);
    const runnerGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.06, 20);
    runnerGeo.rotateZ(Math.PI / 2);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    for (let i = 0; i < n; i++) {
      const s = new Slot(i, (i - (n - 1) / 2) * C.spacing, wireGeo, beadGeo, runnerGeo, mats, hitMat);
      this.slots.push(s);
      this.hitboxes.push(s.hitbox);
      this.group.add(s.pivot, s.runner, ...s.wires, ...s.beads);
    }
  }

  setProducts(products: Product[], models: Map<string, EyewearModel>) {
    this.slots.forEach((s, i) => s.setModel(models.get(products[i].id)!, products[i]));
  }

  /** Reel every frame up into the rail, swap, and drop the new set back down. */
  swap(products: Product[], models: Map<string, EyewearModel>, reduced: boolean): Promise<void> {
    this.swapping = true;
    const mid = (this.slots.length - 1) / 2;
    const tl = gsap.timeline();
    this.slots.forEach((s, i) => {
      const delay = Math.abs(i - mid) * (reduced ? 0.01 : 0.045);
      const one = gsap.timeline()
        .to(s, { lift: 1, duration: reduced ? 0.25 : 0.62, ease: 'power3.in' })
        .add(() => s.setModel(models.get(products[i].id)!, products[i]))
        .to(s, { lift: 0, duration: reduced ? 0.35 : 1.5, ease: reduced ? 'power2.out' : 'elastic.out(1, 0.45)' }, '+=0.08');
      tl.add(one, delay);
    });
    return new Promise((resolve) => {
      tl.eventCallback('onComplete', () => {
        this.swapping = false;
        resolve();
      });
    });
  }

  setFocus(index: number, mode: FocusMode) {
    if (mode === 'none') index = -1;
    if (index !== this.focus) {
      this.userYaw = 0;
      this.userPitch = 0;
    }
    this.focus = index;
    this.mode = index < 0 ? 'none' : mode;
  }

  /** Target x of a slot under the current focus layout. */
  targetX(i: number) {
    const s = this.slots[i];
    if (this.focus < 0 || i === this.focus) return s.baseX;
    const gap = this.mode === 'inspect' ? C.inspectGap : C.focusGap;
    return s.baseX + Math.sign(i - this.focus) * gap;
  }

  update(dt: number, time: number) {
    const f = this.focus;
    for (const s of this.slots) {
      const focused = s.index === f;
      const inspect = this.mode === 'inspect';
      const tx = this.targetX(s.index);
      const breath = Math.sin(time * 0.55 + s.phase) * 0.035;

      let tyaw = C.idleYaw + breath;
      let tpitch = 0;
      let tscale = 1;
      let tz = 0;
      if (focused) {
        tyaw = inspect ? this.userYaw : this.pointer.x * 0.22 + Math.sin(time * 0.7) * 0.03;
        tpitch = inspect ? this.userPitch : -this.pointer.y * 0.12;
        tscale = inspect ? C.inspectScale : C.focusScale;
        tz = inspect ? 0.22 : 0.14;
      } else if (f >= 0) {
        tscale = inspect ? 0.92 : 0.97;
      }

      const prevX = s.x.x;
      s.x.step(tx, dt);
      const vx = (s.x.x - prevX) / dt;
      const ax = (vx - s.prevVx) / dt;
      s.prevVx = vx;
      // pendulum (ω² = g/L), driven by runner acceleration
      const w2 = 9.81 / C.hang;
      s.swingV += (-w2 * s.swing - 1.9 * s.swingV - (C.swingGain * THREE.MathUtils.clamp(ax, -40, 40)) / C.hang) * dt;
      s.swing += s.swingV * dt;
      s.swing = THREE.MathUtils.clamp(s.swing, -0.5, 0.5);

      s.z.step(tz, dt);
      if (inspect && focused) {
        s.yaw.x = THREE.MathUtils.lerp(s.yaw.x, tyaw, 1 - Math.exp(-dt * 10));
        s.yaw.v = 0;
      } else s.yaw.step(tyaw, dt);
      s.pitch.step(tpitch, dt);
      s.scale.step(tscale, dt);

      s.pivot.position.x = s.x.x;
      s.pivot.rotation.z = s.swing + Math.sin(time * 0.8 + s.phase) * 0.004;
      s.pivot.rotation.x = s.z.v * -0.06;
      // the elastic drop overshoots below 0: let the wire give only a little
      const lift = s.lift < 0 ? s.lift * 0.35 : s.lift;
      s.hang.position.y = -C.hang * (1 - lift * 0.93);
      s.body.position.z = s.z.x;
      const sc = Math.max(0.001, s.scale.x * (1 - Math.max(0, s.lift) * 0.82));
      s.body.scale.setScalar(sc);
      s.spin.rotation.set(s.pitch.x, s.yaw.x, 0, 'YXZ');
      s.runner.position.set(s.x.x, C.y, C.z);
    }

    this.group.updateMatrixWorld(true);
    for (const s of this.slots) {
      if (!s.model) continue;
      s.pivot.getWorldPosition(_a);
      for (let k = 0; k < 2; k++) {
        _b.copy(s.model.anchors[k]).applyMatrix4(s.model.root.matrixWorld);
        const w = s.wires[k];
        const len = _a.distanceTo(_b);
        _m.addVectors(_a, _b).multiplyScalar(0.5);
        w.position.copy(_m);
        w.quaternion.setFromUnitVectors(_up, _b.clone().sub(_a).normalize());
        w.scale.set(0.0019, len, 0.0019);
        s.beads[k].position.copy(_b);
        s.beads[k].scale.setScalar(Math.max(0.3, s.body.scale.x));
      }
    }
  }

  /** World point just under a slot, for the DOM label. */
  labelPoint(i: number, out: THREE.Vector3) {
    const s = this.slots[i];
    s.body.getWorldPosition(out);
    out.y -= 0.2 + 0.14 * s.body.scale.x;
    return out;
  }

  centerPoint(i: number, out: THREE.Vector3) {
    return this.slots[i].body.getWorldPosition(out);
  }

  /** Where a slot will settle under the current layout (camera framing). */
  restingPoint(i: number, out: THREE.Vector3) {
    return out.set(this.targetX(i), C.y - C.hang - 0.01, C.z);
  }
}
