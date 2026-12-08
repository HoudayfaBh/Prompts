import * as THREE from 'three';

// SHIFT's building blocks: rounded bars drawn as one instanced mesh. Each instance has its own
// half-size and corner radius, applied in the vertex shader to a split unit sphere, so a bar can
// morph between any two sizes without stretched corners. The same pieces build the S, a browser
// window, a phone, a component kit and a spiral, and a second set builds the gear-shift plate.

export const INK = {
  pearl: new THREE.Color('#fbf9ff'),
  lime: new THREE.Color('#d6ff3d'),
  ink: new THREE.Color('#150a33'),
  violet: new THREE.Color('#6a3dff'),
  deep: new THREE.Color('#3a12c8'),
  mist: new THREE.Color('#cdbfff'),
};

/** unit sphere split on the three centre planes; aSide says which half each vertex belongs to */
function unitGeometry(k = 4) {
  const vals: [number, number][] = [];
  for (let j = k; j >= 1; j--) vals.push([-j / k, -1]);
  vals.push([0, -1], [0, 1]);
  for (let j = 1; j <= k; j++) vals.push([j / k, 1]);
  const m = vals.length;
  const pos: number[] = [], side: number[] = [], idx: number[] = [];
  const faces: [number, number, number][] = [[2, 0, 1], [0, 1, 2], [1, 2, 0]]; // axis, u, v with u x v = axis
  for (const [a, u, v] of faces) {
    for (const dir of [1, -1]) {
      const base = pos.length / 3;
      for (let i = 0; i < m; i++) {
        for (let j = 0; j < m; j++) {
          const p = [0, 0, 0], s = [0, 0, 0];
          p[a] = dir; s[a] = dir;
          p[u] = vals[i][0]; s[u] = vals[i][1];
          p[v] = vals[j][0]; s[v] = vals[j][1];
          const l = Math.hypot(p[0], p[1], p[2]);
          pos.push(p[0] / l, p[1] / l, p[2] / l);
          side.push(s[0], s[1], s[2]);
        }
      }
      for (let i = 0; i < m - 1; i++) {
        for (let j = 0; j < m - 1; j++) {
          const A = base + i * m + j, B = base + (i + 1) * m + j, Cc = base + (i + 1) * m + j + 1, D = base + i * m + j + 1;
          if (dir > 0) idx.push(A, B, Cc, A, Cc, D); else idx.push(A, Cc, B, A, D, Cc);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 3));
  g.setIndex(idx);
  return g;
}
const UNIT = unitGeometry(4);

const decl = 'attribute vec3 aSide;\nattribute vec3 aHalf;\nattribute vec3 aMisc;\nattribute vec3 aCol;\n';
const shape = 'vec3 transformed = position * aMisc.x + aSide * max(aHalf - aMisc.x, vec3(0.));';

export function barMaterials() {
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uLime = { value: INK.lime };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${decl}varying vec3 vBarCol;\nvarying float vTop;\nvarying float vGlow;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(position);')
      .replace('#include <begin_vertex>', `${shape}\nvBarCol = aCol; vTop = aMisc.y * smoothstep(.62, .9, abs(position.y)); vGlow = aMisc.z;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLime;\nvarying vec3 vBarCol;\nvarying float vTop;\nvarying float vGlow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(vBarCol, uLime, vTop);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uLime * .5 * vTop + diffuseColor.rgb * .4 * vGlow;');
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${decl}`)
      .replace('#include <begin_vertex>', shape);
  };
  return { mat, depth };
}

export type Bar = { p: THREE.Vector3; q: THREE.Quaternion; h: THREE.Vector3; r: number; c: THREE.Color; top: number; glow: number };
export const mkBar = (): Bar => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), h: new THREE.Vector3(), r: 0, c: INK.pearl.clone(), top: 0, glow: 0 });

