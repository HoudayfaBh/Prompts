// The stage: a lake at dawn, a low bridge across it, lamps running off to the horizon, the Alps behind.
// The train's reflection comes from a mirror pass (see Mirror) that renders only layer 1: train, bridge, lamps.
import * as THREE from 'three';
import { RAIL_Y, trackPoints } from './layout';

export const DECK_Y = RAIL_Y - 0.2;        // top of the bridge deck
export const WATER_Y = DECK_Y - 2.6;
export const REFLECT = 1;                   // layer for things that show in the water

// Shared by the sky and the water: the dawn photograph as a cylinder at infinity.
export const sky = {
  tSky: { value: null as THREE.Texture | null },
  uAz: { value: 0 },                        // azimuth of the middle of the picture
  uHorizonCol: { value: new THREE.Color('#2c3550') },
  uTopCol: { value: new THREE.Color('#0d1636') },
};

const skyFn = /* glsl */ `
uniform sampler2D tSky;
uniform float uAz;
uniform vec3 uHorizonCol, uTopCol;
// direction -> the photograph: 83 degrees across, the far water line 10.5% up the picture
vec3 skyAt(vec3 d, float lod) {
  float a = atan(d.x, -d.z) - uAz;
  a = atan(sin(a), cos(a));
  float e = asin(clamp(d.y, -1.0, 1.0));
  const float H = 1.45;
  float u = 0.5 + a / H;
  float v = 0.105 + e / (H / 2.33);
  u = abs(u); u = 1.0 - abs(1.0 - mod(u, 2.0));
  vec3 c = textureLod(tSky, vec2(u, clamp(v, 0.002, 0.998)), lod).rgb;
  c = mix(c, uTopCol, smoothstep(0.95, 1.3, v));
  c = mix(c, uHorizonCol * 0.6, smoothstep(0.09, -0.04, v));
  return c;
}`;

export function skyDome() {
  const m = new THREE.ShaderMaterial({
    uniforms: sky,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${skyFn}
      varying vec3 vW;
      void main(){ vec3 d = normalize(vW - cameraPosition); gl_FragColor = vec4(skyAt(d, 0.0), 1.0); }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), m);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  dome.onBeforeRender = (_r, _s, cam) => { dome.position.copy(cam.position); dome.updateMatrixWorld(); };
  return dome;
}

/** Renders layer 1 seen from below the water, at reduced size. */
export class Mirror {
  rt: THREE.WebGLRenderTarget;
  cam = new THREE.PerspectiveCamera();
  matrix = new THREE.Matrix4();
  constructor(private scale: number) {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
    this.cam.layers.set(REFLECT);
  }
  setSize(w: number, h: number) { this.rt.setSize(Math.max(1, Math.floor(w * this.scale)), Math.max(1, Math.floor(h * this.scale))); }
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const c = this.cam;
    // mirror the camera in the plane y = WATER_Y
    const pos = camera.position.clone(); pos.y = 2 * WATER_Y - pos.y;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); fwd.y *= -1;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion); up.y *= -1;
    c.position.copy(pos); c.up.copy(up); c.lookAt(pos.clone().add(fwd));
    c.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix);
    c.projectionMatrix.elements[8] *= -1; c.projectionMatrix.elements[12] *= -1;
    // oblique near plane at the water so nothing below it shows
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_Y).applyMatrix4(c.matrixWorldInverse);
    const cp = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = c.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(cp.x) + p[8]) / p[0], (Math.sign(cp.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    cp.multiplyScalar(2 / cp.dot(q));
    p[2] = cp.x; p[6] = cp.y; p[10] = cp.z + 1 - 0.003; p[14] = cp.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);

    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(null);
    renderer.setClearColor(cc, ca);
  }
}

