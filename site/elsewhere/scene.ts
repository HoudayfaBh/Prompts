// ELSEWHERE — the stair hall, rendered.
// Few materials, soft light: a warm cone from each picture light, a cool fall of light from the lantern,
// the shadow of each flight on the wall under it. The prints are the only pictures in the room.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildHouse, SLOTS, A, B, T0, T1, HT, WH, LY, VW, VS, zOval, frameGeometry, wallAt } from './house';
import { PRINTS } from './data';
import { type Pose } from './path';
import { addFloorUV, domeTexture, floorTexture } from './guide';

const NL = SLOTS.length;

// colours (sRGB): oxblood plaster, pale stone, old gold, night blue
const C = {
  wall: '#6a2a20', stone: '#dacdb4', floor: '#2a2320', ceiling: '#b9ab8f', vault: '#3a302a', door: '#0d0a08',
  gold: '#c79d4e', brass: '#b89155', night: '#6d86c4', sky: '#203a78', fog: '#0c0908',
};

type Kind = 'wall' | 'stone' | 'floor' | 'ceiling' | 'glass' | 'dark';
const KIND: Record<string, Kind> = {
  wall: 'wall', floor: 'floor', tread: 'stone', riser: 'stone', soffit: 'stone', parapet: 'stone', cap: 'stone',
  band: 'stone', cornice: 'stone', portal: 'stone', plinth: 'stone', urn: 'stone',
  ceiling: 'ceiling', lantern: 'glass', sky: 'glass', vfloor: 'floor', vwall: 'stone', vault: 'stone', door: 'dark',
};

export class World {
  r: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(52, 1, 0.05, 200);
  arch = new THREE.Group();
  canvases: THREE.Mesh[] = [];
  canvasMat: THREE.ShaderMaterial[] = [];
  mats: THREE.ShaderMaterial[] = [];
  glowArr = new Float32Array(NL);