export class Bars {
  mesh: THREE.InstancedMesh;
  half: THREE.InstancedBufferAttribute;
  misc: THREE.InstancedBufferAttribute;
  col: THREE.InstancedBufferAttribute;
  private m = new THREE.Matrix4();
  private one = new THREE.Vector3(1, 1, 1);
  constructor(public n: number, mats: ReturnType<typeof barMaterials>) {
    const g = UNIT.clone();
    this.half = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.misc = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    for (const a of [this.half, this.misc, this.col]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aHalf', this.half);
    g.setAttribute('aMisc', this.misc);
    g.setAttribute('aCol', this.col);
    this.mesh = new THREE.InstancedMesh(g, mats.mat, n);
    this.mesh.customDepthMaterial = mats.depth;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }
  set(i: number, b: Bar) {
    this.m.compose(b.p, b.q, this.one);
    this.mesh.setMatrixAt(i, this.m);
    this.half.setXYZ(i, b.h.x, b.h.y, b.h.z);
    this.misc.setXYZ(i, b.r, b.top, b.glow);
    this.col.setXYZ(i, b.c.r, b.c.g, b.c.b);
  }
  commit() {
    this.mesh.instanceMatrix.needsUpdate = true;
    this.half.needsUpdate = this.misc.needsUpdate = this.col.needsUpdate = true;
  }
}

// ---------- formations ----------
type Spec = { p: [number, number, number]; h: [number, number, number]; r: number; c: THREE.Color; top?: number; glow?: number; ry?: number; rz?: number };
const bar = (x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number, c: THREE.Color, top = 0, glow = 0): Spec =>
  ({ p: [x, y, z], h: [hx, hy, hz], r: Math.min(r, hx, hy, hz), c, top, glow });
const ball = (x: number, y: number, z: number, r: number, c: THREE.Color, glow = 0): Spec => bar(x, y, z, r, r, r, r, c, 0, glow);

export type SData = { w: number; full: { y0: number; y1: number; polys: number[][] }[] };

/** the S as offset slabs, top first, plus the few pieces that float around it */
export function sFormation(data: SData): { specs: Spec[]; floaters: number[] } {
  const specs: Spec[] = [];
  const bands = data.full.slice().reverse();
  for (const b of bands) {
    const cy = (b.y0 + b.y1) / 2, hy = (b.y1 - b.y0) / 2 * 0.8;
    for (const poly of b.polys) {
      let x0 = Infinity, x1 = -Infinity;
      for (let i = 0; i < poly.length; i += 2) { x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]); }
      specs.push(bar((x0 + x1) / 2, cy, 0, (x1 - x0) / 2, hy, 0.15, hy * 0.42, INK.pearl, 1));
    }
  }
  const floaters = [specs.length, specs.length + 1, specs.length + 2, specs.length + 3];
  specs.push(ball(0.63, 0.16, 0.16, 0.05, INK.lime, 1));
  specs.push({ ...bar(0.6, -0.4, 0.2, 0.05, 0.05, 0.05, 0.014, INK.ink), ry: 0.6, rz: 0.4 });
  specs.push({ ...bar(0.56, 0.47, -0.05, 0.1, 0.022, 0.04, 0.012, INK.pearl, 1), rz: -0.35 });
  specs.push({ ...bar(-0.62, -0.38, 0.05, 0.065, 0.018, 0.03, 0.01, INK.lime, 0, 1), rz: 0.3 });
  return { specs, floaters };
}

