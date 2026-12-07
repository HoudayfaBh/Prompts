// ELSEWHERE — the prints on the walls, and the shape of the building.
// All names, titles, prices and texts are placeholders.

export type Print = {
  id: string;
  title: string;
  artist: string;
  year: number;
  note: string;      // one-line description for the print view
  medium: string;
  price: number;     // EUR, smallest size
  aspect: number;    // width / height of the image
  img: string | null; // file in public/elsewhere, or null while the picture is still to be made
};

export const PRINTS: Print[] = [
  { id: 'door', title: 'The Door at Low Water', artist: 'Ilan Varga', year: 2026, aspect: 0.8, img: 'door', price: 240, medium: 'Giclée from the oil on linen, edition of 30',
    note: 'A limestone doorway standing alone in a flat sea at the blue hour. Through it, an afternoon somewhere else.' },
  { id: 'cloudfall', title: 'Cloudfall, Red Mesa', artist: 'Tomás Arenberg', year: 2025, aspect: 1.5, img: 'cloudfall', price: 280, medium: 'Giclée from the oil on linen, edition of 50',
    note: 'A slow cloud spilling off the edge of a mesa and filling the valley below like water.' },
  { id: 'stair', title: 'Staircase into Fog', artist: 'Jonah Pell', year: 2026, aspect: 0.8, img: 'stair', price: 220, medium: 'Giclée from the oil on canvas, edition of 30', note: 'A white stair rising out of a still lake and ending in the fog.' },
  { id: 'lighthouse', title: 'Lighthouse in the Wheat', artist: 'Otto Lindqvist', year: 2024, aspect: 1.5, img: 'lighthouse', price: 260, medium: 'Giclée from the oil on canvas, edition of 25', note: 'A lighthouse far inland, its beam turning over a field of wheat at dusk.' },
  { id: 'table', title: 'The Long Table', artist: 'Rafael Maré', year: 2025, aspect: 1.5, img: 'table', price: 300, medium: 'Giclée from the oil on linen, edition of 40', note: 'One table running across a frozen lake to the horizon.' },
  { id: 'boat', title: 'Boat on the Glacier', artist: 'Kenji Arora', year: 2026, aspect: 0.8, img: 'boat', price: 240, medium: 'Giclée from the oil on canvas, edition of 30', note: 'A red rowing boat resting high on blue ice, a long way from any water.' },
  { id: 'island', title: 'The Hanging Island', artist: 'Sami Halden', year: 2025, aspect: 0.8, img: 'island', price: 260, medium: 'Giclée from the gouache, edition of 50', note: 'A green island held above a canyon, its river falling away into the mist.' },
  { id: 'train', title: 'Night Train over the Clouds', artist: 'Luca Ferrand', year: 2024, aspect: 1.5, img: 'train', price: 320, medium: 'Giclée from the oil on canvas, edition of 20', note: 'A lit train crossing a viaduct above a sea of cloud.' },
  { id: 'tree', title: 'House for One Tree', artist: 'Emil Strand', year: 2026, aspect: 0.8, img: 'tree', price: 220, medium: 'Giclée from the oil on canvas, edition of 30', note: 'A small house on a dune, a whole tree growing up through its roof.' },
  { id: 'moon', title: 'Moonrise on the Dune Crest', artist: 'Haruki Bell', year: 2025, aspect: 1.5, img: 'moon', price: 280, medium: 'Giclée from the oil on linen, edition of 40', note: 'A moon too large for the sky, resting for a moment on the crest of a dune.' },
  { id: 'arches', title: 'Salt Arches', artist: 'Idris Kahn', year: 2024, aspect: 0.8, img: 'arches', price: 240, medium: 'Giclée from the oil on canvas, edition of 30', note: 'White arches of salt standing in a pink lake.' },
  { id: 'orchard', title: 'The Orchard in the Lake', artist: 'Mateo Sorel', year: 2026, aspect: 1.5, img: 'orchard', price: 260, medium: 'Giclée from the oil on canvas, edition of 25', note: 'Rows of fruit trees standing up to their knees in clear water.' },
  { id: 'uphill', title: 'River Running Uphill', artist: 'Felix Aube', year: 2025, aspect: 0.8, img: 'uphill', price: 300, medium: 'Giclée from the gouache, edition of 50', note: 'A river climbing a green hill in loops, as calm as if it were going down.' },
  { id: 'palms', title: 'Snow on the Palms', artist: 'Yusuf Dorn', year: 2024, aspect: 1.5, img: 'palms', price: 240, medium: 'Giclée from the oil on canvas, edition of 30', note: 'A quiet desert oasis under a fresh fall of snow.' },
  { id: 'observatory', title: 'Observatory in the Canyon', artist: 'Anders Molle', year: 2026, aspect: 0.8, img: 'observatory', price: 280, medium: 'Giclée from the oil on canvas, edition of 20', note: 'A white dome deep in a red canyon, its slit open to a strip of evening sky.' },
  { id: 'rain', title: 'Rain over One Field', artist: 'Pavel Iske', year: 2025, aspect: 1.5, img: 'rain', price: 220, medium: 'Giclée from the oil on linen, edition of 40', note: 'A single cloud raining on a single field, and sun everywhere else.' },
  { id: 'rooms', title: 'Rooms in the Dune', artist: 'Cyril Banes', year: 2024, aspect: 0.8, img: 'rooms', price: 260, medium: 'Giclée from the oil on canvas, edition of 30', note: 'A row of open doorways half buried in sand, each one lit from inside.' },
  { id: 'iceberg', title: 'Iceberg in the Desert', artist: 'Leo Marchetti', year: 2026, aspect: 1.5, img: 'iceberg', price: 320, medium: 'Giclée from the oil on canvas, edition of 20', note: 'A blue iceberg stranded among orange dunes, melting very slowly.' },
  { id: 'bridge', title: 'The Unfinished Bridge', artist: 'Arlo Wynn', year: 2025, aspect: 0.8, img: 'bridge', price: 240, medium: 'Giclée from the gouache, edition of 50', note: 'A stone bridge leaving the cliff and stopping in the air over the sea.' },
  { id: 'windows', title: 'Windows in the Sea Cliff', artist: 'Noam Esker', year: 2024, aspect: 1.5, img: 'windows', price: 280, medium: 'Giclée from the oil on canvas, edition of 25', note: 'Lit windows set into a dark sea cliff, far from any road.' },
];

/** Stand-ins until every picture exists: the made ones, in turn. */
export const imageOf = (i: number) => {
  const own = PRINTS[i].img;
  if (own) return own;
  const made = PRINTS.filter((p) => p.img).map((p) => p.img!);
  return made[i % made.length];
};
export const aspectOf = (i: number) => {
  if (PRINTS[i].img) return PRINTS[i].aspect;
  const id = imageOf(i);
  return PRINTS.find((p) => p.img === id)!.aspect;
};
