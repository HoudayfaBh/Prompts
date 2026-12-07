// The NIB collection. Twelve pens in four families; the shelf keeps this order so a family tab can jump to its
// first pen. Every pen is built in code from these numbers (build.ts) and drawn by one shader (body.ts).

export type Family = 'Lacquer' | 'Celluloid' | 'Ebonite' | 'Metal';
export type Kind = 'urushi' | 'nashiji' | 'marble' | 'pearl' | 'stripe' | 'tortoise' | 'ripple' | 'guilloche' | 'pinstripe';
export type Trim = 'gold' | 'rose' | 'ruthenium' | 'rhodium';
export type Grade = 'EF' | 'F' | 'M' | 'B' | 'Stub' | 'Italic';

export interface Pen {
  key: string;
  name: string;
  family: Family;
  material: string;          // shown under the name
  line: string;              // one sentence for the pen's own page
  nib: Grade;
  twoTone: boolean;          // rhodium heart on the gold nib
  filler: string;
  price: number;
  ink: string;               // the matched ink, written on the card
  inkName: string;
  ground: string;            // the pen's own page colour
  len: number;               // capped length, mm
  r: number;                 // largest radius (cap lip), mm
  top: 'flat' | 'dome' | 'cone' | 'step';
  end: 'flat' | 'dome' | 'cone';
  taper: number;             // how much narrower the ends are than the middle
  facets: 0 | 6 | 8;
  clip: 'bar' | 'ball' | 'arrow';
  bands: 1 | 2 | 3;          // 3 = one wide engraved band
  endRing: boolean;
  section: 'black' | 'body' | 'metal';
  trim: Trim;
  kind: Kind;
  a: string; b: string; c: string;   // pattern colours, darkest last for most kinds
  pearl: string;             // colour of the shimmer
  seed: number;
}

