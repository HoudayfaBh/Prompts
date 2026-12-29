// The library's catalogue. Name, description and colour still come from each
// design's own index.html (see heroes.mjs); this file adds what the platform
// needs to sort, filter and gate them.
//
// A slug that is in heroes.mjs but not listed here still appears in the
// library, as a Pro landing page added today, until it is given an entry.

/** What kind of thing a design is. Order is the order of the tabs. */
export const types = {
  hero: 'Hero sections',
  landing: 'Landing pages',
  website: 'Websites',
  section: 'Sections',
};

/** Singular labels, for cards and detail pages. */
export const typeLabels = {
  hero: 'Hero section',
  landing: 'Landing page',
  website: 'Website',
  section: 'Section',
};

export const industries = {
  studio: 'Studios & agencies',
  product: 'Products & retail',
  travel: 'Travel & places',
  culture: 'Culture & stories',
  tech: 'AI & technology',
  portfolio: 'Portfolios',
};

export const styles = {
  '3d': '3D & WebGL',
  scroll: 'Scroll story',
  cursor: 'Cursor play',
  illustration: 'Illustration & print',
  photo: 'Photographic',
  editorial: 'Editorial type',
  sound: 'Sound',
};

/** Shown in turn at the top of the library. */
/** Designs kept out of the library (their pages still build for the folio). */
export const hidden = [
  'afterhours',           // removed from the library 2026-12-04
  'surface',              // "Beyond the Surface", removed 2026-12-04
  'singularity-preview',  // the full SINGULARITY is listed instead
  'sillage',              // removed 2026-12-04
];

/** Websites still to work on: shown together under the library's "To work on" tab. */
export const todo = ['vault', 'elsewhere', 'cove', 'verdant', 'prism', 'monolith'];

export const spotlight = ['pigment', 'chronos', 'linea', 'passage', 'singularity'];

/**
 * access: 'free' designs give their prompt and code to anyone with an account;
 * 'pro' designs need a subscription. Everyone can watch and open every design.
 * rank: the curated order used by the "Featured" sort (lower first).
 * added: the day it joined the library (used by "Newest" and the New badge).
 */
