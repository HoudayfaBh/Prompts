import * as THREE from 'three';

/*
  The bust as grains of stardust. Every grain has a home on the carved surface (sampled by area at load)
  and lives in two ping-pong float textures: offset from home + heat, and velocity.
  Heat is what the cursor gives: hot grains leave the surface, ride a curl-noise current and the push of
  the hand; as they cool they are pulled home. The surface is eroded wherever its grains are hot, so the
  stone really comes apart into the grains (see `splat`).
*/

const NOISE = /* glsl */ `
vec3 hash3(vec2 p) {
  vec3 q = vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)));
  return fract(sin(q) * 43758.5453);
}
vec3 n3(vec3 p) { return sin(p.zxy * 1.7 + sin(p.yzx * 2.3)) ; }
vec3 curl(vec3 p) {
  const float e = 0.12;
  vec3 dx = vec3(e, 0.0, 0.0), dy = vec3(0.0, e, 0.0), dz = vec3(0.0, 0.0, e);
  vec3 px0 = n3(p - dx), px1 = n3(p + dx), py0 = n3(p - dy), py1 = n3(p + dy), pz0 = n3(p - dz), pz1 = n3(p + dz);
  return vec3(py1.z - py0.z - pz1.y + pz0.y, pz1.x - pz0.x - px1.z + px0.z, px1.y - px0.y - py1.x + py0.x) / (2.0 * e);
}`;

const QUAD_VS = /* glsl */ `
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const SIM_FS = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tOff, tVel, tHome, tNrm;
uniform mat4 uModel, uVP;
uniform mat3 uInvRot;
uniform vec3 uEye, uPush;
uniform vec2 uA, uB;
uniform float uAspect, uDt, uTime, uRadius, uBrush, uInit, uDecay;
layout(location = 0) out vec4 oOff;
layout(location = 1) out vec4 oVel;
${NOISE}
float seg(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float h = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
  return length(p - a - ab * h);
}
void main() {
  vec4 H = texture(tHome, vUv);
  if (H.w < -0.5) { oOff = vec4(0.0); oVel = vec4(0.0); return; }
  vec3 home = H.xyz;
  vec3 n = texture(tNrm, vUv).xyz;
  vec3 r = hash3(vUv * 4096.0);
  // the base of the bust is never quite stone: a loose, slowly turning cloud of grains
  float base = smoothstep(0.3, 0.03, home.y);

  if (uInit > 0.5) {
    // a slow, flat whirl of grains around where the figure will stand
    vec3 dir = normalize(home - vec3(0.0, 0.55, 0.0) + (r - 0.5) * 0.6);
    float a = r.y * 6.2831;
    vec3 o = dir * (0.08 + 0.38 * r.x * r.x) + vec3(cos(a), (r.z - 0.5) * 0.2, sin(a)) * 0.14 * r.z;
    float heat = 0.85 + (1.0 - home.y) * 0.95 + r.y * 0.25;   // the helmet settles first
    oOff = vec4(o, heat);
    oVel = vec4(curl(home * 2.0) * 0.08, 0.0);
    return;
  }

  vec4 O = texture(tOff, vUv);
  vec3 V = texture(tVel, vUv).xyz;
  vec3 off = O.xyz;
  float heat = O.w;

  vec4 wp = uModel * vec4(home + off, 1.0);
  vec3 wn = normalize(mat3(uModel) * n);
  vec4 c = uVP * wp;
  vec2 sp = c.xy / c.w; sp.x *= uAspect;
  float facing = smoothstep(-0.25, 0.25, dot(wn, normalize(uEye - wp.xyz)));
  float d = seg(sp, uA, uB);
  float b = (1.0 - smoothstep(uRadius * 0.3, uRadius, d)) * uBrush * facing * (0.55 + 0.45 * r.z);
  heat = max(heat, b * 1.55);
  heat = max(heat, base * (0.35 + 0.4 * r.x));   // loose, but never free of home

  float free = clamp(heat, 0.0, 1.0);
  vec3 push = uInvRot * uPush;
  V += (push * (0.6 + 0.8 * r.y) + n * (0.25 + 0.5 * r.x) + (r - 0.5) * 0.5) * b * uDt * 5.0;
  float calm = smoothstep(0.35, 0.6, uDecay);   // arriving: a gentler current
  V += curl(home * 2.1 + off * 1.3 + vec3(0.0, uTime * 0.07, 0.0)) * free * uDt * 0.42 * (1.0 - 0.75 * calm);
  V += vec3(0.04 * (r.x - 0.5), -0.05, 0.02) * base * uDt;
  float pull = (1.0 - free) * (1.0 - free) * 10.0;
  V -= off * pull * uDt;
  V *= exp(-uDt * (0.9 + 4.5 * (1.0 - free)));
  off += V * uDt;
  heat = max(0.0, heat - uDt * uDecay * (0.8 + 0.4 * r.z));
  oOff = vec4(off, heat);
  oVel = vec4(V, 0.0);
}`;

