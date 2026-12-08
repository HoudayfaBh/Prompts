// Two programs on one fixed canvas.
//  cells: a grid of square cells with gaps, coloured from a small palette by an
//         index per cell (an R8 texture the scenes write on the CPU every frame).
//  pics:  a photograph that arrives line by line from a field of static cells,
//         like slow-scan television.
// Rects are in CSS pixels relative to the viewport; everything is drawn in device px.

export type Rect = { x: number; y: number; w: number; h: number };
export type RGB = [number, number, number];

export const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const VERT = `#version 300 es
in vec2 a;
uniform vec4 uBox;   // device px x, y (top-down), w, h
uniform vec2 uRes;
void main() {
  vec2 p = uBox.xy + a * uBox.zw;
  gl_Position = vec4(p.x / uRes.x * 2. - 1., 1. - p.y / uRes.y * 2., 0., 1.);
}`;

const CELLS = `#version 300 es
precision highp float;
uniform sampler2D uGrid;
uniform vec2 uRes;
uniform vec2 uOrigin;   // device px of cell (0,0)'s corner
uniform float uCell;    // device px per cell
uniform float uGap;     // device px
uniform vec2 uSize;     // cols, rows
uniform vec3 uPal[8];   // index 1..8
uniform int uSolid;     // indices <= uSolid fill the whole cell (a ground with no gaps)
uniform float uAlpha;
uniform vec4 uRound;    // device px rect of a rounded screen (w = 0: none)
uniform float uRadius;
uniform float uVig;     // darken the ground toward the screen's edge
out vec4 o;
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float edgeK = 1.;
  if (uRound.z > 0.) {
    vec2 h = uRound.zw * .5, q = abs(p - uRound.xy - h) - h + uRadius;
    float sd = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
    if (sd > .5) discard;
    edgeK = clamp(.5 - sd, 0., 1.);
    vec2 e = (p - uRound.xy) / uRound.zw - .5;
    edgeK *= 1. - uVig * smoothstep(.35, 1., dot(e, e) * 2.2);
  }
  vec2 g = (p - uOrigin) / uCell;
  vec2 c = floor(g);
  if (c.x < 0. || c.y < 0. || c.x >= uSize.x || c.y >= uSize.y) discard;
  int i = int(texelFetch(uGrid, ivec2(c), 0).r * 255. + .5);
  if (i == 0) discard;
  vec2 f = (g - c) * uCell;
  float cover = clamp(f.x - uGap + .5, 0., 1.) * clamp(f.y - uGap + .5, 0., 1.);
  vec3 col = uPal[i - 1];
  if (uRound.z > 0.) { col *= edgeK; }
  if (i > uSolid) {
    if (uSolid > 0) col = mix(uPal[0], col, cover);   // the gap shows the ground
    else if (cover <= 0.) discard;
    else { o = vec4(col * cover * uAlpha, cover * uAlpha); return; }
  }
  o = vec4(col * uAlpha, uAlpha);
}`;

const PLATE = `#version 300 es
precision highp float;
uniform sampler2D uA;
uniform sampler2D uB;
uniform sampler2D uMask;
uniform vec2 uRes;
uniform vec4 uBox;        // device px x, y, w, h
uniform vec4 uTA;         // box uv -> image uv: scale.xy, offset.zw
uniform vec4 uTB;
uniform int uMode;        // 0 plain, 1 A/B split by the mask, 2 a transmission being received, 3 cut out by the mask
uniform int uHasA;        // 0: paper instead of A
uniform vec3 uPaper;
uniform vec2 uMaskOrigin; // device px
uniform float uMaskCell;
uniform vec2 uMaskSize;
uniform float uRecv;      // mode 2: how much has arrived, top down
uniform float uTime;
uniform float uAlpha;
out vec4 o;
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 uv = (p - uBox.xy) / uBox.zw;
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) discard;
  vec3 col = uHasA == 1 ? texture(uA, uv * uTA.xy + uTA.zw).rgb : uPaper;
  float a = 1.;
  if (uMode == 1) {
    ivec2 c = ivec2(clamp(floor((p - uMaskOrigin) / uMaskCell), vec2(0.), uMaskSize - 1.));
    if (texelFetch(uMask, c, 0).r > .002) col = texture(uB, uv * uTB.xy + uTB.zw).rgb;
    else if (uHasA == 0) a = 0.;
  } else if (uMode == 3) {
    ivec2 c = ivec2(floor((p - uMaskOrigin) / uMaskCell));
    if (c.x < 0 || c.y < 0 || float(c.x) >= uMaskSize.x || float(c.y) >= uMaskSize.y) discard;
    int m = int(texelFetch(uMask, c, 0).r * 255. + .5);
    if (m == 0) discard;
    if (m == 2) col = mix(col, vec3(.93, .97, 1.), .55);   // the edge where the signal is taking it
  } else if (uMode == 2) {
    // not yet received: a faint grey ghost with soft drifting bands
    float g = dot(col, vec3(.3, .55, .15));
    float band = .5 + .5 * sin(uv.y * 26. - uTime * 2.4) * sin(uv.y * 7. + uTime * .9);
    vec3 ghost = mix(uPaper, vec3(g * .9 + .05), .28 + .1 * band);
    float edge = uRecv * 1.08 - .04;
    float k = smoothstep(edge - .035, edge + .005, uv.y);
    col = mix(col, ghost, k);
    float line = exp(-pow((uv.y - edge) * 90., 2.)) * step(.001, uRecv) * step(uRecv, .999);
    col = mix(col, vec3(1.), line * .85);
  }
  o = vec4(col * a * uAlpha, a * uAlpha);
}`;

