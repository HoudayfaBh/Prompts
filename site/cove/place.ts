// The place: every standpoint of the tour, what can be pointed at from it, and the films that join them.
// Positions are in picture coordinates (0–1 across, 0–1 down), so they hold on any screen.

export type Id = 'cove' | 'lane' | 'house' | 'living' | 'kitchen';

/** The particulars of a side of the cove, or of a house: one figure, a name, three facts and one step on. */
export interface Card {
  eyebrow: string;
  title: string;
  figure: string;
  caption?: string;
  name: string;
  /** one dot for each home: how many are still open, out of how many */
  dots?: [number, number];
  status?: string;
  facts: [string, string][];
  price?: string;
  action: string;
}

export interface Spot {
  id: string;
  /** where the marker touches the picture */
  x: number; y: number;
  /** side: a part of the headland; number: a house number; tag: a named house; way: a way on, indoors */
  kind: 'side' | 'number' | 'tag' | 'way';
  label: string;
  note?: string;
  /** where a click leads; none for a marker that only names something */
  to?: Id;
  /** the part of the picture that counts as this spot: an outline, in picture coordinates */
  zone?: [number, number][];
  card?: Card;
  /** which way the name opens from the marker */
  side?: 'left' | 'right';
  /** the film from here really flies to this spot, so it plays whole; other spots hand over to it part-way */
  whole?: boolean;
}

export interface Stand {
  id: Id;
  parent?: Id;
  /** file name of the still, without extension */
  still: string;
  /** centre of interest, kept in view when the screen is narrower than the picture */
  focus: [number, number];
  /** the same, for a screen held upright, which sees only a slice of the picture */
  narrow?: [number, number];
  /** a standpoint the tour passes through without stopping */
  pass?: boolean;
  headline?: { kicker: string; title: string };
  card?: Card;
  /** the one obvious step on, as a button under the picture: a walk somewhere, the card, or a letter.
   *  `narrow`: only on an upright screen, where the marker for it may be out of the slice in view */
  step?: { label: string; to?: Id; href?: string; narrow?: boolean };
  /** where the card's action leads */
  enter?: Id;
  /** small print in the corner: where you are standing */
  where?: string;
  /** show which house this is, beside the way back */
  chip?: boolean;
  spots: Spot[];
}

const side = (name: string, open: number, total: number, beds: string, outlook: string): Card => ({
  eyebrow: name, title: 'Choose your side', figure: String(open).padStart(2, '0'), caption: 'homes left on this side', name,
  dots: [open, total], facts: [['Bedrooms', beds], ['Outlook', outlook], ['Price', 'On request']], action: 'Go down to the lane',
});

