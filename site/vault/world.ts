// The vault: a dark curved walk between brushed-steel walls cut by slits of light, with twelve glass
// cases standing along it, sides taking turns. Scroll walks; a click steps up to a case.
import * as THREE from 'three';
import type { Post } from './post';
import { ALL, NN, RP, HALF, CEIL, SP, U_CASE, S_END, S_PER, S_WALK, S_TOTAL, W_FROM, W_TO, sAt, sideOf } from './data';
import { common, CASE, wallMat, endMat, floorMat, ceilMat, steelMat, glassMat, thingMat } from './shaders';

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const smooth = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const ease = (x: number) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** A point on the walk: s along it, u to the right of its middle, y up. */
export function at(s: number, u = 0, y = 0, out = V()) {
  const a = s / RP;
  return out.set(RP - (RP - u) * Math.cos(a), y, -(RP - u) * Math.sin(a));
}
const fwdAt = (s: number) => V(Math.sin(s / RP), 0, -Math.cos(s / RP));
const rightAt = (s: number) => V(Math.cos(s / RP), 0, Math.sin(s / RP));

// ---------------------------------------------------------------- building blocks
class Geo {
  attrs: Record<string, number[]> = {};
  sizes: Record<string, number> = {};
  push(name: string, size: number, ...v: number[]) { (this.attrs[name] ??= []).push(...v); this.sizes[name] = size; }
  done() {
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(this.attrs)) g.setAttribute(n, new THREE.Float32BufferAttribute(a, this.sizes[n]));
    return g;
  }
}

/** A strip following the walk from s0 to s1; j (0 or 1) runs across it. */
function strip(g: Geo, s0: number, s1: number, step: number, a: (s: number, j: number) => THREE.Vector3, su: (s: number, j: number) => [number, number], nrm: (s: number) => THREE.Vector3) {
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  for (let i = 0; i < n; i++) {
    const sa = s0 + ((s1 - s0) * i) / n, sb = s0 + ((s1 - s0) * (i + 1)) / n;
    const q: [number, number][] = [[sa, 0], [sb, 0], [sb, 1], [sa, 1]];
    for (const idx of [0, 1, 2, 0, 2, 3]) {
      const [s, j] = q[idx];
      const p = a(s, j), m = nrm(s), t = su(s, j);
      g.push('position', 3, p.x, p.y, p.z); g.push('normal', 3, m.x, m.y, m.z); g.push('aSU', 2, t[0], t[1]);
    }
  }
}

/** A box in a case's own frame, written out in world space with its local point and normal kept. */
function box(g: Geo, m: THREE.Matrix4, k: number, part: number, cx: number, cy: number, cz: number, w: number, h: number, d: number) {
  const nm = new THREE.Matrix3().setFromMatrix4(m);
  const faces: [number[], number[], number[]][] = [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]],
    [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [0, 0, -1], [1, 0, 0]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  ];
  const half = [w / 2, h / 2, d / 2], ctr = [cx, cy, cz];
  for (const [n, a, b] of faces) {
    const corner = (sa: number, sb: number) => [0, 1, 2].map((i) => ctr[i] + (n[i] + a[i] * sa + b[i] * sb) * half[i]);
    const c = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    const wn = V(n[0], n[1], n[2]).applyMatrix3(nm).normalize();
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const p = V(c[i][0], c[i][1], c[i][2]).applyMatrix4(m);
      g.push('position', 3, p.x, p.y, p.z); g.push('normal', 3, wn.x, wn.y, wn.z);
      g.push('aL', 3, ...c[i]); g.push('aNL', 3, ...n); g.push('aK', 1, k); g.push('aPart', 1, part);
    }
  }
}

/** The four panes of a case, without top or bottom: the lid and the deck close it. */
function glassGeo() {
  const w = CASE.W - 0.006, h = CASE.GLASS, g = new Geo();
  const sides: [number[], number[]][] = [[[0, 0, 1], [1, 0, 0]], [[0, 0, -1], [-1, 0, 0]], [[1, 0, 0], [0, 0, -1]], [[-1, 0, 0], [0, 0, 1]]];
  for (const [n, a] of sides) {
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sa, sb]) => [n[0] * w / 2 + a[0] * sa * w / 2, sb * h / 2, n[2] * w / 2 + a[2] * sa * w / 2]);
    for (const i of [0, 1, 2, 0, 2, 3]) { g.push('position', 3, ...c[i]); g.push('normal', 3, ...n); }
  }
  return g.done();
}

