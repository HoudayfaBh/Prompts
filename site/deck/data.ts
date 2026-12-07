// DECK: the twelve boards of the artist series. Each one has a quiet top (stained
// veneer, a printed pattern band at the nose, its name on a cream label) and a
// loud bottom (the artist's graphic). `top` is the stain, and also the colour of
// the room the board opens into.

export type Series = 'Ink' | 'Paint' | 'Print' | 'Type';
export type Pattern = 'checker' | 'stripes' | 'stars' | 'dots' | 'zigzag' | 'leaves' | 'waves' | 'hazard' | 'rings';

export interface Deck {
  id: string;          // art file name
  name: string;
  series: Series;
  medium: string;
  artist: string;
  line: string;
  width: string;       // the size picked by default
  price: number;
  top: string;         // stain colour, and the room colour
  ink: string;         // text and pattern colour on that stain
  pattern: Pattern;
  plies: string[];     // the edge, bottom ply first
}

const COBALT = '#1f3fd6', YELLOW = '#f4b400', BLACK = '#15130f', VERMILION = '#e2452a', MAPLE = '#dcc092', GREEN = '#1d6a47';
export const CREAM = '#efe6d3';
export const INK = '#15130f';

const plies = (c: string) => [MAPLE, c, MAPLE, MAPLE, c, MAPLE, MAPLE];

export const decks: Deck[] = [
  { id: 'match', name: 'Strike Anywhere', series: 'Ink', medium: 'Linocut', artist: 'Teo Marsh', line: 'Carved by hand, printed in three inks. For people who start things.', width: '8.25', price: 78, top: COBALT, ink: CREAM, pattern: 'checker', plies: plies(YELLOW) },
  { id: 'gull', name: 'The Gull', series: 'Ink', medium: 'Brush ink', artist: 'Ade Okafor', line: 'One brush, one breath, one stolen fry.', width: '8.0', price: 74, top: YELLOW, ink: INK, pattern: 'stripes', plies: plies(COBALT) },
  { id: 'moth', name: 'After Dark', series: 'Ink', medium: 'Etching', artist: 'Felix Brandt', line: 'Etched line by line for everyone who comes alive at night.', width: '8.5', price: 82, top: BLACK, ink: YELLOW, pattern: 'stars', plies: plies(YELLOW) },
  { id: 'sundog', name: 'Sundown Dog', series: 'Paint', medium: 'Gouache', artist: 'Rui Santos', line: 'Painted in one afternoon, on a roof that wasn’t ours.', width: '8.25', price: 78, top: VERMILION, ink: CREAM, pattern: 'dots', plies: plies(COBALT) },
  { id: 'nightbus', name: 'Night 24', series: 'Paint', medium: 'Gouache', artist: 'Jonah Pike', line: 'Last bus home, board under the arm.', width: '8.0', price: 76, top: MAPLE, ink: INK, pattern: 'zigzag', plies: plies(BLACK) },
  { id: 'garden', name: 'Concrete Garden', series: 'Paint', medium: 'Gouache', artist: 'Samir Haddad', line: 'What grows back when the bowl is left alone.', width: '8.5', price: 80, top: GREEN, ink: CREAM, pattern: 'leaves', plies: plies(YELLOW) },
  { id: 'flood', name: 'Flood', series: 'Print', medium: 'Woodcut screenprint', artist: 'Lars Ekholm', line: 'Three inks and a wave that doesn’t ask.', width: '8.25', price: 78, top: COBALT, ink: CREAM, pattern: 'waves', plies: plies(CREAM) },
  { id: 'keepoff', name: 'Keep Off', series: 'Print', medium: 'Screenprint', artist: 'Dario Russo', line: 'We read the sign. Then we read it again.', width: '8.0', price: 74, top: YELLOW, ink: INK, pattern: 'hazard', plies: plies(BLACK) },
  { id: 'snail', name: 'Slow Post', series: 'Print', medium: 'Risograph', artist: 'Milo Grant', line: 'Two inks, one snail. Arrives when it arrives.', width: '8.25', price: 76, top: MAPLE, ink: COBALT, pattern: 'dots', plies: plies(COBALT) },
  { id: 'nocomply', name: 'No Comply', series: 'Type', medium: 'Screenprint', artist: 'Kai Brenner', line: 'Eight letters, two inks, zero permission.', width: '8.5', price: 78, top: YELLOW, ink: COBALT, pattern: 'checker', plies: plies(COBALT) },
  { id: 'chrome', name: 'Chrome', series: 'Type', medium: 'Airbrush', artist: 'Vic Moreno', line: 'Airbrushed loud. Our own name, melted.', width: '8.25', price: 84, top: VERMILION, ink: YELLOW, pattern: 'zigzag', plies: plies(YELLOW) },
  { id: 'static', name: 'Static', series: 'Type', medium: 'Op-art print', artist: 'Pim de Groot', line: 'Stare long enough and it starts to roll.', width: '8.0', price: 76, top: BLACK, ink: CREAM, pattern: 'rings', plies: plies(CREAM) },
];

export const SERIES: Series[] = ['Ink', 'Paint', 'Print', 'Type'];
export const WIDTHS = ['8.0', '8.25', '8.5'];
