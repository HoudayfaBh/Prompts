// Works out the light of the hall. The day comes in two ways: through the thin stone of the drum, as a glow,
// and through the cuts of the roof, as hard patches of sun and a wash of sky. All of it is then passed from
// stone to stone until it settles, and the result is gathered for every vertex of the stone and every niche.
//   node art/archive/bake.mjs        writes site/public/archive/light.bin (16 bit, sqrt-encoded, 0..MAX)
// What is stored is everything except the direct sun, which the shader adds itself with its shadow map.
import { writeFileSync } from 'node:fs';
import { build, trace, facet, glowAt, SHELLS, CELLS, SLOTS, SHEET, GLOW, DRUM, ROOF_Y, SUN_AZ, SUN_EL, SUN_COL, SKY_HOR, SKY_ZEN, STONE, FLOOR, PLINTH, PARAPET } from '../../site/archive/forms.ts';

const RAD = Math.PI / 180, MAX = 4, NF = 128, BOUNCES = 14, SKY_GAIN = 1.45 * 1.12;
const sun = [Math.cos(SUN_AZ * RAD) * Math.cos(SUN_EL * RAD), Math.sin(SUN_EL * RAD), Math.sin(SUN_AZ * RAD) * Math.cos(SUN_EL * RAD)];
const sky = (dy, i) => { const k = 1 - Math.pow(1 - Math.min(Math.max(dy, 0), 1), 3.2); return (SKY_HOR[i] + (SKY_ZEN[i] - SKY_HOR[i]) * k) * SKY_GAIN; };
const PANEL_L = [0.21, 0.2, 0.19], PANEL_PART = 0.6;       // what a wall of lit pictures gives off, and how much of the wall they cover
const hit = { shell: -1, outer: false, floor: false, y: 0, kind: 0 };
// how much of the drum is sheet rather than frame, and what a sheet lets through on average
const OPEN = (1 - 2 * (SHEET.bar + 0.11) / (2 * Math.PI * DRUM.R * SHEET.bay / 360 / SHEET.per)) * (1 - 2 * SHEET.rail / SHEET.course), MEAN = 0.86;
const t0 = Date.now();
const m = build();

// one fixed fan of directions (cosine weighted), reused everywhere so neighbours agree
const fan = [];
for (let i = 0; i < NF; i++) {
  let b = 0, f = 0.5, k = i; while (k) { b += f * (k & 1); k >>= 1; f *= 0.5; }
  const u = (i + 0.5) / NF, r = Math.sqrt(u), ph = 2 * Math.PI * b;
  fan.push([r * Math.cos(ph), r * Math.sin(ph), Math.sqrt(1 - u)]);
}
const frame = (nx, ny, nz) => {
  let tx = -nz, ty = 0, tz = nx, l = Math.hypot(tx, tz);
  if (l < 1e-4) { tx = 1; tz = 0; l = 1; }
  tx /= l; tz /= l;
  return [tx, ty, tz, ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx];
};

