// THE ARCHIVE, as built: five leaning stone shells, one for each year, each a faceted wall of niches,
// standing inside a drum under one slab of roof. The drum is a frame of stone filled with sheets of stone cut thin enough
// to let the day through; the roof is cut by one curved slot above each wall.
// Pure numbers (no three.js) so the light bake in art/archive can import this file as it is.
// Metres, y up. Angles in degrees, measured from +x towards +z.

export const PW = 12, PH = 7.5;          // a panel (one work), 16:10
export const GAP = 0.16;                 // bronze lining between panel and stone
export const PITCH = 10.3;                // row to row, along the wall's slope
export const PLINTH = 6.4;               // plain stone under the first row
export const PARAPET = 3.4;              // plain stone over the last row
export const DEPTH = 1.6;                // how deep a niche is
export const SLAB_T = 0.36;              // thickness of a panel
export const SLAB_IN = 0.3;              // how far its face sits behind the wall face
export const OW = PW + GAP * 2, OH = PH + GAP * 2;   // a niche opening

// The light. Colours are radiance: what a white wall would show under each.
export const SUN_AZ = 250, SUN_EL = 60;
export const SUN_COL = [8.6, 6.9, 4.9], SKY_HOR = [2.1, 1.72, 1.3], SKY_ZEN = [0.95, 0.86, 0.78];
export const STONE = [0.60, 0.515, 0.42], FLOOR = [0.50, 0.435, 0.36];

export const PIER = 1.05;                 // least stone left between a niche and the edge of its facet
export interface ShellSpec { year: number; cx: number; cz: number; R: number; lean: number; T: number; a0: number; cols: number; rows: number }
export interface Shell extends ShellSpec { id: number; a1: number; da: number; slant: number; H: number; tanL: number; cells: number; first: number }
export interface Cell {
  id: number; shell: number; col: number; row: number;
  /** centre of the opening on the wall face, and the wall's own axes there (right, up the slope, out into the court) */
  o: [number, number, number]; t: [number, number, number]; s: [number, number, number]; n: [number, number, number];
}

const RAD = Math.PI / 180;

// The plan: shells alternate sides and step outwards and upwards, so every gap shows a taller wall behind.
// Each shell is as long as its columns need: a facet is just wide enough for a panel at its top row.
export const SPECS: ShellSpec[] = [
  { year: 2022, cx: 4, cz: 2, R: 42, lean: 7, T: 2.6, a0: 96, cols: 4, rows: 2 },
  { year: 2023, cx: -4, cz: 0, R: 62, lean: 6.5, T: 3, a0: 0, cols: 5, rows: 3 },
  { year: 2024, cx: 6, cz: 4, R: 92, lean: 6, T: 3.4, a0: 187, cols: 6, rows: 4 },
  { year: 2025, cx: -8, cz: 6, R: 124, lean: 5.5, T: 3.8, a0: 303, cols: 7, rows: 5 },
  { year: 2026, cx: 0, cz: 10, R: 170, lean: 5, T: 4.6, a0: 241.5, cols: 10, rows: 8 },
];

export const SHELLS: Shell[] = [];
export const CELLS: Cell[] = [];
{
  let first = 0;
  SPECS.forEach((sp, id) => {
    const slant = PLINTH + (sp.rows - 1) * PITCH + OH + PARAPET, top = slant - PARAPET;
    // half angle h of a facet: (R cos h - top sin L) tan h = OW / 2 + PIER
    let h = 0.05;
    for (let i = 0; i < 30; i++) h = Math.atan((OW / 2 + PIER) / (sp.R * Math.cos(h) - top * Math.sin(sp.lean * RAD)));
    const da = 2 * h / RAD;
    const sh: Shell = { ...sp, id, a1: sp.a0 + da * sp.cols, da, slant, H: slant * Math.cos(sp.lean * RAD), tanL: Math.tan(sp.lean * RAD), cells: sp.cols * sp.rows, first };
    SHELLS.push(sh);
    for (let col = 0; col < sp.cols; col++) for (let row = 0; row < sp.rows; row++) {
      const f = facet(sh, col), sig = PLINTH + row * PITCH + OH / 2;
      CELLS.push({ id: first + col * sp.rows + row, shell: id, col, row, o: add(f.m, mul(f.s, sig)), t: f.t, s: f.s, n: f.n });
    }
    first += sh.cells;
  });
}

