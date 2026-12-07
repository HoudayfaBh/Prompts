// ELSEWHERE — a plain render of the house from a photograph station.
// It is only the composition guide handed to the image model; the page itself never shows it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildHouse, SLOTS, frameGeometry, A, B, LY, VZ1 } from './house';
import { STATIONS } from './path';

export function floorTexture() {
  const S = 2048, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d9d1c2'; g.fillRect(0, 0, S, S);
  const ring = (k: number, w: number, col: string) => { g.beginPath(); g.ellipse(S / 2, S / 2, (S / 2) * k, (S / 2) * k, 0, 0, Math.PI * 2); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  ring(0.955, 26, '#2b2522');
  ring(0.9, 8, '#2b2522');
  ring(0.36, 18, '#2b2522');
  ring(0.3, 6, '#2b2522');
  // a star of eight points in the middle
  g.save(); g.translate(S / 2, S / 2); g.fillStyle = '#2b2522';
  for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(0, -S * 0.27); g.lineTo(S * 0.035, 0); g.lineTo(0, S * 0.02); g.lineTo(-S * 0.035, 0); g.closePath(); g.fill(); }
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
/** Coffers for the dome: 24 round, 4 rows, gilt ribs. */
export function domeTexture() {
  const Wd = 4096, H = 640, c = document.createElement('canvas'); c.width = Wd; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e9e0cc'; g.fillRect(0, 0, Wd, H);
  const cols = 24, rows = 4, cw = Wd / cols;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const y0 = (H * j) / rows, y1 = (H * (j + 1)) / rows, k = 0.86 - j * 0.08;
    const x0 = i * cw + cw * (1 - k) / 2, w = cw * k, pad = (y1 - y0) * 0.12;
    g.fillStyle = '#b9ab90'; g.fillRect(x0, y0 + pad, w, y1 - y0 - 2 * pad);
    g.fillStyle = '#d3c5a8'; g.fillRect(x0 + w * 0.12, y0 + pad * 2, w * 0.76, y1 - y0 - 4 * pad);
    g.fillStyle = '#b08a3e'; g.beginPath(); g.arc(x0 + w / 2, (y0 + y1) / 2, Math.min(w, y1 - y0) * 0.12, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#b08a3e';
  for (let i = 0; i < cols; i++) g.fillRect(i * cw - 5, 0, 10, H);
  g.fillRect(0, H - 22, Wd, 22);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
  return t;
}
/** Sunk panels for the underside of the stair, one every 1.6 m. */
export function soffitTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e6dece'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#c9bea6'; g.fillRect(40, 36, 432, 184);
  g.fillStyle = '#ddd3bf'; g.fillRect(58, 54, 396, 148);
  g.strokeStyle = '#b5a888'; g.lineWidth = 6; g.strokeRect(80, 76, 352, 104);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 1.6, 1);
  return t;
}
export function addFloorUV(g: THREE.BufferGeometry, sx: number, sz: number, ox = 0, oz = 0) {
  const p = g.getAttribute('position'); const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - ox) / (2 * sx) + 0.5; uv[i * 2 + 1] = (p.getZ(i) - oz) / (2 * sz) + 0.5; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export function renderGuide(canvas: HTMLCanvasElement, id: string, flat = false) {
  const W = 2048, H = 1365;
  canvas.width = W; canvas.height = H; canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(W, H, false);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0c0d12');
  const pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.18;

  const house = buildHouse();
  addFloorUV(house.floor, A, B);
  const mats: Record<string, THREE.Material> = {
    wall: new THREE.MeshStandardMaterial({ color: '#8a2a1c', roughness: 0.55 }),
    floor: new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.25 }),
    tread: new THREE.MeshStandardMaterial({ color: '#e4dccb', roughness: 0.6 }),
    riser: new THREE.MeshStandardMaterial({ color: '#cfc6b3', roughness: 0.6 }),
    soffit: new THREE.MeshStandardMaterial({ map: soffitTexture(), roughness: 0.7 }),
    parapet: new THREE.MeshStandardMaterial({ color: '#ddd4c2', roughness: 0.6 }),
    cap: new THREE.MeshStandardMaterial({ color: '#cbbfa8', roughness: 0.45 }),
    ceiling: new THREE.MeshStandardMaterial({ map: domeTexture(), roughness: 0.6, metalness: 0.1 }),
    band: new THREE.MeshStandardMaterial({ color: '#d9cfbb', roughness: 0.6 }),
    cornice: new THREE.MeshStandardMaterial({ color: '#e6dcc6', roughness: 0.55 }),
    plinth: new THREE.MeshStandardMaterial({ color: '#d4c9b3', roughness: 0.55 }),
    urn: new THREE.MeshStandardMaterial({ color: '#cfc3ab', roughness: 0.5 }),
    portal: new THREE.MeshStandardMaterial({ color: '#d8ccb4', roughness: 0.6 }),
    lantern: new THREE.MeshBasicMaterial({ color: '#4d6aa3' }),
    sky: new THREE.MeshBasicMaterial({ color: '#5f7db8' }),
    vfloor: new THREE.MeshStandardMaterial({ color: '#1d1a18', roughness: 0.18 }),
    vwall: new THREE.MeshStandardMaterial({ color: '#cfc4ae', roughness: 0.7 }),
    vault: new THREE.MeshStandardMaterial({ color: '#d8cdb7', roughness: 0.75 }),
    door: new THREE.MeshStandardMaterial({ color: '#16130f', roughness: 0.3 }),
  };
  if (flat) {
    r.toneMapping = THREE.NoToneMapping; scene.environment = null; scene.background = new THREE.Color('#808080');
    for (const k of Object.keys(mats)) mats[k] = new THREE.MeshBasicMaterial({ color: k === 'wall' ? '#ff0000' : k === 'lantern' || k === 'sky' ? '#808080' : '#ffffff' });
  }
  for (const [k, g] of Object.entries(house)) {
    const m = new THREE.Mesh(g, mats[k]); (m.material as THREE.Material).side = THREE.DoubleSide;
    m.castShadow = ['tread', 'riser', 'soffit', 'parapet', 'cap'].includes(k); m.receiveShadow = true;
    scene.add(m);
  }
  // pictures: gilt frames, grey canvases, a brass light over each
  const gilt = new THREE.MeshStandardMaterial({ color: '#c49a48', metalness: 0.85, roughness: 0.32, side: THREE.DoubleSide });
  const cloth = new THREE.MeshStandardMaterial({ color: '#77736b', roughness: 0.9 });
  const brass = new THREE.MeshStandardMaterial({ color: '#b08a4a', metalness: 0.8, roughness: 0.3 });
  for (const s of SLOTS) {
    const g = new THREE.Group();
    if (flat) { gilt.color.set('#808080'); cloth.color.set('#808080'); brass.color.set('#808080'); for (const m of [gilt, cloth, brass]) { m.metalness = 0; m.emissive.set('#808080'); m.roughness = 1; } }
    const basis = new THREE.Matrix4().makeBasis(s.r, new THREE.Vector3(0, 1, 0), s.n);
    g.quaternion.setFromRotationMatrix(basis); g.position.copy(s.c);
    g.add(new THREE.Mesh(frameGeometry(s.iw, s.ih), gilt));
    const cv = new THREE.Mesh(new THREE.PlaneGeometry(s.iw, s.ih), cloth); cv.position.z = 0.02; g.add(cv);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, Math.min(0.7, s.iw * 0.55), 16), brass); bar.rotation.z = Math.PI / 2; bar.position.set(0, s.hh + 0.1, 0.2); g.add(bar);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.2), brass); arm.position.set(0, s.hh + 0.07, 0.1); g.add(arm);
    const L = new THREE.PointLight('#ffd9a8', 2.4, 3.2, 2); L.position.set(0, s.hh + 0.05, 0.32); g.add(L);
    scene.add(g);
  }
  // light: blue from the lantern, warm cornice uplights, and the vestibule lamps
  scene.add(new THREE.HemisphereLight('#7f93c4', '#4a2418', 0.55));
  const spot = new THREE.SpotLight('#a9bde6', 900, 30, 0.75, 0.7, 2);
  spot.position.set(0, LY + 1, 0); spot.target.position.set(0, 0, 0); spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0004;
  scene.add(spot, spot.target);
  for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2; const L = new THREE.PointLight('#ffcf9a', 30, 9, 2); L.position.set(A * 0.86 * Math.cos(t), 13.8, B * 0.86 * Math.sin(t)); scene.add(L); }
  for (const z of [8, 12]) { const L = new THREE.PointLight('#ffd2a0', 8, 7, 2); L.position.set(0, 5.4, z); scene.add(L); }
  const L = new THREE.PointLight('#ffd2a0', 40, 12, 2); L.position.set(0, 3.5, 0); scene.add(L);
  void VZ1;

  const S = STATIONS.find((s) => s.id === id) ?? STATIONS[0];
  const cam = new THREE.PerspectiveCamera(S.fovY, W / H, 0.05, 200);
  const P = S.pose, cp = Math.cos(P.p);
  cam.position.set(P.x, P.y, P.z);
  cam.lookAt(P.x + cp * Math.cos(P.a), P.y + Math.sin(P.p), P.z + cp * Math.sin(P.a));
  r.render(scene, cam);
  return { station: S };
}
