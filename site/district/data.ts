// DISTRICT, drop 01: five men, five corners of one district.

export const BLUE = '#1b3bff';
export const INK = '#0c0c0e';
export const BONE = '#efede6';
export const CONCRETE = '#a9aaa5';
export const HAZE = '#cdcec9';

export const hex = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

export type Piece = { name: string; note: string; price: number; side: 'l' | 'r' };
export type Look = {
  key: string;
  no: string;
  ku: string;          // the district as an address would write it
  name: string;        // the corner of the district he stands for
  mark: string;        // the word painted on his ground
  who: string;
  line: string;
  plate: string;       // the colour of his ground, and of the wall it becomes
  paint: string;       // the colour of the word on it
  text: 'light' | 'dark';
  side: 1 | -1;        // which side of the walk he stands on
  pieces: Piece[];
};

export const LOOKS: Look[] = [
  {
    key: 'ren', no: '01', ku: '一区', name: 'Underpass', mark: 'district', who: 'Ren', line: 'Never runs for the last train.',
    plate: BLUE, paint: BONE, text: 'light', side: 1,
    pieces: [
      { name: 'MA-0 Bomber', note: 'Padded matte nylon, dropped shoulder, rib trims', price: 340, side: 'l' },
      { name: 'Long Tee', note: 'Loopback cotton, 280 gsm, cut to hang past the hem', price: 85, side: 'r' },
      { name: 'Balloon Trouser', note: 'Wool twill, double pleat, cropped at the ankle', price: 260, side: 'r' },
      { name: 'Block Derby', note: 'Polished leather on a commando sole', price: 310, side: 'l' },
    ],
  },
  {
    key: 'malik', no: '02', ku: '二区', name: 'Rooftop', mark: 'rooftop', who: 'Malik', line: 'Takes the stairs two at a time.',
    plate: BONE, paint: BLUE, text: 'dark', side: -1,
    pieces: [
      { name: 'Gale Anorak', note: 'Crisp shell nylon, half zip, storm pocket', price: 295, side: 'r' },
      { name: 'Marl Hoodie', note: 'Brushed-back fleece, 480 gsm, double hood', price: 160, side: 'l' },
      { name: 'Parachute Pant', note: 'Dry nylon, darted knee, drawcord hem', price: 210, side: 'l' },
      { name: 'Slab Runner', note: 'Mesh and suede on a sculpted sole', price: 230, side: 'r' },
    ],
  },
  {
    key: 'arjun', no: '03', ku: '三区', name: 'Arcade', mark: 'arcade', who: 'Arjun', line: 'Knows a guy. Always knows a guy.',
    plate: INK, paint: BONE, text: 'light', side: 1,
    pieces: [
      { name: 'Chore Jacket', note: 'Unbleached canvas, three patch pockets', price: 245, side: 'l' },
      { name: 'Stripe Rugby', note: 'Heavy jersey, twill collar, rubber buttons', price: 150, side: 'r' },
      { name: 'Double-Knee Pant', note: 'Unbleached canvas, hammer loop, wide leg', price: 195, side: 'r' },
      { name: 'Lug Loafer', note: 'Box leather on a lug sole', price: 280, side: 'l' },
    ],
  },
  {
    key: 'finn', no: '04', ku: '四区', name: 'Depot', mark: 'depot', who: 'Finn', line: 'Sits wherever he likes.',
    plate: BLUE, paint: INK, text: 'light', side: -1,
    pieces: [
      { name: 'Long Overcoat', note: 'Brushed wool, dropped shoulder, cut to the floor', price: 480, side: 'r' },
      { name: 'Heavy Hoodie', note: 'Loopback cotton, 520 gsm, no drawcords', price: 165, side: 'l' },
      { name: 'Twill Wide Pant', note: 'Raw cotton twill, single pleat', price: 190, side: 'l' },
      { name: 'Court Low', note: 'Full-grain leather on a cupsole', price: 220, side: 'r' },
    ],
  },
  {
    key: 'teo', no: '05', ku: '五区', name: 'Canal', mark: 'canal', who: 'Téo', line: 'Late, and worth the wait.',
    plate: BONE, paint: INK, text: 'dark', side: 1,
    pieces: [
      { name: 'Keeper Jersey', note: 'Heavy mesh knit, panelled shoulder, rib cuffs', price: 130, side: 'r' },
      { name: 'Sling Bag', note: 'Ballistic nylon, two litres, worn across', price: 95, side: 'l' },
      { name: 'Baggy Denim', note: 'Washed black, 14 oz, stacks on the shoe', price: 220, side: 'l' },
      { name: 'Mesh Runner', note: 'Metallic mesh and suede, retro last', price: 210, side: 'r' },
    ],
  },
];
