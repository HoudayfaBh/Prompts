// Account: one calm column. Who you are, your membership, then grouped rows
// (billing, profile, sign out). Every change opens a small dialog, so the
// page stays short. Saved designs are the second view (#saved).
import * as api from '../api';
import { card, frostGem } from '../card';
import { bySlug, catalog, formatDate, root, type Design } from '../catalog';
import { money, plans, terms } from '../plans';
import { initials, isPro, savedList, session, type Session } from '../session';
import { initShell } from '../shell';
import { $, busy, el, esc, icon, mark, modal, rules, segmented, toast, validate } from '../ui';
import '../library.css';
import '../pages.css';

initShell();

type View = 'account' | 'saved';
const main = $('[data-account-page]');
const aura = main.querySelector('.aura')!;
const viewOf = (hash: string): View => (hash.slice(1) === 'saved' ? 'saved' : 'account');
let view: View = viewOf(location.hash);
/** The category the saved designs are filtered by ('all' or a type key). */
let kind = 'all';

const firstName = (s: Session) => s.name.trim().split(/\s+/)[0] || 'there';

function invoices(s: Session) {
  if (!s.subscribed || !s.term) return [];
  const t = terms[s.term];
  if (s.term === 'life') return [{ date: s.subscribed, amount: t.price }];
  const out: { date: string; amount: number }[] = [];
  const d = new Date(`${s.subscribed}T12:00:00`);
  while (d <= new Date() && out.length < 12) {
    out.unshift({ date: d.toISOString().slice(0, 10), amount: t.price });
    if (s.term === 'year') d.setFullYear(d.getFullYear() + 1); else d.setMonth(d.getMonth() + 3);
  }
  return out;
}

const row = (title: string, value: string, button: string) =>
  `<div class="set-row"><div class="t"><strong>${title}</strong><span>${value}</span></div>${button}</div>`;

function render() {
  const s = session();
  if (!s) {
    main.replaceChildren(aura, el(`<section class="panel gate">
      <img class="logo-glass" src="${root}brand/logo-glass.png" alt="">
      <h1 class="display h2">Your <em>account</em></h1>
      <p class="muted">Sign in to manage your membership and see the designs you've saved.</p>
      <div class="actions"><a class="btn btn-primary btn-lg" href="${root}signin/?next=account"><span>Sign in</span></a><a class="btn btn-glass btn-lg" href="${root}signup/?next=account">Create an account</a></div>
    </section>`));
    return;
  }
  const n = savedList().filter((x) => bySlug.has(x)).length;
  main.replaceChildren(aura, el(`<div class="acct">
    <header class="acct-head">
      <span class="avatar${isPro() ? ' is-pro' : ''}" aria-hidden="true">${esc(initials(s))}</span>
      <div class="who">
        <h1 class="display">Hi, <em>${esc(firstName(s))}</em></h1>
        <p>${esc(s.email)} · Member since ${formatDate(s.since)}</p>
      </div>
      <div class="segmented acct-tabs" role="tablist" aria-label="Account">
        <button type="button" role="tab" data-view="account" aria-selected="${view === 'account'}">Account</button>
        <button type="button" role="tab" data-view="saved" aria-selected="${view === 'saved'}">Saved${n ? ` <span class="count">${n}</span>` : ''}</button>
      </div>
    </header>
    <div class="acct-body" data-body></div>
  </div>`));
  const seg = $('.acct-tabs', main);
  const place = segmented(seg);
  seg.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-view]');
    if (!b || b.dataset.view === view) return;
    view = b.dataset.view as View;
    history.replaceState(null, '', view === 'saved' ? '#saved' : location.pathname + location.search);
    seg.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    place();
    body();
  });
  body();
}

function body() {
  const s = session()!;
  $('[data-body]', main).replaceChildren(...(view === 'saved' ? [saved()] : account(s)));
}

/* ---------- Account ---------- */

function account(s: Session) {
  return [membership(s), ...(isPro() ? [billing(s)] : []), profile(s), leave(s)];
}

