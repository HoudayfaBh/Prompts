import * as THREE from 'three';
import { hangVert, filmFrag, printFrag, haloFrag, fullVert, backFrag, wireVert, wireFrag, dustVert, dustFrag, typeVert, typeFrag } from './shaders';
import { PHOTOS, N, MM, Z0, Z_BURN, Z_BOX, Z_DARK, GAP, U_END, S_TRAVEL, S_BURN, S_STEP, LINES } from './data';
import { stripTexture, typeTexture, rng, type Strip } from './film';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const TAU = Math.PI * 2;

export type Plan = { z: number; u: number; white: number; reveal: number; dark: boolean };

/** Where a scroll position (in screens) puts you. */
export function plan(y: number): Plan {
  if (y <= S_TRAVEL) {
    const z = mix(Z0, Z_BURN, y / S_TRAVEL);
    return { z, u: -9, white: smooth(-49, -64, z) * 0.55, reveal: 1, dark: false };
  }
  if (y <= S_TRAVEL + S_BURN) {
    const k = (y - S_TRAVEL) / S_BURN;
    const z = mix(Z_BURN, Z_BOX - 1, k);
    return { z, u: -9, white: Math.max(smooth(-49, -64, z) * 0.55, smooth(-0.35, 0.5, k)), reveal: 1, dark: false };
  }
  const v = (y - S_TRAVEL - S_BURN) / S_STEP - 2;
  // linger in front of each print, move on between them
  const a = 0.56 * smooth(-0.9, -0.1, v) * (1 - smooth(N - 1 + 0.05, N - 1 + 0.6, v));
  const u = v - (a / TAU) * Math.sin(TAU * v);
  return { z: Z_DARK - (u + 1) * GAP, u, white: 0, reveal: smooth(-2, -0.95, v), dark: true };
}

type Hang = {
  group: THREE.Group; x: number; z: number; len: number; yaw: number;
  a: number; b: number; va: number; vb: number; phase: number; mid: THREE.Vector3;
};
type Print = {
  k: number; mesh: THREE.Mesh; mat: THREE.ShaderMaterial; halo: THREE.ShaderMaterial;
  hinge: THREE.Vector3; centre: THREE.Vector3; yaw: number; w: number; h: number;
  a: number; b: number; va: number; vb: number; phase: number;
  lit: number; dev: number; devOn: boolean; open: number; openTo: number; flip: number; flipTo: number;
  tex: THREE.Texture; big: THREE.Texture | null; loupe: number;
};
// 'fit' is the distance a sign is read from and 'span' the width that must fit the screen there;
// on a narrow screen the sign shrinks towards 'pivot'.
type Sign = { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; z: number; dark: boolean; rest: number; y0: number; span: number; fit: number; pivot: number; near: number };

export type Options = {
  renderer: THREE.WebGLRenderer;
  images: Record<string, HTMLImageElement>;
  lite: boolean;
  still: boolean;
  src: (key: string, size: '' | '-s' | '-l') => string;
};

export class World {
  scene = new THREE.Scene();
  typeScene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  shared = {
    uFocus: { value: 9 }, uPx: { value: 1 }, uFogK: { value: 0.021 }, uFog2: { value: 0 }, uSoft: { value: 0 },
    uFront: { value: new THREE.Vector3(0.16, 0.045, 0.012) }, uSheen: { value: 0.5 }, uGhost: { value: 0 },
    uWall: { value: new THREE.Vector4(0.5, 0.5, 0.3, 0.2) }, uRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
  };
  back: THREE.ShaderMaterial;
  wire: THREE.ShaderMaterial;
  clip: THREE.ShaderMaterial;
  dust!: THREE.ShaderMaterial;
  hangs: Hang[] = [];
  prints: Print[] = [];
  signs: Sign[] = [];
  film = new THREE.Group();
  dark = new THREE.Group();
  typeOn = false;
  inDark = false;
  hovered = -1;
  opened = -1;
  dim = 0;
  light = { uv: new THREE.Vector2(0.5, 0.5), on: 1 };
  pointer = new THREE.Vector2(0, 0);
  pv = new THREE.Vector2(0, 0);
  eye = new THREE.Vector2(0, 0);
  arrive = 0;           // 0 at load, 1 when the arrival has settled
  u = -9;
  lastZ = Z0;
  speed = 0;
  private path: THREE.CatmullRomCurve3;
  private frames: Record<number, { base: THREE.Vector3; fwd: THREE.Vector3; right: THREE.Vector3 }> = {};
  private pathCount: number;
  private lamp = new THREE.Vector3();
  private box = new THREE.Vector3(0, -0.4, Z_BOX);
  private ray = new THREE.Raycaster();
  private opts: Options;
  private v = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private m = new THREE.Matrix4();
  private e = new THREE.Euler();
  private one = new THREE.Vector3(1, 1, 1);
  private hv = new THREE.Vector3();
  private fwd = new THREE.Vector3();
  private trav = 0;
  private hq = new THREE.Quaternion();
  private loaderL = new THREE.TextureLoader();
  portrait = false;

