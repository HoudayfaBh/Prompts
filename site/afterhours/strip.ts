// AFTER HOURS: 夜光街, the Strip. A real 3D street the camera cranes down into and walks at night until dawn.
// Buildings are boxes wearing photographed facades and shopfronts (generated, straight-on); every sign is ours,
// in our type, lit in code; the wet street is a true mirror; fog, bloom and rain finish it.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

const GLSL = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  uniform vec3 uFogC;
  uniform float uFogD, uDawn, uTime;
  vec3 fogged(vec3 c, float dist) { float f = 1.0 - exp(-pow(dist * uFogD, 2.0)); return mix(c, uFogC, f); }
`;
const fogU = (o: { time: { value: number }; fogC: { value: THREE.Color }; fogD: { value: number }; dawn: { value: number } }) =>
  ({ uTime: o.time, uFogC: o.fogC, uFogD: o.fogD, uDawn: o.dawn });

// ---------------------------------------------------------------- the buildings along the street
const buildVert = /* glsl */ `
  attribute vec4 aBox;    // centre x, centre z, size x, size z
  attribute vec4 aInfo;   // height, seed, facade index (0..2 photo, 3 plain), side (-1 left, 1 right; 0 far)
  attribute vec4 aShop;   // shop strip index (0..2), u offset, lit share, glass
  varying vec3 vW, vN; varying vec4 vBox, vInfo, vShop;
  void main() {
    vec3 p = position;
    vec3 w = vec3(aBox.x + p.x * aBox.z, (p.y + 0.5) * aInfo.x, aBox.y + p.z * aBox.w);
    vW = w; vN = normal; vBox = aBox; vInfo = aInfo; vShop = aShop;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }
`;
const buildFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uFac0, uFac1, uFac2, uShop0, uShop1, uShop2;
  uniform vec3 uCam;
  varying vec3 vW, vN; varying vec4 vBox, vInfo, vShop;
  ${GLSL}
  vec3 facade(float i, vec2 uv) { return i < 0.5 ? texture2D(uFac0, uv).rgb : i < 1.5 ? texture2D(uFac1, uv).rgb : texture2D(uFac2, uv).rgb; }
  vec3 shops(float i, vec2 uv) { return i < 0.5 ? texture2D(uShop0, uv).rgb : i < 1.5 ? texture2D(uShop1, uv).rgb : texture2D(uShop2, uv).rgb; }
  vec3 windows(float along, float y, float seed, float lit) {
    vec2 cell = vec2(along / 2.2, y / 3.4);
    vec2 id = floor(cell), f = fract(cell);
    float win = smoothstep(0.12, 0.2, f.x) * smoothstep(0.88, 0.8, f.x) * smoothstep(0.25, 0.33, f.y) * smoothstep(0.88, 0.8, f.y);
    float on = step(hash(id + seed * 7.3), lit) * step(0.3, hash(vec2(id.y, seed)));
    vec3 wc = mix(vec3(1.0, 0.72, 0.45), vec3(0.65, 0.82, 1.0), step(0.65, hash(vec2(id.y * 1.7, seed))));
    vec2 fw = fwidth(cell);
    float far = smoothstep(0.3, 0.8, max(fw.x, fw.y));
    vec3 c = vec3(0.012, 0.013, 0.018) * (0.8 + 0.4 * noise(vec2(along * 0.3, y * 0.2) + seed));
    vec3 w = wc * on * win * mix(0.25, 0.7, hash(id * 3.1 + seed)) * (1.0 - uDawn * 0.85);
    return c + mix(w, wc * lit * 0.22 * (1.0 - uDawn * 0.85), far);
  }
  void main() {
    float h = vInfo.x, seed = vInfo.y, fi = vInfo.z, side = vInfo.w;
    vec3 col;
    float facing = side < -0.5 ? step(0.5, vN.x) : side > 0.5 ? step(0.5, -vN.x) : 0.0;
    if (vN.y > 0.5) {
      col = vec3(0.02, 0.021, 0.026) + 0.01 * noise(vW.xz * 0.4);
    } else if (facing > 0.5 && fi < 2.5) {
      float along = vW.z - (vBox.y - vBox.w * 0.5);
      if (vW.y < 4.6) {
        // the ground floor: a row of shops, photographed straight on
        vec2 uv = vec2(fract(along / 12.88 + vShop.y), 1.0 - vW.y / 4.6);
        if (side < -0.5) uv.x = 1.0 - uv.x;
        col = shops(vShop.x, uv) * (1.0 - uDawn * 0.55);
      } else {
        // the floors above, mirrored so the repeats never show a seam
        float u = along / 15.0 + seed * 0.37, v = (vW.y - 4.6) / 27.0 + seed * 0.21;
        u = abs(mod(u, 2.0) - 1.0); v = abs(mod(v, 2.0) - 1.0);
        col = facade(fi, vec2(side < -0.5 ? 1.0 - u : u, 1.0 - v)) * mix(0.85, 1.0, hash(vec2(seed, 2.0)));
        col *= 1.0 - uDawn * 0.35;
      }
    } else {
      float along = abs(vN.x) > 0.5 ? vW.z : vW.x;
      col = windows(along, vW.y, seed, vShop.z);
      // some towers wear a line of neon up a corner
      if (vShop.w > 0.5) {
        float edge = abs(vN.x) > 0.5 ? min(abs(vW.z - (vBox.y - vBox.w * 0.5)), abs(vW.z - (vBox.y + vBox.w * 0.5))) : min(abs(vW.x - (vBox.x - vBox.z * 0.5)), abs(vW.x - (vBox.x + vBox.z * 0.5)));
        vec3 nc = mix(vec3(0.15, 0.85, 1.0), vec3(1.0, 0.12, 0.6), step(0.5, hash(vec2(seed, 9.0))));
        col += nc * (1.0 - smoothstep(0.2, 0.7, edge)) * 1.6 * (1.0 - uDawn);
      }
    }
    // the street glow climbs the walls a little
    col += vec3(0.05, 0.02, 0.05) * exp(-vW.y / 6.0) * (1.0 - uDawn) * facing;
    gl_FragColor = vec4(fogged(col, length(vW - uCam)), 1.0);
  }
`;

