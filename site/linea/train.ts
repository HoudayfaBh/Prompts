// The train: eight cars built from code. Each car is a group in car-local space (see layout.ts).
// Outside: a pearl body cut off at the window sill, like a section model. Inside: single-sided surfaces
// that face inwards, so the cabin closes around a camera inside it and opens for a camera outside.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cars, CAR_HALF, WALL, CABINS, CABIN_LEN, cabinX, type Car, type Seat } from './data';
import { frames, NOSE, RAIL_Y } from './layout';
import { wallMaterial, ceilingMaterial } from './view';

export const COLORS = {
  standard: new THREE.Color('#2f5447'),
  first: new THREE.Color('#9a5431'),
  atelier: new THREE.Color('#5d3a4f'),
  taken: new THREE.Color('#d2ccc1'),
  ghost: new THREE.Color('#bfb9ae'),
  accent: new THREE.Color('#1f4dff'),
};
const ACCENT_HEX = '#2b3bff';

const SILL = 0.92, BOTTOM = -0.95, OUT = 1.47, IN = 1.4, TOP = 2.05, ROOF = 2.4, END = CAR_HALF - 0.4;

// ---------- small geometry helpers ----------
function rbox(w: number, h: number, d: number, r: number, seg = 2) {
  return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
}
function paint(g: THREE.BufferGeometry, c: THREE.ColorRepresentation) {
  const col = new THREE.Color(c);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function prep(g: THREE.BufferGeometry) {
  // merge needs matching attributes
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'color'].includes(k)) out.deleteAttribute(k);
  return out;
}

/** A surface swept along x from a 2D outline in (z, y), wound so that it faces `towards`. */
function sweep(outline: [number, number][], x0: number, x1: number, towards: [number, number]) {
  const pos: number[] = [];
  for (let i = 0; i < outline.length - 1; i++) {
    const [z0, y0] = outline[i], [z1, y1] = outline[i + 1];
    const quad = [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z1],
      [x0, y0, z0], [x1, y1, z1], [x0, y1, z1],
    ];
    // normal of this quad from the first triangle
    const a = new THREE.Vector3(...(quad[0] as [number, number, number]));
    const b = new THREE.Vector3(...(quad[1] as [number, number, number]));
    const c = new THREE.Vector3(...(quad[2] as [number, number, number]));
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const mid = new THREE.Vector3(0, (y0 + y1) / 2, (z0 + z1) / 2);
    const want = new THREE.Vector3(0, towards[1], towards[0]).sub(mid);
    if (n.dot(want) < 0) { quad.reverse(); }
    for (const p of quad) pos.push(...p);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// ---------- shared materials ----------
const mats = (() => {
  const pearl = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.25 });
  return {
    pearl,
    wall: wallMaterial(0xedeae4),
    line: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.55, 4.5) }),
    glow: new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uC: { value: new THREE.Color(0.12, 0.2, 1.0) } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uC; varying vec2 vU; void main(){ float y = (vU.y - 0.5) * 2.0; float x = min(vU.x, 1.0 - vU.x) * 40.0; gl_FragColor = vec4(uC * exp(-y * y * 9.0) * 0.55 * clamp(x, 0.0, 1.0), 1.0); }',
    }),
    ceiling: ceilingMaterial(),
    floor: new THREE.MeshStandardMaterial({ color: 0xd8d1c5, roughness: 0.92, emissive: 0x2a1f14 }),
    carpet: new THREE.MeshStandardMaterial({ color: 0x8f877b, roughness: 1 }),
    end: new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.8, emissive: 0x241a10 }),
    door: new THREE.MeshStandardMaterial({ color: 0xb9c2c3, roughness: 0.2, metalness: 0.1 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x4a4b4d, roughness: 0.75 }),
    bellows: new THREE.MeshStandardMaterial({ color: 0x9c9d9e, roughness: 0.9 }),
    fabric: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.88, sheen: 0.8, sheenRoughness: 0.55, sheenColor: new THREE.Color(0x6b6b6b) }),
    head: new THREE.MeshStandardMaterial({ color: 0xf1ede6, roughness: 0.85 }),
    shell: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.4 }),
    walnut: new THREE.MeshStandardMaterial({ color: 0x6e4b32, roughness: 0.45 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xdfe8e8, roughness: 0.1, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }),
    rack: new THREE.MeshStandardMaterial({ color: 0xcfd3d2, roughness: 0.3, metalness: 0.5, transparent: true, opacity: 0.85 }),
    bar: new THREE.MeshStandardMaterial({ color: 0xf6f3ee, roughness: 0.3 }),
  };
})();

