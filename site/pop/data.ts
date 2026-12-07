// POP: the four flavours. Each has a background, one contrasting ink (the
// giant word, the UI, the buttons), a lighter "lip" for the creamy wipe edge,
// and seven floating ingredient pieces.
//
// Piece coordinates: x, y are fractions of the screen from its centre; w is in
// stage units (u = 1% of the stage height on a 16:10 screen, see main.ts).
// z: 'back' sits behind the popsicle, 'mid' in front of it, 'front' is a large
// out-of-focus piece close to the camera (pre-blurred image).

export type Piece = { img: number; x: number; y: number; w: number; rot: number; z: 'back' | 'mid' | 'front' };
export type Flavour = {
  key: string; name: string; bg: string; ink: string; lip: string;
  price: string; note: string; pieces: Piece[];
};

export const flavours: Flavour[] = [
  {
    key: 'pistachio', name: 'Pistachio', bg: '#cdd6a2', ink: '#5a2142', lip: '#e6ebcd',
    price: '€4.50', note: 'Sicilian pistachio gelato, dipped in white chocolate and rolled in crushed nuts.',
    pieces: [
      { img: 3, x: -0.229, y: -0.31, w: 13, rot: -30, z: 'back' },
      { img: 6, x: 0.198, y: -0.317, w: 16.5, rot: 40, z: 'back' },
      { img: 1, x: 0.226, y: 0.183, w: 19, rot: 20, z: 'mid' },
      { img: 5, x: -0.212, y: 0.189, w: 16.5, rot: -12, z: 'mid' },
      { img: 2, x: 0.337, y: -0.105, w: 12, rot: -50, z: 'mid' },
      { img: 4, x: -0.361, y: 0.17, w: 31, rot: 25, z: 'front' },
      { img: 1, x: 0.405, y: -0.27, w: 24, rot: -70, z: 'front' },
    ],
  },
  {
    key: 'strawberry', name: 'Strawberry', bg: '#f5c3c8', ink: '#245f35', lip: '#fbe3e5',
    price: '€4.20', note: 'Whole strawberries frozen in sorbet, on a thin layer of vanilla yoghurt.',
    pieces: [
      { img: 5, x: -0.205, y: -0.3, w: 12, rot: -15, z: 'back' },
      { img: 4, x: 0.19, y: -0.29, w: 12.5, rot: 30, z: 'back' },
      { img: 3, x: 0.25, y: 0.16, w: 16, rot: 18, z: 'mid' },
      { img: 2, x: -0.24, y: 0.15, w: 16, rot: -20, z: 'mid' },
      { img: 6, x: 0.355, y: -0.08, w: 12, rot: 60, z: 'mid' },
      { img: 1, x: -0.385, y: 0.22, w: 27, rot: 15, z: 'front' },
      { img: 3, x: 0.41, y: -0.27, w: 21, rot: -30, z: 'front' },
    ],
  },
  {
    key: 'mango', name: 'Mango', bg: '#ffd47e', ink: '#2a3ea6', lip: '#ffeac0',
    price: '€4.20', note: 'Alphonso mango sorbet rippled with coconut cream, in a thin coconut shell.',
    pieces: [
      { img: 3, x: -0.212, y: -0.295, w: 9.5, rot: 15, z: 'back' },
      { img: 6, x: 0.2, y: -0.3, w: 16, rot: -35, z: 'back' },
      { img: 2, x: 0.245, y: 0.17, w: 18, rot: 12, z: 'mid' },
      { img: 4, x: -0.235, y: 0.18, w: 19, rot: -25, z: 'mid' },
      { img: 5, x: 0.35, y: -0.1, w: 10, rot: 40, z: 'mid' },
      { img: 1, x: -0.38, y: 0.22, w: 29, rot: -20, z: 'front' },
      { img: 3, x: 0.405, y: -0.27, w: 17, rot: 25, z: 'front' },
    ],
  },
  {
    key: 'chocolate', name: 'Chocolate', bg: '#bcd5ec', ink: '#4b2a20', lip: '#e0ecf7',
    price: '€4.50', note: 'Dark chocolate gelato in a snappy dark shell with cocoa nibs and roasted hazelnuts.',
    pieces: [
      { img: 4, x: -0.2, y: -0.3, w: 10, rot: 30, z: 'back' },
      { img: 6, x: 0.2, y: -0.29, w: 14, rot: -10, z: 'back' },
      { img: 3, x: 0.255, y: 0.165, w: 21, rot: -25, z: 'mid' },
      { img: 1, x: -0.235, y: 0.17, w: 18, rot: 15, z: 'mid' },
      { img: 5, x: 0.345, y: -0.1, w: 9, rot: 0, z: 'mid' },
      { img: 2, x: -0.38, y: 0.235, w: 25, rot: 20, z: 'front' },
      { img: 1, x: 0.405, y: -0.265, w: 22, rot: -40, z: 'front' },
    ],
  },
];
