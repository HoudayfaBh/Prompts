// node simplify-seat.mjs <in.glb> <out.bin> <targetTriangles>
// Reads the one mesh of a GLB, simplifies it with three's SimplifyModifier, writes a compact binary:
// header [vertexCount u32, indexCount u32], positions f32x3, normals i8x4 (padded), uvs u16x2 (unorm), indices u16.
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const [src, dst, target] = process.argv.slice(2);
const b = readFileSync(src);
const jl = b.readUInt32LE(12);
const j = JSON.parse(b.subarray(20, 20 + jl).toString());
const bin = b.subarray(20 + jl + 8);
const prim = j.meshes[0].primitives[0];
const read = (ai) => {
  const a = j.accessors[ai], bv = j.bufferViews[a.bufferView];
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
  return new T(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + a.count * n * T.BYTES_PER_ELEMENT));
};
let g = new THREE.BufferGeometry();
g.setAttribute('position', new THREE.BufferAttribute(read(prim.attributes.POSITION), 3));
g.setAttribute('normal', new THREE.BufferAttribute(read(prim.attributes.NORMAL), 3));
g.setAttribute('uv', new THREE.BufferAttribute(read(prim.attributes.TEXCOORD_0), 2));
g.setIndex(new THREE.BufferAttribute(read(prim.indices), 1));
g = mergeVertices(g, 1e-5);
const before = g.index.count / 3;
const t0 = Date.now();
const verts = g.attributes.position.count;
const remove = Math.max(0, Math.round(verts * (1 - target / before)));
let s = await new SimplifyModifier().modify(g, remove);
s = s.index ? s : mergeVertices(s, 1e-6);
s.computeVertexNormals();
const vc = s.attributes.position.count, ic = s.index.count;
console.log('triangles', before, '->', ic / 3, 'vertices', verts, '->', vc, 'in', Date.now() - t0, 'ms');
const head = new Uint32Array([vc, ic]);
const pos = new Float32Array(s.attributes.position.array);
const nrm = new Int8Array(vc * 4);
for (let i = 0; i < vc; i++) for (let k = 0; k < 3; k++) nrm[i * 4 + k] = Math.round(s.attributes.normal.array[i * 3 + k] * 127);
const uv = new Uint16Array(vc * 2);
for (let i = 0; i < vc * 2; i++) uv[i] = Math.round(THREE.MathUtils.clamp(s.attributes.uv.array[i], 0, 1) * 65535);
const idx = new Uint16Array(s.index.array);
const parts = [head, pos, nrm, uv, idx].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength));
writeFileSync(dst, Buffer.concat(parts));
const bb = new THREE.Box3().setFromBufferAttribute(s.attributes.position);
console.log('bytes', Buffer.concat(parts).length, 'bbox', bb.min.toArray().map((x) => x.toFixed(3)), bb.max.toArray().map((x) => x.toFixed(3)));