// ------------------------------------------------------------------ the pieces light is passed between
// the floor's own grid, the drum's, the roof's, and each wall cut into patches some 5 m high
const F = m.floor, D = m.drum, R = m.roof;
const nFloor = (F.nx + 1) * (F.nz + 1), nDrum = (D.seg + 1) * (D.rows + 1), nRoof = (R.seg + 1) * (R.rings + 1);
const shellBase = [], shellBins = [];
let nE = nFloor + nDrum + nRoof;
for (const sh of SHELLS) { const nb = Math.ceil(sh.slant / 5); shellBase.push(nE); shellBins.push(nb); nE += sh.cols * nb * 2; }
const eP = new Float32Array(nE * 3), eN = new Float32Array(nE * 3), eAlb = new Float32Array(nE * 3), eEmit = new Float32Array(nE * 3), eArea = new Float32Array(nE);
const eU = new Float32Array(nE * 3), eV = new Float32Array(nE * 3);     // half the piece, along its two sides
const live = new Uint8Array(nE);
const put = (i, p, n, alb, area, u, v, emit = [0, 0, 0], k = 1) => {
  eP.set(p, i * 3); eN.set(n, i * 3); eAlb.set(alb.map((a) => a * k), i * 3); eEmit.set(emit, i * 3); eArea[i] = area; eU.set(u, i * 3); eV.set(v, i * 3); live[i] = 1;
};
for (let j = 0; j <= F.nz; j++) for (let i = 0; i <= F.nx; i++) {
  const x = F.x0 + i * F.step, z = F.z0 + j * F.step;
  if (Math.hypot(x - DRUM.cx, z - DRUM.cz) > DRUM.R - 0.6) continue;
  put(j * (F.nx + 1) + i, [x, 0, z], [0, 1, 0], FLOOR, F.step * F.step, [F.step / 2, 0, 0], [0, 0, F.step / 2]);
}
{
  const w = 2 * Math.PI * DRUM.R / D.seg, h = ROOF_Y / D.rows;
  for (let j = 0; j <= D.rows; j++) for (let i = 0; i <= D.seg; i++) {
    const a = i / D.seg * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), y = Math.min(Math.max(j * h, 0.6), ROOF_Y - 0.6);
    const g = glowAt(c, s, sun[0], sun[2], y) * OPEN * MEAN;
    put(nFloor + j * (D.seg + 1) + i, [DRUM.cx + c * (DRUM.R - 0.05), y, DRUM.cz + s * (DRUM.R - 0.05)], [-c, 0, -s], STONE, w * h * (j === 0 || j === D.rows ? 0.5 : 1), [-s * w / 2, 0, c * w / 2], [0, Math.min(h / 2, 0.5 + (j === 0 || j === D.rows ? 0 : h)), 0], GLOW.tint.map((t) => t * g), 0.9);
  }
  for (let k = 0; k <= R.rings; k++) for (let i = 0; i <= R.seg; i++) {
    const a = i / R.seg * 2 * Math.PI, r = Math.min(k / R.rings * DRUM.R, DRUM.R - 0.6), dr = DRUM.R / R.rings;
    put(nFloor + nDrum + k * (R.seg + 1) + i, [DRUM.cx + Math.cos(a) * r, ROOF_Y, DRUM.cz + Math.sin(a) * r], [0, -1, 0], STONE, Math.max(r, dr / 4) * (2 * Math.PI / R.seg) * dr, [0, 0, 0], [0, 0, 0], undefined, 0.97);
  }
}
SHELLS.forEach((sh, si) => {
  const nb = shellBins[si], step = sh.slant / nb;
  for (let side = 0; side < 2; side++) for (let col = 0; col < sh.cols; col++) {
    const f = facet(sh, col, side === 1);
    for (let b = 0; b < nb; b++) {
      const sig = (b + 0.5) * step, hw = f.hw(sig);
      const p = [f.m[0] + f.s[0] * sig, f.m[1] + f.s[1] * sig, f.m[2] + f.s[2] * sig], n = side ? f.n.map((v) => -v) : f.n;
      const pictures = !side && sig > PLINTH && sig < sh.slant - PARAPET;
      put(shellBase[si] + side * sh.cols * nb + col * nb + b, p, n, STONE, 2 * hw * step, f.t.map((v) => v * hw), f.s.map((v) => v * step / 2),
        pictures ? PANEL_L.map((v) => v * PANEL_PART) : undefined, pictures ? 1 - PANEL_PART : 1);
    }
  }
});

/** Which piece a ray has just hit. -2 for the side of a cut. */
function pieceAt(qx, qy, qz) {
  const k = hit.kind;
  if (k === 1) {
    const i = Math.min(F.nx, Math.max(0, Math.round((qx - F.x0) / F.step))), j = Math.min(F.nz, Math.max(0, Math.round((qz - F.z0) / F.step)));
    return j * (F.nx + 1) + i;
  }
  if (k === 2 || k === 3) {
    let a = Math.atan2(qz - DRUM.cz, qx - DRUM.cx); if (a < 0) a += 2 * Math.PI;
    const i = Math.round(a / (2 * Math.PI) * D.seg) % D.seg;
    if (k === 3) return nFloor + Math.min(D.rows, Math.max(0, Math.round(qy / ROOF_Y * D.rows))) * (D.seg + 1) + i;
    return nFloor + nDrum + Math.min(R.rings, Math.round(Math.hypot(qx - DRUM.cx, qz - DRUM.cz) / DRUM.R * R.rings)) * (R.seg + 1) + i;
  }
  if (k === 4) return -2;
  const sh = SHELLS[hit.shell], nb = shellBins[hit.shell];
  let ang = Math.atan2(qz - sh.cz, qx - sh.cx) / RAD;
  while (ang < sh.a0) ang += 360;
  while (ang > sh.a0 + 360) ang -= 360;
  const col = Math.min(sh.cols - 1, Math.max(0, Math.floor((ang - sh.a0) / sh.da))), b = Math.min(nb - 1, Math.max(0, Math.floor(qy / sh.H * nb)));
  return shellBase[hit.shell] + (hit.outer ? sh.cols * nb : 0) + col * nb + b;
}