/** Grains drawn where they are. Hidden while cold (the engraved surface stands for them then). */
const POINT_VS = /* glsl */ `
in vec3 position;               // xy: grain's texel, z: random
uniform sampler2D tOff, tHome, tNrm, cosmos;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform vec3 camPos;
uniform float uSize, uDpr, uTime, uShow;
out float vBright;
out vec3 vCol;
out float vVisor;
out float vSpark;
void main() {
  vec4 O = texture(tOff, position.xy);
  float heat = clamp(O.w, 0.0, 1.0);
  float vis = smoothstep(0.04, 0.3, heat) * uShow;
  if (vis < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vec4 H = texture(tHome, position.xy);
  vec4 N = texture(tNrm, position.xy);
  vec4 w = modelMatrix * vec4(H.xyz + O.xyz, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * N.xyz);
  vec3 v = normalize(camPos - w.xyz);
  vec3 L1 = normalize(vec3(-0.82, 0.55, 0.38));
  float lit = max(dot(n, L1), 0.0);
  float cav = clamp((N.w - 0.2) / 0.6, 0.0, 1.1);
  // a grain in flight catches light from every side; one on the surface keeps the sculpture's shading
  float tone = mix(cav * (0.12 + 1.0 * lit), 0.55 + 0.35 * position.z, smoothstep(0.3, 1.0, heat) * 0.55);
  float spark = step(0.985, position.z) * (0.6 + 0.4 * sin(uTime * (2.0 + position.z * 3.0) + position.z * 90.0));
  // dust thins as it spreads: far grains are fainter
  float far = smoothstep(0.06, 0.6, length(O.xyz));
  vBright = clamp(tone + spark, 0.0, 1.0) * vis * (1.0 - 0.6 * far);
  vSpark = spark;
  vVisor = step(0.5, H.w);
  vec3 R = reflect(-v, n);
  vec2 env = vec2(atan(R.x, R.z) / 6.2831853 + 0.5, 0.5 - R.y * 0.42);
  vCol = mix(texture(cosmos, env).rgb * 1.8, vec3(0.66, 0.82, 1.0), 0.35);
  vec4 cp = projectionMatrix * viewMatrix * w;
  gl_Position = cp;
  gl_PointSize = uSize * uDpr * (0.75 + 0.7 * position.z + 1.4 * spark) * (0.6 + 0.4 * vis);
}`;

const POINT_FS = /* glsl */ `
precision highp float;
in float vBright; in vec3 vCol; in float vVisor; in float vSpark;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float r2 = dot(q, q);
  if (r2 > 0.25) discard;
  if (vBright < 0.02) discard;
  float core = 1.0 - smoothstep(0.0, 0.25, r2) * 0.35;
  oA = vec4(vBright, vBright * core, vVisor, 0.0);   // grains don't hide what is behind them
  oB = vec4(vCol, vSpark * 0.8);
}`;

/** Where grains are hot, at their homes: the surface pass erodes there. */
const SPLAT_VS = /* glsl */ `
in vec3 position;
uniform sampler2D tOff, tHome;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform float uSplat;
out float vHeat;
void main() {
  float heat = clamp(texture(tOff, position.xy).w, 0.0, 1.0);
  vHeat = heat;
  if (heat < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vec4 H = texture(tHome, position.xy);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(H.xyz, 1.0);
  gl_PointSize = uSplat;
}`;
const SPLAT_FS = /* glsl */ `
precision highp float;
in float vHeat;
out vec4 o;
void main() { o = vec4(vHeat, 0.0, 0.0, 1.0); }`;

