import * as THREE from 'three';
import { beadBlast, knurl, bodyEngraving, lensRing, ringBand, rearFace, pcb, chipTop, cellWrap } from './textures';
import { Display } from './display';

/** VECTOR One, in centimetres. Axis along +z (front = lens), top flat (display) along +y. */
export const DIM = {
  R: 1.4, zRear: -6.6, zFront: 6.6, yTop: 1.1, yBot: -1.2, fillet: 0.15,
  bodyStart: -4.3, chamfer: 0.07,
  display: { z0: -2.3, z1: 3.7, w: 1.3 },
  button: { z: 4.85, r: 0.36 },
  lens: { r: 0.8, bore: 1.0 },
  ring: { z0: -6.15, z1: -4.38 },
};
const { R } = DIM;

export const FINISHES = {
  graphite: { name: 'Graphite', body: new THREE.Color('#8c8f93'), etch: new THREE.Color('#e4e5e6'), metal: 1.0, rough: 0.36 },
  bone: { name: 'Bone', body: new THREE.Color('#d8d2c6'), etch: new THREE.Color('#77736b'), metal: 0.25, rough: 0.5 },
};
export type Finish = keyof typeof FINISHES;

// ---------- section of the milled cylinder ----------
interface Section { x: Float32Array; y: Float32Array; nx: Float32Array; ny: Float32Array; per: number }

function section(Rr: number, yT: number, yB: number, f: number, N: number): Section {
  const Ri = Rr - f, yt = yT - f, yb = yB + f;
  const hasTop = yt < Ri - 1e-4, hasBot = yb > -Ri + 1e-4;
  const wt = hasTop ? Math.sqrt(Ri * Ri - yt * yt) : 0, wb = hasBot ? Math.sqrt(Ri * Ri - yb * yb) : 0;
  const thT = hasTop ? Math.asin(yt / Ri) : Math.PI / 2, thB = hasBot ? Math.asin(yb / Ri) : -Math.PI / 2;
  const P: number[][] = []; // x, y, nx, ny
  const steps = 90;
  const line = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number) => {
    for (let i = 0; i < steps; i++) { const t = i / steps; P.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, nx, ny]); }
  };
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
    const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) * 120));
    for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * (i / n); P.push([cx + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)]); }
  };
  if (hasBot) { line(0, yB, wb, yB, 0, -1); arc(wb, yb, f, -Math.PI / 2, thB); }
  if (hasTop) { arc(0, 0, Rr, hasBot ? thB : -Math.PI / 2, thT); arc(wt, yt, f, thT, Math.PI / 2); line(wt, yT, -wt, yT, 0, 1); arc(-wt, yt, f, Math.PI / 2, Math.PI - thT); }
  else arc(0, 0, Rr, hasBot ? thB : -Math.PI / 2, Math.PI / 2);
  if (hasTop) arc(0, 0, Rr, Math.PI - thT, hasBot ? Math.PI - thB : Math.PI * 1.5);
  else arc(0, 0, Rr, Math.PI / 2, hasBot ? Math.PI - thB : Math.PI * 1.5);
  if (hasBot) { arc(-wb, yb, f, Math.PI - thB, Math.PI * 1.5); line(-wb, yB, 0, yB, 0, -1); }
  P.push([P[0][0], P[0][1], P[0][2], P[0][3]]);
  const L = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const per = L[L.length - 1];
  const s: Section = { x: new Float32Array(N + 1), y: new Float32Array(N + 1), nx: new Float32Array(N + 1), ny: new Float32Array(N + 1), per };
  let j = 0;
  for (let i = 0; i <= N; i++) {
    const target = (i / N) * per;
    while (j < L.length - 2 && L[j + 1] < target) j++;
    const t = (target - L[j]) / Math.max(1e-9, L[j + 1] - L[j]);
    const a = P[j], b = P[j + 1];
    s.x[i] = a[0] + (b[0] - a[0]) * t; s.y[i] = a[1] + (b[1] - a[1]) * t;
    let nx = a[2] + (b[2] - a[2]) * t, ny = a[3] + (b[3] - a[3]) * t; const l = Math.hypot(nx, ny);
    s.nx[i] = nx / l; s.ny[i] = ny / l;
  }
  return s;
}

