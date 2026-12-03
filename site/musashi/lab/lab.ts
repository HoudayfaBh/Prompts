import * as THREE from 'three';
import { loadModel } from '../model';
const base = import.meta.env.BASE_URL.replace(/^\.\//, '../../') + 'musashi/' + (new URLSearchParams(location.search).get('dir') ?? 'model') + '/';
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true });
r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(innerWidth, innerHeight, false);
r.setClearColor(0xe9e2d3);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(22, innerWidth / innerHeight, 0.05, 20);
scene.add(new THREE.HemisphereLight(0xfff4e6, 0x4a4436, 1.4));
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-1.5, 2, 2.5); scene.add(key);
const L = new THREE.TextureLoader();
const tex = (f: string, srgb = false) => { const t = L.load(base + f); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const q = new URLSearchParams(location.search);
const mat = new THREE.MeshStandardMaterial({ map: tex('color.webp', true), normalMap: tex('normal.webp'), roughnessMap: tex('mr.webp'), metalness: 0, roughness: 1 });

const box = (q.get('box') ?? '').split(',').map(Number);
if (box.length === 6) mat.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <dithering_fragment>',
    `#include <dithering_fragment>\nif (vP.x > ${box[0].toFixed(4)} && vP.x < ${box[1].toFixed(4)} && vP.y > ${box[2].toFixed(4)} && vP.y < ${box[3].toFixed(4)} && vP.z > ${box[4].toFixed(4)} && vP.z < ${box[5].toFixed(4)}) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.1, 0.1), 0.6);`);
};
loadModel(base + (q.get('m') ?? 'hi') + '.bin').then((g) => {
  const m = new THREE.Mesh(g, mat); scene.add(m);
  (window as any).lab = { ready: true, view: (az: number, el = 0.05, d = 3.1, ty = 0.55) => {
    cam.position.set(Math.sin(az) * d, ty + Math.sin(el) * d, Math.cos(az) * d); cam.lookAt(0, ty, 0); r.render(scene, cam);
  } };
  (window as any).lab.view(0);
});