// ------------------------------------------------------------------ the cuts of the roof, as lamps of sky
const lamps = [];
for (const s of SLOTS) {
  const rm = (s.r0 + s.r1) / 2, n = Math.max(2, Math.round((s.a1 - s.a0) * RAD * rm / 5)), w = s.r1 - s.r0;
  for (let i = 0; i < n; i++) for (const k of [0.25, 0.75]) {
    const a = (s.a0 + (s.a1 - s.a0) * (i + 0.5) / n) * RAD, r = s.r0 + w * k;
    lamps.push([s.cx + Math.cos(a) * r, s.cz + Math.sin(a) * r, (s.a1 - s.a0) * RAD * r / n * w / 2]);
  }
}

/** Sky that reaches a point through the cuts. */
function skyAt(px, py, pz, nx, ny, nz, out) {
  out[0] = out[1] = out[2] = 0;
  const ox = px + nx * 0.35, oy = Math.max(py + ny * 0.35, 0.02), oz = pz + nz * 0.35;
  if (oy >= ROOF_Y - 0.4) return;
  for (const l of lamps) {
    let dx = l[0] - ox, dy = ROOF_Y - oy, dz = l[1] - oz; const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
    dx /= d; dy /= d; dz /= d;
    const cr = dx * nx + dy * ny + dz * nz;
    if (cr <= 0.001) continue;
    const w = l[2] * cr * dy / (Math.PI * d2 + l[2]);
    if (w < 2e-6) continue;
    if (trace(ox, oy, oz, dx, dy, dz, 0.5) !== Infinity) continue;
    out[0] += sky(dy, 0) * w; out[1] += sky(dy, 1) * w; out[2] += sky(dy, 2) * w;
  }
}

// ------------------------------------------------------------------ the sun, straight in
const eSun = new Float32Array(nE * 3);
const OFF = [-2 / 3, 0, 2 / 3];
for (let e = 0; e < nE; e++) {
  if (!live[e]) continue;
  const nx = eN[e * 3], ny = eN[e * 3 + 1], nz = eN[e * 3 + 2], ndl = nx * sun[0] + ny * sun[1] + nz * sun[2];
  if (ndl <= 0) continue;
  let seen = 0;
  for (const a of OFF) for (const b of OFF) {
    const x = eP[e * 3] + eU[e * 3] * a + eV[e * 3] * b + nx * 0.3, y = Math.max(eP[e * 3 + 1] + eU[e * 3 + 1] * a + eV[e * 3 + 1] * b + ny * 0.3, 0.02), z = eP[e * 3 + 2] + eU[e * 3 + 2] * a + eV[e * 3 + 2] * b + nz * 0.3;
    if (trace(x, y, z, sun[0], sun[1], sun[2], 0.5) === Infinity) seen++;
  }
  for (let i = 0; i < 3; i++) eSun[e * 3 + i] = SUN_COL[i] * ndl * seen / 9;
}
const lit = [];
for (let e = 0; e < nE; e++) if (eSun[e * 3] > 0.02) lit.push(e);
console.log(`${nE} pieces, ${lit.length} in the sun, ${lamps.length} lamps of sky   ${((Date.now() - t0) / 1000).toFixed(1)} s`);

/** The sun's first bounce: what the sunlit pieces throw on to a point. */
function bounceAt(px, py, pz, nx, ny, nz, out, self = -1) {
  out[0] = out[1] = out[2] = 0;
  const ox = px + nx * 0.35, oy = Math.max(py + ny * 0.35, 0.02), oz = pz + nz * 0.35;
  for (const e of lit) {
    if (e === self) continue;
    const qx = eP[e * 3] + eN[e * 3] * 0.3, qy = Math.max(eP[e * 3 + 1] + eN[e * 3 + 1] * 0.3, 0.02), qz = eP[e * 3 + 2] + eN[e * 3 + 2] * 0.3;
    let dx = qx - ox, dy = qy - oy, dz = qz - oz; const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
    if (d < 0.5) continue;
    dx /= d; dy /= d; dz /= d;
    const cr = dx * nx + dy * ny + dz * nz, cs = -(dx * eN[e * 3] + dy * eN[e * 3 + 1] + dz * eN[e * 3 + 2]);
    if (cr <= 0.001 || cs <= 0.001) continue;
    const w = eArea[e] * cr * cs / (Math.PI * d2 + eArea[e]);
    if (w < 3e-6) continue;
    if (trace(ox, oy, oz, dx, dy, dz, 0.4) < d - 1.2) continue;
    out[0] += eSun[e * 3] * eAlb[e * 3] * w; out[1] += eSun[e * 3 + 1] * eAlb[e * 3 + 1] * w; out[2] += eSun[e * 3 + 2] * eAlb[e * 3 + 2] * w;
  }
}

