// AFTER HOURS: the pictures between the scenes, drawn exactly where their frames sit on the page. Nothing is cut out
// or given fake depth; each lives by its own lights: the roofs light up in the dark, the stacks' windows wake floor
// by floor, the shops open one after another under their own neon, the market's signs switch on one by one.
import * as THREE from 'three';

const common = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`;
const vert = /* glsl */ `varying vec2 vS; void main() { vS = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`;
const frag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex, uIds, uData, uSignTex, uNeon;
  uniform vec2 uRes, uImg, uMoth, uCrop, uFeather;
  uniform vec4 uSignRect, uBox0, uBox1, uBox2, uBox3, uSteam0, uSteam1, uSteam2;
  uniform vec3 uSignColor, uSignFace, uCuts, uCol0, uCol1, uCol2, uCol3;
  uniform float uZoom, uFocusX, uPan, uTime, uMode, uIgnite, uWake, uPower, uEnter, uRow, uHot, uHotAmt, uFloor;
  varying vec2 vS;
  ${common}
  vec3 steam(vec4 e, vec2 uv) {
    if (e.w <= 0.0) return vec3(0.0);
    vec2 q = (uv - e.xy) / e.z;
    q.x *= 1.0 + 0.35 * max(0.0, -q.y);
    float shape = exp(-q.x * q.x * 2.2) * smoothstep(0.15, -0.25, q.y) * smoothstep(-7.0, -1.2, q.y);
    float n = noise(vec2(q.x * 2.6 + sin(q.y * 1.3 + uTime * 0.6), q.y * 1.8 + uTime * 0.9)) * 0.6 + noise(vec2(q.x * 6.0, q.y * 4.0 + uTime * 1.5)) * 0.4;
    return vec3(0.9, 0.82, 0.74) * shape * smoothstep(0.38, 0.85, n) * e.w * 0.32;
  }
  void main() {
    // the picture covers its frame; uPan moves the view down it (0 top, 1 bottom)
    float sa = uRes.x / uRes.y, ia = uImg.x / uImg.y;
    vec2 span = (sa > ia ? vec2(1.0, ia / sa) : vec2(sa / ia, 1.0)) / uZoom;
    vec2 c = vec2(clamp(uFocusX, span.x * 0.5, 1.0 - span.x * 0.5), span.y * 0.5 + uPan * (1.0 - span.y));
    vec2 lv = c + vec2(vS.x - 0.5, 0.5 - vS.y) * span;
    vec2 uv = vec2(mix(uCrop.x, uCrop.y, lv.x), lv.y);
    vec2 asp = vec2(uImg.x / (uCrop.y - uCrop.x) / uImg.y, 1.0);

    // the wet floor: rain rings move the reflections
    float fl = smoothstep(uFloor, uFloor + 0.08, uv.y);
    if (fl > 0.0) {
      vec2 g = uv * vec2(52.0, 26.0), cell = floor(g), f = fract(g) - 0.5;
      float ph = fract(uTime * 0.75 + hash(cell) * 9.0), r = length(f * vec2(1.0, 1.8));
      float ring = sin((r - ph * 0.45) * 46.0) * exp(-abs(r - ph * 0.45) * 16.0) * (1.0 - ph) * step(0.55, hash(cell + 1.7));
      uv += normalize(f + 1e-4) * ring * 0.0022 * fl;
      uv.x += (noise(vec2(uv.y * 220.0, uTime * 2.4)) - 0.5) * 0.0014 * fl;
    }
    vec3 col = texture2D(uTex, uv).rgb;
    float mx = max(col.r, max(col.g, col.b)), mn = min(col.r, min(col.g, col.b));
    float sat = (mx - mn) / max(mx, 1e-3);

    if (uMode < 1.5) {
      // the market: every neon sign has an id; they switch on near to far, flicker, and buzz under the moth
      float id = floor(texture2D(uIds, uv).r * 255.0 + 0.5);
      if (id > 0.5) {
        float order = texture2D(uData, vec2((id + 0.5) / 256.0, 0.5)).r;
        float on = smoothstep(order - 0.05, order + 0.01, uIgnite);
        float catching = (1.0 - smoothstep(0.0, 0.04, abs(uIgnite - order + 0.02))) * step(0.5, hash(vec2(floor(uTime * 20.0), id)));
        on = clamp(on - catching * 0.8, 0.0, 1.0);
        float ep = step(0.9, noise(vec2(uTime * 0.7 + id * 1.3, id)));
        float flick = 1.0 - ep * step(0.5, hash(vec2(floor(uTime * 22.0), id))) * 0.85;
        float hot = (1.0 - step(0.5, abs(id - uHot))) * uHotAmt;
        float buzz = mix(1.0, 0.35 + 0.65 * step(0.5, hash(vec2(floor(uTime * 20.0), id + 3.0))), hot);
        // only the glowing tubes switch, so a sign's edge never shows as a block
        float tube = smoothstep(0.2, 0.55, sat) * smoothstep(0.25, 0.65, mx);
        col = mix(col * (1.0 - 0.88 * tube), col * flick * buzz * (1.0 + 0.9 * hot), on);
      }
      col += steam(uSteam0, uv) + steam(uSteam1, uv) + steam(uSteam2, uv);
    } else if (uMode < 2.5) {
      // the stacks: every lit window has an id; they wake from the top down, catching like tubes, and wake round the moth
      vec3 w = texture2D(uIds, uv).rgb;
      float id = floor(w.r * 255.0 + 0.5) + floor(w.g * 255.0 + 0.5) * 256.0;
      if (id > 0.5) {
        vec2 cc = texture2D(uData, vec2((id + 0.5) / 1024.0, 0.5)).rg;
        float order = cc.y * 0.85 + hash(vec2(id, 3.0)) * 0.15;
        float on = smoothstep(order - 0.03, order + 0.03, uWake);
        float catching = (1.0 - smoothstep(0.0, 0.035, abs(uWake - order))) * step(0.5, hash(vec2(floor(uTime * 18.0), id)));
        float near = (1.0 - smoothstep(0.03, 0.11, length((cc - uMoth) * asp))) * uHotAmt;
        on = clamp(max(on - catching * 0.75, near), 0.0, 1.0);
        float core = smoothstep(0.2, 0.55, mx);
        // a room never goes fully black (that reads as a dead pixel), it dims to a lamp left on
        col *= mix(1.0 - 0.8 * core, 1.0, on);
        col += core * near * (col * 0.9 + vec3(0.18, 0.1, 0.04));
      }
    } else if (uMode < 3.5) {
      // a floor of shops: they light up one after another as the floor rises, each under its own neon
      float k = step(uCuts.x, uv.x) + step(uCuts.y, uv.x) + step(uCuts.z, uv.x);
      vec4 b = k < 0.5 ? uBox0 : k < 1.5 ? uBox1 : k < 2.5 ? uBox2 : uBox3;
      vec3 sc = k < 0.5 ? uCol0 : k < 1.5 ? uCol1 : k < 2.5 ? uCol2 : uCol3;
      float seed = uRow * 4.0 + k;
      float t0 = k * 0.13 + hash(vec2(seed, 1.0)) * 0.05;
      float on = smoothstep(t0 + 0.02, t0 + 0.12, uEnter);
      float catching = (1.0 - smoothstep(0.0, 0.035, abs(uEnter - (t0 + 0.07)))) * step(0.5, hash(vec2(floor(uTime * 16.0), seed)));
      on = clamp(on - catching * 0.85, 0.0, 1.0);
      float hot = (1.0 - step(0.5, abs(k - uHot))) * uHotAmt;
      float lit = smoothstep(0.06, 0.45, mx);
      col *= mix(1.0 - 0.86 * lit, 1.0 + 0.22 * hot, on);
      // the sign over the door
      vec2 q = (uv - b.xy) / (b.zw - b.xy);
      vec2 e = max(max(-q, q - 1.0), 0.0) * vec2((b.z - b.x) * asp.x, b.w - b.y);
      float sOn = smoothstep(t0 + 0.1, t0 + 0.16, uEnter);
      float ep = step(0.88, noise(vec2(uTime * 0.6 + seed * 3.1, seed)));
      float fls = 1.0 - ep * step(0.5, hash(vec2(floor(uTime * 23.0), seed))) * 0.85;
      // the one closed shop's sign insists it is open, and keeps failing
      if (abs(seed - 11.0) < 0.5) fls = step(0.6, noise(vec2(uTime * 2.2, 5.0))) * (0.55 + 0.45 * step(0.4, hash(vec2(floor(uTime * 26.0), 9.0))));
      fls *= mix(1.0, 0.3 + 0.7 * step(0.45, hash(vec2(floor(uTime * 21.0), seed + 4.0))), hot) * (1.0 + 0.6 * hot);
      if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) {
        vec2 n = texture2D(uNeon, vec2((k + q.x) / 4.0, (uRow + q.y) / 3.0)).rg;
        col += (sc * (n.r * 0.95 + 0.05) + mix(sc, vec3(1.0), 0.6) * n.g * 1.3) * sOn * fls;
      }
      // its light on the wet facade round the box
      float d = length(e);
      col += sc * exp(-d * 60.0) * 0.12 * sOn * fls * (1.0 - step(d, 0.0)) * (0.4 + 0.6 * lit);
    } else {
      // the roofs: the power comes back in soft clusters, each light catching like a tube; neon near the moth buzzes
      float light = smoothstep(0.45, 0.85, mx) * max(smoothstep(0.25, 0.6, sat), smoothstep(0.7, 0.95, mx));
      float order = noise(uv * vec2(22.0, 14.0)) * 0.7 + noise(uv * vec2(70.0, 44.0)) * 0.3;
      float edge = uPower * 1.3 - 0.15;
      float on = 1.0 - smoothstep(order + 0.03, order - 0.03, edge);
      float catching = (1.0 - smoothstep(0.0, 0.06, abs(edge - order))) * step(0.5, hash(vec2(floor(uTime * 18.0), floor(order * 40.0))));
      on = clamp(on - catching * 0.7, 0.0, 1.0);
      float ambient = 0.26 + 0.74 * smoothstep(0.12, 1.0, uPower);
      col *= mix(ambient, 1.0, light * on) * mix(1.0, 0.0, light * (1.0 - on));
      float neon = smoothstep(0.35, 0.6, sat) * smoothstep(0.45, 0.75, mx);
      float near = (1.0 - smoothstep(0.06, 0.16, length((uv - uMoth) * asp))) * uHotAmt * on;
      float buzz = 0.4 + 0.6 * step(0.45, hash(vec2(floor(uTime * 21.0), floor(uv.x * 40.0))));
      col *= 1.0 + neon * near * (buzz * 1.1 - 0.15);
    }

    // our own sign where the picture had a borrowed one
    if (uSignRect.z > 0.0) {
      vec2 q = (uv - uSignRect.xy) / (uSignRect.zw - uSignRect.xy);
      if (q.x > -0.05 && q.x < 1.05 && q.y > -0.03 && q.y < 1.03) {
        float face = smoothstep(-0.05, 0.03, q.x) * smoothstep(1.05, 0.97, q.x) * smoothstep(-0.03, 0.02, q.y) * smoothstep(1.03, 0.98, q.y);
        float lit = uMode > 3.5 ? smoothstep(0.2, 0.45, uPower) : smoothstep(0.55, 0.75, uIgnite);
        col = mix(col, uSignFace * (0.75 + 0.35 * noise(q * vec2(6.0, 24.0)) + 0.25 * (1.0 - abs(q.x - 0.5) * 2.0)) * (0.3 + 0.7 * lit), face);
        vec2 n = texture2D(uSignTex, clamp(q, 0.0, 1.0)).rg;
        float ep = step(0.92, noise(vec2(uTime * 0.6, 7.7)));
        float f2 = 1.0 - ep * step(0.5, hash(vec2(floor(uTime * 24.0), 3.0))) * 0.8;
        col += (uSignColor * n.r * 1.05 + mix(uSignColor, vec3(1.0), 0.55) * n.g * 1.4) * face * f2 * lit;
      }
    }

    // edges that melt into the night page
    if (uFeather.x > 0.0) col *= smoothstep(0.0, uFeather.x, 1.0 - vS.y);
    if (uFeather.y > 0.0) col *= smoothstep(0.0, uFeather.y, vS.y);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export type PictureKey = 'rooftop' | 'stacks' | 'market' | 'shop0' | 'shop1' | 'shop2';
export type Box = { left: number; top: number; width: number; height: number };
export interface Look {
  pan?: number;           // 0 top of the picture, 1 bottom
  ignite?: number;        // market signs
  wake?: number;          // stacks windows
  power?: number;         // roofs
  enter?: number;         // shops
  crop?: [number, number];// a part of the picture across (phones show half a floor of shops)
  feather?: [number, number];
}

// the twelve shops: where each blank sign box is, where one shop ends and the next starts, and what its sign says
const SHOPS = [
  { boxes: [[0.016, 0.063, 0.236, 0.269], [0.272, 0.07, 0.497, 0.268], [0.521, 0.059, 0.742, 0.264], [0.774, 0.06, 0.984, 0.263]], cuts: [0.254, 0.509, 0.758] },
  { boxes: [[0.022, 0.103, 0.234, 0.291], [0.281, 0.103, 0.496, 0.29], [0.536, 0.103, 0.731, 0.29], [0.765, 0.103, 0.983, 0.29]], cuts: [0.257, 0.516, 0.748] },
  { boxes: [[0.025, 0.056, 0.276, 0.249], [0.315, 0.056, 0.485, 0.249], [0.525, 0.056, 0.745, 0.249], [0.783, 0.056, 0.986, 0.249]], cuts: [0.296, 0.505, 0.764] },
];
const NAMES: [string, string, [number, number, number]][][] = [
  [['ラーメン', 'RAMEN', [1, 0.32, 0.14]], ['修理', 'REPAIRS', [0.2, 0.85, 1]], ['薬局', 'PHARMACY', [0.35, 1, 0.55]], ['配達', 'COURIERS', [1, 0.62, 0.16]]],
  [['義体', 'CYBER CLINIC', [0.3, 0.72, 1]], ['ゲーム', 'ARCADE', [1, 0.2, 0.82]], ['点心', 'DUMPLINGS', [1, 0.5, 0.2]], ['部品', 'PARTS', [0.35, 1, 0.78]]],
  [['コンビニ', 'OPEN 24H', [0.78, 0.92, 1]], ['珈琲', 'COFFEE', [1, 0.56, 0.22]], ['理容', 'BARBER', [1, 0.14, 0.22]], ['営業中', 'OPEN', [1, 0.16, 0.48]]],
];

/** the shop signs as neon (R glow, G core), one 512x160 cell per shop, a row per floor */
function shopNeon() {
  const cw = 512, ch = 160, W = cw * 4, H = ch * 3;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const glow = mk(), core = mk(), out = mk();
  const draw = (g: CanvasRenderingContext2D, blur: number, lw: number) => {
    g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#fff'; g.shadowBlur = blur;
    NAMES.forEach((row, r) => row.forEach(([jp, en], k) => {
      const x = k * cw + cw / 2, y = r * ch;
      let size = ch * 0.46; g.font = `900 ${size}px "AH Gothic"`;
      let mw = g.measureText(jp).width; if (mw > cw * 0.8) { size *= (cw * 0.8) / mw; g.font = `900 ${size}px "AH Gothic"`; }
      g.lineWidth = size * lw; g.strokeText(jp, x, y + ch * 0.4);
      size = ch * 0.15; g.font = `400 ${size}px "AH Display"`;
      mw = g.measureText(en).width; if (mw > cw * 0.7) { size *= (cw * 0.7) / mw; g.font = `400 ${size}px "AH Display"`; }
      g.lineWidth = size * lw * 1.2; g.strokeText(en, x, y + ch * 0.8);
    }));
  };
  draw(glow.getContext('2d')!, 14, 0.1);
  draw(core.getContext('2d')!, 0, 0.035);
  const a = glow.getContext('2d')!.getImageData(0, 0, W, H).data, b = core.getContext('2d')!.getImageData(0, 0, W, H).data;
  const g = out.getContext('2d')!, o = g.createImageData(W, H);
  for (let i = 0; i < W * H * 4; i += 4) { o.data[i] = a[i + 3]; o.data[i + 1] = b[i + 3]; o.data[i + 3] = 255; }
  g.putImageData(o, 0, 0);
  return out;
}

interface Picture { mat: THREE.ShaderMaterial; scene: THREE.Scene; img: [number, number] }

export class Pictures {
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  items = {} as Record<PictureKey, Picture>;
  time = { value: 0 };
  private signIds: Uint8ClampedArray; private sw: number; private sh: number;

  constructor(o: { tex: Record<string, THREE.Texture>; ids: { market: THREE.Texture; stacks: THREE.Texture }; signPixels: ImageData;
    meta: { 'market-signs': number[][]; 'stacks-windows': number[][] }; signs: { market: THREE.Texture; rooftop: THREE.Texture } }) {
    this.signIds = o.signPixels.data; this.sw = o.signPixels.width; this.sh = o.signPixels.height;
    // per sign: the order they switch on (near first); per window: its centre
    const signs = o.meta['market-signs'];
    const order = signs.map((sg, i) => ({ i, d: sg[2] })).sort((a, b) => b.d - a.d);
    const sd = new Uint8Array(256 * 4);
    order.forEach((e, rank) => { const id = e.i + 1; sd[id * 4] = Math.round(((rank / order.length) * 0.8 + 0.06 + ((id * 0.618) % 1) * 0.08) * 255); sd[id * 4 + 3] = 255; });
    const signData = new THREE.DataTexture(sd, 256, 1);
    const wd = new Uint8Array(1024 * 4);
    o.meta['stacks-windows'].forEach(([u, v], i) => { const id = i + 1; if (id < 1024) { wd[id * 4] = Math.round(u * 255); wd[id * 4 + 1] = Math.round(v * 255); wd[id * 4 + 3] = 255; } });
    const winData = new THREE.DataTexture(wd, 1024, 1);
    for (const t of [signData, winData, o.ids.market, o.ids.stacks]) { t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.flipY = false; t.needsUpdate = true; }
    const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
    const neon = new THREE.CanvasTexture(shopNeon()); neon.flipY = false; neon.colorSpace = THREE.NoColorSpace; neon.generateMipmaps = false; neon.minFilter = THREE.LinearFilter;
    const v4 = (a: number[] = [0, 0, 0, 0]) => new THREE.Vector4(...(a as [number, number, number, number]));
    const c3 = (a: number[] = [0, 0, 0]) => new THREE.Vector3(...(a as [number, number, number]));

    const make = (key: PictureKey, mode: number, img: [number, number], extra: Record<string, THREE.IUniform>) => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false,
        uniforms: {
          uTex: { value: o.tex[key] }, uIds: { value: none }, uData: { value: none }, uSignTex: { value: none }, uNeon: { value: neon },
          uRes: { value: new THREE.Vector2(1, 1) }, uImg: { value: new THREE.Vector2(...img) }, uMoth: { value: new THREE.Vector2(-9, -9) },
          uCrop: { value: new THREE.Vector2(0, 1) }, uFeather: { value: new THREE.Vector2() },
          uSignRect: { value: v4() }, uBox0: { value: v4() }, uBox1: { value: v4() }, uBox2: { value: v4() }, uBox3: { value: v4() },
          uSteam0: { value: v4() }, uSteam1: { value: v4() }, uSteam2: { value: v4() },
          uSignColor: { value: new THREE.Color(1, 0.18, 0.85) }, uSignFace: { value: new THREE.Color(0.15, 0.03, 0.19) },
          uCuts: { value: c3([2, 2, 2]) }, uCol0: { value: c3() }, uCol1: { value: c3() }, uCol2: { value: c3() }, uCol3: { value: c3() },
          uZoom: { value: 1 }, uFocusX: { value: 0.5 }, uPan: { value: 0.5 }, uTime: this.time, uMode: { value: mode },
          uIgnite: { value: 0 }, uWake: { value: 0 }, uPower: { value: 1 }, uEnter: { value: 0 }, uRow: { value: 0 },
          uHot: { value: -1 }, uHotAmt: { value: 0 }, uFloor: { value: 2 }, ...extra,
        },
      });
      const scene = new THREE.Scene();
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); mesh.frustumCulled = false; scene.add(mesh);
      this.items[key] = { mat, scene, img };
    };
    make('market', 1, [2688, 1520], {
      uIds: { value: o.ids.market }, uData: { value: signData }, uSignTex: { value: o.signs.market }, uSignRect: { value: v4([0.236, 0.038, 0.296, 0.282]) },
      uFloor: { value: 0.66 }, uZoom: { value: 1.06 },
      uSteam0: { value: v4([0.058, 0.625, 0.03, 1]) }, uSteam1: { value: v4([0.108, 0.662, 0.026, 0.85]) }, uSteam2: { value: v4([0.066, 0.712, 0.024, 0.55]) },
    });
    make('stacks', 2, [2688, 1520], { uIds: { value: o.ids.stacks }, uData: { value: winData }, uFloor: { value: 0.86 }, uFocusX: { value: 0.515 } });
    make('rooftop', 4, [2688, 1520], { uSignTex: { value: o.signs.rooftop }, uSignRect: { value: v4([0.062, 0.072, 0.15, 0.36]) }, uFloor: { value: 0.76 }, uFocusX: { value: 0.47 } });
    SHOPS.forEach((s, r) => {
      const n = NAMES[r];
      make(`shop${r}` as PictureKey, 3, [2048, 731], {
        uRow: { value: r }, uCuts: { value: c3(s.cuts) },
        uBox0: { value: v4(s.boxes[0]) }, uBox1: { value: v4(s.boxes[1]) }, uBox2: { value: v4(s.boxes[2]) }, uBox3: { value: v4(s.boxes[3]) },
        uCol0: { value: c3(n[0][2]) }, uCol1: { value: c3(n[1][2]) }, uCol2: { value: c3(n[2][2]) }, uCol3: { value: c3(n[3][2]) },
      });
    });
  }

  /**
   * Draw one picture laid out to cover `view` (CSS px on screen), showing only inside `clip` (the frame that opens
   * onto it); the moth is in CSS px.
   */
  draw(renderer: THREE.WebGLRenderer, key: PictureKey, view: Box, clip: Box, W: number, H: number, look: Look, moth: { px: number; py: number; on: boolean }) {
    const it = this.items[key], u = it.mat.uniforms;
    const crop = look.crop ?? [0, 1];
    const dpr = renderer.getPixelRatio();
    u.uRes.value.set(view.width * dpr, view.height * dpr);
    u.uImg.value.set(it.img[0] * (crop[1] - crop[0]), it.img[1]);
    u.uCrop.value.set(crop[0], crop[1]);
    u.uPan.value = look.pan ?? 0.5;
    if (look.ignite !== undefined) u.uIgnite.value = look.ignite;
    if (look.wake !== undefined) u.uWake.value = look.wake;
    if (look.power !== undefined) u.uPower.value = look.power;
    if (look.enter !== undefined) u.uEnter.value = look.enter;
    u.uFeather.value.set(...(look.feather ?? [0, 0]));

    // the moth, in this picture's own coordinates
    const inside = moth.on && moth.px > clip.left && moth.px < clip.left + clip.width && moth.py > clip.top && moth.py < clip.top + clip.height;
    const sx = (moth.px - view.left) / view.width, sy = (moth.py - view.top) / view.height;
    const sa = view.width / view.height, ia = u.uImg.value.x / u.uImg.value.y, z = u.uZoom.value as number;
    const span = (sa > ia ? [1, ia / sa] : [sa / ia, 1]).map((x) => x / z);
    const cx = Math.min(Math.max(u.uFocusX.value as number, span[0] / 2), 1 - span[0] / 2);
    const cy = span[1] / 2 + (u.uPan.value as number) * (1 - span[1]);
    const iu = crop[0] + (cx + (sx - 0.5) * span[0]) * (crop[1] - crop[0]), iv = cy + (sy - 0.5) * span[1];
    u.uMoth.value.set(iu, iv);
    u.uHotAmt.value = inside ? 1 : 0;
    if (key === 'market') {
      let id = 0;
      if (inside) {
        const x = Math.floor(iu * this.sw), y = Math.floor(iv * this.sh);
        for (let dy = -6; dy <= 6 && !id; dy += 3) for (let dx = -6; dx <= 6 && !id; dx += 3) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < this.sw && yy < this.sh) id = this.signIds[(yy * this.sw + xx) * 4];
        }
      }
      u.uHot.value = id || -1;
    } else if (key.startsWith('shop')) {
      const cuts = SHOPS[+key.slice(4)].cuts;
      u.uHot.value = inside ? cuts.filter((c) => iu > c).length : -1;
    }
    const x0 = Math.max(0, clip.left), y0 = Math.max(0, clip.top), x1 = Math.min(W, clip.left + clip.width), y1 = Math.min(H, clip.top + clip.height);
    if (x1 <= x0 || y1 <= y0) return;
    renderer.setViewport(view.left, H - view.top - view.height, view.width, view.height);
    renderer.setScissor(x0, H - y1, x1 - x0, y1 - y0);
    renderer.render(it.scene, this.camera);
  }
}
