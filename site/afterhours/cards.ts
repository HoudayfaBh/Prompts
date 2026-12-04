// AFTER HOURS v3: eye-level scenes built like a stage. Flat picture cards stand on a wet street at real depths,
// each mirrored in the ground; signs, screens and steam are drawn in code on and around them.
import * as THREE from 'three';

export const noiseGLSL = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`;

const cardVert = /* glsl */ `
  varying vec2 vUv; varying vec3 vW;
  void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;
const cardFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform float uLevel, uFog, uAlpha, uMirror, uTime, uDawn, uFoot, uFeather;
  uniform vec3 uFogC;
  varying vec2 vUv; varying vec3 vW;
  ${noiseGLSL}
  void main() {
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
    vec4 t;
    float fade = 1.0;
    if (uMirror > 0.5) {
      // the reflection in the wet street: rippled, softened, fading with distance from the card's foot
      float d = vUv.y;
      uv.x += (noise(vec2(vUv.x * 7.0, vW.y * 9.0 + uTime * 1.7)) - 0.5) * 0.012 * (0.3 + d);
      uv.y += (noise(vec2(vUv.x * 30.0, uTime * 0.8)) - 0.5) * 0.004;
      t = texture2D(uTex, uv, 1.5);
      fade = exp(-d * 1.6) * 0.88;
    } else if (uv.y < 0.03) {
      // above the picture: its own sky, blurred and carried on upward
      vec4 sharp = texture2D(uTex, vec2(uv.x, max(uv.y, 0.001)));
      vec4 soft = texture2D(uTex, vec2(uv.x, 0.004), 6.0);
      t = mix(soft, sharp, smoothstep(0.0, 0.03, uv.y));
      t.rgb *= 1.0 - clamp(-uv.y * 1.2, 0.0, 0.45);
    } else t = texture2D(uTex, uv);
    vec3 c = t.rgb * uLevel;
    // pre-dawn: the sky part of a backdrop lifts toward blue
    c += uDawn * vec3(0.05, 0.09, 0.16) * smoothstep(0.75, 0.25, uv.y) * (1.0 - smoothstep(0.2, 0.6, max(c.r, max(c.g, c.b))));
    c = mix(c, uFogC, uFog);
    float a = t.a * uAlpha * fade;
    if (uFeather > 0.0) a *= smoothstep(uFoot, uFoot + uFeather, vUv.y);
    gl_FragColor = vec4(c * a, a);
  }
