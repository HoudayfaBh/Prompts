import { AT } from './voyage';
/** Slips of text: what they say, when they come in and go out (in screens), and where they sit (0..1 of the screen). */
export interface Slip { a: number; b: number; x: number; y: number; w: number; t: string; drift?: number; id?: string; tall?: [number, number] }
export const SLIPS: Slip[] = [
  { a: 0.5, b: 1.75, x: 0.07, y: 0.6, w: 24, t: 'Begin by losing everything. Put the old names under the water, and wait until there is nothing left to steer by.', tall: [0.06, 0.72] },
  { a: 2.1, b: 3.25, x: 0.06, y: 0.24, w: 21, t: 'Before there is land on a map, there is a line. Hold to it and you will cross every meridian at the same angle.', tall: [0.06, 0.1] },
  { a: 3.1, b: 4.15, x: 0.7, y: 0.26, w: 18, t: 'Point anywhere. That is your course.', tall: [0.3, 0.14] },
  { a: 4.45, b: 5.45, x: 0.66, y: 0.2, w: 20, t: 'Now lean closer. A map is only the sea, seen from too far away.', tall: [0.2, 0.12] },
  { a: 5.6, b: 6.55, x: 0.08, y: 0.22, w: 16, t: 'Forty days, and nothing to draw.', tall: [0.08, 0.1] },
  { a: 6.75, b: 7.7, x: 0.64, y: 0.7, w: 21, t: 'Time was kept in sand, speed was counted in knots, and north was borrowed from a stone.', tall: [0.12, 0.78] },
  { a: 8.25, b: 9.35, x: 0.07, y: 0.3, w: 20, t: 'They let down a line, to find out what was holding them up.', tall: [0.06, 0.16] },
  { a: 10.05, b: 11.1, x: 0.07, y: 0.2, w: 22, t: 'Where the soundings ended, mapmakers drew a monster.', tall: [0.06, 0.12] },
  { a: AT.eye + 0.35, b: AT.eye + 1.0, x: 0.64, y: 0.72, w: 16, t: 'It was not always a guess.', tall: [0.3, 0.74] },
  { a: 12.75, b: 13.6, x: 0.08, y: 0.24, w: 19, t: 'In the corner of every chart, the north wind is drawn with his cheeks full.', tall: [0.06, 0.14] },
  { a: 13.5, b: 14.45, x: 0.16, y: 0.36, w: 15, t: 'He had left his corner.', tall: [0.06, 0.24] },
  { a: 14.95, b: 15.95, x: 0.64, y: 0.22, w: 20, t: 'Then the rain stopped where it was, and became the sky.', tall: [0.16, 0.13] },
  { a: 16.15, b: 17.35, x: 0.66, y: 0.62, w: 21, t: 'When one chart cannot be read, read the other. Bring the rule to the burning star.', tall: [0.1, 0.7] },
  { a: 18.35, b: 19.35, x: 0.64, y: 0.17, w: 18, t: 'On the sixty-first day, a line that was not the sea.', tall: [0.3, 0.1] },
  { a: 19.3, b: 20.3, x: 0.6, y: 0.74, w: 22, t: 'It was not on any sheet. Nobody aboard had a word for it.', tall: [0.36, 0.2] },
  { a: 20.95, b: AT.map - 0.2, x: 0.07, y: 0.8, w: 20, t: 'This is the blank. Press, and draw the coast you saw.', id: 'draw', drift: 0.02, tall: [0.06, 0.08] },
];
export const PLATES: [string, number][] = [['The old names', 0], ['The course', 3.05], ['The sea', 5.5], ['The sounding', 8.7], ['The margin', 11.6], ['The north wind', 13.7], ['The other chart', 16.4], ['Landfall', 19.2], ['The blank', 21.2], ['The chart', 24.4]];
export const FATHOMS: [string, number, number][] = [['20', 8.5, 0.62], ['60', 8.95, 0.22], ['110', 9.4, 0.6], ['240', 9.85, 0.16], ['no bottom', 10.2, 0.05]];
