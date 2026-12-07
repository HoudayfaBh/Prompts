// OFFPISTE FW26: the collection. Six boards and four pairs of skis, each with
// its own top-sheet artwork (generated, art/offpiste) and a code-made base.
import type { Outline } from './shapes';

export type Lane = 'park' | 'street' | 'pow' | 'pipe';

export interface Product {
  slug: string;
  name: string;
  type: string;        // what it is, in a few words
  lane: Lane;
  sizes: string;
  price: number;
  line: string;        // one or two sentences for the product view
  credit: string;      // artwork line
  ink: string;         // base colour
  print: string;       // base type colour
  band: 'check' | 'stripe' | 'dots' | 'zig' | 'flame' | 'bars' | 'grid' | 'wave';
  poster: string;      // the product view's paper colour
  posterInk: string;
  shape: Outline;
}

const board = (o: Partial<Outline>): Outline => ({
  kind: 'board', L: 1.54, nose: 0.296, waist: 0.25, tail: 0.296, noseCap: 0.115, tailCap: 0.115,
  noseP: 2.5, tailP: 2.5, kick: [0.045, 0.045], thick: 0.011, ...o,
});
const skis = (o: Partial<Outline>): Outline => ({
  kind: 'ski', L: 1.78, nose: 0.134, waist: 0.1, tail: 0.128, noseCap: 0.15, tailCap: 0.12,
  noseP: 2.1, tailP: 2.2, kick: [0.05, 0.04], thick: 0.016, gap: 0.028, ...o,
});

export const products: Product[] = [
  {
    slug: 'pigeon-control', name: 'Pigeon Control', type: 'Twin snowboard', lane: 'park', sizes: '150 / 154 / 158',
    price: 519, line: 'A soft true twin for rails, boxes and the long way home. Ride it switch, ride it sideways.',
    credit: 'Artwork 01, two-colour riso', ink: '#e2ff2e', print: '#111111', band: 'check',
    poster: '#6b2bff', posterInk: '#f1eee6', shape: board({}),
  },
  {
    slug: 'low-battery', name: 'Low Battery', type: 'Twin-tip skis', lane: 'street', sizes: '172 / 178 / 184',
    price: 579, line: 'Street skis with thick edges for ledges, stairs and handrails. Built to run on empty.',
    credit: 'Artwork 02, wildstyle', ink: '#6b2bff', print: '#f1eee6', band: 'zig',
    poster: '#e2ff2e', posterInk: '#111111', shape: skis({}),
  },
  {
    slug: 'deep-end', name: 'Deep End', type: 'Swallowtail powder board', lane: 'pow', sizes: '152 / 158',
    price: 589, line: 'A long pointed nose and a split tail. It floats where the pool would be.',
    credit: 'Artwork 03, pool plan', ink: '#ff5b1f', print: '#111111', band: 'wave',
    poster: '#2a1bff', posterInk: '#f1eee6',
    shape: board({ L: 1.58, nose: 0.31, waist: 0.255, tail: 0.276, noseCap: 0.2, tailCap: 0.05, noseP: 1.75, tailP: 4,
      waistAt: 0.58, swallow: { depth: 0.13, open: 0.17 }, kick: [0.07, 0.02] }),
  },
  {
    slug: 'stray', name: 'Stray', type: 'Park skis', lane: 'park', sizes: '158 / 164 / 170',
    price: 549, line: 'Short, light and quick to turn around. Follows anyone, belongs to no one.',
    credit: 'Artwork 04, linocut', ink: '#f1eee6', print: '#111111', band: 'dots',
    poster: '#ff5b1f', posterInk: '#111111', shape: skis({ L: 1.64, nose: 0.13, waist: 0.096, tail: 0.126 }),
  },
  {
    slug: 'signal', name: 'Signal', type: 'Jib board', lane: 'street', sizes: '135 / 139 / 143',
    price: 489, line: 'Short, wide and forgiving, for city snow and handrails. Turns up in the noise.',
    credit: 'Artwork 05, op-art', ink: '#111111', print: '#e2ff2e', band: 'grid',
    poster: '#f1eee6', posterInk: '#111111',
    shape: board({ L: 1.39, nose: 0.3, waist: 0.262, tail: 0.3, noseCap: 0.1, tailCap: 0.1, noseP: 2.8, tailP: 2.8, kick: [0.04, 0.04] }),
  },
  {
    slug: 'moth', name: 'Moth', type: 'Wide powder skis', lane: 'pow', sizes: '180 / 186 / 192',
    price: 629, line: 'Wide, light and pointed at the deep stuff. Drawn to the last lamp on the hill.',
    credit: 'Artwork 06, airbrush', ink: '#24133f', print: '#c9b6ff', band: 'flame',
    poster: '#ff8a1f', posterInk: '#111111',
    shape: skis({ L: 1.86, nose: 0.15, waist: 0.118, tail: 0.138, noseCap: 0.2, tailCap: 0.11, noseP: 1.9, kick: [0.07, 0.04] }),
  },
  {
    slug: 'night-bus', name: 'Night Bus', type: 'Directional twin', lane: 'park', sizes: '153 / 157 / 161',
    price: 539, line: 'Set back a touch for jumps, still happy riding backwards. Last one home, every time.',
    credit: 'Artwork 07, three-colour screenprint', ink: '#ff5b1f', print: '#111111', band: 'stripe',
    poster: '#111111', posterInk: '#ff8a1f',
    shape: board({ L: 1.57, nose: 0.3, waist: 0.252, tail: 0.292, noseCap: 0.13, tailCap: 0.105, waistAt: 0.46, kick: [0.05, 0.04] }),
  },
  {
    slug: 'xerox', name: 'Xerox', type: 'All-park skis', lane: 'street', sizes: '165 / 171 / 177',
    price: 559, line: 'One ski for the whole park, copied from the last one and changed a little.',
    credit: 'Artwork 08, photocopy collage', ink: '#d9d6cc', print: '#111111', band: 'bars',
    poster: '#ff3fa4', posterInk: '#111111', shape: skis({ L: 1.71 }),
  },
  {
    slug: 'heat-map', name: 'Heat Map', type: 'Pipe board', lane: 'pipe', sizes: '154 / 157 / 160',
    price: 569, line: 'Stiff, fast and snappy off the lip. Burns hottest at the top of the wall.',
    credit: 'Artwork 09, thermal', ink: '#2a1bff', print: '#ff9a1f', band: 'bars',
    poster: '#c9b6ff', posterInk: '#111111',
    shape: board({ L: 1.6, nose: 0.3, waist: 0.248, tail: 0.3, kick: [0.04, 0.04] }),
  },
  {
    slug: 'sticker-shock', name: 'Sticker Shock', type: 'Twin snowboard', lane: 'street', sizes: '147 / 151 / 155',
    price: 499, line: 'A playful all-rounder with a soft flex. Somebody stuck everything on it.',
    credit: 'Artwork 10, sticker bomb', ink: '#ff3fa4', print: '#111111', band: 'check',
    poster: '#e2ff2e', posterInk: '#111111', shape: board({ L: 1.51, nose: 0.292, waist: 0.247, tail: 0.292 }),
  },
];

export const lanes: { key: Lane | 'all'; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'park', label: 'Park' }, { key: 'street', label: 'Street' },
  { key: 'pow', label: 'Pow' }, { key: 'pipe', label: 'Pipe' },
];
