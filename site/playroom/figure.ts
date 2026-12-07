// The PLAYROOM bear: one designer figure built from rounded blocks, in figure
// space (feet on y = 0, about 1 unit tall, facing +z). Every part is baked into
// that space so a pattern projected from three sides runs on across the joins,
// the way a print runs over a real vinyl figure.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const HEIGHT = 1.04;
const ni = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

const place = (g: THREE.BufferGeometry, x: number, y: number, z = 0, rz = 0, rx = 0) => {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)),
    new THREE.Vector3(1, 1, 1),
  );
  g.applyMatrix4(m);
  return g;
};

// Wider at the hips than the shoulders.
const taper = (g: THREE.BufferGeometry, top: number, bottom: number) => {
  const p = g.attributes.position as THREE.BufferAttribute;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) - min.y) / (max.y - min.y);
    p.setX(i, p.getX(i) * THREE.MathUtils.lerp(bottom, top, t));
  }
  g.computeVertexNormals();
  return g;
};

// A disc with a soft rounded rim, its axis along z.
const disc = (r: number, t: number, e: number, seg: number) => {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, -t / 2)];
  const n = 8;
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI;
    pts.push(new THREE.Vector2(r - e + Math.cos(a) * e, Math.sin(a) * (t / 2)));
  }
  pts.push(new THREE.Vector2(0, t / 2));
  const g = new THREE.LatheGeometry(pts, seg);
  g.rotateX(Math.PI / 2);
  return g;
};

export interface Parts { head: THREE.BufferGeometry; body: THREE.BufferGeometry; limbs: THREE.BufferGeometry; ears: THREE.BufferGeometry }

export function figureParts(lite = false): Parts {
  const s = lite ? 3 : 5;
  const head = place(new RoundedBoxGeometry(0.56, 0.42, 0.44, s, 0.135), 0, 0.775);
  const ear = (x: number) => place(disc(0.105, 0.08, 0.035, lite ? 20 : 32), x, 0.975, -0.03);
  const ears = mergeGeometries([ear(-0.185), ear(0.185)].map(ni));

  const torso = place(taper(new RoundedBoxGeometry(0.28, 0.25, 0.19, s, 0.055), 0.88, 1.1), 0, 0.435);
  const neck = place(new THREE.CylinderGeometry(0.075, 0.08, 0.06, 24), 0, 0.575);
  const pelvis = place(new RoundedBoxGeometry(0.31, 0.08, 0.2, s, 0.035), 0, 0.3);
  const body = mergeGeometries([torso, neck, pelvis].map(ni));

  const arm = (side: number) => {
    const upper = new THREE.CapsuleGeometry(0.05, 0.13, 6, 20);
    upper.translate(0, -0.08, 0);
    const hand = new THREE.CylinderGeometry(0.056, 0.056, 0.06, 20);
    hand.translate(0, -0.19, 0.0);
    const g = mergeGeometries([upper.toNonIndexed(), hand.toNonIndexed()]);
    return place(g, side * 0.165, 0.535, 0, side * 0.17);
  };
  const leg = (side: number) => {
    const shin = place(new RoundedBoxGeometry(0.14, 0.27, 0.18, s, 0.04), side * 0.077, 0.15);
    const foot = place(new RoundedBoxGeometry(0.145, 0.075, 0.215, s, 0.035), side * 0.077, 0.0375, 0.02);
    return [shin, foot];
  };
  const limbs = mergeGeometries([arm(-1), arm(1), ...leg(-1), ...leg(1)].map(ni));
  for (const g of [head, ears, body, limbs]) g.computeBoundingSphere();
  return { head: ni(head), body, limbs, ears };
}

// Patterns are projected from the figure's three axes (object space), blended by
// the normal, so any flat artwork wraps the whole figure without UVs.
export function triplanar(mat: THREE.MeshPhysicalMaterial, scale: number, offset = new THREE.Vector2()) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTri = { value: scale };
    sh.uniforms.uTriOff = { value: offset };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOP;\nvarying vec3 vON;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;\nvON = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOP;\nvarying vec3 vON;\nuniform float uTri;\nuniform vec2 uTriOff;')
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec3 tw = pow(abs(normalize(vON)), vec3(6.0));
          tw /= (tw.x + tw.y + tw.z);
          vec3 q = vOP * uTri;
          vec4 tx = texture2D(map, vec2(q.z * sign(vON.x), q.y) + uTriOff);
          vec4 ty = texture2D(map, vec2(q.x, q.z * sign(vON.y)) + uTriOff + 0.37);
          vec4 tz = texture2D(map, vec2(q.x * sign(vON.z), q.y) + uTriOff);
          diffuseColor *= tx * tw.x + ty * tw.y + tz * tw.z;
        #endif
      `);
  };
  mat.customProgramCacheKey = () => `tri${scale}`;
  return mat;
}
