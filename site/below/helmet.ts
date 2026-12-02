// A twelve-bolt standard diving helmet, built from code: bonnet, corselet, four ports,
// valves, goosenecks, brail with studs and wing nuts, and a maker's plate.
// Every vertex carries a `zone` that the material finishes (see render.ts):
//   0 copper (bonnet, corselet)   1 brass (frames, fittings, brail)   2 glass
//   3 maker's plate (brass, engraved by a canvas texture)   4 dark lead / rubber
// Units: the corselet's lowest edge is near y = 0, the crown at about y = 1.88.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const ZONE = { copper: 0, brass: 1, glass: 2, plate: 3, dark: 4 } as const;

// bonnet: an ellipsoid around C
const C = new THREE.Vector3(0, 1.24, 0);
const A = 0.62, B = 0.645;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const parts: THREE.BufferGeometry[] = [];

function add(g: THREE.BufferGeometry, zone: number, m?: THREE.Matrix4) {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.index) g = mergeVertices(g, 1e-6);
  if (m) g.applyMatrix4(m);
  g.setAttribute('zone', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(zone), 1));
  parts.push(g);
}

/** Point on the bonnet in direction d from its centre, and the outward normal there. */
function onBonnet(d: THREE.Vector3) {
  d = d.clone().normalize();
  const t = 1 / Math.sqrt((d.x / A) ** 2 + (d.y / B) ** 2 + (d.z / A) ** 2);
  const p = C.clone().addScaledVector(d, t);
  const n = V((p.x - C.x) / (A * A), (p.y - C.y) / (B * B), (p.z - C.z) / (A * A)).normalize();
  return { p, n };
}

/** A frame whose +Z is n, origin p, +Y as close to `up` as allowed. */
function frame(p: THREE.Vector3, n: THREE.Vector3, up = V(0, 1, 0)) {
  const z = n.clone().normalize();
  let x = up.clone().cross(z);
  if (x.lengthSq() < 1e-6) x = V(1, 0, 0).cross(z);
  x.normalize();
  const y = z.clone().cross(x).normalize();
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(p);
}

/** Lathe around local +Z from (r, z) pairs; `follow` drops points onto the sphere of radius R. */
function latheZ(profile: [number, number, number?][], seg: number, R = A) {
  const pts = profile.map(([r, z, f = 0]) => new THREE.Vector2(r, z - f * (R - Math.sqrt(Math.max(0, R * R - r * r)))));
  const g = new THREE.LatheGeometry(pts, seg);
  g.rotateX(Math.PI / 2); // lathe axis y -> z
  // LatheGeometry winds outward when the profile goes up y; after the turn, flip if needed
  return g;
}

