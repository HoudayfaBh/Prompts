// A signed-distance atlas of a few words (after Mapbox's TinySDF), so the
// striped type can be drawn crisp at any size and its weight can breathe.

export type Cell = { x: number; y: number; w: number; h: number };
export type Atlas = { data: Uint8Array; width: number; height: number; cells: Record<string, Cell>; spread: number };

const INF = 1e20;

function edt1d(grid: Float64Array, offset: number, stride: number, length: number, f: Float64Array, v: Uint16Array, z: Float64Array) {
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 0; q < length; q++) f[q] = grid[offset + q * stride];
  for (let q = 1, k = 0, s = 0; q < length; q++) {
    do {
      const r = v[k];
      s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
    } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < length; q++) {
    while (z[k + 1] < q) k++;
    const r = v[k];
    grid[offset + q * stride] = f[r] + (q - r) * (q - r);
  }
}

function edt(grid: Float64Array, w: number, h: number) {
  const n = Math.max(w, h);
  const f = new Float64Array(n), z = new Float64Array(n + 1), v = new Uint16Array(n);
  for (let x = 0; x < w; x++) edt1d(grid, x, w, h, f, v, z);
  for (let y = 0; y < h; y++) edt1d(grid, y * w, 1, w, f, v, z);
}

/** entries: key -> text. Every entry is set in the same font, one per row. */
export function buildAtlas(entries: Record<string, string>, font: string, size: number, spread: number, tracking = 0, weight = 800): Atlas {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.font = `${size}px ${font}`;
  const set = (g: CanvasRenderingContext2D) => {
    g.font = `${weight} ${size}px ${font}`;
    (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${tracking}px`;
    g.textBaseline = 'alphabetic';
  };
  set(ctx);
  const rows = Object.entries(entries).map(([key, text]) => {
    const m = ctx.measureText(text);
    const w = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + spread * 2;
    const h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + spread * 2;
    return { key, text, m, w, h };
  });
  const width = Math.max(...rows.map((r) => r.w));
  const height = rows.reduce((a, r) => a + r.h, 0);
  c.width = width; c.height = height;
  set(ctx);
  ctx.fillStyle = '#fff';
  const cells: Record<string, Cell> = {};
  let y = 0;
  for (const r of rows) {
    ctx.fillText(r.text, spread + r.m.actualBoundingBoxLeft, y + spread + r.m.actualBoundingBoxAscent);
    cells[r.key] = { x: 0, y, w: r.w, h: r.h };
    y += r.h;
  }
  const img = ctx.getImageData(0, 0, width, height).data;
  const N = width * height;
  const outer = new Float64Array(N), inner = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const a = img[i * 4 + 3] / 255;
    if (a === 1) { outer[i] = 0; inner[i] = INF; }
    else if (a === 0) { outer[i] = INF; inner[i] = 0; }
    else { const d = Math.max(0, 0.5 - a); outer[i] = d * d; const e = Math.max(0, a - 0.5); inner[i] = e * e; }
  }
  edt(outer, width, height);
  edt(inner, width, height);
  // Rows of the texture run bottom-up in GL; flip while packing.
  const data = new Uint8Array(N);
  for (let yy = 0; yy < height; yy++) for (let x = 0; x < width; x++) {
    const i = yy * width + x;
    const d = Math.sqrt(outer[i]) - Math.sqrt(inner[i]); // > 0 outside
    data[(height - 1 - yy) * width + x] = Math.max(0, Math.min(255, Math.round(255 * (0.5 - d / (2 * spread)))));
  }
  // Cells in GL (bottom-up) coordinates.
  for (const k in cells) { const cell = cells[k]; cell.y = height - cell.y - cell.h; }
  return { data, width, height, cells, spread };
}

/** Two atlases stacked into one texture (each built with its own tracking). */
export function stackAtlas(a: Atlas, b: Atlas): Atlas {
  const width = Math.max(a.width, b.width), height = a.height + b.height;
  const data = new Uint8Array(width * height);
  // GL rows run bottom-up: b goes first (bottom), a above it
  for (let y = 0; y < b.height; y++) data.set(b.data.subarray(y * b.width, (y + 1) * b.width), y * width);
  for (let y = 0; y < a.height; y++) data.set(a.data.subarray(y * a.width, (y + 1) * a.width), (y + b.height) * width);
  const cells: Record<string, Cell> = {};
  for (const k in b.cells) cells[k] = { ...b.cells[k] };
  for (const k in a.cells) cells[k] = { ...a.cells[k], y: a.cells[k].y + b.height };
  return { data, width, height, cells, spread: a.spread };
}
