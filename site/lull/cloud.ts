// One glowing cloud, photographed on black and screen-blended (in the shader) onto the dusk gradient.
// It is drawn mostly from a soft-focus copy (blurred offline, with a margin so the blur can spill past the frame),
// like a dreamy photograph; `focus` mixes in the sharp one. breath (0..1) swells it, lifts its light and blooms its glow.

const VS = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a * 2.0 - 1.0, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D tex, softTex;
uniform vec2 res;      // device px
uniform vec4 box;      // cloud centre x, y, width, height in device px (y down)
uniform float t, breath, night, focus;
uniform vec2 sPad, sScale; // soft copy: margin and scale in its own uv
uniform vec2 drift;
uniform vec4 box2;     // a second, mirrored cloud further away (soft copy only); dim2 = 0 leaves it out
uniform float dim2;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec2 uv = (px - box.xy) / box.zw + 0.5;
  // swell about the cloud's base, so it rises as it fills
  vec2 pivot = vec2(0.5, 0.78);
  uv = (uv - pivot) / (1.0 + 0.075 * breath) + pivot + drift;
  // slow billow: the surface turns over, never the outline
  vec2 w = vec2(n2(uv * 3.2 + t * 0.05), n2(uv * 3.2 + 9.7 - t * 0.04)) - 0.5;
  uv += w * 0.010;
  vec2 e = smoothstep(0.0, 0.02, uv) * smoothstep(0.0, 0.02, 1.0 - uv);
  float edge = e.x * e.y;
  vec2 us = uv * sScale + sPad;
  vec2 es = smoothstep(0.0, 0.04, us) * smoothstep(0.0, 0.04, 1.0 - us);
  vec3 c = mix(texture(softTex, us).rgb * es.x * es.y, texture(tex, uv).rgb * edge, focus);
  vec3 g = textureLod(tex, uv, 5.5).rgb;
  float lift = 0.6 + 0.36 * breath;
  vec3 col = c * lift + g * (0.14 + 0.3 * breath) * edge;
  if (dim2 > 0.0) {
    vec2 u2 = (px - box2.xy) / box2.zw + 0.5;
    u2.x = 1.0 - u2.x;
    u2 = (u2 - pivot) / (1.0 + 0.04 * breath) + pivot + drift * 0.5;
    vec2 s2 = u2 * sScale + sPad;
    vec2 e2 = smoothstep(0.0, 0.04, s2) * smoothstep(0.0, 0.04, 1.0 - s2);
    col += texture(softTex, s2).rgb * e2.x * e2.y * dim2 * lift;
  }
  // sundown: the warm light leaves first, a plum ghost of the cloud remains
  float lum = dot(col, vec3(0.3, 0.55, 0.15));
  col = mix(col, vec3(0.42, 0.24, 0.55) * lum * 0.7, night);
  // the dusk itself, the same stops as the CSS .dusk gradient, and the cloud screened onto it here rather than
  // by CSS mix-blend-mode, which Safari does not always apply to a WebGL canvas (it showed the black backing)
  float y = px.y / res.y;
  vec3 sky = mix(vec3(0.906, 0.663, 0.620), vec3(0.863, 0.561, 0.612), clamp(y / 0.22, 0.0, 1.0));
  sky = mix(sky, vec3(0.753, 0.435, 0.612), clamp((y - 0.22) / 0.22, 0.0, 1.0));
  sky = mix(sky, vec3(0.588, 0.314, 0.604), clamp((y - 0.44) / 0.22, 0.0, 1.0));
  sky = mix(sky, vec3(0.424, 0.212, 0.502), clamp((y - 0.66) / 0.18, 0.0, 1.0));
  sky = mix(sky, vec3(0.322, 0.141, 0.408), clamp((y - 0.84) / 0.16, 0.0, 1.0));
  col = 1.0 - (1.0 - sky) * (1.0 - clamp(col, 0.0, 1.0));
  col += (h(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;
  o = vec4(col, 1.0);
}`;

export class Cloud {
  private gl: WebGL2RenderingContext;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  ready = false;
  private aspect = 1.5;
  private soft = { pad: 0.15 };
  dpr = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    // alpha: an undrawn or freshly cleared buffer is transparent, so the screen blend shows the sky, not black
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false })!;
    this.gl = gl;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); gl.useProgram(p);
    for (const n of ['tex', 'softTex', 'res', 'box', 't', 'breath', 'night', 'drift', 'focus', 'sPad', 'sScale', 'box2', 'dim2']) this.loc[n] = gl.getUniformLocation(p, n);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  private upload(unit: number, im: HTMLImageElement, mips: boolean) {
    const gl = this.gl, t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** sharp: the cloud on black; soft: the same frame blurred, padded by `pad` of the sharp width on every side */
  async load(sharp: string, soft: string, pad: number) {
    const a = new Image(), b = new Image(); a.src = sharp; b.src = soft;
    await Promise.all([a.decode(), b.decode()]);
    this.aspect = a.naturalWidth / a.naturalHeight; this.soft.pad = pad;
    this.upload(0, a, true);
    this.upload(1, b, false);
    const gl = this.gl;
    gl.uniform1i(this.loc.tex, 0); gl.uniform1i(this.loc.softTex, 1);
    // the soft copy covers (1 + 2·pad) widths and the matching height in its own uv
    const W = 1 + 2 * pad, H = 1 + 2 * pad * this.aspect;
    gl.uniform2f(this.loc.sScale, 1 / W, 1 / H);
    gl.uniform2f(this.loc.sPad, pad / W, (pad * this.aspect) / H);
    this.ready = true;
  }

  resize(w: number, h: number, dprCap: number) {
    this.dpr = Math.min(devicePixelRatio || 1, dprCap);
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
  }

  /** cx, cy, width in CSS px of the canvas; `far` is a second, mirrored and dimmer cloud */
  draw(cx: number, cy: number, width: number, time: number, breath: number, night: number, dx = 0, dy = 0, focus = 0, far?: { cx: number; cy: number; w: number; dim: number }) {
    if (!this.ready) return;
    const gl = this.gl, d = this.dpr;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.loc.res, this.canvas.width, this.canvas.height);
    gl.uniform4f(this.loc.box, cx * d, cy * d, width * d, (width / this.aspect) * d);
    gl.uniform1f(this.loc.t, time);
    gl.uniform1f(this.loc.breath, breath);
    gl.uniform1f(this.loc.night, night);
    gl.uniform2f(this.loc.drift, dx, dy);
    gl.uniform1f(this.loc.focus, focus);
    if (far) gl.uniform4f(this.loc.box2, far.cx * d, far.cy * d, far.w * d, (far.w / this.aspect) * d);
    gl.uniform1f(this.loc.dim2, far ? far.dim : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