export const designs = {
  pigment:      { type: 'landing', industry: 'culture',   styles: ['photo', 'scroll', 'illustration'], access: 'pro',  rank: 1,  added: '2026-12-02' },
  chronos:      { type: 'website', industry: 'product',   styles: ['3d', 'scroll', 'sound'],           access: 'pro',  rank: 2,  added: '2026-12-01' },
  singularity:  { type: 'landing', industry: 'culture',   styles: ['3d', 'scroll', 'sound'],           access: 'pro',  rank: 3,  added: '2026-12-02' },
  linea:        { type: 'landing', industry: 'travel',    styles: ['3d', 'scroll'],                    access: 'pro',  rank: 4,  added: '2026-12-02' },
  passage:      { type: 'landing', industry: 'travel',    styles: ['illustration', 'scroll'],          access: 'pro',  rank: 5,  added: '2026-12-02' },
  verdant:      { type: 'landing', industry: 'studio',    styles: ['illustration', 'photo', 'scroll', 'sound'], access: 'pro', rank: 6, added: '2026-12-02' },
  architect:    { type: 'hero',    industry: 'studio',    styles: ['3d', 'cursor', 'sound'],           access: 'pro',  rank: 7,  added: '2026-11-30' },
  terra:        { type: 'landing', industry: 'travel',    styles: ['photo', 'scroll', 'sound'],        access: 'pro',  rank: 8,  added: '2026-11-29' },
  forma:        { type: 'website', industry: 'product',   styles: ['3d', 'illustration', 'scroll'],    access: 'pro',  rank: 9,  added: '2026-12-01' },
  stride:       { type: 'landing', industry: 'product',   styles: ['3d', 'cursor', 'scroll', 'sound'], access: 'pro',  rank: 10, added: '2026-11-30' },
  cartographia: { type: 'landing', industry: 'culture',   styles: ['illustration', 'scroll'],          access: 'free', rank: 11, added: '2026-11-30' },
  marionette:   { type: 'hero',    industry: 'studio',    styles: ['3d', 'cursor', 'sound'],           access: 'pro',  rank: 12, added: '2026-11-29' },
  ronin:        { type: 'hero',    industry: 'studio',    styles: ['3d', 'cursor'],                    access: 'pro',  rank: 13, added: '2026-11-29' },
  vista:        { type: 'landing', industry: 'product',   styles: ['photo', '3d', 'cursor'],           access: 'pro',  rank: 14, added: '2026-11-30' },
  unwritten:    { type: 'landing', industry: 'culture',   styles: ['illustration', 'editorial', 'sound'], access: 'pro', rank: 15, added: '2026-11-30' },
  abyss:        { type: 'hero',    industry: 'studio',    styles: ['3d', 'cursor', 'sound'],           access: 'pro',  rank: 16, added: '2026-11-29' },
  folio:        { type: 'website', industry: 'portfolio', styles: ['3d', 'scroll', 'editorial'],       access: 'pro',  rank: 17, added: '2026-12-01' },
  hive:         { type: 'website', industry: 'tech',      styles: ['illustration', 'scroll', 'editorial'], access: 'free', rank: 18, added: '2026-12-01' },
  surface:      { type: 'hero',    industry: 'culture',   styles: ['3d', 'cursor', 'sound'],           access: 'free', rank: 19, added: '2026-11-29' },
  clause:       { type: 'hero',    industry: 'product',   styles: ['3d', 'cursor'],                    access: 'pro',  rank: 20, added: '2026-11-29' },
  solitude:     { type: 'landing', industry: 'culture',   styles: ['illustration', 'scroll', 'sound'], access: 'pro',  rank: 21, added: '2026-12-01' },
  obsidian:     { type: 'hero',    industry: 'studio',    styles: ['3d', 'cursor'],                    access: 'free', rank: 22, added: '2026-11-29' },
  'singularity-preview': { type: 'landing', industry: 'culture', styles: ['3d', 'scroll', 'illustration', 'sound'], access: 'pro', rank: 23, added: '2026-12-02' },
  aer:          { type: 'website', industry: 'studio',    styles: ['3d', 'scroll', 'cursor', 'photo', 'editorial'], access: 'pro', rank: 24, added: '2026-12-02' },
  prism:        { type: 'website', industry: 'studio',    styles: ['3d', 'scroll', 'cursor', 'photo'], access: 'pro', rank: 25, added: '2026-12-02' },
  aurel:        { type: 'landing', industry: 'culture',   styles: ['illustration', 'scroll', 'cursor', 'sound'], access: 'pro', rank: 26, added: '2026-12-02' },
  sumi:         { type: 'website', industry: 'studio',    styles: ['illustration', 'scroll', 'cursor', 'sound'], access: 'pro', rank: 27, added: '2026-12-03' },
  calea:        { type: 'website', industry: 'travel',    styles: ['photo', 'scroll', 'editorial', '3d'], access: 'pro', rank: 28, added: '2026-12-03' },
  tideline:     { type: 'website', industry: 'travel',    styles: ['illustration', 'photo', 'scroll', 'cursor'], access: 'pro', rank: 29, added: '2026-12-03' },
  other:        { type: 'website', industry: 'studio',    styles: ['editorial', 'illustration', 'photo', 'scroll', 'cursor'], access: 'pro', rank: 30, added: '2026-12-03' },
  afterhours:   { type: 'landing', industry: 'culture',   styles: ['photo', '3d', 'scroll', 'cursor', 'sound'], access: 'pro', rank: 31, added: '2026-12-03' },
  sillage:      { type: 'website', industry: 'product',   styles: ['photo', '3d', 'scroll', 'editorial'], access: 'pro', rank: 32, added: '2026-12-03' },
  offseason:    { type: 'website', industry: 'product',   styles: ['editorial', 'photo', 'scroll', 'cursor'], access: 'pro', rank: 33, added: '2026-12-04' },
  underground:  { type: 'website', industry: 'product',   styles: ['illustration', 'scroll', 'cursor', 'editorial'], access: 'pro', rank: 34, added: '2026-12-04' },
  uniform:      { type: 'website', industry: 'product',   styles: ['photo', 'cursor', 'editorial'], access: 'pro', rank: 35, added: '2026-12-06' },
  altitude:     { type: 'website', industry: 'product',   styles: ['photo', 'cursor', 'editorial'], access: 'pro', rank: 36, added: '2026-12-06' },
  otto:         { type: 'website', industry: 'portfolio', styles: ['photo', 'scroll', 'cursor'],       access: 'pro', rank: 37, added: '2026-12-06' },
  district:     { type: 'website', industry: 'product',   styles: ['photo', 'scroll', 'cursor', 'editorial'], access: 'pro', rank: 38, added: '2026-12-06' },
  navarro:      { type: 'website', industry: 'portfolio', styles: ['photo', 'scroll', 'cursor'],       access: 'pro', rank: 39, added: '2026-12-06' },
  monolith:     { type: 'website', industry: 'culture',   styles: ['3d', 'scroll', 'cursor'],          access: 'pro', rank: 40, added: '2026-12-06' },
  negative:     { type: 'website', industry: 'culture',   styles: ['photo', '3d', 'scroll', 'cursor'], access: 'pro', rank: 41, added: '2026-12-06' },
  cove:         { type: 'website', industry: 'product',   styles: ['photo', 'cursor'],                 access: 'pro', rank: 47, added: '2026-12-07' },
  vault:        { type: 'website', industry: 'culture',   styles: ['3d', 'photo', 'scroll', 'cursor'], access: 'pro', rank: 43, added: '2026-12-07' },
  elsewhere:    { type: 'website', industry: 'culture',   styles: ['3d', 'photo', 'scroll', 'cursor'], access: 'pro', rank: 44, added: '2026-12-07' },
  vertigo:      { type: 'website', industry: 'portfolio', styles: ['3d', 'scroll', 'cursor'],          access: 'pro', rank: 45, added: '2026-12-07' },
  archive:      { type: 'website', industry: 'portfolio', styles: ['3d', 'scroll', 'cursor'],          access: 'pro', rank: 46, added: '2026-12-07' },
  deck:         { type: 'website', industry: 'product',   styles: ['3d', 'illustration', 'cursor'], access: 'pro', rank: 49, added: '2026-12-07' },
  nib:          { type: 'website', industry: 'product',   styles: ['3d', 'cursor'],                  access: 'pro', rank: 50, added: '2026-12-07' },
  offpiste:     { type: 'website', industry: 'product',   styles: ['3d', 'cursor'],                  access: 'pro', rank: 51, added: '2026-12-07' },
  masa:         { type: 'website', industry: 'product',   styles: ['photo', 'scroll', 'editorial'], access: 'pro', rank: 52, added: '2026-12-07' },
  pop:          { type: 'website', industry: 'product',   styles: ['photo', 'cursor', 'editorial'], access: 'pro', rank: 53, added: '2026-12-07' },
  crunch:       { type: 'website', industry: 'product',   styles: ['3d', 'photo', 'scroll', 'cursor'], access: 'pro', rank: 55, added: '2026-12-07' },
  heat:         { type: 'website', industry: 'product',   styles: ['3d', 'scroll', 'cursor'],        access: 'pro', rank: 54, added: '2026-12-07' },
  playroom:     { type: 'website', industry: 'product',   styles: ['3d', 'photo', 'cursor'],        access: 'pro', rank: 56, added: '2026-12-07' },
  mochi:        { type: 'website', industry: 'product',   styles: ['photo', 'scroll', 'cursor'],    access: 'pro', rank: 57, added: '2026-12-07' },
  wick:         { type: 'website', industry: 'product',   styles: ['3d', 'photo', 'cursor'],        access: 'pro', rank: 58, added: '2026-12-07' },
  signal:       { type: 'website', industry: 'culture',   styles: ['illustration', 'scroll', 'cursor'], access: 'pro', rank: 60, added: '2026-12-08' },
  otherworld:   { type: 'website', industry: 'studio',    styles: ['illustration', 'scroll', 'cursor'], access: 'pro', rank: 62, added: '2026-12-08' },
  amplify:      { type: 'website', industry: 'studio',    styles: ['3d', 'photo', 'scroll', 'cursor'], access: 'pro', rank: 63, added: '2026-12-08' },
  pelagic:      { type: 'website', industry: 'culture',   styles: ['illustration', 'scroll', 'cursor'], access: 'pro', rank: 61, added: '2026-12-08' },
  motive:       { type: 'website', industry: 'studio',    styles: ['editorial', 'photo', 'scroll'],  access: 'pro', rank: 63, added: '2026-12-08' },
  static:       { type: 'website', industry: 'culture',   styles: ['illustration', 'scroll', 'cursor'], access: 'pro', rank: 64, added: '2026-12-08' },
  invasion:     { type: 'website', industry: 'culture',   styles: ['illustration', 'scroll', 'cursor'], access: 'pro', rank: 67, added: '2026-12-08' },
  shift:        { type: 'website', industry: 'studio',    styles: ['3d', 'scroll', 'cursor'],  access: 'pro', rank: 65, added: '2026-12-08' },
  resonance:    { type: 'website', industry: 'studio',    styles: ['photo', 'scroll', 'cursor'], access: 'pro', rank: 66, added: '2026-12-08' },
  momentum:     { type: 'website', industry: 'studio',    styles: ['3d', 'photo', 'scroll', 'cursor'], access: 'pro', rank: 68, added: '2026-12-08' },
  mono:         { type: 'website', industry: 'studio',    styles: ['3d', 'photo', 'scroll', 'cursor'], access: 'pro', rank: 71, added: '2026-12-09' },
  'forma-agency': { type: 'website', industry: 'studio',    styles: ['3d', 'photo', 'scroll', 'cursor'], access: 'pro', rank: 73, added: '2026-12-09' },
  leeward:      { type: 'website', industry: 'tech',      styles: ['3d', 'scroll', 'cursor'], access: 'pro', rank: 69, added: '2026-12-08' },
  quell:        { type: 'website', industry: 'tech',      styles: ['3d', 'scroll', 'cursor'], access: 'pro', rank: 72, added: '2026-12-09' },
  studio04:     { type: 'website', industry: 'studio',    styles: ['3d', 'photo', 'scroll', 'cursor'], access: 'pro', rank: 75, added: '2026-12-09' },
  velo:         { type: 'website', industry: 'studio',    styles: ['3d', 'photo', 'scroll', 'cursor'], access: 'pro', rank: 76, added: '2026-12-09' },
  hollis:       { type: 'website', industry: 'product',   styles: ['photo', 'scroll', 'editorial'], access: 'pro', rank: 77, added: '2026-12-09' },
  lull:         { type: 'website', industry: 'product',   styles: ['photo', 'scroll', 'cursor'], access: 'pro', rank: 79, added: '2026-12-09' },
  aftertaste:   { type: 'website', industry: 'product', styles: ['3d', 'illustration', 'photo', 'cursor'], access: 'pro', rank: 92, added: '2026-12-25' },
};
