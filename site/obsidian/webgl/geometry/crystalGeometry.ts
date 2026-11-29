import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, type Rng } from '../world';

/**
 * Procedural crystal + rock geometry.
 *
 * Every triangle is emitted un-indexed with a flat facet normal, and carries a
 * barycentric attribute (aBary). Edges we do not want to read as facet edges
 * (quad diagonals) get +1 on the matching barycentric component so the edge
 * detector in the fragment shader never fires on them.
 *
 * aShardCenter stores the local centre of the shard each vertex belongs to, so
 * the vertex shader can push shards rigidly away from the cursor.
 */

interface Builder {
  pos: number[];
  nrm: number[];
  bary: number[];
  center: number[];
}

const newBuilder = (): Builder => ({ pos: [], nrm: [], bary: [], center: [] });

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _n = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();

const _cen = new THREE.Vector3();
const _ref = new THREE.Vector3();

/**
 * Emit one flat-shaded triangle. Winding is made outward-facing relative to a
 * line (axisO + t·axisD) through the solid, so callers never have to care.
 */
function pushTri(
  b: Builder,
  a: THREE.Vector3,
  bb: THREE.Vector3,
  c: THREE.Vector3,
  center: THREE.Vector3,
  hide: [number, number, number],
  axisO: THREE.Vector3,
  axisD: THREE.Vector3,
) {
  _e1.subVectors(bb, a);
  _e2.subVectors(c, a);
  _n.crossVectors(_e1, _e2);
  if (_n.lengthSq() < 1e-12) return;
  _n.normalize();
  _cen.copy(a).add(bb).add(c).multiplyScalar(1 / 3);
  _ref.copy(axisO).addScaledVector(axisD, _cen.clone().sub(axisO).dot(axisD));
  let verts = [a, bb, c];
  if (_n.dot(_cen.sub(_ref)) < 0) {
    _n.negate();
    verts = [a, c, bb];
    hide = [hide[0], hide[2], hide[1]];
  }
  for (let i = 0; i < 3; i++) {
    const v = verts[i];
    b.pos.push(v.x, v.y, v.z);
    b.nrm.push(_n.x, _n.y, _n.z);
    b.bary.push((i === 0 ? 1 : 0) + hide[0], (i === 1 ? 1 : 0) + hide[1], (i === 2 ? 1 : 0) + hide[2]);
    b.center.push(center.x, center.y, center.z);
  }
}

interface ShardOptions {
  height: number;
  radius: number;
  tilt: number;
  tiltAzimuth: number;
  yaw: number;
  offset: THREE.Vector2;
}