function membership(s: Session) {
  if (!isPro()) {
    const node = el(`<section class="acct-plan is-free" aria-label="Membership">
      <div class="acct-plan-top"><span class="label">Membership</span></div>
      <div class="acct-plan-main">
        <div>
          <div class="acct-plan-name">Free</div>
          <p class="acct-plan-sub">Prompt and code of the free designs. Premium opens every one, from ${money(terms.quarter.price)}.</p>
        </div>
        <div class="acct-plan-actions">
          <a class="btn btn-primary" href="${root}checkout/?term=life"><span>Upgrade to Premium</span></a>
          <a class="btn btn-quiet" href="${root}pricing/">Compare plans</a>
        </div>
      </div>
    </section>`);
    return node;
  }
  const p = plans[s.plan];
  const t = terms[s.term ?? 'year'];
  const life = t.id === 'life';
  const ending = !!s.cancelAt;
  const price = life ? `${money(t.price)}, paid once` : `${money(t.price)} ${t.id === 'year' ? 'a year' : 'every 3 months'}`;
  const when = life ? 'Never renews' : ending ? `Ends ${formatDate(s.cancelAt!)}` : s.renews ? `Renews ${formatDate(s.renews)}` : '';
  const node = el(`<section class="acct-plan" aria-label="Membership">
    ${mark('mark-bg')}
    <div class="acct-plan-top"><span class="label">Membership</span>${ending ? '<span class="badge badge-ending">Ending</span>' : '<span class="badge badge-live">Active</span>'}</div>
    <div class="acct-plan-main">
      <div>
        <div class="acct-plan-name">${frostGem()}${p.name}</div>
        <p class="acct-plan-sub">${esc(t.name)} · ${price}${when ? ` · ${when}` : ''}</p>
      </div>
      <div class="acct-plan-actions">
        ${life ? '' : ending
          ? '<button class="btn btn-primary" type="button" data-resume><span>Keep my plan</span></button>'
          : `<a class="btn btn-glass" href="${root}pricing/">Change plan</a><button class="btn btn-quiet" type="button" data-cancel>Cancel plan</button>`}
      </div>
    </div>
    ${ending ? `<div class="notice">${icon.lock}<span>Everything stays open until ${formatDate(s.cancelAt!)}.</span></div>` : ''}
  </section>`);

  node.querySelector('[data-cancel]')?.addEventListener('click', () => {
    const m = modal(`
      <h2>Cancel ${p.name}?</h2>
      <p class="sub">You keep everything ${p.name} opens until ${formatDate(s.renews!)}. After that, prompts and code of Premium designs lock again; your saved designs stay.</p>
      <div style="display:grid;gap:10px">
        <button class="btn btn-light btn-lg btn-block" type="button" data-close>Keep ${p.name}</button>
        <button class="btn btn-danger btn-lg btn-block" type="button" data-confirm>Cancel at period end</button>
      </div>`, { label: 'Cancel plan' });
    m.box.querySelector('[data-confirm]')!.addEventListener('click', async (e) => {
      await busy(e.currentTarget as HTMLElement, api.cancelSubscription());
      m.close();
      toast(`${p.name} ends on ${formatDate(s.renews!)}`);
    });
  });
  node.querySelector('[data-resume]')?.addEventListener('click', async (e) => {
    await busy(e.currentTarget as HTMLElement, api.resumeSubscription());
    toast(`${p.name} will renew as usual`);
  });
  return node;
}

