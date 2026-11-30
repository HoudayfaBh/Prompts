import { canvasTexture, IVORY, INK, RED, GREEN, GREEK, type Sheet } from './cast';

/** The title is in nobody's handwriting: every letter was set by someone else. */
type Face = { font: string; px: number; stretch?: string; outline?: boolean };
const F = {
  didone: { font: '900 %px "Bodoni Moda Variable"', px: 1 }, didoneI: { font: 'italic 500 %px "Bodoni Moda Variable"', px: 1 }, gothic: { font: '400 %px "League Gothic"', px: 1 }, hair: { font: '400 %px "Six Caps"', px: 1 },
  black: { font: '400 %px "UnifrakturMaguntia"', px: 1 }, script: { font: '400 %px "Monsieur La Doulaise"', px: 1 }, cut: { font: '400 %px "Jacques Francois Shadow"', px: 1 }, wide: { font: '900 %px "Anybody Variable"', px: 1, stretch: 'ultra-expanded' }, roman: { font: '400 %px "GFS Didot"', px: 1 }, line: { font: '400 %px "League Gothic"', px: 1, outline: true },
} satisfies Record<string, Face>;
export type Hand = keyof typeof F;
export const FONTS = Object.values(F).map((f) => f.font.replace('%px', '64px'));
export type Glyph = { map: Sheet; w: number; h: number; base: number; adv: number };

/** One letter on its own piece of nothing. Sizes are in cap-heights; the origin is the middle of the baseline. */
export function glyph(ch: string, hand: Hand, colour: string, o: { block?: string; res?: number; cap?: number } = {}): Glyph {
  const res = o.res ?? 420, f: Face = F[hand], probe = document.createElement('canvas').getContext('2d')!; const set = (g: CanvasRenderingContext2D, px: number) => { g.font = f.font.replace('%px', `${px}px`); (g as any).fontStretch = f.stretch ?? 'normal'; };
  set(probe, 1000); const m0 = probe.measureText(ch), px = (res / (m0.actualBoundingBoxAscent * (o.cap ?? 1))) * 1000; set(probe, px); const m = probe.measureText(ch), L = m.actualBoundingBoxLeft, R = m.actualBoundingBoxRight, A = m.actualBoundingBoxAscent, D = m.actualBoundingBoxDescent, pad = Math.round(res * (o.block ? 0.16 : 0.04));
  const w = Math.ceil(L + R + pad * 2), h = Math.ceil(A + D + pad * 2);
  const map = canvasTexture(w, h, (g) => { if (o.block) { g.fillStyle = o.block; g.beginPath(); g.moveTo(w * 0.02, h * 0.03); g.lineTo(w * 0.985, h * 0.0); g.lineTo(w, h * 0.975); g.lineTo(w * 0.0, h); g.fill(); } else { g.fillStyle = colour; g.globalAlpha = 1 / 255; g.fillRect(0, 0, w, h); g.globalAlpha = 1; } set(g, px); g.fillStyle = colour; if (f.outline) { g.strokeStyle = colour; g.lineWidth = res * 0.018; g.strokeText(ch, pad + L, pad + A); } else g.fillText(ch, pad + L, pad + A); });
  return { map, w: w / res, h: h / res, base: (D + pad) / res, adv: (L + R) / res };
}
/** row, character, hand, colour, optional paper, optical size */
export const TITLE: [number, string, Hand, string, string?, number?][] = [
  [0, 'U', 'didone', INK], [0, 'n', 'script', RED, undefined, 1.75], [1, 'W', 'black', INK], [1, 'R', 'gothic', IVORY, INK], [1, 'I', 'cut', INK], [1, 'T', 'didoneI', RED], [2, 'T', 'wide', GREEN], [2, 'E', 'cut', INK], [2, 'N', 'didone', IVORY, RED],
];

const ragged = (g: CanvasRenderingContext2D, x: number, y: number, w: number, lead: number, rows: number, text: string, from = 0) => { const words = text.split(' '); let i = from; for (let r = 0; r < rows; r++) { let line: string[] = [], n = 0; while (n < 60) { const t = [...line, words[i % words.length]]; if (g.measureText(t.join(' ')).width > w && line.length) break; line = t; i++; n++; } const sp = line.length > 1 ? (w - g.measureText(line.join('')).width) / (line.length - 1) : 0; let q = x; for (const k of line) { g.fillText(k, q, y + r * lead); q += g.measureText(k).width + sp; } } };
/** A page of a critical edition: text, line numbers, the letters in the margin, and the small type underneath where scholars disagree. */
export const page = (seed: number, paper = IVORY, ink = INK) => canvasTexture(640, 904, (g) => {
  g.fillStyle = paper; g.fillRect(0, 0, 640, 904); g.fillStyle = ink; g.font = '24px "GFS Didot"'; ragged(g, 96, 130, 448, 36, 16, GREEK, seed * 5);
  g.font = 'italic 17px "Old Standard TT"'; for (let i = 0; i < 4; i++) g.fillText(String(5 + i * 5), 562, 130 + (i * 5 + 4) * 36 * 0.75); ['a', 'b', 'c', 'd'].forEach((c, i) => g.fillText(c, 58, 130 + i * 4 * 36)); g.font = '17px "Old Standard TT"'; g.textAlign = 'center'; g.fillText('ΦΑΙΔΡΟΣ', 320, 76); g.textAlign = 'left'; g.fillText(String(274 + (seed % 5)), 534, 76);
  g.fillRect(96, 716, 110, 1.4); g.font = '15px "Old Standard TT"'; ['d 4  ⟨ . . . . . . . ⟩ lacuna      6  post ζῶντα ⟨ . . . ⟩', 'd 8  σιγᾷ : ⟨ . . . . . . . . . . . ⟩ lacuna', 'desunt reliqua omnia'].forEach((l, i) => g.fillText(l, 96, 746 + i * 24)); g.fillStyle = RED; if (seed % 3 === 0) { g.font = '40px "UnifrakturMaguntia"'; g.fillText('¶', 60, 420); } if (seed % 2) g.fillRect(96, 130 + 36 * (seed % 9) + 7, 448 * 0.4, 1.6);
});
export const ruled = (w: number, h: number) => canvasTexture(w, h, (g) => blank(g, w, h));
export function blank(g: CanvasRenderingContext2D, w: number, h: number) { g.fillStyle = IVORY; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(19,33,27,.17)'; g.lineWidth = Math.max(1, w / 900); const n = 54; for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo(0, (i / n) * h); g.lineTo(w, (i / n) * h); g.stroke(); } }