/** a website, exploded into layers */
export function browserFormation(): Spec[] {
  const s: Spec[] = [];
  s.push(bar(0, 0, 0, 0.8, 0.5, 0.025, 0.045, INK.pearl));                       // window
  s.push(ball(-0.73, 0.43, 0.04, 0.017, INK.ink), ball(-0.675, 0.43, 0.04, 0.017, INK.violet), ball(-0.62, 0.43, 0.04, 0.017, INK.lime, 1));
  s.push(bar(-0.12, 0.43, 0.04, 0.3, 0.022, 0.012, 0.022, INK.mist));               // address bar
  s.push(bar(0.42, 0.43, 0.04, 0.035, 0.012, 0.01, 0.012, INK.ink), bar(0.53, 0.43, 0.04, 0.035, 0.012, 0.01, 0.012, INK.ink), bar(0.66, 0.43, 0.045, 0.06, 0.022, 0.012, 0.022, INK.lime, 0, 1));
  s.push(bar(-0.42, 0.24, 0.07, 0.31, 0.05, 0.02, 0.018, INK.ink));                 // headline
  s.push(bar(-0.49, 0.12, 0.07, 0.24, 0.05, 0.02, 0.018, INK.ink));
  s.push(bar(-0.46, 0.015, 0.05, 0.27, 0.013, 0.008, 0.013, INK.mist), bar(-0.5, -0.035, 0.05, 0.23, 0.013, 0.008, 0.013, INK.mist));
  s.push(bar(-0.6, -0.14, 0.1, 0.12, 0.04, 0.02, 0.04, INK.lime, 0, 1));            // button
  s.push(bar(0.36, 0.07, 0.12, 0.36, 0.25, 0.03, 0.03, INK.violet, 1));             // hero picture
  s.push(ball(0.5, 0.17, 0.18, 0.06, INK.lime, 1));
  s.push(bar(0.3, -0.05, 0.17, 0.18, 0.06, 0.02, 0.02, INK.deep, 1));
  for (let i = 0; i < 3; i++) {
    const x = -0.53 + i * 0.53;
    s.push(bar(x, -0.36, 0.06, 0.235, 0.1, 0.02, 0.025, INK.mist, 1));
    s.push(bar(x - 0.07, -0.36, 0.09, 0.13, 0.013, 0.008, 0.013, INK.ink));
  }
  return s;
}

/** a product: a phone with its app floating off the glass */
export function phoneFormation(): Spec[] {
  const s: Spec[] = [];
  s.push(bar(0, 0, -0.03, 0.26, 0.52, 0.035, 0.08, INK.ink));                      // body
  s.push(bar(0, 0, 0.012, 0.235, 0.495, 0.006, 0.06, INK.pearl));                  // screen
  s.push(bar(0, 0.455, 0.03, 0.06, 0.014, 0.01, 0.014, INK.ink));
  s.push(bar(-0.08, 0.36, 0.05, 0.11, 0.022, 0.012, 0.012, INK.ink), ball(0.15, 0.36, 0.06, 0.03, INK.lime, 1));
  s.push(bar(0, 0.17, 0.1, 0.2, 0.11, 0.02, 0.03, INK.violet, 1));                 // card
  s.push(ball(-0.12, 0.21, 0.13, 0.024, INK.lime, 1), bar(0.03, 0.12, 0.13, 0.12, 0.012, 0.008, 0.012, INK.pearl));
  for (let i = 0; i < 3; i++) {
    const y = -0.05 - i * 0.1;
    s.push(ball(-0.15, y, 0.05, 0.024, i === 0 ? INK.violet : INK.mist), bar(0.03, y, 0.045, 0.13, 0.012, 0.008, 0.012, INK.ink));
  }
  s.push(bar(0, -0.42, 0.06, 0.17, 0.036, 0.014, 0.036, INK.ink));                 // tab bar
  s.push(ball(-0.09, -0.42, 0.08, 0.014, INK.lime, 1), ball(0, -0.42, 0.08, 0.014, INK.pearl), ball(0.09, -0.42, 0.08, 0.014, INK.pearl));
  s.push(bar(0.37, 0.02, 0.2, 0.17, 0.065, 0.02, 0.03, INK.pearl, 1));             // notification
  s.push(ball(0.25, 0.02, 0.23, 0.026, INK.lime, 1), bar(0.42, 0.035, 0.23, 0.08, 0.011, 0.007, 0.011, INK.ink), bar(0.4, 0.0, 0.23, 0.06, 0.009, 0.007, 0.009, INK.mist));
  for (let i = 0; i < 4; i++) s.push(bar(-0.42 + i * 0.05, -0.24 + [0.05, 0.1, 0.03, 0.14][i] / 2, 0.16, 0.016, [0.05, 0.1, 0.03, 0.14][i] / 2 + 0.02, 0.016, 0.014, i === 3 ? INK.lime : INK.pearl, 0, i === 3 ? 1 : 0));
  return s;
}

