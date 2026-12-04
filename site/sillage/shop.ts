// The dark studio: four flacons on a slow carousel. The one in front turns in the light;
// its neighbours wait smaller in the dark on either side.
import * as THREE from 'three';
import { SCENTS, makeBottle, studioEnv, syncGlass } from './bottle';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

export function createShop(canvas: HTMLCanvasElement, o: { lite: boolean }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const dpr = o.lite ? Math.min(1.5, devicePixelRatio) : Math.min(2, devicePixelRatio);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.environment = studioEnv(renderer, 'dark');
  const cam = new THREE.PerspectiveCamera(24, 1, 1, 300);

  // a pool of warm light on the floor under the front bottle
  const pool = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!; const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,236,214,0.55)'); gr.addColorStop(0.45, 'rgba(255,228,200,0.16)'); gr.addColorStop(1, 'rgba(255,228,200,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2;
    return m;
  })();
  scene.add(pool);
  const tint = pool.clone();
  tint.material = (pool.material as THREE.MeshBasicMaterial).clone();
  scene.add(tint);

  const bottles = SCENTS.map((s) => {
    const b = makeBottle(s, o.lite);
    scene.add(b);
    const mats: THREE.MeshPhysicalMaterial[] = [];
    b.traverse((n) => { const m = (n as THREE.Mesh).material as THREE.MeshPhysicalMaterial; if (m?.isMeshPhysicalMaterial) mats.push(m); });
    const base = mats.map((m) => m.envMapIntensity);
    return { b, mats, base, spin: Math.random() * 6 };
  });

  let w = 1, h = 1;
  let fs = 0;
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };

  function resize(W: number, H: number) {
    w = W; h = H;
    renderer.setSize(W, H, false);
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
  }
  function pointer(x: number, y: number) { ptr.x = x; ptr.y = y; }

  /** f: continuous position 0..3 from the scroll. */
  function frame(dt: number, f: number) {
    fs = damp(fs, f, 7, dt);
    ptr.sx = damp(ptr.sx, ptr.x, 3, dt); ptr.sy = damp(ptr.sy, ptr.y, 3, dt);
    const wide = w / h;
    const phone = wide < 0.8;
    const gap = phone ? 4.6 : 6.4;
    bottles.forEach((B, i) => {
      const off = i - fs, a = Math.abs(off), sg = Math.sign(off);
      const near = smooth(clamp(a));
      B.b.visible = a < 1.9;
      const x = sg * (Math.min(a, 1) * gap + Math.max(0, a - 1) * gap * 0.55);
      B.b.position.set(x, phone ? -near * 0.6 : near * 0.9, -near * 11);
      const sc = (phone ? 0.78 : 1) * (1 - near * 0.4);
      B.b.scale.setScalar(sc);
      B.spin += dt * (0.28 + (1 - near) * 0.1);
      B.b.rotation.set(0.05 + ptr.sy * 0.06 * (1 - near), 0.45 + Math.sin(B.spin) * 0.55 + off * 1.1 + ptr.sx * 0.35 * (1 - near), 0);
      const lit = 1 - near * 0.62 - Math.max(0, a - 1) * 0.6;
      (B.b.userData.glass as THREE.ShaderMaterial).uniforms.uExposure.value = Math.max(0.05, lit);
      B.mats.forEach((m, k) => (m.envMapIntensity = B.base[k] * Math.max(0.05, lit)));
    });
    const front = Math.round(clamp(fs, 0, 3));
    pool.position.set(0, -5.4 * (phone ? 0.8 : 1), 0.5); pool.scale.set(22, 11, 1);
    tint.position.set(-1.6, -5.38, 2.4); tint.scale.set(10, 6, 1);
    (tint.material as THREE.MeshBasicMaterial).color.set(SCENTS[front].juice).multiplyScalar(0.9);

    const D = phone ? 60 : 50;
    const cx = phone ? -1.8 : 0.9, cy = phone ? -3.2 : -0.6;
    cam.position.set(cx + ptr.sx * 0.8, cy + 3.6 - ptr.sy * 0.5, D);
    cam.lookAt(cx, cy, 0);
    cam.updateMatrixWorld();
    for (const B of bottles) if (B.b.visible) syncGlass(B.b, cam, 'dark', null);
    renderer.render(scene, cam);
  }
  function warm() { renderer.compile(scene, cam); }
  return { resize, frame, pointer, warm };
}
