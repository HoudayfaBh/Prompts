// The work shown in the well, top to bottom. Every project is one of the
// studio's own sites, filmed and photographed by art/vertigo/capture.mjs.

export type Work = {
  slug: string;
  name: string;
  kind: string;
  year: string;
  /** one sentence, shown beside the screen */
  line: string;
  /** the paragraph on the project page */
  text: string;
  /** what the studio did */
  scope: string;
};

export const works: Work[] = [
  {
    slug: 'calea', name: 'Caléa', kind: 'Coastal residences', year: '2026',
    line: 'Twelve houses on a Pacific headland, sold by the light in each room.',
    text: 'Caléa needed to sell houses that were still drawings. We built the site as a slow walk from the pool to the bedroom, so the horizon stays in every frame and the floor plans only arrive once you already want to live there.',
    scope: 'Art direction, design, development',
  },
  {
    slug: 'chronos', name: 'Chronos', kind: 'Watchmaker', year: '2026',
    line: 'One mechanical second, taken apart piece by piece.',
    text: 'A watch with 131 parts and one person assembling each of them. The page pulls the movement apart along a single line as you scroll, and every part you stop on tells you who made it and how long it took.',
    scope: 'Concept, 3D, design, development',
  },
  {
    slug: 'sumi', name: 'Sumi', kind: 'Illustration studio', year: '2026',
    line: 'A studio’s whole practice, painted as one hanging scroll.',
    text: 'Sumi draws with ink, so the site is one painting unrolled from top to bottom. Brush strokes are grown in code, the dragon was painted by hand, and the last screen hangs the finished scroll in the alcove it was made for.',
    scope: 'Design, illustration direction, development',
  },
  {
    slug: 'pigment', name: 'Pigment', kind: 'A history of colour', year: '2026',
    line: 'Every colour was once something else: a stone, a root, a shell.',
    text: 'A museum of where paint comes from. One old painting is taken apart colour by colour, and each one is followed back to the mountain, the cave or the shoreline it was dug out of, until the picture is whole again.',
    scope: 'Concept, art direction, design, development',
  },
  {
    slug: 'offseason', name: 'Offseason', kind: 'Training wear', year: '2026',
    line: 'A sports label that prints its catalogue as a morning paper.',
    text: 'Offseason trains when the stands are empty, so we gave it a newspaper for the months nobody is watching. The type is cut for it, the photographs develop like a photo finish and every advert is a product you can buy.',
    scope: 'Identity, type, design, development',
  },
  {
    slug: 'terra', name: 'Terra', kind: 'Canyon retreat', year: '2025',
    line: 'A hotel cut into a canyon wall, entered through the rock.',
    text: 'Thirty-one rooms carved into sandstone. The site drops through the layers of the cliff to reach them, and the booking sits at the bottom, where the river is.',
    scope: 'Art direction, design, development',
  },
  {
    slug: 'underground', name: 'Underground', kind: 'Streetwear', year: '2026',
    line: 'A collection told as a manga, one platform below the street.',
    text: 'Clothes from below the street deserved a way down. Each drop is a chapter drawn in ink, the train arrives in perspective, and the garments are re-inked as the panels turn.',
    scope: 'Concept, illustration direction, design, development',
  },
  {
    slug: 'cartographia', name: 'Cartographia', kind: 'Map archive', year: '2025',
    line: 'An atlas of places that were drawn before they were found.',
    text: 'A collection of maps of places that were only ever guessed at. We set the whole archive inside one engraved chart and let the reader sail it, from the Doubtful Narrows to the Bay of Second Thoughts.',
    scope: 'Design, illustration, development',
  },
  {
    slug: 'aurel', name: 'Aurel', kind: 'Publishing house', year: '2026',
    line: 'A small press whose pages take flight before they are bound.',
    text: 'Aurel binds a handful of books a year. The site is a painted evening sky in which loose pages fly as a flock, and the flock lands as the book you have just been reading about.',
    scope: 'Art direction, design, development',
  },
  {
    slug: 'tideline', name: 'Tideline', kind: 'Coastal hotel', year: '2026',
    line: 'Seven rooms on a basalt headland, drawn in by the tide.',
    text: 'A hotel that keeps time by the sea. Photographs turn to line drawings and back along a moving waterline, and the seven rooms open one after another like the hours of a slow day.',
    scope: 'Design, photography direction, development',
  },
];

/** The rest of the studio's sites. Shuffled with the ten works' own pages, they make the small screens of the ribbon. */
export const archive = [
  'linea', 'prism', 'altitude', 'forma', 'below', 'uniform', 'navarro', 'vector', 'musashi', 'district',
  'aer', 'stride', 'verdant', 'otto', 'unknown', 'cove', 'hive', 'negative', 'other', 'vista',
  'abyss', 'architect', 'folio', 'monolith', 'ronin', 'singularity', 'unwritten', 'vault', 'clause', 'obsidian',
  'surface', 'afterhours',
];

/** Stills per featured work in its sheet (4 x 2). */
export const STILLS = 8;
export const TILE = { w: 512, h: 320 };