// ---------- the seat (facing +x, width 0.5 along z, standing on y = 0) ----------
const TILT = 0.2;
function onBack(along: number, fwd: number) {
  // a point on the backrest axis, which starts at (-0.22, 0.47) and leans back by TILT
  return new THREE.Vector2(-0.22 + fwd * Math.cos(TILT) - along * Math.sin(TILT), 0.47 + fwd * Math.sin(TILT) + along * Math.cos(TILT));
}
function seatGeometries(light: boolean) {
  const seg = light ? 1 : 3;
  const cushion = rbox(0.5, 0.13, 0.46, 0.05, seg).translate(0.02, 0.43, 0);
  const back = rbox(0.13, 0.74, 0.46, 0.06, seg);
  back.rotateZ(TILT);
  const bc = onBack(0.36, 0);
  back.translate(bc.x, bc.y, 0);
  const fabric = mergeGeometries([prep(cushion), prep(back)])!;

  const head = rbox(0.09, 0.2, 0.4, 0.04, seg);
  head.rotateZ(TILT);
  const hc = onBack(0.64, 0.075);
  head.translate(hc.x, hc.y, 0);

  const shellBack = rbox(0.05, 0.9, 0.5, 0.024, seg);
  shellBack.rotateZ(TILT);
  const sc = onBack(0.42, -0.085);
  shellBack.translate(sc.x, sc.y, 0);
  const armL = rbox(0.44, 0.055, 0.055, 0.025, seg).translate(-0.02, 0.66, 0.255);
  const armR = rbox(0.44, 0.055, 0.055, 0.025, seg).translate(-0.02, 0.66, -0.255);
  const pan = rbox(0.5, 0.05, 0.48, 0.02, seg).translate(0.0, 0.34, 0);
  const base = new THREE.BoxGeometry(0.26, 0.32, 0.3).translate(-0.02, 0.17, 0);
  // the back that the person behind you looks at: a tray table and a pocket
  const tray = rbox(0.016, 0.25, 0.36, 0.012, seg);
  tray.rotateZ(TILT);
  const tc = onBack(0.56, -0.118);
  tray.translate(tc.x, tc.y, 0);
  const latch = rbox(0.02, 0.025, 0.07, 0.008, seg);
  latch.rotateZ(TILT);
  const lc = onBack(0.72, -0.12);
  latch.translate(lc.x, lc.y, 0);
  const pocket = rbox(0.02, 0.2, 0.4, 0.015, seg);
  pocket.rotateZ(TILT);
  const pc = onBack(0.16, -0.12);
  pocket.translate(pc.x, pc.y, 0);
  const shellCol = 0xd8d4cd;
  const shell = mergeGeometries([
    paint(prep(shellBack), shellCol), paint(prep(armL), 0xe9e6e0), paint(prep(armR), 0xe9e6e0),
    paint(prep(tray), 0xbfbab1), paint(prep(latch), 0x6f6c67), paint(prep(pocket), 0x5a5853),
    paint(prep(pan), 0x3a3b3d), paint(prep(base), 0x2e2f31),
  ])!;
  return { fabric, head: prep(head), shell };
}

