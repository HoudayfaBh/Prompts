// What every page shares: fonts, header, mobile menu, and the flows that
// gate prompts and code (sign up, upgrade, copy, download).
import '@fontsource-variable/inter/opsz.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource-variable/gabarito';
import './base.css';
import './band.css';

import * as api from './api';
import { coverUrl, root, type Design } from './catalog';
import { money, off, termFeatures, termOrder, terms } from './plans';
import { canUse, initials, isPro, planName, record, session, type Term } from './session';
import { lightAll } from './glow';
import { createMeadow } from './meadow';
import { initPalette } from './palette';
import './palettes.css';
import { frostGem, gem } from './card';
import { $, busy, el, esc, icon, mark, modal, rules, segmented, toast, validate } from './ui';

/* ---------- Header ---------- */

function renderAccount() {
  const slot = $('[data-account]');
  if (!slot) return;
  const s = session();
  if (!s) {
    slot.innerHTML = `
      <a class="btn btn-quiet btn-sm hide-sm" href="${root}signin/">Sign in</a>
      <a class="btn btn-primary btn-sm" href="${root}pricing/"><span>Get Premium</span></a>`;
    return;
  }
  slot.innerHTML = `
    ${isPro() ? '' : `<a class="btn btn-primary btn-sm hide-sm" href="${root}pricing/">${gem()}<span>Get Premium</span></a>`}
    <div class="account-menu">
      <button type="button" aria-haspopup="menu" aria-expanded="false" data-avatar>
        <span class="plan-tag">${planName(s.plan)}</span>
        <span class="avatar${isPro() ? ' is-pro' : ''}">${esc(initials(s))}</span>
      </button>
      <div class="dropdown" role="menu">
        <div class="who"><strong>${esc(s.name)}</strong><span>${esc(s.email)}</span></div>
        <a role="menuitem" href="${root}account/">${icon.user}Account</a>
        <a role="menuitem" href="${root}account/#saved">${icon.heart}Saved designs</a>
        <a role="menuitem" href="${root}account/#membership">${icon.card}Membership</a>
        ${isPro() ? '' : `<a role="menuitem" href="${root}pricing/">${frostGem()}Upgrade to Premium</a>`}
        <hr>
        <button role="menuitem" type="button" data-signout>${icon.logout}Sign out</button>
      </div>
    </div>`;
  const btn = $('[data-avatar]', slot);
  const menu = $('.dropdown', slot);
  const close = () => { menu.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = !menu.classList.contains('open');
    menu.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (e) => { if (!menu.contains(e.target as Node)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  $('[data-signout]', slot).addEventListener('click', async () => {
    await api.signOut();
    toast('Signed out');
    if (/\/(account|checkout)\//.test(location.pathname)) location.href = root;
  });
}

function mobileMenu() {
  const btn = $('[data-menu]');
  if (!btn) return;
  let sheet: HTMLElement | null = null;
  const close = () => {
    sheet?.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('locked');
  };
  btn.addEventListener('click', () => {
    const s = session();
    sheet?.remove();
    sheet = el(`<div class="mobile-menu" role="dialog" aria-label="Menu">
      <div class="top">
        <a class="brand" href="${root}">${mark()}<span class="wordmark">Promptinspo</span></a>
        <button class="icon-btn" type="button" data-x aria-label="Close menu">${icon.close}</button>
      </div>
      <nav>
        <a href="${root}">Library</a>
        <a href="${root}backgrounds/">Backgrounds</a>
        <a href="${root}mcp/">MCP</a>
        <a href="${root}pricing/">Pricing</a>
        <a href="${root}submit/">Submit</a>
        <a href="${root}contact/">Contact</a>
        ${s ? `<a href="${root}account/">Account</a>` : ''}
      </nav>
      <div class="foot">
        ${s
          ? `${isPro() ? '' : `<a class="btn btn-primary btn-lg btn-block" href="${root}pricing/"><span>Upgrade to Premium</span></a>`}
             <button class="btn btn-glass btn-lg btn-block" type="button" data-out>Sign out</button>`
          : `<a class="btn btn-primary btn-lg btn-block" href="${root}pricing/"><span>Get Premium</span></a>
             <a class="btn btn-glass btn-lg btn-block" href="${root}signin/">Sign in</a>`}
      </div>
    </div>`);
    document.body.append(sheet);
    sheet.querySelector('[data-x]')!.addEventListener('click', close);
    sheet.querySelector('[data-out]')?.addEventListener('click', async () => { await api.signOut(); close(); toast('Signed out'); });
    sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    document.body.classList.add('locked');
    btn.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => sheet!.classList.add('open'));
  });
}

export function initShell() {
  document.documentElement.dataset.root ||= root;
  initPalette();
  const header = $('[data-header]');
  const onScroll = () => header?.classList.toggle('scrolled', scrollY > 4);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  renderAccount();
  addEventListener('pi:session', renderAccount);
  mobileMenu();
  lightAll();
  // The band's call to action is for visitors who don't have Premium yet.
  const cta = () => document.querySelectorAll<HTMLElement>('[data-top-cta]').forEach((a) => { a.hidden = isPro(); });
  cta();
  addEventListener('pi:session', cta);
  // Every page but the library opens on the night meadow (the library picks its band).
  document.querySelectorAll<HTMLElement>('.page-band.is-meadow').forEach(createMeadow);
}

/* ---------- Auth modal ---------- */

type AuthMode = 'signup' | 'signin' | 'reset';

/** Sign up or sign in without leaving the page. Resolves true when signed in. */
export function authModal(opts: { mode?: AuthMode; design?: Design; title?: string; sub?: string } = {}): Promise<boolean> {
  let mode: AuthMode = opts.mode ?? 'signup';
  let signedIn = false;
  const art = opts.design?.cover ? `<div class="art"><img src="${coverUrl(opts.design)}" alt=""></div>` : '';
  const m = modal(`${art}<div data-body></div>`, { label: 'Sign in' });
  const body = $('[data-body]', m.box);

  const draw = () => {
    if (mode === 'reset') {
      body.innerHTML = `
        <h2>Reset your password</h2>
        <p class="sub">We'll email you a link to choose a new one.</p>
        <form class="form-stack" novalidate>
          <div class="field"><label for="m-email">Email</label><input class="input" id="m-email" name="email" type="email" autocomplete="email" placeholder="you@studio.com"></div>
          <button class="btn btn-primary btn-lg btn-block" type="submit"><span>Send reset link</span></button>
        </form>
        <p class="switch-line"><button type="button" data-mode="signin">Back to sign in</button></p>`;
    } else {
      const up = mode === 'signup';
      body.innerHTML = `
        <h2>${esc(opts.title ?? (up ? 'Create your free account' : 'Welcome back'))}</h2>
        <p class="sub">${esc(opts.sub ?? (up ? 'Save designs, and copy the prompts of every free design.' : 'Sign in to pick up where you left off.'))}</p>
        <div class="providers">
          <button class="provider" type="button" data-provider="google"><span>${icon.google}</span><span>Continue with Google</span></button>
          <button class="provider" type="button" data-provider="github"><span>${icon.github}</span><span>Continue with GitHub</span></button>
        </div>
        <div class="or">or</div>
        <form class="form-stack" novalidate>
          ${up ? '<div class="field"><label for="m-name">Name</label><input class="input" id="m-name" name="name" autocomplete="name" placeholder="Your name"></div>' : ''}
          <div class="field"><label for="m-email">Email</label><input class="input" id="m-email" name="email" type="email" autocomplete="email" placeholder="you@studio.com"></div>
          <div class="field"><div class="field-label"><label for="m-pass">Password</label>${up ? '' : '<a href="#" data-mode="reset">Forgot?</a>'}</div>
            <input class="input" id="m-pass" name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" placeholder="${up ? 'At least 8 characters' : '••••••••'}"></div>
          <button class="btn btn-primary btn-lg btn-block" type="submit"><span>${up ? 'Create account' : 'Sign in'}</span></button>
        </form>
        <p class="switch-line">${up ? 'Already have an account? <button type="button" data-mode="signin">Sign in</button>' : 'New here? <button type="button" data-mode="signup">Create an account</button>'}</p>`;
    }
    body.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  };

  body.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    const sw = t.closest<HTMLElement>('[data-mode]');
    if (sw) { e.preventDefault(); mode = sw.dataset.mode as AuthMode; draw(); return; }
    const p = t.closest<HTMLElement>('[data-provider]');
    if (p) {
      await busy(p, api.signInWith(p.dataset.provider as 'google' | 'github'));
      signedIn = true; m.close();
    }
  });
  body.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const btn = form.querySelector<HTMLElement>('[type=submit]');
    if (mode === 'reset') {
      const v = validate(form, { email: rules.email });
      if (!v) return;
      await busy(btn, api.requestPasswordReset(v.email));
      body.innerHTML = `<h2>Check your inbox</h2><p class="sub">If there's an account for <strong>${esc(v.email)}</strong>, a reset link is on its way.</p>
        <button class="btn btn-glass btn-lg btn-block" type="button" data-mode="signin">Back to sign in</button>`;
      return;
    }
    const v = validate(form, mode === 'signup'
      ? { name: () => null, email: rules.email, password: rules.password }
      : { email: rules.email, password: rules.required('Password') });
    if (!v) return;
    try {
      await busy(btn, mode === 'signup' ? api.signUp(v.name, v.email, v.password) : api.signIn(v.email, v.password));
      signedIn = true;
      m.close();
      toast(mode === 'signup' ? 'Welcome to Promptinspo' : 'Signed in');
    } catch (err) {
      const f = form.querySelector('#m-pass')?.closest('.field');
      f?.classList.add('invalid');
      f?.append(el(`<p class="field-error">${esc((err as Error).message)}</p>`));
    }
  });
  draw();
  return m.closed.then(() => signedIn);
}