/** A thin volume of drifting dust around the bust, for depth. */
const MOTE_VS = /* glsl */ `
in vec3 position; in vec3 seed;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime, uDpr;
out float vB;
void main() {
  vec3 p = position + vec3(sin(uTime * 0.05 + seed.x * 6.28) * 0.08, mod(uTime * (0.006 + seed.y * 0.01) + seed.z, 1.0) * 0.5 - 0.25, cos(uTime * 0.04 + seed.y * 6.28) * 0.08);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float near = clamp(3.6 / -mv.z, 0.4, 2.4);
  gl_PointSize = uDpr * (0.8 + 1.8 * seed.x * seed.x) * near;
  vB = (0.18 + 0.5 * seed.z * seed.z) * (0.6 + 0.4 * sin(uTime * (0.4 + seed.y) + seed.x * 40.0));
}`;
const MOTE_FS = /* glsl */ `
precision highp float;
in float vB;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  if (dot(q, q) > 0.25) discard;
  oA = vec4(vB, vB, 0.0, 0.0);
  oB = vec4(0.0, 0.0, 0.0, 0.35);
}`;

export class Dust {
  size: number;
  count: number;
  homeTex: THREE.DataTexture;
  nrmTex: THREE.DataTexture;
  a: THREE.WebGLRenderTarget;
  b: THREE.WebGLRenderTarget;
  sim: THREE.RawShaderMaterial;
  points: THREE.Points;
  splat: THREE.Points;
  motes: THREE.Points;
  private quad: THREE.Mesh;
  private quadScene = new THREE.Scene();
  private ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private init = true;

  constructor(private gl: THREE.WebGLRenderer, size: number, home: Float32Array, nrm: Float32Array, cosmos: THREE.Texture, motes: number) {
    this.size = size;
    this.count = size * size;
    const tex = (d: Float32Array) => {
      const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat, THREE.FloatType);
      t.minFilter = t.magFilter = THREE.NearestFilter;
      t.needsUpdate = true;
      return t;
    };
    this.homeTex = tex(home);
    this.nrmTex = tex(nrm);
    const rt = () => new THREE.WebGLRenderTarget(size, size, {
      count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    });
    this.a = rt();
    this.b = rt();

    this.sim = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: QUAD_VS, fragmentShader: SIM_FS, depthTest: false, depthWrite: false,
      uniforms: {
        tOff: { value: null }, tVel: { value: null }, tHome: { value: this.homeTex }, tNrm: { value: this.nrmTex },
        uModel: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uInvRot: { value: new THREE.Matrix3() },
        uEye: { value: new THREE.Vector3() }, uPush: { value: new THREE.Vector3() },
        uA: { value: new THREE.Vector2(9, 9) }, uB: { value: new THREE.Vector2(9, 9) },
        uAspect: { value: 1 }, uDt: { value: 1 / 60 }, uTime: { value: 0 }, uRadius: { value: 0.2 }, uBrush: { value: 0 },
        uInit: { value: 1 }, uDecay: { value: 0.6 },
      },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.sim);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    // one vertex per grain: its texel and a random number
    const ref = new Float32Array(this.count * 3);
    for (let i = 0; i < this.count; i++) {
      ref[i * 3] = ((i % size) + 0.5) / size;
      ref[i * 3 + 1] = (Math.floor(i / size) + 0.5) / size;
      ref[i * 3 + 2] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(ref, 3));
    this.points = new THREE.Points(g, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: POINT_VS, fragmentShader: POINT_FS,
      uniforms: {
        tOff: { value: null }, tHome: { value: this.homeTex }, tNrm: { value: this.nrmTex }, cosmos: { value: cosmos },
        camPos: { value: new THREE.Vector3() }, uSize: { value: 1.7 }, uDpr: { value: 1 }, uTime: { value: 0 }, uShow: { value: 1 },
      },
    }));
    this.points.frustumCulled = false;
    this.splat = new THREE.Points(g, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: SPLAT_VS, fragmentShader: SPLAT_FS, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { tOff: { value: null }, tHome: { value: this.homeTex }, uSplat: { value: 4 } },
    }));
    this.splat.frustumCulled = false;

    // dust motes in a slab around the bust
    const mp = new Float32Array(motes * 3), ms = new Float32Array(motes * 3);
    for (let i = 0; i < motes; i++) {
      mp[i * 3] = (Math.random() - 0.5) * 5.2;
      mp[i * 3 + 1] = -0.4 + Math.random() * 2.2;
      mp[i * 3 + 2] = -2.6 + Math.random() * 4.0;
      ms[i * 3] = Math.random(); ms[i * 3 + 1] = Math.random(); ms[i * 3 + 2] = Math.random();
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    mg.setAttribute('seed', new THREE.BufferAttribute(ms, 3));
    this.motes = new THREE.Points(mg, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: MOTE_VS, fragmentShader: MOTE_FS,
      uniforms: { uTime: { value: 0 }, uDpr: { value: 1 } },
    }));
    this.motes.frustumCulled = false;
  }

  /** Scatter every grain again (the arrival). */
  scatter() { this.init = true; }

  step(dt: number, time: number, model: THREE.Matrix4, cam: THREE.PerspectiveCamera, aspect: number) {
    const u = this.sim.uniforms;
    u.tOff.value = this.a.textures[0];
    u.tVel.value = this.a.textures[1];
    u.uModel.value.copy(model);
    u.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    u.uInvRot.value.setFromMatrix4(model).invert();
    u.uEye.value.copy(cam.position);
    u.uAspect.value = aspect;
    u.uDt.value = Math.min(dt, 1 / 30);
    u.uTime.value = time;
    u.uInit.value = this.init ? 1 : 0;
    this.init = false;
    this.gl.setRenderTarget(this.b);
    this.gl.render(this.quadScene, this.ortho);
    [this.a, this.b] = [this.b, this.a];
    const off = this.a.textures[0];
    (this.points.material as THREE.RawShaderMaterial).uniforms.tOff.value = off;
    (this.splat.material as THREE.RawShaderMaterial).uniforms.tOff.value = off;
  }
}

