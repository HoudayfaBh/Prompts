export interface Flavour {
  slug: string; name: [string, string]; by: string; medium: string; made: string;
  first: string; then: string; after: string; minutes: number; cocoa: number; inside: string; little: string;
  /** Table colour while it is open, the ink on it, the strip and its letters, the foil, the colour of its crumbs. */
  ground: string; ink: string; strip: string; on: string; foil: string; crumb: string; hue: number; gloss: number; choc: string;
}
const f = (x: Omit<Flavour, 'choc'> & { choc?: string }): Flavour => ({ choc: x.slug, ...x });

export const FLAVOURS: Flavour[] = [
  f({ slug: 'honey', name: ['Burnt', 'Honey'], by: 'Odo Karlsen', medium: 'Linocut', made: 'Carved into kitchen floor tile with three gouges, then printed by standing on it.',
    first: 'First, caramel taken a second too far.', then: 'Then raw honey, slow and floral.', after: 'Eleven minutes on, woodsmoke.', minutes: 11, cocoa: 70, little: 'honeycomb',
    inside: 'Cocoa mass, cane sugar, cocoa butter, honeycomb, honey, sea salt.', ground: '#f3a726', ink: '#1c0f08', strip: '#17110d', on: '#fbe7bd', foil: '#e8b354', crumb: '#3a1e16', hue: 2, gloss: .5 }),
  f({ slug: 'cherry', name: ['Sour', 'Cherry'], by: 'Lou Pickett', medium: 'Screenprint', made: 'Three inks and one bad cherry. The faces were drawn from life, in a mirror.',
    first: 'First, your whole face closes.', then: 'Then milk chocolate opens it again.', after: 'Three minutes on, almond.', minutes: 3, cocoa: 42, little: 'cherry',
    inside: 'Cane sugar, cocoa butter, whole milk, cocoa mass, sour cherries.', ground: '#e8262c', ink: '#d8f1ff', strip: '#121212', on: '#ffffff', foil: '#f0f2f4', crumb: '#7c4236', hue: 7, gloss: 1.1 }),
  f({ slug: 'pistachio', name: ['Rose', 'Pistachio'], by: 'Mina Sorel', medium: 'Cut paper', made: 'Six papers, one pair of scissors and no pencil lines. The offcuts became the next leaf.',
    first: 'First, green and buttery.', then: 'Then a rose, but only just.', after: 'Six minutes on, warm shells.', minutes: 6, cocoa: 34, little: 'pistachio',
    inside: 'Cocoa butter, pistachios, cane sugar, whole milk, rose petals.', ground: '#0f4a33', ink: '#fbd3dc', strip: '#e1392c', on: '#ffeef0', foil: '#f0a9a4', crumb: '#a9b56a', hue: 1.5, gloss: .3 }),
  f({ slug: 'sesame', name: ['Black', 'Sesame'], by: 'Ren Ishimoto', medium: 'Hand-laid seeds', made: 'Eleven thousand seeds and a pair of tweezers. A sneeze in week two is why there is a berry.',
    first: 'First, cool and milky.', then: 'Then toast, right at the edge.', after: 'Fourteen minutes on, ink.', minutes: 14, cocoa: 31, little: 'sesame',
    inside: 'Cocoa butter, cane sugar, whole milk, black sesame, sea salt.', ground: '#ec5330', ink: '#170d0a', strip: '#ec5330', on: '#fff3e8', foil: '#dfe3e6', crumb: '#a7a4a0', hue: 0, gloss: .4 }),
  f({ slug: 'lime', name: ['Coconut', 'Lime'], by: 'Kofi Ansong', medium: 'Lettering', made: 'No picture, just eleven letters pulled like warm sugar until they touched.',
    first: 'First, a squeeze of lime.', then: 'Then toasted coconut, all beach.', after: 'Two minutes on, gone. Have another.', minutes: 2, cocoa: 30, little: 'lime',
    inside: 'Cocoa butter, cane sugar, whole milk, coconut, lime zest.', ground: '#43208f', ink: '#c9ff2e', strip: '#36190f', on: '#c9ff2e', foil: '#dcd3f2', crumb: '#efe2bd', hue: 5, gloss: 1.2 }),
  f({ slug: 'chilli', name: ['Smoked', 'Chilli'], by: 'Chuy Olmedo', medium: 'Matchbox print', made: 'Drawn at the size of a real matchbox, then blown up until the dots showed.',
    first: 'First, nothing. Very dark, very calm.', then: 'Then the tiger.', after: 'Twenty-two minutes on, embers.', minutes: 22, cocoa: 85, little: 'chilli',
    inside: 'Cocoa mass, cane sugar, cocoa butter, smoked chilli.', ground: '#86d9cd', ink: '#5b0f0b', strip: '#dc2e1e', on: '#ffe9b0', foil: '#e8b354', crumb: '#1d1212', hue: 6, gloss: .5 }),
  f({ slug: 'orange', name: ['Blood', 'Orange'], by: 'Dario Vance', medium: 'Airbrush', made: 'Forty passes of one red, each thin enough to breathe on.',
    first: 'First, bright peel.', then: 'Then dark fruit, nearly jam.', after: 'Four minutes on, a little bitter.', minutes: 4, cocoa: 66, little: 'blood orange',
    inside: 'Cocoa mass, cane sugar, cocoa butter, candied blood orange.', ground: '#ffc6ab', ink: '#650b14', strip: '#74101a', on: '#ffd2bd', foil: '#ee9c74', crumb: '#3b1814', hue: 1, gloss: .8 }),
  f({ slug: 'salt', name: ['Sea', 'Salt'], by: 'Yanis Merzoug', medium: 'Mosaic', made: 'Broken plates from one closed restaurant. The gold ones were for weddings.',
    first: 'First, milk and caramel.', then: 'Then a flake gives way.', after: 'Five minutes on, sea air.', minutes: 5, cocoa: 45, little: 'salt',
    inside: 'Cane sugar, cocoa butter, whole milk, cocoa mass, sea salt flakes.', ground: '#efd7b3', ink: '#15277f', strip: '#f6f1e6', on: '#15277f', foil: '#dfe6ee', crumb: '#8a4d22', hue: 8, gloss: .9 }),
  f({ slug: 'hazelnut', name: ['Toasted', 'Hazelnut'], by: 'Pia Lundqvist', medium: 'Plasticine', made: 'The squirrel is still on the windowsill. It has started to lean.',
    first: 'First, soft as a spread.', then: 'Then a whole nut, just roasted.', after: 'Eight minutes on, brown butter.', minutes: 8, cocoa: 40, little: 'hazelnut',
    inside: 'Hazelnuts, cane sugar, cocoa butter, whole milk, cocoa mass.', ground: '#cdeecb', ink: '#6a2513', strip: '#a5402a', on: '#fbead0', foil: '#eec487', crumb: '#94603f', hue: 5.5, gloss: .3 }),
  f({ slug: 'coffee', name: ['Midnight', 'Coffee'], by: 'Esra Tekin', medium: 'Oil pastel', made: 'Drawn between one and four in the morning. The cat would not sit for it.',
    first: 'First, black coffee, no manners.', then: 'Then cocoa, deep and round.', after: 'Seventeen minutes on, still awake.', minutes: 17, cocoa: 72, little: 'coffee',
    inside: 'Cocoa mass, cane sugar, cocoa butter, roasted coffee.', ground: '#ffd95a', ink: '#161a4d', strip: '#ffd23c', on: '#161a4d', foil: '#c5cde8', crumb: '#2a1814', hue: 9, gloss: .4 }),
  f({ slug: 'date', name: ['Date &', 'Tahini'], by: 'Samira Haddou', medium: 'Kilim', made: 'Woven at half a hand a day. The camel took a week and knows it.',
    first: 'First, toffee and sesame.', then: 'Then dates, sticky and dark.', after: 'Twelve minutes on, warm bread.', minutes: 12, cocoa: 38, little: 'date',
    inside: 'Cocoa butter, dates, cane sugar, tahini, whole milk, sesame.', ground: '#0f5259', ink: '#f8dcae', strip: '#0f4a50', on: '#f8dcae', foil: '#e8b354', crumb: '#b17a36', hue: 0.6, gloss: .15 }),
  f({ slug: 'saffron', name: ['Saffron', 'Milk'], by: 'Parisa Kaveh', medium: 'Embroidery', made: 'Four kilometres of thread. Turn it over and there is a second, angrier flower.',
    first: 'First, warm milk.', then: 'Then hay, honey, and something gold.', after: 'Nine minutes on, cardamom.', minutes: 9, cocoa: 33, little: 'saffron',
    inside: 'Cocoa butter, cane sugar, whole milk, saffron, cardamom.', ground: '#cdb5f0', ink: '#2d0d4e', strip: '#f0641e', on: '#fff0d8', foil: '#e8b354', crumb: '#dcb95c', hue: 10, gloss: .15 }),
  f({ slug: 'blank', name: ['Yours', 'to draw'], by: 'you', medium: 'Pencil', made: '', first: 'First, the plain bar we started with.', then: 'Then nothing added.', after: 'Seven minutes on, just cocoa.', minutes: 7, cocoa: 70, little: 'pencil',
    inside: 'Cocoa mass, cane sugar, cocoa butter.', ground: '#f7f4ee', ink: '#1b1412', strip: '#e5281f', on: '#ffffff', foil: '#dfe3e6', crumb: '#3a1e16', hue: 12, gloss: .5, choc: 'plain' }),
];
export const BLANK = FLAVOURS.length - 1;