  constructor(public canvas: HTMLCanvasElement, public lite: boolean) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.05;
    this.r.setClearColor(C.fog);
  }

  async load() {
    const house: Record<string, THREE.BufferGeometry> = buildHouse();
    house.wall = mergeGeometries([house.wall.index ? house.wall.toNonIndexed() : house.wall, archInfill()])!;
    addFloorUV(house.floor, A, B);
    const up = new THREE.Vector3(0, 1, 0);
    const lamps = SLOTS.map((s) => s.c.clone().addScaledVector(up, s.hh + 0.1).addScaledVector(s.n, 0.24));
    const aims = SLOTS.map((s, k) => s.c.clone().addScaledVector(s.n, 0.02).sub(lamps[k]).normalize());
    const shared = { uLamp: { value: lamps }, uAim: { value: aims }, uGlow: { value: this.glowArr }, uDim: { value: 0 } };
    const dome = domeTexture(), floor = floorTexture();
    for (const [k, g] of Object.entries(house)) {
      // no doorway at the top (a plain box read as unfinished) and no vestibule: the arch is plastered over below
      if (['portal', 'door', 'vfloor', 'vwall', 'vault'].includes(k)) continue;
      const kind = KIND[k] ?? 'stone';
      const base = k === 'wall' ? C.wall : kind === 'floor' ? C.floor : kind === 'ceiling' ? C.ceiling : kind === 'dark' ? (k === 'door' ? C.door : C.vault) : kind === 'glass' ? (k === 'sky' ? C.sky : C.night) : C.stone;
      const map = kind === 'ceiling' ? dome : k === 'floor' ? floor : null;
      const m = houseMaterial(shared, kind, new THREE.Color(base), map, k === 'riser' ? 0.74 : k === 'soffit' ? 0.7 : k === 'cap' ? 1.06 : k === 'vwall' || k === 'vault' ? 0.45 : 1);
      this.mats.push(m);
      this.arch.add(new THREE.Mesh(g, m));
    }
    // gilt frames and brass picture lights, modelled
    const fr = frameParts();
    const gilt = houseMaterial(shared, 'gold', new THREE.Color(C.gold), null, 1);
    this.mats.push(gilt);
    this.arch.add(new THREE.Mesh(fr.frames, gilt));
    this.scene.add(this.arch);

    // the prints, and each one's name on the wall below it
    for (const s of SLOTS) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: null }, uDim: { value: 0 }, uHide: { value: 0 }, uGlow: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `uniform sampler2D uMap; uniform float uDim, uHide, uGlow; varying vec2 vUv;
          void main(){
            vec3 c = texture2D(uMap, vUv).rgb;
            // lit from the brass lamp above: brightest at the top, falling away a little towards the foot
            float lamp = mix(.62, 1.0, smoothstep(-.1, .95, vUv.y)) * (1. - .16*pow(abs(vUv.x-.5)*2., 2.));
            c *= lamp * vec3(1., .95, .86) * (1. + .1*uGlow);
            c = mix(c, vec3(.02,.016,.014), uHide);
            gl_FragColor = vec4(c*(1.-uDim), 1.);
            #include <colorspace_fragment>
          }`,
        toneMapped: false,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s.iw + 0.01, s.ih + 0.01), mat);
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(s.r, up, s.n));
      m.position.copy(s.c).addScaledVector(s.n, 0.03);
      m.userData.slot = s.k;
      this.scene.add(m);
      this.canvases.push(m); this.canvasMat.push(mat);

      // the label is bent to the curve of the wall, starting under the frame's left edge
      const label = labelMesh(s.print, s.iw);
      const speed = Math.hypot(A * Math.sin(s.t), B * Math.cos(s.t));
      const pos = label.geometry.getAttribute('position') as THREE.BufferAttribute;
      const y0 = s.c.y - s.hh - 0.07 - label.userData.h / 2;
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i), ly = pos.getY(i);
        const [x, z] = wallAt(s.t + (-s.hw + label.userData.w / 2 + lx) / speed, 0.012);
        pos.setXYZ(i, x, y0 + ly, z);
      }
      pos.needsUpdate = true; label.geometry.computeBoundingSphere();
      label.userData.centre = label.geometry.boundingSphere!.center.clone();
      label.userData.dimMat = label.material;
      this.labels.push(label);
      this.scene.add(label);
    }
  }
  labels: THREE.Mesh[] = [];

  setPrint(k: number, tex: THREE.Texture) { this.canvasMat[k].uniforms.uMap.value = tex; }
  weigh(_u: number, _pose: Pose) { /* nothing to blend: the room is rendered */ }

  /** `zoom` pushes in about a screen point (CSS px): that point keeps its place, so whatever is under it stays under it. */
  view(pose: Pose, fovY: number, zoom?: { z: number; x: number; y: number }) {
    this.cam.fov = fovY; this.cam.aspect = this.canvas.clientWidth / this.canvas.clientHeight || 1;
    const W = this.canvas.clientWidth || innerWidth, H = this.canvas.clientHeight || innerHeight;
    if (zoom && zoom.z > 1.0005) this.cam.setViewOffset(W, H, zoom.x - zoom.x / zoom.z, zoom.y - zoom.y / zoom.z, W / zoom.z, H / zoom.z);
    else this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix();
    place(this.cam, pose);
  }

  draw(opt: { dim: number; hidden: number; glow: (k: number) => number }) {
    for (let k = 0; k < NL; k++) this.glowArr[k] = opt.glow(k);
    for (const m of this.mats) m.uniforms.uDim.value = opt.dim;
    this.canvasMat.forEach((m, k) => { m.uniforms.uDim.value = opt.dim; m.uniforms.uHide.value = k === opt.hidden ? 1 : 0; m.uniforms.uGlow.value = this.glowArr[k]; });
    // labels: gone while a print is open, and faded when one is so close it would loom over the page's own type
    const fade = Math.pow(1 - Math.min(1, opt.dim / 0.5), 2);
    for (const l of this.labels) {
      const d = this.cam.position.distanceTo(l.userData.centre as THREE.Vector3);
      (l.material as THREE.MeshBasicMaterial).opacity = fade * Math.min(1, Math.max(0, (d - 1.6) / 1.4));
    }
    this.r.render(this.scene, this.cam);
  }

  size(w: number, h: number, pr: number) { this.r.setPixelRatio(pr); this.r.setSize(w, h, false); }
  finish() { const gl = this.r.getContext(); const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }

  /** World point to CSS pixels (x, y, depth). */
  project(p: THREE.Vector3) {
    const v = p.clone().applyMatrix4(this.cam.matrixWorldInverse);
    const q = p.clone().project(this.cam);
    return [(q.x * 0.5 + 0.5) * innerWidth, (-q.y * 0.5 + 0.5) * innerHeight, -v.z];
  }
  slotQuad(k: number) {
    const s = SLOTS[k], up = new THREE.Vector3(0, 1, 0);
    const c = s.c.clone().addScaledVector(s.n, 0.03);
    const pt = (sx: number, sy: number) => this.project(c.clone().addScaledVector(s.r, (s.iw / 2) * sx).addScaledVector(up, (s.ih / 2) * sy));
    return [pt(-1, 1), pt(1, 1), pt(1, -1), pt(-1, -1)].flatMap((p) => [p[0], p[1]]);
  }
  ray = new THREE.Raycaster();
  pick(cx: number, cy: number) {
    const ndc = new THREE.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
    this.ray.setFromCamera(ndc, this.cam);
    const h = this.ray.intersectObjects([...this.canvases, ...this.arch.children], false)[0];
    return h && h.object.userData.slot !== undefined ? (h.object.userData.slot as number) : -1;
  }
}

