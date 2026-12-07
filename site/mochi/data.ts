// MOCHI: five daifuku, each with its own ground, ink and accent.
// Every filling is halal: no gelatine, no alcohol or mirin, colour from the fruit or root itself.
export type Flavour = {
  key: 'strawberry' | 'matcha' | 'mango' | 'sesame' | 'imo';
  name: string;      // English
  word: string;      // the big romaji word that tears with the mochi
  jp: string;
  ground: string;    // page colour
  ink: string;       // big word + text
  accent: string;    // Japanese name, stamp
  line: string;
  inside: string;
};

export const FLAVOURS: Flavour[] = [
  {
    key: 'strawberry', name: 'Strawberry', word: 'ICHIGO', jp: 'いちご',
    ground: '#d6213a', ink: '#ffd6cf', accent: '#12512f',
    line: 'One whole strawberry, folded into white bean paste and rice dough kneaded the same morning.',
    inside: 'Strawberry · white bean · rice',
  },
  {
    key: 'matcha', name: 'Matcha', word: 'MATCHA', jp: '抹茶',
    ground: '#cdbdf5', ink: '#173a2a', accent: '#2f6b2a',
    line: 'Stone-ground matcha cream at the heart, a ring of smooth red bean, and more matcha dusted over the skin.',
    inside: 'Matcha cream · red bean · rice',
  },
  {
    key: 'mango', name: 'Mango', word: 'MANGO', jp: 'マンゴー',
    ground: '#f4a31b', ink: '#1d2bc4', accent: '#fff3d6',
    line: 'Ripe mango cut that morning, set in fresh cream and wrapped in dough coloured with its own purée.',
    inside: 'Mango · fresh cream · rice',
  },
  {
    key: 'sesame', name: 'Black sesame', word: 'GOMA', jp: '黒ごま',
    ground: '#1b1918', ink: '#ede5d3', accent: '#e0472b',
    line: 'Black sesame, toasted and ground until it shines. Soft enough to run when you bite.',
    inside: 'Black sesame · sesame cream · rice',
  },
  {
    key: 'imo', name: 'Purple sweet potato', word: 'IMO', jp: '紫いも',
    ground: '#5b2f95', ink: '#ff8a3d', accent: '#f6d9c2',
    line: 'Purple sweet potato, roasted slowly and pressed smooth, with one caramelised cube in the middle.',
    inside: 'Purple sweet potato · rice',
  },
];

export const PRICE = '¥480';
export const BOX_PRICE = '¥2,400';

// the opening board and the two closing pages
export const BOARD = { ground: '#1f2bc0', powder: '#f3efe6', dough: '#c9ccec', ink: '#f3efe6' };
export const HAND = { ground: '#1a2347', ink: '#f3ebdd', accent: '#f0532f' };
export const BOX = { ground: '#f1e9dc', ink: '#1f2bc0', accent: '#d6213a', lid: '#24309a' };

export const STRIKES = [
  'Glutinous rice, soaked overnight and steamed.',
  'Pounded while it is still hot, until it turns elastic.',
  'Wrapped around the filling by hand, within the hour.',
  'No gelatine, no alcohol. Colour from fruit and roots. Halal, every one.',
];
