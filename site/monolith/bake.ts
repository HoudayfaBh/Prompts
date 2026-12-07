// Dev only (bake.html). Lights the whole site once and writes two lightmaps:
//   light-a  rgb = sky light (and what the water sends back up), stored as sqrt(v / LM_MAX)
//   light-b  r = how much of the sun reaches the surface, g = the same for the sun's reflection off the water, b = open sky
// Method: for hundreds of directions, draw a depth map from that direction, then draw every surface into
// its place in the lightmap and add the light that direction brings wherever the depth map says it arrives.
import * as THREE from 'three';
import { build, SUN } from './forms';
import { skyL, waterL, LM_MAX } from './sky';

const SIZE = 4096, SKY_DIRS = 640, SUN_DIRS = 72, REFL_DIRS = 40;
const say = (s: string) => { console.log(s); document.body.append(Object.assign(document.createElement('p'), { textContent: s })); };

const canvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
renderer.autoClear = false;
if (!renderer.extensions.get('EXT_color_buffer_float') || !renderer.extensions.get('EXT_float_blend')) throw new Error('needs float render targets with blending');

const { geometry, regions, texels, charts } = build(SIZE);
say(`${geometry.index!.count / 3} triangles, ${charts} charts, ${texels.toFixed(2)} texels per metre, ${regions.length} regions`);
const part = new THREE.BufferGeometry();
for (const k of ['position', 'normal', 'uv']) part.setAttribute(k, geometry.getAttribute(k));
part.setIndex(geometry.index);

const target = (s: number, type: THREE.TextureDataType, depth = false) => new THREE.WebGLRenderTarget(s, s, { type, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: depth, generateMipmaps: false });
const accA = target(SIZE, THREE.FloatType), accB = target(SIZE, THREE.FloatType);
const depthSky = target(2048, THREE.FloatType, true), depthSun = target(4096, THREE.FloatType, true);

const depthMat = new THREE.ShaderMaterial({
  uniforms: { uLight: { value: new THREE.Matrix4() }, uClipY: { value: -1e3 }, uFlip: { value: 1 } },
  vertexShader: `uniform mat4 uLight; uniform float uFlip; varying float vD, vY; void main(){ vec4 p = uLight * vec4(position.x, position.y * uFlip, position.z, 1.); vD = p.z; vY = position.y; gl_Position = p; }`,
  fragmentShader: `uniform float uClipY; varying float vD, vY; void main(){ if (vY < uClipY) discard; gl_FragColor = vec4(vD, 0., 0., 1.); }`,
  side: THREE.DoubleSide,
});
const addMat = new THREE.ShaderMaterial({
  uniforms: { uLight: { value: new THREE.Matrix4() }, uDepth: { value: null }, uDir: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector4() }, uFlat: { value: new THREE.Vector4() }, uTexel: { value: 0.1 }, uStep: { value: 1 / 2048 } },
  vertexShader: `varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = vec4(uv * 2. - 1., 0., 1.); }`,
  fragmentShader: `
    uniform mat4 uLight; uniform sampler2D uDepth; uniform vec3 uDir; uniform vec4 uGain, uFlat; uniform float uTexel, uStep;
    varying vec3 vP, vN;
    void main(){
      vec3 n = normalize(vN);
      float ndl = dot(n, uDir);
      if (ndl <= 0.) { gl_FragColor = vec4(0.); return; }
      vec4 q = uLight * vec4(vP + n * uTexel * 1.6, 1.);
      vec2 st = q.xy * .5 + .5;
      float vis = 0.;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        float d = texture2D(uDepth, st + vec2(float(i), float(j)) * uStep).r;
        vis += step(q.z - 0.00004, d);
      }
      vis /= 9.;
      // uGain: light that is weighed by the angle and by what reaches the surface. uFlat: sums that ignore one or both.
      gl_FragColor = uGain * vis * ndl + vec4(uFlat.xy * vis, uFlat.zw * ndl);
    }`,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
});
const all = new THREE.Mesh(geometry, depthMat), some = new THREE.Mesh(part, addMat);
all.frustumCulled = some.frustumCulled = false;
const scene = new THREE.Scene(), dummy = new THREE.Camera();
const cam = new THREE.OrthographicCamera();
const WORLD = geometry.boundingSphere!.radius * 2 + 50;