export function place(cam: THREE.PerspectiveCamera, P: Pose) {
  const cp = Math.cos(P.p);
  cam.position.set(P.x, P.y, P.z);
  cam.up.set(0, 1, 0);
  cam.lookAt(P.x + cp * Math.cos(P.a), P.y + Math.sin(P.p), P.z + cp * Math.sin(P.a));
  cam.updateMatrixWorld(true);
}

/** Title and artist in small type on the wall, as a gallery letters them. */
function labelMesh(i: number, frameW: number) {
  const p = PRINTS[i];
  const S = 4, w = 520, h = 96;
  const c = document.createElement('canvas'); c.width = w * S; c.height = h * S;
  const g = c.getContext('2d')!; g.scale(S, S);
  g.fillStyle = 'rgba(236,222,200,.82)';
  g.font = 'italic 500 30px "Newsreader Variable", Georgia, serif'; g.fillText(p.title, 0, 34);
  g.fillStyle = 'rgba(236,222,200,.5)';
  g.font = '400 16px "Fragment Mono", monospace'; g.fillText(`${p.artist.toUpperCase()}  ·  ${p.year}`, 1, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const mw = Math.max(0.9, Math.min(1.3, frameW * 0.95)), mh = (mw * h) / w;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh, 24, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  m.userData.w = mw; m.userData.h = mh;
  return m;
}

/** Plaster across the old vestibule arch, following the oval. */
function archInfill() {
  const nx = 24, ny = 8, pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const X = VW + 0.1, H = VS + VW + 0.1;
  const P = (i: number, j: number) => { const x = -X + (2 * X * i) / nx; return [x, (H * j) / ny, zOval(x) - 0.002]; };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    for (const p of [a, b, c, a, c, d]) { pos.push(...p); const l = Math.hypot(p[0] / (A * A), p[2] / (B * B)); nor.push(-p[0] / (A * A) / l, 0, -p[2] / (B * B) / l); uv.push(0, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function frameParts() {
  const frames: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [];
  const add = (to: THREE.BufferGeometry[], g: THREE.BufferGeometry, m: THREE.Matrix4) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.applyMatrix4(m); to.push(g); };
  for (const s of SLOTS) {
    const M = new THREE.Matrix4().makeBasis(s.r, new THREE.Vector3(0, 1, 0), s.n).setPosition(s.c);
    add(frames, frameGeometry(s.iw, s.ih), M);
    const L = Math.min(0.62, s.iw * 0.5);
    add(lamps, new THREE.CylinderGeometry(0.024, 0.024, L, 20), M.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, s.hh + 0.1, 0.22), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), new THREE.Vector3(1, 1, 1))));
    add(lamps, new THREE.BoxGeometry(0.016, 0.016, 0.22), M.clone().multiply(new THREE.Matrix4().makeTranslation(0, s.hh + 0.08, 0.11)));
  }
  return { frames: mergeGeometries(frames)!, lamps: mergeGeometries(lamps)! };
}