// ------------------------------------------------------------------ the hall round the walls
export const DRUM = { cx: 0, cz: -44, R: 185 };
export const ROOF_Y = 120, ROOF_T = 7;
/** A cut through the roof: part of a ring round a centre. Angles in degrees. */
export interface Slot { cx: number; cz: number; r0: number; r1: number; a0: number; a1: number }
// one curved slot above each wall, just in front of its face
export const SLOTS: Slot[] = SHELLS.map((sh) => {
  const top = sh.R - sh.tanL * sh.H, w = 4 + sh.R * 0.03;
  return { cx: sh.cx, cz: sh.cz, r0: top - 2.5 - w, r1: top - 2.5, a0: sh.a0, a1: sh.a1 };
});
// the drum's frame: bays of 5 degrees, three sheets to a bay, courses 8 m high over a plinth of solid stone
export const SHEET = { bay: 5, per: 3, course: 8, bar: 0.42, rail: 0.34, plinth: 8 };
// what a sheet gives off (radiance) where it faces the sun and where it faces away, and the colour the stone gives the light
export const GLOW = { toward: 2.0, away: 0.5, tint: [0.93, 0.78, 0.59] as [number, number, number] };
/** How strongly a sheet of the drum glows, from which way its outside faces (unit, in plan) and its height. */
export function glowAt(ox: number, oz: number, sunX: number, sunZ: number, y: number): number {
  if (y < SHEET.plinth) return 0;
  const l = Math.hypot(sunX, sunZ) || 1, k = Math.min(1, Math.max(0, 0.5 + 0.5 * (ox * sunX + oz * sunZ) / l));
  return GLOW.away + (GLOW.toward - GLOW.away) * Math.pow(k, 2.4);
}

/** Which cut of the roof is over a point of the plan: 0..4 a wall's slot, -1 solid roof. */
export function holeAt(x: number, z: number): number {
  for (let i = 0; i < SLOTS.length; i++) {
    const s = SLOTS[i], px = x - s.cx, pz = z - s.cz, r = Math.hypot(px, pz);
    if (r < s.r0 || r > s.r1) continue;
    let a = Math.atan2(pz, px) / RAD;
    while (a < s.a0 - 30) a += 360;
    while (a >= s.a0 + 330) a -= 360;
    if (a >= s.a0 && a <= s.a1) return i;
  }
  return -1;
}

