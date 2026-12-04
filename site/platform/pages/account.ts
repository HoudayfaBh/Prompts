// Account: membership and billing, saved designs, activity, settings.
import * as api from '../api';
import { card } from '../card';
import { bySlug, coverUrl, formatDate, root, type Design } from '../catalog';
import { money, plans, terms } from '../plans';
import { activity, initials, isPro, planName, savedList, session, type Session } from '../session';
import { initShell, useDesign } from '../shell';
import { $, busy, el, esc, icon, mark, modal, rules, segmented, toast, validate } from '../ui';
import '../library.css';
import '../pages.css';

initShell();

type Tab = 'membership' | 'saved' | 'activity' | 'settings';
const TABS: Record<Tab, string> = { membership: 'Membership', saved: 'Saved', activity: 'Activity', settings: 'Settings' };
const main = $('[data-account-page]');
const aura = main.querySelector('.aura')!;
let tab: Tab = (location.hash.slice(1) as Tab) in TABS ? (location.hash.slice(1) as Tab) : 'membership';

const ago = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return formatDate(iso.slice(0, 10));
};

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

function render() {
  const s = session();
  if (!s) {
    main.replaceChildren(aura, el(`<section class="panel gate">
      <img class="logo-glass" src="${root}brand/logo-glass.png" alt="">
      <h1 class="display h2">Your account lives here</h1>
      <p class="muted">Sign in to see your membership, the designs you've saved and everything you've copied.</p>
      <div class="actions"><a class="btn btn-primary btn-lg" href="${root}signin/?next=account"><span>Sign in</span></a><a class="btn btn-glass btn-lg" href="${root}signup/?next=account">Create an account</a></div>
    </section>`));
    return;
  }
  main.replaceChildren(aura, el(`<div>
    <header class="acct-head">
      <span class="avatar${isPro() ? ' is-pro' : ''}">${esc(initials(s))}</span>
      <div>
        <h1>${esc(s.name)} <span class="badge ${isPro() ? 'badge-pro' : 'badge-quiet'}">${planName(s.plan)}</span></h1>
        <p>${esc(s.email)} · Member since ${formatDate(s.since)}</p>
      </div>
    </header>
    <div class="segmented acct-tabs" role="tablist" aria-label="Account">
      ${(Object.keys(TABS) as Tab[]).map((t) => `<button type="button" role="tab" data-tab="${t}" aria-selected="${t === tab}">${TABS[t]}</button>`).join('')}
    </div>
    <div data-pane></div>
  </div>`));
  const seg = $('.acct-tabs', main);
  const place = segmented(seg);
  seg.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
    if (!b) return;
    tab = b.dataset.tab as Tab;
    history.replaceState(null, '', `#${tab}`);
    seg.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    place();
    pane();
  });
  pane();
}

function pane() {
  const s = session()!;
  const box = $('[data-pane]', main);
  if (tab === 'membership') box.replaceChildren(membership(s));
  if (tab === 'saved') box.replaceChildren(saved());
  if (tab === 'activity') box.replaceChildren(activityPane());
  if (tab === 'settings') box.replaceChildren(settings(s));
}

/* ---------- Membership ---------- */

