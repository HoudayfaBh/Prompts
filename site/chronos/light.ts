import * as THREE from 'three';

/**
 * The light. A small studio is worked out once into a cube map, blurrier at each size,
 * and every metal in the watch is a way of looking into it.
 */
const STUDIO = /* glsl */`
float box(vec3 r, vec3 c, vec2 h, float soft) {
  c = normalize(c); float d = dot(r, c); if (d <= .02) return 0.;
  vec3 t = normalize(cross(abs(c.y) > .9 ? vec3(0,0,1) : vec3(0,1,0), c)), b = cross(c, t);
  vec2 q = vec2(dot(r, t), dot(r, b)) / d, e = smoothstep(h + soft, h - soft, abs(q));
  return e.x * e.y;
}
vec3 studio(vec3 d) {
  vec3 c = mix(vec3(.016,.018,.017), vec3(.20,.207,.203), smoothstep(-.25, 1., d.z));
  // The scrim overhead: a wide cloth, bright at the top left and falling away past the middle.
  float k = box(d, vec3(-.62,.68,1.), vec2(.78,.62), .34);
  c += k * mix(.28, 3.1, smoothstep(.42, 1.02, dot(d, normalize(vec3(-.8,.78,.62))))) * vec3(1.,.992,.975);
  // A second, dimmer cloth on the right so that flat faces never go black.
  c += box(d, vec3(.66,-.40,1.), vec2(.40,.30), .26) * .42 * vec3(.94,.98,1.);
  // Strips.
  c += box(d, vec3(1.,.12,.42), vec2(.085,.95), .035) * 4.2 * vec3(.93,.97,1.);
  c += box(d, vec3(-1.,-.45,.34), vec2(.07,.75), .03) * 2.6 * vec3(1.,.98,.94);
  c += box(d, vec3(.12,1.,.16), vec2(1.1,.085), .035) * 3.8;
  c += box(d, vec3(.35,-1.,.5), vec2(.55,.06), .03) * 1.5 * vec3(.96,1.,.98);
  // Lamps far off, for the sparks on the bevels.
  c += smoothstep(.9990, .99965, dot(d, normalize(vec3(.62,.62,.62)))) * 22.;
  c += smoothstep(.9990, .99965, dot(d, normalize(vec3(-.75,.1,.66)))) * 18.;
  c += smoothstep(.9992, .99970, dot(d, normalize(vec3(.1,-.72,.7)))) * 13.;
  c += smoothstep(.9992, .99970, dot(d, normalize(vec3(.83,-.4,.38)))) * 16.;
  return c;
}`;

export const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
export const flat = new THREE.Camera();
/** A full-screen pass. */
export class Pass {
  mat: THREE.ShaderMaterial; private s = new THREE.Scene();
  constructor(frag: string, uniforms: Record<string, THREE.IUniform>, o: Partial<THREE.ShaderMaterialParameters> = {}) {
    this.mat = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 u; void main() { u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 u;\n${frag}`, uniforms, depthTest: false, depthWrite: false, ...o });
    const m = new THREE.Mesh(tri, this.mat); m.frustumCulled = false; this.s.add(m);
  }
  draw(r: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget | null, face = 0, mip = 0) { r.setRenderTarget(to, face, mip); r.render(this.s, flat); }
}

export const LODS = 6;
export function studio(r: THREE.WebGLRenderer) {
  const S = 256, cube = new THREE.WebGLCubeRenderTarget(S, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const p = new Pass(/* glsl */`
    uniform int face; uniform float wide; ${STUDIO}
    vec3 dir(vec2 q) { q = q * 2. - 1.;
      if (face == 0) return vec3(1., -q.y, -q.x); if (face == 1) return vec3(-1., -q.y, q.x); if (face == 2) return vec3(q.x, 1., q.y);
      if (face == 3) return vec3(q.x, -1., -q.y); if (face == 4) return vec3(q.x, -q.y, 1.); return vec3(-q.x, -q.y, -1.); }
    void main() {
      vec3 n = normalize(dir(u)), t = normalize(cross(abs(n.y) > .9 ? vec3(1,0,0) : vec3(0,1,0), n)), b = cross(n, t), c = vec3(0); float w = 0.;
      for (int i = 0; i < 160; i++) { float f = (float(i) + .5) / 160., r = sqrt(f) * wide, a = float(i) * 2.399963; float k = exp(-2.6 * f); c += k * studio(normalize(n + (t * cos(a) + b * sin(a)) * r)); w += k; }
      gl_FragColor = vec4(min(c / w, vec3(30.)), 1.);
    }`, { face: { value: 0 }, wide: { value: 0 } });
  const draw = () => { for (let m = 0; m <= LODS; m++) for (let f = 0; f < 6; f++) { cube.viewport.set(0, 0, S >> m, S >> m); cube.scissor.set(0, 0, S >> m, S >> m); p.mat.uniforms.face.value = f; p.mat.uniforms.wide.value = Math.tan(Math.min(1.1, 0.0042 * 2 ** (m * 1.12 + (m ? 0.6 : 0)))); p.draw(r, cube, f, m); } };
  draw(); cube.texture.generateMipmaps = false; draw(); r.setRenderTarget(null);
  return cube.texture;
}

/** Fine random lines, for everything that has been brushed. */
export function grain() {
  const S = 512, d = new Uint8Array(S * S * 4); let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 255;
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

/** The key light's shadow. `fit` follows the part of the bench in view. */
export class Shade {
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 100); target: THREE.WebGLRenderTarget; matrix = new THREE.Matrix4(); dir = new THREE.Vector3(-0.5, 0.62, 1.25).normalize();
  constructor(public size: number) {
    this.target = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.FloatType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.target.depthTexture!.minFilter = this.target.depthTexture!.magFilter = THREE.NearestFilter;
  }
  fit(x: number, y: number, half: number, deep: number) {
    const c = this.cam; c.left = c.bottom = -half; c.right = c.top = half; c.near = 0; c.far = deep * 2; c.up.set(0, 1, 0);
    c.position.set(x, y, 0).addScaledVector(this.dir, deep); c.lookAt(x, y, 0); c.updateMatrixWorld(); c.updateProjectionMatrix();
    this.matrix.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  }
}