type V3 = [number, number, number];
function add(a: V3, b: V3): V3 { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function mul(a: V3, k: number): V3 { return [a[0] * k, a[1] * k, a[2] * k]; }

/** One flat face of a shell: the middle of its foot, its axes, and its half width at any height up the slope. */
export function facet(sh: Shell, col: number, outer = false) {
  const th = (sh.a0 + (col + 0.5) * sh.da) * RAD, L = sh.lean * RAD, half = sh.da * RAD / 2;
  const e: V3 = [Math.cos(th), 0, Math.sin(th)];
  const rho = (sh.R + (outer ? sh.T : 0)) * Math.cos(half);
  const m: V3 = [sh.cx + e[0] * rho, 0, sh.cz + e[2] * rho];
  const t: V3 = [-e[2], 0, e[0]];
  const s: V3 = [-e[0] * Math.sin(L), Math.cos(L), -e[2] * Math.sin(L)];
  const n: V3 = [-e[0] * Math.cos(L), -Math.sin(L), -e[2] * Math.cos(L)];
  const hw = (sig: number) => (rho - sig * Math.sin(L)) * Math.tan(half);
  return { m, t, s, n, hw, e };
}

// ------------------------------------------------------------------ the mesh
// kind: 0 wall face (court side), 1 back of a shell, 2 top and ends, 3 niche reveal (bronze), 4 niche back, 5 floor,
//       6 the drum, 7 the underside of the roof, 8 the sides of a cut through the roof
export interface Mesh {
  position: Float32Array; normal: Float32Array;
  /** x, y on the surface in metres (for joints and grain), kind, shell id */
  local: Float32Array;
  /** inside a niche: where the point is, measured from the opening's centre (right, up, depth) */
  recess: Float32Array;
  index: Uint32Array;
  /** where and which way to gather light for each vertex (niche vertices borrow the wall face in front of them) */
  giP: Float32Array; giN: Float32Array;
  /** the regular grids, for the light bake: first vertex and counts */
  floor: { base: number; nx: number; nz: number; x0: number; z0: number; step: number };
  drum: { base: number; seg: number; rows: number };
  roof: { base: number; seg: number; rings: number };
}

export function build(): Mesh {
  const P: number[] = [], N: number[] = [], Lc: number[] = [], Rc: number[] = [], I: number[] = [], GP: number[] = [], GN: number[] = [];
  const vert = (p: V3, n: V3, lx: number, ly: number, kind: number, shell: number, rec: V3 = [0, 0, 0], gp: V3 = p, gn: V3 = n) => {
    P.push(...p); N.push(...n); Lc.push(lx, ly, kind, shell); Rc.push(...rec); GP.push(...gp); GN.push(...gn);
    return P.length / 3 - 1;
  };
  /** A flat patch on a facet between slope heights y0..y1 and edges x0(y)..x1(y), cut into rows no taller than `step`. */
  const patch = (f: ReturnType<typeof facet>, n: V3, x0: (y: number) => number, x1: (y: number) => number, y0: number, y1: number, kind: number, shell: number, lxOff: number, flip: boolean, step = 5) => {
    const rows = Math.max(1, Math.ceil((y1 - y0) / step));
    const cuts = Math.max(1, Math.ceil(Math.abs(x1(y0) - x0(y0)) / 7));
    const ids: number[][] = [];
    for (let r = 0; r <= rows; r++) {
      const y = y0 + (y1 - y0) * r / rows, row: number[] = [];
      for (let c = 0; c <= cuts; c++) {
        const x = x0(y) + (x1(y) - x0(y)) * c / cuts;
        row.push(vert(add(add(f.m, mul(f.t, x)), mul(f.s, y)), n, x + lxOff, y, kind, shell));
      }
      ids.push(row);
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cuts; c++) {
      const a = ids[r][c], b = ids[r][c + 1], d = ids[r + 1][c], e = ids[r + 1][c + 1];
      if (flip) I.push(a, d, b, b, d, e); else I.push(a, b, d, b, e, d);
    }
  };
  const quad = (a: V3, b: V3, c: V3, d: V3, n: V3, kind: number, shell: number, la: [number, number], lb: [number, number], lc: [number, number], ld: [number, number],
    rec?: [V3, V3, V3, V3], gp?: [V3, V3, V3, V3], gn?: V3) => {
    const i0 = vert(a, n, la[0], la[1], kind, shell, rec?.[0], gp?.[0], gn ?? n), i1 = vert(b, n, lb[0], lb[1], kind, shell, rec?.[1], gp?.[1], gn ?? n);
    const i2 = vert(c, n, lc[0], lc[1], kind, shell, rec?.[2], gp?.[2], gn ?? n), i3 = vert(d, n, ld[0], ld[1], kind, shell, rec?.[3], gp?.[3], gn ?? n);
    I.push(i0, i1, i2, i0, i2, i3);
  };

  for (const sh of SHELLS) {
    const arcAt = (col: number) => col * sh.da * RAD * sh.R;             // metres along the wall, so joints run on round the curve
    for (let col = 0; col < sh.cols; col++) {
      const f = facet(sh, col), lx = arcAt(col + 0.5);
      const L = (y: number) => -f.hw(y), Rr = (y: number) => f.hw(y), ol = () => -OW / 2, or = () => OW / 2;
      // court side: plinth, then per row a left and right pier and the band above
      patch(f, f.n, L, Rr, 0, PLINTH, 0, sh.id, lx, false);
      for (let row = 0; row < sh.rows; row++) {
        const y0 = PLINTH + row * PITCH, y1 = y0 + OH, y2 = row === sh.rows - 1 ? sh.slant : y0 + PITCH;
        patch(f, f.n, L, ol, y0, y1, 0, sh.id, lx, false);
        patch(f, f.n, or, Rr, y0, y1, 0, sh.id, lx, false);
        patch(f, f.n, L, Rr, y1, y2, 0, sh.id, lx, false);
        // the niche: four bronze reveals and a back
        const c = add(f.m, mul(f.s, y0 + OH / 2));
        const at = (x: number, y: number, d: number): V3 => add(add(add(c, mul(f.t, x)), mul(f.s, y)), mul(f.n, -d));
        const hx = OW / 2, hy = OH / 2, back = mul(f.n, 1) as V3;
        const face = (x: number, y: number): V3 => at(x, y, 0);
        const side = (x0: number, yA: number, x1: number, yB: number, nn: V3) => quad(
          at(x0, yA, 0), at(x1, yB, 0), at(x1, yB, DEPTH), at(x0, yA, DEPTH), nn, 3, sh.id, [0, 0], [1, 0], [1, 1], [0, 1],
          [[x0, yA, 0], [x1, yB, 0], [x1, yB, DEPTH], [x0, yA, DEPTH]], [face(x0, yA), face(x1, yB), face(x1, yB), face(x0, yA)], f.n);
        side(-hx, hy, -hx, -hy, f.t);                       // left reveal faces right
        side(hx, -hy, hx, hy, mul(f.t, -1));                // right reveal faces left
        side(-hx, -hy, hx, -hy, f.s);                       // sill faces up
        side(hx, hy, -hx, hy, mul(f.s, -1));                // head faces down
        quad(at(-hx, -hy, DEPTH), at(hx, -hy, DEPTH), at(hx, hy, DEPTH), at(-hx, hy, DEPTH), back, 4, sh.id, [-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy],
          [[-hx, -hy, DEPTH], [hx, -hy, DEPTH], [hx, hy, DEPTH], [-hx, hy, DEPTH]], [face(-hx, -hy), face(hx, -hy), face(hx, hy), face(-hx, hy)], f.n);
      }
      // the back of the shell, and its top
      const g = facet(sh, col, true), gn = mul(g.n, -1);
      patch(g, gn, (y) => -g.hw(y), (y) => g.hw(y), 0, sh.slant, 1, sh.id, lx, true, 6);
      const top = (ff: typeof f, x: number): V3 => add(add(ff.m, mul(ff.t, x * ff.hw(sh.slant))), mul(ff.s, sh.slant));
      quad(top(f, -1), top(f, 1), top(g, 1), top(g, -1), [0, 1, 0], 2, sh.id, [lx - 6, 0], [lx + 6, 0], [lx + 6, sh.T], [lx - 6, sh.T]);
    }
    // the two cut ends
    for (const end of [0, 1]) {
      const col = end ? sh.cols - 1 : 0, f = facet(sh, col), g = facet(sh, col, true), sgn = end ? 1 : -1;
      const n = mul(f.t, sgn), steps = Math.ceil(sh.slant / 6);
      for (let r = 0; r < steps; r++) {
        const y0 = sh.slant * r / steps, y1 = sh.slant * (r + 1) / steps;
        const pt = (ff: typeof f, y: number): V3 => add(add(ff.m, mul(ff.t, sgn * ff.hw(y))), mul(ff.s, y));
        const a = pt(f, y0), b = pt(g, y0), c = pt(g, y1), d = pt(f, y1);
        if (end) quad(a, b, c, d, n, 2, sh.id, [0, y0], [sh.T, y0], [sh.T, y1], [0, y1]); else quad(b, a, d, c, n, 2, sh.id, [sh.T, y0], [0, y0], [0, y1], [sh.T, y1]);
      }
    }
  }

  // the floor of the drum
  const X0 = -190, Z0 = -235, STEP = 5, nx = 76, nz = 77, up: V3 = [0, 1, 0], floorBase = P.length / 3;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = X0 + i * STEP, z = Z0 + j * STEP; vert([x, 0, z], up, x, z, 5, -1); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = floorBase + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; I.push(a, c, b, b, c, d); }

  // the drum: one face, seen from inside
  const SEG = 144, ROWS = 15, drumBase = P.length / 3;
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= SEG; i++) {
    const a = i / SEG * Math.PI * 2, y = j / ROWS * ROOF_Y, c = Math.cos(a), sn = Math.sin(a);
    vert([DRUM.cx + c * DRUM.R, y, DRUM.cz + sn * DRUM.R], [-c, 0, -sn], a * DRUM.R, y, 6, -1);
  }
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < SEG; i++) { const a = drumBase + j * (SEG + 1) + i, b = a + 1, d = a + SEG + 1, e = d + 1; I.push(a, b, d, b, e, d); }

  // the underside of the roof (its cuts are opened by the shader, which knows them exactly)
  const RINGS = 24, roofBase = P.length / 3, down: V3 = [0, -1, 0];
  for (let k = 0; k <= RINGS; k++) for (let i = 0; i <= SEG; i++) {
    const a = i / SEG * Math.PI * 2, r = k / RINGS * DRUM.R, x = DRUM.cx + Math.cos(a) * r, z = DRUM.cz + Math.sin(a) * r;
    vert([x, ROOF_Y, z], down, x, z, 7, -1);
  }
  for (let k = 0; k < RINGS; k++) for (let i = 0; i < SEG; i++) { const a = roofBase + k * (SEG + 1) + i, b = a + SEG + 1, d = a + 1, e = b + 1; I.push(a, b, d, b, e, d); }

  // the sides of every cut, through the thickness of the slab
  const side = (p0: V3, p1: V3, n: V3, l0: number, l1: number) => {
    const a: V3 = [p0[0], ROOF_Y, p0[2]], b: V3 = [p1[0], ROOF_Y, p1[2]], c: V3 = [p1[0], ROOF_Y + ROOF_T, p1[2]], d: V3 = [p0[0], ROOF_Y + ROOF_T, p0[2]];
    // counter-clockwise as seen from the side the normal points to
    const ux = b[0] - a[0], uz = b[2] - a[2], facing = -uz * n[0] + ux * n[2];     // (u x up) . n
    if (facing > 0) quad(a, b, c, d, n, 8, -1, [l0, 0], [l1, 0], [l1, ROOF_T], [l0, ROOF_T]);
    else quad(b, a, d, c, n, 8, -1, [l1, 0], [l0, 0], [l0, ROOF_T], [l1, ROOF_T]);
  };
  const cut = (cx: number, cz: number, r0: number, r1: number, a0: number, a1: number) => {
    const steps = Math.max(1, Math.ceil((a1 - a0) / 2.5));
    const at = (r: number, a: number): V3 => [cx + Math.cos(a * RAD) * r, 0, cz + Math.sin(a * RAD) * r];
    for (let i = 0; i < steps; i++) {
      const u0 = a0 + (a1 - a0) * i / steps, u1 = a0 + (a1 - a0) * (i + 1) / steps, um = (u0 + u1) / 2 * RAD;
      side(at(r0, u0), at(r0, u1), [Math.cos(um), 0, Math.sin(um)], u0 * RAD * r0, u1 * RAD * r0);        // inner edge looks outwards
      side(at(r1, u0), at(r1, u1), [-Math.cos(um), 0, -Math.sin(um)], u0 * RAD * r1, u1 * RAD * r1);      // outer edge looks back in
    }
    side(at(r0, a0), at(r1, a0), [-Math.sin(a0 * RAD), 0, Math.cos(a0 * RAD)], 0, r1 - r0);
    side(at(r0, a1), at(r1, a1), [Math.sin(a1 * RAD), 0, -Math.cos(a1 * RAD)], 0, r1 - r0);
  };
  for (const sl of SLOTS) cut(sl.cx, sl.cz, sl.r0, sl.r1, sl.a0, sl.a1);

  return { position: new Float32Array(P), normal: new Float32Array(N), local: new Float32Array(Lc), recess: new Float32Array(Rc), index: new Uint32Array(I), giP: new Float32Array(GP), giN: new Float32Array(GN),
    floor: { base: floorBase, nx, nz, x0: X0, z0: Z0, step: STEP }, drum: { base: drumBase, seg: SEG, rows: ROWS }, roof: { base: roofBase, seg: SEG, rings: RINGS } };
}