function billing(s: Session) {
  const life = s.term === 'life';
  const list = invoices(s);
  const last = list[0];
  const cardLine = s.card?.last4 ? `${esc(s.card.brand)} ending ${esc(s.card.last4)}${s.card.exp ? ` · Expires ${esc(s.card.exp)}` : ''}` : esc(s.card?.brand ?? 'Wallet');
  const node = el(`<section class="set-group">
    <h2>Billing</h2>
    <div class="set-list panel">
      ${life ? '' : row('Payment method', cardLine, '<button class="btn btn-glass btn-sm" type="button" data-card>Update</button>')}
      ${row('Invoices', last ? `Last paid ${formatDate(last.date)} · ${money(last.amount)}` : 'None yet', last ? '<button class="btn btn-glass btn-sm" type="button" data-invoices>View</button>' : '')}
    </div>
  </section>`);
  node.querySelector('[data-card]')?.addEventListener('click', () => updateCard());
  node.querySelector('[data-invoices]')?.addEventListener('click', () => {
    const m = modal(`
      <h2>Invoices</h2>
      <p class="sub">Every payment for your membership.</p>
      <div class="invoices">${list.map((i) => `<div class="r"><span>${formatDate(i.date)}</span><span>${money(i.amount)}</span><a href="#" data-pdf>${icon.download}PDF</a></div>`).join('')}</div>`, { label: 'Invoices' });
    m.box.querySelectorAll('[data-pdf]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); toast('Invoices download once billing is connected', icon.download); }));
  });
  return node;
}

function profile(s: Session) {
  const node = el(`<section class="set-group">
    <h2>Profile</h2>
    <div class="set-list panel">
      ${row('Name', esc(s.name), '<button class="btn btn-glass btn-sm" type="button" data-edit="name">Edit</button>')}
      ${row('Email', esc(s.email), '<button class="btn btn-glass btn-sm" type="button" data-edit="email">Edit</button>')}
      ${row('Password', 'Used to sign in with your email', '<button class="btn btn-glass btn-sm" type="button" data-password>Change</button>')}
    </div>
  </section>`);
  node.querySelectorAll<HTMLElement>('[data-edit]').forEach((b) => b.addEventListener('click', () => editField(b.dataset.edit as 'name' | 'email', s)));
  node.querySelector('[data-password]')!.addEventListener('click', () => changePassword());
  return node;
}

function leave(s: Session) {
  const locked = isPro() && !s.cancelAt && s.term !== 'life';
  const node = el(`<section class="set-group">
    <div class="set-list panel">
      ${row('Sign out', 'On this device', '<button class="btn btn-glass btn-sm" type="button" data-signout>Sign out</button>')}
      ${row('Delete account', locked ? 'Cancel your plan first' : 'Removes your account and saved designs', `<button class="btn btn-danger btn-sm" type="button" data-delete${locked ? ' disabled' : ''}>Delete</button>`)}
    </div>
  </section>`);
  node.querySelector('[data-signout]')!.addEventListener('click', async (e) => {
    await busy(e.currentTarget as HTMLElement, api.signOut());
    location.href = root;
  });
  node.querySelector('[data-delete]')!.addEventListener('click', () => deleteAccount());
  return node;
}

/* ---------- Dialogs ---------- */

function editField(which: 'name' | 'email', s: Session) {
  const name = which === 'name';
  const m = modal(`
    <h2>${name ? 'Your name' : 'Your email'}</h2>
    <p class="sub">${name ? 'Shown on your account and invoices.' : 'Where receipts go, and what you sign in with.'}</p>
    <form class="form-stack" novalidate>
      <div class="field"><label for="e-v">${name ? 'Name' : 'Email'}</label><input class="input" id="e-v" name="v" ${name ? 'autocomplete="name"' : 'type="email" autocomplete="email"'} value="${esc(name ? s.name : s.email)}"></div>
      <button class="btn btn-primary btn-lg btn-block" type="submit"><span>Save</span></button>
    </form>`, { label: name ? 'Edit name' : 'Edit email' });
  m.box.querySelector('form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    const v = validate(f, { v: name ? rules.required('Name') : rules.email });
    if (!v) return;
    await busy(f.querySelector<HTMLElement>('[type=submit]'), api.updateProfile(name ? { name: v.v } : { email: v.v }));
    m.close();
    toast(name ? 'Name saved' : 'Email saved');
  });
}

function changePassword() {
  const m = modal(`
    <h2>Change password</h2>
    <p class="sub">Use at least 8 characters.</p>
    <form class="form-stack" novalidate>
      <div class="field"><label for="p-cur">Current password</label><input class="input" id="p-cur" name="current" type="password" autocomplete="current-password"></div>
      <div class="field"><label for="p-new">New password</label><input class="input" id="p-new" name="next" type="password" autocomplete="new-password"></div>
      <button class="btn btn-primary btn-lg btn-block" type="submit"><span>Update password</span></button>
    </form>`, { label: 'Change password' });
  m.box.querySelector('form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    const v = validate(f, { current: rules.required('Current password'), next: rules.password });
    if (!v) return;
    await busy(f.querySelector<HTMLElement>('[type=submit]'), api.changePassword(v.current, v.next));
    m.close();
    toast('Password updated');
  });
}