/** Flat heights along z, including the milling cutter's run-out behind the ring. */
function flats(z: number) {
  const rc = 3.0, zc = -2.9, yc = DIM.yTop + rc;
  const dz = z - zc;
  const yT = dz >= 0 ? DIM.yTop : Math.abs(dz) >= rc ? R + 1 : Math.min(R + 1, yc - Math.sqrt(rc * rc - dz * dz));
  const rb = 2.0, zb = -3.3, yb = DIM.yBot - rb;
  const db = z - zb;
  const yB = db >= 0 ? DIM.yBot : Math.abs(db) >= rb ? -R - 1 : Math.max(-R - 1, yb + Math.sqrt(rb * rb - db * db));
  return { yT, yB };
}

interface Row { z: number; d: number }
const N = 360;

/** Grid of rows → indexed strip with uv (u = arc length cm, v = z cm) and per-vertex zone. */
function strip(rows: Row[], zone: number) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], zn: number[] = [], idx: number[] = [];
  const base = section(R, DIM.yTop, DIM.yBot, DIM.fillet, N).per;
  rows.forEach((row) => {
    const { yT, yB } = flats(row.z);
    const s = section(R - row.d, yT - row.d, yB + row.d, DIM.fillet, N);
    for (let i = 0; i <= N; i++) {
      pos.push(s.x[i], s.y[i], row.z); nor.push(s.nx[i], s.ny[i], 0);
      uv.push((i / N) * base, row.z); zn.push(zone);
    }
  });
  const W = N + 1;
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < N; i++) {
    const a = r * W + i, b = a + 1, c = a + W, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('zone', new THREE.Float32BufferAttribute(zn, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Lathe around z. profile: [r, z][], seg = segments; a0..a1 sweep. */
function lathe(profile: [number, number][], seg = 160, a0 = 0, a1 = Math.PI * 2, inward = false) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const L = [0];
  for (let i = 1; i < profile.length; i++) L.push(L[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  for (let j = 0; j <= seg; j++) {
    const a = a0 + (a1 - a0) * (j / seg);
    for (let i = 0; i < profile.length; i++) {
      const [r, z] = profile[i];
      pos.push(r * Math.cos(a), r * Math.sin(a), z);
      uv.push(j / seg, L[i] / L[L.length - 1]);
    }
  }
  const P = profile.length;
  for (let j = 0; j < seg; j++) for (let i = 0; i < P - 1; i++) {
    const a = j * P + i, b = a + 1, c = a + P, d = c + 1;
    if (inward) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Disc in the xy plane at z, planar uv over [-r, r]. */
function disc(r: number, z: number, seg = 96, rIn = 0) {
  const g = rIn > 0 ? new THREE.RingGeometry(rIn, r, seg, 1) : new THREE.CircleGeometry(r, seg);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * r) + 0.5, p.getY(i) / (2 * r) + 0.5);
  g.translate(0, 0, z);
  return g;
}

function roundRect(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10));
const span = (t: number, a: number, b: number) => ease((t - a) / (b - a));

interface Part { obj: THREE.Object3D; rest: THREE.Vector3; off: THREE.Vector3; rot?: THREE.Euler; a: number; b: number }

export class Device {
  readonly root = new THREE.Group();   // placed in the world by the caller
  readonly shell = new THREE.Group();
  readonly ring = new THREE.Group();    // mode ring, rotates about z
  readonly display = new Display();
  readonly anchors: Record<string, THREE.Vector3> = {};
  readonly mats: Record<string, THREE.MeshPhysicalMaterial> = {};
  readonly bodyUniforms = {
    uFinishA: { value: FINISHES.graphite.body.clone() }, uFinishB: { value: FINISHES.graphite.body.clone() },
    uEtchA: { value: FINISHES.graphite.etch.clone() }, uEtchB: { value: FINISHES.graphite.etch.clone() },
    uMetalA: { value: 1 }, uMetalB: { value: 1 }, uRoughA: { value: 0.36 }, uRoughB: { value: 0.36 },
    uWipe: { value: -100 }, uGhost: { value: 0 },
  };
  private parts: Part[] = [];
  private ribbon!: THREE.Mesh;
  private ledMat!: THREE.MeshBasicMaterial;
  private emitMat!: THREE.MeshBasicMaterial;
  explode = 0;
  laser = 0;
  finish: Finish = 'graphite';

  constructor(maxAniso = 8) {
    const bead = beadBlast();
    const kn = knurl();
    [bead, kn].forEach((t) => (t.anisotropy = maxAniso));

    // ---------- materials ----------
    const body = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.42, normalMap: bead, normalScale: new THREE.Vector2(0.16, 0.16) });
    bead.repeat.set(1.6, 1.6);
    const perimeter = section(R, DIM.yTop, DIM.yBot, DIM.fillet, N).per;
    const etch = bodyEngraving(perimeter, DIM.bodyStart, DIM.zFront, perimeter * 0.25, perimeter * 0.5 - 0.8);
    this.patchBody(body, etch, perimeter);
    const steel = new THREE.MeshPhysicalMaterial({ color: 0xb4b7ba, metalness: 1, roughness: 0.3, normalMap: kn, normalScale: new THREE.Vector2(0.9, 0.9) });
    kn.repeat.set(96, 9);
    const steelBand = new THREE.MeshPhysicalMaterial({ color: 0xa9acaf, metalness: 1, roughness: 0.22, anisotropy: 0.6 });
    const band = ringBand();
    steelBand.onBeforeCompile = (sh) => {
      sh.uniforms.tBand = { value: band };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tBand;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat bandMask = texture2D(tBand, vec2(vBandUv.x * 1.0, vBandUv.y)).r;\nroughnessFactor = mix(roughnessFactor, 0.55, bandMask);')
        .replace('#include <color_fragment>', '#include <color_fragment>\n{ float m = texture2D(tBand, vBandUv).r; diffuseColor.rgb *= 1.0 - 0.82 * m; }')
        .replace('void main() {', 'varying vec2 vBandUv;\nvoid main() {');
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vBandUv;\nvoid main() {\nvBandUv = uv;');
    };
    const darkAnod = new THREE.MeshPhysicalMaterial({ color: 0x141517, metalness: 0.7, roughness: 0.5 });
    const lensRingMat = new THREE.MeshPhysicalMaterial({ map: lensRing(), metalness: 0.2, roughness: 0.55 });
    const glass = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, metalness: 0, roughness: 0.02, transmission: 1, thickness: 0.25, ior: 1.6,
      iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [260, 640], specularIntensity: 1, envMapIntensity: 1.6,
      attenuationColor: new THREE.Color('#7da7a0'), attenuationDistance: 1.2,
    });
    const innerCoat = new THREE.MeshPhysicalMaterial({ color: 0x0a0c10, metalness: 0.1, roughness: 0.05, iridescence: 1, iridescenceIOR: 2.0, iridescenceThicknessRange: [380, 820], envMapIntensity: 1.4 });
    const displayGlass = new THREE.MeshPhysicalMaterial({
      color: 0x050506, metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03,
      emissive: 0xffffff, emissiveMap: this.display.texture, emissiveIntensity: 1.25, envMapIntensity: 0.55,
    });
    const ceramic = new THREE.MeshPhysicalMaterial({ color: 0x0e0e10, metalness: 0, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.4 });
    const rear = new THREE.MeshPhysicalMaterial({ color: 0xc8cacc, metalness: 1, roughness: 0.2, anisotropy: 0.85 });
    this.patchRear(rear, rearFace());
    this.ledMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.6, 0.7), toneMapped: false });
    this.emitMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 3.0, 0.8), toneMapped: false });
    Object.assign(this.mats, { body, steel, steelBand, darkAnod, lensRingMat, glass, innerCoat, displayGlass, ceramic, rear });

    // ---------- shell ----------
    const rows: Row[] = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; rows.push({ z: DIM.bodyStart + 0.06 * (1 - Math.cos(a)), d: 0.06 * (1 - Math.sin(a)) }); }
    const zEnd = DIM.zFront - DIM.chamfer;
    for (let z = DIM.bodyStart + 0.08; z < zEnd - 0.01; ) {
      rows.push({ z, d: 0 });
      z += z < -2.2 ? 0.035 : 0.3;
    }
    rows.push({ z: zEnd, d: 0 });
    const shellMesh = new THREE.Mesh(strip(rows, 0), body);
    const cham = new THREE.Mesh(strip([{ z: zEnd, d: 0 }, { z: DIM.zFront, d: DIM.chamfer }], 1), body);
    // front face: outline at the chamfer → bore
    const fs = section(R - DIM.chamfer, DIM.yTop - DIM.chamfer, DIM.yBot + DIM.chamfer, DIM.fillet, N);
    const fp: number[] = [], fi: number[] = [], fu: number[] = [], fz: number[] = [];
    for (let i = 0; i <= N; i++) {
      const a = Math.atan2(fs.y[i], fs.x[i]);
      fp.push(fs.x[i], fs.y[i], DIM.zFront, Math.cos(a) * DIM.lens.bore, Math.sin(a) * DIM.lens.bore, DIM.zFront);
      fu.push(0, 0, 0, 0); fz.push(2, 2);
    }
    for (let i = 0; i < N; i++) { const a = i * 2; fi.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
    fg.setAttribute('zone', new THREE.Float32BufferAttribute(fz, 1));
    fg.setIndex(fi); fg.computeVertexNormals();
    const face = new THREE.Mesh(fg, body);
    const bore = new THREE.Mesh(lathe([[DIM.lens.bore, DIM.zFront], [DIM.lens.bore, DIM.zFront - 0.1], [0.98, DIM.zFront - 0.12]], 128), darkAnod);
    // display recess bezel + glass
    const dg = new THREE.ShapeGeometry(roundRect(DIM.display.w, DIM.display.z1 - DIM.display.z0, 0.2), 6);
    dg.rotateX(-Math.PI / 2); // shape xy → xz, normal +y
    { // uv: u along +z (rear→front), v across: +x at top of canvas
      const p = dg.attributes.position, uv = dg.attributes.uv;
      const aw = 5.6, ah = 1.0, zc = (DIM.display.z1 + DIM.display.z0) / 2;
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i) + zc, x = p.getX(i);
        uv.setXY(i, (z - zc) / aw + 0.5, x / ah + 0.5);
      }
      dg.translate(0, DIM.yTop + 0.002, zc);
    }
    this.display.texture.wrapS = this.display.texture.wrapT = THREE.ClampToEdgeWrapping;
    const displayMesh = new THREE.Mesh(dg, displayGlass);
    const dispGroup = new THREE.Group(); dispGroup.add(displayMesh);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(DIM.display.w - 0.06, 0.05, DIM.display.z1 - DIM.display.z0 - 0.06), darkAnod);
    panel.position.set(0, DIM.yTop - 0.026, (DIM.display.z1 + DIM.display.z0) / 2);
    dispGroup.add(panel);
    // button + led
    const btn = new THREE.Mesh(lathe([[0, DIM.yTop + 0.03], [0.2, DIM.yTop + 0.028], [0.33, DIM.yTop + 0.02], [DIM.button.r, DIM.yTop + 0.005], [DIM.button.r, DIM.yTop - 0.02]] as [number, number][], 64, 0, Math.PI * 2, true), ceramic);
    // lathe is around z; rotate so its axis is +y at the button
    btn.geometry.rotateX(-Math.PI / 2); btn.geometry.translate(0, 0, DIM.button.z);
    const led = new THREE.Mesh(new THREE.RingGeometry(DIM.button.r + 0.035, DIM.button.r + 0.06, 64), this.ledMat);
    led.rotation.x = -Math.PI / 2; led.position.set(0, DIM.yTop + 0.001, DIM.button.z);
    const index = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.16), this.ledMat);
    index.rotation.x = -Math.PI / 2; index.position.set(0, flats(-4.12).yT + 0.002, -4.12);
    this.shell.add(shellMesh, cham, face, bore, btn, led, index);

    // ---------- lens assembly (moves forward when exploded) ----------
    const front = new THREE.Group();
    const retain = new THREE.Mesh(disc(DIM.lens.bore - 0.01, DIM.zFront - 0.1, 128, DIM.lens.r), lensRingMat);
    const sag = 0.12, Rc = (DIM.lens.r ** 2 + sag * sag) / (2 * sag);
    const capG = new THREE.SphereGeometry(Rc, 96, 24, 0, Math.PI * 2, 0, Math.asin(DIM.lens.r / Rc));
    capG.rotateX(Math.PI / 2); capG.translate(0, 0, DIM.zFront - 0.04 - Rc);
    const cap = new THREE.Mesh(capG, glass);
    const stalk = new THREE.Mesh(lathe([[0, DIM.zFront + 0.035], [0.1, DIM.zFront + 0.035], [0.12, DIM.zFront + 0.02], [0.12, DIM.zFront - 0.06]], 48, 0, Math.PI * 2, true), darkAnod);
    const emit = new THREE.Mesh(disc(0.05, DIM.zFront + 0.036, 32), this.emitMat);
    front.add(retain, cap, stalk, emit);
    this.anchors.emitter = new THREE.Vector3(0, 0, DIM.zFront + 0.04);

    // ---------- optics block: cut-away barrel, inner element, splitter, laser can, APD ----------
    const optics = new THREE.Group();
    const barrel = new THREE.Mesh(lathe([[0.84, 4.3], [0.84, 6.38], [0.78, 6.42], [0.7, 6.42]], 96), darkAnod);
    const barrelIn = new THREE.Mesh(lathe([[0.79, 6.38], [0.79, 4.32]], 96), new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.8 }));
    const sag2 = 0.1, Rc2 = (0.6 ** 2 + sag2 * sag2) / (2 * sag2);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(Rc2, 64, 16, 0, Math.PI * 2, 0, Math.asin(0.6 / Rc2)).rotateX(Math.PI / 2).translate(0, 0, 6.0 - Rc2), innerCoat);
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), glass);
    cube.position.set(0, 0, 5.25); cube.rotation.z = Math.PI / 4;
    const can = new THREE.Group();
    const gold = new THREE.MeshPhysicalMaterial({ color: 0xe6bb78, metalness: 1, roughness: 0.22 });
    const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 48), gold); canBody.rotation.z = Math.PI / 2; canBody.position.x = 0.62;
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 48), gold); flange.rotation.z = Math.PI / 2; flange.position.x = 0.8;
    const coll = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.3, 32), darkAnod); coll.rotation.z = Math.PI / 2; coll.position.x = 0.32;
    can.add(canBody, flange, coll);
    for (let i = 0; i < 3; i++) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), gold);
      pin.rotation.z = Math.PI / 2; pin.position.set(1.06, Math.cos(i * 2.1) * 0.1, Math.sin(i * 2.1) * 0.1);
      can.add(pin);
    }
    can.position.z = 5.25;
    const apdBoard = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.06, 64), new THREE.MeshPhysicalMaterial({ color: 0x101312, roughness: 0.35, clearcoat: 0.6 }));
    apdBoard.rotation.x = Math.PI / 2; apdBoard.position.z = 4.36;
    const apd = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.1), new THREE.MeshPhysicalMaterial({ color: 0xe9e4da, roughness: 0.5 }));
    apd.position.z = 4.44;
    const apdWin = new THREE.Mesh(disc(0.12, 4.495, 32), innerCoat);
    optics.add(barrel, barrelIn, inner, cube, can, apdBoard, apd, apdWin);
    this.anchors.splitter = new THREE.Vector3(0, 0, 5.25);
    this.anchors.laser = new THREE.Vector3(0.62, 0, 5.25);
    this.anchors.apd = new THREE.Vector3(0, 0, 4.45);

    // ---------- spine, board, chips, cell ----------
    const alu = new THREE.MeshPhysicalMaterial({ color: 0xc4c6c8, metalness: 1, roughness: 0.32, anisotropy: 0.7 });
    const spine = new THREE.Mesh(lathe([[1.16, -4.25], [1.16, 4.25]], 96, Math.PI * 1.12, Math.PI * 1.88), alu);
    const spineIn = new THREE.Mesh(lathe([[1.1, -4.25], [1.1, 4.25]], 96, Math.PI * 1.12, Math.PI * 1.88, true), alu);
    const spineGroup = new THREE.Group(); spineGroup.add(spine, spineIn);
    const board = new THREE.Group();
    const pw = 1.8, pl = 8.2;
    const boardMat = new THREE.MeshPhysicalMaterial({ map: pcb(pl, pw), roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 });
    const edge = new THREE.MeshPhysicalMaterial({ color: 0x1a1d1b, roughness: 0.5 });
    const pcbMesh = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.08, pl), [edge, edge, boardMat, edge, edge, edge]);
    // rotate the top texture so its long side runs along z
    const tuv = pcbMesh.geometry.attributes.uv;
    for (let i = 8; i < 12; i++) { const u = tuv.getX(i), v = tuv.getY(i); tuv.setXY(i, v, 1 - u); }
    board.add(pcbMesh);
    const chip = (w: number, h: number, l: number, x: number, z: number, lines: string[]) => {
      const m = new THREE.MeshPhysicalMaterial({ map: chipTop(lines), roughness: 0.62 });
      const side = new THREE.MeshPhysicalMaterial({ color: 0x15161a, roughness: 0.7 });
      const c = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), [side, side, m, side, side, side]);
      c.position.set(x, 0.04 + h / 2, z); board.add(c); return c;
    };
    chip(0.72, 0.1, 0.72, -0.15, -0.4, ['VX-1', 'TDC 9ps', '2717']);
    chip(0.52, 0.08, 0.52, 0.25, 1.6, ['MCU', 'M33']);
    chip(0.32, 0.07, 0.32, -0.45, 2.6, ['IMU']);
    const xtal = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.18), new THREE.MeshPhysicalMaterial({ color: 0xdadcdd, metalness: 1, roughness: 0.25 }));
    xtal.position.set(0.5, 0.09, 0.4); board.add(xtal);
    {
      let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const tiny = new THREE.BoxGeometry(0.1, 0.05, 0.05);
      const capMat = new THREE.MeshPhysicalMaterial({ color: 0x9a7a52, roughness: 0.5 });
      for (let i = 0; i < 60; i++) {
        const m = new THREE.Mesh(tiny, i % 4 === 0 ? edge : capMat);
        m.position.set((rnd() - 0.5) * 1.5, 0.065, (rnd() - 0.5) * 7.6);
        if (Math.abs(m.position.z + 0.4) < 0.5 && Math.abs(m.position.x + 0.15) < 0.5) continue;
        m.rotation.y = rnd() < 0.5 ? 0 : Math.PI / 2; board.add(m);
      }
    }
    const conn = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.3), new THREE.MeshPhysicalMaterial({ color: 0xe9e6dd, roughness: 0.5 }));
    conn.position.set(0, 0.1, 3.4); board.add(conn);
    board.position.set(0, 0.3, 0.05);
    this.anchors.tdc = new THREE.Vector3(-0.15, 0.45, -0.35);
    const cell = new THREE.Group();
    const cellMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 5.4, 64, 1, true), new THREE.MeshPhysicalMaterial({ map: cellWrap(), roughness: 0.35, clearcoat: 0.5 }));
    cellMesh.rotation.x = Math.PI / 2;
    const capA = new THREE.Mesh(disc(0.6, 2.7, 64), new THREE.MeshPhysicalMaterial({ color: 0xcfd1d2, metalness: 1, roughness: 0.3 }));
    const capB = new THREE.Mesh(disc(0.6, 0, 64).rotateY(Math.PI).translate(0, 0, -2.7), capA.material);
    cell.add(cellMesh, capA, capB); cell.position.set(0, -0.45, -1.0);
    this.anchors.cell = new THREE.Vector3(0, -0.45, -1.0);

    // flex ribbon from board connector to the display (rebuilt while exploding)
    const flex = new THREE.MeshPhysicalMaterial({ color: 0xc8771e, roughness: 0.28, metalness: 0.1, clearcoat: 0.6, side: THREE.DoubleSide, transmission: 0.25, thickness: 0.02 });
    this.ribbon = new THREE.Mesh(new THREE.BufferGeometry(), flex);

    // encoder (inside the ring) and USB-C
    const enc = new THREE.Mesh(lathe([[1.12, -5.95], [1.12, -4.6]], 96), new THREE.MeshPhysicalMaterial({ color: 0x2b2d31, roughness: 0.4, metalness: 0.4 }));
    const usb = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.7), new THREE.MeshPhysicalMaterial({ color: 0xd2d4d5, metalness: 1, roughness: 0.28 }));
    usb.position.set(0, -0.3, -5.95);

    // ---------- mode ring + rear cap ----------
    const { z0, z1 } = DIM.ring;
    const knurlBand = new THREE.Mesh(lathe([[1.3, z0], [1.38, z0 + 0.03], [1.42, z0 + 0.08], [1.42, -5.06]], 200), steel);
    // knurl uv: v along z within knurl band
    const groove = new THREE.Mesh(lathe([[1.42, -5.06], [1.37, -5.03], [1.37, -4.99], [1.405, -4.96]], 160), steelBand);
    const smooth = new THREE.Mesh(lathe([[1.405, -4.96], [1.405, -4.47], [1.36, -4.41], [1.32, z1]], 200), steelBand);
    // band uv: the engraved band lives between -4.93 and -4.5
    { const p = smooth.geometry.attributes.position, uv = smooth.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setY(i, THREE.MathUtils.clamp((p.getZ(i) + 4.93) / 0.43, 0, 1)); }
    { const p = groove.geometry.attributes.position, uv = groove.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setY(i, 0); }
    this.ring.add(knurlBand, groove, smooth, enc);
    this.anchors.ring = new THREE.Vector3(0, 1.42, -5.5);
    const rearCap = new THREE.Mesh(lathe([[1.27, DIM.zRear], [1.33, DIM.zRear + 0.015], [1.37, DIM.zRear + 0.05], [1.385, DIM.zRear + 0.12], [1.385, z0 - 0.02], [1.3, z0]], 160), rear);
    const rearDisc = new THREE.Mesh(disc(1.27, 0, 128).rotateY(Math.PI).translate(0, 0, DIM.zRear), rear);
    const rearGroup = new THREE.Group(); rearGroup.add(rearCap, rearDisc);
    this.anchors.datum = new THREE.Vector3(0, 0, DIM.zRear);
    this.anchors.display = new THREE.Vector3(0, DIM.yTop + 0.01, 0.7);
    this.anchors.button = new THREE.Vector3(0, DIM.yTop + 0.03, DIM.button.z);
    this.anchors.lens = new THREE.Vector3(0, -0.35, DIM.zFront - 0.02);
    this.anchors.chamfer = new THREE.Vector3(0.9, 0.9, DIM.zFront - 0.03);

    this.root.add(this.shell, dispGroup, front, optics, spineGroup, board, cell, this.ribbon, this.ring, rearGroup, usb);

    // ---------- exploded offsets ----------
    const P = (obj: THREE.Object3D, off: [number, number, number], a: number, b: number, rot?: THREE.Euler) =>
      this.parts.push({ obj, rest: obj.position.clone(), off: new THREE.Vector3(...off), a, b, rot });
    P(this.shell, [0, 0, -22], 0.0, 0.55);
    P(this.ring, [0, 0, -25.5], 0.05, 0.6);
    P(rearGroup, [0, 0, -27.5], 0.05, 0.62);
    P(usb, [0, -0.2, -16], 0.25, 0.75);
    P(front, [0, 0, 4.8], 0.22, 0.7);
    P(optics, [0, 0, 2.6], 0.3, 0.78);
    P(can, [1.6, 0, 0], 0.45, 0.9);
    P(cube, [0, 0.9, 0], 0.5, 0.95);
    P(dispGroup, [0, 2.4, 0.6], 0.3, 0.8);
    P(board, [0, 1.05, 0.1], 0.35, 0.85);
    P(cell, [0, -1.7, -0.6], 0.38, 0.88);
    P(spineGroup, [0, -0.5, 0], 0.4, 0.9);
    this.dispGroup = dispGroup; this.board = board;
    this.setExplode(0);
    // marks: anchors that travel with their part when exploded
    this.anchors.spine = new THREE.Vector3(0, -1.16, -2.5);
    this.anchors.front = new THREE.Vector3(0, 0.8, DIM.zFront - 0.08);
    this.anchors.encoder = new THREE.Vector3(0, 1.12, -5.3);
    this.anchors.usb = new THREE.Vector3(0, -0.3, -6.3);
    const parent: Record<string, THREE.Object3D> = {
      emitter: front, lens: front, front, splitter: cube, laser: can, apd: optics, tdc: board, cell, display: dispGroup,
      button: this.shell, ring: this.ring, encoder: this.ring, datum: rearGroup, chamfer: this.shell, spine: spineGroup, usb,
    };
    this.root.updateMatrixWorld(true);
    for (const [k, v] of Object.entries(this.anchors)) {
      const o = new THREE.Object3D(); const par = parent[k] ?? this.root;
      o.position.copy(par.worldToLocal(v.clone())); par.add(o); this.marks[k] = o;
    }
  }
  readonly marks: Record<string, THREE.Object3D> = {};
  private dispGroup!: THREE.Group;
  private board!: THREE.Group;

  private patchBody(m: THREE.MeshPhysicalMaterial, etch: THREE.Texture, perimeter: number) {
    const U = this.bodyUniforms;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, { tEtch: { value: etch }, uPer: { value: perimeter } });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float zone;\nvarying float vZone;\nvarying vec2 vBody;\nvarying vec3 vLocal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone = zone;\nvBody = uv;\nvLocal = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform vec3 uFinishA, uFinishB, uEtchA, uEtchB; uniform float uMetalA, uMetalB, uRoughA, uRoughB, uWipe, uGhost, uPer;
