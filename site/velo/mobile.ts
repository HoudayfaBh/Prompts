import * as THREE from 'three';
import { renderer, plateMaterial, loadTexture, col } from './gl';

// The hero: a hanging mobile. Arms turn slowly on their threads, plates carry a photograph on
// each face, everything casts a soft shadow on the page behind. A cursor brushing a plate spins
// it (and nudges its arm); scrolling stirs the air a little.

type Brand = { wine: string; rose: string; blush: string; paper: string; ink: string };
type PieceDef = { shape: 'circle' | 'oval' | 'dome' | 'drop'; w: number; h: number; front?: string; back?: string; color?: keyof Brand };
type Hang = { at: number; len: number; child: ArmDef | PieceDef };
type ArmDef = { left: number; right: number; bow: number; base: number; amp: number; hang: Hang[] };

// world units: the view is ~5.5 units tall. Hook at the origin, everything hangs below it.
const TREE: ArmDef = {
  left: -2.2, right: 1.6, bow: 0.18, base: 0.3, amp: 0.38,
  hang: [
    { at: -2.2, len: 0.34, child: { shape: 'circle', w: 1.72, h: 1.72, front: 'm1', back: 'm4' } },
    { at: -0.35, len: 1.75, child: { shape: 'drop', w: 0.3, h: 0.44, color: 'rose' } },
    { at: 1.6, len: 0.5, child: {
      left: -0.8, right: 1.25, bow: 0.1, base: -0.5, amp: 0.5,
      hang: [
        { at: -0.8, len: 0.42, child: { shape: 'oval', w: 1.15, h: 1.5, front: 'm2', back: 'm5' } },
        { at: 1.25, len: 1.25, child: {
          left: -0.72, right: 0.55, bow: 0.07, base: 0.6, amp: 0.65,
          hang: [
            { at: -0.72, len: 0.5, child: { shape: 'dome', w: 1.4, h: 0.74, front: 'm3', back: 'm6' } },
            { at: 0.55, len: 0.46, child: { shape: 'circle', w: 0.5, h: 0.5, color: 'wine' } },
          ],
        } },
      ],
    } },
  ],
};
const SPAN = { x0: -3.15, x1: 3.65, y0: -3.75 };

type Dof = { g: THREE.Group; yaw: number; vel: number; base: number; amp: number; w: number; ph: number; piece: boolean; r: number; parent: Dof | null; c: THREE.Vector3 };

const shapeOf = (d: PieceDef) => {
  const s = new THREE.Shape();
  const rx = d.w / 2, ry = d.h / 2;
  if (d.shape === 'circle' || d.shape === 'oval') s.absellipse(0, -ry, rx, ry, 0, Math.PI * 2, false, 0);
  else if (d.shape === 'dome') { s.moveTo(-rx, -d.h); s.absellipse(0, -d.h, rx, d.h, Math.PI, 0, true, 0); s.lineTo(-rx, -d.h); }
  else { // drop: round bottom, pointed top
    s.moveTo(0, 0);
    s.bezierCurveTo(rx * 0.35, -d.h * 0.25, rx, -d.h * 0.45, rx, -d.h * 0.68);
    s.absarc(0, -d.h + rx, rx, 0, Math.PI, true);
    s.bezierCurveTo(-rx, -d.h * 0.45, -rx * 0.35, -d.h * 0.25, 0, 0);
  }
  return s;
};

/** ShapeGeometry with UVs spanning its bounds */
const capGeo = (s: THREE.Shape) => {
  const g = new THREE.ShapeGeometry(s, 48);
  g.computeBoundingBox();
  const b = g.boundingBox!, pos = g.attributes.position, uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - b.min.x) / (b.max.x - b.min.x), (pos.getY(i) - b.min.y) / (b.max.y - b.min.y));
  return g;
};

export class Mobile {
  r: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  root = new THREE.Group();
  hang = new THREE.Group();
  dofs: Dof[] = [];
  pieces: Dof[] = [];
  sway = 0; swayV = 0;
  drop = 1; dropV = 0;
  W = 1; H = 1; ppu = 1;
  px = -1; py = -1; pvx = 0; pvy = 0; lastMove = 0;
  pending: Promise<void>;
  L = new THREE.Vector3(-2, 4, 10).normalize();
  started = false;

  constructor(public canvas: HTMLCanvasElement, B: Brand, pic: (n: string) => Promise<HTMLImageElement>, opts: { dpr: number; phone: boolean }) {
    this.r = renderer(canvas, opts.dpr, true);
    this.cam.position.set(0, 0, 12);
    const sun = new THREE.DirectionalLight(0xffffff, 1);
    sun.position.copy(this.L).multiplyScalar(14);
    sun.castShadow = true;
    const sc = sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = -7; sc.right = 7; sc.top = 6; sc.bottom = -6; sc.near = 1; sc.far = 40;
    sun.shadow.mapSize.set(opts.phone ? 1024 : 2048, opts.phone ? 1024 : 2048);
    sun.shadow.radius = 3;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun, sun.target);