function updateCard() {
  const m = modal(`
    <h2>Update payment method</h2>
    <p class="sub">Your next renewal will be charged to this card.</p>
    <form class="form-stack" novalidate>
      <div class="field"><label for="u-num">Card number</label><input class="input" id="u-num" name="number" inputmode="numeric" autocomplete="cc-number" placeholder="1234 1234 1234 1234" maxlength="23"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div class="field"><label for="u-exp">Expiry</label><input class="input" id="u-exp" name="exp" placeholder="MM / YY" maxlength="7" inputmode="numeric"></div>
        <div class="field"><label for="u-cvc">CVC</label><input class="input" id="u-cvc" name="cvc" placeholder="CVC" maxlength="4" inputmode="numeric"></div>
      </div>
      <button class="btn btn-primary btn-lg btn-block" type="submit"><span>Save card</span></button>
    </form>`, { label: 'Update payment method' });
  const num = $<HTMLInputElement>('#u-num', m.box);
  num.addEventListener('input', () => { num.value = num.value.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 '); });
  const exp = $<HTMLInputElement>('#u-exp', m.box);
  exp.addEventListener('input', () => { const d = exp.value.replace(/\D/g, '').slice(0, 4); exp.value = d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d; });
  m.box.querySelector('form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    const v = validate(f, {
      number: (x) => (x.replace(/\D/g, '').length >= 15 ? null : 'Enter the full card number.'),
      exp: (x) => (/^\d{2} \/ \d{2}$/.test(x) ? null : 'Enter the expiry as MM / YY.'),
      cvc: (x) => (/^\d{3,4}$/.test(x) ? null : 'Enter the 3 or 4 digit code.'),
    });
    if (!v) return;
    const digits = v.number.replace(/\D/g, '');
    await busy(f.querySelector<HTMLElement>('[type=submit]'), api.updateCard({ brand: /^4/.test(digits) ? 'Visa' : /^3[47]/.test(digits) ? 'Amex' : 'Mastercard', last4: digits.slice(-4), exp: v.exp.replace(/\s/g, '') }));
    m.close();
    toast('Card updated');
  });
}

function deleteAccount() {
  const m = modal(`
    <h2>Delete your account?</h2>
    <p class="sub">Your account and saved designs are removed for good. Type <strong style="color:var(--text)">DELETE</strong> to confirm.</p>
    <form class="form-stack" novalidate>
      <div class="field"><input class="input" name="confirm" autocomplete="off" aria-label="Type DELETE to confirm"></div>
      <button class="btn btn-danger btn-lg btn-block" type="submit">Delete account</button>
    </form>`, { label: 'Delete account' });
  m.box.querySelector('form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    const v = validate(f, { confirm: (x) => (x === 'DELETE' ? null : 'Type DELETE in capitals.') });
    if (!v) return;
    await busy(f.querySelector<HTMLElement>('[type=submit]'), api.deleteAccount());
    m.close();
    location.href = root;
  });
}

/* ---------- Saved ---------- */

function saved() {
  const list = savedList().map((slug) => bySlug.get(slug)).filter(Boolean) as Design[];
  if (!list.length) {
    return el(`<div class="empty panel">
      <span class="orb" aria-hidden="true"></span>
      <h3>Nothing saved yet</h3>
      <p>Tap the heart on any design and it gathers here.</p>
      <a class="btn btn-glass" href="${root}">Browse the library</a>
    </div>`);
  }
  // Only the categories something was saved in, in the library's order.
  const kinds = Object.keys(catalog.types).filter((t) => list.some((d) => d.type === t));
  if (!kinds.includes(kind)) kind = 'all';
  const count = (k: string) => (k === 'all' ? list.length : list.filter((d) => d.type === k).length);
  const node = el(`<div class="saved">
    <div class="saved-bar">
      <div class="segmented saved-kinds" role="group" aria-label="Category">
        ${['all', ...kinds].map((k) => `<button type="button" data-kind="${k}" aria-pressed="${k === kind}">${k === 'all' ? 'All' : esc(catalog.types[k])} <span class="count">${count(k)}</span></button>`).join('')}
      </div>
    </div>
    <ul class="grid"></ul>
  </div>`);
  const ul = $('.grid', node);
  const fill = () => ul.replaceChildren(...list.filter((d) => kind === 'all' || d.type === kind)
    .map((d) => card(d, { sizes: '(max-width: 560px) 100vw, (max-width: 900px) 50vw, 310px' })));
  fill();
  const seg = $('.saved-kinds', node);
  requestAnimationFrame(() => {
    const place = segmented(seg);
    seg.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-kind]');
      if (!b || b.dataset.kind === kind) return;
      kind = b.dataset.kind!;
      seg.querySelectorAll('[data-kind]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      place();
      fill();
    });
  });
  return node;
}

addEventListener('pi:saved', () => { if (session()) render(); });

render();
addEventListener('pi:session', render);
addEventListener('hashchange', () => {
  const v = viewOf(location.hash);
  if (v !== view) { view = v; render(); }
});
