import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/fragment-mono/400.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Device } from './device';
import { studioEnvironment } from './studio';
import { Post } from './post';

await Promise.all([document.fonts.load('600 40px "Archivo Variable"'), document.fonts.load('400 40px "Fragment Mono"')]);
const q = new URLSearchParams(location.search);
const canvas = document.getElementById('gl') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
const dpr = Math.min(devicePixelRatio, 2);
renderer.setPixelRatio(dpr);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const scene = new THREE.Scene();
scene.environment = studioEnvironment(renderer);
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.5, 400);
const post = new Post(renderer, 4);
const dev = new Device(renderer.capabilities.getMaxAnisotropy());
scene.add(dev.root);
const controls = new OrbitControls(camera, canvas);
const views: Record<string, [number[], number[], number]> = {
  hero: [[22, 14, 20], [0, 0, 0], 30],
  front: [[6, 3, 16], [0, 0, 6], 30],
  lens: [[0.6, 0.4, 10], [0, 0, 6.5], 26],
  top: [[0, 30, 0.01], [0, 0, 0], 30],
  side: [[-30, 4, 0], [0, 0, 0], 30],
  right: [[30, 4, 0], [0, 0, 0], 30],
  rear: [[-4, 3, -16], [0, 0, -6], 30],
  ring: [[6, 5, -9], [0, 0.5, -5.3], 26],
  explode: [[30, 18, 20], [0, 0, -1], 34],
  chamfer: [[5, 4, 11], [0.6, 0.5, 6.4], 22],
};
const v = views[q.get('view') ?? 'hero'];
if (q.get('cam')) { v[0] = q.get('cam')!.split(',').map(Number); v[1] = (q.get('tgt') ?? '0,0,0').split(',').map(Number); v[2] = +(q.get('fov') ?? 30); }
camera.position.fromArray(v[0]); controls.target.fromArray(v[1]); camera.fov = v[2]; camera.updateProjectionMatrix();
dev.setExplode(+(q.get('explode') ?? 0));
dev.setLaser(+(q.get('laser') ?? 0));
if (q.get('finish') === 'bone') dev.setFinish('bone');
dev.display.draw(q.get('mode') as any ?? 'distance', 4271.6, 1);
dev.ring.rotation.z = +(q.get('ring') ?? 0);
const bg = q.get('bg') ?? 'dark';
post.comp.uniforms.uEdge.value = bg === 'paper' ? 99999 : -1;
post.comp.uniforms.uGrid.value = +(q.get('grid') ?? 1);
if (q.get('grain') === '0') post.comp.uniforms.uGrain.value = 0;
if (q.get('paper')) post.comp.uniforms.uPaper.value.set('#' + q.get('paper'));
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  post.setSize(Math.round(innerWidth * dpr), Math.round(innerHeight * dpr), dpr);
}
resize(); addEventListener('resize', resize);
(window as any).lab = { dev, camera, controls, post, scene };
renderer.setAnimationLoop((t) => { controls.update(); post.comp.uniforms.uTime.value = t / 1000; post.render(scene, camera); });