// ---------------------------------------------------------------- signs: blades, panels, screens
const signVert = /* glsl */ `
  attribute vec4 aCell;   // atlas rect
  attribute vec4 aSign;   // colour r g b, seed
  attribute float aAtlas; // 0 vertical, 1 horizontal
  uniform vec2 uMoth; uniform float uAspect;
  varying vec2 vUv; varying vec3 vN, vW; varying vec4 vCell, vSign; varying float vAtlas, vHot;
  void main() {
    vUv = uv; vN = normalize(mat3(instanceMatrix) * normal); vCell = aCell; vSign = aSign; vAtlas = aAtlas;
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vW = w.xyz;
    // the moth's sign: is this sign's centre near the moth on screen
    vec4 c = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec2 sc = c.xy / max(c.w, 0.001);
    vHot = c.w > 0.0 ? 1.0 - smoothstep(0.06, 0.16, length((sc - uMoth) * vec2(uAspect, 1.0))) : 0.0;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const signFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uAtlasV, uAtlasH;
  uniform vec3 uCam;
  uniform float uHotOn;
  varying vec2 vUv; varying vec3 vN, vW; varying vec4 vCell, vSign; varying float vAtlas, vHot;
  ${GLSL}
  void main() {
    vec3 color = vSign.rgb; float seed = vSign.a;
    vec3 n = vN;
    vec3 col = vec3(0.012, 0.012, 0.015);
    // at dawn the signs go out one by one
    float on = 1.0 - step(fract(seed * 13.7) * 0.85 + 0.1, uDawn);
    float ep = step(0.9, noise(vec2(uTime * 0.6 + seed * 31.0, seed)));
    float fl = 1.0 - ep * step(0.5, hash(vec2(floor(uTime * 23.0), seed))) * 0.85;
    float hot = vHot * uHotOn;
    fl *= mix(1.0, 0.3 + 0.7 * step(0.45, hash(vec2(floor(uTime * 21.0), seed + 4.0))), hot) * (1.0 + 0.9 * hot);
    // the big faces carry the tubes; the edges catch their light
    float big = vAtlas < 0.5 ? step(0.5, abs(dot(n, normalize(vec3(0.0, 0.0, 1.0))))) : 1.0;
    if (big > 0.5) {
      vec2 uv = vCell.xy + vec2(vUv.x, 1.0 - vUv.y) * vCell.zw;
      vec2 t = vAtlas < 0.5 ? texture2D(uAtlasV, uv).rg : texture2D(uAtlasH, uv).rg;
      vec2 e = min(vUv, 1.0 - vUv);
      float frame = 1.0 - smoothstep(0.0, 0.04, min(e.x, e.y * (vAtlas < 0.5 ? 4.0 : 0.25)));
      col += color * (0.04 + frame * 0.18) * on * fl;
      col += (color * t.r * 0.75 + mix(color, vec3(1.0), 0.5) * t.g * 1.05) * on * fl;
    } else {
      col += color * 0.12 * on * fl;
    }
    gl_FragColor = vec4(fogged(col, length(vW - uCam) * 0.85), 1.0);
  }
`;