export type Opts = { images: Record<string, HTMLImageElement>; lite: boolean; maxAniso: number };

type Case = {
  k: number; s: number; side: number; inv: THREE.Matrix4;
  centre: THREE.Vector3; out: THREE.Vector3; along: THREE.Vector3;
  thing: THREE.Mesh | null; back: THREE.Mesh; front: THREE.Mesh; w: number; h: number;
  lit: number; on: number;
};

export class World {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(44, 1, 0.05, 120);
  cases: Case[] = [];
  pointer = new THREE.Vector2(9, 9);
  moved = false;
  hover = -1;
  mode: 'walk' | 'focus' = 'walk';
  focusK = -1;
  arrive = 0;               // seconds since the lights began to come on
  dim = 0;                  // the whole room dims behind an opened object
  debug: { eye: THREE.Vector3; look: THREE.Vector3 } | null = null;
  info = { s: 0, end: 0, settled: true, rays: new THREE.Vector3(0.5, 0.5, 0) };

  private floor: THREE.ShaderMaterial;
  private door: THREE.ShaderMaterial | null = null;
  private eye = V(); private look = V();
  private fly = { t: 1, dur: 1, eye0: V(), look0: V() };
  private tall = false;
  private aspect = 1;
  private ray = new THREE.Raycaster();
  private flip = new THREE.Matrix4().makeScale(1, -1, 1);
  private vp = new THREE.Matrix4();
  private tE = V(); private tL = V();
  private near = new Float32Array(NN);
  private order = Array.from({ length: NN }, (_, k) => k);

