import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { FrameSpec } from '../../data/catalog';
import type { MaterialLibrary } from '../materials';

/**
 * Procedural eyewear. A frame is described by a superellipse lens outline plus a
 * few modifiers (sweep, cat-eye lift, taper, nose cut). From that outline we
 * derive the rim (offset contour), the bridge, the lens holes and the lenses,
 * extrude the front, then bend everything around a vertical cylinder to get
 * the wrap. Temples are extruded side profiles that taper and drop at the ear.
 *
 * Model space: metres, front faces +Z, temples run to −Z. The origin sits at
 * the middle of the hinge line, which is where the display wires attach.
 */

type V2 = [number, number];

export interface EyewearModel {
  root: THREE.Group;
  /** Wire attachment points (model space, before display scale). */
  anchors: [THREE.Vector3, THREE.Vector3];
  /** Half extents of the frame front (model space). */
  halfWidth: number;
  halfHeight: number;
  templeLength: number;
}

const TAU = Math.PI * 2;

/** Raw lens outline point for parameter θ (lens-local, centred). */
function lensXY(s: FrameSpec, th: number): V2 {
  const shield = s.style === 'shield';
  const c = Math.cos(th);
  const sn = Math.sin(th);
  const e = 2 / s.n;
  const xn = Math.sign(c) * Math.abs(c) ** e;
  const yn = Math.sign(sn) * Math.abs(sn) ** e;
  // "outerness": for a twin lens the inner (nose) side is negative; a shield is symmetric.
  const ox = shield ? Math.abs(xn) : xn;
  let y = s.b * (1 + s.taper * ox) * yn;
  y += s.sweep * s.b * ox;
  if (yn > 0) y += s.cat * s.b * Math.max(0, ox) ** 3 * yn;
  if (!shield && yn < 0 && xn < 0) y += s.innerDrop * s.b * xn * xn * -yn;
  if (shield && yn < 0) {
    const x = s.a * xn;
    y += 0.78 * s.b * Math.exp(-((x / s.bridge) ** 2)) * (-yn) ** 0.7;
  }
  return [s.a * xn, y];
}

/** Outward-offset outline point, offset varies with height (thicker brow). */
function offsetXY(s: FrameSpec, th: number, r: number, browK = 1): V2 {
  const p = lensXY(s, th);
  const h = 1e-3;
  const a = lensXY(s, th - h);
  const b = lensXY(s, th + h);
  let tx = b[0] - a[0];
  let ty = b[1] - a[1];
  const l = Math.hypot(tx, ty) || 1;
  tx /= l;
  ty /= l;
  // CCW outline → outward normal is (ty, −tx)
  const sn = Math.sin(th);
  const rr = r + browK * s.brow * Math.max(0, sn) ** 1.5;
  return [p[0] + ty * rr, p[1] - tx * rr];
}

function lensCenterX(s: FrameSpec) {
  return s.style === 'shield' ? 0 : s.bridge / 2 + s.a;
}

function contour(_s: FrameSpec, fn: (th: number) => V2, from: number, to: number, count: number, dx = 0, mirror = false): V2[] {
  const out: V2[] = [];
  for (let i = 0; i <= count; i++) {
    const th = from + ((to - from) * i) / count;
    const p = fn(th);
    out.push([mirror ? -(p[0] + dx) : p[0] + dx, p[1]]);
  }
  return out;
}

function toShape(points: V2[]): THREE.Shape {
  return new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
}
function toPath(points: V2[]): THREE.Path {
  return new THREE.Path(points.map(([x, y]) => new THREE.Vector2(x, y)));
}

/** Bend geometry around a vertical cylinder of radius R (axis behind the front). */
function bend(geo: THREE.BufferGeometry, R: number) {
  if (!isFinite(R)) return;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute | undefined;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const phi = x / R;
    const rho = R + z;
    pos.setXYZ(i, rho * Math.sin(phi), pos.getY(i), rho * Math.cos(phi) - R);
    if (nor) {
      // the bend is locally a rotation about Y by φ: rotate normals exactly
      const nx = nor.getX(i);
      const nz = nor.getZ(i);
      const c = Math.cos(phi);
      const sn = Math.sin(phi);
      nor.setXYZ(i, nx * c + nz * sn, nor.getY(i), -nx * sn + nz * c);
    }
  }
  pos.needsUpdate = true;
  if (nor) nor.needsUpdate = true;
}
function bendPoint(x: number, y: number, z: number, R: number) {
  if (!isFinite(R)) return new THREE.Vector3(x, y, z);
  const phi = x / R;
  const rho = R + z;
  return new THREE.Vector3(rho * Math.sin(phi), y, rho * Math.cos(phi) - R);
}