export function water(mirror: Mirror | null) {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...sky,
      tMirror: { value: mirror ? mirror.rt.texture : null },
      uMirrorM: { value: mirror ? mirror.matrix : new THREE.Matrix4() },
      uHasMirror: { value: mirror ? 1 : 0 },
      uTime: { value: 0 },
    },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${skyFn}
      uniform sampler2D tMirror; uniform mat4 uMirrorM; uniform float uHasMirror, uTime;
      varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec3 v = normalize(vW - cameraPosition);
        float dist = length(vW.xz - cameraPosition.xz);
        // a slow swell: two layers of noise, stretched along the shore
        float t = uTime * 0.3;
        vec2 p = vW.xz * vec2(0.09, 0.35);
        vec2 g = vec2(n(p + vec2(t, 0.0)) - n(p + vec2(0.0, t * 0.7) + 7.3),
                      n(p * 2.1 - vec2(t * 0.6, 0.0) + 3.1) - n(p * 1.7 + vec2(0.0, t) + 1.7));
        g *= 0.011 * exp(-dist / 260.0);
        vec3 nrm = normalize(vec3(g.x, 1.0, g.y));
        vec3 r = reflect(v, nrm);
        vec3 col = skyAt(r, 1.0) * 0.8;
        if (uHasMirror > 0.5) {
          vec4 pr = uMirrorM * vec4(vW, 1.0);
          vec2 uv = pr.xy / pr.w + g * vec2(0.8, 2.6);
          vec4 m = vec4(0.0);
          for (int i = 0; i < 5; i++) m += texture2D(tMirror, uv + vec2(0.0, (float(i) - 2.0) * 0.0018));
          m *= 0.2;
          col = mix(col, m.rgb / max(m.a, 0.001) * 0.8, clamp(m.a, 0.0, 1.0));
        }
        float cosT = max(-v.y, 0.0);
        float F = 0.03 + 0.97 * pow(1.0 - cosT, 5.0);
        vec3 deep = vec3(0.01, 0.016, 0.03);
        col = mix(deep, col, clamp(0.5 + F * 0.6, 0.0, 1.0));
        col = mix(col, skyAt(vec3(r.x, max(r.y, 0.0), r.z), 3.0) * 0.8, smoothstep(400.0, 2600.0, dist));
        gl_FragColor = vec4(col, 1.0);
      }`,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(2800, 96).rotateX(-Math.PI / 2), m);
  mesh.position.y = WATER_Y;
  return mesh;
}

export interface World { group: THREE.Group; water: THREE.Mesh; dome: THREE.Mesh }

export function buildWorld(light: boolean, mirror: Mirror | null): World {
  const group = new THREE.Group();
  const dome = skyDome();
  group.add(dome);
  const w = water(mirror);
  group.add(w);

  const path = trackPoints(light ? 2 : 1);
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x6a6e76, roughness: 0.85 });
  const deck = ribbon(path, [[-2.7, DECK_Y - 0.75], [-2.75, DECK_Y], [2.75, DECK_Y], [2.7, DECK_Y - 0.75]], deckMat);
  group.add(deck);
  group.add(ribbon(path, [[-1.75, DECK_Y + 0.001], [-1.65, RAIL_Y - 0.2], [1.65, RAIL_Y - 0.2], [1.75, DECK_Y + 0.001]], new THREE.MeshStandardMaterial({ color: 0x86827a, roughness: 1 })));
  const railMat = new THREE.MeshStandardMaterial({ color: 0xc8c6c0, roughness: 0.3, metalness: 0.6 });
  for (const s of [-0.72, 0.72]) group.add(ribbon(path, [[s - 0.04, RAIL_Y - 0.15], [s - 0.035, RAIL_Y], [s + 0.035, RAIL_Y], [s + 0.04, RAIL_Y - 0.15]], railMat));

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const along = (pts: THREE.Vector3[], i: number) => {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)];
    return b.clone().sub(a).normalize();
  };
  // sleepers, only near the train
  const sleepers = trackPoints(0.65).filter((p) => p.length() < 260);
  const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.1, 2.5), new THREE.MeshStandardMaterial({ color: 0x9a968d, roughness: 0.9 }), sleepers.length);
  sleepers.forEach((p, i) => {
    const t = along(sleepers, i);
    q.setFromAxisAngle(up, Math.atan2(t.x, t.z) - Math.PI / 2);
    m4.compose(new THREE.Vector3(p.x, RAIL_Y - 0.2, p.z), q, new THREE.Vector3(1, 1, 1));
    sl.setMatrixAt(i, m4);
  });
  sl.receiveShadow = true;
  group.add(sl);

  // piers
  const pierPts = trackPoints(34);
  const piers = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.75, 0.9, 1, 16).translate(0, 0.5, 0), deckMat, pierPts.length);
  pierPts.forEach((p, i) => {
    m4.compose(new THREE.Vector3(p.x, WATER_Y - 0.5, p.z), q.identity(), new THREE.Vector3(1, DECK_Y - 0.75 - WATER_Y + 0.5, 1));
    piers.setMatrixAt(i, m4);
  });
  group.add(piers);

  // lamps on both edges of the deck, warm, all the way to the horizon
  const lampPts = trackPoints(12);
  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 10, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(6.0, 3.6, 1.8) }), lampPts.length * 2);
  lampPts.forEach((p, i) => {
    const t = along(lampPts, i);
    const side = new THREE.Vector3(-t.z, 0, t.x);
    for (const s of [0, 1]) {
      const o = p.clone().addScaledVector(side, s ? 2.62 : -2.62);
      m4.compose(new THREE.Vector3(o.x, DECK_Y + 0.08, o.z), q.identity(), new THREE.Vector3(1, 1, 1));
      lamps.setMatrixAt(i * 2 + s, m4);
    }
  });
  lamps.frustumCulled = false;
  group.add(lamps);

  for (const o of [deck, piers, lamps]) o.layers.enable(REFLECT);
  return { group, water: w, dome };
}

/** Extrude a cross-section (offset across the track, height) along a path. */
function ribbon(path: THREE.Vector3[], section: [number, number][], mat: THREE.Material) {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = section.length;
  path.forEach((p, i) => {
    const a = path[Math.max(i - 1, 0)], b = path[Math.min(i + 1, path.length - 1)];
    const t = b.clone().sub(a).normalize();
    const side = new THREE.Vector3(-t.z, 0, t.x);
    for (const [o, y] of section) pos.push(p.x + side.x * o, y, p.z + side.z * o);
    if (i > 0) for (let k = 0; k < n - 1; k++) {
      const a0 = (i - 1) * n + k, b0 = i * n + k;
      idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  (m.material as THREE.Material).side = THREE.DoubleSide;
  return m;
}