function light(dir: THREE.Vector3, centre: THREE.Vector3, radius: number, rt: THREE.WebGLRenderTarget) {
  cam.left = cam.bottom = -radius; cam.right = cam.top = radius; cam.near = 1; cam.far = WORLD * 2 + radius * 2;
  cam.position.copy(centre).addScaledVector(dir, WORLD + radius);
  cam.up.set(Math.abs(dir.y) > 0.95 ? 1 : 0, Math.abs(dir.y) > 0.95 ? 0 : 1, 0);
  cam.lookAt(centre); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const m = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  depthMat.uniforms.uLight.value.copy(m); addMat.uniforms.uLight.value.copy(m);
  depthMat.uniforms.uClipY.value = dir.y < 0 ? 0 : -1e3;       // light off the water starts at the water
  renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 1); renderer.clear();
  scene.add(all); renderer.render(scene, dummy);
  // Light off the water came down from the sun first: whatever stands between the sun and the water, seen in the mirror, is in its way too.
  if (dir.y < 0) { depthMat.uniforms.uFlip.value = -1; renderer.render(scene, dummy); depthMat.uniforms.uFlip.value = 1; }
  scene.remove(all);
  addMat.uniforms.uDepth.value = rt.texture; addMat.uniforms.uDir.value.copy(dir);
  addMat.uniforms.uTexel.value = (2 * radius) / rt.width; addMat.uniforms.uStep.value = 1 / rt.width;
}
function add(into: THREE.WebGLRenderTarget, gain: number[], flat: number[]) {
  addMat.uniforms.uGain.value.fromArray(gain); addMat.uniforms.uFlat.value.fromArray(flat);
  renderer.setRenderTarget(into); scene.add(some); renderer.render(scene, dummy); scene.remove(some);
}
const cone = (axis: THREE.Vector3, degrees: number, i: number, n: number) => {
  const t = (i + 0.5) / n, r = Math.sqrt(t) * Math.tan((degrees * Math.PI) / 180), a = i * 2.39996323;
  const u = new THREE.Vector3(0, 1, 0).cross(axis).normalize(), v = new THREE.Vector3().crossVectors(axis, u);
  return axis.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r).normalize();
};

