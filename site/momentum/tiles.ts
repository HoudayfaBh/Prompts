import * as THREE from 'three';

/**
 * Pictures cut into tiles that float at different depths. Each cluster has its own camera position;
 * every tile sits on the ray from that camera through its place in the picture, scaled by its depth,
 * so from exactly that position the tiles line up into one clean poster and from anywhere else they
 * come apart. The camera only ever moves down and forward, so everything on screen moves up.
 */

export type Shape = { kind: 'arch' | 'circle' | 'rect'; col: string; x: number; y: number; w: number; h: number; depth: [number, number]; rows: number; cols: number };
export type ClusterDef = {
  img: HTMLImageElement;
  word?: string;
  shapes: Shape[]; // in portrait units: x,y = centre (0 = portrait centre, y up from portrait bottom), w,h in portrait heights
};

const FOV = 30;
const D = 20; // distance from a cluster's camera to its picture plane
export const STEP = new THREE.Vector3(0, -24, -13); // from one cluster's camera to the next

type Tile = { m: THREE.Matrix4; cx: number; cy: number; w: number; h: number; s: number; ph: number; delay: number };
type Part = { mesh: THREE.InstancedMesh; tiles: Tile[]; word: boolean; aspect: number };
type Cluster = { def: ClusterDef; parts: Part[]; origin: THREE.Vector3; u: number };

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rectangles of 1–2 cells, scanned row by row, so every cell is used once. */
function partition(cols: number, rows: number, r: () => number, maxW = 2, maxH = 2) {
  const taken = new Uint8Array(cols * rows);
  const free = (c: number, y: number, w: number, h: number) => {
    for (let j = y; j < y + h; j++) for (let i = c; i < c + w; i++) if (taken[j * cols + i]) return false;
    return true;
  };
  const out: { c: number; r: number; w: number; h: number }[] = [];
  for (let y = 0; y < rows; y++) for (let c = 0; c < cols; c++) {
    if (taken[y * cols + c]) continue;
    let w = Math.min(1 + Math.floor(r() * maxW), cols - c);
    let h = Math.min(1 + Math.floor(r() * maxH), rows - y);
    while (w > 1 && !free(c, y, w, 1)) w--;
    while (h > 1 && !free(c, y, w, h)) h--;
    for (let j = y; j < y + h; j++) for (let i = c; i < c + w; i++) taken[j * cols + i] = 1;
    out.push({ c, r: y, w, h });
  }
  return out;
}

/** Alpha grid of an image or canvas, to drop tiles with nothing in them. */
function alphaGrid(src: CanvasImageSource, w: number, h: number, gw = 96) {
  const gh = Math.max(1, Math.round((gw * h) / w));
  const c = document.createElement('canvas');
  c.width = gw; c.height = gh;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(src, 0, 0, gw, gh);
  const d = x.getImageData(0, 0, gw, gh).data;
  const a = new Float32Array(gw * gh);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
  return (u0: number, v0: number, u1: number, v1: number) => {
    // u right, v down (image space)
    const x0 = Math.floor(u0 * gw), x1 = Math.max(x0 + 1, Math.ceil(u1 * gw));
    const y0 = Math.floor(v0 * gh), y1 = Math.max(y0 + 1, Math.ceil(v1 * gh));
    let s = 0, n = 0;
    for (let y = y0; y < Math.min(y1, gh); y++) for (let i = x0; i < Math.min(x1, gw); i++) { s += a[y * gw + i]; n++; }
    return n ? s / n : 0;
  };
}

function shapeCover(kind: Shape['kind'], aspect: number) {
  // aspect = h / w of the whole shape; u right, v up, both 0..1
  return (u: number, v: number) => {
    if (kind === 'rect') return 1;
    const x = (u - 0.5), y = v * aspect;
    if (kind === 'circle') return Math.hypot(x, (v - 0.5) * aspect) <= 0.5 ? 1 : 0;
    const top = aspect - 0.5; // arch: rectangle up to the springing line, then a half circle
    return y <= top || Math.hypot(x, y - top) <= 0.5 ? 1 : 0;
  };
}