function membership(s: Session) {
  if (!isPro()) {
    const p = plans.pro;
    return el(`<div class="acct-grid">
      <section class="panel box membership-card wide">
        ${mark('mark-bg')}
        <div class="upsell">
          <div>
            <span class="label">You're on Free</span>
            <h2 class="display h2" style="margin:12px 0 10px">Open every prompt.</h2>
            <p class="muted" style="max-width:46ch">Premium opens the prompt and full source code of every design in the library, for 3 months from ${money(terms.quarter.price)}, or for good from ${money(terms.life.price)}.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn-primary btn-lg" href="${root}checkout/?term=life"><span>Upgrade to Premium</span></a><a class="btn btn-glass btn-lg" href="${root}pricing/">Compare plans</a></div>
        </div>
        <ul class="ticks" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));padding-top:20px;border-top:1px solid var(--line)">${p.features.map((f) => `<li>${icon.check}<span>${esc(f)}</span></li>`).join('')}</ul>
      </section>
      <section class="panel box"><h2>What Free includes</h2><ul class="ticks" style="margin-top:14px">${plans.free.features.map((f) => `<li>${icon.check}<span>${esc(f)}</span></li>`).join('')}</ul></section>
      <section class="panel box"><h2>Free designs</h2><p class="muted">Their prompt and code are already yours.</p><a class="btn btn-glass btn-sm" style="margin-top:16px" href="${root}?access=free">See free designs</a></section>
    </div>`);
  }
  const p = plans[s.plan];
  const t = terms[s.term ?? 'year'];
  const life = t.id === 'life';
  const ending = !!s.cancelAt;
  const node = el(`<div class="acct-grid">
    <section class="panel box membership-card">
      ${mark('mark-bg')}
      <div class="row-between"><span class="label">Your plan</span>${ending ? '<span class="badge badge-ending">Ending</span>' : '<span class="badge badge-live">Active</span>'}</div>
      <div class="plan-line"><strong>${p.name}</strong><span>${life ? `Lifetime · paid ${money(t.price)} once` : `${money(t.price)} ${t.id === 'year' ? 'a year' : 'every 3 months'}`}</span></div>
      ${ending ? `<div class="notice">${icon.lock}<span>Your plan ends on ${formatDate(s.cancelAt!)}. Until then, everything stays open.</span></div>` : ''}
      <dl class="facts">
        <div><dt>Term</dt><dd>${esc(t.name)}</dd></div>
        <div><dt>${ending ? 'Ends' : 'Renews'}</dt><dd>${life ? 'Never' : s.renews ? formatDate(ending ? s.cancelAt! : s.renews) : '—'}</dd></div>
        <div><dt>Since</dt><dd>${s.subscribed ? formatDate(s.subscribed) : '—'}</dd></div>
      </dl>
      <div class="actions">
        ${life ? `<a class="btn btn-glass" href="${root}">Explore the library</a>`
          : ending ? '<button class="btn btn-primary" type="button" data-resume><span>Keep my plan</span></button>' : `<a class="btn btn-glass" href="${root}pricing/">Change plan</a>`}
        ${life || ending ? '' : '<button class="btn btn-quiet" type="button" data-cancel>Cancel plan</button>'}
      </div>
    </section>
    <section class="panel box">
      <h2>Payment method</h2>
      <p class="muted">${life ? 'Used for your one payment.' : 'Charged on each renewal.'}</p>
      <div class="pm">
        <span class="cardmark">${esc((s.card?.brand ?? 'Card').toUpperCase().slice(0, 4))}</span>
        <div><strong>${s.card?.last4 ? `•••• ${esc(s.card.last4)}` : esc(s.card?.brand ?? 'Card')}</strong><span>${s.card?.exp ? `Expires ${esc(s.card.exp)}` : 'Wallet'}</span></div>
        <button class="btn btn-glass btn-sm" type="button" data-card>Update</button>
      </div>
    </section>
    <section class="panel box wide">
      <h2>Invoices</h2>
      <div class="rows">${invoices(s).map((i) => `<div class="r"><span>${formatDate(i.date)}</span><span>${money(i.amount)}</span><span class="st">Paid</span><a href="#" data-invoice>${icon.download}PDF</a></div>`).join('') || '<p class="muted" style="padding-top:12px">No invoices yet.</p>'}</div>
    </section>
  </div>`);

  node.querySelector('[data-cancel]')?.addEventListener('click', () => {
    const m = modal(`
      <h2>Cancel ${p.name}?</h2>
      <p class="sub">You'll keep everything ${p.name} opens until ${formatDate(s.renews!)}. After that, prompts and code of Premium designs lock again; your saved designs stay.</p>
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
  node.querySelector('[data-card]')?.addEventListener('click', () => updateCard());
  node.querySelectorAll('[data-invoice]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); toast('Invoices download once billing is connected', icon.download); }));
  return node;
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

/* ---------- Saved ---------- */

function saved() {
  const list = savedList().map((slug) => bySlug.get(slug)).filter(Boolean) as Design[];
  if (!list.length) {
    return el(`<div class="empty panel" style="padding:70px 20px">
      <span class="orb" aria-hidden="true"></span>
      <h3>Nothing saved yet</h3>
      <p>Tap the heart on any design and it gathers here, on every device you sign in on.</p>
      <a class="btn btn-glass" href="${root}">Browse the library</a>
    </div>`);
  }
  const ul = el('<ul class="grid" style="margin-top:0"></ul>');
  ul.append(...list.map((d) => card(d)));
  return ul;
}

addEventListener('pi:saved', () => { if (tab === 'saved' && session()) pane(); });

/* ---------- Activity ---------- */

function activityPane() {
  const list = activity().filter((a) => bySlug.has(a.slug));
  if (!list.length) {
    return el(`<div class="empty panel" style="padding:70px 20px">
      <span class="orb" aria-hidden="true"></span>
      <h3>No activity yet</h3>
      <p>Prompts you copy and code you download are listed here, so you can find them again.</p>
      <a class="btn btn-glass" href="${root}">Browse the library</a>
    </div>`);
  }
  const node = el(`<section class="panel box"><div class="activity">${list.map((a) => {
    const d = bySlug.get(a.slug)!;
    return `<div class="a">
      <a href="${root}?d=${d.slug}"><img src="${coverUrl(d)}" alt=""></a>
      <div><strong>${esc(d.name)}</strong><span>${a.kind === 'prompt' ? 'Copied the prompt' : 'Downloaded the code'} · ${ago(a.at)}</span></div>
      <button class="btn btn-glass btn-sm" type="button" data-again="${a.slug}:${a.kind}">${a.kind === 'prompt' ? `${icon.copy}<span>Copy again</span>` : `${icon.download}<span>Download</span>`}</button>
    </div>`;
  }).join('')}</div></section>`);
  node.addEventListener('click', async (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-again]');
    if (!b) return;
    const [slug, kind] = b.dataset.again!.split(':');
    await useDesign(bySlug.get(slug)!, kind as 'prompt' | 'code', b);
  });
  return node;
}

/* ---------- Settings ---------- */

function settings(s: Session) {
  const node = el(`<div class="settings">
    <section class="panel box">
      <h2>Profile</h2>
      <form data-profile novalidate style="margin-top:16px">
        <div class="two">
          <div class="field"><label for="s-name">Name</label><input class="input" id="s-name" name="name" value="${esc(s.name)}" autocomplete="name"></div>
          <div class="field"><label for="s-email">Email</label><input class="input" id="s-email" name="email" type="email" value="${esc(s.email)}" autocomplete="email"></div>
        </div>
        <div class="actions"><button class="btn btn-light" type="submit">Save changes</button></div>
      </form>
    </section>
    <section class="panel box">
      <h2>Password</h2>
      <form data-password novalidate style="margin-top:16px">
        <div class="two">
          <div class="field"><label for="s-cur">Current password</label><input class="input" id="s-cur" name="current" type="password" autocomplete="current-password"></div>
          <div class="field"><label for="s-new">New password</label><input class="input" id="s-new" name="next" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>
        </div>
        <div class="actions"><button class="btn btn-light" type="submit">Update password</button></div>
      </form>
    </section>
    <section class="panel box danger">
      <div class="row-between">
        <div><h2>Delete account</h2><p class="muted">Removes your account, saved designs and activity. ${isPro() ? 'Cancel your plan first.' : 'This can’t be undone.'}</p></div>
        <button class="btn btn-danger" type="button" data-delete ${isPro() && !s.cancelAt ? 'disabled' : ''}>Delete account</button>
      </div>
    </section>
  </div>`);
  node.querySelector('[data-profile]')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    const v = validate(f, { name: rules.required('Name'), email: rules.email });
    if (!v) return;
    await busy(f.querySelector<HTMLElement>('[type=submit]'), api.updateProfile(v));
    toast('Profile saved');
  });
  node.querySelector('[data-password]')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    const v = validate(f, { current: rules.required('Current password'), next: rules.password });
    if (!v) return;
    await busy(f.querySelector<HTMLElement>('[type=submit]'), api.changePassword(v.current, v.next));
    f.reset();
    toast('Password updated');
  });
  node.querySelector('[data-delete]')!.addEventListener('click', () => {
    const m = modal(`
      <h2>Delete your account?</h2>
      <p class="sub">Your account, saved designs and activity are removed for good. Type <strong style="color:var(--text)">DELETE</strong> to confirm.</p>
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
  });
  return node;
}

render();
addEventListener('pi:session', render);
addEventListener('hashchange', () => {
  const t = location.hash.slice(1) as Tab;
  if (t in TABS && t !== tab) { tab = t; render(); }
});
