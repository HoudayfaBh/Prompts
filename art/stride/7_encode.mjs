import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const [root, out] = process.argv.slice(2), req = createRequire(root + '/package.json');
const { MeshoptEncoder: E } = await import(root + '/node_modules/meshoptimizer/meshopt_encoder.js'), { MeshoptSimplifier: S } = await import(root + '/node_modules/meshoptimizer/meshopt_simplifier.js');
await E.ready; await S.ready;
const h = JSON.parse(readFileSync('pk.json')), n = h.count, ab = (f) => { const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const pos = new Uint16Array(ab('pk_pos.bin')), uv = new Uint16Array(ab('pk_uv.bin')), nr = new Int8Array(ab('pk_n.bin')), idx = new Uint32Array(ab('pk_i.bin'));
const main = idx.slice(0, h.base), extra = idx.slice(h.base);
// far version, cards only: baked surfaces
const pf = new Float32Array(n * 3), at = new Float32Array(n * 2);
for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) pf[i * 3 + k] = h.lo[k] + pos[i * 4 + k] / 65535 * (h.hi[k] - h.lo[k]); at[i * 2] = uv[i * 2] / 65535; at[i * 2 + 1] = uv[i * 2 + 1] / 65535; }
const [far, err] = S.simplifyWithAttributes(main, pf, 3, at, 2, [1, 1], null, 150000, 0.02, ['LockBorder']); console.log('far', far.length / 3, err);
// one order for all: main, extra, far
const all = new Uint32Array(main.length + extra.length); all.set(main); all.set(extra, main.length);
const [remap, unique] = E.reorderMesh(all.slice(), true, true);
const re = (src) => src.map((i) => remap[i]);
const mainR = re(main), extraR = re(extra), farR = re(far);
const shuffle = (a, s) => { const o = new a.constructor(unique * s); for (let i = 0; i < n; i++) { const t = remap[i]; if (t === 0xffffffff) continue; for (let k = 0; k < s; k++) o[t * s + k] = a[i * s + k]; } return new Uint8Array(o.buffer); };
// cache order triangles individually so the delta coding bites
const ord = (a) => { const c = a.slice(); const [r] = E.reorderMesh(c, true, true); const inv = new Uint32Array(unique); r.forEach((v, i) => { if (v !== 0xffffffff) inv[v] = i; }); return c.map((v) => inv[v]); };
const enc = [E.encodeVertexBuffer(shuffle(pos, 4), unique, 8), E.encodeVertexBuffer(shuffle(uv, 2), unique, 4), E.encodeVertexBuffer(shuffle(nr, 4), unique, 4),
  ...[mainR, extraR, farR].map((a) => E.encodeIndexBuffer(new Uint8Array(a.buffer), a.length, 4))];
const rig = { count: unique, lo: h.lo, hi: h.hi, main: mainR.length, extra: extraR.length, far: farR.length, size: enc.map((b) => b.byteLength), plx: h.plx, ply: h.ply };
writeFileSync(out + '/shoe.bin', Buffer.concat(enc.map((b) => Buffer.from(b)))); writeFileSync(root + '/site/stride/rig.json', JSON.stringify(rig)); console.log(rig.size, unique);