`;

export type Card = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> & { mirror?: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; w: number; h: number; hinge: THREE.Group };

/** a picture standing on the ground: its foot at (x, y, z), h metres tall; hinged at its foot so it can pop up */
export function card(scene: THREE.Object3D, tex: THREE.Texture, aspect: number, o: { x: number; y?: number; z: number; h: number; level?: number; fog?: number; reflect?: boolean; time: { value: number }; crop?: number; feather?: number; ext?: number }) {
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
  if (o.crop) {
    // show only the picture's top part (v from 0 to crop): a backdrop cut at its horizon
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (1 - uv.getY(i)) * o.crop);
    aspect = aspect / o.crop;
  }
  if (o.ext) {
    // carry the picture's sky on above its top edge (for tall screens)
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute, pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const bottom = 1 - (o.crop ?? 1);
    for (let i = 0; i < uv.count; i++) if (pos.getY(i) > 0.5) uv.setY(i, 1 + o.ext * (1 - bottom));
    pos.needsUpdate = true;
  }
  const u = () => ({
    uTex: { value: tex }, uLevel: { value: o.level ?? 1 }, uFog: { value: o.fog ?? 0 }, uFogC: { value: new THREE.Color(0.04, 0.045, 0.07) },
    uAlpha: { value: 1 }, uMirror: { value: 0 }, uTime: o.time, uDawn: { value: 0 },
    uFoot: { value: o.crop ? 1 - o.crop : 0 }, uFeather: { value: o.feather ?? 0 },
  });
  const mat = new THREE.ShaderMaterial({ vertexShader: cardVert, fragmentShader: cardFrag, uniforms: u(), transparent: true, depthWrite: false, premultipliedAlpha: true });
  const hinge = new THREE.Group();
  hinge.position.set(o.x, o.y ?? 0, o.z);
  const m = new THREE.Mesh(geo, mat) as unknown as Card;
  m.w = o.h * aspect; m.h = o.h * (1 + (o.ext ?? 0)); m.hinge = hinge;
  m.scale.set(m.w, m.h, 1);
  hinge.add(m); scene.add(hinge);
  if (o.reflect !== false) {
    const mu = u(); mu.uMirror.value = 1; mu.uFeather.value = 0;
    const mm = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: cardVert, fragmentShader: cardFrag, uniforms: mu, transparent: true, depthWrite: false, premultipliedAlpha: true }));
    mm.scale.set(m.w, -m.h, 1);
    mm.position.set(o.x, -(o.y ?? 0), o.z);
    scene.add(mm);
    m.mirror = mm as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  }
  return m;
}

/** draw order for see-through cards: reflections first (far to near), then the ground, then the cards (far to near) */
export function sortCards(cards: Card[], ground: THREE.Object3D, extra: { obj: THREE.Object3D; z: number }[] = []) {
  const all = [...cards.map((c) => ({ obj: c as THREE.Object3D, z: c.hinge.position.z, c })), ...extra.map((e) => ({ ...e, c: null as Card | null }))].sort((a, b) => a.z - b.z);
  cards.slice().sort((a, b) => a.hinge.position.z - b.hinge.position.z).forEach((c, i) => { if (c.mirror) { c.mirror.renderOrder = i; c.mirror.children.forEach((ch) => (ch.renderOrder = i + 0.5)); } });
  ground.renderOrder = 100;
  all.forEach((e, i) => {
    e.obj.renderOrder = 200 + i * 10;
    e.obj.traverse((ch) => { if (ch !== e.obj) ch.renderOrder = 200 + i * 10 + 5; });
  });
}

// a projective quad over part of a card (a sign, a screen): corners TL, TR, BR, BL in the card's uv (v from the top)
export const quadVert = /* glsl */ `
  attribute vec3 uvq;
  varying vec3 vUvq;
  void main() { vUvq = uvq; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
export function quadOn(c: Card, corners: number[][], frag: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.Blending = THREE.NormalBlending) {
  const pts = corners.map(([u, v]) => new THREE.Vector2(u - 0.5, 1 - v));
  const [a, b, cc, d] = pts;
  const den = (a.x - cc.x) * (b.y - d.y) - (a.y - cc.y) * (b.x - d.x);
  const t = ((a.x - b.x) * (b.y - d.y) - (a.y - b.y) * (b.x - d.x)) / den;
  const x = new THREE.Vector2(a.x + t * (cc.x - a.x), a.y + t * (cc.y - a.y));
  const da = a.distanceTo(x), db = b.distanceTo(x), dc = cc.distanceTo(x), dd = d.distanceTo(x);
  const q = [(da + dc) / dc, (db + dd) / dd, (dc + da) / da, (dd + db) / db];
  const uvs = [[0, 1], [1, 1], [1, 0], [0, 0]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((v) => [v.x, v.y, 0.001]), 3));
  g.setAttribute('uvq', new THREE.Float32BufferAttribute(uvs.flatMap(([u, v], i) => [u * q[i], v * q[i], q[i]]), 3));
  g.setIndex([0, 3, 1, 1, 3, 2]);
  const mat = new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader: frag, uniforms, transparent: true, depthWrite: false, blending });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  c.add(mesh);
  // the same light, mirrored in the wet street
  if (c.mirror) { const mm = new THREE.Mesh(g, mat); mm.frustumCulled = false; c.mirror.add(mm); }
  return mesh;
}
/** the centre of a card's uv point in world space */
export function onCard(c: Card, u: number, v: number) {
  return new THREE.Vector3(u - 0.5, 1 - v, 0).applyMatrix4(c.matrixWorld);
}

// ---------------------------------------------------------------- neon and light boxes, in our type
// R = glow, G = tube core (neon); for light boxes, R = ink
export const neonQuadFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform vec3 uColor;
  uniform float uTime, uSeed, uOn, uHover;
  varying vec3 vUvq;
  ${noiseGLSL}
  void main() {
    vec2 uv = vUvq.xy / vUvq.z;
    vec2 t = texture2D(uTex, vec2(uv.x, 1.0 - uv.y)).rg;
    float ep = step(0.88, noise(vec2(uTime * 0.6 + uSeed * 13.0, uSeed)));
    float f = 1.0 - ep * step(0.5, hash(vec2(floor(uTime * 24.0), uSeed))) * 0.85;
    float buzz = step(0.5, hash(vec2(floor(uTime * 20.0), uSeed + 7.0)));
    f *= mix(1.0, 0.35 + 0.65 * buzz, uHover * 0.9) * (1.0 + 1.0 * uHover);
    vec3 col = uColor * t.r * 1.1 + mix(uColor, vec3(1.0), 0.6) * t.g * 1.5;
    gl_FragColor = vec4(col * f * uOn, 1.0);   // added (AdditiveBlending)
  }