/** One irregular, faceted crystal shard (an uneven prism with an off-centre tip). */
function addShard(b: Builder, rng: Rng, o: ShardOptions) {
  const sidesPick = rng();
  const sides = sidesPick < 0.15 ? 4 : sidesPick < 0.5 ? 5 : sidesPick < 0.88 ? 6 : 7;
  const base: THREE.Vector3[] = [];
  const mid: THREE.Vector3[] = [];
  const shoulder: THREE.Vector3[] = [];
  const baseY = -0.6;
  const midY = o.height * lerp(0.35, 0.6, rng());
  const shoulderY = o.height * lerp(0.72, 0.9, rng());
  const taper = lerp(0.62, 0.92, rng());
  const midDrift = new THREE.Vector2((rng() - 0.5) * 0.12, (rng() - 0.5) * 0.12).multiplyScalar(o.radius);
  for (let i = 0; i < sides; i++) {
    const ang = (i / sides) * Math.PI * 2 + (rng() - 0.5) * (Math.PI / sides) * 0.7;
    const r = o.radius * lerp(0.72, 1.12, rng());
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    base.push(new THREE.Vector3(ca * r * 1.04, baseY, sa * r * 1.04));
    const rm = r * lerp(0.92, 1.03, rng());
    mid.push(new THREE.Vector3(ca * rm + midDrift.x, midY, sa * rm + midDrift.y));
    const rs = r * taper * lerp(0.85, 1.05, rng());
    shoulder.push(
      new THREE.Vector3(ca * rs + midDrift.x * 1.6, shoulderY + (rng() - 0.5) * o.height * 0.08, sa * rs + midDrift.y * 1.6),
    );
  }
  const tipLen = o.height * lerp(0.18, 0.42, rng());
  const apex = new THREE.Vector3(
    midDrift.x * 2 + (rng() - 0.5) * o.radius * 0.5,
    shoulderY + tipLen,
    midDrift.y * 2 + (rng() - 0.5) * o.radius * 0.5,
  );
  // Some shards get a chisel tip (two apex points) for irregularity.
  const chisel = rng() < 0.35;
  const apex2 = apex.clone().add(new THREE.Vector3((rng() - 0.5) * o.radius * 0.7, -tipLen * 0.25, (rng() - 0.5) * o.radius * 0.7));

  // Transform: tilt around a horizontal axis, yaw, offset within the cluster footprint.
  const m = new THREE.Matrix4();
  const tiltAxis = new THREE.Vector3(Math.cos(o.tiltAzimuth), 0, Math.sin(o.tiltAzimuth));
  m.makeRotationAxis(tiltAxis, o.tilt);
  m.premultiply(new THREE.Matrix4().makeRotationY(o.yaw));
  m.premultiply(new THREE.Matrix4().makeTranslation(o.offset.x, 0, o.offset.y));
  const all = [...base, ...mid, ...shoulder, apex, apex2];
  all.forEach((v) => v.applyMatrix4(m));
  const center = new THREE.Vector3(0, o.height * 0.45, 0).applyMatrix4(m);

  const axisO = new THREE.Vector3(0, 0, 0).applyMatrix4(m);
  const axisD = new THREE.Vector3(0, 1, 0).transformDirection(m);
  const tri = (a: THREE.Vector3, bb: THREE.Vector3, c: THREE.Vector3, hide: [number, number, number] = [0, 0, 0]) =>
    pushTri(b, a, bb, c, center, hide, axisO, axisD);
  const ring = (lo: THREE.Vector3[], hi: THREE.Vector3[]) => {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      // The quad lo_i, lo_j, hi_j, hi_i is split along lo_i–hi_j; that
      // diagonal is hidden by offsetting the barycentric of the opposite vertex.
      tri(lo[i], lo[j], hi[j], [0, 1, 0]);
      tri(lo[i], hi[j], hi[i], [0, 0, 1]);
    }
  };
  ring(base, mid);
  ring(mid, shoulder);
  if (!chisel) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      tri(shoulder[i], shoulder[j], apex);
    }
  } else {
    // Split the tip between two apex points along the ring.
    const half = Math.floor(sides / 2);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const top = i < half ? apex : apex2;
      tri(shoulder[i], shoulder[j], top);
    }
    tri(shoulder[half], apex2, apex);
    tri(shoulder[0], apex, apex2);
  }
}

function toGeometry(b: Builder): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
  g.setAttribute('aBary', new THREE.Float32BufferAttribute(b.bary, 3));
  g.setAttribute('aShardCenter', new THREE.Float32BufferAttribute(b.center, 3));
  g.computeBoundingSphere();
  return g;
}

/** A cluster of shards radiating from a shared base, like a geode fragment. */
export function createCrystalCluster(rng: Rng, shardCount: number): THREE.BufferGeometry {
  const b = newBuilder();
  const dominant = rng() * Math.PI * 2;
  for (let i = 0; i < shardCount; i++) {
    const primary = i === 0;
    const h = primary ? lerp(2.1, 2.9, rng()) : lerp(0.6, 2.1, Math.pow(rng(), 1.3));
    const r = primary ? lerp(0.5, 0.7, rng()) : lerp(0.22, 0.5, rng()) * (0.65 + h * 0.18);
    const ring = primary ? rng() * 0.15 : lerp(0.3, 1.0, rng());
    const ang = rng() * Math.PI * 2;
    addShard(b, rng, {
      height: h,
      radius: r,
      tilt: primary ? rng() * 0.18 : lerp(0.12, 0.75, rng()),
      tiltAzimuth: primary ? dominant : ang + (rng() - 0.5) * 0.6,
      yaw: rng() * Math.PI * 2,
      offset: new THREE.Vector2(Math.cos(ang) * ring, Math.sin(ang) * ring),
    });
  }
  return toGeometry(b);
}

