// The collection: four kits, each made for one height.

export type Piece = { name: string; kind: string; cloth: string; notes: [string, string, string]; price: number; side: 'l' | 'r'; lens: string };
export type Look = {
  key: 'treeline' | 'ridge' | 'glacier' | 'summit';
  name: string; metres: string; line: string;
  ground: string;      // the colour that takes the screen
  tone: string;        // the figures behind him, a step off the ground
  fg: string;          // type on that ground
  mark: string;        // outlines and leaders
  pieces: [Piece, Piece, Piece, Piece];
};

export const PAPER = '#ebe6da';
export const INK = '#161917';
export const ORANGE = '#ff5a17';

export const LOOKS: Look[] = [
  {
    key: 'treeline', name: 'Treeline', metres: '1240', line: 'Fast and light, under the last trees.',
    ground: '#1f3d2e', tone: '#27493a', fg: PAPER, mark: ORANGE,
    pieces: [
      { name: 'Drift Anorak', kind: 'Wind shell', cloth: '12-denier ripstop, 58 g', notes: ['Packs into its own pouch pocket', 'Half zip vents to the sternum', 'Drawcord hem, one-hand cord lock'], price: 240, side: 'l', lens: 'Ripstop grid' },
      { name: 'Vector Sling', kind: '4 L pack', cloth: 'Laminated sailcloth', notes: ['Diamond-grid laminate sheds rain', 'Rides on the chest or the back', 'Two welded zip compartments'], price: 130, side: 'r', lens: 'Sailcloth laminate' },
      { name: 'Contour Pant', kind: 'Trail trouser', cloth: 'Four-way stretch nylon', notes: ['Darted knees, gusseted seat', 'Cord-cinched hems clear the shoe', 'Dries on the walk out'], price: 210, side: 'l', lens: 'Knee dart' },
      { name: 'Scree Runner', kind: 'Trail shoe', cloth: 'Engineered mesh, 5 mm lugs', notes: ['Welded overlays, no stitched seams', 'Rock plate under the forefoot', 'Signal outsole in sticky rubber'], price: 190, side: 'r', lens: 'Outsole lugs' },
    ],
  },
  {
    key: 'ridge', name: 'Ridge', metres: '2680', line: 'For the hour the weather turns.',
    ground: '#a3a7a0', tone: '#979b94', fg: INK, mark: INK,
    pieces: [
      { name: 'Strata Shell', kind: 'Hard shell', cloth: 'Three-layer ripstop, 20K', notes: ['Every seam taped at 13 mm', 'Helmet hood with a laminated brim', 'Chest pockets clear a harness'], price: 620, side: 'l', lens: 'Beading at 20K' },
      { name: 'Lattice Fleece', kind: 'Mid layer', cloth: 'Grid fleece, 182 g', notes: ['Channels move heat and moisture', 'Flat seams under pack straps', 'Half zip, collar to the chin'], price: 160, side: 'r', lens: 'Grid pile' },
      { name: 'Traverse Pant', kind: 'Softshell trouser', cloth: 'Double-weave softshell', notes: ['Articulated knee darts', 'Thigh pocket sits below a harness', 'Water beads, wind stays out'], price: 260, side: 'r', lens: 'Twill face' },
      { name: 'Cairn Mid', kind: 'Approach boot', cloth: 'Suede, full rubber rand', notes: ['Climbing zone at the toe', 'Rand wraps heel to toe', 'Built to be resoled'], price: 280, side: 'l', lens: 'Suede and rand' },
    ],
  },
  {
    key: 'glacier', name: 'Glacier', metres: '3870', line: 'Warmth you can stand still in.',
    ground: '#222624', tone: '#2b302d', fg: PAPER, mark: ORANGE,
    pieces: [
      { name: 'Cornice Down', kind: 'Down jacket', cloth: '800-fill down, 10-denier shell', notes: ['Box-wall baffles, no cold seams', 'Collar zips over the chin', 'Stuffs into its left pocket'], price: 540, side: 'l', lens: 'Down through the shell' },
      { name: 'Signal Beanie', kind: 'Merino knit', cloth: '18.5 micron merino', notes: ['Double cuff over the ears', 'Fits under a helmet', 'Seen from the next ridge'], price: 60, side: 'r', lens: 'Merino rib' },
      { name: 'Moraine Pant', kind: 'Shell trouser', cloth: 'Three-layer, full side zips', notes: ['On and off over boots', 'Kick patches at the ankle', 'Waist sits high under a pack'], price: 420, side: 'r', lens: 'Sealed zip' },
      { name: 'Sérac Boot', kind: 'Alpine boot', cloth: 'Insulated, zip gaiter', notes: ['Gaiter seals out spindrift', 'Crampon welts front and back', 'Rigid sole edges on ice'], price: 480, side: 'l', lens: 'Gaiter loop' },
    ],
  },
  {
    key: 'summit', name: 'Summit', metres: '4810', line: 'The last thousand metres.',
    ground: '#ff5a17', tone: '#f24f0e', fg: INK, mark: INK,
    pieces: [
      { name: 'Apex Parka', kind: 'Expedition shell', cloth: 'Three-layer, 80-denier', notes: ['Storm hood over a helmet', 'Bellows pockets take mitts', 'Two-way zip for the belay'], price: 780, side: 'l', lens: 'Rime on the shell' },
      { name: 'Core Liner', kind: 'Insulated layer', cloth: 'Channel quilt, 100 g fill', notes: ['Stays warm when damp', 'Alone or under the Apex', 'Low collar layers flat'], price: 290, side: 'r', lens: 'Channel quilt' },
      { name: 'Bivouac Pant', kind: 'Insulated trouser', cloth: 'Brushed softshell', notes: ['Reinforced knees and seat', 'Brushed inner face', 'Cut to move under a harness'], price: 340, side: 'r', lens: 'Knee panel' },
      { name: 'Aiguille Boot', kind: 'Double boot', cloth: 'Insulated, removable liner', notes: ['Strap locks the heel', 'Liner dries overnight', 'Signal laces, mitt-sized loops'], price: 620, side: 'l', lens: 'Strap and buckle' },
    ],
  },
];

export const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
