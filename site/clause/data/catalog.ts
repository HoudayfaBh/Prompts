/**
 * The archive. Every frame is generated from these parameters (no model files):
 * see `src/webgl/objects/EyewearFactory.ts` for what each field does.
 * Dimensions are in metres at real-world size.
 */

export type FrameMaterial =
  | 'chrome' | 'titanium' | 'gunmetal' | 'graphite' | 'matteBlack' | 'pearl' | 'matteGrey'
  | 'acidLime' | 'crystal' | 'rust' | 'ice' | 'amber' | 'milk' | 'smokeAcetate';

export type LensTint =
  | 'smoke' | 'blackMirror' | 'silverMirror' | 'limeTint' | 'olive' | 'blueIri'
  | 'amberMirror' | 'brownGradient' | 'clear' | 'blueClear' | 'roseClear' | 'limeMirror' | 'greyGradient';

export interface FrameSpec {
  /** `twin`: two lenses joined by a bridge. `shield`: one visor across both eyes. */
  style: 'twin' | 'shield';
  /** Lens half-width / half-height. For a shield these describe the whole visor. */
  a: number;
  b: number;
  /** Superellipse exponent: 2 = ellipse, 4 = soft rectangle, <2 = faceted/diamond. */
  n: number;
  /** Rotates the lens: positive raises the outer edge. */
  sweep: number;
  /** Lifts the outer top corner (cat-eye / sport). */
  cat: number;
  /** Outer side taller (+) or narrower (−) than the inner side. */
  taper: number;
  /** Raises the inner-bottom corner where the lens meets the nose. */
  innerDrop: number;
  /** Twin only: gap between the lenses. Shield: width of the nose notch. */
  bridge: number;
  /** Rim width around the lens, and extra thickness on the brow. */
  rim: number;
  brow: number;
  /** Frame front thickness (z). */
  depth: number;
  /** Horizontal wrap radius; Infinity for a flat front. */
  wrap: number;
  /** Lens base curve (how much the lens bulges forward). */
  bulge: number;
  /** Shield: 'brow' keeps a bar along the top; 'rimless' only hinges + bridge. */
  shieldFrame?: 'brow' | 'rimless';
  /** Temple geometry. */
  temple: { h0: number; h1: number; t: number; len: number; drop: number };
  nosePads?: boolean;
  frame: FrameMaterial;
  templeMat?: FrameMaterial;
  accent?: FrameMaterial;
  lens: LensTint;
}

export interface Product {
  id: string;
  ref: string;
  name: string;
  line: string;
  frameLabel: string;
  lensLabel: string;
  size: string;
  weight: string;
  price: number;
  swatch: string;
  spec: FrameSpec;
}

export type CategoryKey = 'solar' | 'optic';

const sport = { h0: 0.0135, h1: 0.0062, t: 0.0042, len: 0.128, drop: 0.016 };
const slim = { h0: 0.0062, h1: 0.0042, t: 0.0026, len: 0.138, drop: 0.022 };
const wire = { h0: 0.0026, h1: 0.0024, t: 0.0022, len: 0.14, drop: 0.024 };
const acetate = { h0: 0.0095, h1: 0.0055, t: 0.0046, len: 0.136, drop: 0.02 };

