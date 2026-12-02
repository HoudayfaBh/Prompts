import * as THREE from 'three';

/** A dark product studio: long strip boxes and one large key, baked into a PMREM environment. */
export function studioEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.MeshBasicMaterial({ color: 0x050506, side: THREE.BackSide }));
  scene.add(room);
  const box = (w: number, h: number, pos: [number, number, number], look: [number, number, number], k: number, tint = [1, 1, 1]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint[0] * k, tint[1] * k, tint[2] * k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(...look); scene.add(m);
    return m;
  };
  // overhead key, slightly forward
  box(14, 5, [0, 12, 3], [0, 0, 0], 3.4);
  // left tall strip
  box(1.6, 16, [-13, 2, 2], [0, 0, 0], 14.0);
  box(1.2, 14, [-9, 2, -11], [0, 0, 0], 9.0, [0.93, 0.97, 1]);
  // right rear strip (rim)
  box(1.2, 16, [12, 3, -8], [0, 0, 0], 14, [1, 0.97, 0.93]);
  // low front fill
  box(18, 2.5, [0, -2, 14], [0, 0, 0], 0.5);
  // floor bounce
  box(30, 30, [0, -14, 0], [0, 0, 0], 0.3, [1, 0.98, 0.95]);
  // a small hot card for sparkle on chamfers
  box(2.5, 2.5, [8, 9, 9], [0, 0, 0], 9);
  // horizon line ring: a thin band all round gives long reflections on the cylinder
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 0.6, 64, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.28, 0.28, 0.28), side: THREE.BackSide }));
  ring.position.y = 1.5; scene.add(ring);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(scene, 0.015, 0.1, 100, { size: 512 });
  pmrem.dispose();
  return rt.texture;
}