/** a design system: the kit of parts, laid out */
export function systemFormation(): Spec[] {
  const s: Spec[] = [];
  s.push(bar(-0.5, 0.36, 0, 0.15, 0.05, 0.03, 0.05, INK.lime, 0, 1), bar(-0.14, 0.36, 0, 0.15, 0.05, 0.03, 0.05, INK.ink), bar(0.22, 0.36, 0, 0.15, 0.05, 0.03, 0.05, INK.pearl));
  s.push(bar(0.58, 0.36, 0, 0.1, 0.05, 0.025, 0.05, INK.deep), ball(0.63, 0.36, 0.03, 0.042, INK.lime, 1));
  ['deep', 'lime', 'ink', 'pearl'].forEach((k, i) => s.push(bar(-0.56 + i * 0.22, 0.1, 0, 0.09, 0.09, 0.03, 0.025, INK[k as keyof typeof INK], 1, k === 'lime' ? 1 : 0)));
  s.push(bar(0.5, 0.1, 0, 0.2, 0.012, 0.012, 0.012, INK.ink), bar(0.42, 0.1, 0.01, 0.12, 0.014, 0.014, 0.014, INK.lime, 0, 1), ball(0.54, 0.1, 0.03, 0.036, INK.pearl));
  s.push(bar(-0.42, -0.12, 0, 0.23, 0.045, 0.02, 0.02, INK.pearl, 1), bar(-0.47, -0.22, 0, 0.18, 0.03, 0.016, 0.016, INK.pearl, 1), bar(-0.43, -0.3, 0, 0.22, 0.016, 0.01, 0.012, INK.mist));
  for (let i = 0; i < 3; i++) s.push(bar(0.2 + i * 0.13, -0.15, 0, 0.04, 0.04, 0.03, 0.012, i === 0 ? INK.lime : INK.pearl, 1, i === 0 ? 1 : 0));
  s.push(ball(-0.6, -0.42, 0.02, 0.05, INK.violet), ball(-0.52, -0.42, 0.05, 0.05, INK.mist), ball(-0.44, -0.42, 0.08, 0.05, INK.lime, 1));
  s.push(bar(0.33, -0.4, 0, 0.27, 0.08, 0.025, 0.03, INK.pearl, 1), bar(0.24, -0.4, 0.03, 0.12, 0.014, 0.01, 0.014, INK.ink));
  return s;
}

/** an experience: a turning spiral stair round a pole, with a ball that keeps running down it */
export function helixFormation(t: number): Spec[] {
  const s: Spec[] = [];
  const steps = 22, da = 0.5, R = 0.3;
  const turn = t * 0.45;
  s.push(bar(0, 0, 0, 0.028, 0.56, 0.028, 0.028, INK.ink));
  for (let i = 0; i < steps; i++) {
    const a = i * da + turn;
    const y = 0.5 - (i / (steps - 1)) * 1.0;
    const lime = i % 6 === 2;
    const sp = bar(Math.cos(a) * R, y, -Math.sin(a) * R, 0.17, 0.02, 0.06, 0.016, lime ? INK.lime : INK.pearl, lime ? 0 : 1, lime ? 1 : 0);
    sp.ry = a;
    s.push(sp);
  }
  // the ball hops from step to step, top to bottom, then starts again
  const u = (t * 1.8) % (steps - 1);
  const k = Math.floor(u), f = u - k;
  const a = (k + f) * da + turn;
  const y = 0.5 - ((k + f) / (steps - 1)) * 1.0 + 0.02 + 0.042 + Math.sin(f * Math.PI) * 0.07;
  s.push(ball(Math.cos(a) * (R + 0.06), y, -Math.sin(a) * (R + 0.06), 0.042, INK.lime, 1));
  return s;
}

