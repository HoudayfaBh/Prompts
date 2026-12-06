// UNIFORM, Autumn–Winter: five looks, four pieces each.
// `cm` is the real size of what the flat photograph shows (its height, or its width when `wide`),
// so the pieces of a look lie next to each other at one scale.

export type Piece = {
  key: string;        // file name part: p_<man>_<key>.webp
  name: string;
  cloth: string;      // one plain line: what it is made of
  price: number;
  cm: number;
  wide?: boolean;     // cm measures the width (shoes)
  col: 0 | 1 | 2;     // column of the lay-out: outer piece, worn-under piece and shoes, trousers
};

export type Look = {
  man: string;        // file name part: m_<man>.webp
  name: string;
  line: string;
  stature: number;    // how tall his picture is against a standing man's (seated: less)
  pieces: [Piece, Piece, Piece, Piece];   // in the order of the mask channels: red, green, blue, white
};

export const looks: Look[] = [
  {
    man: 'coat', name: 'The Car Coat', stature: 1,
    line: 'Double-faced wool, cut long and worn open from October to March.',
    pieces: [
      { key: 'coat', name: 'Car coat', cloth: 'Double-faced wool and cashmere, charcoal', price: 980, cm: 118, col: 0 },
      { key: 'knit', name: 'Crew neck', cloth: 'Fine merino, ecru', price: 240, cm: 68, col: 1 },
      { key: 'trs', name: 'Pleated trouser', cloth: 'Wool twill, olive', price: 360, cm: 106, col: 2 },
      { key: 'shoe', name: 'Derby', cloth: 'Calf leather, black', price: 420, cm: 46, wide: true, col: 1 },
    ],
  },
  {
    man: 'shirt', name: 'The Overshirt', stature: 0.9,
    line: 'Heavier than a shirt, lighter than a jacket. Most days it is both.',
    pieces: [
      { key: 'shirt', name: 'Overshirt', cloth: 'Brushed cotton, olive', price: 290, cm: 78, col: 0 },
      { key: 'tee', name: 'Heavy tee', cloth: 'Cotton jersey, 280 g, ivory', price: 95, cm: 72, col: 1 },
      { key: 'trs', name: 'Wide trouser', cloth: 'Wool flannel, charcoal', price: 340, cm: 106, col: 2 },
      { key: 'shoe', name: 'Low sneaker', cloth: 'Full-grain leather, off-white', price: 310, cm: 46, wide: true, col: 1 },
    ],
  },
  {
    man: 'knit', name: 'The Fisherman Knit', stature: 0.99,
    line: 'One thick sweater, a trouser a shade deeper, and nothing else to decide.',
    pieces: [
      { key: 'knit', name: 'Fisherman knit', cloth: 'Lambswool rib, ivory', price: 380, cm: 72, col: 0 },
      { key: 'trs', name: 'Pleated trouser', cloth: 'Wool, ecru', price: 360, cm: 106, col: 2 },
      { key: 'shoe', name: 'Penny loafer', cloth: 'Suede, dark brown', price: 390, cm: 46, wide: true, col: 1 },
      { key: 'bag', name: 'Tote', cloth: 'Canvas and bridle leather, charcoal', price: 260, cm: 64, col: 1 },
    ],
  },
  {
    man: 'suit', name: 'The Soft Suit', stature: 0.98,
    line: 'No canvas, no padding, no tie. A suit that walks like a cardigan.',
    pieces: [
      { key: 'jkt', name: 'Soft jacket', cloth: 'Unlined wool, bark', price: 720, cm: 78, col: 0 },
      { key: 'trs', name: 'Suit trouser', cloth: 'Wool, bark', price: 380, cm: 106, col: 2 },
      { key: 'polo', name: 'Knitted polo', cloth: 'Fine-gauge cotton, ivory', price: 260, cm: 68, col: 1 },
      { key: 'shoe', name: 'Loafer', cloth: 'Calf leather, black', price: 410, cm: 46, wide: true, col: 1 },
    ],
  },
  {
    man: 'chore', name: 'The Chore Jacket', stature: 1,
    line: 'Three pockets, unbleached canvas, better every year you keep it.',
    pieces: [
      { key: 'jkt', name: 'Chore jacket', cloth: 'Cotton canvas, ecru', price: 340, cm: 72, col: 0 },
      { key: 'roll', name: 'Roll neck', cloth: 'Merino, charcoal', price: 270, cm: 70, col: 1 },
      { key: 'trs', name: 'Fatigue trouser', cloth: 'Cotton twill, olive', price: 280, cm: 104, col: 2 },
      { key: 'shoe', name: 'Lace boot', cloth: 'Suede, dark brown', price: 460, cm: 48, wide: true, col: 1 },
    ],
  },
];

export const euro = (n: number) => `€${n.toLocaleString('en-GB')}`;
export const two = (n: number) => String(n).padStart(2, '0');