  constructor(opts: Options) {
    this.opts = opts;
    const { renderer, images, lite } = opts;
    const anis = Math.min(lite ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
    this.scene.add(this.camera, this.film, this.dark);

    // ---- what is behind everything
    this.back = new THREE.ShaderMaterial({
      vertexShader: fullVert, fragmentShader: backFrag, depthTest: false, depthWrite: false,
      uniforms: {
        uLight: { value: new THREE.Vector2(0.5, 0.55) }, uHalf: { value: new THREE.Vector2(0.2, 0.13) },
        uLamp: { value: new THREE.Vector2(0.5, 0.6) }, uLampR: { value: 0.02 },
        uPhase: { value: 0 }, uAspect: { value: 1 }, uTime: this.shared.uTime, uDim: { value: 0 },
      },
    });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.back);
    sky.frustumCulled = false; sky.renderOrder = -10;
    this.scene.add(sky);

    this.wire = new THREE.ShaderMaterial({
      vertexShader: wireVert, fragmentShader: wireFrag, transparent: true, depthWrite: false,
      uniforms: { uColor: { value: new THREE.Vector3(0.30, 0.13, 0.05) }, uFogK: this.shared.uFogK, uFog2: this.shared.uFog2, uAlpha: { value: 0.9 } },
    });
    this.clip = new THREE.ShaderMaterial({
      vertexShader: wireVert, fragmentShader: wireFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Vector3(0.10, 0.045, 0.02) }, uFogK: this.shared.uFogK, uFog2: this.shared.uFog2, uAlpha: { value: 1 } },
    });

    // ---- the gallery path: u = -3 .. N + 2, nine metres to a step, winding left and then right
    const side = (k: number) => (k % 2 ? -1 : 1);
    const heading = (u: number) => 0.86 * Math.sin((TAU * clamp(u, 0, N - 1)) / (N - 1));
    const pts: THREE.Vector3[] = [];
    const at = new THREE.Vector3(0, 1.7, Z_DARK + 2 * GAP);
    for (let i = -3; i <= N + 2; i++) {
      const th = heading(i);
      const fwd = new THREE.Vector3(-Math.sin(th), 0, -Math.cos(th)), right = new THREE.Vector3(Math.cos(th), 0, -Math.sin(th));
      this.frames[i] = { base: at.clone(), fwd, right };
      const p = at.clone();
      if (i >= 0 && i < N) { p.addScaledVector(right, -side(i) * 0.5); p.y = 1.68 + 0.05 * Math.sin(i * 1.7); }
      pts.push(p);
      for (let j = 0; j < 20; j++) { const t = heading(i + (j + 0.5) / 20); at.x -= Math.sin(t) * GAP / 20; at.z -= Math.cos(t) * GAP / 20; }
    }
    this.path = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    this.pathCount = pts.length;
    const endF = this.frames[N + 2];
    this.lamp.copy(endF.base).addScaledVector(endF.fwd, 15).setY(2.75);

    this.buildFilm(images, anis);
    this.buildPrints(images, anis, side);
    this.buildDust();
    this.buildType(anis);
  }

  // ---------------------------------------------------------------- film, hung in rows
  private filmMats(tex: THREE.Texture, w: number, h: number, sheet: boolean) {
    const uniforms = {
      ...this.shared, uMap: { value: tex }, uTex: { value: new THREE.Vector2(w, h) }, uCurl: { value: sheet ? 0.05 : 0.035 },
    };
    const base = { vertexShader: hangVert, fragmentShader: filmFrag, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true };
    const defines: Record<string, string> = sheet ? { SHEET: '' } : {};
    const mul = new THREE.ShaderMaterial({
      ...base, defines, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
    });
    const add = new THREE.ShaderMaterial({
      ...base, defines: { ...defines, ADD: '' }, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    return [mul, add];
  }

  private hang(parent: THREE.Group, list: Hang[], mats: THREE.Material[], w: number, h: number, x: number, top: number, z: number, yaw: number, uv: [number, number, number, number], seed: number) {
    const geo = new THREE.PlaneGeometry(w, h, 6, 1);
    geo.translate(0, -h / 2 - 0.05, 0);
    const at = geo.attributes.uv as THREE.BufferAttribute;
    const map = new Float32Array(at.count * 2);
    for (let i = 0; i < at.count; i++) { map[i * 2] = uv[0] + at.getX(i) * uv[2]; map[i * 2 + 1] = uv[1] + at.getY(i) * uv[3]; }
    geo.setAttribute('aMap', new THREE.BufferAttribute(map, 2));
    const count = geo.index!.count;
    geo.addGroup(0, count, 0); geo.addGroup(0, count, 1);
    const mesh = new THREE.Mesh(geo, mats);
    mesh.renderOrder = 2;
    const group = new THREE.Group();
    group.position.set(x, top, z);
    group.rotation.order = 'YXZ';
    group.rotation.y = yaw;
    group.add(mesh);
    parent.add(group);
    const r = rng(seed);
    list.push({ group, x, z, len: h, yaw, a: 0, b: 0, va: 0, vb: 0, phase: r() * TAU, mid: new THREE.Vector3(x, top - h / 2, z) });
  }

  private buildFilm(images: Record<string, HTMLImageElement>, anis: number) {
    const { lite } = this.opts;
    const keys = PHOTOS.map((p) => p.key);
    const all = keys.map((k) => images[k]);
    const s = lite ? 5 : 8;
    const strips: { strip: Strip; mats: THREE.Material[] }[] = [];
    const rolls: { strip: Strip; mats: THREE.Material[] }[] = [];
    for (let i = 0; i < (lite ? 4 : 7); i++) { const strip = stripTexture(all, i + 1, '35', s, anis); strips.push({ strip, mats: this.filmMats(strip.tex, strip.w, strip.h, false) }); }
    for (let i = 0; i < (lite ? 2 : 3); i++) { const strip = stripTexture(all, i + 31, '120', s * 0.82, anis); rolls.push({ strip, mats: this.filmMats(strip.tex, strip.w, strip.h, false) }); }
    const sheets: Record<string, { mats: THREE.Material[]; ar: number }> = {};
    const sheet = (key: string) => {
      if (!sheets[key]) {
        const img = images[key];
        const tex = new THREE.Texture(img);
        tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = anis; tex.needsUpdate = true;
        this.textures[key] = tex;
        sheets[key] = { mats: this.filmMats(tex, img.naturalWidth, img.naturalHeight, true), ar: img.naturalWidth / img.naturalHeight };
      }
      return sheets[key];
    };

    type Row = { z: number; top: number; items: Item[] };
    type Item = { kind: 'strip' | 'roll' | 'sheet'; x: number; dz?: number; n?: number; key?: string; w?: number; yaw?: number; drop?: number; abs?: boolean };
    // The first rows are composed by hand, in world x: they are the opening picture.
    const rows: Row[] = [
      { z: 1.4, top: 5.3, items: [
        { kind: 'sheet', key: 'stair', x: -2.55, w: 3.0, yaw: 0.2, dz: 0.3, drop: 1.25 },
        { kind: 'strip', x: -5.0, n: 6, dz: -0.5, yaw: 0.2 },
        { kind: 'strip', x: 1.75, n: 6, dz: 0.5, yaw: -0.22 },
        { kind: 'strip', x: 2.5, n: 7, dz: -0.2, yaw: 0.1 },
        { kind: 'roll', x: 4.1, n: 4, dz: 0.8, yaw: -0.3 },
        { kind: 'strip', x: -6.9, n: 7, dz: 0.4, yaw: 0.35 },
        { kind: 'strip', x: 6.4, n: 6, dz: -0.6, yaw: -0.25 },
      ] },
      { z: -3.4, top: 5.4, items: [
        { kind: 'sheet', key: 'horse', x: 2.75, w: 3.1, yaw: -0.2, drop: 1.0 },
        { kind: 'strip', x: -2.6, n: 6, dz: 0.5, yaw: 0.1 },
        { kind: 'strip', x: -3.35, n: 7, dz: -0.3, yaw: 0.24 },
        { kind: 'roll', x: -5.2, n: 4, yaw: 0.2, dz: 0.6 },
        { kind: 'strip', x: 5.0, n: 7, dz: -0.6 },
        { kind: 'strip', x: 5.75, n: 5, dz: 0.3, yaw: -0.3 },
        { kind: 'roll', x: 7.6, n: 4, dz: 0.2, yaw: -0.4 },
      ] },
      { z: -8.6, top: 5.5, items: [
        { kind: 'sheet', key: 'cross', x: -3.45, w: 2.3, yaw: 0.18, drop: 0.7 },
        { kind: 'strip', x: 0.55, n: 7, dz: 0.5 },
        { kind: 'strip', x: 1.3, n: 5, dz: -0.3, yaw: -0.3 },
        { kind: 'roll', x: 2.8, n: 4, yaw: -0.14 },
        { kind: 'strip', x: 4.6, n: 6, dz: 0.8 },
        { kind: 'strip', x: -5.6, n: 6, dz: 0.3 },
        { kind: 'strip', x: -6.35, n: 7, dz: -0.6, yaw: 0.3 },
        { kind: 'sheet', key: 'pier', x: 7.3, w: 2.6, yaw: -0.3, dz: -0.5, drop: 0.9 },
      ] },
      // a lower wire: film that hangs below the eye
      { z: -6.0, top: 0.95, items: [
        { kind: 'strip', x: 2.9, n: 5, yaw: 0.2 },
        { kind: 'strip', x: 3.65, n: 6, dz: 0.4, yaw: -0.2 },
        { kind: 'roll', x: -2.2, n: 3, dz: -0.3, yaw: 0.25 },
        { kind: 'strip', x: -4.2, n: 5, dz: 0.3 },
      ] },
    ].map((row) => ({ ...row, items: row.items.map((it) => ({ ...it, abs: true }) as Item) }));
    // The rest: a seeded forest of curtains that leaves the way through open.
    const r = rng(41);
    const featured = ['sheet', 'road', 'bird', 'watch', 'train', 'horse', 'tide', 'bake', 'stair', 'olive', 'pier', 'cross'];
    let fi = 0, ri = 0;
    for (let z = -12.8; z >= -61; z -= 4.3) {
      const items: Item[] = [];
      const taken: [number, number][] = [];
      const free = (x: number, half: number) => Math.abs(x) > 0.62 + half && !taken.some(([t, h]) => Math.abs(t - x) < half + h + 0.12);
      const place = (it: Item, half: number, lo: number, hi: number, sideSign = 0) => {
        for (let tries = 0; tries < 40; tries++) {
          const sg = sideSign || (r() < 0.5 ? -1 : 1);
          const x = sg * (lo + r() * (hi - lo));
          if (!free(x, half)) continue;
          taken.push([x, half]); items.push({ ...it, x });
          return;
        }
      };
      const wsheet = 2.2 + r() * 0.9;
      // one sheet close to the way, on alternate sides, so it sweeps past the eye
      place({ kind: 'sheet', key: featured[fi++ % featured.length], x: 0, w: wsheet, yaw: (r() - 0.5) * 0.5, dz: (r() - 0.5) * 1.6, drop: 0.6 + r() * 1.3 }, wsheet / 2, 0.8 + wsheet / 2, 2.6 + wsheet / 2, ri++ % 2 ? -1 : 1);
      if (!lite && r() < 0.5) { const w2 = 2.0 + r() * 0.8; place({ kind: 'sheet', key: featured[fi++ % featured.length], x: 0, w: w2, yaw: (r() - 0.5) * 0.6, dz: (r() - 0.5) * 2, drop: 0.4 + r() * 1.6 }, w2 / 2, 4.5, 8.5); }
      // curtains of 35mm, two or three lengths side by side
      const curtains = lite ? 2 : 3;
      for (let c = 0; c < curtains; c++) {
        const sg = c % 2 ? -1 : 1, x0 = (c === 0 ? 0.95 : 1.4) + r() * (c === 0 ? 1.2 : 5.5), count = 2 + Math.floor(r() * 2);
        for (let i = 0; i < count; i++) {
          const x = sg * (x0 + i * (0.72 + r() * 0.1));
          if (!free(x, 0.3)) continue;
          taken.push([x, 0.3]);
          items.push({ kind: 'strip', x, n: 4 + Math.floor(r() * 4), yaw: (r() - 0.5) * 0.7, dz: (r() - 0.5) * 1.4 });
        }
      }
      for (let i = 0; i < (lite ? 1 : 2); i++) place({ kind: 'roll', x: 0, n: 3 + Math.floor(r() * 2), yaw: (r() - 0.5) * 0.7, dz: (r() - 0.5) * 2.2 }, 0.54, 1.1, 8.8);
      rows.push({ z, top: 5.0 + r() * 0.6, items });
      // every other row, a lower wire a little further on
      if (!lite && ri % 2 === 0) {
        const low: Item[] = [];
        for (let i = 0; i < 4; i++) {
          const x = (i % 2 ? -1 : 1) * (1.5 + r() * 6);
          low.push(r() < 0.7 ? { kind: 'strip', x, n: 4 + Math.floor(r() * 3), yaw: (r() - 0.5) * 0.7, dz: (r() - 0.5) * 1.2 } : { kind: 'roll', x, n: 3, yaw: (r() - 0.5) * 0.6, dz: (r() - 0.5) * 1.2 });
        }
        rows.push({ z: z - 2.1, top: 0.7 + r() * 0.5, items: low });
      }
    }

    const wires: number[] = [], clips: number[] = [];
    const clipAt = (x: number, y: number, z: number, w = 0.075, h = 0.13) => {
      clips.push(x - w, y - h, z, x + w, y - h, z, x + w, y + h * 0.4, z, x - w, y - h, z, x + w, y + h * 0.4, z, x - w, y + h * 0.4, z);
    };
    let seed = 100;
    for (const row of rows) {
      // one wire to a row, sagging a little between its ends
      for (let i = 0; i < 24; i++) {
        const xa = -15 + i * (30 / 24), xb = xa + 30 / 24;
        const sag = (x: number) => row.top + 0.02 + 0.22 * ((x / 15) ** 2 - 1) * 0.5;
        wires.push(xa, sag(xa), row.z, xb, sag(xb), row.z);
      }
      const px = pathX(row.z);
      for (const it of row.items) {
        if (!it.abs) it.x += px;
        const z = row.z + (it.dz ?? 0), yaw = it.yaw ?? 0;
        const top = row.top - (it.drop ?? 0) - (it.dz ? 0.02 : 0);
        seed++;
        if (it.kind === 'sheet') {
          const sh = sheet(it.key!);
          const w = it.w!, h = w / sh.ar;
          this.hang(this.film, this.hangs, sh.mats, w, h, it.x, top, z, yaw, [0, 0, 1, 1], seed);
          clipAt(it.x - w * 0.3, top, z, 0.05, 0.11); clipAt(it.x + w * 0.3, top, z, 0.05, 0.11);
        } else {
          const pool = it.kind === 'strip' ? strips : rolls;
          const { strip, mats } = pool[seed % pool.length];
          const n = it.n!, w = strip.wide * MM, h = n * strip.pitch * MM;
          const v0 = (seed * 0.37) % 1, flip = seed % 3 === 0;
          this.hang(this.film, this.hangs, mats, w, h, it.x, top, z, yaw, [flip ? 1 : 0, v0, flip ? -1 : 1, n / strip.frames], seed);
          clipAt(it.x, top, z, 0.045, 0.1);
        }
        if (it.dz) wires.push(it.x, row.top, row.z, it.x, top, z);   // a short drop from the wire
      }
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    const lines = new THREE.LineSegments(wg, this.wire);
    lines.renderOrder = 1.5; lines.frustumCulled = false;
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(clips, 3));
    const cm = new THREE.Mesh(cg, this.clip);
    cm.renderOrder = 3.5; cm.frustumCulled = false;
    this.film.add(lines, cm);
  }
  textures: Record<string, THREE.Texture> = {};

  // ---------------------------------------------------------------- the twelve prints
  private buildPrints(images: Record<string, HTMLImageElement>, anis: number, side: (k: number) => number) {
    const wires: number[] = [], clips: number[] = [];
    const r = rng(7);
    PHOTOS.forEach((p, k) => {
      const img = images[p.key];
      let tex = this.textures[p.key];
      if (!tex) {
        tex = new THREE.Texture(img);
        tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = anis; tex.needsUpdate = true;
        this.textures[p.key] = tex;
      }
      // the sheet of paper: the picture and a border all round
      const ih = p.ar > 1.2 ? 1.72 : p.ar > 0.9 ? 1.95 : 2.2;
      const border = 0.058;
      const h = ih / (1 - 2 * border), w = ih * p.ar + 2 * border * h;
      const fr = this.frames[k];
      const view = fr.base.clone().addScaledVector(fr.right, -side(k) * 0.5);
      const centre = fr.base.clone().addScaledVector(fr.fwd, 4.4).addScaledVector(fr.right, side(k) * (0.78 + w * 0.46));
      centre.y = 1.74 + (r() - 0.5) * 0.16;
      const yaw = Math.atan2(view.x - centre.x, view.z - centre.z);
      const hinge = new THREE.Vector3(centre.x, centre.y + h / 2 + 0.06, centre.z);
      const mat = new THREE.ShaderMaterial({
        vertexShader: hangVert, fragmentShader: printFrag, transparent: true, side: THREE.DoubleSide, forceSinglePass: true,
        uniforms: {
          ...this.shared, uMap: { value: tex }, uTex: { value: new THREE.Vector2(img.naturalWidth, img.naturalHeight) }, uCurl: { value: 0.03 },
          uLit: { value: 0 }, uDev: { value: 0 }, uDim: { value: 0 }, uOpen: { value: 0 }, uSeed: { value: k * 3.7 },
          uLoupe: { value: new THREE.Vector4(0.5, 0.5, 0.17, 0) }, uAspect: { value: w / h },
        },
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 8, 1), mat);
      mesh.matrixAutoUpdate = false; mesh.renderOrder = 1; mesh.userData.k = k;
      const halo = new THREE.ShaderMaterial({
        vertexShader: hangVert, fragmentShader: haloFrag, transparent: true, depthWrite: false,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        uniforms: { uLit: { value: 0 }, uAspect: { value: w / h }, uCurl: { value: 0 } },
      });
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, h * 2), halo);
      glow.position.z = -0.04; glow.renderOrder = 0.5;
      mesh.add(glow);
      this.dark.add(mesh);
      this.prints.push({
        k, mesh, mat, halo, hinge, centre, yaw, w, h, a: 0, b: 0, va: 0, vb: 0, phase: r() * TAU,
        lit: 0, dev: 0, devOn: false, open: 0, openTo: 0, flip: 0, flipTo: 0, tex, big: null, loupe: 0,
      });

      // its wire runs off into the dark either way, and two clips hold it
      const dx = Math.cos(yaw), dz = -Math.sin(yaw);
      for (let i = 0; i < 16; i++) {
        const ta = -11 + i * (22 / 16), tb = ta + 22 / 16;
        const sag = (t: number) => hinge.y + 0.2 * ((t / 11) ** 2) * 0.6;
        wires.push(hinge.x + dx * ta, sag(ta), hinge.z + dz * ta, hinge.x + dx * tb, sag(tb), hinge.z + dz * tb);
      }
      for (const t of [-w * 0.32, w * 0.32]) {
        const cx = hinge.x + dx * t, cz = hinge.z + dz * t, cw = 0.045, ch = 0.11;
        clips.push(cx - dx * cw, hinge.y - ch, cz - dz * cw, cx + dx * cw, hinge.y - ch, cz + dz * cw, cx + dx * cw, hinge.y + ch * 0.4, cz + dz * cw,
          cx - dx * cw, hinge.y - ch, cz - dz * cw, cx + dx * cw, hinge.y + ch * 0.4, cz + dz * cw, cx - dx * cw, hinge.y + ch * 0.4, cz - dz * cw);
      }

    });
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    const lines = new THREE.LineSegments(wg, this.wire);
    lines.renderOrder = 1.5; lines.frustumCulled = false;
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(clips, 3));
    const cm = new THREE.Mesh(cg, this.clip);
    cm.renderOrder = 3.5; cm.frustumCulled = false;
    this.dark.add(lines, cm);
  }

  private buildDust() {
    const n = this.opts.lite ? 110 : 320, span = 30;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
    const r = rng(3);
    for (let i = 0; i < n; i++) {
      pos.set([r() * span, r() * 6 - 1, r() * span], i * 3);
      seed.set([r(), r(), r(), r()], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.dust = new THREE.ShaderMaterial({
      vertexShader: dustVert, fragmentShader: dustFrag, transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uTime: this.shared.uTime, uPx: this.shared.uPx, uEye: { value: new THREE.Vector3() }, uSpan: { value: span }, uColor: { value: new THREE.Vector3(0.5, 0.26, 0.1) } },
    });
    const pts = new THREE.Points(g, this.dust);
    pts.frustumCulled = false; pts.renderOrder = 5;
    this.scene.add(pts);
  }

  // ---------------------------------------------------------------- type, hung in the space
  private sign(lines: Parameters<typeof typeTexture>[0], width: number, x: number, y: number, z: number, chan: [number, number], near: number, far: number, dark: boolean, fit = 4.4, span = width, pivot = y, align: 'left' | 'center' = 'center') {
    const t = typeTexture(lines, align, 4, this.opts.lite ? 2048 : 4096);
    const mat = new THREE.ShaderMaterial({
      vertexShader: typeVert, fragmentShader: typeFrag, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uMap: { value: t.tex }, uChan: { value: new THREE.Vector2(chan[0], chan[1]) }, uShow: { value: 1 }, uNear: { value: near }, uFar: { value: far } },
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / t.ratio), mat);
    mesh.position.set(x, y, z);
    this.typeScene.add(mesh);
    const s: Sign = { mesh, mat, z, dark, rest: y, y0: y, span, fit, pivot, near };
    this.signs.push(s);
    return s;
  }
  wordmark!: Sign;
  private buildType(_anis: number) {
    const display = '900 $ "Neg Display", "Arial Black", sans-serif';
    const serif = 'italic 500 $ "Newsreader Variable", Georgia, serif';
    this.wordmark = this.sign([{ text: 'NEGATIVE', font: display, size: 640, track: -0.022, lead: 0.98 }], 7.5, 0, 0.46, 3.05, [1, 0], 1.3, 60, false, 4.95, 7.5, 1.25);
    const say = (l: string[], z: number, y: number, w: number) => this.sign(l.map((text) => ({ text, font: serif, size: 300, lead: 1.08 })), w, pathX(z + 4) * 0.9, y, z, [0, 1], 2.4, 14.5, false, 4.3);
    say(LINES.one, -6.1, 2.05, 3.7);
    // the second sentence does what it says: it is the inverse of whatever is behind it
    this.sign(LINES.two.map((text) => ({ text, font: 'italic 600 $ "Newsreader Variable", Georgia, serif', size: 300, lead: 1.08 })), 5.6, pathX(-26.4) * 0.9, 2.1, -30.4, [1, 0], 2.4, 14.5, false, 4.6);
    say(LINES.three, -49.6, 2.15, 4.6);
    // the gallery
    const zp = Z_DARK - 4.6;
    this.sign([{ text: 'THE PRINTS', font: display, size: 420, track: -0.02, lead: 0.98 }], 5.6, 0, 2.5, zp, [1, 0], 1.6, 30, true, 6.2, 5.6, 2.1);
    this.sign(LINES.prints.map((text) => ({ text, font: serif, size: 300, lead: 1.08 })), 3.3, 0, 1.52, zp + 0.02, [0, 1], 1.6, 30, true, 6.2, 5.6, 2.1);
    const endF = this.frames[N + 2];
    const e = endF.base.clone().addScaledVector(endF.fwd, -9.4);
    const stop = this.posAt(U_END, new THREE.Vector3());
    this.sign(LINES.last.map((text) => ({ text, font: serif, size: 300, lead: 1.06 })), 4.4, e.x, 2.62, e.z, [0, 1], 1.2, 26, true, Math.max(2, Math.hypot(stop.x - e.x, stop.z - e.z)));
  }

  // ---------------------------------------------------------------- one frame
  private bufW = 1;
  private bufH = 1;
  resize(w: number, h: number, pxh: number) {
    this.bufH = pxh; this.bufW = Math.round((pxh * w) / h);
    this.camera.aspect = w / h;
    this.portrait = w / h < 0.9;
    this.camera.fov = this.portrait ? 66 : w / h < 1.35 ? 56 : 50;
    this.camera.updateProjectionMatrix();
    this.shared.uPx.value = pxh / 900;
    this.back.uniforms.uAspect.value = w / h;
    // type hung in the space never runs off a narrow screen
    const t = Math.tan((this.camera.fov * Math.PI) / 360);
    for (const s of this.signs) {
      const k = Math.min(1, (0.9 * 2 * s.fit * t * this.camera.aspect) / s.span);
      s.mesh.scale.setScalar(k);
      s.rest = s.pivot + (s.y0 - s.pivot) * k;
      s.mesh.position.y = s.rest;
      // a sign that had to shrink goes before it would run off the sides
      s.mat.uniforms.uNear.value = k < 0.8 ? Math.max(s.near, s.fit * 0.95) : s.near;
    }
  }

  private posAt(u: number, out: THREE.Vector3) {
    return this.path.getPoint(clamp((u + 3) / (this.pathCount - 1), 0, 1), out);
  }

  /** Screen place of an open print: left of the caption, or above it on a phone. */
  private viewPose(p: Print, out: THREE.Matrix4) {
    const cam = this.camera, t = Math.tan((cam.fov * Math.PI) / 360);
    const fitH = this.portrait ? 0.46 : 0.76, fitW = this.portrait ? 0.86 : 0.5;
    const d = Math.max(p.h / fitH / (2 * t), p.w / fitW / (2 * t * cam.aspect));
    const nx = this.portrait ? 0 : -0.37, ny = this.portrait ? 0.4 : 0.02;
    this.v.set(nx * d * t * cam.aspect, ny * d * t, -d);
    const tiltX = -this.eye.y * 0.05, tiltY = this.eye.x * 0.07;
    this.e.set(tiltX, tiltY + Math.PI * inOut(p.flip), 0, 'YXZ');
    this.q.setFromEuler(this.e);
    this.m.compose(this.v, this.q, this.one);
    return out.multiplyMatrices(cam.matrixWorld, this.m);
  }

  frame(dt: number, time: number, pl: Plan, canvasHeightPx: number) {
    const { still } = this.opts;
    const cam = this.camera;
    this.shared.uTime.value = time;
    this.eye.x = damp(this.eye.x, this.pointer.x, 4, dt);
    this.eye.y = damp(this.eye.y, this.pointer.y, 4, dt);
    this.arrive = Math.min(1, this.arrive + dt / 2.2);
    const land = 1 - Math.pow(1 - this.arrive, 4);

    // ---- where you are
    const look = this.v2;
    let weave = 0;
    if (!pl.dark) {
      const z = pl.z + (1 - land) * 2.1;
      weave = smooth(-66, -48, z);
      cam.position.set(pathX(z) * weave, 1.7 + 0.1 * Math.sin(z * 0.11) * weave, z);
      look.set(pathX(z - 13) * weave * 0.8 * smooth(8.5, 2.5, z), 2.12 + 0.1 * Math.sin((z - 13) * 0.11) * weave, z - 13);
      this.u = -9;
    } else {
      const u = pl.u;
      this.u = u;
      this.posAt(u, cam.position);
      // look at the print in front of you, then at the way ahead
      this.posAt(u + 1.0, look); look.y += 0.16;
      // (a narrow screen has no room to look past the print, so it looks straight at it)
      const sig = this.portrait ? 0.4 : 0.5;
      let wsum = this.portrait ? 0.015 : 0.26; look.multiplyScalar(wsum);
      for (const p of this.prints) {
        const w = Math.exp(-(((u - p.k) / sig) ** 2));
        if (w < 1e-4) continue;
        look.x += p.centre.x * w; look.y += p.centre.y * w; look.z += p.centre.z * w;
        wsum += w;
      }
      look.multiplyScalar(1 / wsum);
      if (this.portrait) {
        // a narrow screen stands further back from a wide print
        const th = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * 2 * 0.84;
        let back = 0;
        for (const p of this.prints) {
          const w = Math.exp(-(((u - p.k) / 0.5) ** 2));
          if (w > 1e-3) back += Math.max(0, p.w / th - cam.position.distanceTo(p.centre)) * w;
        }
        this.v.copy(look).sub(cam.position); this.v.y = 0;
        cam.position.addScaledVector(this.v.normalize(), -back);
      }
      const end = smooth(N - 1 + 0.4, U_END, u);
      look.lerp(this.lamp, end * 0.75);
    }
    // the hand moves the eye a little
    const par = this.opened >= 0 ? 0.35 : 1;
    cam.position.x += this.eye.x * 0.34 * par;
    cam.position.y += this.eye.y * 0.2 * par;
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.rotateZ(-this.eye.x * 0.012 * par);
    cam.updateMatrixWorld();
    this.speed = damp(this.speed, Math.abs(cam.position.z - this.lastZ) / Math.max(dt, 1e-3), 6, dt);
    const along = pl.dark ? pl.u * GAP : -pl.z;
    const moved = this.trav - along;      // negative while going forward
    this.trav = along;
    this.lastZ = cam.position.z;
    cam.getWorldDirection(this.fwd);

    this.film.visible = !pl.dark;
    this.dark.visible = pl.dark;
    this.inDark = pl.dark;
    const b = this.back.uniforms;
    b.uPhase.value = pl.dark ? 1 : 0;

    // ---- the lightbox, as the eye sees it
    const t = Math.tan((cam.fov * Math.PI) / 360);
    if (!pl.dark) {
      this.v.copy(this.box).project(cam);
      const dist = Math.max(cam.position.z - Z_BOX, 2);
      (b.uLight.value as THREE.Vector2).set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5);
      (b.uHalf.value as THREE.Vector2).set(33 / (dist * 2 * t), 27 / (dist * 2 * t));
      const hv = b.uHalf.value as THREE.Vector2, lv = b.uLight.value as THREE.Vector2;
      this.shared.uWall.value.set(lv.x, lv.y, hv.x, hv.y);
      this.light.uv.copy(b.uLight.value as THREE.Vector2);
      this.light.on = land;
      this.shared.uFront.value.set(0.66, 0.235, 0.06);
      this.shared.uGhost.value = 0;
      this.shared.uSheen.value = 0.5;
      (this.wire.uniforms.uColor.value as THREE.Vector3).set(0.30, 0.13, 0.05);
      (this.dust.uniforms.uColor.value as THREE.Vector3).set(0.5, 0.26, 0.1);
    } else {
      this.v.copy(this.lamp).project(cam);
      const dist = Math.max(cam.position.distanceTo(this.lamp), 4);
      (b.uLamp.value as THREE.Vector2).set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5);
      b.uLampR.value = 4.3 / (dist * 2 * t);
      this.light.uv.copy(b.uLamp.value as THREE.Vector2);
      this.light.on = 0.55;
      this.shared.uFront.value.set(0.2, 0.022, 0.01);
      this.shared.uGhost.value = 1;
      this.shared.uSheen.value = 0.22;
      (this.wire.uniforms.uColor.value as THREE.Vector3).set(0.34, 0.035, 0.02);
      (this.dust.uniforms.uColor.value as THREE.Vector3).set(0.42, 0.06, 0.03);
    }
    (this.dust.uniforms.uEye.value as THREE.Vector3).copy(cam.position);
    this.dim = damp(this.dim, this.opened >= 0 ? 1 : 0, 5, dt);
    b.uDim.value = this.dim;
    this.shared.uSoft.value = this.dim;
    this.shared.uFocus.value = pl.dark ? 5.2 : 7.6;
    this.shared.uFogK.value = pl.dark ? 0.03 : 0.026;
    this.shared.uFog2.value = pl.dark ? 0 : 0.036;
    this.shared.uRes.value.set(this.bufW, this.bufH);
    void canvasHeightPx;

    // ---- air: everything that hangs swings a little, more when you pass or wave a hand
    this.pv.multiplyScalar(Math.exp(-dt * 6));
    if (!pl.dark) for (const h of this.hangs) {
      const dz = cam.position.z - h.z;
      if (dz < -4 || dz > 46) continue;
      this.sway(h, h.mid, h.len, dz, h.x - cam.position.x, moved, dt, time, still);
      h.group.rotation.set(h.a, h.yaw + h.b, Math.sin(time * 0.31 + h.phase) * 0.012, 'YXZ');
    }

    // ---- the prints
    if (pl.dark) {
      for (const p of this.prints) {
        const du = this.u - p.k;
        const gone = p.open < 0.002 && p.openTo === 0 && (du > 1.6 || du < -7.5);
        p.mesh.visible = !gone;
        if (gone) continue;
        if (!p.devOn && this.u > p.k - 1.55 && pl.reveal > 0.55) p.devOn = true;
        if (p.devOn && p.dev < 1) p.dev = Math.min(1, p.dev + dt / (still ? 0.4 : 2.6));
        const near = this.opened < 0 ? smooth(0.72, 0.22, Math.abs(du)) : 0;
        const want = Math.max(near, this.hovered === p.k && this.opened < 0 ? 1 : 0, p.openTo);
        p.lit = damp(p.lit, want * p.dev, want > p.lit ? 5.5 : 3.2, dt);
        p.open = p.openTo > p.open ? Math.min(p.openTo, p.open + dt / 1.5) : Math.max(p.openTo, p.open - dt / 1.2);
        p.flip = damp(p.flip, p.flipTo, 5.2, dt);
        if (Math.abs(p.flip - p.flipTo) < 0.002) p.flip = p.flipTo;
        const e = inOut(p.open);
        // it hangs: hinge, swing, then the sheet below
        const steady = this.hovered === p.k || p.open > 0 ? 0.25 : 1;
        this.v.copy(p.centre).sub(cam.position);
        this.sway(p, p.centre, p.h, this.v.dot(this.fwd), this.v.x * this.fwd.z - this.v.z * this.fwd.x, moved * steady, dt, time, still);
        this.e.set(p.a, p.yaw + p.b, 0, 'YXZ');
        this.hq.setFromEuler(this.e);
        this.hv.set(0, -p.h / 2 - 0.06, 0).applyQuaternion(this.hq).add(p.hinge);
        if (e > 0) {
          this.viewPose(p, this.m);
          this.m.decompose(this.v2, this.q2, this.one);
          this.hv.lerp(this.v2, e);
          this.hv.y += Math.sin(Math.PI * e) * 0.1;
          this.hq.slerp(this.q2, e);
          this.one.set(1, 1, 1);
        }
        p.mesh.matrix.compose(this.hv, this.hq, this.one);
        p.mesh.matrixWorldNeedsUpdate = true;
        const m = p.mat.uniforms;
        m.uLit.value = p.lit; m.uDev.value = p.dev; m.uOpen.value = e;
        m.uDim.value = this.dim * (1 - e);
        m.uCurl.value = 0.03 * (1 - e);
        p.loupe = damp(p.loupe, this.opened === p.k && this.loupeOn && e > 0.98 ? 1 : 0, 9, dt);
        (m.uLoupe.value as THREE.Vector4).w = p.loupe;
        p.halo.uniforms.uLit.value = p.lit * (1 - 0.4 * e);
        p.mesh.renderOrder = e > 0 ? 4 : 1;
      }
    }

    // ---- type in the space
    let any = false;
    cam.getWorldDirection(this.fwd);
    for (const s of this.signs) {
      const d = this.v.copy(s.mesh.position).sub(cam.position).dot(this.fwd);
      const on = s.dark === pl.dark && d > 0.2 && d < (s.mat.uniforms.uFar.value as number) + 1;
      s.mesh.visible = on;
      if (on) any = true;
    }
    this.wordmark.mat.uniforms.uShow.value = smooth(0.1, 0.75, this.arrive);
    this.wordmark.mesh.position.y = this.wordmark.rest - (1 - land) * 0.5;
    for (const s of this.signs) if (s.dark && s.mesh.visible) s.mat.uniforms.uShow.value = (1 - this.dim) * smooth(0.5, 1, pl.reveal);
    this.typeOn = any;
  }

  private sway(h: { a: number; b: number; va: number; vb: number; phase: number }, mid: THREE.Vector3, len: number, dz: number, dx: number, moved: number, dt: number, time: number, still: boolean) {
    if (still) return;
    const k = 7 / Math.max(len, 1), kb = 2.6;
    let fa = Math.sin(time * 0.37 + h.phase) * 0.012 + Math.sin(time * 0.83 + h.phase * 2.1) * 0.006;
    let fb = Math.sin(time * 0.29 + h.phase * 1.7) * 0.03;
    // the wake of the eye passing
    if (Math.abs(dz) < 3.4 && Math.abs(dx) < 2.6) {
      const f = (1 - Math.abs(dz) / 3.4) * (1 - Math.abs(dx) / 2.6) * clamp(Math.abs(moved) / Math.max(dt, 1e-3) / 6, 0, 2.2);
      fa += f * 0.55 * (moved <= 0 ? 1 : -1);
      fb += f * 1.5 * Math.sign(dx || 1);
    }
    // the hand: a breath of air where the pointer goes
    if (dz > 1.5 && dz < 30 && this.opened < 0) {
      this.v.copy(mid).project(this.camera);
      const ddx = this.v.x - this.pointer.x, ddy = (this.v.y - this.pointer.y) / this.camera.aspect;
      const fall = Math.exp(-(ddx * ddx + ddy * ddy * 0.5) / 0.035) * (1 - smooth(14, 30, dz));
      fb += this.pv.x * fall * 9;
      fa += Math.abs(this.pv.x) * fall * 1.6 + this.pv.y * fall * 2.0;
    }
    h.va += (fa * 6 - h.a * k - h.va * 1.15) * dt;
    h.vb += (fb * 4 - h.b * kb - h.vb * 1.0) * dt;
    h.a = clamp(h.a + h.va * dt, -0.6, 0.6);
    h.b = clamp(h.b + h.vb * dt, -1.15, 1.15);
  }

  /** The arrival: the nearest film is still swinging from being hung. */
  settle() {
    this.arrive = 0;
    for (const h of this.hangs) if (h.z > -12) { h.va = (Math.sin(h.phase * 3) * 0.5 + 0.2) * 0.5; h.vb = Math.cos(h.phase * 5) * 0.9; }
  }

  move(nx: number, ny: number) {
    this.pv.x += nx - this.pointer.x; this.pv.y += ny - this.pointer.y;
    this.pv.clampLength(0, 0.5);
    this.pointer.set(nx, ny);
  }

  /** Which print is under the pointer, and where on it. */
  loupeOn = false;
  pick(): number {
    if (!this.dark.visible) return -1;
    this.ray.setFromCamera(this.pointer, this.camera);
    let best = -1, bd = Infinity;
    for (const p of this.prints) {
      if (!p.mesh.visible || p.dev < 0.5) continue;
      if (this.opened >= 0 && p.k !== this.opened) continue;
      const hit = this.ray.intersectObject(p.mesh, false)[0];
      if (hit && hit.distance < bd && hit.distance < 26) {
        bd = hit.distance; best = p.k;
        if (p.k === this.opened && hit.uv) {
          const lu = p.mat.uniforms.uLoupe.value as THREE.Vector4;
          const flipped = p.flipTo > 0.5;
          lu.x = damp(lu.x, hit.uv.x, 0.5, 1); lu.y = damp(lu.y, hit.uv.y, 0.5, 1);
          void flipped;
        }
      }
    }
    return best;
  }

  open(k: number) {
    if (this.opened === k) return;
    if (this.opened >= 0) this.shut();
    const p = this.prints[k];
    this.opened = k; p.openTo = 1; p.devOn = true;
    if (!p.big && !this.opts.lite) {
      // the full negative, for the loupe
      this.loaderL.load(this.opts.src(PHOTOS[k].key, '-l'), (tex) => {
        tex.colorSpace = THREE.NoColorSpace;
        tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8;
        if (this.opened !== k) { tex.dispose(); return; }
        p.big = tex;
        this.opts.renderer.initTexture(tex);
        p.mat.uniforms.uMap.value = tex;
        (p.mat.uniforms.uTex.value as THREE.Vector2).set(tex.image.width, tex.image.height);
      });
    }
  }
  shut() {
    const p = this.prints[this.opened];
    if (!p) return;
    p.openTo = 0; p.flipTo = 0;
    if (p.big) {
      const big = p.big; p.big = null;
      p.mat.uniforms.uMap.value = p.tex;
      const im = p.tex.image as HTMLImageElement;
      (p.mat.uniforms.uTex.value as THREE.Vector2).set(im.naturalWidth, im.naturalHeight);
      setTimeout(() => big.dispose(), 1500);
    }
    this.opened = -1;
  }
  turn() {
    const p = this.prints[this.opened];
    if (p) p.flipTo = p.flipTo ? 0 : 1;
    return p ? p.flipTo === 1 : false;
  }
}

/** The way through the film weaves a little. */
export function pathX(z: number) {
  return (0.85 * Math.sin((z - 8) * 0.085) + 0.22 * Math.sin(z * 0.23 - 1.84)) * smooth(8, -3, z);
}