const list: Stand[] = [
  {
    id: 'cove', still: 'cove', focus: [0.5, 0.53],
    headline: { kicker: 'Cove Head', title: 'Pick your side' },
    card: {
      eyebrow: 'All sides', title: 'Choose your side', figure: '13', caption: 'homes around one beach', name: 'Cove Head',
      dots: [4, 13], facts: [['Sides', '3'], ['Bedrooms', '3–5'], ['Price', 'On request']], action: 'Pick a side on the picture',
    },
    spots: [
      {
        id: 'west', kind: 'side', to: 'lane', x: 0.105, y: 0.378, label: 'West Rocks', card: side('West Rocks', 1, 4, '3–4', 'Sunset · Mainland'),
        zone: [[0.015, 0.53], [0.05, 0.47], [0.12, 0.4], [0.2, 0.365], [0.27, 0.355], [0.3, 0.38], [0.3, 0.42], [0.27, 0.455], [0.262, 0.5], [0.28, 0.545], [0.3, 0.6], [0.295, 0.65], [0.27, 0.7], [0.19, 0.73], [0.1, 0.715], [0.05, 0.66], [0.02, 0.59]],
      },
      {
        id: 'beach', kind: 'side', to: 'lane', x: 0.44, y: 0.4, label: 'Beach Row', card: side('Beach Row', 1, 4, '3–4', 'Beach · Cove'),
        zone: [[0.3, 0.47], [0.315, 0.42], [0.32, 0.37], [0.36, 0.345], [0.43, 0.34], [0.5, 0.35], [0.565, 0.35], [0.585, 0.38], [0.58, 0.43], [0.555, 0.46], [0.57, 0.5], [0.552, 0.555], [0.555, 0.6], [0.535, 0.66], [0.44, 0.675], [0.34, 0.665], [0.31, 0.62], [0.295, 0.55]],
      },
      {
        id: 'east', kind: 'side', to: 'lane', x: 0.8, y: 0.555, side: 'right', whole: true, label: 'East Point', card: side('East Point', 2, 5, '4–5', 'Sunrise · Islet'),
        zone: [[0.585, 0.43], [0.6, 0.39], [0.66, 0.375], [0.72, 0.365], [0.8, 0.375], [0.84, 0.41], [0.9, 0.45], [0.95, 0.5], [0.96, 0.58], [0.945, 0.66], [0.92, 0.74], [0.88, 0.8], [0.8, 0.85], [0.68, 0.845], [0.6, 0.8], [0.555, 0.72], [0.565, 0.64], [0.572, 0.56], [0.58, 0.5]],
      },
    ],
  },
  {
    id: 'lane', parent: 'cove', still: 'lane', focus: [0.56, 0.5], narrow: [0.69, 0.5],
    step: { label: 'Walk to No. 9', to: 'house' },
    where: 'Cove Head · The lane',
    spots: [
      {
        id: 'no9', kind: 'number', to: 'house', x: 0.742, y: 0.398, label: '9', note: 'Open to view',
        zone: [[0.61, 0.47], [0.612, 0.41], [0.65, 0.385], [0.652, 0.35], [0.855, 0.29], [0.86, 0.255], [0.955, 0.245], [0.958, 0.4], [0.955, 0.585], [0.86, 0.59], [0.65, 0.572], [0.612, 0.56]],
      },
      // the neighbours cannot be entered, and say why, so that their numbers do not read as buttons that are broken
      { id: 'no7', kind: 'number', x: 0.165, y: 0.425, label: '7', note: 'Reserved' },
      { id: 'no11', kind: 'number', x: 0.372, y: 0.535, label: '11', note: 'Sold' },
    ],
  },
  {
    id: 'house', parent: 'lane', still: 'house', focus: [0.62, 0.5],
    step: { label: 'View No. 9' },
    enter: 'living',
    where: 'East Point · No. 9',
    card: {
      eyebrow: 'East Point · Cove Head', title: 'Choose your house', figure: '9', name: 'The long house · Type B',
      status: '2 left on this side', facts: [['Bedrooms', '4'], ['Internal', '248 m²'], ['Outlook', 'Cove · Islet']], price: 'On request', action: 'Step inside',
    },
    spots: [
      { id: 'tag', kind: 'tag', x: 0.56, y: 0.33, label: 'No. 9', note: 'Open to view' },
      // the open door itself: a click on it walks in
      {
        id: 'door', kind: 'way', to: 'living', x: 0.868, y: 0.44, side: 'left', label: 'Step inside',
        zone: [[0.795, 0.4], [0.935, 0.4], [0.935, 0.69], [0.795, 0.69]],
      },
    ],
  },
  // Indoors, each picture is the last frame of the walk that leads to it (art/cove: vid1.sh, last.py, derive.py),
  // so nothing has to be bent to arrive on it: one unbroken walk from the lawn to the table, another on to the kitchen.
  {
    id: 'living', parent: 'house', still: 'n-living', focus: [0.5, 0.5], narrow: [0.58, 0.5], chip: true,
    where: 'No. 9 · Ground floor',
    step: { label: 'See the kitchen', to: 'kitchen', narrow: true },
    spots: [
      // the kitchen is round the end of the concrete wall, where the long counter runs on out of sight
      {
        id: 'kitchen', kind: 'way', to: 'kitchen', x: 0.925, y: 0.47, side: 'left', label: 'See the kitchen',
        zone: [[0.69, 0.4], [0.857, 0.37], [0.857, 0.1], [1, 0.08], [1, 0.92], [0.857, 0.9], [0.857, 0.82], [0.69, 0.75]],
      },
    ],
  },
  {
    id: 'kitchen', parent: 'living', still: 'n-kitchen', focus: [0.5, 0.5], narrow: [0.45, 0.5], chip: true,
    where: 'No. 9 · The kitchen',
    step: { label: 'Arrange a visit', href: 'mailto:visit@covehead.example?subject=No.%209%2C%20East%20Point' },
    spots: [
      // the dining table, still in the corner of the eye: a click on it walks back
      {
        id: 'living', kind: 'way', to: 'living', x: 0.115, y: 0.77, side: 'right', label: 'The living room',
        zone: [[0, 0.24], [0.07, 0.24], [0.07, 0.6], [0.24, 0.68], [0.24, 1], [0, 1]],
      },
    ],
  },
];

export const stands = Object.fromEntries(list.map((s) => [s.id, s])) as Record<Id, Stand>;

/** The house every indoor standpoint belongs to, as shown beside the way back. */
export const chip = { name: 'No. 9 · East Point', facts: '4 bed · 248 m² · On request' };

/** Films, named after the journey, each with a twin `<file>-back`: the same journey returned.
 *  `cut` is how far into the film a journey joins it when it did not really start where the film does. */
export const films: Record<string, { file: string; seconds: number; cut?: number }> = {
  'cove>lane': { file: 'cove-lane', seconds: 3.4, cut: 0.4 },
  'lane>house': { file: 'lane-house', seconds: 3.0 },
  'house>living': { file: 'n-house-living', seconds: 5.8 },
  'living>kitchen': { file: 'n-living-kitchen', seconds: 3.4 },
};

/** The standpoints between two, in order, not counting the first: up to what they share, then down. */
export const route = (from: Id, to: Id): Id[] => {
  const up = (id: Id) => { const a: Id[] = [id]; while (stands[a[a.length - 1]].parent) a.push(stands[a[a.length - 1]].parent!); return a; };
  const a = up(from), b = up(to);
  const meet = a.find((id) => b.includes(id))!;
  return [...a.slice(1, a.indexOf(meet) + 1), ...b.slice(0, b.indexOf(meet)).reverse()];
};

/** The standpoint one step back, skipping any the tour only passes through. */
export const back = (id: Id): Id | null => {
  let at = stands[id].parent ?? null;
  while (at && stands[at].pass) at = stands[at].parent ?? null;
  return at;
};
