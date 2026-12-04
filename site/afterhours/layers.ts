// AFTER HOURS v3: scenes composed from separate layers on parallel planes.
// World units: the screen is 1 high, origin at its centre. A plane at depth d moves
// by (viewer movement / d), so near walls slide fast and the sky hardly at all.
import * as THREE from 'three';

const common = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`;

const planeVert = /* glsl */ `
  uniform float uTime, uSway;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    // hanging things move a little in the wind, more where they hang lowest
    p.y += sin(uTime * 0.8 + p.x * 4.0) * uSway * (1.0 - uv.y) * 0.02;
    p.x += sin(uTime * 0.6 + p.y * 3.0) * uSway * 0.004;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const planeFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform float uHaze, uAlpha, uLevel, uTime, uDrift, uGamma, uSat;
  uniform vec3 uHazeC;
  varying vec2 vUv;
  ${common}
  void main() {
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
    if (uDrift > 0.0) {   // the sky: clouds drift and churn
      uv.x += uTime * 0.004 * uDrift;
      uv += (vec2(noise(uv * 3.0 + uTime * 0.03), noise(uv * 3.0 - uTime * 0.025)) - 0.5) * 0.012 * uDrift;
    }
    vec4 t = texture2D(uTex, uv);
    vec3 c = pow(max(t.rgb, 0.0), vec3(uGamma));
    float lum = max(c.r, max(c.g, c.b));
    c = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, uSat);
    c = mix(c, uHazeC, uHaze * (1.0 - smoothstep(0.25, 0.85, lum)));
    float a = t.a * uAlpha;
    gl_FragColor = vec4(c * uLevel * a, a);
  }