// ------------------------------------------------------------------ settle
// for every piece: sky and first bounce (exact), and which pieces its fan of rays lands on (for everything after)
const eBase = new Float32Array(nE * 3), eHit = new Int32Array(nE * NF).fill(-1), o = [0, 0, 0], o2 = [0, 0, 0];
for (let e = 0; e < nE; e++) {
  if (!live[e]) continue;
  const px = eP[e * 3], py = eP[e * 3 + 1], pz = eP[e * 3 + 2], nx = eN[e * 3], ny = eN[e * 3 + 1], nz = eN[e * 3 + 2];
  skyAt(px, py, pz, nx, ny, nz, o); bounceAt(px, py, pz, nx, ny, nz, o2, e);
  for (let i = 0; i < 3; i++) eBase[e * 3 + i] = o[i] + o2[i];
  const fr = frame(nx, ny, nz), ox = px + nx * 0.35, oy = Math.min(Math.max(py + ny * 0.35, 0.02), ROOF_Y - 0.3), oz = pz + nz * 0.35;
  for (let k = 0; k < NF; k++) {
    const d = fan[k], dx = fr[0] * d[0] + fr[3] * d[1] + nx * d[2], dy = fr[1] * d[0] + fr[4] * d[1] + ny * d[2], dz = fr[2] * d[0] + fr[5] * d[1] + nz * d[2];
    const t = trace(ox, oy, oz, dx, dy, dz, 0.5, hit);
    if (t !== Infinity) eHit[e * NF + k] = pieceAt(ox + dx * t, oy + dy * t, oz + dz * t);
  }
}
console.log(`sky and first bounce on the pieces   ${((Date.now() - t0) / 1000).toFixed(1)} s`);
// the soft part of the light on each piece (all but the direct sun), and what it gives back
const eD = Float32Array.from(eBase), eL = new Float32Array(nE * 3);
const SIDE_L = STONE.map((v) => v * 1.3);                                    // the bright sides of the cuts
for (let pass = 0; pass < BOUNCES; pass++) {
  for (let i = 0; i < nE * 3; i++) eL[i] = eAlb[i] * eD[i] + eEmit[i];
  let change = 0;
  for (let e = 0; e < nE; e++) {
    if (!live[e]) continue;
    let r = 0, g = 0, b = 0;
    for (let k = 0; k < NF; k++) {
      const h = eHit[e * NF + k];
      if (h >= 0) { r += eL[h * 3]; g += eL[h * 3 + 1]; b += eL[h * 3 + 2]; } else if (h === -2) { r += SIDE_L[0]; g += SIDE_L[1]; b += SIDE_L[2]; }
    }
    const v = eBase[e * 3] + r / NF; change = Math.max(change, Math.abs(v - eD[e * 3]));
    eD[e * 3] = v; eD[e * 3 + 1] = eBase[e * 3 + 1] + g / NF; eD[e * 3 + 2] = eBase[e * 3 + 2] + b / NF;
  }
  console.log(`  pass ${pass + 1}: largest change ${change.toFixed(4)}`);
}
for (let i = 0; i < nE * 3; i++) eL[i] = eAlb[i] * eD[i] + eEmit[i];
{
  const mean = (from, n) => { let s = 0, c = 0; for (let e = from; e < from + n; e++) if (live[e]) { s += eD[e * 3 + 1]; c++; } return (s / c).toFixed(3); };
  console.log(`soft light (green): floor ${mean(0, nFloor)}, drum ${mean(nFloor, nDrum)}, roof ${mean(nFloor + nDrum, nRoof)}, walls ${mean(shellBase[0], nE - shellBase[0])}`);
}

