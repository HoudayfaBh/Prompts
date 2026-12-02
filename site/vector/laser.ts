import * as THREE from 'three';

const keepAlpha = (m: THREE.ShaderMaterial, additive: boolean) => {
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = additive ? THREE.OneFactor : THREE.SrcAlphaFactor;
  m.blendDst = additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = additive ? THREE.ZeroFactor : THREE.OneFactor;
  m.blendDstAlpha = THREE.OneFactor;
  m.transparent = true; m.depthWrite = false;
};

/** A thin camera-facing beam from A to B. `paper` draws it as ink (alpha) rather than light (additive). */
export class Beam {
  readonly mesh: THREE.Mesh;
  readonly u = {
    uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3(0, 0, 10) },
    uWidth: { value: 0.03 }, uGlow: { value: 0.35 }, uI: { value: 0 }, uLen: { value: 1 },
    uPulse: { value: -1 }, uPulseK: { value: 0 }, uPaper: { value: 0 }, uTime: { value: 0 },
  };
  constructor() {
    const g = new THREE.BufferGeometry();
    const n = 64, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= n; i++) { pos.push(i / n, -1, 0, i / n, 1, 0); if (i < n) { const j = i * 2; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: /* glsl */`
uniform vec3 uA, uB; uniform float uWidth, uGlow, uLen;
varying float vT; varying float vS;
void main() {
  float t = position.x * uLen;
  vec3 p = mix(uA, uB, t);
  vec3 dir = normalize(uB - uA);
  vec3 toCam = normalize(cameraPosition - p);
  vec3 side = normalize(cross(dir, toCam));
  float w = uWidth + uGlow;
  p += side * position.y * w;
  vT = t; vS = position.y * w;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: /* glsl */`
uniform float uWidth, uGlow, uI, uPulse, uPulseK, uPaper, uLen, uTime;
varying float vT; varying float vS;
void main() {
  float d = abs(vS);
  float core = exp(-pow(d / (uWidth * 0.5), 2.0));
  float glow = exp(-d / max(uGlow * 0.3, 1e-4)) * 0.35;
  float fade = smoothstep(0.0, 0.004, vT) * smoothstep(uLen, uLen - 0.002, vT);
  float pulse = uPulseK * (exp(-pow((vT - uPulse) / 0.006, 2.0)) + exp(-pow((vT - fract(uPulse + 0.5)) / 0.006, 2.0)) * 0.7);
  float flick = 0.94 + 0.06 * sin(uTime * 61.0 + vT * 300.0);
  float falloff = exp(-vT * 3.0);
  float k = (core * 0.9 + glow * 0.5) * fade * uI * flick * falloff + pulse * (core * 3.0 + glow * 0.6) * fade;
  if (uPaper > 0.5) {
    float a = clamp(core * 0.9 + glow * 0.5, 0.0, 1.0) * fade * uI;
    gl_FragColor = vec4(vec3(0.02, 0.55, 0.18) + vec3(0.2, 2.2, 0.6) * core * 0.6 * uI, a);
  } else {
    gl_FragColor = vec4(vec3(0.16, 1.6, 0.45) * k, 1.0);
  }
}`,
    });
    keepAlpha(m, true);
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
  }
  set paper(v: boolean) {
    this.u.uPaper.value = v ? 1 : 0;
    keepAlpha(this.mesh.material as THREE.ShaderMaterial, !v);
    (this.mesh.material as THREE.ShaderMaterial).needsUpdate = true;
  }
}

/** The spot where the beam lands: a soft green disc facing the camera (or lying on a surface). */
export class Dot {
  readonly mesh: THREE.Mesh;
  readonly u = { uI: { value: 0 }, uSize: { value: 0.35 }, uPaper: { value: 0 }, uTime: { value: 0 } };
  constructor() {
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: /* glsl */`
uniform float uSize; varying vec2 vP;
void main() {
  vP = position.xy;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uSize;
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */`
uniform float uI, uPaper, uTime; varying vec2 vP;
void main() {
  float r = length(vP);
  float core = exp(-r * r * 60.0);
  float halo = exp(-r * 5.0) * 0.45;
  float tw = 0.9 + 0.1 * sin(uTime * 37.0);
  if (uPaper > 0.5) {
    float a = clamp(core + halo * 0.7, 0.0, 1.0) * uI;
    gl_FragColor = vec4(vec3(0.05, 0.75, 0.25) * halo + vec3(0.5, 5.0, 1.4) * core, a);
  } else gl_FragColor = vec4(vec3(0.3, 4.0, 1.1) * (core * 3.0 + halo) * uI * tw, 1.0);
}`,
    });
    keepAlpha(m, true);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 11;
  }
  set paper(v: boolean) {
    this.u.uPaper.value = v ? 1 : 0;
    keepAlpha(this.mesh.material as THREE.ShaderMaterial, !v);
    (this.mesh.material as THREE.ShaderMaterial).needsUpdate = true;
  }
}