/** Non-indexed extrusion → welded + smooth normals (bevels read as rounded acetate). */
function smooth(geo: THREE.BufferGeometry) {
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  const merged = mergeVertices(geo, 1e-6);
  merged.computeVertexNormals();
  geo.dispose();
  return merged;
}

function extrude(shape: THREE.Shape, depth: number, bevel: number, bevelZ: number) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevelZ,
    bevelOffset: 0,
    bevelSegments: 3,
    curveSegments: 1,
    steps: 1,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Lens as a polar fan so it can bulge and bend smoothly. */
function lensGeometry(outline: V2[], center: V2, bulge: number, rings = 10): THREE.BufferGeometry {
  const M = outline.length;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of outline) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const ha = (maxX - minX) / 2;
  const hb = (maxY - minY) / 2;
  const n = new THREE.Vector3();
  for (let k = 0; k <= rings; k++) {
    const f = k / rings;
    for (let i = 0; i < M; i++) {
      const x = center[0] + (outline[i][0] - center[0]) * f;
      const y = center[1] + (outline[i][1] - center[1]) * f;
      pos.push(x, y, bulge * (1 - f * f));
      uv.push((x - minX) / (maxX - minX), (y - minY) / (maxY - minY));
      // dome normal (z ≈ bulge·(1 − dx²/a² − dy²/b²)), defined at the centre too
      n.set((2 * bulge * (x - center[0])) / (ha * ha), (2 * bulge * (y - center[1])) / (hb * hb), 1).normalize();
      nor.push(n.x, n.y, n.z);
    }
  }
  const idx: number[] = [];
  for (let k = 0; k < rings; k++) {
    for (let i = 0; i < M; i++) {
      const a = k * M + i;
      const b = k * M + ((i + 1) % M);
      const c = (k + 1) * M + i;
      const d = (k + 1) * M + ((i + 1) % M);
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

function templeGeometry(t: FrameSpec['temple']): THREE.BufferGeometry {
  const L = t.len;
  const M = 40;
  const top: V2[] = [];
  const bot: V2[] = [];
  const centre = (u: number) => {
    const k = (u - 0.7) / 0.3;
    return k > 0 ? -t.drop * k ** 1.6 : 0;
  };
  const height = (u: number) => {
    const k = THREE.MathUtils.smoothstep(u, 0, 0.6);
    return THREE.MathUtils.lerp(t.h0, t.h1, k);
  };
  for (let i = 0; i <= M; i++) {
    const u = i / M;
    const yc = centre(u);
    const h = height(u) / 2;
    top.push([u * L, yc + h]);
    bot.push([u * L, yc - h]);
  }
  // Rounded tip, oriented along the end tangent.
  const yEnd = centre(1);
  const yPrev = centre(0.97);
  const ang = Math.atan2(yEnd - yPrev, 0.03 * L);
  const r = t.h1 / 2;
  const cap: V2[] = [];
  for (let i = 1; i < 8; i++) {
    const a = ang + Math.PI / 2 - (Math.PI * i) / 8;
    cap.push([L + Math.cos(a) * r * 0.9, yEnd + Math.sin(a) * r]);
  }
  const pts: V2[] = [...top, ...cap, ...bot.reverse()];
  const shape = toShape(pts);
  const bev = Math.min(t.t * 0.28, 0.0008);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: t.t - bev * 2, bevelEnabled: true, bevelSize: bev * 0.9, bevelThickness: bev,
    bevelSegments: 2, curveSegments: 1, steps: 1,
  });
  geo.translate(0, 0, bev);
  // shape X (length) → −Z, extrusion → +X (0..t)
  geo.rotateY(Math.PI / 2);
  return smooth(geo);
}