`;
export const lightboxFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform vec3 uInk;
  uniform float uOn;
  varying vec3 vUvq;
  void main() {
    vec2 uv = vUvq.xy / vUvq.z;
    float ink = texture2D(uTex, vec2(uv.x, 1.0 - uv.y)).r;
    gl_FragColor = vec4(uInk * ink, ink * 0.92 * uOn);
  }
`;

/** neon tubes of text on a canvas: R glow, G core; vertical stacks one glyph per line */
export function neonCanvas(lines: string[], o: { w: number; h: number; font: (s: number) => string; vertical?: boolean; frame?: boolean }) {
  const c = document.createElement('canvas'); c.width = o.w; c.height = o.h;
  const g = c.getContext('2d')!;
  const draw = (ctx: CanvasRenderingContext2D, blur: number, lwK: number) => {
    ctx.clearRect(0, 0, o.w, o.h);
    ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.shadowColor = '#fff'; ctx.shadowBlur = blur;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (o.vertical) {
      const chars = [...lines.join('')];
      const size = Math.min(o.w * 0.72, (o.h * 0.86) / chars.length);
      ctx.font = o.font(size); ctx.lineWidth = size * lwK;
      chars.forEach((ch, i) => ctx.strokeText(ch, o.w / 2, o.h / 2 + (i - (chars.length - 1) / 2) * size * 1.02));
    } else {
      const size0 = (o.h * 0.8) / lines.length;
      lines.forEach((ln, i) => {
        let size = size0 * (i === 0 ? 1 : 0.42);
        ctx.font = o.font(size);
        const wmax = o.w * 0.86; const mw = ctx.measureText(ln).width; if (mw > wmax) { size *= wmax / mw; ctx.font = o.font(size); }
        ctx.lineWidth = size * lwK;
        const y = lines.length === 1 ? o.h / 2 : i === 0 ? o.h * 0.42 : o.h * 0.8;
        ctx.strokeText(ln, o.w / 2, y);
      });
    }
    if (o.frame) { ctx.lineWidth = Math.min(o.w, o.h) * 0.02; ctx.strokeRect(o.w * 0.05, o.h * 0.04, o.w * 0.9, o.h * 0.92); }
  };
  const glow = document.createElement('canvas'); glow.width = o.w; glow.height = o.h;
  const core = document.createElement('canvas'); core.width = o.w; core.height = o.h;
  draw(glow.getContext('2d')!, Math.min(o.w, o.h) * 0.06, 0.1);
  draw(core.getContext('2d')!, 0, 0.035);
  const out = g.createImageData(o.w, o.h);
  const a = glow.getContext('2d')!.getImageData(0, 0, o.w, o.h).data, b = core.getContext('2d')!.getImageData(0, 0, o.w, o.h).data;
  for (let i = 0; i < o.w * o.h * 4; i += 4) { out.data[i] = a[i + 3]; out.data[i + 1] = b[i + 3]; out.data[i + 3] = 255; }
  g.putImageData(out, 0, 0);
  return c;
}

/** black ink for a light box (R) */
export function inkCanvas(lines: string[], o: { w: number; h: number; font: (s: number) => string; vertical?: boolean }) {
  const c = document.createElement('canvas'); c.width = o.w; c.height = o.h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, o.w, o.h); g.fillStyle = '#fff';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (o.vertical) {
    const chars = [...lines[0]];
    const size = Math.min(o.w * 0.7, (o.h * 0.8) / (chars.length + (lines[1] ? 0.6 : 0)));
    g.font = o.font(size);
    chars.forEach((ch, i) => g.fillText(ch, o.w / 2, o.h * 0.08 + size * (i + 0.5) * 1.02));
    if (lines[1]) { g.save(); g.font = o.font(size * 0.22); g.fillText(lines[1], o.w / 2, o.h * 0.08 + size * (chars.length + 0.35) * 1.02); g.restore(); }
  } else {
    let size = o.h * 0.56; g.font = o.font(size);
    const mw = g.measureText(lines[0]).width; if (mw > o.w * 0.86) { size *= (o.w * 0.86) / mw; g.font = o.font(size); }
    g.fillText(lines[0], o.w / 2, o.h * (lines[1] ? 0.42 : 0.52));
    if (lines[1]) { g.font = o.font(size * 0.3); g.fillText(lines[1], o.w / 2, o.h * 0.82); }
  }
  return c;
}