const vert = /* glsl */ `
  attribute vec4 aUv;   // texture rect (u0, v0, u1, v1), v up
  attribute vec4 aSh;   // the tile's rect inside its whole shape, 0..1
  attribute float aFade;
  varying vec2 vUv;
  varying vec2 vSh;
  varying float vDepth;
  varying float vFade;
  void main() {
    vUv = mix(aUv.xy, aUv.zw, uv);
    vSh = mix(aSh.xy, aSh.zw, uv);
    vFade = aFade;
    vec4 mv = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uMode;     // 0 picture, 1 solid shape
  uniform float uShape;    // 0 rect, 1 circle, 2 arch
  uniform float uAspect;   // h / w of the whole shape
  uniform vec3 uCol;
  uniform vec3 uBack;
  uniform vec3 uPaper;
  uniform vec2 uFog;
  varying vec2 vUv;
  varying vec2 vSh;
  varying float vDepth;
  varying float vFade;
  void main() {
    vec4 c = texture2D(uMap, vUv);
    if (uMode > 0.5) {
      float a = 1.0;
      vec2 p = vec2(vSh.x - 0.5, vSh.y * uAspect);
      if (uShape > 0.5 && uShape < 1.5) {
        float d = length(vec2(vSh.x - 0.5, (vSh.y - 0.5) * uAspect)) - 0.5;
        a = 1.0 - smoothstep(-fwidth(d), fwidth(d), d);
      } else if (uShape > 1.5) {
        float top = uAspect - 0.5;
        float d = p.y <= top ? max(abs(p.x) - 0.5, -1.0) : length(p - vec2(0.0, top)) - 0.5;
        a = 1.0 - smoothstep(-fwidth(d), fwidth(d), d);
      }
      c = vec4(uCol, a);
    }
    if (c.a < 0.01) discard;
    // the back of a tile is plain colour, so a turned tile reads as a cut card
    if (!gl_FrontFacing) c.rgb = mix(uBack, c.rgb, 0.12);
    float f = smoothstep(uFog.x, uFog.y, vDepth);
    c.rgb = mix(c.rgb, uPaper, f);
    c.a *= vFade;
    gl_FragColor = c;
    #include <colorspace_fragment>
  }
`;