/** Dust motes hanging in a cylinder round the beam; they flare when they cross it. */
export class Dust {
  readonly points: THREE.Points;
  readonly u = { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uI: { value: 0 }, uTime: { value: 0 }, uR: { value: 1.2 }, uScale: { value: 300 } };
  constructor(n = 1400) {
    const g = new THREE.BufferGeometry();
    const a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { a[i * 4] = Math.random(); a[i * 4 + 1] = Math.random() * Math.PI * 2; a[i * 4 + 2] = Math.sqrt(Math.random()); a[i * 4 + 3] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('seed', new THREE.BufferAttribute(a, 4));
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: /* glsl */`
attribute vec4 seed; uniform vec3 uA, uB; uniform float uTime, uR, uScale;
varying float vNear; varying float vTw;
void main() {
  vec3 dir = uB - uA; float L = length(dir); vec3 d = dir / L;
  vec3 up = abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 s1 = normalize(cross(d, up)), s2 = cross(d, s1);
  float t = fract(seed.x + uTime * 0.004 * (0.5 + seed.w));
  float ang = seed.y + uTime * 0.05 * (seed.w - 0.5);
  float r = seed.z * uR;
  vec3 p = uA + d * (t * L) + (s1 * cos(ang) + s2 * sin(ang)) * r;
  p.y += sin(uTime * 0.3 + seed.w * 20.0) * 0.08;
  vNear = exp(-pow(r / 0.07, 2.0));
  vTw = seed.w;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (1.0 + vNear * 2.5) * uScale / -mv.z;
}`,
      fragmentShader: /* glsl */`
uniform float uI; varying float vNear; varying float vTw;
void main() {
  vec2 c = gl_PointCoord - 0.5; float r = length(c);
  float k = smoothstep(0.5, 0.0, r);
  vec3 col = mix(vec3(0.05, 0.06, 0.06), vec3(0.4, 4.5, 1.2), vNear);
  gl_FragColor = vec4(col * k * uI * (0.25 + vNear * 2.0), 1.0);
}`,
    });
    keepAlpha(m, true);
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false; this.points.renderOrder = 9;
  }
}

/** Soft capsule shadow lying under the device. */
export function capsuleShadow(lenCm: number, widthCm: number, blurCm: number, alpha: number) {
  const px = 24, pad = blurCm * 3;
  const W = Math.round((lenCm + pad * 2) * px), H = Math.round((widthCm + pad * 2) * px);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.filter = `blur(${blurCm * px}px)`;
  g.fillStyle = `rgba(0,0,0,${alpha})`;
  g.beginPath(); g.roundRect(pad * px, pad * px, lenCm * px, widthCm * px, (widthCm * px) / 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  const m = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: t, transparent: true, depthWrite: false, opacity: 1 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthCm + pad * 2, lenCm + pad * 2), m);
  mesh.rotation.x = -Math.PI / 2;
  // alphaMap is sampled on green; canvas alpha → use a texture where colour = alpha
  const c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
  const g2 = c2.getContext('2d')!; g2.fillStyle = '#000'; g2.fillRect(0, 0, W, H);
  g2.globalCompositeOperation = 'lighter'; g2.filter = `blur(${blurCm * px}px)`; g2.fillStyle = `rgba(255,255,255,${alpha})`;
  g2.beginPath(); g2.roundRect(pad * px, pad * px, lenCm * px, widthCm * px, (widthCm * px) / 2); g2.fill();
  // plane: x = width, (rotated) z = length → canvas x runs along length, so rotate the texture
  const t2 = new THREE.CanvasTexture(c2); t2.center.set(0.5, 0.5); t2.rotation = Math.PI / 2;
  m.alphaMap = t2; t.dispose();
  return mesh;
}