// a big screen on a facade: our moth and our words in red scanlines
const screenFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uMoth, uType;
  uniform vec3 uCam;
  uniform float uSeed, uDpr;
  varying vec2 vUv; varying vec3 vW;
  ${GLSL}
  void main() {
    float flap = 0.5 + 0.5 * sin(uTime * 2.0 + uSeed);
    vec2 m = vec2((vUv.x - 0.5) * 1.6, 1.0 - vUv.y - 0.42) / 0.62;
    m.x /= mix(1.0, 0.25, flap * flap);
    vec2 mu = m + 0.5;
    float mt = (mu.x > 0.0 && mu.x < 1.0 && mu.y > 0.0 && mu.y < 1.0) ? texture2D(uMoth, mu).a : 0.0;
    float ty = texture2D(uType, vec2(vUv.x, 1.0 - vUv.y)).r;
    float line = step(0.4, fract(gl_FragCoord.y / (3.0 * uDpr)));
    vec3 red = vec3(1.0, 0.035, 0.12);
    float gs = floor(uTime * 5.0 + uSeed);
    float glitch = step(0.94, hash(vec2(gs, 1.0)));
    vec3 col = red * (mt * 0.9 + ty * 1.2) * (0.2 + line) * (1.0 - glitch * 0.7) * (1.0 - uDawn);
    col += vec3(0.01, 0.006, 0.014);
    gl_FragColor = vec4(fogged(col, length(vW - uCam) * 0.85), 1.0);
  }
`;

// the hologram over the street: our moth, a hundred metres of light, flapping slowly
const holoVert = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv; varying vec3 vW;
  void main() {
    vUv = uv;
    vec3 p = position;
    float w = abs(p.x);
    float a = (0.2 + 0.35 * (0.5 + 0.5 * sin(uTime * 1.3))) * smoothstep(0.0, 0.05, w);
    p = vec3(p.x * cos(a), p.y, -w * sin(a));
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vW = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const holoFrag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform float uOn, uDpr;
  varying vec2 vUv; varying vec3 vW;
  ${GLSL}
  void main() {
    vec4 t = texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y));
    float a = t.a;
    vec2 px = vec2(1.0 / 512.0);
    float edge = abs(texture2D(uTex, vec2(vUv.x + px.x, 1.0 - vUv.y)).a - texture2D(uTex, vec2(vUv.x - px.x, 1.0 - vUv.y)).a)
               + abs(texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y + px.y)).a - texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y - px.y)).a);
    float lum = dot(t.rgb, vec3(0.3, 0.5, 0.2));
    float line = step(0.45, fract(vW.y * 3.2 + uTime * 0.6));
    float band = step(0.97, fract(vW.y * 0.08 - uTime * 0.12));
    vec3 c = mix(vec3(1.0, 0.05, 0.25), vec3(1.0, 0.5, 0.7), lum) * (a * (0.12 + 0.5 * lum) * (0.35 + line) + edge * 1.6 + band * a * 0.8);
    float fl = 0.85 + 0.15 * step(0.5, hash(vec2(floor(uTime * 12.0), 1.0)));
    gl_FragColor = vec4(c * uOn * fl * (1.0 - uDawn), 1.0);
  }
`;

// the sky over the street; it lifts at dawn
const skyFrag = /* glsl */ `
  precision highp float;
  varying vec3 vD;
  uniform float uDawn, uTime;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
  void main() {
    vec3 d = normalize(vD);
    float h = clamp(d.y, 0.0, 1.0);
    vec3 night = mix(vec3(0.07, 0.03, 0.06), vec3(0.012, 0.014, 0.026), smoothstep(0.0, 0.45, h));
    vec3 dawn = mix(vec3(0.62, 0.44, 0.38), vec3(0.2, 0.28, 0.42), smoothstep(0.0, 0.6, h));
    vec2 q = d.xz / max(d.y, 0.08) * 0.6 + vec2(uTime * 0.01, 0.0);
    float cl = noise(q * 1.5) * 0.6 + noise(q * 4.0) * 0.3;
    vec3 c = mix(night, dawn, uDawn);
    c *= 0.85 + 0.35 * cl;
    gl_FragColor = vec4(c, 1.0);
  }
`;

