// Plans and prices: the one place to change them.
//
// There is one paid membership, Premium, sold for three terms: 3 months, a year,
// or for life. Free stays: every design live, and the prompt and code of the
// designs marked Free.
import type { Plan, Term } from './session';

export interface PlanInfo {
  id: Plan;
  name: string;
  blurb: string;
  features: string[];
}

export interface TermInfo {
  id: Term;
  name: string;
  blurb: string;
  /** What you pay for the term. */
  price: number;
  /** The full price, shown struck through when the term is reduced. */
  was?: number;
  /** Under the price: how often it is charged. */
  note: string;
  /** Short form after a price, as in "$39 / 3 months". */
  per: string;
  cta: string;
  badge?: string;
  /** Added to Premium's features for this term. */
  extras: string[];
}

export const currency = '$';

export const plans: Record<Plan, PlanInfo> = {
  free: {
    id: 'free',
    name: 'Free',
    blurb: 'Explore the whole library, live.',
    features: [
      'Every design, previewed and live',
      'Prompt and code for free designs',
      'Save designs to your collection',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Premium',
    blurb: 'Every prompt, every line of code.',
    features: [
      'Copy the prompt behind every design',
      'Download the full source code',
      'New designs the day they land',
      'Use in personal and client work',
    ],
  },
};

export const terms: Record<Term, TermInfo> = {
  quarter: {
    id: 'quarter',
    name: '3 months',
    blurb: 'Everything in the library, for a season of work.',
    price: 39,
    note: 'Every 3 months, cancel any time',
    per: '3 months',
    cta: 'Get 3 months',
    extras: [],
  },
  year: {
    id: 'year',
    name: 'Yearly',
    blurb: 'A full year of every prompt and design.',
    price: 99,
    was: 156,          // four times 3 months
    note: 'Per year, cancel any time',
    per: 'year',
    cta: 'Subscribe yearly',
    extras: ['Priority support'],
  },
  life: {
    id: 'life',
    name: 'Lifetime',
    blurb: 'Pay once. Keep everything, and all that comes next.',
    price: 179,
    was: 349,          // launch offer
    note: 'One payment, no renewals',
    per: 'once',
    cta: 'Pay once, keep it',
    badge: 'Best value',
    extras: ['Priority support', 'Every future design, for life', 'Early access to new designs'],
  },
};

export const termOrder: Term[] = ['quarter', 'year', 'life'];

export const money = (n: number) => `${currency}${Number.isInteger(n) ? n : n.toFixed(2)}`;
/** Percent off the full price, or 0. */
export const off = (t: TermInfo) => (t.was ? Math.round((1 - t.price / t.was) * 100) : 0);
export const termFeatures = (t: TermInfo) => [...plans.pro.features, ...t.extras];

/** When a term bought on `from` renews; null for life. */
export function renewsOn(term: Term, from = new Date()) {
  if (term === 'life') return null;
  const d = new Date(from);
  if (term === 'year') d.setFullYear(d.getFullYear() + 1); else d.setMonth(d.getMonth() + 3);
  return d.toISOString().slice(0, 10);
}

/** Read a term from a URL, accepting the old monthly/yearly links too. */
export function termFrom(v: string | null | undefined, fallback: Term = 'life'): Term {
  if (v === 'quarter' || v === 'year' || v === 'life') return v;
  if (v === 'yearly') return 'year';
  if (v === 'monthly') return 'quarter';
  return fallback;
}
