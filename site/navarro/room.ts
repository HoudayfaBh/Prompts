// The painted world, drawn on one fixed canvas.
//
// Every photographed set is painted a single blue, so each pixel of a plate is that paint, more or
// less lit. Dividing by the paint leaves the light; multiplying by another paint repaints the room.
// The page is a stack of sheets: a plate (a photographed room) or a flat coat. Each sheet starts at
// its own top edge and covers what is below it, with a slightly uneven edge, like a coat of paint.

export type RGB = [number, number, number];

export interface Sheet {
  /** top edge on screen, css px (use -1e5 for "from the very top") */
  top: number;
  /** plate to show, with the rectangle it occupies on screen; a flat coat if absent */
  plate?: { tex: WebGLTexture; x: number; y: number; w: number; h: number };
  /** limit the sheet to this rectangle (a window onto a room) */
  clip?: { x: number; y: number; w: number; h: number };
  /** the coat that is on, the coat coming, and how far the new coat has climbed (0..1) */
  from: RGB; to: RGB; climb: number;
  /** flat coats: how lit the very top is (1 = evenly lit) and over how many px it recovers */
  fall?: number; fallLen?: number;
  /** uneven top edge */
  seam?: boolean;
  /** plates: over this many px from the top edge the plate grows out of evenly lit paint (no visible join) */
  blend?: number;
}

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `precision highp float;
uniform sampler2D uTex;
uniform vec2 uRes; uniform float uDpr;
uniform vec4 uRect; uniform float uHas;
uniform vec4 uClip; uniform float uClipOn;
uniform vec3 uFrom; uniform vec3 uTo; uniform float uClimb;
uniform vec3 uBase;
uniform float uTop; uniform float uSeam;
uniform float uFall; uniform float uFallLen; uniform float uBlend;
uniform vec3 uLight;
const vec3 LW = vec3(0.299, 0.587, 0.114);
float hash(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(vec2(i, 7.0)), hash(vec2(i + 1.0, 7.0)), f); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  float wob = vnoise(p.x * 0.0085) * 15.0 + vnoise(p.x * 0.07 + 31.0) * 3.0;
  if (p.y < uTop + uSeam * wob) discard;
  if (uClipOn > 0.5 && (p.x < uClip.x || p.y < uClip.y || p.x > uClip.x + uClip.z || p.y > uClip.y + uClip.w)) discard;
  vec2 res = uRes / uDpr;
  float shade = 1.0; vec3 src = uBase;
  // a plain coat is lit a little less towards the corners of the screen
  vec2 c = (p - res * vec2(0.5, 0.46)) / res.y;
  float even = 1.0 - 0.16 * smoothstep(0.25, 1.05, length(c * vec2(0.82, 1.0)));
  if (uHas > 0.5) {
    vec2 uv = (p - uRect.xy) / uRect.zw;
    // past its sides the wall carries on: the first eighth of the picture, folded back and forth
    if (uv.x < 0.0) { float t = mod(-uv.x, 0.24); uv.x = t > 0.12 ? 0.24 - t : t; }
    else if (uv.x > 1.0) uv.x = 2.0 - uv.x;
    uv = clamp(uv, 0.0, 1.0);
    src = texture2D(uTex, uv).rgb;
    shade = dot(src, LW) / dot(uBase, LW);
    if (uBlend > 0.0) { float m = smoothstep(0.0, uBlend, p.y - uTop); shade = mix(even, shade, m); src = mix(uBase * even, src, m); }
  } else {
    shade = mix(uFall, 1.0, smoothstep(0.0, uFallLen, p.y - uTop)) * even;
  }
  // the new coat climbs the wall from the bottom, soft-edged
  float h = 1.0 - p.y / res.y;
  float k = smoothstep(0.0, 1.0, (uClimb * 1.55 - h) / 0.55);
  vec3 paint = mix(uFrom, uTo, k);
  // what the photograph adds to plain paint (its own colour in the shadows), kept only while the coat is the original one
  float own = 1.0 - smoothstep(0.0, 0.22, distance(paint, uBase));
  // a pool of light where the hand is
  float d = distance(p, uLight.xy) / res.y;
  float lit = shade * (1.0 + uLight.z * exp(-d * d / 0.055));
  vec3 col = paint * lit;
  col = mix(col, vec3(1.0), smoothstep(1.2, 2.1, lit) * 0.55);
  col += (src - uBase * shade) * own * uHas;
  col += (hash(gl_FragCoord.xy) - 0.5) * 0.014;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Room {
  readonly gl: WebGLRenderingContext;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private white: WebGLTexture;
  private last = '';
  light: [number, number, number] = [0, 0, 0];
  dpr = 1;

  constructor(readonly canvas: HTMLCanvasElement, readonly base: RGB) {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl');
    this.gl = gl;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uTex', 'uRes', 'uDpr', 'uRect', 'uHas', 'uClip', 'uClipOn', 'uFrom', 'uTo', 'uClimb', 'uBase', 'uTop', 'uSeam', 'uFall', 'uFallLen', 'uBlend', 'uLight']) this.u[n] = gl.getUniformLocation(prog, n);
    gl.uniform3fv(this.u.uBase, base);
    gl.uniform1i(this.u.uTex, 0);
    this.white = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.white);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255]));
  }

  /** A plate from an image. Linear filtering, edge pixels repeat outwards (the wall carries on past the picture). */
  plate(img: TexImageSource): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.last = '';
    return t;
  }

  resize(w: number, h: number, dpr: number) {
    this.dpr = dpr;
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; this.last = ''; }
  }

  draw(sheets: Sheet[]) {
    const gl = this.gl, u = this.u, W = this.canvas.width, H = this.canvas.height, dpr = this.dpr;
    const vh = H / dpr;
    // only sheets that reach the screen, and nothing hidden under a later full-width coat that starts above the top
    let first = 0;
    for (let i = 0; i < sheets.length; i++) if (!sheets[i].clip && sheets[i].top <= -24) first = i;
    const live = sheets.filter((s, i) => i >= first && s.top < vh + 24);
    const sig = JSON.stringify([W, H, this.light.map((v) => Math.round(v * 100)), live.map((s) => [Math.round(s.top * 4), s.plate && [Math.round(s.plate.x * 4), Math.round(s.plate.y * 4), Math.round(s.plate.w * 4)], s.clip && [Math.round(s.clip.x * 2), Math.round(s.clip.y * 2), Math.round(s.clip.w), Math.round(s.clip.h)], s.from.map((v) => Math.round(v * 400)), s.to.map((v) => Math.round(v * 400)), Math.round(s.climb * 600)])]);
    if (sig === this.last) return false;
    this.last = sig;
    gl.viewport(0, 0, W, H);
    gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uDpr, dpr);
    gl.uniform3fv(u.uLight, this.light);
    gl.enable(gl.SCISSOR_TEST);
    for (let i = 0; i < live.length; i++) {
      const s = live[i];
      // each sheet is only drawn where it shows: down to the top of the next full-width sheet (plus its uneven edge)
      let x0 = 0, x1 = W / dpr, y0 = s.top, y1 = vh;
      if (s.clip) { x0 = s.clip.x; x1 = s.clip.x + s.clip.w; y0 = s.clip.y; y1 = s.clip.y + s.clip.h; }
      else for (let j = i + 1; j < live.length; j++) if (!live[j].clip) { y1 = live[j].top + 22; break; }
      x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(W / dpr, Math.ceil(x1)); y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(vh, Math.ceil(y1));
      if (x1 <= x0 || y1 <= y0) continue;
      gl.scissor(Math.floor(x0 * dpr), Math.floor(H - y1 * dpr), Math.ceil((x1 - x0) * dpr), Math.ceil((y1 - y0) * dpr));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, s.plate ? s.plate.tex : this.white);
      gl.uniform1f(u.uHas, s.plate ? 1 : 0);
      if (s.plate) gl.uniform4f(u.uRect, s.plate.x, s.plate.y, s.plate.w, s.plate.h);
      gl.uniform1f(u.uClipOn, s.clip ? 1 : 0);
      if (s.clip) gl.uniform4f(u.uClip, s.clip.x, s.clip.y, s.clip.w, s.clip.h);
      gl.uniform3fv(u.uFrom, s.from); gl.uniform3fv(u.uTo, s.to); gl.uniform1f(u.uClimb, s.climb);
      gl.uniform1f(u.uTop, s.top); gl.uniform1f(u.uSeam, s.seam ? 1 : 0);
      gl.uniform1f(u.uFall, s.fall ?? 1); gl.uniform1f(u.uFallLen, s.fallLen ?? 1); gl.uniform1f(u.uBlend, s.blend ?? 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return true;
  }
}
