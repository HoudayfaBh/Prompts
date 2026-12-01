import { AddEquation, Color, CustomBlending, DoubleSide, Group, LineSegments, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, TextureLoader, LinearMipmapLinearFilter, ClampToEdgeWrapping, type Texture, type WebGLRenderer } from 'three';
import { bodyGeometry, finGeometry, FINS, LENGTH } from './anatomy';
import { BODY_FS, BODY_VS, FIN_FS, FIN_VS, NET_FS } from './glsl';
import { clamp, damp, file, mix, ss } from './util';

/** Where the fish is asked to be. Positions and size are fractions of the viewport (size: length over height). */
export type Pose = { x: number; y: number; z: number; size: number; yaw: number; pitch: number; roll: number; flare: number; face: number };
export const pose = (p: Partial<Pose> = {}): Pose => ({ x: .5, y: .5, z: 0, size: .6, yaw: .3, pitch: 0, roll: 0, flare: 1, face: -1, ...p });
export const blend = (a: Pose, b: Pose, t: number): Pose => { const o = {} as Pose; for (const k in a) o[k as keyof Pose] = mix(a[k as keyof Pose], b[k as keyof Pose], t); o.face = t < .5 ? a.face : b.face; return o; };

const blendMode = { transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor } as const;

export class Fish {
  group = new Group(); body = new Group();
  shared = {
    uPhase: { value: 0 }, uAmp: { value: .05 }, uBend: { value: 0 }, uBendY: { value: 0 }, uFlare: { value: 1 }, uT: { value: 0 }, uFlow: { value: 1 }, uSide: { value: 0 },
    uDark: { value: 1 }, uWire: { value: 0 }, uAlpha: { value: 1 }, uShadow: { value: 0 }, uWarm: { value: new Color('#ff6a26') }, uNet: { value: new Color('#8fb4ff') },
  };
  nets: LineSegments[] = [];
  /** world-space state */
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0; size = 4; yaw = 0; vyaw = 0; pitch = 0; vpitch = 0; roll = 0;
  facing = -1; flare = .4; bend = 0; vbend = 0; bendY = 0; startled = 0; triangles = 0; ready: Promise<void>;
  private puff = 0;

