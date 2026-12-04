// Everything that will talk to a server, in one place.
//
// FOR THE DEVELOPER: every function here is a stand-in. Accounts, sessions
// and subscriptions live in localStorage, payments always succeed, and the
// prompt and source endpoints are public files. Replace the bodies with real
// calls (auth provider, payment provider, your API) and keep the signatures;
// the pages only use what is exported here and from session.ts.
import { root } from './catalog';
import { renewsOn } from './plans';
import { session, setSession, type Plan, type Session, type Term } from './session';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const nameFromEmail = (email: string) => {
  const raw = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\d+/g, '').trim();
  return raw ? raw.replace(/\b\w/g, (c) => c.toUpperCase()) : 'Member';
};

/* ---------- Auth ---------- */

export async function signIn(email: string, password: string): Promise<Session> {
  await wait(700);
  if (password.length < 8) throw new Error('That email and password do not match.');
  const existing = session();
  return setSession(existing?.email === email ? existing : { name: nameFromEmail(email), email, plan: 'free', since: today() });
}

export async function signUp(name: string, email: string, _password: string): Promise<Session> {
  await wait(800);
  return setSession({ name: name || nameFromEmail(email), email, plan: 'free', since: today() });
}

export async function signInWith(provider: 'google' | 'github'): Promise<Session> {
  await wait(900);
  const email = provider === 'google' ? 'you@gmail.com' : 'you@users.noreply.github.com';
  return setSession(session() ?? { name: 'You', email, plan: 'free', since: today() });
}

export async function requestPasswordReset(_email: string) { await wait(800); }

export async function signOut() { await wait(150); setSession(null); }

export async function updateProfile(patch: { name?: string; email?: string }) {
  await wait(600);
  const s = session();
  if (!s) throw new Error('Not signed in');
  return setSession({ ...s, ...patch });
}

export async function changePassword(_current: string, _next: string) { await wait(700); }

export async function deleteAccount() { await wait(700); setSession(null); }

/* ---------- Subscription ---------- */

/** Buy Premium for a term. 3 months and a year renew; life is one payment. */
export async function subscribe(term: Term, card: { last4: string; brand: string; exp: string }, account?: { email: string; name?: string }) {
  await wait(1400);
  const s = session() ?? { name: account?.name || nameFromEmail(account?.email ?? ''), email: account?.email ?? '', plan: 'free' as Plan, since: today() };
  return setSession({ ...s, plan: 'pro', term, card, renews: renewsOn(term) ?? undefined, cancelAt: undefined, subscribed: today() });
}

export async function cancelSubscription() {
  await wait(800);
  const s = session();
  if (!s) return null;
  return setSession({ ...s, cancelAt: s.renews });
}

export async function resumeSubscription() {
  await wait(600);
  const s = session();
  if (!s) return null;
  return setSession({ ...s, cancelAt: undefined });
}

export async function updateCard(card: { last4: string; brand: string; exp: string }) {
  await wait(900);
  const s = session();
  if (!s) return null;
  return setSession({ ...s, card });
}

/* ---------- Library content ---------- */

/** The full prompt. In production: an authenticated endpoint that checks the plan. */
export async function getPrompt(slug: string): Promise<string> {
  const res = await fetch(`${root}api/prompts/${slug}.txt`, { cache: 'no-store' });
  if (!res.ok) throw new Error('The prompt is not available yet.');
  return res.text();
}

/** Where the source zip is. In production: a signed, short-lived URL from your API. */
export async function getSourceUrl(slug: string): Promise<string> {
  await wait(250);
  return `${root}api/source/${slug}.zip`;
}

/* ---------- Forms ---------- */

export async function sendContact(_form: Record<string, string>) { await wait(900); }
export async function submitDesign(_form: Record<string, string>) { await wait(1200); }

function today() { return new Date().toISOString().slice(0, 10); }
