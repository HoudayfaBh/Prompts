import * as THREE from 'three';
import { Pass } from './light';

/** From the rendered sheet to the page: shade in the corners, focus, glow, film curve. The canvas stays transparent. */
export class Lens {
  rt!: THREE.WebGLRenderTarget; private ao: THREE.WebGLRenderTarget[] = []; private dof!: THREE.WebGLRenderTarget; private glow: THREE.WebGLRenderTarget[] = [];
  aoOn = true; glowOn = true; samples = 4; w = 1; h = 1;
  readonly u = {
    tDepth: { value: null as THREE.Texture | null }, tScene: { value: null as THREE.Texture | null }, tAo: { value: null as THREE.Texture | null }, tGlow: { value: null as THREE.Texture | null }, tDof: { value: null as THREE.Texture | null },
    px: { value: new THREE.Vector2() }, nearFar: { value: new THREE.Vector2() }, tanHalf: { value: new THREE.Vector2() }, radius: { value: 2 }, beyond: { value: 1e9 }, focus: { value: 100 }, aperture: { value: 0 }, expose: { value: 1 }, aoPow: { value: 1 }, glowK: { value: 0.1 }, seed: { value: 0 }, dir: { value: new THREE.Vector2() }, off: { value: 1 },
  };
  private pAo: Pass; private pBlur: Pass; private pDof: Pass; private pDown: Pass; private pUp: Pass; private pOut: Pass;
  constructor(private r: THREE.WebGLRenderer) {
    const u = this.u, depth = /* glsl */`
      uniform sampler2D tDepth; uniform vec2 px, nearFar, tanHalf;
      float ez(vec2 q) { float d = textureLod(tDepth, q, 0.).r * 2. - 1.; return 2. * nearFar.x * nearFar.y / (nearFar.y + nearFar.x - d * (nearFar.y - nearFar.x)); }
      vec3 pos(vec2 q) { float z = ez(q); return vec3((q * 2. - 1.) * tanHalf * z, -z); }
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;
    this.pAo = new Pass(/* glsl */`${depth} uniform float radius, beyond;
      void main() {
        vec3 p = pos(u); if (-p.z > min(nearFar.y * .98, beyond)) { gl_FragColor = vec4(1.); return; }
        vec3 r = pos(u + vec2(px.x, 0)) - p, l = p - pos(u - vec2(px.x, 0)), t = pos(u + vec2(0, px.y)) - p, b = p - pos(u - vec2(0, px.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
        float R = radius / (-p.z * tanHalf.y * 2.), a = ign(gl_FragCoord.xy) * 6.2831853, o = 0.;
        for (int i = 0; i < 9; i++) {
          float f = (float(i) + .5) / 9., s = f * f, g = a + f * 6.2831853 * 3.; vec2 q = u + vec2(cos(g) * tanHalf.y / tanHalf.x, sin(g)) * R * (s + .02);
          vec3 v = pos(q) - p; float vv = dot(v, v), vn = dot(v, n) - radius * .012; o += max(0., 1. - vv / (radius * radius)) * max(0., vn) / (sqrt(vv) + radius * .02);
        }
        gl_FragColor = vec4(clamp(1. - o / 9. * 2.4, 0., 1.), 0., 0., 1.);
      }`, u);
    this.pBlur = new Pass(/* glsl */`${depth} uniform sampler2D tAo; uniform vec2 dir; uniform float beyond;
      void main() { float z = ez(u), s = 0., w = 0.; if (z > beyond) { gl_FragColor = vec4(1.); return; } for (int i = -3; i <= 3; i++) { vec2 q = u + dir * float(i); float k = exp(-float(i * i) * .14) * exp(-abs(ez(q) - z) / (z * .004)); s += textureLod(tAo, q, 0.).r * k; w += k; } gl_FragColor = vec4(s / w); }`, u);
    this.pDof = new Pass(/* glsl */`${depth} uniform sampler2D tScene; uniform float focus, aperture;
      float coc(vec2 q) { float z = ez(q); return clamp((z - focus) / z * aperture, -.035, .035); }
      void main() {
        float c0 = coc(u); vec4 s = vec4(0); float w = 0., a = ign(gl_FragCoord.xy) * 6.2831853; float big = abs(c0);
        for (int i = 0; i < 8; i++) { float t = float(i) * .785398 + a; big = max(big, abs(min(0., coc(u + vec2(cos(t) * px.x / px.y, sin(t)) * .016)))); }
        if (big < px.y * 1.2) { gl_FragColor = textureLod(tScene, u, 0.); return; }
        for (int i = 0; i < 30; i++) { float f = sqrt((float(i) + .5) / 30.), t = a + float(i) * 2.399963; vec2 o = vec2(cos(t) * px.x / px.y, sin(t)) * f * big; float c = coc(u + o), reach = c < 0. ? abs(c) : min(abs(c), max(abs(c0), px.y)); float k = smoothstep(f * big - px.y * 1.5, f * big + px.y * .5, reach) / max(reach * reach, px.y * px.y); vec4 t4 = textureLod(tScene, u + o, 0.); s += t4 * k; w += k; }
        vec4 base = textureLod(tScene, u, 0.); float k0 = 1. / max(c0 * c0, px.y * px.y) * .2; gl_FragColor = (s + base * k0) / (w + k0);
      }`, u);
    this.pDown = new Pass(/* glsl */`uniform sampler2D tScene; uniform vec2 px; uniform float off;
      void main() { vec4 s = vec4(0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec4 c = textureLod(tScene, u + vec2(x, y) * px, 0.); if (off > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.9, 2.6, l) / (1. + l * .06); } s += c; } gl_FragColor = vec4(s.rgb / 9., 1.); }`, u);
    this.pUp = new Pass(/* glsl */`uniform sampler2D tScene; uniform vec2 px; uniform float off;
      void main() { vec3 s = vec3(0); for (int i = 0; i < 8; i++) { float t = float(i) * .785398; s += textureLod(tScene, u + vec2(cos(t), sin(t)) * px * 1.4, 0.).rgb; } gl_FragColor = vec4(s / 8. * off, 1.); }`, u, { blending: THREE.AdditiveBlending, transparent: true });
    this.pOut = new Pass(/* glsl */`${depth} uniform sampler2D tScene, tAo, tGlow, tDof; uniform float expose, aoPow, glowK, seed, focus, aperture;
      float coc(vec2 q) { float z = ez(q); return clamp((z - focus) / z * aperture, -.035, .035); }
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 film(vec3 c) { float a = .8 - .04, x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < a) return c; float d = 1. - a, q = 1. - d * d / (p + d - a); c *= q / p; float g = 1. - 1. / (.15 * (p - q) + 1.); return mix(c, vec3(q), g); }
      void main() {
        vec4 c = textureLod(tScene, u, 0.); float ao = mix(1., textureLod(tAo, u, 0.).r, aoPow);
        if (aperture > .0005) { float c0 = coc(u), big = abs(c0); for (int i = 0; i < 6; i++) { float t = float(i) * 1.0472; big = max(big, -min(0., coc(u + vec2(cos(t) * px.x / px.y, sin(t)) * .011)) * .9); } float m = smoothstep(px.y * .7, px.y * 2.6, big); c = mix(c, textureLod(tDof, u, 0.), m); ao = mix(ao, 1., m * .75); } c.rgb *= mix(vec3(ao * ao), vec3(ao), vec3(.35, .3, .25)); c.a = 1. - (1. - c.a) * mix(1., ao, .75);
        c.rgb += textureLod(tGlow, u, 0.).rgb * glowK; c.rgb = film(max(c.rgb * expose, 0.));
        c.rgb = mix(12.92 * c.rgb, 1.055 * pow(max(c.rgb, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c.rgb));
        c.rgb += (h(gl_FragCoord.xy + seed) - .5) * .014 * c.a; c.a = max(c.a, 0.); gl_FragColor = c;
      }`, u);
  }
  size(w: number, h: number) {
    this.w = w; this.h = h; for (const t of [this.rt, this.dof, ...this.ao, ...this.glow]) t?.dispose();
    const hf = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.rt.depthTexture!.minFilter = this.rt.depthTexture!.magFilter = THREE.NearestFilter;
    this.dof = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), hf);
    const a = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RedFormat } as const;
    this.ao = [0, 1].map(() => new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), a));
    this.glow = [2, 4, 8, 16, 32].map((k) => new THREE.WebGLRenderTarget(Math.ceil(w / k), Math.ceil(h / k), hf));
  }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.r, u = this.u; r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(); r.render(scene, cam);
    u.tDepth.value = this.rt.depthTexture; u.nearFar.value.set(cam.near, cam.far); const t = Math.tan((cam.fov * Math.PI) / 360); u.tanHalf.value.set(t * cam.aspect, t);
    u.px.value.set(1 / this.w, 1 / this.h);
    if (this.aoOn) { this.pAo.draw(r, this.ao[0]); u.tAo.value = this.ao[0].texture; u.dir.value.set(2 / this.w, 0); this.pBlur.draw(r, this.ao[1]); u.tAo.value = this.ao[1].texture; u.dir.value.set(0, 2 / this.h); this.pBlur.draw(r, this.ao[0]); }
    u.tScene.value = this.rt.texture; const src = this.rt.texture;
    if (u.aperture.value > 0.0005) { u.px.value.set(2 / this.w, 2 / this.h); this.pDof.draw(r, this.dof); u.tDof.value = this.dof.texture; u.px.value.set(1 / this.w, 1 / this.h); }
    if (this.glowOn) {
      this.glow.forEach((g, i) => { const from = i ? this.glow[i - 1] : null; u.tScene.value = from ? from.texture : src; u.px.value.set(1 / (from?.width ?? this.w), 1 / (from?.height ?? this.h)); u.off.value = i ? 0 : 1; this.pDown.draw(r, g); });
      for (let i = this.glow.length - 1; i > 0; i--) { u.tScene.value = this.glow[i].texture; u.px.value.set(1 / this.glow[i].width, 1 / this.glow[i].height); u.off.value = 0.8; r.autoClear = false; this.pUp.draw(r, this.glow[i - 1]); r.autoClear = true; }
      u.tGlow.value = this.glow[0].texture;
    }
    u.tScene.value = src; u.tDepth.value = this.rt.depthTexture; u.tAo.value = this.ao[0].texture; u.px.value.set(1 / this.w, 1 / this.h); u.seed.value = (u.seed.value + 1.7) % 100; r.setRenderTarget(null); r.clear(); this.pOut.draw(r, null);
  }
}