// ---------------------------------------------------------------- a hanging sign that swings on its wires
const hangFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform vec3 uColor;
  uniform float uTime, uSeed, uOn, uHover, uDim;
  varying vec2 vUv;
  ${noiseGLSL}
  void main() {
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
    if (uDim < 0.99) uv.x += (noise(vec2(vUv.y * 9.0, uTime * 1.6 + uSeed)) - 0.5) * 0.05;   // rippled in the water
    vec2 t = texture2D(uTex, uv).rg;
    float ep = step(0.9, noise(vec2(uTime * 0.5 + uSeed * 13.0, uSeed)));
    float f = 1.0 - ep * step(0.5, hash(vec2(floor(uTime * 24.0), uSeed))) * 0.85;
    float buzz = step(0.45, hash(vec2(floor(uTime * 22.0), uSeed + 7.0)));
    f *= mix(1.0, 0.3 + 0.7 * buzz, uHover * 0.9) * (1.0 + 0.9 * uHover);
    // a dark plate behind the tubes, its edge catching the tubes' light
    vec2 e = min(vUv, 1.0 - vUv);
    float edge = 1.0 - smoothstep(0.0, 0.03, min(e.x, e.y * 0.5));
    vec3 plate = vec3(0.012, 0.012, 0.016) + uColor * 0.05 * f * uOn + edge * uColor * 0.12 * uOn;
    vec3 col = plate + (uColor * t.r * 1.15 + mix(uColor, vec3(1.0), 0.6) * t.g * 1.6) * f * uOn;
    gl_FragColor = vec4(col * uDim, 1.0);
  }
`;
const wireFrag = /* glsl */ `precision highp float; void main() { gl_FragColor = vec4(0.01, 0.01, 0.012, 1.0); }`;
const uvVert = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export interface Hanging { group: THREE.Group; mirror?: THREE.Group; sign: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; a: number; v: number; hover: number; seed: number; w: number; h: number; top: THREE.Vector3 }
export function hangingSign(scene: THREE.Object3D, tex: THREE.Texture, color: THREE.Color, o: { x: number; top: number; z: number; w: number; h: number; drop: number; seed: number; time: { value: number }; cable?: number; reflect?: boolean }): Hanging {
  const group = new THREE.Group();
  group.position.set(o.x, o.top, o.z);
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, -0.5, 0);
  const sign = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    vertexShader: uvVert, fragmentShader: hangFrag,
    uniforms: { uTex: { value: tex }, uColor: { value: color }, uTime: o.time, uSeed: { value: o.seed }, uOn: { value: 1 }, uHover: { value: 0 }, uDim: { value: 1 } },
  }));
  sign.scale.set(o.w, o.h, 1); sign.position.y = -o.drop;
  const wireGeo = new THREE.PlaneGeometry(0.018, o.drop); wireGeo.translate(0, -o.drop / 2, 0);
  const wm = new THREE.ShaderMaterial({ vertexShader: uvVert, fragmentShader: wireFrag });
  const w1 = new THREE.Mesh(wireGeo, wm), w2 = new THREE.Mesh(wireGeo, wm);
  w1.position.x = -o.w * 0.4; w2.position.x = o.w * 0.4;
  group.add(sign, w1, w2);
  // the cable it hangs from, across the street
  const cable = new THREE.Mesh(new THREE.PlaneGeometry(o.cable ?? 16, 0.03), wm);
  cable.position.set(o.cable ? 0 : -o.x, 0.02, 0); group.add(cable);
  scene.add(group);
  // its reflection: mirrored about the street, dimmer, rippled; it swings the other way
  let mirror: THREE.Group | undefined;
  if (o.reflect !== false) {
    mirror = new THREE.Group();
    mirror.position.set(o.x, -o.top, o.z); mirror.scale.y = -1;
    const mu = { ...sign.material.uniforms, uDim: { value: 0.42 } };
    const ms = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: uvVert, fragmentShader: hangFrag, uniforms: mu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    ms.scale.copy(sign.scale); ms.position.copy(sign.position);
    mirror.add(ms);
    scene.add(mirror);
  }
  return { group, mirror, sign, a: 0, v: 0, hover: 0, seed: o.seed, w: o.w, h: o.h, top: new THREE.Vector3(o.x, o.top, o.z) };
}

// ---------------------------------------------------------------- steam over pots
const steamFrag = /* glsl */ `
  precision highp float;
  uniform float uTime, uSeed, uAmt;
  uniform vec3 uColor;
  varying vec2 vUv;
  ${noiseGLSL}
  void main() {
    vec2 p = vUv;
    float rise = uTime * 0.22 + uSeed;
    vec2 q = vec2(p.x * 2.6 + sin(p.y * 4.0 + uTime * 0.7 + uSeed) * 0.25, p.y * 2.2 - rise);
    float n = noise(q * 1.6) * 0.6 + noise(q * 3.7 + 4.0) * 0.3 + noise(q * 8.0) * 0.1;
    float col = smoothstep(0.42, 0.85, n);
    float shape = (1.0 - smoothstep(0.08, 0.5, abs(p.x - 0.5) * (1.6 - p.y))) * smoothstep(0.0, 0.18, p.y) * (1.0 - smoothstep(0.45, 1.0, p.y));
    float a = col * shape * uAmt;
    gl_FragColor = vec4(uColor * a, a * 0.85);
  }
