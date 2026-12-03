// Tripo GLB -> two light meshes for the page (desktop + phone), meshopt-encoded.
// node art/musashi/prep_model.mjs [src.glb] [out dir name under public/musashi] [--press]
//   --press: flatten the false face Tripo put on the back of the helmet (the first model needed it)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const PRESS = process.argv.includes('--press');
const SRC = args[0] ? new URL(args[0], 'file://' + process.cwd() + '/') : new URL('./tripo/musashi_tripo.glb', import.meta.url);
const OUT = new URL(`../../site/public/musashi/${args[1] ?? 'model'}/`, import.meta.url);
mkdirSync(OUT, { recursive: true });

const b = readFileSync(SRC);
const jl = b.readUInt32LE(12);
const j = JSON.parse(b.subarray(20, 20 + jl).toString());
const bin = b.subarray(20 + jl + 8);
const TYPES = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function acc(i) {
  const a = j.accessors[i], v = j.bufferViews[a.bufferView];
  const T = TYPES[a.componentType];
  const off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const n = a.count * SIZES[a.type];
  if (v.byteStride && v.byteStride !== T.BYTES_PER_ELEMENT * SIZES[a.type]) throw new Error('strided accessor');
  return new T(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + n * T.BYTES_PER_ELEMENT));
}
const prim = j.meshes[0].primitives[0];
const P = acc(prim.attributes.POSITION), N = acc(prim.attributes.NORMAL), UV = acc(prim.attributes.TEXCOORD_0);
const I = Uint32Array.from(acc(prim.indices));
const nv = P.length / 3;
console.log('source', nv, 'verts', I.length / 3, 'tris');

await MeshoptSimplifier.ready; await MeshoptEncoder.ready;

// bounds: feet/ground at y=min, centre x/z; scale so he is 1 unit tall
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i * 3 + k]); mx[k] = Math.max(mx[k], P[i * 3 + k]); }
const H = mx[1] - mn[1];
const cx = (mn[0] + mx[0]) / 2, cz = (mn[2] + mx[2]) / 2;

// Tripo copied the face mask onto the back of the helmet: a nose, lips and chin stick out of the neck guard.
// Press that strip back to the guard's depth and turn it to face straight back, so it reads as a recess in shadow.
const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
let pressed = 0;
for (let i = 0; PRESS && i < nv; i++) {
  const xn = (P[i * 3] - cx) / H, yn = (P[i * 3 + 1] - mn[1]) / H, zn = (P[i * 3 + 2] - cz) / H;
  if (xn >= -0.034) continue;
  const w = sm(0.068, 0.05, Math.abs(zn)) * sm(0.685, 0.705, yn) * sm(0.85, 0.83, yn);
  if (w <= 0) continue;
  const x2 = xn + (-0.034 - xn) * w;
  P[i * 3] = x2 * H + cx;
  const nx = N[i * 3] + (-1 - N[i * 3]) * w, ny = N[i * 3 + 1] * (1 - w), nz = N[i * 3 + 2] * (1 - w);
  const l = Math.hypot(nx, ny, nz) || 1;
  N[i * 3] = nx / l; N[i * 3 + 1] = ny / l; N[i * 3 + 2] = nz / l;
  pressed++;
}
console.log('pressed', pressed, 'vertices of the false back face');

// attributes the simplifier must respect: normal (creases between plates) and uv (texture seams)
const attr = new Float32Array(nv * 5);
for (let i = 0; i < nv; i++) {
  attr[i * 5] = N[i * 3]; attr[i * 5 + 1] = N[i * 3 + 1]; attr[i * 5 + 2] = N[i * 3 + 2];
  attr[i * 5 + 3] = UV[i * 2]; attr[i * 5 + 4] = UV[i * 2 + 1];
}

function build(name, tris) {
  const [idx, err] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, attr, 5, [0.6, 0.6, 0.6, 2.5, 2.5], null, tris * 3, 0.02, []);
  const [remap, count] = MeshoptSimplifier.compactMesh(idx); // idx is rewritten in place to the compacted range
  const pos = new Float32Array(count * 3), nor = new Int8Array(count * 4), uv = new Uint16Array(count * 2);
  for (let i = 0; i < nv; i++) {
    const r = remap[i]; if (r === 0xffffffff) continue;
    pos[r * 3] = (P[i * 3] - cx) / H; pos[r * 3 + 1] = (P[i * 3 + 1] - mn[1]) / H; pos[r * 3 + 2] = (P[i * 3 + 2] - cz) / H;
    nor[r * 4] = Math.round(N[i * 3] * 127); nor[r * 4 + 1] = Math.round(N[i * 3 + 1] * 127); nor[r * 4 + 2] = Math.round(N[i * 3 + 2] * 127);
    uv[r * 2] = Math.round(Math.min(1, Math.max(0, UV[i * 2])) * 65535); uv[r * 2 + 1] = Math.round(Math.min(1, Math.max(0, UV[i * 2 + 1])) * 65535);
  }
  // vertex records: pos f32x3 (12) + normal i8x4 (4) + uv u16x2 (4) = 20 bytes
  const rec = new Uint8Array(count * 20);
  const dv = new DataView(rec.buffer);
  for (let i = 0; i < count; i++) {
    dv.setFloat32(i * 20, pos[i * 3], true); dv.setFloat32(i * 20 + 4, pos[i * 3 + 1], true); dv.setFloat32(i * 20 + 8, pos[i * 3 + 2], true);
    for (let k = 0; k < 4; k++) dv.setInt8(i * 20 + 12 + k, nor[i * 4 + k]);
    dv.setUint16(i * 20 + 16, uv[i * 2], true); dv.setUint16(i * 20 + 18, uv[i * 2 + 1], true);
  }
  const vb = MeshoptEncoder.encodeVertexBuffer(rec, count, 20);
  const ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer, idx.byteOffset, idx.byteLength), idx.length, 4);
  const head = new Uint32Array([count, idx.length, vb.length, ib.length]);
  const out = new Uint8Array(16 + vb.length + ib.length);
  out.set(new Uint8Array(head.buffer), 0); out.set(vb, 16); out.set(ib, 16 + vb.length);
  writeFileSync(new URL(name + '.bin', OUT), out);
  console.log(name, count, 'verts', idx.length / 3, 'tris', 'error', err.toFixed(4), (out.length / 1e6).toFixed(2), 'MB');
}
build('hi', 360000);
build('lo', 120000);
// textures: written as they are; the page re-encodes nothing
const mat = j.materials[0];
const texOf = (t) => t && j.images[j.textures[t.index].source];
for (const [name, t] of [['color', mat.pbrMetallicRoughness?.baseColorTexture], ['mr', mat.pbrMetallicRoughness?.metallicRoughnessTexture], ['normal', mat.normalTexture]]) {
  const im = texOf(t); if (!im) continue;
  const v = j.bufferViews[im.bufferView];
  const ext = im.mimeType === 'image/png' ? 'png' : 'jpg';
  writeFileSync(new URL(`${name}_src.${ext}`, OUT), bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
}
writeFileSync(new URL('model.json', OUT), JSON.stringify({ height: H, bounds: { min: mn, max: mx }, stride: 20 }, null, 1));
