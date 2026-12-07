// The studio the pens reflect: a warm room with two tall softboxes in front, thin rim strips behind and a
// low top light. Tall boxes give the long upright highlights that make a turned barrel read as round.
import * as THREE from 'three';

export function studio(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.SphereGeometry(50, 64, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {},
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP;
        void main(){
          float h = normalize(vP).y;
          vec3 top = vec3(0.62, 0.57, 0.51), mid = vec3(0.36, 0.32, 0.29), low = vec3(0.17, 0.14, 0.12);
          vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.7)) : mix(mid, low, pow(-h, 0.5));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  scene.add(room);
  const box = (w: number, h: number, pos: [number, number, number], color: string, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); scene.add(m);
  };
  box(3.2, 22, [-9, 1, 9], '#fff1de', 7.5);   // key, front left
  box(4.5, 22, [10, 0, 7], '#ffe9d6', 2.6);   // fill, front right
  box(1.2, 22, [-11, 0, -7], '#ffe6cf', 4.5); // rim strips behind
  box(1.2, 22, [11, 0, -6], '#fff2e2', 4.0);
  box(14, 5, [0, 14, 2], '#fff6ea', 1.6);     // top
  box(10, 3, [0, -9, 8], '#d9b99a', 0.7);     // warm bounce from the table
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0.015);
  pm.dispose();
  return rt.texture;
}
