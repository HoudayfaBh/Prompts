import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface BustData {
  geometry: THREE.BufferGeometry;
  map: THREE.Texture;
  normalMap: THREE.Texture | null;
  ormMap: THREE.Texture | null;
}

/** Load the sculpture and normalise it: two units tall, feet at y=-1, turning on its own axis. */
export async function loadBust(url: string, onProgress: (p: number) => void): Promise<BustData> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url, (e) => e.total && onProgress(Math.min(1, e.loaded / e.total)));
  gltf.scene.updateMatrixWorld(true);
  let mesh: THREE.Mesh | undefined;
  gltf.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
  if (!mesh) throw new Error('The sculpture file has no mesh');

  const src = mesh.geometry;
  const sp = src.getAttribute('position');
  const sn = src.getAttribute('normal');
  const su = src.getAttribute('uv');
  const n = sp.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const box = new THREE.Box3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(sp, i).applyMatrix4(mesh.matrixWorld);
    box.expandByPoint(v); v.toArray(pos, i * 3);
    v.fromBufferAttribute(sn, i).applyMatrix3(nm).normalize().toArray(nor, i * 3);
    uv[i * 2] = su.getX(i); uv[i * 2 + 1] = su.getY(i);
  }
  const s = 2 / (box.max.y - box.min.y);
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (pos[i * 3] - cx) * s;
    pos[i * 3 + 1] = (pos[i * 3 + 1] - box.min.y) * s - 1;
    pos[i * 3 + 2] = (pos[i * 3 + 2] - cz) * s;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(src.index);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);

  const m = mesh.material as THREE.MeshStandardMaterial;
  const map = m.map!;
  for (const t of [map, m.normalMap, m.roughnessMap]) if (t) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; }
  return { geometry, map, normalMap: m.normalMap, ormMap: m.roughnessMap };
}

export interface BustBake {
  position: THREE.Texture; // rgb local position, a: 1 real texel, .5 dilated, 0 empty
  normal: THREE.Texture;   // rgb local normal, a ambient occlusion
  uvs: Float32Array;       // one entry per grain of dust
}

/**
 * Unwrap the sculpture into textures: each texel of its UV atlas becomes one grain of dust.
 * Ambient occlusion is baked here too, from a dome of depth maps, so the deep carving stays black.
 */
