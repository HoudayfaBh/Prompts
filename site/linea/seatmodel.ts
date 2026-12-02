// A seat made with Higgsfield (GPT Image 2.6 picture -> Hunyuan3D v3), cut from 40 000 to 7 000 triangles and
// 4096 to 1024 px textures by art/linea/simplify-seat.mjs and pack-seat-tex.py. One mesh, instanced for every seat
// of a class. The colour texture carries a leather mask in alpha: the seat states (taken, hover, yours) tint only
// the leather and leave the wood, shell and metal as they are.
import * as THREE from 'three';

export interface SeatModel { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }

const base = () => import.meta.env.BASE_URL.replace(/^\.\//, '../') + 'linea/';

/** width: seat width in metres the model is scaled to */
export async function loadSeatModel(name: string, width: number, renderer: THREE.WebGLRenderer): Promise<SeatModel> {
  const [buf, color, normal, mr] = await Promise.all([
    fetch(`${base()}${name}.bin`).then((r) => r.arrayBuffer()),
    ...['color', 'normal', 'mr'].map((k) => new THREE.TextureLoader().loadAsync(`${base()}${name}-${k}.webp`)),
  ]);
  const [vc, ic] = new Uint32Array(buf, 0, 2);
  let o = 8;
  const pos = new Float32Array(buf, o, vc * 3); o += vc * 12;
  const nrm = new Int8Array(buf, o, vc * 4); o += vc * 4;
  const uv = new Uint16Array(buf, o, vc * 2); o += vc * 4;
  const idx = new Uint16Array(buf, o, ic);

  // The file is z-up with the front along +y. Turn it to the seat's frame: front +x, up +y, width along z.
  const p = new Float32Array(vc * 3), n = new Float32Array(vc * 3), t = new Float32Array(vc * 2);
  for (let i = 0; i < vc; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    p[i * 3] = y; p[i * 3 + 1] = -z; p[i * 3 + 2] = -x;
    const nx = nrm[i * 4] / 127, ny = nrm[i * 4 + 1] / 127, nz = nrm[i * 4 + 2] / 127;
    n[i * 3] = ny; n[i * 3 + 1] = -nz; n[i * 3 + 2] = -nx;
    t[i * 2] = uv[i * 2] / 65535; t[i * 2 + 1] = uv[i * 2 + 1] / 65535;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(t, 2));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
  // stand it on y = 0, centre it, scale it to the seat width
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const k = width / (bb.max.z - bb.min.z);
  g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  g.scale(k, k, k);
  g.translate(0.04, 0, 0);
  g.computeBoundingSphere();

  for (const tex of [color, normal, mr]) {
    tex.flipY = false; // glTF texture convention
    tex.anisotropy = 8;
  }
  color.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({
    map: color, normalMap: normal, roughnessMap: mr, metalnessMap: mr, roughness: 1, metalness: 1,
    normalScale: new THREE.Vector2(0.8, 0.8),
  });
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      /* glsl */ `
      #if defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR )
      {
        // the leather mask is in the colour texture's alpha; white instance colour = the seat as made
        float leather = texture2D(map, vMapUv).a;
        vec3 tint = vec3(vColor.rgb);
        float w = clamp(length(tint - vec3(1.0)) * 2.5, 0.0, 1.0);
        float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        vec3 recolored = tint * clamp(lum / 0.16, 0.35, 1.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, recolored, leather * w);
      }
      #endif
      diffuseColor.a = 1.0;`,
    );
  };
  renderer.initTexture(color); renderer.initTexture(normal); renderer.initTexture(mr);
  return { geometry: g, material };
}