    const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.ShadowMaterial({ color: col(B.wine), opacity: 0.17 }));
    wall.position.z = -1.1;
    wall.receiveShadow = true;
    this.scene.add(wall);

    this.scene.add(this.root);
    this.root.add(this.hang);
    const wire = new THREE.MeshBasicMaterial({ color: col(B.ink) });
    const edge = plateMaterial({ color: col(B.paper), light: this.L });
    const texCache = new Map<string, THREE.Texture>();
    const loads: Promise<void>[] = [];
    const tex = (n: string, m: THREE.ShaderMaterial) => {
      loads.push(pic(n).then((img) => {
        const t = texCache.get(n) ?? loadTexture(img, this.r);
        texCache.set(n, t);
        m.uniforms.map.value = t; m.uniforms.useMap.value = 1;
        // cover-crop the square photo onto the plate's aspect
        const pa = m.userData.aspect as number, ia = img.naturalWidth / img.naturalHeight;
        if (pa > ia) m.uniforms.crop.value.set(1, ia / pa, 0, (1 - ia / pa) / 2);
        else m.uniforms.crop.value.set(pa / ia, 1, (1 - pa / ia) / 2, 0);
      }));
    };

    const string = (len: number) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, len, 5, 1), wire);
      m.position.y = -len / 2;
      m.castShadow = true;
      return m;
    };

    // the thread from above the screen to the top arm
    const top = string(2.2);
    this.hang.add(top);

    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

    const build = (def: ArmDef | PieceDef, parent: Dof | null): THREE.Group => {
      const g = new THREE.Group();
      if ('hang' in def) {
        const d: Dof = { g, yaw: def.base, vel: 0, base: def.base, amp: def.amp, w: 0.16 + rnd() * 0.14, ph: rnd() * 6.28, piece: false, r: 0, parent, c: new THREE.Vector3() };
        this.dofs.push(d);
        // the rod: a gently bowed wire with a bead at each end
        const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(def.left, 0, 0), new THREE.Vector3((def.left + def.right) / 2, def.bow, 0), new THREE.Vector3(def.right, 0, 0));
        const rod = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.011, 6, false), wire);
        rod.castShadow = true;
        g.add(rod);
        for (const x of [def.left, def.right]) {
          const bead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), wire);
          bead.position.set(x, 0, 0);
          g.add(bead);
        }
        for (const h of def.hang) {
          const t = h.at === def.left || h.at === def.right ? 0 : (h.at - def.left) / (def.right - def.left);
          const y0 = t ? def.bow * 4 * t * (1 - t) : 0;
          const s = string(h.len);
          s.position.set(h.at, y0 - h.len / 2, 0);
          g.add(s);
          const c = build(h.child, d);
          c.position.set(h.at, y0 - h.len, 0);
          g.add(c);
        }
      } else {
        const d: Dof = { g, yaw: 0, vel: 0, base: 0, amp: 0.22 + rnd() * 0.16, w: 0.2 + rnd() * 0.2, ph: rnd() * 6.28, piece: true, r: Math.max(def.w, def.h) / 2, parent, c: new THREE.Vector3(0, -def.h / 2, 0) };
        this.dofs.push(d);
        this.pieces.push(d);
        const shape = shapeOf(def);
        const depth = def.w > 0.6 ? 0.034 : 0.026;
        const cap = capGeo(shape);
        const aspect = def.w / def.h;
        const front = plateMaterial({ color: def.color ? col(B[def.color]) : undefined, light: this.L });
        const back = plateMaterial({ color: def.color ? col(B[def.color]) : undefined, light: this.L });
        front.userData.aspect = back.userData.aspect = aspect;
        front.shadowSide = THREE.DoubleSide;
        if (def.front) tex(def.front, front);
        if (def.back) tex(def.back, back);
        const f = new THREE.Mesh(cap, front);
        f.position.z = depth / 2;
        f.castShadow = true;
        const bk = new THREE.Mesh(cap.clone().rotateY(Math.PI), back);
        bk.position.z = -depth / 2;
        const sideG = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 48 });
        sideG.translate(0, 0, -depth / 2);
        sideG.groups = sideG.groups.filter((x) => x.materialIndex === 1);
        const side = new THREE.Mesh(sideG, [edge, def.color ? back : edge]);
        g.add(f, bk, side);
        // a tiny ring where the thread meets the plate
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 6, 14), wire);
        ring.position.y = 0.012;
        g.add(ring);
      }
      return g;
    };

    const a = build(TREE, null);
    a.position.y = -0.7;
    this.hang.add(a);
    top.position.y = -0.7 + 1.1;

    this.pending = Promise.all(loads).then(() => {
      // upload every texture now so the first turn never stalls
      for (const t of texCache.values()) this.r.initTexture(t);
    });
  }

  resize(w: number, h: number) {
    this.W = w; this.H = h;
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    const vh = 2 * this.cam.position.z * Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2));
    const vw = vh * this.cam.aspect;
    this.ppu = h / vh;
    const portrait = w / h < 0.9;
    const span = SPAN.x1 - SPAN.x0;
    let s: number, cx: number, top: number;
    if (portrait) {
      s = Math.min(1, (vw * 1.24) / span);
      cx = -(SPAN.x0 + SPAN.x1) / 2 * s;
      top = vh / 2 - 0.62;
    } else {
      s = Math.min(1.1, (vw * 0.8) / span, (vh * 0.8) / -SPAN.y0);
      cx = vw / 2 - vw * 0.04 - SPAN.x1 * s;
      top = vh / 2 + 0.1;
    }
    this.root.scale.setScalar(s);
    this.root.position.set(cx, top, 0);
  }

  pointer(x: number, y: number, t: number) {
    if (this.px >= 0) {
      const dt = Math.max(1 / 240, t - this.lastMove);
      this.pvx = THREE.MathUtils.lerp(this.pvx, (x - this.px) / dt, 0.5);
      this.pvy = THREE.MathUtils.lerp(this.pvy, (y - this.py) / dt, 0.5);
    }
    this.px = x; this.py = y; this.lastMove = t;
    if (!this.started) return;
    // brush: a plate under the cursor spins with the cursor's sideways speed, its arm turns a little
    const v = new THREE.Vector3();
    for (const p of this.pieces) {
      v.copy(p.c).applyMatrix4(p.g.matrixWorld).project(this.cam);
      const sx = (v.x * 0.5 + 0.5) * this.W, sy = (-v.y * 0.5 + 0.5) * this.H;
      const rad = p.r * this.root.scale.x * this.ppu * 1.08;
      const dx = x - sx, dy = y - sy;
      if (dx * dx + dy * dy < rad * rad) {
        const k = THREE.MathUtils.clamp(this.pvx / 900, -3, 3);
        p.vel += k * 1.6;
        if (p.parent) p.parent.vel += k * (p.parent.parent ? 0.16 : 0.07) * Math.sign(p.g.position.x || 1);
        this.swayV += k * 0.012;
      }
    }
  }

  stir(scrollVel: number) {
    // scrolling stirs the air: a small, even breeze through every arm
    const k = THREE.MathUtils.clamp(scrollVel / 4000, -0.4, 0.4);
    for (const d of this.dofs) if (!d.piece) d.vel += k * 0.05;
  }

  start() {
    this.started = true;
    this.drop = 1; this.dropV = 0;
    // arrive turning: each plate starts edge-on-ish and spins into place
    for (const d of this.dofs) d.vel += (d.piece ? 1.3 : 0.45) * (d.ph > 3.14 ? 1 : -1);
  }

  frame(dt: number, t: number, draw: boolean) {
    dt = Math.min(dt, 1 / 30);
    // the drop: hangs down from above the screen and settles with a little bounce
    const dk = 26, dc = 6.4;
    this.dropV += (-dk * this.drop - dc * this.dropV) * dt;
    this.drop += this.dropV * dt;
    if (!this.started) this.drop = 1;
    this.hang.position.y = this.drop * 4.2;

    this.swayV += (-3.2 * this.sway - 0.9 * this.swayV) * dt;
    this.sway += this.swayV * dt;
    this.hang.rotation.z = this.sway + Math.sin(t * 0.31) * 0.006;

    for (const d of this.dofs) {
      let target = d.base + d.amp * Math.sin(t * d.w + d.ph);
      if (d.piece && d.parent) {
        // plates mostly face the room: they counter their arms' turn, then wander a little
        let py = 0;
        for (let p: Dof | null = d.parent; p; p = p.parent) py += p.yaw;
        target = -py * 0.82 + d.amp * Math.sin(t * d.w + d.ph);
      }
      let acc = -1.25 * (d.yaw - target) - 0.55 * d.vel;
      if (!d.piece) {
        // arms may swing but never carry the composition across the headline
        const lim = d.parent ? 1.2 : 0.7, ex = Math.abs(d.yaw - d.base) - lim;
        if (ex > 0) acc -= Math.sign(d.yaw - d.base) * ex * 14 + d.vel * 1.5;
      }
      d.vel += acc * dt;
      d.yaw += d.vel * dt;
      d.g.rotation.y = d.yaw;
    }
    // ease the cursor speed off when it stops moving
    this.pvx *= Math.pow(0.02, dt);
    if (draw) this.r.render(this.scene, this.cam);
  }
}
