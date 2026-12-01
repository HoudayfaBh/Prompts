export type Line = 'saltimbanco' | 'limonaia' | 'aragosta' | 'lepre' | 'falena';

export type Collection = {
  id: Line; name: string; creature: string; pigment: string; text: string;
  color: string; ground: string; ink: string;
};

export const collections: Collection[] = [
  { id: 'saltimbanco', name: 'Saltimbanco', creature: 'The acrobat', pigment: 'Cobalt', color: '#1b2a86', ground: '#dde4f4', ink: '#14205e',
    text: 'Harlequin lozenges that tighten towards the middle. Set it down and it still looks as if it is turning.' },
  { id: 'limonaia', name: 'Limonaia', creature: 'The lemon house', pigment: 'Antimony', color: '#f2b90c', ground: '#fbeaa4', ink: '#1a2466',
    text: 'Naples yellow laid on with a wide brush, and the lemons left white. The colour is five hundred years old.' },
  { id: 'aragosta', name: 'Aragosta', creature: 'The lobster', pigment: 'Iron', color: '#c8200c', ground: '#f7d3c7', ink: '#6d0d05',
    text: 'One lobster, curled along the rim until its claws meet its tail. The middle is kept clear for yours.' },
  { id: 'lepre', name: 'Lepre', creature: 'The hares', pigment: 'Copper', color: '#1f6b3a', ground: '#d2e6cd', ink: '#0f3a1f',
    text: 'Three hares share three ears. Count them again. Copper green, deeper wherever the glaze has pooled.' },
  { id: 'falena', name: 'Falena', creature: 'The moth', pigment: 'Manganese', color: '#34122f', ground: '#dfd0e8', ink: '#34122f',
    text: 'A moth under sixteen moons, for the meals that start late. The gold is real, and fired on last.' },
];
export const line = (id: Line) => collections.find((c) => c.id === id)!;

export const sizes = [
  { id: 'side', name: 'Side', cm: 21, price: 48 },
  { id: 'dinner', name: 'Dinner', cm: 27, price: 64 },
  { id: 'serving', name: 'Serving', cm: 32, price: 92 },
];

export type Kind = 'plates' | 'bowls' | 'serving' | 'drinking' | 'objects';
export const kinds: [Kind, string][] = [['plates', 'Plates'], ['bowls', 'Bowls'], ['serving', 'Serving'], ['drinking', 'Drinking'], ['objects', 'Objects']];
export type Piece = { id: string; line: Line; kind: Kind; name: string; price: number; img: string; size: string; text: string; plate?: boolean };

const item = (id: string, kind: Kind, name: string, price: number, size: string, text: string): Piece =>
  ({ id, line: id.split('-')[0] as Line, kind, name, price, size, text, img: `item-${id}.webp` });
const plate = (c: Collection): Piece =>
  ({ id: `${c.id}-plate`, line: c.id, kind: 'plates', name: `${c.name} plate`, price: 64, size: '27 cm', text: c.text, img: `disc-${c.id}.webp`, plate: true });

export const pieces: Piece[] = [
  plate(collections[0]),
  item('limonaia-jug', 'drinking', 'Water jug', 118, '1.4 l', 'A full belly and a lip pinched by hand, so it pours without dripping. The lemons were painted last, going round.'),
  item('aragosta-dish', 'serving', 'Butter dish', 86, '21 × 11 cm', 'The lobster on the lid is modelled, not moulded, and makes a better handle than any knob.'),
  item('lepre-bowl', 'bowls', 'Cabbage bowl', 72, '18 cm', 'Pressed leaf by leaf. Three hares run round the inside, and you meet them when the salad is finished.'),
  item('falena-vase', 'objects', 'Moon vase', 164, '24 cm', 'Thrown in two halves and joined at the middle. The seam is under the moth, if you want to look for it.'),
  plate(collections[1]),
  item('saltimbanco-pot', 'drinking', 'Coffee pot', 142, '0.8 l', 'The lozenges grow as the body widens, so every one of them was measured by eye.'),
  item('aragosta-bowl', 'bowls', 'Salad bowl', 128, '28 cm', 'Deep enough to toss in without losing any. The lobster goes all the way round the outside.'),
  plate(collections[4]),
  item('lepre-tureen', 'serving', 'Tureen', 248, '3 l', 'For soup, or for hiding things. The hare on the lid keeps its ears down so that it stacks.'),
  item('limonaia-jar', 'objects', 'Sugar jar', 64, '0.3 l', 'Half a lemon for a lid. People will lift it to check.'),
  item('saltimbanco-cup', 'drinking', 'Espresso cup', 46, '70 ml', 'A small cup with a red handle, on a saucer that does most of the performing.'),
  plate(collections[2]),
  item('falena-tea', 'drinking', 'Tea bowl', 52, '180 ml', 'Dark outside, lilac inside. The moth at the bottom turns up with the last mouthful.'),
  item('limonaia-platter', 'serving', 'Long platter', 136, '42 cm', 'Made for one large fish, or a great many small things.'),
  item('lepre-egg', 'objects', 'Egg cup', 34, '9 cm', 'Three hares, running after the same breakfast.'),
  item('saltimbanco-bowl', 'bowls', 'Pasta bowl', 68, '24 cm', 'The red disc is right at the bottom. Finishing is the point.'),
  item('aragosta-pitcher', 'drinking', 'Tall pitcher', 124, '1.1 l', 'One claw, painted in a single standing from foot to lip.'),
  plate(collections[3]),
  item('falena-candle', 'objects', 'Candlestick', 78, '16 cm', 'A wide dish for the drips and a stem of small moons.'),
];

/** What the plates have held: the words that radiate from the plate. */
export const dishes = `cold pears,the last slice,lentils on a Sunday,burnt toast,a whole fish,figs,nothing yet,someone else’s chips,bread and salt,olives,soft eggs,yesterday’s roast,anchovies,peaches in wine,an apology,ravioli in broth,blood orange,late supper,radishes,crumbs,the good ham,artichokes,tomatoes with salt,birthday cake,clams,half a lemon,rice with butter,your keys,walnuts,beans on toast,grilled sardines,fennel,a bad omelette,a better omelette,melon,polenta,the fish’s head,cherries,stones from the cherries,pecorino,honey,leftovers,fried sage,a proposal,white peaches,chicory,mussels,the first asparagus,potatoes,a letter,cold chicken,capers,ricotta,plums,soup for two,a candle end,grapes,pasta with nothing,almonds,bitter leaves,chestnuts,marmalade,bread again,mulberries,gnocchi,quince,a second helping,octopus,broad beans,apricots,the rind,tart,risotto,sea bream,medlars,cake for breakfast,mint,artichoke hearts,crab,caramel,salt,celery,a slice of moon,aubergine,pine nuts,pickles,white beans,snails,the bill,oysters,lettuce,custard,a truce,rosemary,persimmon,midnight cheese`.split(',');

export const euro = (n: number) => `€${n.toLocaleString('en-GB')}`;
