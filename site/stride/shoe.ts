import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import rig from './rig.json';
import { MATERIAL_FRAG, MATERIAL_NORMAL, MATERIAL_PARS, MATERIAL_RETRO, MATERIAL_ROUGH, VERTEX_BEGIN, VERTEX_PARS } from './glsl';
import type { Way } from './data';

/** Seconds, lamp and strike state. Every shoe on the page shares these. */
export const shared = {
  uTime: { value: 0 }, uNrm: { value: null as THREE.Texture | null }, uMix: { value: null as THREE.Texture | null },
  uLamp: { value: new THREE.Vector3(0, 0, 3) }, uLampOn: { value: 0 }, uLampCol: { value: new THREE.Color(1, 0.88, 0.7) }, uDawn: { value: 0 },
};

export interface ShoeUniforms { [k: string]: THREE.IUniform }
export class ShoeMaterial extends THREE.MeshPhysicalMaterial {
  readonly u: ShoeUniforms;
  constructor(way: Way) {
    super({ roughness: 0.5, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1 });
    const c = () => new THREE.Color();
    this.u = { ...shared, uOff: { value: new Float32Array(6) }, uFan: { value: 0 }, uHot: { value: -1 }, uIso: { value: 0 }, uSquash: { value: 0 }, uRoll: { value: 0 },
      uBody: { value: c() }, uRib: { value: c() }, uFoam: { value: c() }, uLow: { value: c() }, uSole: { value: c() }, uAcc: { value: c() }, uFilm: { value: 0 }, uRough: { value: 0.4 }, uMetal: { value: 0 }, uLit: { value: 1 } };
    this.dress(way);
    this.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_BEGIN}`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${MATERIAL_PARS}`)
        .replace('#include <map_fragment>', MATERIAL_FRAG)
        .replace('#include <roughnessmap_fragment>', MATERIAL_ROUGH)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
        .replace('#include <normal_fragment_begin>', MATERIAL_NORMAL).replace('#include <normal_fragment_maps>', '')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${MATERIAL_RETRO}`);
    };
  }
  override customProgramCacheKey() { return 'stride-shoe'; }
  dress(w: Way) {
    const u = this.u;
    for (const [k, v] of [['uBody', w.body], ['uRib', w.rib], ['uFoam', w.foam], ['uLow', w.low], ['uSole', w.sole], ['uAcc', w.accent]] as const) u[k].value.set(v);
    u.uFilm.value = w.film; u.uRough.value = w.rough; u.uMetal.value = w.metal;
  }
}

/** Packed by art/stride/7_encode.mjs. One vertex buffer, three index lists: surfaces, insides, and a light version for the cards. */
export async function loadShoe(base: string, tick: (n: number) => void) {
  await MeshoptDecoder.ready;
  const r = await fetch(`${base}shoe.bin`), total = rig.size.reduce((a, b) => a + b, 0), raw = new Uint8Array(total);
  const reader = r.body!.getReader(); let at = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; raw.set(value, at); at += value.length; tick(at / total); }
  let o = 0; const next = (i: number) => raw.subarray(o, (o += rig.size[i]));
  const n = rig.count, buf = (count: number, size: number, i: number, kind: 'v' | 'i') => { const t = new Uint8Array(count * size); if (kind === 'v') MeshoptDecoder.decodeVertexBuffer(t, count, size, next(i)); else MeshoptDecoder.decodeIndexBuffer(t, count, size, next(i)); return t.buffer; };
  const q = new Uint16Array(buf(n, 8, 0, 'v')), uv = new Uint16Array(buf(n, 4, 1, 'v')), nr = new Int8Array(buf(n, 4, 2, 'v'));
  const main = new Uint32Array(buf(rig.main, 4, 3, 'i')), extra = new Uint32Array(buf(rig.extra, 4, 4, 'i')), far = new Uint32Array(buf(rig.far, 4, 5, 'i'));
  const pos = new Float32Array(n * 3), part = new Uint8Array(n * 2);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = rig.lo[k] + (q[i * 4 + k] / 65535) * (rig.hi[k] - rig.lo[k]); part[i * 2] = q[i * 4 + 3] & 255; part[i * 2 + 1] = q[i * 4 + 3] >> 8; }
  const attrs = { position: new THREE.BufferAttribute(pos, 3), uv: new THREE.BufferAttribute(uv, 2, true), normal: new THREE.BufferAttribute(nr, 4, true), part: new THREE.BufferAttribute(part, 2) };
  const geo = (idx: Uint32Array) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, a); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9); return g; };
  return { main: geo(main), extra: geo(extra), far: geo(far) };
}

export async function loadMaps(base: string, small: boolean, aniso: number) {
  const tex = async (name: string) => {
    const b = await createImageBitmap(await (await fetch(`${base}${name}${small ? '-2k' : ''}.webp`)).blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const t = new THREE.Texture(b as unknown as HTMLImageElement); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = aniso; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  };
  [shared.uNrm.value, shared.uMix.value] = await Promise.all([tex('nrm'), tex('mix')]);
}

export class Shoe {
  readonly group = new THREE.Group();
  readonly mat: ShoeMaterial;
  private inner?: THREE.Mesh;
  constructor(geo: { main: THREE.BufferGeometry; extra?: THREE.BufferGeometry }, way: Way) {
    this.mat = new ShoeMaterial(way);
    this.group.add(new THREE.Mesh(geo.main, this.mat));
    if (geo.extra) { this.inner = new THREE.Mesh(geo.extra, this.mat); this.group.add(this.inner); }
    this.group.traverse((o) => { o.frustumCulled = false; });
  }
  /** The insides are only drawn once there is a gap to see them through. */
  open(on: boolean) { if (this.inner) this.inner.visible = on; }
}

/** Night studio: cold sky strip, low ember horizon, a hard overhead line for the ribs to catch. */
export function studio(renderer: THREE.WebGLRenderer, mood: 'night' | 'day') {
  const s = new THREE.Scene(), day = mood === 'day';
  s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uDay: { value: day ? 1 : 0 } },
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform float uDay; void main(){ float y=d.y; vec3 n=mix(vec3(.004,.006,.012),vec3(.012,.018,.04),smoothstep(-.2,.9,y)); vec3 e=mix(vec3(.05,.05,.055),vec3(.30,.31,.33),smoothstep(-.6,1.,y)); gl_FragColor=vec4(mix(n,e,uDay),1.); }` })));
  const panel = (w: number, h: number, p: [number, number, number], c: [number, number, number], soft = 0.35) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Vector3(...c) }, s: { value: soft } },
      vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; uniform vec3 c; uniform float s; void main(){ vec2 a=smoothstep(vec2(1.),vec2(1.-s),abs(v)); gl_FragColor=vec4(c*a.x*a.y,1.); }' }));
    m.position.set(...p); m.lookAt(0, 0, 0); s.add(m);
  };
  if (day) {
    panel(14, 8, [-5, 11, 6], [5.5, 5.4, 5.2]); panel(3, 14, [12, 3, 3], [4.2, 4.0, 3.7]); panel(3, 12, [-12, 2, -2], [3.2, 3.4, 3.8]); panel(16, 1.2, [0, 1, 13], [2.0, 2.0, 2.0]);
  } else {
    panel(15, 4.5, [-7, 9, 5], [1.3, 2.3, 6.6]); panel(2.2, 16, [-12, 1, -1], [0.9, 1.1, 7.2]); panel(9, 2.0, [10, 0.5, 4], [6.2, 2.0, 0.5]); panel(1.6, 12, [11, 4, -5], [5.8, 3.0, 1.6]); panel(20, 0.7, [0, 12, -4], [7, 7.4, 8]); panel(12, 4, [0, -10, 5], [0.9, 0.7, 2.6]); panel(16, 1.4, [0, -4, 12], [0.5, 0.55, 0.9]); panel(1.2, 7, [3.5, 4, 12], [1.6, 1.7, 2.0]);
  }
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.012).texture; g.dispose();
  s.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  return t;
}