// ---------- the pearl body ----------
function skin() {
  // a thin-walled tub, cut at the sill
  const s = new THREE.Shape();
  const r = 0.34;
  s.moveTo(-OUT, SILL);
  s.lineTo(-OUT, 0.42); s.lineTo(-OUT, 0.3); // stripe band edges as their own points
  s.lineTo(-OUT, BOTTOM + r);
  s.quadraticCurveTo(-OUT, BOTTOM, -OUT + r, BOTTOM);
  s.lineTo(OUT - r, BOTTOM);
  s.quadraticCurveTo(OUT, BOTTOM, OUT, BOTTOM + r);
  s.lineTo(OUT, 0.3); s.lineTo(OUT, 0.42);
  s.lineTo(OUT, SILL);
  s.lineTo(IN, SILL);
  s.lineTo(IN, BOTTOM + 0.2);
  s.lineTo(-IN, BOTTOM + 0.2);
  s.lineTo(-IN, SILL);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: CAR_HALF * 2, bevelEnabled: false, curveSegments: 6 });
  g.rotateY(Math.PI / 2);
  g.translate(-CAR_HALF, 0, 0);
  // colour by face: stripe, skirt, pearl
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const pearl = new THREE.Color('#f5f3ef'), stripe = new THREE.Color(ACCENT_HEX), skirt = new THREE.Color('#5b5d60');
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const z = Math.abs((p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3);
    const c = z > OUT - 0.02 && y > 0.3 && y < 0.42 ? stripe : y < BOTTOM + 0.12 ? skirt : pearl;
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** A streamlined driving end, from the body section at x = 0 to the tip at x = NOSE. */
function nose(light: boolean) {
  const nt = light ? 24 : 44, na = light ? 28 : 56;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const pearl = new THREE.Color('#f5f3ef'), glass = new THREE.Color('#1c2226'), stripe = new THREE.Color(ACCENT_HEX), skirt = new THREE.Color('#5b5d60');
  for (let i = 0; i <= nt; i++) {
    const t = i / nt;
    const x = t * NOSE;
    const top = ROOF - 2.55 * Math.pow(t, 1.55);
    const bot = BOTTOM + 0.5 * Math.pow(t, 2.6);
    let hw = OUT * (1 - 0.42 * Math.pow(t, 2.2));
    let hh = (top - bot) / 2;
    const close = t > 0.86 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.86) / 0.14, 2))) : 1;
    hw *= close; hh *= close;
    const mid = (top + bot) / 2;
    const n = 3.2 - 1.2 * t;
    for (let j = 0; j <= na; j++) {
      const a = (j / na) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const z = hw * Math.sign(ca) * Math.pow(Math.abs(ca), 2 / n);
      const y = mid + hh * Math.sign(sa) * Math.pow(Math.abs(sa), 2 / n);
      pos.push(x, y, z);
      const stripeY = 0.36 - 0.9 * Math.pow(t, 1.8);
      let c = pearl;
      if (y < bot + 0.12 && t < 0.8) c = skirt;
      if (Math.abs(y - stripeY) < 0.06 && t < 0.92) c = stripe;
      if (t > 0.18 && t < 0.62 && y > mid + hh * (0.18 + 0.5 * t) && Math.abs(z) < hw * 0.97) c = glass;
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < nt; i++) for (let j = 0; j < na; j++) {
    const a = i * (na + 1) + j, b = a + na + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // make sure it faces outwards
  const n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, Math.floor(nt / 2) * (na + 1));
  if (n0.z < 0 && Math.abs(n0.z) > Math.abs(n0.y)) { idx.reverse(); g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}

// ---------- seat bookkeeping ----------
export interface SeatState {
  seat: Seat;
  lift: number; vel: number; target: number;
  color: THREE.Color; goal: THREE.Color;
  local: THREE.Matrix4;
  hover: boolean; selected: boolean; dim: boolean;
  tex: boolean;                // drawn with a textured model: white means 'as made'
  hidden?: boolean;            // your own seat, while you sit in it
}

export interface CarView {
  car: Car;
  group: THREE.Group;
  inside: THREE.Group;         // things only seen from a seat
  hit: THREE.Box3;             // car-local bounds for picking
  fabric: THREE.InstancedMesh | null;
  head: THREE.InstancedMesh | null;
  shell: THREE.InstancedMesh | null;
  seats: SeatState[];
  lift: number; liftVel: number; liftTarget: number;
  halo: THREE.Mesh;
}

const clsOf = new Map(cars.map((c) => [c.n, c.cls]));
function carCls(s: Seat): 'first' | 'atelier' | 'standard' {
  const c = clsOf.get(s.car)!;
  return c === 'first' || c === 'atelier' ? c : 'standard';
}
export const seatColor = (s: Seat) => (s.taken ? COLORS.taken : COLORS[carCls(s)]);

function haloMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uO: { value: 0 }, uC: { value: COLORS.accent.clone() }, uS: { value: new THREE.Vector2(CAR_HALF + 1, OUT + 0.9) } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uO; uniform vec3 uC; uniform vec2 uS; varying vec2 vP;
      void main(){
        vec2 q = abs(vP) - (uS - vec2(1.2)) + 0.6;
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.6;
        float line = 1.0 - smoothstep(0.0, fwidth(d) * 1.5, abs(d) - 0.07);
        float glow = exp(-max(d, 0.0) * 1.1) * 0.35;
        gl_FragColor = vec4(uC, (line + glow) * uO);
      }`,
  });
}

export function buildTrain(light: boolean) {
  const root = new THREE.Group();
  const seatGeo = seatGeometries(light);
  const skinGeo = skin();
  const noseGeo = nose(light);
  const views: CarView[] = [];

  // interior outlines
  const arc: [number, number][] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const z = -WALL + 2 * WALL * t;
    arc.push([z, TOP + (ROOF - 0.05 - TOP) * Math.sin(Math.PI * t)]);
  }
  const ceilingGeo = sweep(arc, -END, END, [0, 1]);
  const wallR = sweep([[WALL, 0], [WALL, TOP]], -END, END, [0, 1]);
  const wallL = sweep([[-WALL, 0], [-WALL, TOP]], -END, END, [0, 1]);
  const floorGeo = sweep([[-WALL, 0], [WALL, 0]], -END, END, [0, 1]);
  const endShape = new THREE.Shape();
  endShape.moveTo(-WALL, 0); endShape.lineTo(WALL, 0); endShape.lineTo(WALL, TOP);
  for (let i = 1; i < 18; i++) endShape.lineTo(arc[18 - i][0], arc[18 - i][1]);
  endShape.lineTo(-WALL, TOP); endShape.closePath();
  const endGeo = new THREE.ShapeGeometry(endShape, 1);

  const dummy = new THREE.Object3D();
  cars.forEach((car, ci) => {
    const f = frames[ci];
    const group = new THREE.Group();
    group.position.copy(f.pos);
    group.quaternion.copy(f.quat);
    group.userData.car = car.n;
    root.add(group);
    const inside = new THREE.Group();
    inside.visible = false;
    group.add(inside);

    const add = (g: THREE.BufferGeometry, m: THREE.Material, cast = true, to: THREE.Object3D = group) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = cast; mesh.receiveShadow = true;
      to.add(mesh);
      return mesh;
    };

    add(skinGeo, mats.pearl);
    // the light line along each side, and its soft glow
    for (const sd of [1, -1]) {
      const ln = new THREE.Mesh(new THREE.BoxGeometry(CAR_HALF * 2 - 0.3, 0.05, 0.02).translate(0, 0.36, sd * (OUT + 0.012)), mats.line);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(CAR_HALF * 2 - 0.3, 0.9).rotateY(sd > 0 ? 0 : Math.PI).translate(0, 0.36, sd * (OUT + 0.03)), mats.glow);
      gl.renderOrder = 4;
      group.add(ln, gl);
    }
    add(floorGeo, mats.floor, false);
    add(wallR, mats.wall, false);
    add(wallL, mats.wall, false);
    add(ceilingGeo, mats.ceiling, false);
    const fe = add(endGeo.clone().rotateY(-Math.PI / 2).translate(END, 0, 0), mats.end, false);
    const re = add(endGeo.clone().rotateY(Math.PI / 2).translate(-END, 0, 0), mats.end, false);
    void fe; void re;
    for (const s of [1, -1]) {
      const door = new THREE.PlaneGeometry(0.86, 1.95).translate(0, 0.975, 0).rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2).translate(s * (END - 0.01), 0, 0);
      add(door, mats.door, false);
    }
    // gangway bellows
    for (const s of [1, -1]) {
      if ((s > 0 && car.nose === 'front') || (s < 0 && car.nose === 'rear')) continue;
      add(new THREE.BoxGeometry(0.5, 1.2, 2.5).translate(s * (CAR_HALF + 0.2), -0.25, 0), mats.bellows);
    }
    // bogies
    for (const bx of [-8.4, 8.4]) {
      add(new THREE.BoxGeometry(3.0, 0.55, 2.2).translate(bx, RAIL_Y + 0.45, 0), mats.dark);
    }
    // driving end
    if (car.nose) {
      const g = noseGeo.clone();
      if (car.nose === 'rear') g.scale(-1, 1, 1).computeVertexNormals();
      if (car.nose === 'rear') { const ix = g.index!.array as Uint32Array | Uint16Array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
      g.translate(car.nose === 'front' ? CAR_HALF : -CAR_HALF, 0, 0);
      add(g, mats.pearl);
      // the cab bulkhead behind the passenger end wall
      const cap = new THREE.Shape();
      cap.moveTo(-OUT, BOTTOM); cap.lineTo(OUT, BOTTOM); cap.lineTo(OUT, TOP); cap.quadraticCurveTo(OUT, ROOF, 0, ROOF); cap.quadraticCurveTo(-OUT, ROOF, -OUT, TOP); cap.closePath();
      const cg = new THREE.ShapeGeometry(cap, 6).rotateY(Math.PI / 2).translate((car.nose === 'front' ? 1 : -1) * CAR_HALF, 0, 0);
      paint(cg, 0xf5f3ef);
      const m = add(cg, mats.pearl);
      (m.material as THREE.Material) = mats.pearl;
    }

    // aisle carpet
    if (car.cls === 'standard') add(new THREE.PlaneGeometry(END * 2 - 0.4, 0.56).rotateX(-Math.PI / 2).translate(0, 0.004, 0), mats.carpet, false);
    if (car.cls === 'first') add(new THREE.PlaneGeometry(END * 2 - 0.4, 0.78).rotateX(-Math.PI / 2).translate(0, 0.004, -0.29), mats.carpet, false);
    if (car.cls === 'atelier') add(new THREE.PlaneGeometry(END * 2 - 0.4, 0.86).rotateX(-Math.PI / 2).translate(0, 0.004, -0.92), mats.carpet, false);

    // luggage racks and their supports: only seen from a seat
    for (const s of [1, -1]) {
      add(new THREE.BoxGeometry(END * 2 - 1.2, 0.03, 0.42).translate(0, 1.93, s * (WALL - 0.21)), mats.rack, false, inside);
    }

    // tables
    const tables: THREE.Matrix4[] = [];
    const tableWidths: number[] = [];
    const seatsByRow = new Map<number, Seat[]>();
    for (const s of car.seats) if (s.table) {
      const key = Math.round(s.x * 10);
      if (!seatsByRow.has(key)) seatsByRow.set(key, []);
      seatsByRow.get(key)!.push(s);
    }
    const bays = new Map<string, { x: number; z0: number; z1: number }>();
    for (const s of car.seats) if (s.table && s.facing === 1) {
      const side = s.z > 0 ? 1 : -1;
      const bx = car.cls === 'atelier' ? cabinX(s.cabin - 1) : 0;
      const key = `${bx}:${side}`;
      const b = bays.get(key) ?? { x: bx, z0: Infinity, z1: -Infinity };
      b.z0 = Math.min(b.z0, s.z - s.width / 2 + 0.03); b.z1 = Math.max(b.z1, s.z + s.width / 2 - 0.03);
      bays.set(key, b);
    }
    for (const b of bays.values()) {
      tables.push(new THREE.Matrix4().makeTranslation(b.x, 0, (b.z0 + b.z1) / 2));
      tableWidths.push(b.z1 - b.z0);
    }
    if (tables.length) {
      const top = rbox(0.62, 0.035, 1, 0.012).translate(0, 0.74, 0);
      const leg = new THREE.CylinderGeometry(0.03, 0.04, 0.72, 10).translate(0, 0.36, 0);
      const tm = new THREE.InstancedMesh(top, mats.walnut, tables.length);
      const lm = new THREE.InstancedMesh(leg, mats.dark, tables.length);
      tables.forEach((m, i) => {
        tm.setMatrixAt(i, m.clone().multiply(new THREE.Matrix4().makeScale(1, 1, tableWidths[i])));
        lm.setMatrixAt(i, m);
      });
      tm.castShadow = lm.castShadow = true; tm.receiveShadow = true;
      group.add(tm, lm);
    }

    // atelier: glass cabins with walnut door frames along a corridor on the mountain side
    if (car.cls === 'atelier') {
      const zc = -0.44;
      const frames: THREE.BufferGeometry[] = [];
      for (let k = 0; k <= CABINS; k++) {
        const x = cabinX(0) - CABIN_LEN / 2 + k * CABIN_LEN;
        add(new THREE.BoxGeometry(0.03, 2.0, WALL - zc).translate(x, 1.0, (WALL + zc) / 2), mats.glass, false);
        frames.push(new THREE.BoxGeometry(0.06, 2.02, 0.08).translate(x, 1.01, zc));
      }
      for (let k = 0; k < CABINS; k++) {
        const x = cabinX(k);
        add(new THREE.BoxGeometry(CABIN_LEN - 0.06, 2.0, 0.025).translate(x, 1.0, zc), mats.glass, false);
        frames.push(new THREE.BoxGeometry(0.05, 2.0, 0.06).translate(x - 0.45, 1.0, zc), new THREE.BoxGeometry(0.05, 2.0, 0.06).translate(x + 0.45, 1.0, zc));
      }
      add(mergeGeometries(frames)!, mats.walnut);
    }

    // bistro: a long bar on the mountain side, high tables by the lake windows
    if (car.cls === 'bistro') {
      add(rbox(9.5, 1.05, 0.6, 0.06).translate(-1.0, 0.525, -0.95), mats.walnut);
      add(rbox(9.6, 0.05, 0.7, 0.02).translate(-1.0, 1.08, -0.92), mats.bar);
      add(rbox(9.5, 0.08, 0.3, 0.02).translate(-1.0, 1.5, -1.2), mats.bar, false, inside);
      const stoolG = mergeGeometries([new THREE.CylinderGeometry(0.19, 0.19, 0.06, 18).translate(0, 0.76, 0), new THREE.CylinderGeometry(0.025, 0.06, 0.74, 8).translate(0, 0.37, 0)].map(prep))!;
      const tableG = mergeGeometries([new THREE.CylinderGeometry(0.36, 0.36, 0.04, 24).translate(0, 1.06, 0), new THREE.CylinderGeometry(0.035, 0.12, 1.04, 10).translate(0, 0.52, 0)].map(prep))!;
      const spots: [THREE.BufferGeometry, number, number][] = [];
      for (let i = 0; i < 6; i++) spots.push([stoolG, -5.0 + i * 1.6, -0.35]);
      for (let i = 0; i < 4; i++) {
        const x = -6.9 + i * 4.6;
        spots.push([tableG, x, 0.85]);
        spots.push([stoolG, x - 0.62, 0.85], [stoolG, x + 0.62, 0.85]);
      }
      for (const [g, x, z] of spots) add(g.clone().translate(x, 0, z), g === tableG ? mats.bar : mats.walnut);
    }

    // seats
    const n = car.seats.length;
    let fabric: THREE.InstancedMesh | null = null, head: THREE.InstancedMesh | null = null, shell: THREE.InstancedMesh | null = null;
    const states: SeatState[] = [];
    if (n) {
      fabric = new THREE.InstancedMesh(seatGeo.fabric, mats.fabric, n);
      head = new THREE.InstancedMesh(seatGeo.head, mats.head, n);
      shell = new THREE.InstancedMesh(seatGeo.shell, mats.shell, n);
      car.seats.forEach((s, i) => {
        dummy.position.set(s.x, 0, s.z);
        dummy.rotation.set(0, s.facing === 1 ? 0 : Math.PI, 0);
        dummy.scale.set(1, 1, s.width / 0.5);
        dummy.updateMatrix();
        const local = dummy.matrix.clone();
        fabric!.setMatrixAt(i, local); head!.setMatrixAt(i, local); shell!.setMatrixAt(i, local);
        const c = seatColor(s).clone();
        fabric!.setColorAt(i, c);
        states.push({ seat: s, lift: 0, vel: 0, target: 0, color: c.clone(), goal: c.clone(), local, hover: false, selected: false, dim: false, tex: false });
      });
      for (const m of [fabric, head, shell]) { m.castShadow = true; m.receiveShadow = true; group.add(m); }
    }

    const halo = new THREE.Mesh(new THREE.PlaneGeometry((CAR_HALF + 1) * 2 + (car.nose ? NOSE * 2 : 0), (OUT + 0.9) * 2), haloMaterial());
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = RAIL_Y - 0.12;
    halo.renderOrder = 2;
    if (car.nose) {
      (halo.material as THREE.ShaderMaterial).uniforms.uS.value.x += NOSE;
    }
    group.add(halo);

    const hit = new THREE.Box3(new THREE.Vector3(-CAR_HALF - (car.nose === 'rear' ? NOSE : 0), BOTTOM, -OUT), new THREE.Vector3(CAR_HALF + (car.nose === 'front' ? NOSE : 0), ROOF, OUT));
    views.push({ car, group, inside, hit, fabric, head, shell, seats: states, lift: 0, liftVel: 0, liftTarget: 0, halo });
  });

  return { root, views };
}

// ---------- springs ----------
const tmp = new THREE.Matrix4();
const lifted = new THREE.Matrix4();
export function stepTrain(views: CarView[], dt: number) {
  let moving = false;
  const k = 170, d = 2 * Math.sqrt(k) * 0.82;
  for (const v of views) {
    // car lift
    const a = k * 0.55 * (v.liftTarget - v.lift) - d * 0.75 * v.liftVel;
    v.liftVel += a * dt; v.lift += v.liftVel * dt;
    if (Math.abs(v.liftTarget - v.lift) < 1e-4 && Math.abs(v.liftVel) < 1e-4) { v.lift = v.liftTarget; v.liftVel = 0; } else moving = true;
    v.group.position.y = v.lift;
    const halo = v.halo.material as THREE.ShaderMaterial;
    halo.uniforms.uO.value = THREE.MathUtils.clamp(v.lift / 1.6, 0, 1);
    halo.visible = halo.uniforms.uO.value > 0.002;
    v.halo.position.y = RAIL_Y - 0.12 - v.lift;

    if (!v.fabric) continue;
    let dirty = false, cdirty = false;
    v.seats.forEach((s, i) => {
      if (s.lift !== s.target || s.vel !== 0) {
        const acc = k * (s.target - s.lift) - d * s.vel;
        s.vel += acc * dt; s.lift += s.vel * dt;
        if (Math.abs(s.target - s.lift) < 1e-4 && Math.abs(s.vel) < 1e-4) { s.lift = s.target; s.vel = 0; }
        lifted.makeTranslation(0, s.lift, 0).multiply(s.local);
        if (s.lift > 0.001) lifted.multiply(tmp.makeScale(1 + s.lift * 0.25, 1 + s.lift * 0.25, 1 + s.lift * 0.25));
        if (s.hidden) lifted.multiply(tmp.makeScale(0, 0, 0));
        v.fabric!.setMatrixAt(i, lifted); v.head!.setMatrixAt(i, lifted); v.shell!.setMatrixAt(i, lifted);
        dirty = true; moving = true;
      }
      if (!s.color.equals(s.goal)) {
        s.color.lerp(s.goal, 1 - Math.exp(-dt * 14));
        if (Math.abs(s.color.r - s.goal.r) + Math.abs(s.color.g - s.goal.g) + Math.abs(s.color.b - s.goal.b) < 0.002) s.color.copy(s.goal);
        v.fabric!.setColorAt(i, s.color);
        cdirty = true;
      }
    });
    if (dirty) { v.fabric.instanceMatrix.needsUpdate = v.head!.instanceMatrix.needsUpdate = v.shell!.instanceMatrix.needsUpdate = true; }
    if (cdirty) v.fabric.instanceColor!.needsUpdate = true;
  }
  return moving;
}

/** Recompute what every seat should look like from its flags. */
const WHITE = new THREE.Color(1, 1, 1);
export function settle(s: SeatState) {
  const base = s.tex ? WHITE : seatColor(s.seat);
  if (s.selected) { s.goal.copy(COLORS.accent); s.target = 0.12; return; }
  if (s.seat.taken) { s.goal.copy(COLORS.taken); s.target = 0; return; }
  s.goal.copy(s.dim ? COLORS.ghost : base);
  if (s.hover) s.goal.copy(base).lerp(COLORS.accent, 0.35).multiplyScalar(1.15);
  s.target = s.hover ? 0.2 : 0;
}

export { mats };

/** Swap the code-made seats of one class for a textured model, instanced the same way (unscaled). */
export function applySeatModel(views: CarView[], cls: string, geometry: THREE.BufferGeometry, material: THREE.Material) {
  const m4 = new THREE.Matrix4();
  for (const v of views) {
    if (v.car.cls !== cls || !v.fabric) continue;
    const n = v.seats.length;
    const mesh = new THREE.InstancedMesh(geometry, material, n);
    mesh.castShadow = mesh.receiveShadow = true;
    v.seats.forEach((st, i) => {
      const s = st.seat;
      st.local = m4.compose(new THREE.Vector3(s.x, 0, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.facing === 1 ? 0 : Math.PI), new THREE.Vector3(1, 1, 1)).clone();
      st.tex = true;
      settle(st);
      st.color.copy(st.goal);
      mesh.setMatrixAt(i, st.local);
      mesh.setColorAt(i, st.color);
    });
    for (const old of [v.fabric, v.head, v.shell]) { if (old) { v.group.remove(old); old.dispose(); } }
    v.group.add(mesh);
    v.fabric = v.head = v.shell = mesh;
  }
}