/** A single blade-like shard used for scattered debris on the valley floor. */
export function createLoneShard(rng: Rng): THREE.BufferGeometry {
  const b = newBuilder();
  addShard(b, rng, {
    height: lerp(1.4, 2.2, rng()),
    radius: lerp(0.25, 0.4, rng()),
    tilt: lerp(0.1, 0.5, rng()),
    tiltAzimuth: rng() * Math.PI * 2,
    yaw: rng() * Math.PI * 2,
    offset: new THREE.Vector2(),
  });
  // a couple of tiny satellite chips
  for (let i = 0; i < 2; i++) {
    const a = rng() * Math.PI * 2;
    addShard(b, rng, {
      height: lerp(0.4, 0.8, rng()),
      radius: lerp(0.1, 0.18, rng()),
      tilt: lerp(0.4, 1.0, rng()),
      tiltAzimuth: a,
      yaw: rng() * Math.PI * 2,
      offset: new THREE.Vector2(Math.cos(a) * 0.45, Math.sin(a) * 0.45),
    });
  }
  return toGeometry(b);
}

/** Fragmented volcanic rock: jittered icosphere, sliced by fracture planes. */
export function createRock(rng: Rng): THREE.BufferGeometry {
  let ico: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 1);
  ico.deleteAttribute('normal');
  ico.deleteAttribute('uv');
  ico = mergeVertices(ico);
  const p = ico.getAttribute('position') as THREE.BufferAttribute;
  const planes: { n: THREE.Vector3; d: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const n = new THREE.Vector3(rng() - 0.5, rng() * 0.8 + 0.2, rng() - 0.5).normalize();
    planes.push({ n, d: lerp(0.35, 0.7, rng()) });
  }
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(lerp(0.78, 1.2, rng()));
    v.y *= 0.62;
    for (const pl of planes) {
      const k = v.dot(pl.n);
      if (k > pl.d) v.addScaledVector(pl.n, pl.d - k);
    }
    p.setXYZ(i, v.x, v.y + 0.18, v.z);
  }
  const flat = ico.toNonIndexed();
  const fp = flat.getAttribute('position') as THREE.BufferAttribute;
  const b = newBuilder();
  const center = new THREE.Vector3(0, 0.2, 0);
  const zero = new THREE.Vector3();
  for (let i = 0; i < fp.count; i += 3) {
    _a.fromBufferAttribute(fp, i);
    _b.fromBufferAttribute(fp, i + 1);
    _c.fromBufferAttribute(fp, i + 2);
    // a rock is roughly convex around its centre: use a zero-length axis = point reference
    pushTri(b, _a.clone(), _b.clone(), _c.clone(), center, [0, 0, 0], center, zero);
  }
  return toGeometry(b);
}

/**
 * Area-weighted surface sampler over a geometry's triangles; returns local
 * positions used as the "home" of crystal ember particles.
 */
export function createSurfaceSampler(geo: THREE.BufferGeometry) {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const triCount = pos.count / 3;
  const cdf = new Float32Array(triCount);
  let total = 0;
  for (let t = 0; t < triCount; t++) {
    _a.fromBufferAttribute(pos, t * 3);
    _b.fromBufferAttribute(pos, t * 3 + 1);
    _c.fromBufferAttribute(pos, t * 3 + 2);
    _e1.subVectors(_b, _a);
    _e2.subVectors(_c, _a);
    // ignore buried area below the ground line
    const buried = Math.max(_a.y, _b.y, _c.y) < -0.1 ? 0.15 : 1;
    total += _e1.cross(_e2).length() * 0.5 * buried;
    cdf[t] = total;
  }
  return (rng: Rng, out: THREE.Vector3) => {
    const r = rng() * total;
    let lo = 0;
    let hi = triCount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    let u = rng();
    let v = rng();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    _a.fromBufferAttribute(pos, lo * 3);
    _b.fromBufferAttribute(pos, lo * 3 + 1);
    _c.fromBufferAttribute(pos, lo * 3 + 2);
    out.copy(_a).addScaledVector(_e1.subVectors(_b, _a), u).addScaledVector(_e2.subVectors(_c, _a), v);
    return out;
  };
}