const S: Product[] = [
  {
    id: 'vanta', ref: 'CL-S01', name: 'Vanta', line: 'Sport wrap, high base curve',
    frameLabel: 'Gloss graphite nylon', lensLabel: 'Smoke, cat. 3', size: '68□14—128', weight: '24 g', price: 340, swatch: '#121316',
    spec: { style: 'twin', a: 0.0335, b: 0.0185, n: 3.2, sweep: 0.1, cat: 0.35, taper: -0.12, innerDrop: 0.25, bridge: 0.012,
      rim: 0.0036, brow: 0.0032, depth: 0.0062, wrap: 0.085, bulge: 0.004, temple: sport, frame: 'graphite', accent: 'chrome', lens: 'smoke' },
  },
  {
    id: 'meridian', ref: 'CL-S02', name: 'Meridian', line: 'Liquid chrome almond',
    frameLabel: 'Polished chrome alloy', lensLabel: 'Smoke, cat. 3', size: '64□15—132', weight: '31 g', price: 420, swatch: '#cfd2d6',
    spec: { style: 'twin', a: 0.031, b: 0.0175, n: 2.15, sweep: 0.18, cat: 0.5, taper: -0.25, innerDrop: 0.15, bridge: 0.014,
      rim: 0.0052, brow: 0.0018, depth: 0.0068, wrap: 0.1, bulge: 0.004, temple: { ...sport, h0: 0.011 }, frame: 'chrome', lens: 'smoke' },
  },
  {
    id: 'acid-halo', ref: 'CL-S03', name: 'Acid Halo', line: 'Translucent sport wrap',
    frameLabel: 'Acid lime bio-acetate', lensLabel: 'Lime tint, cat. 1', size: '66□15—130', weight: '27 g', price: 360, swatch: '#d4ff3a',
    spec: { style: 'twin', a: 0.032, b: 0.017, n: 3.0, sweep: 0.05, cat: 0.25, taper: -0.18, innerDrop: 0.2, bridge: 0.013,
      rim: 0.0042, brow: 0.0024, depth: 0.0066, wrap: 0.09, bulge: 0.0035, temple: sport, frame: 'acidLime', accent: 'chrome', lens: 'limeTint' },
  },
  {
    id: 'obsidian-blade', ref: 'CL-S04', name: 'Obsidian Blade', line: 'Single-shield visor',
    frameLabel: 'Graphite brow, steel core', lensLabel: 'Black mirror', size: '148—126', weight: '29 g', price: 460, swatch: '#0d0e10',
    spec: { style: 'shield', a: 0.071, b: 0.0215, n: 3.4, sweep: 0.04, cat: 0.3, taper: -0.2, innerDrop: 0.0, bridge: 0.016,
      rim: 0.0034, brow: 0.0048, depth: 0.0058, wrap: 0.082, bulge: 0.003, shieldFrame: 'brow', temple: sport, frame: 'graphite', accent: 'chrome', lens: 'blackMirror' },
  },
  {
    id: 'glasshouse', ref: 'CL-S05', name: 'Glasshouse', line: 'Crystal wrap',
    frameLabel: 'Crystal clear acetate', lensLabel: 'Olive grey, cat. 3', size: '63□16—134', weight: '26 g', price: 380, swatch: '#e8ecee',
    spec: { style: 'twin', a: 0.0305, b: 0.0172, n: 2.5, sweep: 0.12, cat: 0.45, taper: -0.2, innerDrop: 0.18, bridge: 0.015,
      rim: 0.0046, brow: 0.0022, depth: 0.0068, wrap: 0.1, bulge: 0.0035, temple: { ...sport, h0: 0.0115 }, frame: 'crystal', accent: 'chrome', lens: 'olive' },
  },
  {
    id: 'ember', ref: 'CL-S06', name: 'Ember', line: 'Rust translucent wrap',
    frameLabel: 'Ember red acetate', lensLabel: 'Smoke, cat. 3', size: '66□14—130', weight: '27 g', price: 360, swatch: '#b8472a',
    spec: { style: 'twin', a: 0.0325, b: 0.0178, n: 2.8, sweep: 0.14, cat: 0.42, taper: -0.16, innerDrop: 0.22, bridge: 0.012,
      rim: 0.0045, brow: 0.0026, depth: 0.0066, wrap: 0.088, bulge: 0.0038, temple: sport, frame: 'rust', accent: 'chrome', lens: 'smoke' },
  },
  {
    id: 'silverline', ref: 'CL-S07', name: 'Silverline', line: 'Rimless mirror shield',
    frameLabel: 'Chrome hardware', lensLabel: 'Silver flash mirror', size: '152—130', weight: '22 g', price: 440, swatch: '#dcdfe3',
    spec: { style: 'shield', a: 0.0735, b: 0.0225, n: 2.6, sweep: 0.08, cat: 0.45, taper: -0.3, innerDrop: 0.0, bridge: 0.018,
      rim: 0.003, brow: 0.0, depth: 0.005, wrap: 0.078, bulge: 0.003, shieldFrame: 'rimless', temple: { ...slim, h0: 0.0075, len: 0.13 }, frame: 'chrome', lens: 'silverMirror' },
  },
  {
    id: 'nocturne', ref: 'CL-S08', name: 'Nocturne', line: 'Micro oval',
    frameLabel: 'Matte black acetate', lensLabel: 'Smoke, cat. 3', size: '52□18—138', weight: '19 g', price: 290, swatch: '#141414',
    spec: { style: 'twin', a: 0.0262, b: 0.0118, n: 2.0, sweep: 0.08, cat: 0.18, taper: -0.1, innerDrop: 0.05, bridge: 0.016,
      rim: 0.004, brow: 0.0012, depth: 0.0058, wrap: 0.16, bulge: 0.0025, temple: { ...acetate, h0: 0.0072 }, frame: 'matteBlack', accent: 'chrome', lens: 'smoke' },
  },
  {
    id: 'prism', ref: 'CL-S09', name: 'Prism', line: 'Ice translucent, iridescent lens',
    frameLabel: 'Glacier blue acetate', lensLabel: 'Blue iridium mirror', size: '62□16—132', weight: '25 g', price: 390, swatch: '#a9d7ec',
    spec: { style: 'twin', a: 0.0302, b: 0.0185, n: 3.6, sweep: 0.06, cat: 0.2, taper: -0.08, innerDrop: 0.2, bridge: 0.014,
      rim: 0.0048, brow: 0.0024, depth: 0.0068, wrap: 0.11, bulge: 0.0035, temple: { ...sport, h0: 0.0115 }, frame: 'ice', accent: 'chrome', lens: 'blueIri' },
  },
  {
    id: 'flux', ref: 'CL-S10', name: 'Flux', line: 'Pearl visor',
    frameLabel: 'Pearl white nylon', lensLabel: 'Amber fire mirror', size: '146—128', weight: '28 g', price: 420, swatch: '#ece9e2',
    spec: { style: 'shield', a: 0.0705, b: 0.0235, n: 3.8, sweep: 0.0, cat: 0.2, taper: -0.15, innerDrop: 0.0, bridge: 0.017,
      rim: 0.0038, brow: 0.0052, depth: 0.0062, wrap: 0.088, bulge: 0.003, shieldFrame: 'brow', temple: sport, frame: 'pearl', accent: 'gunmetal', lens: 'amberMirror' },
  },
  {
    id: 'kestrel', ref: 'CL-S11', name: 'Kestrel', line: 'Titanium sport',
    frameLabel: 'Satin titanium', lensLabel: 'Brown gradient', size: '64□15—132', weight: '21 g', price: 480, swatch: '#bdb7aa',
    spec: { style: 'twin', a: 0.0315, b: 0.0182, n: 2.6, sweep: 0.1, cat: 0.32, taper: -0.14, innerDrop: 0.22, bridge: 0.014,
      rim: 0.0032, brow: 0.0034, depth: 0.0052, wrap: 0.1, bulge: 0.0035, temple: { ...slim, h0: 0.0085 }, frame: 'titanium', lens: 'brownGradient' },
  },
  {
    id: 'lumen', ref: 'CL-S12', name: 'Lumen', line: 'Acid mirror shield',
    frameLabel: 'Matte black brow', lensLabel: 'Lime iridium mirror', size: '150—126', weight: '27 g', price: 440, swatch: '#c9f03a',
    spec: { style: 'shield', a: 0.072, b: 0.0205, n: 3.0, sweep: 0.06, cat: 0.55, taper: -0.32, innerDrop: 0.0, bridge: 0.016,
      rim: 0.0032, brow: 0.0042, depth: 0.0056, wrap: 0.08, bulge: 0.003, shieldFrame: 'brow', temple: sport, frame: 'matteBlack', accent: 'chrome', lens: 'limeMirror' },
  },
];