export const PENS: Pen[] = [
  {
    key: 'ductus', name: 'Ductus', family: 'Lacquer', material: 'Oxblood urushi',
    line: 'Twelve coats of oxblood lacquer over black, rubbed back by hand until the red rises at every edge.',
    nib: 'M', twoTone: false, filler: 'Piston', price: 1180, ink: '#5c1622', inkName: 'Oxblood', ground: '#3a1a1f',
    len: 142, r: 7.2, top: 'flat', end: 'flat', taper: 0.06, facets: 0, clip: 'bar', bands: 2, endRing: false,
    section: 'black', trim: 'gold', kind: 'urushi', a: '#7a1a26', b: '#3c0c13', c: '#140607', pearl: '#ffb39a', seed: 1.3,
  },
  {
    key: 'vellum', name: 'Vellum', family: 'Lacquer', material: 'Ivory urushi',
    line: 'A pale lacquer the colour of old paper, for letters that are meant to be kept.',
    nib: 'F', twoTone: true, filler: 'Converter', price: 960, ink: '#5a3a22', inkName: 'Sepia', ground: '#3b2e23',
    len: 140, r: 6.8, top: 'dome', end: 'dome', taper: 0.1, facets: 0, clip: 'ball', bands: 1, endRing: false,
    section: 'body', trim: 'gold', kind: 'urushi', a: '#efe3c9', b: '#d9c7a3', c: '#b49a74', pearl: '#fff4dc', seed: 2.1,
  },
  {
    key: 'gloss', name: 'Gloss', family: 'Lacquer', material: 'Charcoal nashiji',
    line: 'Gold dust sifted between coats of charcoal lacquer, so the barrel catches light at every turn.',
    nib: 'B', twoTone: false, filler: 'Piston', price: 1450, ink: '#1f2738', inkName: 'Blue-black', ground: '#232a36',
    len: 146, r: 7.4, top: 'cone', end: 'cone', taper: 0.16, facets: 0, clip: 'ball', bands: 2, endRing: true,
    section: 'black', trim: 'gold', kind: 'nashiji', a: '#2a2726', b: '#151413', c: '#0b0a0a', pearl: '#ffd98a', seed: 3.7,
  },
  {
    key: 'rubric', name: 'Rubric', family: 'Celluloid', material: 'Burgundy marble celluloid',
    line: 'Cut from a block of burgundy and black celluloid; no two barrels carry the same swirl.',
    nib: 'Stub', twoTone: false, filler: 'Piston', price: 720, ink: '#6a1830', inkName: 'Burgundy', ground: '#341920',
    len: 141, r: 7.0, top: 'flat', end: 'flat', taper: 0.05, facets: 0, clip: 'arrow', bands: 1, endRing: true,
    section: 'black', trim: 'gold', kind: 'marble', a: '#8a1f33', b: '#4a0e1a', c: '#120708', pearl: '#ffc2b0', seed: 4.4,
  },
  {
    key: 'folio', name: 'Folio', family: 'Celluloid', material: 'Ivory pearl celluloid',
    line: 'Ivory celluloid with a champagne grain that moves as the pen turns in the hand.',
    nib: 'F', twoTone: true, filler: 'Converter', price: 640, ink: '#6a4a1f', inkName: 'Bronze', ground: '#4b3b27',
    len: 138, r: 6.6, top: 'dome', end: 'cone', taper: 0.12, facets: 0, clip: 'bar', bands: 2, endRing: false,
    section: 'black', trim: 'gold', kind: 'pearl', a: '#efe6d4', b: '#d8c49c', c: '#a88c5c', pearl: '#fff1cf', seed: 5.9,
  },
  {
    key: 'margin', name: 'Margin', family: 'Celluloid', material: 'Bottle-green stripe',
    line: 'Bottle-green stripes, every second one clear, so you can watch the ink level as you write.',
    nib: 'EF', twoTone: false, filler: 'Piston', price: 690, ink: '#1f3a2c', inkName: 'Forest', ground: '#1d2c25',
    len: 140, r: 6.9, top: 'flat', end: 'dome', taper: 0.08, facets: 0, clip: 'bar', bands: 1, endRing: false,
    section: 'black', trim: 'gold', kind: 'stripe', a: '#3f6b4f', b: '#163322', c: '#0a1510', pearl: '#d9ffd8', seed: 6.2,
  },
  {
    key: 'colophon', name: 'Colophon', family: 'Celluloid', material: 'Amber tortoiseshell',
    line: 'Amber and umber celluloid, turned slowly so the pattern runs the full length of the pen.',
    nib: 'Italic', twoTone: false, filler: 'Converter', price: 610, ink: '#4a2a17', inkName: 'Umber', ground: '#3a2517',
    len: 143, r: 7.1, top: 'dome', end: 'dome', taper: 0.09, facets: 0, clip: 'ball', bands: 2, endRing: true,
    section: 'body', trim: 'rose', kind: 'tortoise', a: '#c7802e', b: '#6a3412', c: '#1c0c05', pearl: '#ffd39a', seed: 7.5,
  },
  {
    key: 'ligature', name: 'Ligature', family: 'Celluloid', material: 'Smoke-blue pearl',
    line: 'Smoke-blue pearl with a stepped cap; the quietest pen we make.',
    nib: 'M', twoTone: true, filler: 'Converter', price: 580, ink: '#273546', inkName: 'Slate', ground: '#222b36',
    len: 137, r: 6.5, top: 'step', end: 'flat', taper: 0.04, facets: 0, clip: 'bar', bands: 1, endRing: false,
    section: 'black', trim: 'rhodium', kind: 'pearl', a: '#8b9bab', b: '#56677a', c: '#2b3644', pearl: '#e9f3ff', seed: 8.8,
  },
  {
    key: 'hairline', name: 'Hairline', family: 'Ebonite', material: 'Charcoal and burgundy ripple',
    line: 'Hand-turned ebonite, charcoal rippled with burgundy, warm in the hand from the first line.',
    nib: 'EF', twoTone: false, filler: 'Eyedropper', price: 540, ink: '#2a2a2e', inkName: 'Charcoal', ground: '#2b2425',
    len: 144, r: 7.3, top: 'flat', end: 'flat', taper: 0.03, facets: 8, clip: 'bar', bands: 1, endRing: true,
    section: 'body', trim: 'gold', kind: 'ripple', a: '#a33a46', b: '#2a2324', c: '#120f10', pearl: '#ffb0a0', seed: 9.1,
  },
  {
    key: 'swash', name: 'Swash', family: 'Ebonite', material: 'Olive woodgrain ebonite',
    line: 'Olive and black ripple ebonite, with a stub nib cut for broad, generous strokes.',
    nib: 'Stub', twoTone: false, filler: 'Eyedropper', price: 520, ink: '#3b3d22', inkName: 'Moss', ground: '#2c2c1d',
    len: 145, r: 7.5, top: 'dome', end: 'cone', taper: 0.13, facets: 0, clip: 'ball', bands: 2, endRing: false,
    section: 'body', trim: 'rose', kind: 'ripple', a: '#a8935a', b: '#2f2a1a', c: '#14120a', pearl: '#ffe8a8', seed: 10.6,
  },
  {
    key: 'serif', name: 'Serif', family: 'Metal', material: 'Champagne barleycorn',
    line: 'Solid brass, engine-turned in a barleycorn pattern and finished in champagne gold.',
    nib: 'F', twoTone: true, filler: 'Piston', price: 1320, ink: '#4a1c2a', inkName: 'Garnet', ground: '#33222a',
    len: 139, r: 6.7, top: 'flat', end: 'flat', taper: 0.02, facets: 0, clip: 'arrow', bands: 3, endRing: false,
    section: 'black', trim: 'gold', kind: 'guilloche', a: '#e3cf9f', b: '#b99a62', c: '#7a6238', pearl: '#ffffff', seed: 11.2,
  },
  {
    key: 'terminal', name: 'Terminal', family: 'Metal', material: 'Lined ruthenium',
    line: 'Six flat faces in dark ruthenium, lined by hand so it never slips between the fingers.',
    nib: 'M', twoTone: false, filler: 'Converter', price: 880, ink: '#1a1a20', inkName: 'Night', ground: '#262529',
    len: 141, r: 7.0, top: 'flat', end: 'flat', taper: 0.0, facets: 6, clip: 'bar', bands: 1, endRing: true,
    section: 'metal', trim: 'gold', kind: 'pinstripe', a: '#55535a', b: '#2e2d31', c: '#18171a', pearl: '#ffffff', seed: 12.4,
  },
];

export const FAMILIES: Family[] = ['Lacquer', 'Celluloid', 'Ebonite', 'Metal'];

export const TRIM: Record<Trim, { color: string; rough: number }> = {
  gold: { color: '#e4cd98', rough: 0.16 },        // champagne gold
  rose: { color: '#e9bfa3', rough: 0.16 },
  ruthenium: { color: '#5a5a60', rough: 0.2 },
  rhodium: { color: '#dfe1e4', rough: 0.12 },
};

export const euro = (n: number) => `€ ${n.toLocaleString('en-GB')}`;