/** Sweep a closed 2D cross-section (in the curve's normal/binormal plane) along a closed 3D loop. */
function sweepLoop(pts: THREE.Vector3[], outward: THREE.Vector3[], section: [number, number][]) {
  const n = pts.length, m = section.length;
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = pts[(i + 1) % n].clone().sub(pts[(i + n - 1) % n]).normalize();
    const o = outward[i].clone().addScaledVector(t, -outward[i].dot(t)).normalize();
    const u = t.clone().cross(o).normalize();
    for (const [a, b] of section) { const q = pts[i].clone().addScaledVector(o, a).addScaledVector(u, b); pos.push(q.x, q.y, q.z); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a = i * m + j, b = ((i + 1) % n) * m + j, c = ((i + 1) % n) * m + ((j + 1) % m), d = i * m + ((j + 1) % m);
    idx.push(a, b, d, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Open sweep (segment) with caps left open; section is a closed polygon. */
function sweepOpen(pts: THREE.Vector3[], outward: THREE.Vector3[], section: [number, number][]) {
  const n = pts.length, m = section.length;
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    const o = outward[i].clone().addScaledVector(t, -outward[i].dot(t)).normalize();
    const u = t.clone().cross(o).normalize();
    for (const [a, b] of section) { const q = pts[i].clone().addScaledVector(o, a).addScaledVector(u, b); pos.push(q.x, q.y, q.z); }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < m; j++) {
    const a = i * m + j, b = (i + 1) * m + j, c = (i + 1) * m + ((j + 1) % m), d = i * m + ((j + 1) % m);
    idx.push(a, b, d, b, c, d);
  }
  // end caps (fan)
  for (const [i, flip] of [[0, true], [n - 1, false]] as const) {
    const c0 = pos.length / 3;
    const ctr = V();
    for (let j = 0; j < m; j++) ctr.add(V(pos[(i * m + j) * 3], pos[(i * m + j) * 3 + 1], pos[(i * m + j) * 3 + 2]));
    ctr.multiplyScalar(1 / m);
    pos.push(ctr.x, ctr.y, ctr.z);
    for (let j = 0; j < m; j++) {
      const a = i * m + j, b = i * m + ((j + 1) % m);
      if (flip) idx.push(c0, b, a); else idx.push(c0, a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Rounded rectangle section (w across, h out), corner radius r. */
function roundRect(w: number, h: number, r: number, k = 3): [number, number][] {
  const out: [number, number][] = [];
  const cs: [number, number, number][] = [[h - r, w / 2 - r, 0], [h - r, -w / 2 + r, 1], [r, -w / 2 + r, 2], [r, w / 2 - r, 3]];
  for (const [cx, cy, q] of cs) for (let i = 0; i <= k; i++) {
    const a = (q * Math.PI) / 2 + (i / k) * (Math.PI / 2);
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

// ---------------------------------------------------------------- bonnet
function bonnet() {
  const prof: THREE.Vector2[] = [];
  const t1 = THREE.MathUtils.degToRad(139);
  const N = 120;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * t1;
    prof.push(new THREE.Vector2(Math.max(1e-4, A * Math.sin(t)), C.y + B * Math.cos(t)));
  }
  const last = prof[prof.length - 1];
  // skirt: curls outward into the neck ring
  for (let i = 1; i <= 10; i++) {
    const s = i / 10;
    const r = last.x + (0.462 - last.x) * Math.sin((s * Math.PI) / 2);
    const y = last.y - 0.06 * s;
    prof.push(new THREE.Vector2(r, y));
  }
  // LatheGeometry expects the profile from bottom to top for outward normals
  const g = new THREE.LatheGeometry(prof.reverse(), 160);
  // inside (dark), slightly smaller, flipped
  add(g, ZONE.copper);
  const inner = new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(Math.max(1e-4, p.x - 0.012), p.y)).reverse(), 64);
  inner.scale(1, 1, 1);
  const idx = inner.index!.array as Uint16Array | Uint32Array;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
  inner.computeVertexNormals();
  add(inner, ZONE.dark);

  // solder seam bands: two raised hoops the copper was joined along
  for (const [y, w] of [[1.24 + B * Math.cos(THREE.MathUtils.degToRad(78)), 0.006], [1.24 + B * Math.cos(THREE.MathUtils.degToRad(118)), 0.005]] as const) {
    const ry = Math.sqrt(Math.max(0, 1 - ((y - C.y) / B) ** 2)) * A;
    const tor = new THREE.TorusGeometry(ry + 0.001, w, 6, 180);
    tor.rotateX(Math.PI / 2); tor.translate(0, y, 0);
    add(tor, ZONE.copper);
  }
}

// ---------------------------------------------------------------- ports
type Port = { dir: THREE.Vector3; R: number; bars: 'none' | 'cross' | 'two'; up?: THREE.Vector3 };

function port({ dir, R, bars, up }: Port) {
  const { p, n } = onBonnet(dir);
  const M = frame(p, n, up);
  const flange = R + 0.085;
  // frame: a collar that follows the bonnet, a bevelled rim, an inner lip down to the glass
  const prof: [number, number, number?][] = [
    [flange + 0.012, -0.006, 1],
    [flange, 0.012, 1],
    [flange - 0.008, 0.024, 0.6],
    [R + 0.055, 0.045],
    [R + 0.048, 0.062],
    [R + 0.04, 0.074],
    [R + 0.03, 0.081],
    [R + 0.016, 0.083],
    [R + 0.006, 0.078],
    [R, 0.066],
    [R - 0.004, 0.05],
  ];
  // lathe wants increasing "y" (our z) for outward normals on a convex profile; ours folds,
  // so build two halves and fix normals per face direction by recomputing.
  const ring = latheZ(prof, 96);
  ring.computeVertexNormals();
  // orient normals away from axis-ish: LatheGeometry normals point to the side the profile turns;
  // flip faces if the first normal points inward
  const nrm = ring.attributes.normal as THREE.BufferAttribute;
  const pos = ring.attributes.position as THREE.BufferAttribute;
  if (nrm.getX(0) * pos.getX(0) + nrm.getY(0) * pos.getY(0) < 0) flipFaces(ring);
  add(ring, ZONE.brass, M);

  // glass: a shallow dome inset in the frame
  const glassR = R + 0.004;
  const sag = 0.022;
  const gp: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) { const r = (glassR * (16 - i)) / 16; gp.push(new THREE.Vector2(Math.max(1e-4, r), 0.05 + sag * (1 - (r / glassR) ** 2))); }
  const glass = new THREE.LatheGeometry(gp.reverse(), 72);
  glass.rotateX(Math.PI / 2);
  fixOutward(glass, V(0, 0, 1));
  const gg = glass; add(gg, ZONE.glass, M);
  // dark cup behind the glass so nothing shows through
  const cup = new THREE.CylinderGeometry(glassR, glassR * 0.9, 0.12, 48, 1, true);
  cup.rotateX(Math.PI / 2); cup.translate(0, 0, -0.01); flipFaces(cup);
  add(cup, ZONE.dark, M);

  // screws around the collar
  const nScrew = R > 0.22 ? 10 : 8;
  for (let i = 0; i < nScrew; i++) {
    const a = (i / nScrew) * Math.PI * 2 + Math.PI / nScrew;
    const r = R + 0.067;
    const s = new THREE.SphereGeometry(0.011, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    s.rotateX(Math.PI / 2);
    s.scale(1, 1, 0.7);
    s.translate(Math.cos(a) * r, Math.sin(a) * r, 0.049);
    add(s, ZONE.brass, M);
  }

  // guard bars, standing off the rim on little posts
  const barZ = 0.112;
  const bar = (x0: number, y0: number, x1: number, y1: number, w = 0.022) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const b = new THREE.CapsuleGeometry(w / 2, len, 4, 10);
    b.scale(1, 1, 0.75);
    b.rotateZ(-Math.atan2(x1 - x0, y1 - y0));
    b.translate((x0 + x1) / 2, (y0 + y1) / 2, barZ);
    add(b, ZONE.brass, M);
    for (const [x, y] of [[x0, y0], [x1, y1]]) {
      const post = new THREE.CylinderGeometry(0.012, 0.016, barZ - 0.07, 10);
      post.rotateX(Math.PI / 2); post.translate(x, y, 0.07 + (barZ - 0.07) / 2);
      add(post, ZONE.brass, M);
    }
  };
  const e = R + 0.03;
  if (bars === 'cross') { bar(0, -e, 0, e); bar(-e, 0, e, 0); }
  if (bars === 'two') { bar(-R * 0.4, -e * 0.92, -R * 0.4, e * 0.92, 0.018); bar(R * 0.4, -e * 0.92, R * 0.4, e * 0.92, 0.018); }
  return { M, p, n };
}

function flipFaces(g: THREE.BufferGeometry) {
  const idx = g.index!.array as Uint16Array | Uint32Array;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
  g.computeVertexNormals();
}
function fixOutward(g: THREE.BufferGeometry, dir: THREE.Vector3) {
  g.computeVertexNormals();
  const n = g.attributes.normal as THREE.BufferAttribute;
  let s = 0; for (let i = 0; i < n.count; i++) s += n.getX(i) * dir.x + n.getY(i) * dir.y + n.getZ(i) * dir.z;
  if (s < 0) flipFaces(g);
}

// ---------------------------------------------------------------- small hardware
function hexNut(r: number, h: number) { const g = new THREE.CylinderGeometry(r, r, h, 6); return g; }

/** Wing nut, axis along local +Y, wings in the XY plane. */
function wingNut(s = 1) {
  const gs: THREE.BufferGeometry[] = [];
  const hub = new THREE.CylinderGeometry(0.026 * s, 0.03 * s, 0.04 * s, 14);
  gs.push(hub);
  const sh = new THREE.Shape();
  sh.moveTo(0.018 * s, -0.018 * s);
  sh.bezierCurveTo(0.05 * s, -0.012 * s, 0.075 * s, 0.006 * s, 0.074 * s, 0.03 * s);
  sh.bezierCurveTo(0.073 * s, 0.05 * s, 0.05 * s, 0.05 * s, 0.03 * s, 0.022 * s);
  sh.lineTo(0.018 * s, 0.016 * s);
  sh.lineTo(0.018 * s, -0.018 * s);
  for (const side of [1, -1]) {
    const w = new THREE.ExtrudeGeometry(sh, { depth: 0.012 * s, bevelEnabled: true, bevelThickness: 0.003 * s, bevelSize: 0.003 * s, bevelSegments: 2, curveSegments: 10 });
    w.translate(0, 0, -0.006 * s);
    if (side < 0) w.rotateY(Math.PI);
    gs.push(w);
  }
  return mergeGeometries(gs.map((g) => { const h = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(h.attributes)) if (k !== 'position' && k !== 'normal') h.deleteAttribute(k); return h; }))!;
}

function tube(points: THREE.Vector3[], r: number, seg = 48) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return new THREE.TubeGeometry(curve, seg, r, 18, false);
}

// ---------------------------------------------------------------- corselet
// superellipse bottom edge, convex shoulders; z is the front.
const CT = { r: 0.47, y: 0.645 };
const CB = { ax: 0.88, az: 0.6, e: 2.5 };
const yBot = (phi: number) => -0.02 + 0.24 * Math.abs(Math.cos(phi)) ** 1.4;
function se(phi: number) {
  const c = Math.cos(phi), s = Math.sin(phi);
  const k = 2 / CB.e;
  return [CB.ax * Math.sign(c) * Math.abs(c) ** k, CB.az * Math.sign(s) * Math.abs(s) ** k];
}
export function corseletAt(phi: number, v: number) {
  const [bx, bz] = se(phi);
  const tx = CT.r * Math.cos(phi), tz = CT.r * Math.sin(phi);
  const a = 1 - (1 - v) ** 1.75;
  const yb = v ** 1.2;
  // a little chest: push the front and back out mid-way
  const chest = Math.sin(v * Math.PI) * 0.06 * Math.abs(Math.sin(phi));
  const x = tx + (bx - tx) * a, z = tz + (bz - tz) * a + Math.sign(tz) * chest;
  return V(x, CT.y + (yBot(phi) - CT.y) * yb, z);
}
function corseletNormal(phi: number, v: number) {
  const e = 1e-3;
  const du = corseletAt(phi + e, v).sub(corseletAt(phi - e, v));
  const dv = corseletAt(phi, Math.min(1, v + e)).sub(corseletAt(phi, Math.max(0, v - e)));
  return dv.cross(du).normalize().negate();
}

function corselet() {
  const NU = 220, NV = 70;
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const posI: number[] = [], norI: number[] = [];
  for (let j = 0; j <= NV; j++) {
    const v = j / NV;
    for (let i = 0; i <= NU; i++) {
      const phi = (i / NU) * Math.PI * 2;
      const p = corseletAt(phi, v), n = corseletNormal(phi, v);
      if (n.dot(V(p.x, 0, p.z)) < 0 && v > 0.2) n.negate();
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
      const q = p.clone().addScaledVector(n, -0.014);
      posI.push(q.x, q.y, q.z); norI.push(-n.x, -n.y, -n.z);
    }
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const mk = (P: number[], N: number[], flip: boolean) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setIndex(flip ? idx.map((_, k) => idx[k - (k % 3) + (2 - (k % 3))]) : idx.slice());
    return g;
  };
  const outer = mk(pos, nor, false);
  // make sure faces wind with the normals
  const test = new THREE.Vector3(), tn = new THREE.Vector3();
  { const ia = idx[0], ib = idx[1], ic = idx[2];
    const pa = V(pos[ia * 3], pos[ia * 3 + 1], pos[ia * 3 + 2]), pb = V(pos[ib * 3], pos[ib * 3 + 1], pos[ib * 3 + 2]), pc = V(pos[ic * 3], pos[ic * 3 + 1], pos[ic * 3 + 2]);
    test.subVectors(pb, pa).cross(tn.subVectors(pc, pa));
    if (test.dot(V(nor[ia * 3], nor[ia * 3 + 1], nor[ia * 3 + 2])) < 0) { const g2 = mk(pos, nor, true); add(g2, ZONE.copper); add(mk(posI, norI, false), ZONE.dark); }
    else { add(outer, ZONE.copper); add(mk(posI, norI, true), ZONE.dark); }
  }

  // neck band and ring the bonnet screws into
  const band = new THREE.CylinderGeometry(0.478, 0.49, 0.075, 140, 1, true);
  band.translate(0, 0.655, 0);
  add(band, ZONE.brass);
  for (const [y, r, t] of [[0.695, 0.478, 0.016], [0.615, 0.492, 0.014], [0.655, 0.492, 0.008]] as const) {
    const tor = new THREE.TorusGeometry(r, t, 10, 160); tor.rotateX(Math.PI / 2); tor.translate(0, y, 0);
    add(tor, ZONE.brass);
  }
  // safety lock on the front of the neck
  const lock = new THREE.BoxGeometry(0.07, 0.05, 0.035, 1, 1, 1);
  lock.translate(0.16, 0.66, 0.47);
  add(lock, ZONE.brass);
  const pin = new THREE.CylinderGeometry(0.009, 0.009, 0.08, 10); pin.translate(0.16, 0.7, 0.485);
  add(pin, ZONE.brass);

  // brail: four plates along the bottom edge, gaps at front, back and the shoulders
  const plates: [number, number][] = [[0.12, 1.45], [1.69, 3.02], [3.26, 4.59], [4.83, 6.16]];
  const studs: number[] = [];
  for (const [a0, a1] of plates) {
    const P: THREE.Vector3[] = [], O: THREE.Vector3[] = [];
    const n = 70;
    for (let i = 0; i <= n; i++) {
      const phi = a0 + ((a1 - a0) * i) / n;
      const p = corseletAt(phi, 0.985), nn = corseletNormal(phi, 0.985);
      P.push(p.addScaledVector(nn, 0.004)); O.push(nn);
    }
    add(sweepOpen(P, O, roundRect(0.075, 0.022, 0.006, 2).map(([a, b]) => [a - 0.006, b] as [number, number])), ZONE.brass);
    // three studs per plate
    for (const f of [0.16, 0.5, 0.84]) studs.push(a0 + (a1 - a0) * f);
  }
  // rivets along the plates
  for (const [a0, a1] of plates) for (let i = 0; i < 9; i++) {
    const phi = a0 + ((a1 - a0) * (i + 0.5)) / 9;
    if ([0.16, 0.5, 0.84].some((f) => Math.abs((i + 0.5) / 9 - f) < 0.08)) continue;
    const p = corseletAt(phi, 0.985), nn = corseletNormal(phi, 0.985);
    const s = new THREE.SphereGeometry(0.008, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
    s.rotateX(Math.PI / 2);
    add(s, ZONE.brass, frame(p.addScaledVector(nn, 0.026), nn));
  }
  // studs and wing nuts: on the plate's face, axis outward
  for (const phi of studs) {
    const p = corseletAt(phi, 0.985), nn = corseletNormal(phi, 0.985);
    const base = p.clone().addScaledVector(nn, 0.026);
    const M = frame(base, nn);
    const stud = new THREE.CylinderGeometry(0.011, 0.011, 0.06, 10); stud.rotateX(Math.PI / 2); stud.translate(0, 0, 0.03);
    add(stud, ZONE.brass, M);
    const w = wingNut(1.05);
    w.rotateX(Math.PI / 2); // axis -> z
    // wings stand along the edge (tangent), not up
    w.translate(0, 0, 0.03);
    add(w, ZONE.brass, M);
    const washer = new THREE.CylinderGeometry(0.03, 0.03, 0.006, 16); washer.rotateX(Math.PI / 2); washer.translate(0, 0, 0.004);
    add(washer, ZONE.brass, M);
  }

  // maker's plate on the chest
  const PU = 40, PV = 16;
  const u0 = Math.PI / 2 - 0.3, u1 = Math.PI / 2 + 0.3, v0 = 0.42, v1 = 0.7;
  const pp: number[] = [], pn: number[] = [], puv: number[] = [], pi: number[] = [];
  for (let j = 0; j <= PV; j++) for (let i = 0; i <= PU; i++) {
    const phi = u1 - ((u1 - u0) * i) / PU, v = v0 + ((v1 - v0) * j) / PV;
    const p = corseletAt(phi, v), n = corseletNormal(phi, v);
    if (n.z < 0) n.negate();
    p.addScaledVector(n, 0.006);
    pp.push(p.x, p.y, p.z); pn.push(n.x, n.y, n.z); puv.push(i / PU, 1 - j / PV);
  }
  for (let j = 0; j < PV; j++) for (let i = 0; i < PU; i++) {
    const a = j * (PU + 1) + i, b = a + 1, c = a + PU + 1, d = c + 1;
    pi.push(a, b, c, b, d, c);
  }
  const plate = new THREE.BufferGeometry();
  plate.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
  plate.setAttribute('normal', new THREE.Float32BufferAttribute(pn, 3));
  plate.setAttribute('uv', new THREE.Float32BufferAttribute(puv, 2));
  plate.setIndex(pi);
  fixOutward(plate, V(0, 0, 1));
  // keep analytic normals (fixOutward recomputed them, fine: plate is smooth)
  add(plate, ZONE.plate);
  // its raised border
  const P: THREE.Vector3[] = [], O: THREE.Vector3[] = [];
  const loop: [number, number][] = [];
  for (let i = 0; i < 40; i++) loop.push([u0 + ((u1 - u0) * i) / 40, v0]);
  for (let i = 0; i < 12; i++) loop.push([u1, v0 + ((v1 - v0) * i) / 12]);
  for (let i = 0; i < 40; i++) loop.push([u1 - ((u1 - u0) * i) / 40, v1]);
  for (let i = 0; i < 12; i++) loop.push([u0, v1 - ((v1 - v0) * i) / 12]);
  for (const [phi, v] of loop) { const n = corseletNormal(phi, v); if (n.z < 0) n.negate(); P.push(corseletAt(phi, v).addScaledVector(n, 0.004)); O.push(n); }
  add(sweepLoop(P, O, [[0, -0.007], [0.009, -0.006], [0.012, 0], [0.009, 0.006], [0, 0.007]]), ZONE.brass);
  for (const [phi, v] of [[u0 + 0.025, v0 + 0.025], [u1 - 0.025, v0 + 0.025], [u0 + 0.025, v1 - 0.025], [u1 - 0.025, v1 - 0.025]] as const) {
    const n = corseletNormal(phi, v); if (n.z < 0) n.negate();
    const s = new THREE.SphereGeometry(0.009, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); s.rotateX(Math.PI / 2);
    add(s, ZONE.brass, frame(corseletAt(phi, v).addScaledVector(n, 0.008), n));
  }
}

// ---------------------------------------------------------------- fittings
const EXHAUST = { dir: V(0.78, -0.38, 0.52) };
export const exhaustOut = { p: V(), n: V() };

function fittings() {
  // exhaust valve, front right below the side port: flange, body, knurled cap, a lever
  {
    const { p, n } = onBonnet(EXHAUST.dir);
    const M = frame(p, n, V(0, 1, 0));
    add(latheZ([[0.085, -0.02, 1], [0.08, 0.012, 1], [0.062, 0.02], [0.052, 0.03]], 40), ZONE.brass, M);
    const body = new THREE.CylinderGeometry(0.048, 0.052, 0.13, 32); body.rotateX(Math.PI / 2); body.translate(0, 0, 0.09);
    add(body, ZONE.brass, M);
    const ring = new THREE.TorusGeometry(0.05, 0.008, 8, 32); ring.translate(0, 0, 0.12); add(ring, ZONE.brass, M);
    const cap = new THREE.CylinderGeometry(0.058, 0.058, 0.045, 36); cap.rotateX(Math.PI / 2); cap.translate(0, 0, 0.175);
    knurl(cap, 36, 0.004); add(cap, ZONE.brass, M);
    const top = new THREE.SphereGeometry(0.03, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); top.rotateX(Math.PI / 2); top.translate(0, 0, 0.197);
    add(top, ZONE.brass, M);
    // outlet: a short spout pointing down, where the bubbles leave
    const sp = new THREE.CylinderGeometry(0.016, 0.019, 0.07, 14); sp.translate(0, -0.075, 0.08);
    add(sp, ZONE.brass, M);
    exhaustOut.p.set(0, -0.11, 0.08).applyMatrix4(M);
    exhaustOut.n.set(0, -1, 0).transformDirection(M);
  }
  // spitcock: a little tap, front left under the faceplate
  {
    const { p, n } = onBonnet(V(-0.42, -0.46, 0.78));
    const M = frame(p, n);
    add(latheZ([[0.04, -0.01, 1], [0.036, 0.01, 1], [0.026, 0.018]], 28), ZONE.brass, M);
    const b = new THREE.CylinderGeometry(0.019, 0.022, 0.07, 18); b.rotateX(Math.PI / 2); b.translate(0, 0, 0.045); add(b, ZONE.brass, M);
    const h = new THREE.CapsuleGeometry(0.008, 0.08, 4, 8); h.rotateZ(Math.PI / 2); h.translate(0, 0, 0.085); add(h, ZONE.brass, M);
    const k = new THREE.SphereGeometry(0.014, 12, 8); k.translate(0, 0, 0.083); add(k, ZONE.brass, M);
  }
  // air inlet gooseneck, back left, and the telephone inlet, back right
  for (const [d, r, len, hx] of [[V(-0.34, 0.12, -0.93), 0.032, 0.36, -1], [V(0.38, 0.2, -0.9), 0.024, 0.26, 1]] as const) {
    const { p, n } = onBonnet(d);
    const M = frame(p, n);
    add(latheZ([[r + 0.06, -0.02, 1], [r + 0.055, 0.014, 1], [r + 0.03, 0.026], [r + 0.012, 0.04]], 36), ZONE.brass, M);
    const pts = [V(0, 0, 0.0), V(0, 0, 0.07), V(hx * 0.01, len * 0.25, 0.15), V(hx * 0.02, len * 0.6, 0.19), V(hx * 0.025, len * 0.85, 0.2)];
    add(tube(pts, r, 56), ZONE.brass, M);
    // coupling: hex nut and threaded collar at the end, axis along the last segment
    const e = pts[pts.length - 1], q = pts[pts.length - 2];
    const ax = e.clone().sub(q).normalize();
    const Mc = new THREE.Matrix4().multiplyMatrices(M, new THREE.Matrix4().makeBasis(...basisFromY(ax)).setPosition(e));
    const nut = hexNut(r * 1.75, 0.05); nut.translate(0, 0.02, 0); add(nut, ZONE.brass, Mc);
    const col = new THREE.CylinderGeometry(r * 1.35, r * 1.35, 0.05, 24); col.translate(0, 0.065, 0); knurl(col, 24, 0.003, 'y'); add(col, ZONE.brass, Mc);
    const lip = new THREE.TorusGeometry(r * 1.3, 0.007, 8, 24); lip.rotateX(Math.PI / 2); lip.translate(0, 0.092, 0); add(lip, ZONE.brass, Mc);
  }
  // a lifting eye on the crown? No: the standard helmet has none. A small vent plug at the back instead.
  {
    const { p, n } = onBonnet(V(0, 0.55, -0.83));
    const M = frame(p, n);
    add(latheZ([[0.045, -0.01, 1], [0.04, 0.012, 1], [0.03, 0.022]], 28), ZONE.brass, M);
    const h = hexNut(0.026, 0.03); h.rotateX(Math.PI / 2); h.translate(0, 0, 0.035); add(h, ZONE.brass, M);
  }
}

function basisFromY(y: THREE.Vector3): [THREE.Vector3, THREE.Vector3, THREE.Vector3] {
  const Y = y.clone().normalize();
  let X = V(0, 0, 1).cross(Y); if (X.lengthSq() < 1e-4) X = V(1, 0, 0).cross(Y);
  X.normalize();
  const Z = X.clone().cross(Y).normalize();
  return [X, Y, Z];
}

/** Ridges around a cylinder (knurling) by pushing alternate columns out. */
function knurl(g: THREE.BufferGeometry, n: number, h: number, axis: 'y' | 'z' = 'z') {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = axis === 'z' ? p.getY(i) : p.getZ(i);
    const r = Math.hypot(x, y);
    if (r < 1e-4) continue;
    const a = Math.atan2(y, x);
    const k = 1 + (h / r) * (0.5 + 0.5 * Math.cos(a * n));
    if (axis === 'z') { p.setX(i, x * k); p.setY(i, y * k); } else { p.setX(i, x * k); p.setZ(i, y * k); }
  }
  g.computeVertexNormals();
}

// ---------------------------------------------------------------- faceplate hardware
function faceplate(M: THREE.Matrix4, R: number) {
  // hinge on the left, swing bolt and wing nut on the right; both are brackets that rise from
  // the bonnet (which falls away under them) up to the rim of the frame
  const sag = (r: number) => A - Math.sqrt(A * A - r * r);
  const bracket = (x: number, h: number) => {
    const z0 = -sag(Math.abs(x)) - 0.01, z1 = 0.07;
    const b = new THREE.BoxGeometry(0.065, h, z1 - z0, 2, 2, 3); b.translate(x, 0, (z0 + z1) / 2);
    roundBox(b, 0.014); add(b, ZONE.brass, M);
  };
  const hx = -(R + 0.105);
  bracket(hx + 0.02, 0.15);
  for (const y of [-0.05, 0.05]) {
    const k = new THREE.CylinderGeometry(0.022, 0.022, 0.05, 18); k.translate(hx - 0.016, y, 0.07); add(k, ZONE.brass, M);
  }
  const pin = new THREE.CylinderGeometry(0.009, 0.009, 0.17, 10); pin.translate(hx - 0.016, 0, 0.07); add(pin, ZONE.brass, M);
  const leaf = new THREE.BoxGeometry(0.07, 0.05, 0.02, 2, 2, 1); leaf.translate(hx + 0.035, 0, 0.078); roundBox(leaf, 0.008); add(leaf, ZONE.brass, M);
  // clamp side
  const cx = R + 0.105;
  bracket(cx - 0.02, 0.1);
  const bolt = new THREE.CylinderGeometry(0.011, 0.011, 0.1, 10); bolt.rotateZ(Math.PI / 2); bolt.translate(cx + 0.02, 0, 0.08); add(bolt, ZONE.brass, M);
  const w = wingNut(1.25); w.rotateZ(-Math.PI / 2); w.translate(cx + 0.065, 0, 0.08); add(w, ZONE.brass, M);
}

function roundBox(g: THREE.BufferGeometry, r: number) {
  g.computeBoundingBox();
  const b = g.boundingBox!; const c = b.getCenter(V()); const h = b.getSize(V()).multiplyScalar(0.5);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const q = V(p.getX(i), p.getY(i), p.getZ(i)).sub(c);
    const inner = V(Math.sign(q.x) * Math.max(0, Math.abs(q.x) - r), Math.sign(q.y) * Math.max(0, Math.abs(q.y) - r), Math.sign(q.z) * Math.max(0, Math.abs(q.z) - r));
    const d = q.clone().sub(inner);
    if (d.lengthSq() > 1e-9) d.setLength(Math.min(r, Math.min(h.x, h.y, h.z)));
    const o = inner.add(d).add(c);
    p.setXYZ(i, o.x, o.y, o.z);
  }
  g.computeVertexNormals();
}

// ---------------------------------------------------------------- assemble
export type Helmet = { geometry: THREE.BufferGeometry; height: number; centre: THREE.Vector3; exhaust: { p: THREE.Vector3; n: THREE.Vector3 } };

export function buildHelmet(): Helmet {
  parts.length = 0;
  bonnet();
  const face = port({ dir: V(0, -0.02, 1), R: 0.265, bars: 'none' });
  faceplate(face.M, 0.265);
  port({ dir: V(1, 0.06, 0.12), R: 0.185, bars: 'cross' });
  port({ dir: V(-1, 0.06, 0.12), R: 0.185, bars: 'cross' });
  port({ dir: V(0, 0.82, 0.62), R: 0.125, bars: 'two', up: V(0, 0, -1) });
  corselet();
  fittings();
  const geometry = mergeGeometries(parts.map((g) => (g.index ? g : mergeVertices(g))), false)!;
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox!;
  return { geometry, height: bb.max.y - bb.min.y, centre: bb.getCenter(V()), exhaust: { p: exhaustOut.p.clone(), n: exhaustOut.n.clone() } };
}

export { onBonnet, C as BONNET_CENTRE };
