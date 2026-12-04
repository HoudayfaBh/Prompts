// Who is here and what they may do. A stand-in kept in localStorage
// (see api.ts). Pages listen for the `pi:session` event to redraw.
import type { Design } from './catalog';

export type Plan = 'free' | 'pro';
/** How Premium was bought: 3 months, a year, or for life. */
export type Term = 'quarter' | 'year' | 'life';

export interface Session {
  name: string;
  email: string;
  plan: Plan;
  since: string;
  term?: Term;
  subscribed?: string;
  renews?: string;
  cancelAt?: string;
  card?: { brand: string; last4: string; exp: string };
}

export interface Activity { slug: string; kind: 'prompt' | 'code'; at: string }

const KEY = 'pi.session';
const SAVED = 'pi.saved';
const ACTIVITY = 'pi.activity';

const read = <T>(key: string, fallback: T): T => {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
};
const write = (key: string, value: unknown) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch { /* blocked */ }
};

let current: Session | null = upgrade(read<Session | null>(KEY, null));

/** Sessions saved before the terms (monthly/yearly, Team) read as the nearest term. */
function upgrade(saved: Session | null): Session | null {
  if (!saved) return saved;
  const s = saved as Omit<Session, 'plan'> & { plan: string; cycle?: string };
  if (s.plan === 'team') s.plan = 'pro';
  if (s.plan === 'pro' && !s.term) s.term = s.cycle === 'monthly' ? 'quarter' : 'year';
  delete s.cycle;
  return s as Session;
}

export const session = () => current;

export function setSession(s: Session | null) {
  current = s;
  write(KEY, s);
  dispatchEvent(new CustomEvent('pi:session', { detail: s }));
  return s as Session;
}

export const isMember = () => !!current;
export const isPro = () => current?.plan === 'pro';

/** May this person copy the prompt and download the code? */
export function canUse(d: Design) {
  if (!current) return false;
  return d.access === 'free' || isPro();
}

export const planName = (p: Plan) => ({ free: 'Free', pro: 'Premium' })[p];

export const initials = (s: Session) =>
  s.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || s.email[0]?.toUpperCase() || '·';

/* ---------- Saved designs ---------- */

let saved = new Set<string>(read<string[]>(SAVED, []));
export const isSaved = (slug: string) => saved.has(slug);
export const savedList = () => [...saved];
export function toggleSaved(slug: string) {
  if (saved.has(slug)) saved.delete(slug); else saved.add(slug);
  write(SAVED, [...saved]);
  dispatchEvent(new CustomEvent('pi:saved', { detail: { slug, saved: saved.has(slug) } }));
  return saved.has(slug);
}

/* ---------- Activity (what was copied and downloaded) ---------- */

export const activity = () => read<Activity[]>(ACTIVITY, []);
export function record(slug: string, kind: Activity['kind']) {
  const list = activity().filter((a) => !(a.slug === slug && a.kind === kind));
  list.unshift({ slug, kind, at: new Date().toISOString() });
  write(ACTIVITY, list.slice(0, 60));
}

/* ---------- Preview states ----------
   ?as=visitor | free | pro | life switches the stand-in session, so every
   state of every page can be reviewed without going through the flows. */
const as = new URLSearchParams(location.search).get('as');
if (as) {
  const base = { name: 'Alex Morgan', email: 'alex@studio.co', since: '2026-09-14' };
  const card = { brand: 'Visa', last4: '4242', exp: '08/29' };
  if (as === 'visitor') setSession(null);
  if (as === 'free') setSession({ ...base, plan: 'free' });
  if (as === 'pro') setSession({ ...base, plan: 'pro', term: 'year', subscribed: '2026-10-02', renews: '2027-10-02', card });
  if (as === 'life') setSession({ ...base, plan: 'pro', term: 'life', subscribed: '2026-11-02', card });
  const url = new URL(location.href);
  url.searchParams.delete('as');
  history.replaceState(history.state, '', url);
}