uniform sampler2D tEtch; varying float vZone; varying vec2 vBody; varying vec3 vLocal;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
float wipeT = smoothstep(uWipe - 0.02, uWipe + 0.02, vLocal.z);
vec3 fin = mix(uFinishB, uFinishA, wipeT);
vec3 etc = mix(uEtchB, uEtchA, wipeT);
float etchM = vZone < 0.5 ? texture2D(tEtch, vec2(vBody.x / uPer, (vBody.y - ${DIM.bodyStart.toFixed(2)}) / ${(DIM.zFront - DIM.bodyStart).toFixed(2)})).r : 0.0;
vec3 polished = vec3(0.92, 0.93, 0.94);
diffuseColor.rgb = vZone > 0.5 && vZone < 1.5 ? polished : mix(fin, etc, etchM);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = vZone > 0.5 && vZone < 1.5 ? 0.07 : mix(mix(uRoughB, uRoughA, wipeT), 0.6, etchM);`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
metalnessFactor = vZone > 0.5 && vZone < 1.5 ? 1.0 : mix(mix(uMetalB, uMetalA, wipeT), 0.85, etchM);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (vZone > 0.5 && vZone < 1.5) normal = normalize(vNormal);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float wipeLine = exp(-pow((vLocal.z - uWipe) / 0.05, 2.0));
totalEmissiveRadiance += vec3(0.15, 1.6, 0.45) * wipeLine * step(-50.0, uWipe);`);
    };
  }

  private patchRear(m: THREE.MeshPhysicalMaterial, face: THREE.Texture) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.tFace = { value: face };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;\nvarying vec3 vTw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position;\nvTw = (modelViewMatrix * vec4(-position.y, position.x + 1e-4, 0.0, 0.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tFace;\nvarying vec3 vLoc;\nvarying vec3 vTw;')
        .replace('#include <color_fragment>', `#include <color_fragment>
float onFace = step(vLoc.z, ${(DIM.zRear + 0.001).toFixed(3)});
vec4 fc = texture2D(tFace, vec2(-vLoc.x / 2.54 + 0.5, vLoc.y / 2.54 + 0.5)) * onFace;
diffuseColor.rgb *= 1.0 - 0.75 * fc.r;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.015), fc.g);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.7, max(fc.r, fc.g));`)
        // concentric turning: anisotropy tangent around the axis on the face
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_ANISOTROPY
if (onFace > 0.5) { vec3 tw = normalize(vTw); material.anisotropyT = tw; material.anisotropyB = normalize(cross(normal, tw)); }
#endif`);
    };
  }

  /** 0 assembled → 1 fully exploded along the axis. */
  setExplode(t: number) {
    this.explode = t;
    for (const p of this.parts) {
      const k = span(t, p.a, p.b);
      p.obj.position.copy(p.rest).addScaledVector(p.off, k);
    }
    this.updateRibbon();
  }

  private updateRibbon() {
    // from the board connector to the display underside, a smooth S
    const a = new THREE.Vector3(0, this.board.position.y + 0.16, this.board.position.z + 3.4);
    const b = new THREE.Vector3(0, this.dispGroup.position.y + DIM.yTop - 0.06, this.dispGroup.position.z + 3.45);
    const k = Math.max(0.15, b.y - a.y);
    const curve = new THREE.CubicBezierCurve3(a, a.clone().add(new THREE.Vector3(0, k * 0.6, 0.5)), b.clone().add(new THREE.Vector3(0, -k * 0.5, 0.45)), b);
    const n = 40, w = 0.36, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const p = curve.getPoint(i / n);
      pos.push(p.x - w, p.y, p.z, p.x + w, p.y, p.z);
      if (i < n) { const j = i * 2; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
    }
    const g = this.ribbon.geometry as THREE.BufferGeometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    g.attributes.position.needsUpdate = true;
    this.ribbon.visible = this.explode > 0.25;
  }

  setLaser(v: number) {
    this.laser = v;
    this.ledMat.color.setRGB(0.04 + 0.2 * v, 0.05 + 2.6 * v, 0.04 + 0.7 * v);
    this.emitMat.color.setRGB(0.02 + 0.25 * v, 0.03 + 3.4 * v, 0.02 + 0.9 * v);
  }

  /** Immediate finish. */
  setFinish(f: Finish) {
    const F = FINISHES[f], U = this.bodyUniforms;
    U.uFinishA.value.copy(F.body); U.uFinishB.value.copy(F.body);
    U.uEtchA.value.copy(F.etch); U.uEtchB.value.copy(F.etch);
    U.uMetalA.value = U.uMetalB.value = F.metal; U.uRoughA.value = U.uRoughB.value = F.rough;
    U.uWipe.value = -100; this.finish = f;
  }

  /** Begin a wipe from front to rear: A (new) behind the line... call wipe(t) with t 0→1. */
  beginFinish(f: Finish) {
    const U = this.bodyUniforms, F = FINISHES[f];
    // B = current, A = new; wipe line travels from front (z=+7) to rear (-7): z < wipe shows B
    U.uFinishB.value.copy(U.uFinishA.value); U.uEtchB.value.copy(U.uEtchA.value);
    U.uMetalB.value = U.uMetalA.value; U.uRoughB.value = U.uRoughA.value;
    U.uFinishA.value.copy(F.body); U.uEtchA.value.copy(F.etch); U.uMetalA.value = F.metal; U.uRoughA.value = F.rough;
    U.uWipe.value = 7; this.finish = f;
  }
  wipe(t: number) { this.bodyUniforms.uWipe.value = t >= 1 ? -100 : 7 - 14 * t; }
}
