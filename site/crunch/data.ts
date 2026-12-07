// The five flavours. Colours: `wrap`/`type`/`band`/`bandInk`/`lid` print the can;
// `bg`/`ink` colour the page while the flavour is chosen.
export interface Bit { file: string; label: string; size: number }
export interface Flavour {
  id: string; name: string; short: string; no: string;
  wrap: string; type: string; band: string; bandInk: string; lid: string;
  bg: string; ink: string;
  pops: string[];             // popcorn cut-outs
  bits: Bit[];                // ingredient cut-outs
  inside: [string, number][]; // ingredient lines, and the bit they light (-1 = popcorn)
  line: string;
}

const range = (id: string, ns: number[]) => ns.map((n) => `${id}${n}`);

export const flavours: Flavour[] = [
  {
    id: 'caramel', name: 'Salted Caramel', short: 'Caramel', no: '01',
    wrap: '#c9561b', type: '#ffe9cf', band: '#3a170a', bandInk: '#ffe9cf', lid: '#3a170a',
    bg: '#e57b31', ink: '#fff0dc',
    pops: range('caramel', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    bits: [{ file: 'caramel12', label: 'caramel', size: 0.62 }, { file: 'caramel13', label: 'caramel', size: 0.55 }, { file: 'caramel14', label: 'salt', size: 0.42 }],
    inside: [['Mushroom kernels', -1], ['Butter caramel', 0], ['Flaky sea salt', 2], ['Vanilla bean', -1], ['Coconut oil', -1]],
    line: 'Butter caramel cooked slowly to amber, cracked over warm popcorn and finished with flaky sea salt.',
  },
  {
    id: 'choc', name: 'Dark Chocolate', short: 'Chocolate', no: '02',
    wrap: '#3b1d15', type: '#f7a8c4', band: '#f7a8c4', bandInk: '#3b1d15', lid: '#f7a8c4',
    bg: '#2a140e', ink: '#f7a8c4',
    pops: range('choc', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    bits: [{ file: 'choc12', label: 'chocolate', size: 0.5 }, { file: 'choc13', label: 'chocolate', size: 0.52 }, { file: 'choc14', label: 'nibs', size: 0.42 }],
    inside: [['Mushroom kernels', -1], ['70% dark chocolate', 0], ['Cocoa nibs', 2], ['Raw cane sugar', -1], ['Coconut oil', -1]],
    line: 'Half-dipped in 70% dark chocolate, drizzled twice and crowned with roasted cocoa nibs.',
  },
  {
    id: 'cinn', name: 'Cinnamon', short: 'Cinnamon', no: '03',
    wrap: '#f4c7b6', type: '#8f2b15', band: '#8f2b15', bandInk: '#f4c7b6', lid: '#8f2b15',
    bg: '#f8d8cb', ink: '#8f2b15',
    pops: range('cinn', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    bits: [{ file: 'cinn12', label: 'cinnamon', size: 0.72 }, { file: 'cinn13', label: 'sugar', size: 0.5 }],
    inside: [['Mushroom kernels', -1], ['Ceylon cinnamon', 0], ['Raw cane sugar', 1], ['Butter', -1], ['Coconut oil', -1]],
    line: 'A thin crackling shell of Ceylon cinnamon and raw cane sugar, like the crust of a warm bun.',
  },
  {
    id: 'lime', name: 'Chili Lime', short: 'Chili Lime', no: '04',
    wrap: '#c9f03d', type: '#e2261c', band: '#e2261c', bandInk: '#c9f03d', lid: '#e2261c',
    bg: '#e2261c', ink: '#d4f55a',
    pops: range('lime', [1, 2, 3, 4, 5, 6, 7, 8, 10, 13]),
    bits: [{ file: 'lime9', label: 'lime', size: 0.6 }, { file: 'lime11', label: 'chili', size: 0.66 }, { file: 'lime12', label: 'flakes', size: 0.44 }],
    inside: [['Mushroom kernels', -1], ['Fresh lime zest', 0], ['Red chili', 1], ['Chili flakes, sea salt', 2], ['Sunflower oil', -1]],
    line: 'Red chili, fresh lime zest and sea salt. Bright, hot, and gone far too fast.',
  },
  {
    id: 'ched', name: 'Cheddar', short: 'Cheddar', no: '05',
    wrap: '#ffc21c', type: '#2b2079', band: '#2b2079', bandInk: '#ffc21c', lid: '#2b2079',
    bg: '#2b2079', ink: '#ffc21c',
    pops: range('ched', [1, 2, 3, 4, 5, 6, 7, 8]),
    bits: [{ file: 'ched10', label: 'cheddar', size: 0.56 }, { file: 'ched12', label: 'curl', size: 0.46 }, { file: 'ched11', label: 'curl', size: 0.44 }],
    inside: [['Mushroom kernels', -1], ['Aged halal cheddar', 0], ['Cultured butter', -1], ['Sea salt', 1], ['Coconut oil', -1]],
    line: 'Aged halal-certified cheddar, ground into a coating that stays on your fingers.',
  },
];

// Before anything is chosen.
export const HOUSE = { bg: '#f2e6cf', ink: '#2a130b' };
export const PRICE = 6;