/** Area-weighted grains on the mesh: home (xyz, visor flag) and normal (xyz, albedo luminance). */
export function sampleSurface(geo: THREE.BufferGeometry, lumAt: (u: number, v: number) => number, size: number, isVisor: (p: THREE.Vector3, lum: number) => boolean) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const idx = geo.index!;
  const tris = idx.count / 3;
  const cdf = new Float64Array(tris);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  let total = 0;
  for (let t = 0; t < tris; t++) {
    a.fromBufferAttribute(pos, idx.getX(t * 3));
    b.fromBufferAttribute(pos, idx.getX(t * 3 + 1));
    c.fromBufferAttribute(pos, idx.getX(t * 3 + 2));
    total += e1.subVectors(b, a).cross(e2.subVectors(c, a)).length() * 0.5;
    cdf[t] = total;
  }
  const n = size * size;
  const home = new Float32Array(n * 4), nrm = new Float32Array(n * 4);
  const p = new THREE.Vector3(), nn = new THREE.Vector3(), na = new THREE.Vector3(), nb = new THREE.Vector3(), nc = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const r = Math.random() * total;
    let lo = 0, hi = tris - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < r) lo = m + 1; else hi = m; }
    const i0 = idx.getX(lo * 3), i1 = idx.getX(lo * 3 + 1), i2 = idx.getX(lo * 3 + 2);
    let s = Math.random(), t = Math.random();
    if (s + t > 1) { s = 1 - s; t = 1 - t; }
    const w0 = 1 - s - t;
    a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
    p.set(0, 0, 0).addScaledVector(a, w0).addScaledVector(b, s).addScaledVector(c, t);
    na.fromBufferAttribute(nor, i0); nb.fromBufferAttribute(nor, i1); nc.fromBufferAttribute(nor, i2);
    nn.set(0, 0, 0).addScaledVector(na, w0).addScaledVector(nb, s).addScaledVector(nc, t).normalize();
    const u = uv.getX(i0) * w0 + uv.getX(i1) * s + uv.getX(i2) * t;
    const v = uv.getY(i0) * w0 + uv.getY(i1) * s + uv.getY(i2) * t;
    const lum = lumAt(u, v);
    home[i * 4] = p.x; home[i * 4 + 1] = p.y; home[i * 4 + 2] = p.z; home[i * 4 + 3] = isVisor(p, lum) ? 1 : 0;
    nrm[i * 4] = nn.x; nrm[i * 4 + 1] = nn.y; nrm[i * 4 + 2] = nn.z; nrm[i * 4 + 3] = lum;
  }
  return { home, nrm };
}
