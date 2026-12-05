// The main top band: the corner light, drawn in prompts. The band is set
// edge to edge in small monospaced type, lines from the library's own
// prompts; the light and slow currents decide how bright each letter is, so
// from a distance it reads as a gradient with a woven grain. Near the cursor
// the type (only the type) swells into a lens and becomes readable.
//
// One full-band quad: a glyph atlas, a texture of character codes, and a
// fragment shader. Nothing per letter happens in script.
import type { Design } from './catalog';
import { SWEEP_GLSL, cornerFor, sweepRadii } from './glow';
import { finePointer, reducedMotion } from './ui';

const COLS = 16, ROWS = 6;          // atlas: printable ASCII, 32..127
const CELL_W = 7.6, CELL_H = 13;    // one letter on screen, CSS px
const AW = 40, AH = 68, FONT = 56;  // one letter in the atlas, px

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec2 uCell;
uniform float uDpr;
uniform float uTime;
uniform vec3 uLens;
uniform vec2 uSR, uSA, uSB;
uniform sampler2D uAtlas;
uniform sampler2D uText;
out vec4 o;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0., a = .5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= .5; }
  return v;
}

${SWEEP_GLSL}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);

  // The lens: letters near the cursor swell and come forward.
  vec2 d = p - uLens.xy;
  float R = 230. * uDpr;
  float f = uLens.z * smoothstep(R, R * .05, length(d));
  vec2 q = uLens.xy + d * (1. - .5 * f);

  vec2 cell = floor(q / uCell);
  vec2 lc = fract(q / uCell);
  vec2 c = (cell + .5) * uCell / uRes;           // letter centre, 0..1
  float asp = uRes.x / uRes.y;

  // The light: the folio sweep from past the bottom-right corner, leaning
  // toward the cursor, with slow currents woven through it.
  float t0 = uTime;
  vec2 w = c * vec2(asp, 1.);
  float warp = fbm(w * .9 + vec2(t0 * .07, -t0 * .05));
  float cur = fbm(w * 1.4 + warp * 2.4 + vec2(-t0 * .1, t0 * .04));
  vec2 A0 = uSA;
  // The light moves on its own; the cursor never touches it.
  float r = sweepR(c, A0, uSR, t0) + (cur - .45) * .22;
  vec2 fb = (c - uSB - vec2(.08 * sin(t0 * .17), .09 * cos(t0 * .2))) / vec2(.75, .95);
  vec3 far = vec3(.12, .435, .6) * .34 * exp(-dot(fb, fb) * 2.4);

  // The letter in this cell.
  ivec2 ts = textureSize(uText, 0);
  float idx = texelFetch(uText, ivec2(mod(cell, vec2(ts))), 0).r * 255.;
  vec2 g = vec2(mod(idx, 16.), floor(idx / 16.));
  // Gradients from the continuous position, so cell edges don't pick a blurry mip.
  vec2 gq = q / uCell / vec2(16., 6.);
  float ink = textureGrad(uAtlas, (g + lc) / vec2(16., 6.), dFdx(gq), dFdy(gq)).r;

  vec3 bg = lightRamp(r) + far;
  // Letters glow in the dark parts and are cut darker out of the bright
  // parts, so the type is the grain of the light, not a screen of code.
  float bright = smoothstep(.42, .12, r);
  vec3 up = lightRamp(min(r * .7 - .1, .72)) * 1.08 + far * 1.4;
  vec3 down = bg * .55;
  vec3 inkCol = mix(up, down, bright);
  // The lens touches only the type: under it the letters swell and take
  // more contrast against the same light, so the words read clearly.
  vec3 lensInk = mix(lightRamp(min(r * .5 - .25, .4)) * 1.3 + .08, bg * .3, bright);
  inkCol = mix(inkCol, lensInk, f);
  vec3 col = mix(bg, inkCol, ink * mix(.8, .97, f));

  o = vec4(col, 1.);
}`;

/** Library prompt text as plain ASCII, one long stream. */
function stream(designs: Design[]) {
  const text = designs
    .map((d) => d.prompt?.lead ?? '')
    .join('   ')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[#*`>_]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[^\x20-\x7e]/g, ' ');
  return text.trim() || 'Websites worth staring at, and the prompts behind them.';
}