async function run() {
  for (const rt of [accA, accB]) { renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); }
  const t0 = performance.now(), mirror = new THREE.Vector3(SUN.x, -SUN.y, SUN.z), d = new THREE.Vector3();
  for (let r = 0; r < regions.length; r++) {
    const R = regions[r], rad = R.radius + 1.5;
    part.setDrawRange(R.start, R.count);
    for (let k = 0; k < SKY_DIRS; k++) {
      const y = 1 - (2 * (k + 0.5)) / SKY_DIRS, s = Math.sqrt(1 - y * y), a = k * 2.39996323;
      d.set(Math.cos(a) * s, y, Math.sin(a) * s);
      light(d, R.centre, rad, depthSky);
      const L = y > 0 ? skyL(d.x, d.y, d.z) : waterL(d.x, d.y, d.z), w = 4 / SKY_DIRS;
      add(accA, [L[0] * w, L[1] * w, L[2] * w, 0], [0, 0, 0, 0]);
      if (y > 0) add(accB, [0, 0, w * 2, 0], [0, 0, 0, w * 2]);          // b: open sky reaching the surface, a: what an open sky would give
    }
    for (let k = 0; k < SUN_DIRS; k++) { light(cone(SUN, 0.75, k, SUN_DIRS), R.centre, rad, depthSun); add(accB, [0, 0, 0, 0], [1 / SUN_DIRS, 0, 0, 0]); }
    for (let k = 0; k < REFL_DIRS; k++) { light(cone(mirror, 2.2, k, REFL_DIRS), R.centre, rad, depthSky); add(accB, [0, 0, 0, 0], [0, 1 / REFL_DIRS, 0, 0]); }
    if (r % 4 === 3) { say(`region ${r + 1}/${regions.length}`); await new Promise((ok) => setTimeout(ok, 0)); }
  }
  say(`lit in ${((performance.now() - t0) / 1000).toFixed(1)} s`);

  // Which texels belong to a surface at all: draw the charts once more, flat.
  const cover = target(SIZE, THREE.UnsignedByteType);
  part.setDrawRange(0, Infinity);
  const flatMat = new THREE.ShaderMaterial({ vertexShader: `void main(){ gl_Position = vec4(uv * 2. - 1., 0., 1.); }`, fragmentShader: `void main(){ gl_FragColor = vec4(1.); }`, depthTest: false, side: THREE.DoubleSide });
  renderer.setRenderTarget(cover); renderer.setClearColor(0x000000, 0); renderer.clear();
  const flatMesh = new THREE.Mesh(part, flatMat); flatMesh.frustumCulled = false; scene.add(flatMesh); renderer.render(scene, dummy); scene.remove(flatMesh);

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const pass = (frag: string, uniforms: Record<string, THREE.IUniform>, to: THREE.WebGLRenderTarget) => {
    quad.material = new THREE.ShaderMaterial({ uniforms, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`, fragmentShader: frag, depthTest: false });
    renderer.setRenderTarget(to); scene.add(quad); renderer.render(scene, dummy); scene.remove(quad);
    (quad.material as THREE.Material).dispose();
  };
  const names = ['light-a', 'light-b'];
  for (let i = 0; i < 2; i++) {
    let a = target(SIZE, THREE.UnsignedByteType), b = target(SIZE, THREE.UnsignedByteType);
    pass(i === 0
      ? `uniform sampler2D uAcc, uCover; varying vec2 vUv; void main(){ gl_FragColor = vec4(sqrt(clamp(texture2D(uAcc, vUv).rgb / ${LM_MAX.toFixed(2)}, 0., 1.)), texture2D(uCover, vUv).a); }`
      : `uniform sampler2D uAcc, uCover; varying vec2 vUv; void main(){ vec4 t = texture2D(uAcc, vUv); gl_FragColor = vec4(clamp(t.r, 0., 1.), clamp(t.g, 0., 1.), clamp(t.b / max(t.a, 1e-4), 0., 1.), texture2D(uCover, vUv).a); }`,
    { uAcc: { value: (i === 0 ? accA : accB).texture }, uCover: { value: cover.texture } }, a);
    for (let k = 0; k < 8; k++) {       // spread each chart a few texels into its margin, so that filtering never reaches an unlit texel
      pass(`uniform sampler2D uSrc; uniform float uStep; varying vec2 vUv;
        void main(){ vec4 c = texture2D(uSrc, vUv); if (c.a > .5) { gl_FragColor = c; return; }
          vec4 s = vec4(0.); float n = 0.;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec4 t = texture2D(uSrc, vUv + vec2(float(i), float(j)) * uStep); if (t.a > .5) { s += t; n += 1.; } }
          gl_FragColor = n > 0. ? vec4(s.rgb / n, 1.) : vec4(0.); }`, { uSrc: { value: a.texture }, uStep: { value: 1 / SIZE } }, b);
      [a, b] = [b, a];
    }
    const px = new Uint8Array(SIZE * SIZE * 4);
    renderer.readRenderTargetPixels(a, 0, 0, SIZE, SIZE, px);
    const out = document.createElement('canvas'); out.width = out.height = SIZE;
    const ctx = out.getContext('2d')!, img = ctx.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) {
      const row = px.subarray((SIZE - 1 - y) * SIZE * 4, (SIZE - y) * SIZE * 4), at = y * SIZE * 4;
      img.data.set(row, at);
    }
    for (let k = 3; k < img.data.length; k += 4) img.data[k] = 255;
    ctx.putImageData(img, 0, 0);
    const blob = await new Promise<Blob>((ok) => out.toBlob((bl) => ok(bl!), 'image/webp', i === 0 ? 0.93 : 1));
    const res = await fetch(`http://localhost:4188/?to=site/public/monolith/${names[i]}.webp`, { method: 'POST', body: blob });
    say(`${names[i]}: ${(blob.size / 1e6).toFixed(2)} MB, ${await res.text()}`);
    a.dispose(); b.dispose();
  }
  say('done');
  (window as unknown as { done: boolean }).done = true;
}
run().catch((e) => { say(`failed: ${e.message}`); (window as unknown as { done: boolean }).done = true; });