  constructor(private o: Opts) {
    const C = common;
    // ---- the room
    const wall = new Geo();
    for (const side of [-1, 1]) strip(wall, -7, S_END, 0.25, (s, j) => at(s, side * HALF, j * CEIL), (s) => [s, side * HALF], (s) => rightAt(s).multiplyScalar(-side));
    this.add(new THREE.Mesh(wall.done(), wallMat()), true);

    const flat = (y: number) => {
      const g = new Geo();
      for (const [u0, u1] of [[-HALF, 0], [0, HALF]]) strip(g, -7, S_END, 0.5, (s, j) => at(s, j ? u1 : u0, y), (s, j) => [s, j ? u1 : u0], () => V(0, y > 0 ? -1 : 1, 0));
      return g.done();
    };
    this.floor = floorMat(new THREE.Texture(), new THREE.Texture());
    this.add(new THREE.Mesh(flat(0), this.floor), false);
    this.add(new THREE.Mesh(flat(CEIL), ceilMat()), true);

    // the far wall with its lit door, and the plain wall behind where the walk begins
    for (const [s, door] of [[S_END, 1], [-7, 0]] as const) {
      const g = new Geo();
      const f = fwdAt(s).multiplyScalar(s > 0 ? -1 : 1);
      for (const [u, y] of [[-HALF, 0], [HALF, 0], [HALF, CEIL], [-HALF, 0], [HALF, CEIL], [-HALF, CEIL]]) {
        const p = at(s, u, y);
        g.push('position', 3, p.x, p.y, p.z); g.push('normal', 3, f.x, f.y, f.z); g.push('aL', 2, u, y);
      }
      const m = endMat(); m.uniforms.uDoor.value = door;
      if (door) this.door = m;
      this.add(new THREE.Mesh(g.done(), m), true);
    }

    // ---- the cases
    const plates = this.plates(), things = this.atlas();
    const steel = new Geo();
    const glass = glassGeo();
    const W = CASE.W, cw = W / 2, top = CASE.DECK + CASE.GLASS;
    // on a tall narrow screen the cases stand nearer the middle, so they come towards the eye instead of off the sides
    const uCase = innerWidth / innerHeight < 0.8 ? 1.3 : U_CASE;
    C.uUCase.value = uCase;
    for (let k = 0; k < NN; k++) {
      const s = sAt(k), side = sideOf(k);
      const centre = at(s, side * uCase, 0);
      const out = rightAt(s).multiplyScalar(-side);        // the case's front looks back into the walk
      const along = fwdAt(s).multiplyScalar(-side);         // chosen so that along x up = out
      const m = new THREE.Matrix4().makeBasis(along, V(0, 1, 0), out).setPosition(centre);
      box(steel, m, k, 0, 0, (0.06 + CASE.DECK) / 2, 0, W, CASE.DECK - 0.06, W);
      box(steel, m, k, 1, 0, 0.03, 0, W - 0.07, 0.06, W - 0.07);
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(steel, m, k, 2, x * (cw - 0.011), CASE.DECK + CASE.GLASS / 2, z * (cw - 0.011), 0.022, CASE.GLASS, 0.022);
      box(steel, m, k, 3, 0, top + CASE.LID / 2, 0, W + 0.02, CASE.LID, W + 0.02);
      const hang = CEIL - top - CASE.LID;
      for (const [x, z] of [[-0.36, 0.36], [0.36, -0.36]]) box(steel, m, k, 4, x, top + CASE.LID + hang / 2, z, 0.008, hang, 0.008);

      const mk = (back: boolean) => {
        const g = new THREE.Mesh(glass, glassMat(k, back));
        g.matrixAutoUpdate = false;
        g.matrix.copy(m).multiply(new THREE.Matrix4().makeTranslation(0, CASE.DECK + CASE.GLASS / 2, 0));
        g.matrixWorld.copy(g.matrix);
        this.add(g, false);
        return g;
      };
      const back = mk(true), front = mk(false);

      const p = ALL[k], im = o.images[p.key];
      let thing: THREE.Mesh | null = null, w = 0, h = 0;
      if (im) {
        const tex = new THREE.Texture(im);
        tex.colorSpace = THREE.SRGBColorSpace; tex.premultiplyAlpha = true; tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = o.maxAniso; tex.needsUpdate = true;
        h = p.h; w = (h * im.naturalWidth) / im.naturalHeight;
        if (w > 0.84) { h *= 0.84 / w; w = 0.84; }
        const pg = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
        thing = new THREE.Mesh(pg, thingMat(tex, k));
        thing.position.set(centre.x, CASE.DECK + 0.004, centre.z);
        thing.scale.set(w, h, 1);
        this.add(thing, true);
      }
      C.uCase.value[k].set(centre.x, CASE.DECK + CASE.GLASS / 2, centre.z, side);
      C.uSlit.value[k].set(s, side);
      C.uSize.value[k].set(w, h);
      this.cases.push({ k, s, side, inv: m.clone().invert(), centre, out, along, thing, back, front, w, h, lit: 0, on: 0 });
    }
    this.add(new THREE.Mesh(steel.done(), steelMat(plates, things)), true);
  }

  private add(mesh: THREE.Mesh, inMirror: boolean) {
    mesh.frustumCulled = false;
    mesh.layers.set(0);
    if (inMirror) mesh.layers.enable(1);
    this.scene.add(mesh);
  }

  /** The name plates: one row each, white on black, read as letters cut into steel. */
  private plates() {
    const rw = 1024, rh = 128, c = document.createElement('canvas');
    c.width = rw; c.height = rh * NN;
    const g = c.getContext('2d')!;
    const spacing = (v: string) => { if ('letterSpacing' in g) (g as unknown as { letterSpacing: string }).letterSpacing = v; };
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left';
    ALL.forEach((p, k) => {
      const y = (NN - 1 - k) * rh + rh / 2;
      g.font = '600 30px "Josefin Sans"'; spacing('7px');
      g.fillText(`N° ${String(k + 1).padStart(2, '0')}`, 44, y - 22);
      g.font = 'italic 46px "Sorts Mill Goudy"'; spacing('0px');
      g.fillText(p.name, 44, y + 24);
    });
    const t = new THREE.CanvasTexture(c);
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = this.o.maxAniso;
    return t;
  }

  /** Every object small, four by three, for what the black decks reflect. */
  private atlas() {
    const cs = 512, c = document.createElement('canvas');
    c.width = cs * 4; c.height = cs * 3;
    const g = c.getContext('2d')!;
    ALL.forEach((p, k) => { const im = this.o.images[p.key]; if (im) g.drawImage(im, (k % 4) * cs, Math.floor(k / 4) * cs, cs, cs); });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }

