// Dev only: one or all four bottles on a plain ground, for checking the design and making references.
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/instrument-sans/wdth.css';
import * as THREE from 'three';
import { SCENTS, makeBottle, studioEnv, syncGlass } from './bottle';

const q = new URLSearchParams(location.search);
const mode = (q.get('bg') ?? 'light') as 'light' | 'dark';
const yaw = Number(q.get('a') ?? 0.42), pitch = Number(q.get('p') ?? 0.1);
const which = q.get('s');
const withBack = q.has('back');

await document.fonts.load('italic 40px "Instrument Serif"');
await document.fonts.load('500 40px "Instrument Sans Variable"');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NoToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.append(renderer.domElement);

const ground = new THREE.Color(q.get('col') ?? (mode === 'light' ? '#ece7df' : '#0d0b0a'));
const scene = new THREE.Scene();
scene.background = ground;
scene.environment = studioEnv(renderer, mode);

const back = new THREE.Group();
if (withBack) {
  const cols = ['#7d5b4a', '#c9b9a5', '#3f4a37', '#b47b3c', '#2c2a2e'];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 22), new THREE.MeshBasicMaterial({ color: cols[i % cols.length] }));
    m.position.set((i - 7) * 4.4, 0, -9); m.rotation.z = 0.3; back.add(m);
  }
  scene.add(back);
}
const list = which ? SCENTS.filter((s) => s.key === which) : SCENTS;
const bottles = list.map((s, i) => {
  const b = makeBottle(s);
  b.position.x = (i - (list.length - 1) / 2) * 8.4;
  b.rotation.y = yaw;
  scene.add(b);
  return b;
});
const cam = new THREE.PerspectiveCamera(list.length > 1 ? 22 : 18, innerWidth / innerHeight, 0.1, 200);
const dist = list.length > 1 ? 92 : 40;
cam.position.set(0, Math.sin(pitch) * dist, Math.cos(pitch) * dist);
cam.lookAt(0, 0, 0);
cam.updateMatrixWorld();

const rt = new THREE.WebGLRenderTarget(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio(), { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace });
function frame() {
  if (withBack) {
    bottles.forEach((b) => (b.visible = false));
    const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null);
    renderer.toneMapping = tm;
    bottles.forEach((b) => (b.visible = true));
  }
  if (q.has('dbg')) bottles.forEach((b) => ((b.userData.glass as THREE.ShaderMaterial).uniforms.uDebug.value = 1));
  bottles.forEach((b) => syncGlass(b, cam, mode, withBack ? rt.texture : null, ground.clone().convertSRGBToLinear(), 9));
  renderer.render(scene, cam);
}
frame();
if (q.has('spin')) renderer.setAnimationLoop((t) => { bottles.forEach((b) => (b.rotation.y = yaw + t * 0.0004)); frame(); });
(window as any).__ready = true;