/* ---------- Upgrade modal ---------- */

export function checkoutUrl(term: Term, design?: Design) {
  const q = new URLSearchParams({ term });
  if (design) q.set('d', design.slug);
  return `${root}checkout/?${q}`;
}

export function upgradeModal(d?: Design, kind: 'prompt' | 'code' = 'prompt') {
  let term: Term = 'life';
  const what = kind === 'code' ? 'source code' : 'prompt';
  const m = modal(`
    ${d?.cover ? `<div class="art"><img src="${coverUrl(d)}" alt=""></div>` : ''}
    <h2>${d ? `Get the ${what} behind ${esc(d.name)}` : 'Go Premium'}</h2>
    <p class="sub">Premium opens every prompt and the full source code of every design in the library, including everything we add.</p>
    <div class="upgrade-box">
      <div class="segmented" role="tablist" aria-label="Term">
        ${termOrder.map((id) => `<button type="button" role="tab" aria-selected="${id === term}" data-term="${id}">${esc(terms[id].name)}${off(terms[id]) && id === 'life' ? ` <span class="save">−${off(terms[id])}%</span>` : ''}</button>`).join('')}
      </div>
      <div class="upgrade-price"><s data-was></s><strong data-price></strong><span data-per></span></div>
      <ul class="ticks" data-feats></ul>
    </div>
    <a class="btn btn-primary btn-lg btn-block" data-go><span data-go-label></span></a>
    <p class="switch-line"><a href="${root}pricing/">Compare plans</a>${session() ? '' : ' · <button type="button" data-signin>Sign in</button>'}</p>
  `, { label: 'Upgrade to Premium' });
  const seg = $('.segmented', m.box);
  const place = segmented(seg);
  const draw = () => {
    const t = terms[term];
    $('[data-was]', m.box).textContent = t.was ? money(t.was) : '';
    $('[data-price]', m.box).textContent = money(t.price);
    $('[data-per]', m.box).textContent = term === 'life' ? 'once, yours for good' : `/ ${t.per}, cancel any time`;
    $('[data-feats]', m.box).innerHTML = termFeatures(t).map((f) => `<li>${icon.check}<span>${esc(f)}</span></li>`).join('');
    $('[data-go-label]', m.box).textContent = term === 'life' ? 'Continue with Lifetime' : `Continue with ${t.name}`;
    $<HTMLAnchorElement>('[data-go]', m.box).href = checkoutUrl(term, d);
  };
  seg.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-term]');
    if (!b) return;
    term = b.dataset.term as Term;
    seg.querySelectorAll('[data-term]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    place();
    draw();
  });
  m.box.querySelector('[data-signin]')?.addEventListener('click', async () => {
    m.close();
    await m.closed;
    if (await authModal({ mode: 'signin' }) && d && canUse(d)) toast('You have access to this design');
  });
  draw();
}