  resize(w: number, h: number) {
    this.aspect = w / h;
    this.tall = this.aspect < 0.8;
    this.camera.aspect = this.aspect;
    this.camera.fov = this.tall ? 60 : this.aspect < 1.2 ? 54 : 44;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- where the eye is
  /** Scroll (screens) to metres along the walk: one even pace, nothing added. */
  sOf(ys: number) {
    return W_FROM + (clamp(ys, 0, S_WALK) / S_PER) * SP;
  }

  /** On the middle line, looking straight down the walk. The curve turns the view; nothing else does. */
  private walkPose(s: number, eye: THREE.Vector3, look: THREE.Vector3) {
    at(s, 0, 1.6, eye);
    at(s + 9, 0, 1.36, look);
  }

  private endPose(e: number, eye: THREE.Vector3, look: THREE.Vector3) {
    this.walkPose(W_TO, eye, look);
    const k = ease(e);
    eye.lerp(at(S_END - (this.tall ? 6.4 : 5.4), 0, 1.6), k);
    look.lerp(at(S_END, this.tall ? 0.6 : -1.5, 1.7), k);
  }

  private focusPose(k: number, eye: THREE.Vector3, look: THREE.Vector3) {
    const c = this.cases[k];
    const mid = CASE.DECK + Math.max(c.h, 0.3) * 0.5 + 0.03;
    const d = this.tall ? 3.1 : 2.2;
    eye.copy(c.centre).addScaledVector(c.out, d + CASE.W / 2).setY(mid + 0.3);
    look.copy(c.centre).setY(mid);
    if (!this.tall) {
      // the case stands left of the middle; the words go on the right
      const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.aspect;
      look.addScaledVector(c.along, 0.32 * eye.distanceTo(look) * half);
    } else {
      look.y -= 0.2;
    }
  }

  focus(k: number, dur = 2.7) {
    const f = this.fly;
    f.eye0.copy(this.eye); f.look0.copy(this.look); f.t = 0; f.dur = dur;
    this.mode = 'focus'; this.focusK = k;
  }
  walk(dur = 2.3) {
    if (this.mode !== 'focus') return;
    const f = this.fly;
    f.eye0.copy(this.eye); f.look0.copy(this.look); f.t = 0; f.dur = dur;
    this.mode = 'walk';
  }

  update(dt: number, time: number, ys: number) {
    const C = common;
    C.uTime.value = time;
    const I = this.info;
    I.end = clamp((ys - S_WALK) / (S_TOTAL - S_WALK));
    const s = this.sOf(ys);
    I.s = s;

    const eye = this.tE, look = this.tL;
    if (I.end > 0) this.endPose(I.end, eye, look); else this.walkPose(s, eye, look);
    if (this.mode === 'focus') this.focusPose(this.focusK, eye, look);
    const f = this.fly;
    if (f.t < 1) {
      f.t = Math.min(1, f.t + dt / f.dur);
      const k = ease(f.t);
      eye.lerpVectors(f.eye0, eye, k);
      look.lerpVectors(f.look0, look, ease(clamp(f.t * 1.12)));
    }
    I.settled = f.t >= 1;
    this.eye.copy(eye); this.look.copy(look);
    const cam = this.camera;
    if (this.debug) { cam.position.copy(this.debug.eye); cam.lookAt(this.debug.look); }
    else { cam.position.copy(eye); cam.lookAt(look); }
    cam.updateMatrixWorld();

    // ---- the lights: on arrival they come on from the nearest case to the farthest
    this.arrive += dt;
    C.uSlitI.value = smooth(this.arrive / 0.55) * (1 - this.dim);
    if (this.door) this.door.uniforms.uDoor.value = smooth((this.arrive - 0.9) / 0.5) * (0.6 + 0.25 * I.end);
    const near = this.near, order = this.order;
    for (const c of this.cases) near[c.k] = c.centre.distanceTo(cam.position);
    order.sort((a, b) => near[a] - near[b]);
    order.forEach((k, rank) => { this.cases[k].on = smooth((this.arrive - 0.15 - rank * 0.07) / 0.35); });
    for (const c of this.cases) {
      let want = c.on;
      if (c.k === this.hover && this.mode === 'walk') want *= 1.4;
      if (this.mode === 'focus') want *= c.k === this.focusK ? 1.12 : 0.55;
      c.lit = c.on < 1 ? want : damp(c.lit, want, 6, dt);
      C.uLit.value[c.k] = c.lit * (1 - this.dim * 0.85);
      // each object turns to face the visitor, as a thing held up to them would
      if (c.thing) {
        const yaw = Math.atan2(cam.position.x - c.centre.x, cam.position.z - c.centre.z);
        c.thing.rotation.y = yaw;
        C.uYaw.value[c.k] = yaw;
      }
    }
    // far cases first, so glass in front of glass blends right
    for (let i = 0; i < NN; i++) {
      const rank = NN - 1 - i, c = this.cases[order[i]];
      c.back.renderOrder = 10 + rank * 3; if (c.thing) c.thing.renderOrder = 11 + rank * 3; c.front.renderOrder = 12 + rank * 3;
    }
  }

  render(renderer: THREE.WebGLRenderer, post: Post) {
    const C = common, cam = this.camera;
    const vp = this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    // what the black floor holds: everything above it, drawn upside down
    C.uVP.value.multiplyMatrices(vp, this.flip);
    C.uCam.value.set(cam.position.x, -cam.position.y, cam.position.z);
    C.uFlip.value = -1;
    cam.layers.set(1);
    renderer.setRenderTarget(post.refl); renderer.clear(); renderer.render(this.scene, cam);
    post.soften();
    C.uVP.value.copy(vp);
    C.uCam.value.copy(cam.position);
    C.uFlip.value = 1;
    cam.layers.set(0);
    this.floor.uniforms.tRefl.value = post.refl.texture;
    this.floor.uniforms.tSoft.value = post.soft.texture;
    (this.floor.uniforms.uRes.value as THREE.Vector2).set(post.scene.width, post.scene.height);
    renderer.setRenderTarget(post.scene); renderer.clear(); renderer.render(this.scene, cam);
  }

  // ---------------------------------------------------------------- what the hand is on
  pick() {
    this.ray.setFromCamera(this.pointer, this.camera);
    let best = -1, bt = Infinity;
    const top = CASE.DECK + CASE.GLASS + CASE.LID, cw = CASE.W / 2 + 0.02;
    for (const c of this.cases) {
      if (!c.thing || c.on < 0.5) continue;
      const o = this.ray.ray.origin.clone().applyMatrix4(c.inv), d = this.ray.ray.direction.clone().transformDirection(c.inv);
      let t0 = 0, t1 = Infinity;
      for (const [lo, hi, oi, di] of [[-cw, cw, o.x, d.x], [0, top, o.y, d.y], [-cw, cw, o.z, d.z]]) {
        if (Math.abs(di) < 1e-6) { if (oi < lo || oi > hi) { t1 = -1; break; } continue; }
        let a = (lo - oi) / di, b = (hi - oi) / di;
        if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      }
      if (t1 >= t0 && t0 < bt && t0 < 18) { bt = t0; best = c.k; }
    }
    return best;
  }

  /** Where case k's object is on the screen, in pixels, and the top of its lid. */
  screen(k: number, vw: number, vh: number) {
    const c = this.cases[k];
    const toCam = V().subVectors(this.camera.position, c.centre).setY(0).normalize();
    const right = V(toCam.z, 0, -toCam.x);
    const pts = [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]].map(([x, y]) =>
      c.centre.clone().setY(CASE.DECK + y * c.h).addScaledVector(right, x * c.w).project(this.camera));
    const xs = pts.map((p) => (p.x * 0.5 + 0.5) * vw), ys = pts.map((p) => (0.5 - p.y * 0.5) * vh);
    const lid = c.centre.clone().setY(CASE.DECK + CASE.GLASS + CASE.LID + 0.08).project(this.camera);
    return {
      x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys),
      lidX: (lid.x * 0.5 + 0.5) * vw, lidY: (0.5 - lid.y * 0.5) * vh,
    };
  }
}
