// OFFPISTE: the bases, drawn in code. The row shows these by default, as the
// reference shows its canisters' spines: one system (ink field, patterned nose
// band, the name huge and vertical, a round sticker), every product its own
// colours and pattern. Also a stand-in top sheet until the artwork arrives.
import type { Product } from './data';
import { planks, span } from './shapes';

const FACE = '"Dela Gothic One", "Arial Black", sans-serif';
const MONO = '"Geist Mono", ui-monospace, monospace';

/** Draw `p`'s base, sized to its outline box: `w` pixels across the full span. */
export function drawBase(p: Product, w = 512): HTMLCanvasElement {
  const s = p.shape, W = span(s), ppm = w / W;
  const h = Math.round(s.L * ppm);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = p.ink; g.fillRect(0, 0, w, h);

  // one column per plank: a board has one, skis two
  const cols = planks(s).map((dx) => {
    const pw = Math.max(s.nose, s.tail) * ppm;
    return { x: (dx + W / 2) * ppm - pw / 2, w: pw };
  });
  // the geometry mirrors base UVs, so texture-left is what the eye sees on the left
  const words = splitName(p.name, cols.length);

  cols.forEach((col, i) => {
    const word = words[i];
    g.save();
    g.beginPath(); g.rect(col.x, 0, col.w, h); g.clip();
    band(g, p, col.x, 0, col.w, h * 0.15);
    band(g, p, col.x, h * 0.955, col.w, h * 0.045);
    // the name: vertical, reading from tail to nose, as wide as the plank allows
    g.save();
    g.translate(col.x + col.w / 2, h * 0.86);
    g.rotate(-Math.PI / 2);
    g.fillStyle = p.print;
    let size = col.w * 0.74;
    g.font = `${size}px ${FACE}`;
    const room = h * 0.6;
    const m = g.measureText(word.toUpperCase());
    if (m.width > room) { size *= room / m.width; g.font = `${size}px ${FACE}`; }
    g.textBaseline = 'middle';
    g.fillText(word.toUpperCase(), 0, size * 0.04);
    g.restore();
    g.restore();
  });

  // brand line and size, small, across the tail of the first plank
  const c0 = cols[cols.length - 1];
  g.fillStyle = p.print;
  g.font = `${c0.w * 0.085}px ${MONO}`;
  g.textAlign = 'center';
  g.fillText('OFFPISTE  FW26', c0.x + c0.w / 2, h * 0.915);
  g.fillText(p.sizes.split(' / ')[1] + ' CM', c0.x + c0.w / 2, h * 0.935);

  // the sticker, the reference's seal: a round acid disc slapped on slightly askew
  const r = Math.min(c0.w * 0.28, 70);
  const sx = c0.x + c0.w / 2, sy = h * 0.2;
  g.save();
  g.translate(sx, sy); g.rotate(-0.25);
  const sticker = p.ink === '#e2ff2e' ? '#111111' : '#e2ff2e';
  const stickerInk = sticker === '#111111' ? '#e2ff2e' : '#111111';
  g.fillStyle = 'rgba(0,0,0,.18)';
  g.beginPath(); g.arc(r * 0.06, r * 0.08, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = sticker;
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = stickerInk;
  g.font = `${r * 0.7}px ${FACE}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('OP', 0, r * 0.04);
  g.restore();
  return c;
}

/** A stand-in top sheet: the base reversed out, until the artwork loads. */
export function drawStandIn(p: Product, w = 384): HTMLCanvasElement {
  const q = { ...p, ink: p.print, print: p.ink };
  return drawBase(q, w);
}

function splitName(name: string, n: number): string[] {
  if (n === 1) return [name];
  const parts = name.split(' ');
  return parts.length >= 2 ? [parts[0], parts.slice(1).join(' ')] : [name, 'OFFPISTE'];
}

/** The nose band: each product its own pattern, like the reference's lids. */
function band(g: CanvasRenderingContext2D, p: Product, x: number, y: number, w: number, h: number) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = p.ink; g.fillRect(x, y, w, h);
  g.fillStyle = p.print; g.strokeStyle = p.print;
  const u = w / 6;
  switch (p.band) {
    case 'check':
      for (let j = 0; j * u < h; j++) for (let i = 0; i < 7; i++) if ((i + j) % 2 === 0) g.fillRect(x + i * u, y + j * u, u, u);
      break;
    case 'stripe':
      for (let j = 0; j * u < h; j += 2) g.fillRect(x, y + j * u * 0.6, w, u * 0.6);
      break;
    case 'dots':
      for (let j = 0; j * u < h + u; j++) for (let i = 0; i < 7; i++) {
        g.beginPath(); g.arc(x + i * u + (j % 2) * u / 2, y + j * u * 0.86, u * 0.28, 0, Math.PI * 2); g.fill();
      }
      break;
    case 'zig':
      g.lineWidth = u * 0.42; g.lineJoin = 'miter';
      for (let j = 0; j * u < h + u; j += 1.5) {
        g.beginPath();
        for (let i = 0; i <= 7; i++) g.lineTo(x + i * u, y + j * u + (i % 2 ? u * 0.55 : 0));
        g.stroke();
      }
      break;
    case 'flame': {
      // hot-rod flames licking down from the nose
      g.fillRect(x, y, w, h * 0.3);
      const n = 4;
      for (let i = 0; i < n; i++) {
        const cx = x + (i + 0.5) * w / n, len = h * (0.62 + 0.3 * ((i * 7) % 3) / 2), fw = w / n * 0.62;
        g.beginPath();
        g.moveTo(cx - fw, y + h * 0.25);
        g.bezierCurveTo(cx - fw, y + len * 0.7, cx + fw * 0.2, y + len * 0.6, cx + fw * 0.5, y + len);
        g.bezierCurveTo(cx + fw * 0.2, y + len * 0.55, cx + fw, y + len * 0.5, cx + fw, y + h * 0.25);
        g.fill();
      }
      break;
    }
    case 'bars':
      for (let i = 0; i < 18; i++) { const bw = ((i * 37) % 5 + 1) * w / 60; g.fillRect(x + i * w / 18, y, bw, h); }
      break;
    case 'grid':
      g.lineWidth = Math.max(2, u * 0.12);
      for (let i = 0; i <= 6; i++) { g.beginPath(); g.moveTo(x + i * u, y); g.lineTo(x + i * u, y + h); g.stroke(); }
      for (let j = 0; j * u < h; j++) { g.beginPath(); g.moveTo(x, y + j * u); g.lineTo(x + w, y + j * u); g.stroke(); }
      break;
    case 'wave':
      g.lineWidth = u * 0.3;
      for (let j = 0; j * u < h + u; j++) {
        g.beginPath();
        for (let i = 0; i <= 40; i++) { const t = i / 40; g.lineTo(x + t * w, y + j * u * 0.8 + Math.sin(t * Math.PI * 4) * u * 0.22); }
        g.stroke();
      }
      break;
  }
  g.restore();
}
