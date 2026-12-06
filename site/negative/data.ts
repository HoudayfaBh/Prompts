export type Photo = {
  key: string;
  title: string;
  by: string;
  where: string;
  year: number;
  note: string;
  tech: string;
  ar: number;   // width / height of the picture
};

// The twelve prints, in the order they hang.
export const PHOTOS: Photo[] = [
  {
    key: 'tide', title: 'Low Tide', by: 'Idris Benali', where: 'Oualidia', year: 1978, ar: 1.5059,
    note: 'He went out every morning before the water turned, and for a week Benali followed twenty paces behind. This is the one frame where the sky and the sand agree.',
    tech: '35mm, Tri-X pushed one stop. Printed by the photographer in 1994.',
  },
  {
    key: 'stair', title: 'Stairwell, Block C', by: 'Tomás Arroyo', where: 'Porto', year: 1969, ar: 1,
    note: 'Arroyo lay on the ground floor for most of an afternoon, waiting for the caretaker to switch on the landing bulb. He did, at ten past five.',
    tech: '6×6, one second at f/11, the camera flat on its back.',
  },
  {
    key: 'watch', title: 'The Watchmaker', by: 'Henrik Dahl', where: 'Bergen', year: 1974, ar: 0.8,
    note: 'Dahl made four sheets that day. In the other three the watchmaker is looking at the camera; in this one he has forgotten it.',
    tech: '4×5 sheet film, window light, half a second.',
  },
  {
    key: 'road', title: 'Salt Road', by: 'Yusuf Karim', where: 'Chott el Djerid', year: 1983, ar: 1.5059,
    note: 'The truck in the distance had passed him twenty minutes earlier. Karim kept the frame for the cloud, which was gone by the next one.',
    tech: '35mm with a yellow filter, at noon.',
  },
  {
    key: 'sheet', title: 'Washing Day', by: 'Nikos Vlachos', where: 'Chania', year: 1972, ar: 0.6641,
    note: 'Taken from the street on the way to buy bread. Vlachos printed it darker every year, until the sheets were the only light left in it.',
    tech: '35mm. This print was made in 1988.',
  },
  {
    key: 'horse', title: 'White Horse', by: 'Sean Brannagh', where: 'Connemara', year: 1981, ar: 1.5059,
    note: 'The last frame of the roll, at dusk, two stops under. The negative is nearly clear; everything you can see took an afternoon in the darkroom to hold.',
    tech: '35mm, pushed two stops, 1/15 hand-held.',
  },
  {
    key: 'bake', title: 'Night Bakery', by: 'Luca Ferrante', where: 'Palermo', year: 1976, ar: 0.8,
    note: 'Ferrante photographed the same bakery for eleven years and never once the baker’s face. “The bread is made by the hands,” he wrote on the back of this print.',
    tech: '4×5, one bare bulb, the flour still in the air.',
  },
  {
    key: 'pier', title: 'No Horizon', by: 'Kenji Mori', where: 'Hokkaido', year: 1988, ar: 1,
    note: 'A four-minute exposure. The gull stayed for all of it, which is why it is sharp and the sea is not.',
    tech: '6×6 on a tripod, four minutes at f/22.',
  },
  {
    key: 'cross', title: 'Crossing', by: 'Emil Kovář', where: 'Brno', year: 1971, ar: 0.6641,
    note: 'From the window of a borrowed room on the third floor. Kovář waited two mornings for someone to ride through the long shadows instead of around them.',
    tech: '35mm, a 90mm lens, a quarter past seven.',
  },
  {
    key: 'bird', title: 'The Pigeon Keeper', by: 'Karim Haddad', where: 'Tunis', year: 1979, ar: 1.5059,
    note: 'He lets them out at first light and calls them home with a whistle. Haddad stood too close on purpose, so the nearest wings would not hold still.',
    tech: '35mm, a 28mm lens, 1/60.',
  },
  {
    key: 'train', title: 'Window Seat', by: 'Marek Zielinski', where: 'Kraków to Gdańsk', year: 1986, ar: 0.6641,
    note: 'Nine hours on the same train. Zielinski never learned the man’s name, only that he read the whole paper twice.',
    tech: '35mm, focused on the rain.',
  },
  {
    key: 'olive', title: 'The Old Tree', by: 'Rafael Montes', where: 'Jaén', year: 1991, ar: 0.8,
    note: 'The family who keep the grove say it was old when their great-grandfather was a boy. Montes carried the big camera up the terraces at noon, for the hardest light.',
    tech: '4×5, f/45, a quarter of a second.',
  },
];

export const N = PHOTOS.length;

// ---------------------------------------------------------------- the walk, in metres
// Film hangs seventeen times life size: 35mm is 0.6 m wide.
export const MM = 0.017;
export const Z0 = 8;            // where you stand on arrival
export const Z_BURN = -62;      // the last film is behind you; the light takes the frame
export const Z_BOX = -80;       // the lightbox
export const GAP = 9;           // one step of the gallery
export const Z_DARK = -90;      // u = -1
export const U_END = N - 1 + 1.35;

// Scroll, in screens.
export const S_TRAVEL = 4.3;
export const S_BURN = 0.42;
export const S_STEP = 0.72;
export const S_TOTAL = S_TRAVEL + S_BURN + (U_END + 2) * S_STEP;
export const stationAt = (k: number) => S_TRAVEL + S_BURN + (k + 2) * S_STEP;   // scroll (screens) at which print k is in front of you

export const LINES = {
  one: ['Every photograph here', 'began in reverse.'],
  two: ['Bright where it was dark.', 'Dark where it was bright.'],
  three: ['Until light goes', 'through it once more.'],
  prints: ['Twelve photographs,', 'hung in the dark to dry.'],
  last: ['Kept on film.', 'Printed by hand.'],
};