// the wet street: a true mirror, broken by rain and roughened between the puddles
const groundShader = {
  name: 'wetStreet',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 }, uFogC: { value: null }, uFogD: { value: 0 }, uDawn: { value: 0 }, uCam: { value: new THREE.Vector3() } },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUvP; varying vec3 vW;
    void main() { vUvP = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform vec3 uCam;
    varying vec4 vUvP; varying vec3 vW;
    ${GLSL}
    void main() {
      vec2 p = vW.xz;
      float n = noise(p * 1.3) * 0.5 + noise(p * 6.0) * 0.3 + noise(p * 0.25) * 0.2;
      bool walk = abs(p.x) > 5.0;
      vec3 base = walk ? vec3(0.03, 0.03, 0.034) * (0.75 + 0.5 * noise(floor(p * 2.0))) : vec3(0.016, 0.017, 0.021) * (0.7 + 0.6 * n);
      float pud = smoothstep(0.4, 0.62, noise(p * vec2(0.18, 0.07) + 3.0) * 0.7 + noise(p * 0.9) * 0.3);
      if (walk) pud *= 0.5;
      // raindrop rings
      vec2 g = p * 1.4, cell = floor(g), f = fract(g) - 0.5;
      float ph = fract(uTime * 0.85 + hash(cell) * 7.0);
      float r = length(f);
      float ring = sin((r - ph * 0.45) * 40.0) * exp(-abs(r - ph * 0.45) * 14.0) * (1.0 - ph) * step(0.45, hash(cell + 3.1));
      vec2 off = normalize(f + 1e-4) * ring * 0.012 + (vec2(noise(p * 2.0 + uTime * 0.3), noise(p * 2.0 - uTime * 0.3)) - 0.5) * 0.02 * (1.0 - pud);
      vec4 uvp = vUvP; uvp.xy += off * uvp.w;
      vec3 refl = texture2DProj(tDiffuse, uvp).rgb;
      // between puddles the mirror is rough: a few taps along the street
      if (pud < 0.9) {
        vec3 acc = refl;
        for (int i = 1; i < 4; i++) { vec4 q = uvp; q.y += float(i) * 0.012 * q.w * (1.0 - pud); acc += texture2DProj(tDiffuse, q).rgb; }
        refl = mix(acc / 4.0, refl, pud);
      }
      float dist = length(vW - uCam);
      float fres = 0.35 + 0.65 * smoothstep(2.0, 40.0, dist);
      vec3 col = base + refl * mix(0.32, 0.95, pud) * fres;
      // lane marks and kerbs
      float dash = step(0.5, fract(p.y / 7.0)) * (1.0 - smoothstep(0.07, 0.11, abs(p.x)));
      float kerb = 1.0 - smoothstep(0.06, 0.14, abs(abs(p.x) - 5.0));
      col += vec3(0.16) * dash * (1.0 - pud * 0.7) + vec3(0.05) * kerb;
      gl_FragColor = vec4(fogged(col, dist), 1.0);
    }
  `,
};

// ---------------------------------------------------------------- what the street's signs say (ours, nothing borrowed)
const VERT = ['ラーメン', '夜光', '終夜', '電脳', '修理', '薬局', '義体', '両替', '珈琲', '寿司', '定食', '食堂', '中古', '部品', '映画', '書店',
  '理容', '麺', '宿', '営業中', '夜市', '電子', '充電', '診療所', '餃子', '茶房', '古着', '時計', '眼鏡', '写真', '印刷', '新都'];
const HORZ = ['OPEN 24H', 'NOODLES', 'REPAIR', 'CYBER CLINIC', 'PARTS', 'EXCHANGE', 'COFFEE', 'ARCADE', 'PHARMACY', 'DUMPLINGS', 'IMPLANTS',
  'CHROME', 'BATTERIES', 'NETRUNNER', 'LAUNDRY', 'TAILOR', 'YAKO LINE', 'AFTER HOURS', 'SPARE ARMS', 'NIGHT BUS', 'RAMEN', 'TEA HOUSE',
  'CABLES', 'SCREENS', 'GLASSES', 'PRINTS', 'KEYS CUT', 'SUSHI', 'GAMES', 'RADIO', 'NEON', 'NO SLEEP'];
const COLORS: [number, number, number][] = [[1, 0.12, 0.6], [0.15, 0.85, 1], [1, 0.08, 0.15], [1, 0.6, 0.15], [0.45, 1, 0.5], [0.75, 0.85, 1], [1, 0.3, 0.85], [0.3, 0.6, 1]];

function atlas(words: string[], cols: number, rows: number, cw: number, ch: number, vertical: boolean, fonts: { jp: (s: number) => string; lat: (s: number) => string }) {
  const W = cols * cw, H = rows * ch;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const glow = mk(), core = mk(), out = mk();
  const draw = (ctx: CanvasRenderingContext2D, blur: (s: number) => number, lw: number) => {
    ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    words.forEach((word, i) => {
      const cx = (i % cols) * cw, cy = Math.floor(i / cols) * ch;
      ctx.save(); ctx.beginPath(); ctx.rect(cx, cy, cw, ch); ctx.clip();
      const latin = /^[\x20-\x7e]+$/.test(word);
      if (vertical && !latin) {
        const chars = [...word];
        const size = Math.min(cw * 0.72, (ch * 0.86) / chars.length);
        ctx.font = fonts.jp(size); ctx.lineWidth = size * lw; ctx.shadowColor = '#fff'; ctx.shadowBlur = blur(size);
        chars.forEach((c, k) => ctx.strokeText(c, cx + cw / 2, cy + ch / 2 + (k - (chars.length - 1) / 2) * size * 1.03));
      } else {
        let size = ch * 0.62; ctx.font = latin ? fonts.lat(size) : fonts.jp(size);
        const mw = ctx.measureText(word).width; if (mw > cw * 0.86) { size *= (cw * 0.86) / mw; ctx.font = latin ? fonts.lat(size) : fonts.jp(size); }
        ctx.lineWidth = size * lw; ctx.shadowColor = '#fff'; ctx.shadowBlur = blur(size);
        ctx.strokeText(word, cx + cw / 2, cy + ch / 2);
      }
      ctx.restore();
    });
  };
  draw(glow.getContext('2d')!, (s) => s * 0.22, 0.1);
  draw(core.getContext('2d')!, () => 0, 0.035);
  const g = out.getContext('2d')!;
  const o = g.createImageData(W, H);
  const a = glow.getContext('2d')!.getImageData(0, 0, W, H).data, b = core.getContext('2d')!.getImageData(0, 0, W, H).data;
  for (let i = 0; i < W * H * 4; i += 4) { o.data[i] = a[i + 3]; o.data[i + 1] = b[i + 3]; o.data[i + 3] = 255; }
  g.putImageData(o, 0, 0);
  return { canvas: out, rect: (i: number) => [(i % cols) / cols, Math.floor(i / cols) / rows, 1 / cols, 1 / rows] };
}

function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const STRIP = { a: 0, land: 0.2, glide1: 0.86, dawn0: 0.8, end: 0.97 };

export class Strip {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(52, 1, 0.1, 2400);
  time = { value: 0 };
  dawn = { value: 0 };
  private fogC = { value: new THREE.Color(0.03, 0.03, 0.05) };
  private fogD = { value: 0.0052 };
  private camU = { value: new THREE.Vector3() };
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private mirror: Reflector;
  private signs: THREE.InstancedMesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  private holo: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private A = 1.6;
  private lite: boolean;

  constructor(renderer: THREE.WebGLRenderer, o: { tex: Record<string, THREE.Texture>; moth: THREE.Texture; crest: THREE.Texture; typeTex: THREE.Texture; dpr: THREE.IUniform; lite: boolean }) {
    this.lite = o.lite;
    const rnd = rng(19);
    const F = { time: this.time, fogC: this.fogC, fogD: this.fogD, dawn: this.dawn };
    for (const k of ['fac0', 'fac1', 'fac2']) { const t = o.tex[k]; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }

    // ---- sky
    const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: skyFrag, uniforms: { uDawn: this.dawn, uTime: this.time }, side: THREE.BackSide, depthWrite: false,
    }));
    sky.renderOrder = -10; this.scene.add(sky);

    // ---- buildings: the two walls of the street, then the towers behind them, then the tower at the end
    type B = { cx: number; cz: number; sx: number; sz: number; h: number; fi: number; side: number; shop: number; su: number; lit: number; glass: number; front?: number };
    const Bs: B[] = [];
    for (const side of [-1, 1]) {
      let z = 50;
      while (z > -470) {
        const w = 3.22 * (3 + Math.floor(rnd() * 3));
        const r = rnd();
        const h = r < 0.12 ? 60 + rnd() * 45 : r < 0.3 ? 34 + rnd() * 20 : 12 + rnd() * 20;
        const back = rnd() < 0.35 ? 0.6 + rnd() * 1.4 : 0;           // some fronts sit back from the kerb
        Bs.push({ cx: side * (8 + back + 7), cz: z - w / 2, sx: 14, sz: w, h, fi: Math.floor(rnd() * 3), side, shop: Math.floor(rnd() * 3), su: Math.floor(rnd() * 4) * 0.25, lit: 0.2, glass: 0, front: side * (8 + back) });
        z -= w + (rnd() < 0.18 ? 2 + rnd() * 2.5 : 0);                 // a dark alley now and then
      }
      // the towers behind
      for (let k = 0; k < 26; k++) {
        const zz = 80 - k * 28 - rnd() * 14, xx = side * (32 + rnd() * 60);
        Bs.push({ cx: xx, cz: zz, sx: 16 + rnd() * 18, sz: 16 + rnd() * 18, h: 50 + Math.pow(rnd(), 1.4) * 190, fi: 3, side: 0, shop: 0, su: 0, lit: 0.12 + rnd() * 0.18, glass: rnd() < 0.35 ? 1 : 0 });
      }
    }
    // the tower the whole city looks at
    Bs.push({ cx: 0, cz: -780, sx: 70, sz: 70, h: 330, fi: 3, side: 0, shop: 0, su: 0, lit: 0.1, glass: 1 });
    Bs.push({ cx: 0, cz: -780, sx: 46, sz: 46, h: 470, fi: 3, side: 0, shop: 0, su: 0, lit: 0.08, glass: 1 });
    Bs.push({ cx: 0, cz: -780, sx: 20, sz: 20, h: 560, fi: 3, side: 0, shop: 0, su: 0, lit: 0.05, glass: 1 });
    const box = new THREE.BoxGeometry(1, 1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = box.index; g.setAttribute('position', box.getAttribute('position')); g.setAttribute('normal', box.getAttribute('normal'));
    const n = Bs.length;
    const aBox = new Float32Array(n * 4), aInfo = new Float32Array(n * 4), aShop = new Float32Array(n * 4);
    Bs.forEach((b, i) => { aBox.set([b.cx, b.cz, b.sx, b.sz], i * 4); aInfo.set([b.h, rnd() * 50, b.fi, b.side], i * 4); aShop.set([b.shop, b.su, b.lit, b.glass], i * 4); });
    g.setAttribute('aBox', new THREE.InstancedBufferAttribute(aBox, 4));
    g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(aInfo, 4));
    g.setAttribute('aShop', new THREE.InstancedBufferAttribute(aShop, 4));
    g.instanceCount = n;
    const bm = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: buildVert, fragmentShader: buildFrag,
      uniforms: { ...fogU(F), uCam: this.camU, uFac0: { value: o.tex.fac0 }, uFac1: { value: o.tex.fac1 }, uFac2: { value: o.tex.fac2 }, uShop0: { value: o.tex.shop0 }, uShop1: { value: o.tex.shop1 }, uShop2: { value: o.tex.shop2 } },
    }));
    bm.frustumCulled = false; this.scene.add(bm);

    // ---- signs: blades sticking out over the street, panels over every shop
    const fonts = { jp: (s: number) => `900 ${s}px "AH Gothic"`, lat: (s: number) => `400 ${s}px "AH Display"` };
    const av = atlas(VERT, 16, 2, 128, 512, true, fonts), ah = atlas(HORZ, 4, 8, 512, 128, false, fonts);
    const tx = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t; };
    const atlasV = tx(av.canvas), atlasH = tx(ah.canvas);
    const signMat = new THREE.ShaderMaterial({
      vertexShader: signVert, fragmentShader: signFrag,
      uniforms: { ...fogU(F), uCam: this.camU, uAtlasV: { value: atlasV }, uAtlasH: { value: atlasH }, uMoth: { value: new THREE.Vector2(9, 9) }, uAspect: { value: 1 }, uHotOn: { value: 0 } },
    });
    const blades: { m: THREE.Matrix4; cell: number[]; col: number[]; seed: number }[] = [];
    const panels: typeof blades = [];
    const near = Bs.filter((b) => b.side !== 0);
    for (const b of near) {
      const z0 = b.cz + b.sz / 2, x = b.front ?? b.side * 8;
      const count = 1 + Math.floor(rnd() * (b.h > 30 ? 3 : 2));
      for (let k = 0; k < count; k++) {
        const hgt = 3 + rnd() * 4.5, wid = 1.1 + rnd() * 0.5;
        const y = 5.6 + hgt / 2 + rnd() * Math.max(0.1, Math.min(b.h - 2, 26) - 6 - hgt);
        const z = z0 - 1 - rnd() * (b.sz - 2);
        const m = new THREE.Matrix4().compose(new THREE.Vector3(x - b.side * (wid / 2 + 0.15), y, z), new THREE.Quaternion(), new THREE.Vector3(wid, hgt, 0.32));
        const word = Math.floor(rnd() * VERT.length);
        blades.push({ m, cell: av.rect(word), col: COLORS[Math.floor(rnd() * COLORS.length)], seed: rnd() });
      }
      // a lit panel over each shop (the photographs leave them blank)
      const zmin = b.cz - b.sz / 2;
      for (let k = 0; (k + 1) * 3.22 <= b.sz + 0.01; k++) {
        const z = zmin + (k + 0.5) * 3.22;
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -b.side * Math.PI / 2);
        const m = new THREE.Matrix4().compose(new THREE.Vector3(x - b.side * 0.04, 4.24, z), q, new THREE.Vector3(2.8, 0.56, 1));
        panels.push({ m, cell: ah.rect(Math.floor(rnd() * HORZ.length)), col: COLORS[Math.floor(rnd() * COLORS.length)], seed: rnd() });
      }
    }
    const mkInst = <G extends THREE.BufferGeometry>(geo: G, list: typeof blades, kind: number) => {
      const im = new THREE.InstancedMesh(geo, signMat, list.length);
      const cell = new Float32Array(list.length * 4), sign = new Float32Array(list.length * 4), at = new Float32Array(list.length);
      list.forEach((s, i) => { im.setMatrixAt(i, s.m); cell.set(s.cell, i * 4); sign.set([...s.col, s.seed], i * 4); at[i] = kind; });
      geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 4));
      geo.setAttribute('aSign', new THREE.InstancedBufferAttribute(sign, 4));
      geo.setAttribute('aAtlas', new THREE.InstancedBufferAttribute(at, 1));
      im.frustumCulled = false; this.scene.add(im);
      return im;
    };
    this.signs = mkInst(new THREE.BoxGeometry(1, 1, 1), blades, 0) as THREE.InstancedMesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
    mkInst(new THREE.PlaneGeometry(1, 1), panels, 1);

    // ---- a few big screens high on the walls, playing our moth
    const scrMat = (seed: number) => new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: screenFrag, uniforms: { ...fogU(F), uCam: this.camU, uMoth: { value: o.moth }, uType: { value: o.typeTex }, uSeed: { value: seed }, uDpr: o.dpr },
    });
    const talls = near.filter((b) => b.h > 26);
    talls.slice(0, 7).forEach((b, i) => {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(b.sz * 0.7, b.sz * 0.42), scrMat(i * 1.7));
      s.position.set((b.front ?? b.side * 8) - b.side * 0.1, 13 + (i % 3) * 3.5, b.cz);
      s.rotation.y = -b.side * Math.PI / 2;
      this.scene.add(s);
    });

    // ---- cables strung across the street, sagging
    const cableMat = new THREE.MeshBasicMaterial({ color: 0x050507 });
    for (let z = 20; z > -420; z -= 14 + rnd() * 10) {
      const y0 = 8 + rnd() * 6, y1 = 8 + rnd() * 6, sag = 1.2 + rnd() * 1.6;
      const pts = Array.from({ length: 12 }, (_, i) => { const k = i / 11; return new THREE.Vector3(-8 + 16 * k, y0 + (y1 - y0) * k - sag * 4 * k * (1 - k), z + (rnd() - 0.5) * 0.4); });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.035, 4), cableMat);
      this.scene.add(tube);
    }

    // ---- the hologram: our moth, hanging in the rain over the street
    this.holo = new THREE.Mesh(new THREE.PlaneGeometry(34, 34, 48, 1), new THREE.ShaderMaterial({
      vertexShader: holoVert, fragmentShader: holoFrag, uniforms: { ...fogU(F), uTex: { value: o.moth }, uOn: { value: 1 }, uDpr: o.dpr },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.holo.position.set(0, 34, -150);
    this.scene.add(this.holo);
    // the crest on the tower at the end of the street
    const crest = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `precision highp float; uniform sampler2D uTex; uniform float uDawn, uTime; varying vec2 vUv;
        void main() { vec2 t = texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y)).rg; float line = step(0.4, fract(vUv.y * 120.0));
          gl_FragColor = vec4(vec3(1.0, 0.035, 0.12) * (t.r * 1.2 + t.g * 0.6) * (0.25 + line) * (1.0 - uDawn * 0.7), 1.0); }`,
      uniforms: { uTex: { value: o.crest }, uDawn: this.dawn, uTime: this.time }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    crest.position.set(0, 400, -780 + 36);
    this.scene.add(crest);

    // ---- steam from the stalls and the vents
    const steamMat = (seed: number) => new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `precision highp float; uniform float uTime, uSeed; varying vec2 vUv; varying vec3 vW;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main() { vec2 q = vec2(vUv.x * 2.4 + sin(vUv.y * 3.0 + uTime * 0.6 + uSeed) * 0.3, vUv.y * 2.0 - uTime * 0.25 - uSeed);
          float d = noise(q * 1.7) * 0.6 + noise(q * 4.2) * 0.4;
          float shape = (1.0 - smoothstep(0.1, 0.5, abs(vUv.x - 0.5) * (1.5 - vUv.y))) * smoothstep(0.0, 0.15, vUv.y) * (1.0 - smoothstep(0.4, 1.0, vUv.y));
          float a = smoothstep(0.4, 0.85, d) * shape * 0.5;
          gl_FragColor = vec4(vec3(0.6, 0.55, 0.55) * a, a); }`,
      uniforms: { uTime: this.time, uSeed: { value: seed } }, transparent: true, depthWrite: false, premultipliedAlpha: true,
    });
    for (let k = 0; k < 12; k++) {
      const side = k % 2 ? 1 : -1;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 6), steamMat(k * 1.3));
      m.position.set(side * (6.2 + rnd() * 1.2), 3, 10 - k * 34 - rnd() * 10);
      this.scene.add(m);
    }

    // ---- the wet street
    const w = Math.round(innerWidth * Math.min(devicePixelRatio, 2) * (o.lite ? 0.35 : 0.55)), hh = Math.round(innerHeight * Math.min(devicePixelRatio, 2) * (o.lite ? 0.35 : 0.55));
    this.mirror = new Reflector(new THREE.PlaneGeometry(16, 1000), { textureWidth: w, textureHeight: hh, clipBias: 0.003, multisample: 0, shader: groundShader });
    const mu = (this.mirror.material as THREE.ShaderMaterial).uniforms;
    mu.uTime = this.time; mu.uFogC = this.fogC; mu.uFogD = this.fogD; mu.uDawn = this.dawn; mu.uCam = this.camU;
    this.mirror.rotation.x = -Math.PI / 2; this.mirror.position.set(0, 0, -380);
    this.scene.add(this.mirror);

    // ---- bloom: the neon breathes into the rain
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), o.lite ? 0.4 : 0.55, 0.35, 0.62);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  resize(A: number, w: number, h: number, dpr: number) {
    this.A = A;
    const tanH = Math.max(Math.tan((26 * Math.PI) / 180), Math.min(0.85, 0.42 / A));
    this.camera.fov = (2 * Math.atan(tanH) * 180) / Math.PI;
    this.camera.aspect = A; this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(dpr); this.composer.setSize(w, h);
    this.mirror.getRenderTarget().setSize(Math.round(w * dpr * (this.lite ? 0.35 : 0.55)), Math.round(h * dpr * (this.lite ? 0.35 : 0.55)));
    (this.signs.material.uniforms.uAspect.value as number) = A;
  }

  /** q: how far through its section the reader is (0..1): the camera cranes down into the street (so the street
   *  rises up the screen like the page), walks down it, and the morning comes */
  update(q: number, t: number, ptr: { sx: number; sy: number }, moth: { x: number; y: number; on: boolean }) {
    this.time.value = t;
    const lin = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));
    const sm = (x: number) => x * x * (3 - 2 * x);
    const cam = this.camera;
    const land = sm(lin(q, STRIP.a, STRIP.land));
    const walk = lin(q, STRIP.land - 0.04, STRIP.glide1);
    const late = lin(q, STRIP.dawn0, STRIP.end);
    const z = 24 - land * 20 - (walk * 0.8 + sm(walk) * 0.2) * 150 - late * 22;
    const y = 13 + (4.6 - 13) * land - late * 0.4;
    const pitch = -0.2 + (0.2 - 0.05) * land + late * 0.16;
    cam.position.set(Math.sin(walk * 5.2) * 1.1 * land + ptr.sx * 0.5 * land, y - ptr.sy * 0.2 * land, z);
    cam.rotation.set(pitch - ptr.sy * 0.02 * land, -ptr.sx * 0.05 * land + Math.sin(walk * 3.1) * 0.025, Math.sin(walk * 5.2) * 0.006);
    cam.updateMatrixWorld();
    this.camU.value.copy(cam.position);
    // morning comes
    this.dawn.value = sm(late);
    this.fogC.value.setRGB(0.03 + 0.32 * this.dawn.value, 0.03 + 0.35 * this.dawn.value, 0.05 + 0.42 * this.dawn.value);
    this.fogD.value = 0.0052 + 0.0025 * this.dawn.value;
    this.bloom.strength = (this.lite ? 0.4 : 0.55) * (1 - this.dawn.value * 0.55);
    // the moth makes the signs near it buzz
    const su = this.signs.material.uniforms;
    su.uMoth.value.set(moth.x / (this.A / 2), moth.y * 2);
    su.uHotOn.value = moth.on ? 1 : 0;
    this.holo.lookAt(cam.position.x * 0.3, this.holo.position.y - 6, cam.position.z);
  }

  render() { this.composer.render(); }
}