// ---------- states and morphs ----------
const tmpE = new THREE.Euler();
export function resolve(specs: Spec[], frame: THREE.Quaternion, scale: number, n: number, out: Bar[]) {
  for (let i = 0; i < n; i++) {
    const b = out[i];
    const s = specs[i];
    if (!s) {
      // parked: no size, sitting inside one of the pieces in use so it grows out of it
      const src = specs[i % specs.length];
      b.p.set(src.p[0], src.p[1], src.p[2]).multiplyScalar(scale).applyQuaternion(frame);
      b.q.copy(frame); b.h.set(0, 0, 0); b.r = 0; b.c.copy(src.c); b.top = 0; b.glow = 0;
      continue;
    }
    b.p.set(s.p[0], s.p[1], s.p[2]).multiplyScalar(scale).applyQuaternion(frame);
    tmpE.set(0, s.ry ?? 0, s.rz ?? 0);
    b.q.setFromEuler(tmpE).premultiply(frame);
    b.h.set(s.h[0], s.h[1], s.h[2]).multiplyScalar(scale);
    b.r = s.r * scale;
    b.c.copy(s.c); b.top = s.top ?? 0; b.glow = s.glow ?? 0;
  }
}

const Y = new THREE.Vector3(0, 1, 0);
const qs = new THREE.Quaternion();
/** piece by piece, top first: each piece lifts toward the viewer and makes one turn on the way */
export function morph(A: Bar[], B: Bar[], T: number, out: Bar[], ease: (t: number) => number, D = 0.42) {
  const n = out.length;
  const order = B.map((b, i) => [b.h.x > 0 ? b.p.y : A[i].p.y, i]).sort((a, b) => b[0] - a[0]);
  const rank = new Array(n);
  order.forEach(([, i], r) => { rank[i] = r; });
  for (let i = 0; i < n; i++) {
    const t = ease(Math.min(1, Math.max(0, (T - D * rank[i] / Math.max(1, n - 1)) / (1 - D))));
    const a = A[i], b = B[i], o = out[i];
    o.p.lerpVectors(a.p, b.p, t);
    o.p.z += Math.sin(t * Math.PI) * 0.28;
    o.q.slerpQuaternions(a.q, b.q, t);
    qs.setFromAxisAngle(Y, t * Math.PI * 2);
    o.q.premultiply(qs);
    o.h.lerpVectors(a.h, b.h, t);
    o.r = a.r + (b.r - a.r) * t;
    o.c.lerpColors(a.c, b.c, t);
    o.top = a.top + (b.top - a.top) * t;
    o.glow = a.glow + (b.glow - a.glow) * t;
  }
}

// ---------- the gear-shift plate ----------
// plate units: width 1, the plate's face is the local XY plane, the knob stands up along +Z.
export const GATE: [number, number][] = [[0, 0], [-0.25, 0], [-0.25, 0.235], [-0.25, -0.235], [-0.25, 0], [0.25, 0], [0.25, 0.235], [0.25, -0.235]];

export function plateSpecs(): Spec[] {
  const s: Spec[] = [];
  const t = 0.036, r = 0.012, g = 0.004, c = INK.violet;
  const sw = 0.034; // half slot width
  // pieces around an H-shaped slot (outer half size 0.5 x 0.36)
  const ox = -0.25 - sw; // left slot's outer wall
  s.push(bar((-0.5 + ox) / 2 - g / 2, 0, 0, (ox + 0.5) / 2 - g / 2, 0.36, t, r, c));
  s.push(bar(-(-0.5 + ox) / 2 + g / 2, 0, 0, (ox + 0.5) / 2 - g / 2, 0.36, t, r, c));
  s.push(bar(0, (sw + 0.36) / 2 + g / 2, 0, 0.25 - sw - g, (0.36 - sw) / 2 - g / 2, t, r, c));
  s.push(bar(0, -(sw + 0.36) / 2 - g / 2, 0, 0.25 - sw - g, (0.36 - sw) / 2 - g / 2, t, r, c));
  for (const [x, y] of [[-0.25, 0.318], [0.25, 0.318], [-0.25, -0.318], [0.25, -0.318]]) s.push(bar(x, y, 0, sw, 0.042, t, r * 0.6, c));
  // slot floor
  s.push(bar(-0.25, 0, -0.03, sw - 0.004, 0.25, 0.008, 0.008, INK.ink), bar(0.25, 0, -0.03, sw - 0.004, 0.25, 0.008, 0.008, INK.ink), bar(0, 0, -0.03, 0.25, sw - 0.004, 0.008, 0.008, INK.ink));
  return s;
}
