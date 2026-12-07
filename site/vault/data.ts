// What is kept in the vault, in the order the cases stand along the way.

export type Piece = {
  key: string;
  name: string;
  what: string;      // material, place, date
  note: string;      // two sentences at most
  h: number;         // height it is shown at in its case, metres
};

export const ALL: Piece[] = [
  { key: 'jar', name: 'Moon Jar', what: 'White porcelain. Korea, eighteenth century', note: 'Two thrown bowls joined at the waist and fired once, so it was never quite round. The seam still shows where the halves met.', h: 0.73 },
  { key: 'camera', name: 'The Unnamed Rangefinder', what: 'Raw brass. Wetzlar, 1954', note: 'The body a workshop made before the factory said no. Never painted, never numbered, and it has taken eleven photographs.', h: 0.42 },
  { key: 'bismuth', name: 'Stair Crystal', what: 'Bismuth. Grown 1987', note: 'Grown in a crucible in one afternoon. The steps are the crystal’s own, and the colour is a film of oxide thinner than light.', h: 0.59 },
  { key: 'glass', name: 'Bottle, Sea Green', what: 'Mouth-blown glass. Murano, 1958', note: 'One gather of glass, blown and stoppered by the same hand. The colour is deepest where the glass is thickest, at the foot.', h: 0.85 },
  { key: 'bowl', name: 'The Mended Bowl', what: 'Stoneware, lacquer and gold. Kyoto, repaired 1790', note: 'It broke in five pieces and came back with gold in the joins. It is kept for the break.', h: 0.40 },
  { key: 'iron', name: 'Iron, Etched', what: 'Meteoric iron. Found in Namibia, cut 1968', note: 'A slice from an iron that fell before anyone wrote anything down. Acid brings out the lattice inside it, which no furnace can make.', h: 0.59 },
  { key: 'radio', name: 'Cherry Catalin', what: 'Cast phenolic resin. New York, 1946', note: 'Cast, not moulded, then polished by hand for a week. Most of its kind crazed or faded; this one kept its red.', h: 0.47 },
  { key: 'form', name: 'Form III', what: 'Polished bronze. Milan, 1962', note: 'Cast once, and the mould was broken the same day. It was polished until the room became part of it.', h: 0.92 },
  { key: 'ammonite', name: 'Opened Ammonite', what: 'Fossil shell, calcite and nacre. Alberta, cut 1994', note: 'Sawn through the middle and polished, so its chambers show. Some filled with crystal, some with stone, and the shell kept its colour.', h: 0.59 },
  { key: 'calibre', name: 'Calibre 9', what: 'German silver and blued steel. Glashütte, 1921', note: 'A watch movement that never received its case. It has run since the day it was finished and has never told anyone the time.', h: 0.50 },
  { key: 'ewer', name: 'Inlaid Ewer', what: 'Bronze inlaid with silver and copper. Khorasan, twelfth century', note: 'Cast, then cut and filled with silver and copper wire, line by line. The stars on its body are drawn without a single break.', h: 0.83 },
  { key: 'streamliner', name: 'Streamliner', what: 'Hand-beaten aluminium. Stuttgart, 1937', note: 'The wind-tunnel model of a car that was never built. One sheet, one hammer, no seams.', h: 0.35 },
];
export const NN = ALL.length;

// ---------------------------------------------------------------- the way through, in metres along the path
export const RP = 34;               // the path curves to the right round a centre this far away
export const HALF = 3.6;            // from the middle of the path to either wall
export const CEIL = 4.8;
export const S0 = 3.2;              // the first case
export const SP = 3.4;              // from one case to the next, sides taking turns
export const U_CASE = 2.55;         // how far a case stands from the middle of the path
export const sAt = (k: number) => S0 + k * SP;
export const sideOf = (k: number) => (k % 2 === 0 ? -1 : 1);   // first on the left
export const S_END = sAt(NN - 1) + 7.5; // the far wall

// the walk, in screens of scroll
export const REST = 4.4;            // the walker rests with a case this far ahead
export const S_PER = 0.55;          // screens from one case to the next
export const W_FROM = sAt(0) - REST - 1.2, W_TO = sAt(NN - 1) - 1.6;
export const S_WALK = ((W_TO - W_FROM) / SP) * S_PER;
export const S_TOTAL = S_WALK + 1.1;
/** The scroll (screens) at which case k is at its resting place ahead of the walker. */
export const walkAt = (k: number) => ((sAt(k) - REST - W_FROM) / SP) * S_PER;

export const pad = (n: number) => String(n).padStart(2, '0');