function houseMaterial(shared: Record<string, THREE.IUniform>, kind: Kind | 'gold', base: THREE.Color, map: THREE.Texture | null, shade: number) {
  const K = { wall: 0, stone: 1, floor: 2, ceiling: 3, glass: 4, dark: 5, gold: 6 }[kind];
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uBase: { value: base }, uMap: { value: map }, uShade: { value: shade } },
    defines: { NL, KIND: K, HAS_MAP: map ? 1 : 0 },
    side: THREE.DoubleSide,
    vertexShader: `varying vec3 vW; varying vec3 vN; varying vec2 vUv;
      void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vUv = uv; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
      uniform vec3 uLamp[NL]; uniform vec3 uAim[NL]; uniform float uGlow[NL];
      uniform vec3 uBase; uniform float uShade, uDim; uniform sampler2D uMap;
      varying vec3 vW; varying vec3 vN; varying vec2 vUv;
      const float PI = 3.14159265;
      const float T0 = ${T0.toFixed(5)}, T1 = ${T1.toFixed(5)}, HT = ${HT.toFixed(3)}, WH = ${WH.toFixed(3)}, LY = ${LY.toFixed(3)};
      const float OA = ${A.toFixed(3)}, OB = ${B.toFixed(3)};
      float hash(vec3 p){ p = fract(p * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
      // how the flights of the stair darken a point on the wall: the shadow under each flight, the contact above it
      float stairShade(vec3 p){
        float ph = atan(p.z / OB, p.x / OA); if (ph < 0.) ph += 2. * PI;
        float s = 1.;
        for (int n = 0; n < 3; n++) {
          float t = ph + 2. * PI * float(n);
          if (t < T0 - .05 || t > T1 + .9) continue;
          float h = HT * clamp((t - T0) / (T1 - T0), 0., 1.);
          float under = h - .42 - p.y;
          if (under > 0.) s *= 1. - .62 * exp(-under / 1.6);
          float over = p.y - h;
          if (over > -.05) s *= 1. - .45 * exp(-max(over, 0.) / .22);
        }
        return s;
      }
      // height of the flight nearest below a point (for the stone's own soft shading)
      float flightBelow(vec3 p){
        float ph = atan(p.z / OB, p.x / OA); if (ph < 0.) ph += 2. * PI;
        float best = -1.;
        for (int n = 0; n < 3; n++) {
          float t = ph + 2. * PI * float(n);
          if (t < T0 - .05 || t > T1 + .9) continue;
          float h = HT * clamp((t - T0) / (T1 - T0), 0., 1.);
          if (h <= p.y + .5 && h > best) best = h;
        }
        return best;
      }
      void main(){
        vec3 n = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        if (dot(n, V) < 0.) n = -n;
        vec3 base = uBase * uShade;
        #if HAS_MAP
          base *= texture2D(uMap, vUv).rgb * 1.15;
        #endif
        #if KIND == 4
          float r = length(vW.xz) / 3.;
          vec3 g = mix(uBase * 1.6, uBase * .7, clamp(r, 0., 1.));
          gl_FragColor = vec4(g * (1. - uDim), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        #endif
        // cool light falling from the lantern: strongest on what faces it and on what is high
        float hgt = clamp(vW.y / (LY + 1.), 0., 1.);
        vec3 toL = normalize(vec3(0., LY + 2., 0.) - vW);
        float sky = max(dot(n, toL), 0.) * (.35 + .65 * hgt) + .25 * max(n.y, 0.);
        vec3 light = vec3(.5, .56, .74) * (.05 + .45 * sky);
        light += vec3(.5, .3, .2) * .09;
        // the picture lights: a soft cone onto the picture and the wall, and a glow round each lamp
        vec3 warm = vec3(0.);
        for (int i = 0; i < NL; i++) {
          vec3 v = vW - uLamp[i];
          float d2 = dot(v, v);
          if (d2 > 30.) continue;
          float d = sqrt(d2);
          vec3 l = v / max(d, 1e-3);
          float cone = smoothstep(.55, .9, dot(l, uAim[i]));
          float lam = max(dot(n, -l), 0.);
          float gl = 1. + 1.2 * uGlow[i];
          // the cone that washes the picture, and a wide soft halo on the wall round the top of the frame
          vec3 q = vW - uLamp[i] - vec3(0., .05, 0.);
          float halo = exp(-(dot(q.xz, q.xz) / .55 + q.y * q.y / (q.y > 0. ? .3 : .9)));
          warm += vec3(1., .76, .5) * gl * (cone * lam * 3.4 / (1. + 1.4 * d2) + .9 * halo + .14 * exp(-d2 / 2.2));
        }
        light += warm;
        float sh = 1.;
        #if KIND == 0
          sh = stairShade(vW);
          base *= .9 + .2 * vnoise(vW * vec3(1.6, .9, 1.6));
          light += vec3(.5, .3, .22) * .1;
          light *= .85 + .15 * smoothstep(WH, WH - 4., vW.y);
        #endif
        #if KIND == 1
          base *= .95 + .1 * vnoise(vW * 3.);
          // stone darkens down the parapet and into the soffit, like light falling from above
          float fb = flightBelow(vW);
          if (fb > -.5) base *= mix(.58, 1., smoothstep(-.55, 1.05, vW.y - fb));
          light += vec3(.55, .45, .36) * (.16 + .1 * max(n.y, 0.));
        #endif
        #if KIND == 2
          light += vec3(.42, .5, .78) * .45 * exp(-dot(vW.xz, vW.xz) / 9.);
        #endif
        #if KIND == 3
          light = vec3(.42, .5, .78) * (.25 + .5 * hgt) + warm * .6 + vec3(.5, .4, .3) * .08;
        #endif
        vec3 col = base * light * sh;
        #if KIND == 6
          float fres = pow(1. - max(dot(n, V), 0.), 2.);
          col = base * (light * .9 + .06) + base * fres * .25 * (warm + .1);
        #endif
        float dist = length(cameraPosition - vW);
        col *= exp(-dist * .028);
        gl_FragColor = vec4(col * (1. - uDim), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