`;
export function steam(scene: THREE.Object3D, at: THREE.Vector3, w: number, h: number, seed: number, time: { value: number }, color = new THREE.Color(0.6, 0.52, 0.45)) {
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    vertexShader: uvVert, fragmentShader: steamFrag, transparent: true, depthWrite: false, premultipliedAlpha: true,
    uniforms: { uTime: time, uSeed: { value: seed }, uAmt: { value: 1 }, uColor: { value: color } },
  }));
  m.position.copy(at); m.scale.set(w, h, 1);
  scene.add(m);
  return m;
}

// ---------------------------------------------------------------- the wet street
const streetGroundFrag = /* glsl */ `
  precision highp float;
  uniform float uTime, uFar, uLine, uWet;
  uniform vec3 uTint, uCam;
  uniform vec4 uPud;
  varying vec2 vUv; varying vec3 vW;
  ${noiseGLSL}
  void main() {
    vec2 p = vW.xz;
    float n = noise(p * 1.3) * 0.5 + noise(p * 6.0) * 0.3 + noise(p * 0.25) * 0.2;
    vec3 c = vec3(0.016, 0.017, 0.021) * (0.7 + 0.6 * n);
    // puddles mirror more; dry patches less
    float pud = smoothstep(0.45, 0.7, noise(p * vec2(0.22, 0.09) + 3.0) * 0.7 + noise(p * 0.9) * 0.3);
    if (uPud.z > 0.0) {
      float edge = length((p - uPud.xy) / uPud.zw) + (noise(p * 1.7) - 0.5) * 0.18;
      pud = max(pud, 1.0 - smoothstep(0.82, 1.0, edge));
    }
    float mirror = mix(0.25, 0.95, pud) * uWet;
    // the dashed line down the middle, the kerbs
    float dash = step(0.45, fract(p.y / 6.0)) * (1.0 - smoothstep(0.06, 0.09, abs(p.x)));
    float kerb = 1.0 - smoothstep(0.05, 0.12, abs(abs(p.x) - 5.4));
    c += vec3(0.2, 0.2, 0.19) * dash * uLine * (1.0 - pud * 0.6) + vec3(0.05) * kerb;
    c += uTint * 0.04;
    // raindrop rings in the puddles
    vec2 cell = floor(p * 1.2), f = fract(p * 1.2) - 0.5;
    float ph = fract(uTime * 0.9 + hash(cell) * 7.0);
    float ring = exp(-pow((length(f) - ph * 0.45) * 40.0, 2.0)) * (1.0 - ph) * step(0.55, hash(cell + 3.1)) * pud;
    c += vec3(0.12, 0.12, 0.14) * ring;
    float dist = length(vW - uCam);
    float graze = smoothstep(5.0, uFar, dist);
    float a = mix(0.86, 0.04, graze) * (1.0 - mirror * 0.8);
    gl_FragColor = vec4(c * a, a);
  }
`;
export function wetGround(scene: THREE.Object3D, o: { x0: number; x1: number; z0: number; z1: number; far: number; time: { value: number }; line?: number; cam: THREE.Vector3; puddle?: number[] }) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(o.x1 - o.x0, o.z0 - o.z1), new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: streetGroundFrag, transparent: true, depthWrite: false, premultipliedAlpha: true,
    uniforms: { uTime: o.time, uFar: { value: o.far }, uLine: { value: o.line ?? 1 }, uWet: { value: 1 }, uTint: { value: new THREE.Color(0.3, 0.1, 0.3) }, uCam: { value: o.cam }, uPud: { value: new THREE.Vector4(...(o.puddle ?? [0, 0, 0, 0])) } },
  }));
  m.rotation.x = -Math.PI / 2;
  m.position.set((o.x0 + o.x1) / 2, 0, (o.z0 + o.z1) / 2);
  scene.add(m);
  return m;
}