export function buildEyewear(s: FrameSpec, mats: MaterialLibrary): EyewearModel {
  const root = new THREE.Group();
  const cx = lensCenterX(s);
  const R = s.wrap;
  const shield = s.style === 'shield';
  const N = 120;

  const frameMat = mats.frame(s.frame);
  const templeMat = mats.frame(s.templeMat ?? s.frame);
  const accentMat = mats.frame(s.accent ?? s.frame);
  const lensMat = mats.lens(s.lens);

  const frontGeos: THREE.BufferGeometry[] = [];
  const accentGeos: THREE.BufferGeometry[] = [];
  const lensGeos: THREE.BufferGeometry[] = [];

  let hingeLocal: V2;
  let halfWidth: number;
  let halfHeight = s.b * 1.25;

  if (!shield) {
    // ---- Twin: rim around both lenses + bridge, lenses as holes ----
    const alpha = 0.5;
    const beta = 0.45;
    const outer = (th: number) => offsetXY(s, th, s.rim);
    const right = contour(s, outer, -(Math.PI - beta), Math.PI - alpha, N, cx);
    const left = contour(s, outer, -(Math.PI - beta), Math.PI - alpha, N, cx, true).reverse();
    const uR = right[right.length - 1];
    const lR = right[0];
    const bridgeTop: V2[] = [];
    for (let i = 1; i < 10; i++) {
      const f = i / 10;
      const x = THREE.MathUtils.lerp(uR[0], -uR[0], f);
      bridgeTop.push([x, uR[1] - 0.0012 * Math.sin(f * Math.PI)]);
    }
    const peak = Math.max(lR[1] + 0.002, uR[1] - (s.rim * 1.3 + 0.0034 + s.brow * 0.4));
    const cy = 2 * peak - lR[1];
    const bridgeBottom: V2[] = [];
    for (let i = 1; i < 14; i++) {
      const f = i / 14;
      const x = THREE.MathUtils.lerp(-lR[0], lR[0], f);
      const y = (1 - f) * (1 - f) * lR[1] + 2 * (1 - f) * f * cy + f * f * lR[1];
      bridgeBottom.push([x, y]);
    }
    const outline: V2[] = [...right, ...bridgeTop, ...left, ...bridgeBottom];
    const shape = toShape(outline);
    const hole = (th: number) => lensXY(s, th);
    shape.holes.push(toPath(contour(s, hole, 0, TAU, N, cx).slice(0, -1)));
    shape.holes.push(toPath(contour(s, hole, 0, TAU, N, cx, true).slice(0, -1)));
    const bevel = Math.min(s.rim * 0.32, 0.0011);
    frontGeos.push(extrude(shape, s.depth - bevel * 1.2, bevel, bevel * 0.6));

    // Lenses sit in the groove: slightly larger than the hole, centred in depth.
    for (const m of [false, true]) {
      const ring = contour(s, (th) => offsetXY(s, th, Math.min(s.rim * 0.45, 0.0012), 0), 0, TAU, 96, cx, m).slice(0, -1);
      if (m) ring.reverse();
      const c: V2 = [m ? -cx : cx, s.sweep * s.b * 0.5];
      lensGeos.push(lensGeometry(ring, c, s.bulge));
    }

    hingeLocal = offsetXY(s, 0.28, s.rim);
    hingeLocal = [hingeLocal[0] + cx - s.rim * 0.4, hingeLocal[1]];
    halfWidth = hingeLocal[0];

    if (s.nosePads) {
      for (const m of [-1, 1]) {
        const p = lensXY(s, -(Math.PI - 0.75));
        const pad = new THREE.SphereGeometry(1, 16, 12);
        pad.scale(0.0022, 0.0042, 0.0012);
        pad.rotateZ(m * 0.35);
        const x = m * (p[0] + cx + 0.0026);
        pad.translate(x, p[1] + 0.002, -s.depth / 2 - 0.0075);
        accentGeos.push(pad);
        const arm = new THREE.CylinderGeometry(0.00045, 0.00045, 0.0085, 6);
        arm.rotateX(Math.PI / 2);
        arm.translate(m * (p[0] + cx + 0.0018), p[1] + 0.0028, -s.depth / 2 - 0.0035);
        accentGeos.push(arm);
      }
    }
  } else {
    // ---- Shield: one visor lens; optional brow bar ----
    const visor = contour(s, (th) => lensXY(s, th), 0, TAU, 160).slice(0, -1);
    lensGeos.push(lensGeometry(visor, [0, s.b * 0.35], s.bulge, 12));

    if (s.shieldFrame === 'brow') {
      const e = 0.04;
      const outer = contour(s, (th) => offsetXY(s, th, s.rim), e, Math.PI - e, N);
      const inner = contour(s, (th) => offsetXY(s, th, -s.rim * 0.9, 0.25), e, Math.PI - e, N).reverse();
      const shape = toShape([...outer, ...inner]);
      const bevel = Math.min(s.rim * 0.3, 0.001);
      frontGeos.push(extrude(shape, s.depth - bevel * 1.2, bevel, bevel * 0.6));
    }
    // Nose bridge clip + hinge blocks hold the visor.
    const top = lensXY(s, Math.PI / 2);
    const clip = new RoundedBoxGeometry(0.012, 0.007, s.depth * 1.6, 2, 0.0015);
    clip.translate(0, top[1] - 0.0028, 0);
    (s.shieldFrame === 'brow' ? frontGeos : accentGeos).push(clip);

    const hp = lensXY(s, 0.26);
    hingeLocal = [hp[0] - 0.002, hp[1]];
    halfWidth = hp[0];
    halfHeight = s.b * 1.1;
  }

  // ---- Bend front, lenses ----
  const lensZ = shield ? s.depth * 0.15 : 0;
  for (const g of lensGeos) {
    g.translate(0, 0, lensZ);
    bend(g, R);
  }
  const front = frontGeos.length ? smooth(mergeGeometries(frontGeos.map((g) => g.index ? g.toNonIndexed() : g))) : null;
  if (front) bend(front, R);

  // ---- Hinges + temples ----
  const t = s.temple;
  const hingeZ = -s.depth * 0.5;
  const H = bendPoint(hingeLocal[0], hingeLocal[1], hingeZ, R);
  const splay = 0.07;
  const templeGeos: THREE.BufferGeometry[] = [];
  for (const side of [1, -1]) {
    const g = templeGeometry(t);
    // right temple's outer face aligns with the hinge; left is the same piece shifted.
    g.translate(side > 0 ? -t.t : 0, 0, -0.0015);
    g.rotateY(-side * splay);
    g.translate(side * H.x, H.y, H.z);
    templeGeos.push(g);

    const block = new RoundedBoxGeometry(t.t * 1.25, Math.max(t.h0 * 0.82, 0.004), Math.max(s.depth * 1.1, 0.006), 2, Math.min(t.t * 0.4, 0.0012));
    block.translate(side * (H.x - t.t * 0.55), H.y, H.z - 0.002);
    accentGeos.push(block);
  }

  const add = (geo: THREE.BufferGeometry | null, mat: THREE.Material, order = 0) => {
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = order;
    root.add(mesh);
  };

  add(front, frameMat);
  add(mergeGeometries(templeGeos.map(stripUV)), templeMat);
  if (accentGeos.length) {
    const acc = mergeGeometries(accentGeos.map((g) => stripUV(g.index ? g.toNonIndexed() : g)));
    add(acc, s.nosePads && !shield ? mats.frame('crystal') : accentMat);
  }
  add(mergeGeometries(lensGeos), lensMat, 2);

  // Origin → middle of the hinge line.
  const offset = new THREE.Vector3(0, -H.y, -H.z);
  root.children.forEach((c) => c.position.copy(offset));

  const ay = t.h0 * 0.5 + 0.0008;
  const anchors: [THREE.Vector3, THREE.Vector3] = [
    new THREE.Vector3(-H.x + t.t * 0.5, ay, 0),
    new THREE.Vector3(H.x - t.t * 0.5, ay, 0),
  ];

  return { root, anchors, halfWidth, halfHeight, templeLength: t.len };
}

function stripUV(g: THREE.BufferGeometry) {
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (g.attributes.uv1) g.deleteAttribute('uv1');
  return g;
}