// ------------------------------------------------------------------ rays, for the light bake and for picking
export interface Hit { shell: number; outer: boolean; floor: boolean; y: number; /** 0 a wall, 1 floor, 2 roof, 3 drum, 4 the side of a cut */ kind?: number }
/** Nearest hit of a ray with the shells (as smooth cones), the floor, the drum and the roof. Returns distance, or Infinity where it leaves through a cut. */
export function trace(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, tMin = 0.6, hit?: Hit): number {
  let best = Infinity;
  if (dy < -1e-6) { const t = -oy / dy; if (t > tMin) { best = t; if (hit) { hit.shell = -1; hit.outer = false; hit.floor = true; hit.y = 0; hit.kind = 1; } } }
  if (dy > 1e-6 && oy < ROOF_Y) {
    const t = (ROOF_Y - oy) / dy;
    if (t > tMin) {
      const h = holeAt(ox + dx * t, oz + dz * t);
      if (h < 0) { best = t; if (hit) { hit.shell = -1; hit.outer = false; hit.floor = false; hit.y = ROOF_Y; hit.kind = 2; } }
      else {
        // through a cut: it has to clear the thickness of the slab as well
        const t2 = (ROOF_Y + ROOF_T - oy) / dy;
        if (holeAt(ox + dx * t2, oz + dz * t2) !== h) { best = (t + t2) / 2; if (hit) { hit.shell = -1; hit.outer = false; hit.floor = false; hit.y = ROOF_Y + ROOF_T / 2; hit.kind = 4; } }
      }
    }
  }
  {
    const px = ox - DRUM.cx, pz = oz - DRUM.cz, a = dx * dx + dz * dz, b = 2 * (px * dx + pz * dz), c = px * px + pz * pz - DRUM.R * DRUM.R;
    if (a > 1e-9) {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const t = (-b + Math.sqrt(disc)) / (2 * a), y = oy + dy * t;
        if (t > tMin && t < best && y >= 0 && y <= ROOF_Y) { best = t; if (hit) { hit.shell = -1; hit.outer = false; hit.floor = false; hit.y = y; hit.kind = 3; } }
      }
    }
  }
  for (const sh of SHELLS) {
    for (let outer = 0; outer < 2; outer++) {
      // |p.xz - c|^2 = (R - k y)^2
      const R = sh.R + (outer ? sh.T : 0), k = sh.tanL;
      const px = ox - sh.cx, pz = oz - sh.cz, q = R - k * oy;
      const a = dx * dx + dz * dz - k * k * dy * dy, b = 2 * (px * dx + pz * dz + q * k * dy), c = px * px + pz * pz - q * q;
      let disc = b * b - 4 * a * c;
      if (disc < 0 || Math.abs(a) < 1e-9) continue;
      disc = Math.sqrt(disc);
      for (const sg of [-1, 1]) {
        const t = (-b + sg * disc) / (2 * a);
        if (t <= tMin || t >= best) continue;
        const y = oy + dy * t;
        if (y < 0 || y > sh.H) continue;
        let ang = Math.atan2(pz + dz * t, px + dx * t) / RAD;
        while (ang < sh.a0) ang += 360;
        while (ang > sh.a0 + 360) ang -= 360;
        if (ang > sh.a1) continue;
        best = t;
        if (hit) { hit.shell = sh.id; hit.outer = !!outer; hit.floor = false; hit.y = y; hit.kind = 0; }
      }
    }
  }
  return best;
}