export function bakeBust(renderer: THREE.WebGLRenderer, data: BustData, size: number): BustBake {
  const opts = (type: THREE.TextureDataType): THREE.RenderTargetOptions => ({
    type, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    depthBuffer: false, generateMipmaps: false,
  });
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const unwrap = (frag: string, uniforms: Record<string, THREE.IUniform> = {}, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
    new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
      vertexShader: `varying vec3 vP,vN; void main(){ vP=position; vN=normal; gl_Position=vec4(uv*2.-1.,0.,1.); }`,
      fragmentShader: frag, ...extra,
    });
  const mesh = new THREE.Mesh(data.geometry);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const draw = (rt: THREE.WebGLRenderTarget, mat: THREE.Material, clear = true) => {
    mesh.material = mat; renderer.setRenderTarget(rt);
    if (clear) renderer.clear();
    renderer.render(scene, cam);
  };
  const prevAuto = renderer.autoClear;
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);

  // occlusion
  const aoRT = new THREE.WebGLRenderTarget(size, size, { ...opts(THREE.HalfFloatType) });
  const dRT = new THREE.WebGLRenderTarget(512, 512, { ...opts(THREE.UnsignedByteType), depthBuffer: true });
  dRT.depthTexture = new THREE.DepthTexture(512, 512, THREE.UnsignedIntType);
  const lcam = new THREE.OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.1, 6);
  const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const aoMat = unwrap(
    `uniform sampler2D uD; uniform mat4 uM; uniform vec3 uL; uniform float uW; varying vec3 vP,vN;
     void main(){ vec3 N=normalize(vN); float c=max(dot(N,uL),0.);
      vec4 s=uM*vec4(vP+N*.016,1.); s.xyz=s.xyz*.5+.5;
      float lit=step(s.z-.003,texture2D(uD,s.xy).r);
      gl_FragColor=vec4(c*lit*uW,c*uW,0.,1.); }`,
    { uD: { value: dRT.depthTexture }, uM: { value: new THREE.Matrix4() }, uL: { value: new THREE.Vector3() }, uW: { value: 1 } },
    { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  renderer.setRenderTarget(aoRT); renderer.clear();
  const RAYS = 72;
  for (let i = 0; i < RAYS; i++) {
    const y = 1 - (2 * (i + 0.5)) / RAYS * 0.86;
    const r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.399963;
    const L = aoMat.uniforms.uL.value as THREE.Vector3;
    L.set(Math.cos(a) * r, y, Math.sin(a) * r).normalize();
    lcam.position.copy(L).multiplyScalar(3); lcam.up.set(0, Math.abs(y) > 0.95 ? 0 : 1, Math.abs(y) > 0.95 ? 1 : 0);
    lcam.lookAt(0, 0, 0); lcam.updateMatrixWorld();
    mesh.material = depthMat; renderer.setRenderTarget(dRT); renderer.clear(); renderer.render(scene, lcam);
    (aoMat.uniforms.uM.value as THREE.Matrix4).multiplyMatrices(lcam.projectionMatrix, lcam.matrixWorldInverse);
    aoMat.uniforms.uW.value = 4 / RAYS;
    draw(aoRT, aoMat, false);
  }

  const posRaw = new THREE.WebGLRenderTarget(size, size, opts(THREE.FloatType));
  draw(posRaw, unwrap(`varying vec3 vP,vN; void main(){ gl_FragColor=vec4(vP,1.); }`));
  const norRaw = new THREE.WebGLRenderTarget(size, size, opts(THREE.HalfFloatType));
  draw(norRaw, unwrap(`uniform sampler2D uAO; varying vec3 vP,vN;
    void main(){ vec2 a=texelFetch(uAO,ivec2(gl_FragCoord.xy),0).rg; gl_FragColor=vec4(normalize(vN),clamp(a.r/max(a.g,.001),0.,1.)+.004); }`,
    { uAO: { value: aoRT.texture } }));

  // bleed across UV seams so dissolving never leaves hairlines
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad);
  const dilate = (src: THREE.Texture, type: THREE.TextureDataType, linear: boolean) => {
    const out = new THREE.WebGLRenderTarget(size, size, opts(type));
    if (linear) { out.texture.minFilter = out.texture.magFilter = THREE.LinearFilter; }
    quad.material = new THREE.ShaderMaterial({
      uniforms: { t: { value: src }, m: { value: posRaw.texture } }, depthTest: false,
      vertexShader: `void main(){ gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `uniform sampler2D t,m; void main(){ ivec2 p=ivec2(gl_FragCoord.xy);
        if(texelFetch(m,p,0).a>.5){ gl_FragColor=texelFetch(t,p,0); return; }
        vec4 best=vec4(0.); float bd=99.;
        for(int x=-3;x<=3;x++)for(int y=-3;y<=3;y++){ ivec2 q=clamp(p+ivec2(x,y),ivec2(0),ivec2(${size - 1}));
          float d=float(x*x+y*y); if(d<bd&&texelFetch(m,q,0).a>.5){ bd=d; best=texelFetch(t,q,0); } }
        ${linear ? 'gl_FragColor=best;' : 'gl_FragColor=vec4(best.rgb,bd<99.?.5:0.);'} }`,
    });
    renderer.setRenderTarget(out); renderer.render(qs, cam);
    return out.texture;
  };
  const position = dilate(posRaw.texture, THREE.FloatType, false);
  const normal = dilate(norRaw.texture, THREE.HalfFloatType, true);

  const buf = new Float32Array(size * size * 4);
  renderer.readRenderTargetPixels(posRaw, 0, 0, size, size, buf);
  const uvs: number[] = [];
  for (let i = 0; i < size * size; i++) {
    if (buf[i * 4 + 3] > 0.5) uvs.push(((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size);
  }
  renderer.setRenderTarget(null);
  renderer.autoClear = prevAuto;
  posRaw.dispose(); norRaw.dispose(); aoRT.dispose(); dRT.dispose();
  return { position, normal, uvs: new Float32Array(uvs) };
}