export class Tiles {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 200);
  clusters: Cluster[] = [];
  private geo = new THREE.PlaneGeometry(1, 1);
  private paper = new THREE.Color('#eef2ec');
  private phone: boolean;
  private still: boolean;
  private seed = 7;
  intro = 0; // 0..1 over the opening
  private mats: THREE.ShaderMaterial[] = [];
  private aniso: number;

  constructor(renderer: THREE.WebGLRenderer, opts: { phone: boolean; still: boolean }) {
    this.phone = opts.phone;
    this.still = opts.still;
    this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }

  /** Visible picture-plane size at distance D. */
  private plane(aspect: number) {
    const h = 2 * D * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    return { h, w: h * aspect };
  }

  private material(map: THREE.Texture | null, mode: number, shape = 0, aspect = 1, col = '#ffffff', back = '#13524e') {
    const m = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: {
        uMap: { value: map ?? this.blank() },
        uMode: { value: mode },
        uShape: { value: shape },
        uAspect: { value: aspect },
        uCol: { value: new THREE.Color(col) },
        uBack: { value: new THREE.Color(back) },
        uPaper: { value: this.paper },
        uFog: { value: new THREE.Vector2(44, 80) },
      },
      side: THREE.DoubleSide,
      transparent: false,
      alphaToCoverage: true,
    });
    this.mats.push(m);
    return m;
  }
  private _blank?: THREE.Texture;
  private blank() {
    if (!this._blank) { this._blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this._blank.needsUpdate = true; }
    return this._blank;
  }

  private texture(src: TexImageSource) {
    const t = new THREE.Texture(src as HTMLImageElement);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = this.aniso;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }

  private wordCanvas(word: string) {
    const c = document.createElement('canvas');
    const fs = 420;
    const x = c.getContext('2d')!;
    // the width keyword in a canvas font is not understood everywhere; an unparsed font is silently ignored
    let font = `italic 800 expanded ${fs}px "Anybody Variable"`;
    x.font = font;
    if (!x.font.includes(`${fs}px`)) { font = `italic 800 ${fs}px "Anybody Variable"`; x.font = font; }
    const w = Math.ceil(x.measureText(word).width + fs * 0.4);
    c.width = w; c.height = Math.round(fs * 0.98);
    x.font = font;
    x.fillStyle = '#1fb5a6';
    x.textBaseline = 'alphabetic';
    x.fillText(word, fs * 0.2, fs * 0.84);
    return c;
  }

  /** u: where along the camera's path (in STEPs) this cluster lines up */
  add(def: ClusterDef, u: number) {
    const i = this.clusters.length;
    const cl: Cluster = { def, parts: [], origin: STEP.clone().multiplyScalar(u), u };
    this.clusters.push(cl);
    const r = rng(this.seed + i * 101);

    // portrait
    const img = def.img;
    const pTex = this.texture(img);
    const cover = alphaGrid(img, img.naturalWidth, img.naturalHeight);
    const rows = this.phone ? 7 : 9;
    const cols = Math.max(3, Math.round(rows * (img.naturalWidth / img.naturalHeight) * 1.05));
    const pTiles: Tile[] = [];
    const pUv: number[] = [];
    for (const t of partition(cols, rows, r)) {
      const u0 = t.c / cols, u1 = (t.c + t.w) / cols;
      const v0 = t.r / rows, v1 = (t.r + t.h) / rows; // image space, v down
      if (cover(u0, v0, u1, v1) < 0.006) continue;
      pUv.push(u0, 1 - v1, u1, 1 - v0);
      // portrait units: x from -a/2..a/2, y 0 (bottom)..1 (top)
      const a = img.naturalWidth / img.naturalHeight;
      pTiles.push({ m: new THREE.Matrix4(), cx: ((u0 + u1) / 2 - 0.5) * a, cy: 1 - (v0 + v1) / 2, w: (u1 - u0) * a, h: v1 - v0, s: 0.74 + r() * 0.44, ph: r() * 6.28, delay: r() });
    }
    cl.parts.push(this.part(pTiles, pUv, null, this.material(pTex, 0)));

    // big word behind the figure
    if (def.word) {
      const wc = this.wordCanvas(def.word);
      const wCover = alphaGrid(wc, wc.width, wc.height, 160);
      const wTex = this.texture(wc);
      const wa = wc.width / wc.height;
      const wcols = Math.max(4, Math.round(def.word.length * 1.6));
      const wTiles: Tile[] = [];
      const wUv: number[] = [];
      for (const t of partition(wcols, 2, r, 2, 2)) {
        const u0 = t.c / wcols, u1 = (t.c + t.w) / wcols, v0 = t.r / 2, v1 = (t.r + t.h) / 2;
        if (wCover(u0, v0, u1, v1) < 0.01) continue;
        wUv.push(u0, 1 - v1, u1, 1 - v0);
        // in word widths, centred on the word
        wTiles.push({ m: new THREE.Matrix4(), cx: (u0 + u1) / 2 - 0.5, cy: (0.5 - (v0 + v1) / 2) / wa, w: u1 - u0, h: (v1 - v0) / wa, s: 1.22 + r() * 0.36, ph: r() * 6.28, delay: r() });
      }
      const wp = this.part(wTiles, wUv, null, this.material(wTex, 0));
      wp.word = true; wp.aspect = wa;
      cl.parts.push(wp);
    }

    // flat colour shapes
    for (const sh of def.shapes) {
      const aspect = sh.h / sh.w;
      const covered = shapeCover(sh.kind, aspect);
      const sTiles: Tile[] = [];
      const sUv: number[] = [];
      const sSh: number[] = [];
      for (const t of partition(sh.cols, sh.rows, r)) {
        const u0 = t.c / sh.cols, u1 = (t.c + t.w) / sh.cols;
        const v0 = 1 - (t.r + t.h) / sh.rows, v1 = 1 - t.r / sh.rows; // v up
        let hit = 0;
        for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) hit += covered(u0 + (u1 - u0) * (a + 0.5) / 5, v0 + (v1 - v0) * (b + 0.5) / 5);
        if (!hit) continue;
        sUv.push(0, 0, 1, 1);
        sSh.push(u0, v0, u1, v1);
        sTiles.push({ m: new THREE.Matrix4(), cx: sh.x + ((u0 + u1) / 2 - 0.5) * sh.w, cy: sh.y + ((v0 + v1) / 2 - 0.5) * sh.h, w: (u1 - u0) * sh.w, h: (v1 - v0) * sh.h, s: sh.depth[0] + r() * (sh.depth[1] - sh.depth[0]), ph: r() * 6.28, delay: r() });
      }
      const kind = sh.kind === 'rect' ? 0 : sh.kind === 'circle' ? 1 : 2;
      cl.parts.push(this.part(sTiles, sUv, sSh, this.material(null, 1, kind, aspect, sh.col, sh.col === '#ff6a4d' ? '#c94a30' : '#13524e')));
    }
    for (const p of cl.parts) this.scene.add(p.mesh);
    return i;
  }

  private part(tiles: Tile[], uv: number[], sh: number[] | null, mat: THREE.ShaderMaterial): Part {
    const g = this.geo.clone();
    g.setAttribute('aUv', new THREE.InstancedBufferAttribute(new Float32Array(uv), 4));
    g.setAttribute('aSh', new THREE.InstancedBufferAttribute(new Float32Array(sh ?? uv.map(() => 0)), 4));
    g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(tiles.length).fill(1), 1));
    const mesh = new THREE.InstancedMesh(g, mat, tiles.length);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return { mesh, tiles, word: false, aspect: 1 };
  }

  // layout, in picture-plane units at distance D from the cluster's camera
  private lay = { ph: 1, px: 0, py: 0, gap: 0, pw: 1 };

  resize(w: number, h: number) {
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const pl = this.plane(aspect);
    const tall = aspect < 0.85;
    const ph = pl.h * (tall ? 0.6 : 0.9); // portrait height
    this.lay = {
      ph,
      px: tall ? 0 : pl.w * 0.2,
      py: -pl.h / 2 - pl.h * 0.012, // bottom of the frame
      gap: (this.phone ? 2 : 3) * (pl.h / h),
      pw: pl.w,
    };
  }

  /**
   * p: camera position along its path, in STEPs; ox, oy: momentary camera offset in units.
   * Tiles breathe in depth along their own ray, which is invisible when lined up and alive otherwise.
   */
  update(p: number, ox: number, oy: number, time: number) {
    const L = this.lay;
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const intro = this.intro;
    for (let k = 0; k < this.clusters.length; k++) {
      const cl = this.clusters[k];
      const vis = Math.abs(p - cl.u) < 1.25;
      for (const part of cl.parts) {
        part.mesh.visible = vis;
        if (!vis) continue;
        // the word sits across the middle of the screen, behind the head, as wide as fits
        const ww = part.word ? Math.min(0.3 * part.aspect * L.ph, 0.92 * L.pw) : 0;
        const wy = L.py + 0.8 * L.ph;
        const tiles = part.tiles;
        for (let i = 0; i < tiles.length; i++) {
          const t = tiles[i];
          const breath = this.still ? 1 : 1 + 0.035 * Math.sin(time * 0.55 + t.ph);
          let s = t.s * breath;
          // opening: tiles grow in, a little staggered (cluster 0 only)
          let g = 1;
          if (k === 0 && intro < 1) {
            const a = Math.min(1, Math.max(0, (intro - t.delay * 0.45) / 0.55));
            g = a <= 0 ? 0.0001 : 1 - Math.pow(1 - a, 3);
            s *= 1 + (1 - g) * 0.6;
          }
          const x = part.word ? t.cx * ww : L.px + t.cx * L.ph;
          const y = part.word ? wy + t.cy * ww : L.py + t.cy * L.ph;
          const tw = part.word ? t.w * ww : t.w * L.ph, th = part.word ? t.h * ww : t.h * L.ph;
          pos.set(cl.origin.x + x * s, cl.origin.y + y * s, cl.origin.z - D * s);
          scl.set(Math.max(1e-4, (tw - L.gap) * s * g), Math.max(1e-4, (th - L.gap) * s * g), 1);
          t.m.compose(pos, q, scl);
          part.mesh.setMatrixAt(i, t.m);
        }
        part.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    this.camera.position.copy(STEP).multiplyScalar(p);
    this.camera.position.x += ox;
    this.camera.position.y += oy;
  }
}
