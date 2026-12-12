import * as THREE from 'three';
import { CONFIG } from '../config';

/**
 * A tiny "reflection studio" that mirrors the rotunda's lighting: dark
 * ceiling, bright oculus, window slits, a warm floor bounce, plus two long
 * gallery strip-lights that draw crisp highlights along chrome and lens edges.
 * Prefiltered once with PMREM and used as scene.environment.
 */
export function buildEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(20, 64, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 floorC = vec3(0.43, 0.415, 0.4);
          vec3 wallC = vec3(0.285, 0.3, 0.325);
          vec3 ceilC = vec3(0.064, 0.072, 0.086);
          vec3 c = y < 0.0 ? mix(wallC, floorC, smoothstep(0.0, -0.35, y)) : mix(wallC, ceilC, smoothstep(0.05, 0.5, y));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  scene.add(dome);

  const sun = CONFIG.palette.sun;
  const bright = (v: number, warm = true) =>
    new THREE.MeshBasicMaterial({ color: warm ? new THREE.Color(v * sun[0], v * sun[1], v * sun[2]) : new THREE.Color(v * 0.94, v * 0.98, v * 1.05), side: THREE.DoubleSide });

  // oculus
  const oc = new THREE.Mesh(new THREE.CircleGeometry(4.5, 48), bright(7));
  oc.position.set(CONFIG.room.oculus.x * 2, 15, CONFIG.room.oculus.z * 2);
  oc.lookAt(0, 0, 0);
  scene.add(oc);

  // window slits behind
  for (let i = 0; i < 7; i++) {
    const a = THREE.MathUtils.degToRad(-158 + i * 3.2);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 2.2), bright(3.2));
    m.position.set(Math.cos(a) * 15, 2.5, Math.sin(a) * 15);
    m.lookAt(0, 0, 0);
    scene.add(m);
  }

  // gallery strip lights (front + top) for crisp linear highlights
  const strip1 = new THREE.Mesh(new THREE.PlaneGeometry(26, 0.5), bright(4.5, false));
  strip1.position.set(0, 7, 12);
  strip1.lookAt(0, 0, 0);
  scene.add(strip1);
  const strip2 = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 18), bright(2.4, false));
  strip2.position.set(-13, 4, 4);
  strip2.lookAt(0, 0, 0);
  scene.add(strip2);
  const soft = new THREE.Mesh(new THREE.PlaneGeometry(7, 4), bright(0.8));
  soft.position.set(10, 2, 9);
  soft.lookAt(0, 0, 0);
  scene.add(soft);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  });
  return rt.texture;
}