`;

// a quad drawn into part of a plane (a screen, a sign box) with projective uv, so it sits in perspective
const quadVert = /* glsl */ `
  attribute vec3 uvq;
  varying vec3 vUvq;
  void main() { vUvq = uvq; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

// screen ad: our moth, as a red scanline hologram that flaps, with the screen's type around it
const adMothFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uMoth, uType;
  uniform float uTime, uDpr, uOn, uAsp, uPh, uHover;
  varying vec3 vUvq;
  ${common}
  void main() {
    vec2 uv = vUvq.xy / vUvq.z;
    vec2 tuv = vec2(uv.x, 1.0 - uv.y);
    // the moth at the screen: rows tear sideways
    float row = floor(tuv.y * 24.0), ts = floor(uTime * 14.0);
    tuv.x += uHover * step(0.7, hash(vec2(ts, row))) * (hash(vec2(row, ts)) - 0.5) * 0.09;
    float flap = 0.5 + 0.5 * sin(uPh);
    vec2 m = vec2((tuv.x - 0.5) * uAsp, tuv.y - 0.4) / 0.62;
    m.x /= mix(1.0, 0.22, flap * flap);
    vec2 muv = m + 0.5;
    vec4 mt = (muv.x > 0.0 && muv.x < 1.0 && muv.y > 0.0 && muv.y < 1.0) ? texture2D(uMoth, muv) : vec4(0.0);
    float lum = dot(mt.rgb, vec3(0.35, 0.45, 0.2));
    float ty = texture2D(uType, tuv).r;
    float line = step(0.4, fract(gl_FragCoord.y / (3.0 * uDpr)));
    vec3 red = vec3(1.0, 0.035, 0.12);
    float gs = floor(uTime * 5.0);
    float glitch = step(0.93, hash(vec2(gs, 1.0))) * step(abs(tuv.y - hash(vec2(gs, 2.0))), 0.05);
    vec3 col = red * (mt.a * (0.25 + 1.2 * lum) + ty * 1.1) * (0.18 + line) * (1.0 - glitch * 0.6) * (1.0 + 0.4 * uHover);
    col += vec3(0.01, 0.008, 0.02);
    gl_FragColor = vec4(col * uOn, 1.0 * uOn);
  }
`;

// screen ad: a column of kanji that never stops scrolling up, our title beside it
const adTypeFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uStrip, uType;
  uniform float uTime, uDpr, uOn, uScroll, uHover;
  varying vec3 vUvq;
  ${common}
  void main() {
    vec2 uv = vUvq.xy / vUvq.z;
    vec2 tuv = vec2(uv.x, 1.0 - uv.y);
    float row = floor(tuv.y * 24.0), ts = floor(uTime * 14.0);
    tuv.x += uHover * step(0.7, hash(vec2(ts, row))) * (hash(vec2(row, ts)) - 0.5) * 0.09;
    float s = texture2D(uStrip, vec2(tuv.x, fract(tuv.y * 0.5 + uScroll))).r;
    float ty = texture2D(uType, tuv).r;
    float line = step(0.4, fract(gl_FragCoord.y / (3.0 * uDpr)));
    vec3 red = vec3(1.0, 0.035, 0.12);
    vec3 col = red * (s * 0.95 + ty * 1.2) * (0.18 + line) * (1.0 + 0.4 * uHover);
    col += vec3(0.01, 0.006, 0.016);
    gl_FragColor = vec4(col * uOn, uOn);
  }
`;

// neon tubes: a canvas with the glyphs (R = glow, G = tube core), flickering now and then
const neonFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform vec3 uColor;
  uniform float uTime, uSeed, uOn, uHover;
  varying vec3 vUvq;
  ${common}
  void main() {
    vec2 uv = vUvq.xy / vUvq.z;
    vec2 t = texture2D(uTex, vec2(uv.x, 1.0 - uv.y)).rg;
    float ep = step(0.86, noise(vec2(uTime * 0.7 + uSeed * 13.0, uSeed)));
    float f = 1.0 - ep * step(0.5, hash(vec2(floor(uTime * 24.0), uSeed))) * 0.85;
    float buzz = step(0.5, hash(vec2(floor(uTime * 20.0), uSeed + 7.0)));
    f *= mix(1.0, 0.35 + 0.65 * buzz, uHover * 0.9) * (1.0 + 1.1 * uHover);
    vec3 col = uColor * t.r * 1.1 + mix(uColor, vec3(1.0), 0.65) * t.g * 1.5;
    col += vec3(0.012, 0.01, 0.014);
    gl_FragColor = vec4(col * f * uOn, uOn);
  }
`;

// our crest as a hologram on the megatower's panel; the ring of type turns
const crestFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform float uTime, uDpr, uOn, uSpin, uHover, uPulse;
  varying vec2 vUv;
  vec4 at(vec2 q, float bias) { return (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) ? vec4(0.0) : texture2D(uTex, vec2(q.x, 1.0 - q.y), bias); }
  void main() {
    // the quad is twice the crest, so a pulse can ring out past it
    vec2 p = (vUv - 0.5) * 2.0;
    float a = uSpin, c = cos(a), s = sin(a);
    vec2 r = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;
    float m = at(p + 0.5, 0.0).r;
    float ring = at(r, 0.0).g;
    float halo = at(p + 0.5, 4.0).r;
    float line = step(0.4, fract(gl_FragCoord.y / (3.0 * uDpr)));
    vec3 red = vec3(1.0, 0.035, 0.12);
    vec3 col = red * ((m * 1.25 + ring * 0.8) * (0.15 + line) + halo * 0.35) * (1.0 + 0.6 * uHover);
    // the crest answers the moth: a ring of light goes out
    float d = length(p) * 0.5, pr = mix(0.2, 0.5, uPulse);
    float k = (1.0 - uPulse);
    col += red * exp(-pow((d - pr) / 0.008, 2.0)) * k * k * 1.6 * (0.35 + line);
    gl_FragColor = vec4(col * uOn, 1.0);
  }
`;

export interface Plane {
  key: string;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  x: number; y: number; w: number; h: number; depth: number;
  ox: number; oy: number;      // extra offsets (entrances, exits)
}

export class Layers {
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 0.5, -0.5, -10, 10);
  planes: Plane[] = [];
  view = { x: 0, y: 0 };
  time = { value: 0 };
  dpr = { value: 1 };

  constructor(public renderer: THREE.WebGLRenderer) {}

  aspect(A: number) { this.camera.left = -A / 2; this.camera.right = A / 2; this.camera.updateProjectionMatrix(); }

  plane(key: string, tex: THREE.Texture, aspect: number, o: { x: number; y: number; h: number; depth: number; haze?: number; sway?: number; drift?: number; gamma?: number; level?: number; sat?: number }) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: planeVert, fragmentShader: planeFrag, transparent: true, depthTest: false, depthWrite: false,
      premultipliedAlpha: true, blending: THREE.NormalBlending,
      uniforms: {
        uTex: { value: tex }, uTime: this.time, uSway: { value: o.sway ?? 0 }, uDrift: { value: o.drift ?? 0 },
        uHaze: { value: o.haze ?? 0 }, uHazeC: { value: new THREE.Color(0.07, 0.08, 0.15) }, uAlpha: { value: 1 },
        uLevel: { value: o.level ?? 1 }, uGamma: { value: o.gamma ?? 1.08 }, uSat: { value: o.sat ?? 1 },
      },
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, o.sway ? 32 : 1, o.sway ? 8 : 1), mat);
    mesh.frustumCulled = false;
    const p: Plane = { key, mesh, x: o.x, y: o.y, h: o.h, w: o.h * aspect, depth: o.depth, ox: 0, oy: 0 };
    mesh.scale.set(p.w, p.h, 1);
    this.planes.push(p);
    this.scene.add(mesh);
    this.order();
    return p;
  }

  /** a sprite-like child drawn in its plane's space (u, v of the plane; size in plane units) */
  attach(p: Plane, obj: THREE.Object3D, order = 0.5) {
    p.mesh.add(obj);
    obj.renderOrder = p.mesh.renderOrder + order;
    return obj;
  }

  /** a perspective quad over part of a plane: corners TL, TR, BR, BL in the plane's uv */
  quad(p: Plane, corners: [number, number][], frag: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.Blending = THREE.NormalBlending) {
    const pts = corners.map(([u, v]) => new THREE.Vector2(u - 0.5, 0.5 - v));
    const [a, b, c, d] = pts;
    // diagonals a-c and b-d meet at x: weights for projective interpolation
    const den = (a.x - c.x) * (b.y - d.y) - (a.y - c.y) * (b.x - d.x);
    const t = ((a.x - b.x) * (b.y - d.y) - (a.y - b.y) * (b.x - d.x)) / den;
    const x = new THREE.Vector2(a.x + t * (c.x - a.x), a.y + t * (c.y - a.y));
    const da = a.distanceTo(x), db = b.distanceTo(x), dc = c.distanceTo(x), dd = d.distanceTo(x);
    const q = [(da + dc) / dc, (db + dd) / dd, (dc + da) / da, (dd + db) / db];
    const uvs = [[0, 1], [1, 1], [1, 0], [0, 0]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((v) => [v.x, v.y, 0]), 3));
    g.setAttribute('uvq', new THREE.Float32BufferAttribute(uvs.flatMap(([u, v], i) => [u * q[i], v * q[i], q[i]]), 3));
    g.setIndex([0, 3, 1, 1, 3, 2]);
    const mat = new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader: frag, uniforms: { uTime: this.time, uDpr: this.dpr, ...uniforms }, transparent: true, depthTest: false, depthWrite: false, blending });
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    this.attach(p, mesh);
    return mesh;
  }

  order() {
    // far first; everything is transparent, so renderOrder alone decides
    [...this.planes].sort((a, b) => b.depth - a.depth).forEach((p, i) => {
      p.mesh.renderOrder = i * 10;
      p.mesh.children.forEach((c) => (c.renderOrder = i * 10 + 5));
    });
  }

  /** place every plane for the viewer's position */
  update() {
    for (const p of this.planes) {
      p.mesh.position.set(p.x + p.ox - this.view.x / p.depth, p.y + p.oy - this.view.y / p.depth, 0);
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }
}

export const shaders = { adMothFrag, adTypeFrag, neonFrag, crestFrag, common };