/* ---------- Copy and download ---------- */

async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return; } catch { /* fall back */ }
  const t = el<HTMLTextAreaElement>('<textarea style="position:fixed;opacity:0;pointer-events:none"></textarea>');
  t.value = text;
  document.body.append(t);
  t.select();
  document.execCommand('copy');
  t.remove();
}

/** Copy the prompt or download the code, going through sign-up or upgrade first if needed. */
export async function useDesign(d: Design, kind: 'prompt' | 'code', btn?: HTMLElement | null) {
  if (!session()) {
    if (d.access === 'pro') { upgradeModal(d, kind); return false; }
    const ok = await authModal({
      design: d,
      title: kind === 'code' ? `Sign up to download ${d.name}` : `Sign up to copy this prompt`,
      sub: `${d.name} is free. Create an account and its prompt and code are yours.`,
    });
    if (!ok) return false;
  }
  if (!canUse(d)) { upgradeModal(d, kind); return false; }
  try {
    if (kind === 'prompt') {
      const text = await busy(btn ?? null, api.getPrompt(d.slug));
      await copyText(text);
      record(d.slug, 'prompt');
      toast('Prompt copied');
    } else {
      const url = await busy(btn ?? null, api.getSourceUrl(d.slug));
      const a = el<HTMLAnchorElement>(`<a href="${url}" download="${d.slug}.zip" hidden></a>`);
      document.body.append(a);
      a.click();
      a.remove();
      record(d.slug, 'code');
      toast(`Downloading ${d.name}`, icon.download);
    }
    return true;
  } catch (err) {
    toast((err as Error).message, icon.close);
    return false;
  }
}
