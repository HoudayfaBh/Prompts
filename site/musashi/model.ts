import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** Load one of the meshopt-encoded meshes written by art/musashi/prep_model.mjs. Units: he is 1 tall, feet at y=0. */
export async function loadModel(url: string, progress?: (bytes: number) => void) {
  const fetchAll = async () => {
    const res = await fetch(url);
    if (!res.body) return res.arrayBuffer();
    const reader = res.body.getReader(); const parts: Uint8Array[] = []; let n = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; progress?.(n); }
    const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out.buffer;
  };
  const [buf] = await Promise.all([fetchAll(), MeshoptDecoder.ready]);
  const head = new Uint32Array(buf, 0, 4);
  const [count, nIdx, vbLen, ibLen] = head;
  const rec = new Uint8Array(count * 20);
  MeshoptDecoder.decodeVertexBuffer(rec, count, 20, new Uint8Array(buf, 16, vbLen));
  const idx = new Uint32Array(nIdx);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), nIdx, 4, new Uint8Array(buf, 16 + vbLen, ibLen));
  const pos = new Float32Array(count * 3), nor = new Int8Array(count * 4), uv = new Uint16Array(count * 2);
  const f = new Float32Array(rec.buffer), i8 = new Int8Array(rec.buffer), u16 = new Uint16Array(rec.buffer);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = f[i * 5]; pos[i * 3 + 1] = f[i * 5 + 1]; pos[i * 3 + 2] = f[i * 5 + 2];
    nor[i * 4] = i8[i * 20 + 12]; nor[i * 4 + 1] = i8[i * 20 + 13]; nor[i * 4 + 2] = i8[i * 20 + 14];
    uv[i * 2] = u16[i * 10 + 8]; uv[i * 2 + 1] = u16[i * 10 + 9];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}