function compile(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, 'a');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
  const u = new Map<string, WebGLUniformLocation | null>();
  return { p, u: (n: string) => (u.has(n) ? u.get(n)! : (u.set(n, gl.getUniformLocation(p, n)), u.get(n)!)) };
}

/** A grid of cells a scene writes into; the renderer uploads it when dirty. */
export class Grid {
  cols = 0; rows = 0;
  data = new Uint8Array(0);
  tex: WebGLTexture | null = null;
  w = 0; h = 0;   // texture size
  resize(cols: number, rows: number) {
    if (cols === this.cols && rows === this.rows) return false;
    this.cols = cols; this.rows = rows;
    this.data = new Uint8Array(cols * rows);
    return true;
  }
}

export type Pic = {
  tex: WebGLTexture; iw: number; ih: number;
};

export class Renderer {
  gl: WebGL2RenderingContext;
  dpr = 1; W = 0; H = 0;
  private cells; private plate; private vao: WebGLVertexArrayObject;

  constructor(public canvas: HTMLCanvasElement, public maxDpr = 2) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.cells = compile(gl, VERT, CELLS);
    this.plate = compile(gl, VERT, PLATE);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.resize();
  }

  resize() {
    this.dpr = Math.min(this.maxDpr, devicePixelRatio || 1);
    this.W = Math.round(innerWidth * this.dpr);
    this.H = Math.round(innerHeight * this.dpr);
    this.canvas.width = this.W; this.canvas.height = this.H;
  }

  begin() {
    const gl = this.gl;
    gl.viewport(0, 0, this.W, this.H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /** Draw a grid whose cell (0,0) has its corner at `x, y` (CSS px), clipped to `clip`. */
  drawGrid(g: Grid, x: number, y: number, cell: number, gap: number, pal: RGB[], clip: Rect, solid = 0, alpha = 1, screen?: { r: Rect; radius: number; vig: number }) {
    const gl = this.gl, d = this.dpr;
    const x0 = Math.max(0, clip.x), y0 = Math.max(0, clip.y);
    const x1 = Math.min(innerWidth, clip.x + clip.w), y1 = Math.min(innerHeight, clip.y + clip.h);
    if (x1 <= x0 || y1 <= y0 || alpha <= 0) return;
    this.upload(g, 0);
    const { p, u } = this.cells;
    gl.useProgram(p);
    const cd = cell * d;
    gl.uniform4f(u('uBox'), Math.floor(x0 * d), Math.floor(y0 * d), Math.ceil((x1 - x0) * d) + 1, Math.ceil((y1 - y0) * d) + 1);
    gl.uniform2f(u('uRes'), this.W, this.H);
    gl.uniform2f(u('uOrigin'), x * d, y * d);
    gl.uniform1f(u('uCell'), cd);
    gl.uniform1f(u('uGap'), Math.max(1, Math.round(gap * d)));
    gl.uniform2f(u('uSize'), g.cols, g.rows);
    const flat = new Float32Array(24);
    pal.slice(0, 8).forEach((c, i) => flat.set(c, i * 3));
    gl.uniform3fv(u('uPal'), flat);
    gl.uniform1i(u('uSolid'), solid);
    gl.uniform1f(u('uAlpha'), alpha);
    if (screen) {
      gl.uniform4f(u('uRound'), screen.r.x * d, screen.r.y * d, screen.r.w * d, screen.r.h * d);
      gl.uniform1f(u('uRadius'), screen.radius * d);
      gl.uniform1f(u('uVig'), screen.vig);
    } else gl.uniform4f(u('uRound'), 0, 0, 0, 0);
    gl.uniform1i(u('uGrid'), 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private upload(g: Grid, unit: number) {
    const gl = this.gl;
    if (!g.tex) {
      g.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, g.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, g.tex);
    if (g.w !== g.cols || g.h !== g.rows) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, g.cols, g.rows, 0, gl.RED, gl.UNSIGNED_BYTE, g.data);
      g.w = g.cols; g.h = g.rows;
    } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, g.cols, g.rows, gl.RED, gl.UNSIGNED_BYTE, g.data);
  }

  loadPic(src: string): Promise<Pic> {
    const gl = this.gl;
    return new Promise((res, rej) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => {
        const tex = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        res({ tex, iw: im.naturalWidth, ih: im.naturalHeight });
      };
      im.onerror = rej;
      im.src = src;
    });
  }

  /** Box uv -> image uv for a cover-fitted photograph, zoomed by `zoom` about `focus` (box uv), shifted by `pan` (image uv). */
  fit(pic: Pic, r: Rect, zoom = 1, focus: [number, number] = [0.5, 0.5], pan: [number, number] = [0, 0]): number[] {
    const ra = r.w / r.h, ia = pic.iw / pic.ih;
    const Sx = ra < ia ? ra / ia : 1, Sy = ra < ia ? 1 : ia / ra;
    const fx = (focus[0] - 0.5) * Sx + 0.5, fy = (focus[1] - 0.5) * Sy + 0.5;
    const sx = Sx / zoom, sy = Sy / zoom;
    return [sx, sy, fx - focus[0] * sx + pan[0], fy - focus[1] * sy + pan[1]];
  }

  drawPlate(r: Rect, o: { a: Pic | null; ta?: number[]; b?: Pic | null; tb?: number[]; mask?: { g: Grid; x: number; y: number; cell: number };
    recv?: number; time?: number; paper: RGB; alpha?: number; cut?: { g: Grid; x: number; y: number; cell: number } }) {
    const gl = this.gl, d = this.dpr;
    if (r.x > innerWidth || r.y > innerHeight || r.x + r.w < 0 || r.y + r.h < 0) return;
    const { p, u } = this.plate;
    gl.useProgram(p);
    const bx = Math.round(r.x * d), by = Math.round(r.y * d), bw = Math.round(r.w * d), bh = Math.round(r.h * d);
    gl.uniform4f(u('uBox'), bx, by, bw, bh);
    gl.uniform2f(u('uRes'), this.W, this.H);
    gl.uniform3fv(u('uPaper'), o.paper);
    gl.uniform1f(u('uAlpha'), o.alpha ?? 1);
    gl.uniform1f(u('uTime'), o.time ?? 0);
    gl.uniform1i(u('uHasA'), o.a ? 1 : 0);
    if (o.a) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, o.a.tex); gl.uniform4fv(u('uTA'), o.ta ?? this.fit(o.a, r)); }
    gl.uniform1i(u('uA'), 1);
    gl.uniform1i(u('uB'), 3);
    gl.uniform1i(u('uMask'), 2);
    let mode = 0;
    if (o.mask && o.b) {
      mode = 1;
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, o.b.tex);
      gl.uniform4fv(u('uTB'), o.tb ?? this.fit(o.b, r));
      this.upload(o.mask.g, 2);
      gl.uniform2f(u('uMaskOrigin'), Math.round(o.mask.x * d), Math.round(o.mask.y * d));
      gl.uniform1f(u('uMaskCell'), Math.round(o.mask.cell * d));
      gl.uniform2f(u('uMaskSize'), o.mask.g.cols, o.mask.g.rows);
    } else if (o.cut) {
      mode = 3;
      this.upload(o.cut.g, 2);
      gl.uniform2f(u('uMaskOrigin'), o.cut.x * d, o.cut.y * d);
      gl.uniform1f(u('uMaskCell'), o.cut.cell * d);
      gl.uniform2f(u('uMaskSize'), o.cut.g.cols, o.cut.g.rows);
    } else if (o.recv !== undefined) {
      mode = 2;
      gl.uniform1f(u('uRecv'), o.recv);
    }
    gl.uniform1i(u('uMode'), mode);
    if (!o.a && mode !== 1) return;
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