  constructor(gl: WebGLRenderer) {
    this.group.add(this.body); this.body.position.x = -.26; // turn about the middle of the whole animal, not of its body
    const loader = new TextureLoader(), cache = new Map<string, Texture>(), jobs: Promise<unknown>[] = [];
    const tex = (n: string) => {
      if (!cache.has(n)) jobs.push(new Promise<void>((ok) => {
        const t = loader.load(file(`${n}.webp`), () => { gl.initTexture(t); ok(); }, undefined, () => ok());
        t.minFilter = LinearMipmapLinearFilter; t.anisotropy = gl.capabilities.getMaxAnisotropy(); t.wrapS = t.wrapT = ClampToEdgeWrapping; cache.set(n, t);
      }));
      return cache.get(n)!;
    };
    const add = (geo: { solid: Mesh['geometry']; net: Mesh['geometry'] }, vs: string, fs: string, map: string, order: number, depth: boolean, mirror = 0) => {
      const uniforms = { ...this.shared, uMap: { value: tex(map) }, uMirror: { value: mirror } };
      const m = new Mesh(geo.solid, new ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, side: DoubleSide, depthWrite: depth, ...blendMode }));
      m.renderOrder = order; m.frustumCulled = false; this.body.add(m);
      const n = new LineSegments(geo.net, new ShaderMaterial({ vertexShader: vs, fragmentShader: NET_FS, uniforms, depthWrite: false, ...blendMode }));
      n.renderOrder = order + 10; n.frustumCulled = false; n.visible = false; this.body.add(n); this.nets.push(n);
      this.triangles += geo.solid.index!.count / 3;
    };
    add(bodyGeometry(), BODY_VS, BODY_FS, 'body', 11, true);
    add(finGeometry('caudal'), FIN_VS, FIN_FS, 'caudal', 12, false);
    for (const n of ['anal', 'dorsal', 'ventralA', 'ventralB']) add(finGeometry(n), FIN_VS, FIN_FS, n, 13, false, n === 'ventralA' ? 1 : 0);
    const pec = finGeometry('pectoral');
    add(pec, FIN_VS, FIN_FS, FINS.pectoral.tex!, 14, false, 1);
    add(pec, FIN_VS, FIN_FS, FINS.pectoral.tex!, 14, false, -1);
    this.ready = Promise.all(jobs).then(() => {});
  }

  place(p: Pose, asp: number) { this.x = (p.x - .5) * 10 * asp; this.y = (.5 - p.y) * 10; this.z = p.z; this.size = p.size * 10; this.facing = p.face; this.yaw = p.face < 0 ? p.yaw : Math.PI - p.yaw; this.flare = p.flare; this.vx = this.vy = this.vz = 0; }

  /** A sudden push, away from something. */
  startle(dx: number, dy: number) { const l = Math.hypot(dx, dy) || 1; this.vx += (dx / l) * 11; this.vy += (dy / l) * 8; this.startled = 1; }
  /** Fins snap shut, then open all the way. */
  flourish() { this.puff = 1.3; }

  /** World units: the viewport is 10 high. `stiff` is how closely it keeps to where it is asked to be. */
  update(dt: number, t: number, p: Pose, asp: number, stiff = 1, lookX = 0, lookY = 0, hold = false) {
    const S = this.shared, tx = (p.x - .5) * 10 * asp, ty = (.5 - p.y) * 10;
    const drift = (hold ? .012 : .05) * p.size * 10;
    const gx = tx + Math.sin(t * .53) * drift * .6, gy = ty + Math.sin(t * .81 + 1) * drift * .5;
    const k = 15 * stiff, c = 2 * Math.sqrt(k) * .92;
    for (let i = 0; i < 2; i++) {
      const h = dt / 2;
      this.vx += ((gx - this.x) * k - this.vx * c) * h; this.vy += ((gy - this.y) * k - this.vy * c) * h; this.vz += ((p.z - this.z) * k - this.vz * c) * h;
      this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h;
    }
    this.size = damp(this.size, p.size * 10, 4.5 * stiff, dt);
    const len = this.size, sp = Math.hypot(this.vx, this.vy) / Math.max(len, 1.2);
    const go = ss(.25, 1.0, sp);

    if (hold) this.facing = p.face;
    else if (Math.abs(this.vx) / Math.max(len, 1.2) > .55 && Math.abs(this.vx) > Math.abs(this.vy) * .5) this.facing = Math.sign(this.vx);
    else if (sp < .3) this.facing = p.face;
    const near = clamp(1 - sp);
    const lean = mix(.18, p.yaw + lookX * .40 * near, 1 - go);
    const wantYaw = this.facing < 0 ? lean : Math.PI - lean;
    this.vyaw += ((wantYaw - this.yaw) * 22 - this.vyaw * 7.6) * dt; this.yaw += this.vyaw * dt;
    const climb = Math.atan2(this.vy, Math.abs(this.vx) + .35 * len) * .85;
    const wantPitch = mix(p.pitch + lookY * .34 * near, clamp(climb, -1.25, 1.25), go * .9);
    this.vpitch += ((wantPitch - this.pitch) * 20 - this.vpitch * 7) * dt; this.pitch += this.vpitch * dt;
    this.roll = damp(this.roll, p.roll + clamp(-this.vyaw * .05, -.3, .3), 5, dt);

    const wantBend = clamp(-this.vyaw * .34, -1.5, 1.5) + Math.sin(t * .7) * .12 + (p.yaw > .1 ? .16 : 0);
    this.vbend += ((wantBend - this.bend) * 26 - this.vbend * 7) * dt; this.bend += this.vbend * dt;
    this.bendY = damp(this.bendY, clamp(this.vpitch * .5, -.7, .7), 5, dt);

    this.puff = Math.max(0, this.puff - dt); this.startled = Math.max(0, this.startled - dt * 1.1);
    const snap = this.puff > 1.08, burst = !snap && this.puff > 0;
    const open = snap ? .06 : burst ? 1.14 : clamp(mix(p.flare, .16, ss(.35, 2, sp)), .06, 1.12) + Math.sin(t * .9) * .025;
    this.flare = damp(this.flare, open, snap ? 15 : burst ? 7.5 : open > this.flare ? 3.2 : 5.5, dt);

    S.uT.value = t; S.uPhase.value += (2.1 + Math.min(sp, 3) * 5.6) * dt; S.uAmp.value = damp(S.uAmp.value, .045 + Math.min(.15, sp * .085), 5, dt);
    S.uBend.value = this.bend; S.uBendY.value = this.bendY; S.uFlare.value = this.flare;
    S.uFlow.value = damp(S.uFlow.value, 1 + Math.min(.35, sp * .2) + (burst ? .55 : 0), 5, dt);
    S.uSide.value = damp(S.uSide.value, clamp(Math.sin(this.yaw) * this.vx / Math.max(len, 2) * .8 + this.vyaw * .12, -.8, .8), 6, dt);

    const g = this.group; g.position.set(this.x, this.y, this.z); g.scale.setScalar(this.size / LENGTH);
    g.rotation.set(this.roll, this.yaw, -this.pitch, 'YZX');
  }
}
