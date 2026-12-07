// HEAT°: five sauces, one bottle. Colours are sRGB hex.
// ground: the page behind the bottle; dark: the same world after dark (the shake step);
// sauce: what is in the glass; paper/ink/spot: the label; wax: the dipped cap.

export type Sauce = {
  id: string;
  name: [string, string];       // two lines on the label and in the hero
  heat: number;                 // 1..5 degrees
  ground: string;
  type: string;                 // display type on the ground
  dark: string;
  sauce: string;
  paper: string;
  ink: string;
  spot: string;
  wax: string;
  note: string;                 // one line in the hero
  ingredients: string;          // printed on the back label
  art: string;                  // linocut on the label (public/heat/lino-*.png)
  bits: string[];               // floating cut-outs (public/heat/cut-*.png)
  drips: number;                // seed for the wax drips
};

export const SAUCES: Sauce[] = [
  {
    id: 'jalapeno-lime', name: ['Jalapeño', 'Lime'], heat: 1,
    ground: '#b9b2ff', type: '#241c6b', dark: '#2b2378', sauce: '#74c232',
    paper: '#d9ff4f', ink: '#241c6b', spot: '#b9b2ff', wax: '#241c6b',
    note: 'Green, sharp and bright. The one you put on everything.',
    ingredients: 'Green jalapeño, lime juice, cane vinegar, cilantro, garlic, sea salt.',
    art: 'lino-jalapeno', bits: ['cut-jalapeno', 'cut-lime'], drips: 3,
  },
  {
    id: 'roasted-garlic', name: ['Roasted Garlic', 'Chili'], heat: 2,
    ground: '#8fe3c9', type: '#b8281a', dark: '#0d4a3d', sauce: '#c6331d',
    paper: '#fff1d6', ink: '#c6331d', spot: '#8fe3c9', wax: '#c6331d',
    note: 'Slow-roasted garlic, fresno chili. Warm before it is hot.',
    ingredients: 'Fresno chili, roasted garlic, apple cider vinegar, olive oil, sea salt.',
    art: 'lino-garlic', bits: ['cut-garlic', 'cut-fresno'], drips: 11,
  },
  {
    id: 'mango-habanero', name: ['Mango', 'Habanero'], heat: 3,
    ground: '#ff74b1', type: '#4a0830', dark: '#5c0c36', sauce: '#ffad14',
    paper: '#ffd43b', ink: '#c40058', spot: '#fff6dc', wax: '#2a0a24',
    note: 'Sunny, fruity, a little sneaky. Heat arrives on the second bite.',
    ingredients: 'Ripe mango, orange habanero, cane vinegar, carrot, lime juice, sea salt.',
    art: 'lino-mango', bits: ['cut-mango', 'cut-habanero'], drips: 7,
  },
  {
    id: 'smoky-chipotle', name: ['Smoky', 'Chipotle'], heat: 4,
    ground: '#3d5cff', type: '#ff8a4a', dark: '#0c1352', sauce: '#6b2313',
    paper: '#ff7a3a', ink: '#12163d', spot: '#ffd9c2', wax: '#12163d',
    note: 'Jalapeños smoked over oak until they turn to leather.',
    ingredients: 'Chipotle chili, fire-roasted tomato, cane vinegar, brown sugar, cumin, sea salt.',
    art: 'lino-chipotle', bits: ['cut-chipotle', 'cut-tomato'], drips: 19,
  },
  {
    id: 'hibiscus-scorpion', name: ['Hibiscus', 'Scorpion'], heat: 5,
    ground: '#d6ff3d', type: '#7a0a3c', dark: '#1f2a00', sauce: '#9a0d48',
    paper: '#1b1117', ink: '#d6ff3d', spot: '#9a0d48', wax: '#d6ff3d',
    note: 'Floral, then very, very loud. Proceed one drop at a time.',
    ingredients: 'Trinidad scorpion chili, dried hibiscus, red bell pepper, cane vinegar, sea salt.',
    art: 'lino-hibiscus', bits: ['cut-hibiscus', 'cut-scorpion'], drips: 5,
  },
];

export const PRICE = 9;          // one bottle
export const FLIGHT_PRICE = 22;  // three bottles
export const INK = '#15111b';    // the flight section, after dark

export const flightName = (total: number) =>
  total <= 5 ? 'Easy does it' : total <= 8 ? 'A little sweat' : total <= 11 ? 'Brave' : total <= 13 ? 'Reckless' : 'Absolutely not';
