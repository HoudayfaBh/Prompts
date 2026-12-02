import * as THREE from 'three';

/**
 * A triangular glass bar with rounded long edges and quarter-round bevels on both ends.
 * Its axis is Y. The body is built with zero length: `aEnd` (-1 / +1) tells the vertex
 * shader which end a vertex belongs to, so the same mesh can be a short hero prism or a
 * tall column without stretching its bevels (position.y += aEnd * uHalf).
 * `aCap` is 1 on the two flat end faces, which the portal uses as a window.
 */
export function prismGeometry(side = 1, cornerR = 0.075, bevelR = 0.06, arc = 10, rings = 7) {
  const rIn = side / (2 * Math.sqrt(3)); // inradius of the triangle
  const corners = [0, 1, 2].map((k) => (Math.PI / 2) + (k * 2 * Math.PI) / 3); // vertex angles in the XZ plane
  // One ring: points of the rounded triangle offset inwards by `inset`.
  const ring = (inset: number) => {
    const pts: { x: number; z: number; nx: number; nz: number }[] = [];
    const r = Math.max(cornerR - inset, 0);
    for (const a of corners) {
      const cx = Math.cos(a) * 2 * (rIn - cornerR), cz = Math.sin(a) * 2 * (rIn - cornerR); // inner triangle vertex (circumradius = 2 * inradius)
      for (let i = 0; i <= arc; i++) {
        const t = a - Math.PI / 3 + ((2 * Math.PI) / 3) * (i / arc);
        const nx = Math.cos(t), nz = Math.sin(t);
        pts.push({ x: cx + nx * r, z: cz + nz * r, nx, nz });
      }
    }
    return pts;
  };

  const pos: number[] = [], nor: number[] = [], end: number[] = [], cap: number[] = [];
  const idx: number[] = [];
  const add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, e: number, c: number) => {
    pos.push(x, y, z); nor.push(nx, ny, nz); end.push(e); cap.push(c);
    return pos.length / 3 - 1;
  };

  // Rings from the bottom end to the top end.
  const stack: number[][] = [];
  const build = (e: number, phi: number) => {
    const inset = bevelR * (1 - Math.cos(phi));
    const y = e * bevelR * Math.sin(phi);
    return ring(inset).map((p) => add(p.x, y, p.z, p.nx * Math.cos(phi), e * Math.sin(phi), p.nz * Math.cos(phi), e, 0));
  };
  for (let j = rings; j >= 0; j--) stack.push(build(-1, (j / rings) * (Math.PI / 2)));
  for (let j = 0; j <= rings; j++) stack.push(build(1, (j / rings) * (Math.PI / 2)));
  const n = stack[0].length;
  for (let s = 0; s < stack.length - 1; s++) {
    const A = stack[s], B = stack[s + 1];
    for (let i = 0; i < n; i++) {
      const i2 = (i + 1) % n;
      idx.push(A[i], B[i], B[i2], A[i], B[i2], A[i2]);
    }
  }
  // Flat end faces (separate vertices so aCap is exactly 1 on them).
  for (const e of [-1, 1]) {
    const pts = ring(bevelR);
    const y = e * bevelR;
    const c = add(0, y, 0, 0, e, 0, e, 1);
    const ids = pts.map((p) => add(p.x, y, p.z, 0, e, 0, e, 1));
    for (let i = 0; i < ids.length; i++) idx.push(c, ids[i], ids[(i + 1) % ids.length]);
  }

  // Wind every triangle outwards (front faces are the ones we shade).
  const P = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1] + end[i] * 1, pos[i * 3 + 2]);
  const N = (i: number) => new THREE.Vector3(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]);
  for (let t = 0; t < idx.length; t += 3) {
    const a = P(idx[t]), b = P(idx[t + 1]), c = P(idx[t + 2]);
    const f = b.clone().sub(a).cross(c.clone().sub(a));
    const avg = N(idx[t]).add(N(idx[t + 1])).add(N(idx[t + 2]));
    if (f.dot(avg) < 0) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aEnd', new THREE.Float32BufferAttribute(end, 1));
  g.setAttribute('aCap', new THREE.Float32BufferAttribute(cap, 1));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
  return { geometry: g, inradius: rIn, bevel: bevelR };
}

/** Small seeded random, so the shards land the same way on every visit. */
export const rng = (seed: number) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/**
 * A plane of width w and height h cut into triangles on a jittered grid. Every triangle
 * carries its own centroid, four random numbers and barycentric corners, so the vertex
 * shader can move it on its own and the fragment shader can draw its rim.
 */
export function shardGeometry(w: number, h: number, nx: number, ny: number, seed = 7) {
  const r = rng(seed);
  const grid: THREE.Vector2[][] = [];
  for (let j = 0; j <= ny; j++) {
    grid.push([]);
    for (let i = 0; i <= nx; i++) {
      const jx = i > 0 && i < nx ? (r() - 0.5) * 0.7 : 0;
      const jy = j > 0 && j < ny ? (r() - 0.5) * 0.7 : 0;
      grid[j].push(new THREE.Vector2(((i + jx) / nx - 0.5) * w, ((j + jy) / ny - 0.5) * h));
    }
  }
  const pos: number[] = [], uv: number[] = [], cen: number[] = [], rnd: number[] = [], bar: number[] = [];
  const tri = (a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2) => {
    const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3;
    const q = [r(), r(), r(), r()];
    [a, b, c].forEach((p, k) => {
      pos.push(p.x, p.y, 0);
      uv.push(p.x / w + 0.5, p.y / h + 0.5);
      cen.push(cx, cy, 0);
      rnd.push(...q);
      bar.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0);
    });
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
    if (r() < 0.5) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(cen, 3));
  g.setAttribute('aR', new THREE.Float32BufferAttribute(rnd, 4));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(bar, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
  return g;
}