const O: Product[] = [
  {
    id: 'radius', ref: 'CL-O01', name: 'Radius', line: 'Fine wire round',
    frameLabel: 'Beta titanium wire', lensLabel: 'Clear, anti-reflective', size: '47□21—145', weight: '12 g', price: 380, swatch: '#c8c3b8',
    spec: { style: 'twin', a: 0.0232, b: 0.0222, n: 2.0, sweep: 0.0, cat: 0.0, taper: 0.0, innerDrop: 0.0, bridge: 0.02,
      rim: 0.0016, brow: 0.0, depth: 0.0024, wrap: 0.2, bulge: 0.0015, nosePads: true, temple: wire, frame: 'titanium', lens: 'clear' },
  },
  {
    id: 'axis', ref: 'CL-O02', name: 'Axis', line: 'Architectural rectangle',
    frameLabel: 'Gloss black acetate', lensLabel: 'Clear, anti-reflective', size: '53□19—145', weight: '23 g', price: 310, swatch: '#0d0d0f',
    spec: { style: 'twin', a: 0.0262, b: 0.0175, n: 4.6, sweep: 0.0, cat: 0.08, taper: 0.0, innerDrop: 0.12, bridge: 0.019,
      rim: 0.0062, brow: 0.0022, depth: 0.0068, wrap: 0.22, bulge: 0.0015, temple: acetate, frame: 'graphite', accent: 'chrome', lens: 'clear' },
  },
  {
    id: 'fragment', ref: 'CL-O03', name: 'Fragment', line: 'Crystal rectangle',
    frameLabel: 'Crystal clear acetate', lensLabel: 'Blue-light filter', size: '52□18—145', weight: '21 g', price: 300, swatch: '#e9eef0',
    spec: { style: 'twin', a: 0.026, b: 0.0185, n: 3.8, sweep: 0.04, cat: 0.12, taper: 0.04, innerDrop: 0.14, bridge: 0.018,
      rim: 0.0058, brow: 0.002, depth: 0.0066, wrap: 0.22, bulge: 0.0015, temple: acetate, frame: 'crystal', accent: 'chrome', lens: 'blueClear' },
  },
  {
    id: 'terra', ref: 'CL-O04', name: 'Terra', line: 'Soft cat-eye',
    frameLabel: 'Amber honey acetate', lensLabel: 'Clear, anti-reflective', size: '51□19—142', weight: '22 g', price: 320, swatch: '#9b5a1e',
    spec: { style: 'twin', a: 0.0258, b: 0.0185, n: 2.8, sweep: 0.12, cat: 0.6, taper: -0.1, innerDrop: 0.15, bridge: 0.018,
      rim: 0.0058, brow: 0.0028, depth: 0.0068, wrap: 0.2, bulge: 0.0015, temple: acetate, frame: 'amber', accent: 'chrome', lens: 'clear' },
  },
  {
    id: 'halcyon', ref: 'CL-O05', name: 'Halcyon', line: 'Chrome panto',
    frameLabel: 'Polished chrome alloy', lensLabel: 'Rose tint, cat. 0', size: '49□20—145', weight: '16 g', price: 360, swatch: '#d9dbde',
    spec: { style: 'twin', a: 0.0245, b: 0.0215, n: 2.3, sweep: -0.06, cat: 0.0, taper: -0.12, innerDrop: 0.1, bridge: 0.02,
      rim: 0.0024, brow: 0.0006, depth: 0.0032, wrap: 0.2, bulge: 0.0015, nosePads: true, temple: wire, frame: 'chrome', lens: 'roseClear' },
  },
  {
    id: 'node', ref: 'CL-O06', name: 'Node', line: 'Heavy square',
    frameLabel: 'Matte concrete acetate', lensLabel: 'Clear, anti-reflective', size: '52□20—145', weight: '27 g', price: 330, swatch: '#5a5d61',
    spec: { style: 'twin', a: 0.0262, b: 0.0215, n: 4.2, sweep: 0.0, cat: 0.05, taper: 0.0, innerDrop: 0.18, bridge: 0.02,
      rim: 0.0075, brow: 0.0028, depth: 0.0078, wrap: 0.22, bulge: 0.0015, temple: { ...acetate, h0: 0.011, t: 0.0055 }, frame: 'matteGrey', accent: 'chrome', lens: 'clear' },
  },
  {
    id: 'orbit', ref: 'CL-O07', name: 'Orbit', line: 'Oversized round',
    frameLabel: 'Acid lime bio-acetate', lensLabel: 'Clear, anti-reflective', size: '54□20—145', weight: '25 g', price: 340, swatch: '#d4ff3a',
    spec: { style: 'twin', a: 0.0275, b: 0.026, n: 2.15, sweep: 0.0, cat: 0.05, taper: 0.0, innerDrop: 0.08, bridge: 0.019,
      rim: 0.0062, brow: 0.0012, depth: 0.0068, wrap: 0.22, bulge: 0.0015, temple: acetate, frame: 'acidLime', accent: 'chrome', lens: 'clear' },
  },
  {
    id: 'strata', ref: 'CL-O08', name: 'Strata', line: 'Brow-line',
    frameLabel: 'Black acetate brow, steel rim', lensLabel: 'Clear, anti-reflective', size: '51□20—145', weight: '20 g', price: 350, swatch: '#141414',
    spec: { style: 'twin', a: 0.0255, b: 0.0185, n: 2.6, sweep: 0.06, cat: 0.15, taper: -0.05, innerDrop: 0.15, bridge: 0.02,
      rim: 0.0018, brow: 0.0088, depth: 0.0062, wrap: 0.22, bulge: 0.0015, nosePads: true, temple: acetate, frame: 'graphite', accent: 'chrome', lens: 'clear' },
  },
  {
    id: 'echo', ref: 'CL-O09', name: 'Echo', line: 'Faceted geometric',
    frameLabel: 'Glacier blue acetate', lensLabel: 'Clear, anti-reflective', size: '50□20—145', weight: '21 g', price: 320, swatch: '#a9d7ec',
    spec: { style: 'twin', a: 0.0248, b: 0.0222, n: 1.45, sweep: 0.0, cat: 0.0, taper: 0.0, innerDrop: 0.0, bridge: 0.02,
      rim: 0.0058, brow: 0.0012, depth: 0.0066, wrap: 0.22, bulge: 0.0015, temple: acetate, frame: 'ice', accent: 'chrome', lens: 'clear' },
  },
  {
    id: 'vector', ref: 'CL-O10', name: 'Vector', line: 'Rimless optical shield',
    frameLabel: 'Chrome hardware', lensLabel: 'Clear polycarbonate', size: '140—140', weight: '17 g', price: 400, swatch: '#dcdfe3',
    spec: { style: 'shield', a: 0.067, b: 0.0225, n: 3.2, sweep: 0.0, cat: 0.15, taper: -0.12, innerDrop: 0.0, bridge: 0.018,
      rim: 0.0028, brow: 0.0, depth: 0.0046, wrap: 0.11, bulge: 0.0025, shieldFrame: 'rimless', temple: { ...slim, h0: 0.0068 }, frame: 'chrome', lens: 'clear' },
  },
  {
    id: 'sable', ref: 'CL-O11', name: 'Sable', line: 'Sharp cat-eye',
    frameLabel: 'Ember red acetate', lensLabel: 'Clear, anti-reflective', size: '52□18—142', weight: '22 g', price: 320, swatch: '#b8472a',
    spec: { style: 'twin', a: 0.0265, b: 0.0172, n: 3.0, sweep: 0.18, cat: 0.85, taper: -0.15, innerDrop: 0.2, bridge: 0.018,
      rim: 0.0058, brow: 0.0032, depth: 0.0066, wrap: 0.2, bulge: 0.0015, temple: acetate, frame: 'rust', accent: 'chrome', lens: 'clear' },
  },
  {
    id: 'pale', ref: 'CL-O12', name: 'Pale', line: 'Milk oval',
    frameLabel: 'Milk white acetate', lensLabel: 'Grey gradient', size: '50□19—142', weight: '20 g', price: 300, swatch: '#f0ece3',
    spec: { style: 'twin', a: 0.0258, b: 0.0168, n: 2.0, sweep: 0.06, cat: 0.12, taper: -0.06, innerDrop: 0.08, bridge: 0.019,
      rim: 0.0058, brow: 0.0016, depth: 0.0064, wrap: 0.22, bulge: 0.0015, temple: acetate, frame: 'milk', accent: 'chrome', lens: 'greyGradient' },
  },
];

export const CATALOG: Record<CategoryKey, Product[]> = { solar: S, optic: O };
export const ALL_PRODUCTS = [...S, ...O];
export const CATEGORY_LABEL: Record<CategoryKey, string> = { solar: 'Solar', optic: 'Optic' };
