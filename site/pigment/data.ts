/** The twenty-four pigments of the chart, and the mixer that traces any colour back to them. */
export type Way = 'dug' | 'ground' | 'harvested' | 'fired';
export interface Pigment { name: string; hex: string; way: Way; from: string; place: string; when: string }

export const WAYS: Record<Way, string> = { dug: 'Dug', ground: 'Ground', harvested: 'Harvested', fired: 'Fired' };

export const PIGMENTS: Pigment[] = [
  { name: 'Yellow ochre', hex: '#c8923a', way: 'dug', from: 'Iron oxide in clay', place: 'Roussillon, and almost everywhere', when: 'Before writing' },
  { name: 'Red ochre', hex: '#9e3b24', way: 'dug', from: 'Hematite clay, or yellow ochre burnt', place: 'Almost everywhere', when: 'Before writing' },
  { name: 'Raw sienna', hex: '#b07034', way: 'dug', from: 'Iron and manganese earth', place: 'Siena, Tuscany', when: 'Renaissance' },
  { name: 'Burnt umber', hex: '#5c3d27', way: 'dug', from: 'Umber earth, roasted', place: 'Cyprus', when: 'Renaissance' },
  { name: 'Green earth', hex: '#7c8763', way: 'dug', from: 'Celadonite clay', place: 'Monte Baldo, Verona', when: 'Antiquity' },
  { name: 'Ultramarine', hex: '#1f3797', way: 'ground', from: 'Lapis lazuli', place: 'Sar-i Sang, Badakhshan', when: '6th century' },
  { name: 'Azurite', hex: '#2e5c9c', way: 'ground', from: 'Copper carbonate ore', place: 'Copper mines of Hungary', when: 'Middle Ages' },
  { name: 'Malachite', hex: '#3a8c60', way: 'ground', from: 'Copper carbonate ore', place: 'Sinai', when: 'Ancient Egypt' },
  { name: 'Cinnabar', hex: '#b23a26', way: 'ground', from: 'Mercury sulphide ore', place: 'Almadén, Spain', when: 'Antiquity' },
  { name: 'Orpiment', hex: '#dda62c', way: 'ground', from: 'Arsenic sulphide', place: 'Anatolia', when: 'Ancient Egypt' },
  { name: 'Carmine', hex: '#a0122e', way: 'harvested', from: 'Cochineal insects', place: 'Oaxaca, Mexico', when: '16th century' },
  { name: 'Tyrian purple', hex: '#5f1e52', way: 'harvested', from: 'Murex sea snails', place: 'Tyre, on the Levant coast', when: 'Antiquity' },
  { name: 'Indigo', hex: '#263159', way: 'harvested', from: 'Leaves of the indigo plant', place: 'Gujarat, India', when: 'Antiquity' },
  { name: 'Madder', hex: '#b5353f', way: 'harvested', from: 'Root of the madder plant', place: 'Anatolia and Zeeland', when: 'Antiquity' },
  { name: 'Saffron', hex: '#e0a52a', way: 'harvested', from: 'Stigmas of the crocus', place: 'Persia and Kashmir', when: 'Antiquity' },
  { name: 'Gamboge', hex: '#e39e1b', way: 'harvested', from: 'Resin of the Garcinia tree', place: 'Cambodia', when: '17th century' },
  { name: 'Bone black', hex: '#1e1b19', way: 'harvested', from: 'Charred animal bone', place: 'Every workshop', when: 'Antiquity' },
  { name: 'Egyptian blue', hex: '#2d79a9', way: 'fired', from: 'Sand, copper, lime and natron', place: 'Egypt', when: 'Over 4,000 years ago' },
  { name: 'Lead white', hex: '#ede6d6', way: 'fired', from: 'Lead over vinegar, in warm dung', place: 'Venice and Holland', when: 'Antiquity' },
  { name: 'Vermilion', hex: '#d63a28', way: 'fired', from: 'Mercury and sulphur, sublimed', place: 'The alchemists’ flask', when: 'Middle Ages' },
  { name: 'Verdigris', hex: '#3e9886', way: 'fired', from: 'Copper plates over vinegar', place: 'Montpellier', when: 'Antiquity' },
  { name: 'Lead-tin yellow', hex: '#e6cb57', way: 'fired', from: 'Lead and tin, fired together', place: 'Bohemia and Venice', when: 'Middle Ages' },
  { name: 'Prussian blue', hex: '#1c3655', way: 'fired', from: 'Iron salts and potash', place: 'Berlin', when: '1706' },
  { name: 'Mauve', hex: '#8d4386', way: 'fired', from: 'Aniline, out of coal tar', place: 'London', when: '1856' },
];

// ---- colour maths: sRGB <-> linear <-> Lab, and Kubelka-Munk mixing per channel
export const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const rgbHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export function lab(c: number[]) {
  const [r, g, b] = c.map(lin);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, y = 0.2126 * r + 0.7152 * g + 0.0722 * b, z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
const ks = (r: number) => { r = Math.max(r, 0.002); return ((1 - r) ** 2) / (2 * r); };
const unks = (k: number) => 1 + k - Math.sqrt(k * k + 2 * k);
/** Mix pigments by parts, the way paint mixes (absorption adds), not the way light does. */
export function mix(parts: [Pigment, number][]) {
  const total = parts.reduce((s, [, n]) => s + n, 0);
  return [0, 1, 2].map((i) => gam(unks(parts.reduce((s, [p, n]) => s + ks(lin(hexRgb(p.hex)[i])) * n, 0) / total)));
}
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export interface Recipe { parts: [Pigment, number][]; rgb: number[]; de: number }
const RATIOS: [number, number][] = [[1, 1], [2, 1], [1, 2], [3, 1], [1, 3], [4, 1], [1, 4]];
/** The closest recipe of one, two or three pigments (the third always lead white or bone black). */
export function trace(target: number[]): Recipe {
  const t = lab(target); let best: Recipe | null = null;
  const consider = (parts: [Pigment, number][]) => {
    const rgb = mix(parts), de = dist(lab(rgb), t) + parts.length * 1.6; // a small price for every extra pigment
    if (!best || de < best.de) best = { parts, rgb, de };
  };
  const white = PIGMENTS.find((p) => p.name === 'Lead white')!, black = PIGMENTS.find((p) => p.name === 'Bone black')!;
  for (const a of PIGMENTS) consider([[a, 1]]);
  for (let i = 0; i < PIGMENTS.length; i++) for (let j = i + 1; j < PIGMENTS.length; j++) for (const [m, n] of RATIOS) consider([[PIGMENTS[i], m], [PIGMENTS[j], n]]);
  for (const a of PIGMENTS) for (const b of PIGMENTS) {
    if (a === b || a === white || b === white || a === black || b === black) continue;
    for (const extra of [white, black]) for (const [m, n] of [[1, 1], [2, 1], [1, 2]]) for (const w of [1, 2, 4]) consider([[a, m], [b, n], [extra, w]]);
  }
  return best!;
}
