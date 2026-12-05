// A band drawn by one full-screen fragment shader: canvas, program, size,
// visibility, and the pointer (eased position and velocity, CSS px).
// Used by the library's top band (grass.ts, pond.ts).
import { reducedMotion } from './ui';

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`;

export interface BandPointer {
  /** Eased position in band CSS px, and how present it is (0..1). */
  x: number; y: number; z: number;
  /** Eased velocity, px/s; back to rest as soon as the pointer stops. */
  vx: number; vy: number;
}

export interface ShaderBand {
  g: WebGL2RenderingContext;
  U: Record<string, WebGLUniformLocation | null>;
  canvas: HTMLCanvasElement;
  /** Band size in CSS px. */
  w: number; h: number;
  still: boolean;
  /** Called each visible frame (or once per resize when motion is reduced). */
  frame?: (t: number, p: BandPointer) => void;
  /** Draw once now (e.g. when a texture arrives and motion is reduced). */
  redraw: () => void;
}

export function shaderBand(el: HTMLElement, frag: string, names: string[]): ShaderBand | null {
  const canvas = document.createElement('canvas');
  canvas.className = 'band-gl';
  canvas.setAttribute('aria-hidden', 'true');
  const g = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false });
  if (!g) return null;
  const sh = (type: number, src: string) => {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(s));
    return s;
  };
  const prog = g.createProgram()!;
  g.attachShader(prog, sh(g.VERTEX_SHADER, VERT));
  g.attachShader(prog, sh(g.FRAGMENT_SHADER, frag));
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) return null;
  g.useProgram(prog);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const loc = g.getAttribLocation(prog, 'a');
  g.enableVertexAttribArray(loc);
  g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
  el.prepend(canvas);

  const rest: BandPointer = { x: 0, y: 0, z: 0, vx: 0, vy: 0 };
  const B: ShaderBand = {
    g, canvas, still: reducedMotion(), w: el.clientWidth, h: el.clientHeight,
    U: Object.fromEntries(names.map((n) => [n, g.getUniformLocation(prog, n)])),
    redraw: () => B.frame?.(4, rest),
  };
  const fit = () => {
    B.w = el.clientWidth; B.h = el.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(B.w * dpr);
    canvas.height = Math.round(B.h * dpr);
    g.viewport(0, 0, canvas.width, canvas.height);
    if (B.still) B.redraw();
  };
  fit();
  new ResizeObserver(fit).observe(el);
  if (B.still) return B;

  const p = { x: 0, y: 0, on: false, vx: 0, vy: 0, at: 0 };
  let last = 0;
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const now = performance.now();
    const dt = Math.max(8, now - last) / 1000;
    if (p.on && last) { p.vx = p.vx * 0.5 + ((x - p.x) / dt) * 0.5; p.vy = p.vy * 0.5 + ((y - p.y) / dt) * 0.5; }
    last = now; p.at = now;
    p.x = x; p.y = y; p.on = true;
  });
  el.addEventListener('pointerleave', () => { p.on = false; p.vx = p.vy = 0; last = 0; });
  let visible = false;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { rootMargin: '80px' }).observe(el);

  const m: BandPointer = { ...rest };
  let prev = performance.now();
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (!visible || document.hidden || !B.frame) return;
    const k = 1 - Math.exp(-dt * 7);
    if (p.on) {
      if (m.z < 0.01) { m.x = p.x; m.y = p.y; }
      m.x += (p.x - m.x) * k;
      m.y += (p.y - m.y) * k;
    }
    m.z += ((p.on ? 1 : 0) - m.z) * (1 - Math.exp(-dt * 3));
    const live = now - p.at < 60;
    const kv = 1 - Math.exp(-dt * 6);
    m.vx += ((live ? p.vx : 0) - m.vx) * kv;
    m.vy += ((live ? p.vy : 0) - m.vy) * kv;
    B.frame(now / 1000, m);
  };
  requestAnimationFrame(loop);
  return B;
}