// ------------------------------------------------------------------ gather for the picture
/** Everything but the direct sun, at a point of the stone. */
function gather(px, py, pz, nx, ny, nz, out) {
  const inCut = py > ROOF_Y + 0.01;
  if (inCut) {
    // the side of a cut looks straight at the sky
    let r = 0, g = 0, b = 0;
    const fr = frame(nx, ny, nz), ox = px + nx * 0.2, oy = py, oz = pz + nz * 0.2;
    for (const d of fan) {
      const dx = fr[0] * d[0] + fr[3] * d[1] + nx * d[2], dy = fr[1] * d[0] + fr[4] * d[1] + ny * d[2], dz = fr[2] * d[0] + fr[5] * d[1] + nz * d[2];
      if (dy > 0.05) { r += sky(dy, 0); g += sky(dy, 1); b += sky(dy, 2); } else { r += 0.5; g += 0.44; b += 0.36; }
    }
    out[0] = r / NF * 0.8; out[1] = g / NF * 0.8; out[2] = b / NF * 0.8;
    return;
  }
  skyAt(px, py, pz, nx, ny, nz, o); bounceAt(px, py, pz, nx, ny, nz, o2);
  let r = 0, g = 0, b = 0;
  const fr = frame(nx, ny, nz), ox = px + nx * 0.35, oy = Math.min(Math.max(py + ny * 0.35, 0.02), ROOF_Y - 0.3), oz = pz + nz * 0.35;
  for (const d of fan) {
    const dx = fr[0] * d[0] + fr[3] * d[1] + nx * d[2], dy = fr[1] * d[0] + fr[4] * d[1] + ny * d[2], dz = fr[2] * d[0] + fr[5] * d[1] + nz * d[2];
    const t = trace(ox, oy, oz, dx, dy, dz, 0.5, hit);
    if (t === Infinity) continue;
    const h = pieceAt(ox + dx * t, oy + dy * t, oz + dz * t);
    if (h >= 0) { r += eL[h * 3]; g += eL[h * 3 + 1]; b += eL[h * 3 + 2]; } else { r += SIDE_L[0]; g += SIDE_L[1]; b += SIDE_L[2]; }
  }
  out[0] = o[0] + o2[0] + r / NF; out[1] = o[1] + o2[1] + g / NF; out[2] = o[2] + o2[2] + b / NF;
}

const nv = m.position.length / 3;
const words = new Uint16Array(nv * 3 + CELLS.length * 3), res = [0, 0, 0];
const enc = (v) => Math.round(Math.sqrt(Math.min(Math.max(v, 0), MAX) / MAX) * 65535);
const memo = new Map();
for (let i = 0; i < nv; i++) {
  const k = [m.giP[i * 3], m.giP[i * 3 + 1], m.giP[i * 3 + 2], m.giN[i * 3], m.giN[i * 3 + 1], m.giN[i * 3 + 2]].map((v) => v.toFixed(2)).join();
  let v = memo.get(k);
  if (!v) { gather(m.giP[i * 3], m.giP[i * 3 + 1], m.giP[i * 3 + 2], m.giN[i * 3], m.giN[i * 3 + 1], m.giN[i * 3 + 2], res); v = [res[0], res[1], res[2]]; memo.set(k, v); }
  words[i * 3] = enc(v[0]); words[i * 3 + 1] = enc(v[1]); words[i * 3 + 2] = enc(v[2]);
}
// the roof is one calm sheet: its light is smoothed, so the edge of a wall's shadow in the bounced light does not draw a line across it
{
  const { base, seg, rings } = m.roof, at = (k, i) => (base + k * (seg + 1) + ((i % seg) + seg) % seg) * 3;
  for (let pass = 0; pass < 5; pass++) {
    const src = words.slice();
    for (let k = 1; k <= rings; k++) for (let i = 0; i < seg; i++) for (let c = 0; c < 3; c++) {
      const kk = Math.min(rings, k + 1);
      const v = (src[at(k, i) + c] * 2 + src[at(k - 1, i) + c] + src[at(kk, i) + c] + src[at(k, i - 1) + c] + src[at(k, i + 1) + c]) / 6;
      words[at(k, i) + c] = v;
    }
    for (let k = 0; k <= rings; k++) for (let c = 0; c < 3; c++) words[(base + k * (seg + 1) + seg) * 3 + c] = words[at(k, 0) + c];
  }
}
let sunCells = 0;
CELLS.forEach((c, i) => {
  gather(c.o[0] + c.n[0] * 0.4, c.o[1] + c.n[1] * 0.4, c.o[2] + c.n[2] * 0.4, c.n[0], c.n[1], c.n[2], res);
  words[nv * 3 + i * 3] = enc(res[0]); words[nv * 3 + i * 3 + 1] = enc(res[1]); words[nv * 3 + i * 3 + 2] = enc(res[2]);
  // is any picture standing in the sun?
  if (c.n[0] * sun[0] + c.n[1] * sun[1] + c.n[2] * sun[2] > 0 && trace(c.o[0] + c.n[0] * 0.6, c.o[1] + c.n[1] * 0.6, c.o[2] + c.n[2] * 0.6, sun[0], sun[1], sun[2], 0.5) === Infinity) sunCells++;
});
writeFileSync(new URL('../../site/public/archive/light.bin', import.meta.url), new Uint8Array(words.buffer));
console.log(`${nv} vertices (${memo.size} distinct), ${CELLS.length} cells (${sunCells} with the sun on them), ${words.byteLength} bytes, max ${MAX}   ${((Date.now() - t0) / 1000).toFixed(1)} s`);