/** Word-wrapped to the grid, so lines read naturally inside the lens. */
function layout(text: string, cols: number, rows: number) {
  const out = new Uint8Array(cols * rows);
  const words = text.split(' ');
  let r = 0, x = 0, i = 0;
  while (r < rows) {
    const word = words[i++ % words.length];
    if (x + word.length > cols) {
      if (x > 0) { r++; x = 0; if (r >= rows) break; }
      if (word.length > cols) continue;
    }
    for (let k = 0; k < word.length; k++) out[r * cols + x + k] = word.charCodeAt(k) - 32;
    x += word.length + 1;
  }
  return out;
}

async function atlas() {
  try { await document.fonts.load(`500 ${FONT}px "JetBrains Mono"`); } catch { /* fall back */ }
  const cv = document.createElement('canvas');
  cv.width = COLS * AW;
  cv.height = ROWS * AH;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#fff';
  g.font = `500 ${FONT}px "JetBrains Mono", ui-monospace, Menlo, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < COLS * ROWS; i++) {
    const ch = String.fromCharCode(32 + i);
    g.fillText(ch, (i % COLS) * AW + AW / 2, Math.floor(i / COLS) * AH + AH / 2 + 2);
  }
  return cv;
}

export async function createField(top: HTMLElement, designs: Design[]) {
  const host = top.querySelector<HTMLElement>('[data-wall]')!;
  const canvas = document.createElement('canvas');
  canvas.className = 'field';
  host.replaceChildren(canvas);
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return false;

  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uRes = u('uRes'), uCell = u('uCell'), uDpr = u('uDpr'), uTime = u('uTime'), uLens = u('uLens'), uSR = u('uSR'), uSA = u('uSA'), uSB = u('uSB');

  // Glyphs
  const atlasTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  const img = await atlas();
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.uniform1i(u('uAtlas'), 0);

  // Characters
  const textTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, textTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.uniform1i(u('uText'), 1);
  const text = stream(designs);

  const fine = finePointer();
  const dprCap = fine ? 2 : 1.5;
  let dpr = 1, W = 0, H = 0;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, dprCap);
    const r = top.getBoundingClientRect();
    W = Math.round(r.width * dpr);
    H = Math.round(r.height * dpr);
    canvas.width = W;
    canvas.height = H;
    gl.viewport(0, 0, W, H);
    gl.uniform2f(uRes, W, H);
    gl.uniform2f(uCell, CELL_W * dpr, CELL_H * dpr);
    gl.uniform1f(uDpr, dpr);
    const k = cornerFor(top, r.width, 'br');
    gl.uniform2f(uSA, ...k.A);
    gl.uniform2f(uSB, ...k.B);
    gl.uniform2f(uSR, ...sweepRadii(k.K, r.width, r.height));
    // Enough letters for the band, plus room for the lens to reach past it.
    const cols = Math.ceil(r.width / CELL_W) + 2, rows = Math.ceil(r.height / CELL_H) + 2;
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, layout(text, cols, rows));
    draw();
  };

  /* The lens follows the pointer, eased, and grows in and out. */
  let lx = 0, ly = 0, tx = 0, ty = 0, ls = 0, target = 0;
  if (fine) {
    const aim = (e: PointerEvent) => {
      const r = top.getBoundingClientRect();
      tx = (e.clientX - r.left) * dpr;
      ty = (e.clientY - r.top) * dpr;
      if (target === 0 && ls < 0.02) { lx = tx; ly = ty; }
      target = 1;
      wake();
    };
    top.addEventListener('pointerenter', aim);
    top.addEventListener('pointermove', aim);
    top.addEventListener('pointerleave', () => { target = 0; wake(); });
  }

  const still = reducedMotion();
  const t0 = performance.now() - 40_000;  // start mid-current, not at a seed
  let visible = true, raf = 0, last = 0;
  function draw(now = performance.now()) {
    lx += (tx - lx) * 0.2;
    ly += (ty - ly) * 0.2;
    ls += (target - ls) * 0.12;
    gl!.uniform1f(uTime, still ? 40 : (now - t0) / 1000);
    gl!.uniform3f(uLens, lx, ly, ls);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }
  const frame = (now: number) => {
    raf = 0;
    if (!visible || document.hidden) return;
    // Phones: half rate is plenty for currents this slow.
    if (fine || now - last > 30) { draw(now); last = now; }
    const moving = Math.abs(target - ls) > 0.002 || Math.abs(tx - lx) + Math.abs(ty - ly) > 0.5;
    if (!still || moving) raf = requestAnimationFrame(frame);
  };
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }

  new ResizeObserver(resize).observe(top);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(top);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  resize();
  wake();
  return true;
}
