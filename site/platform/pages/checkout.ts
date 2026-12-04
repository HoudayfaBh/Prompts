// Checkout. The card form is a design stand-in for the payment provider's
// own fields (for example an embedded card element); see api.subscribe().
import * as api from '../api';
import { bySlug, coverUrl, formatDate, root } from '../catalog';
import { money, off, renewsOn, termFrom, termOrder, terms } from '../plans';
import { initials, session, type Term } from '../session';
import { authModal, initShell } from '../shell';
import { $, busy, el, esc, icon, rules, validate } from '../ui';
import '../pages.css';

initShell();

const params = new URLSearchParams(location.search);
let term: Term = termFrom(params.get('term') ?? params.get('cycle'));
const design = bySlug.get(params.get('d') ?? '');
const main = $('[data-checkout]');
let paying = false;


const backHref = design ? `${root}?d=${design.slug}` : `${root}pricing/`;

function render() {
  const s = session();
  if (s?.plan === 'pro' && (s.term === term || s.term === 'life')) {
    main.innerHTML = `<div class="success">
      <img class="logo-glass" src="${root}brand/logo-glass.png" alt="">
      <h1 class="display">You already have Premium${s.term === 'life' ? ' for life' : ''}</h1>
      <p>Everything it opens is yours. Change or cancel your plan from your account.</p>
      <div class="actions"><a class="btn btn-primary btn-lg" href="${root}"><span>Explore the library</span></a><a class="btn btn-glass btn-lg" href="${root}account/#membership">Manage membership</a></div>
    </div>`;
    return;
  }
  main.innerHTML = `
    <aside class="panel summary">
      <a class="back" href="${backHref}">${icon.arrowLeft}${design ? `Back to ${esc(design.name)}` : 'Back to pricing'}</a>
      <h1>Your plan</h1>
      <div class="plan-pick" data-pick>
        ${termOrder.map((id) => { const t = terms[id]; return `<label class="plan-opt">
          <input type="radio" name="term" value="${id}" ${term === id ? 'checked' : ''}>
          <span><strong>Premium, ${esc(t.name.toLowerCase())}${off(t) ? ` <em class="off">−${off(t)}%</em>` : ''}</strong><span>${esc(t.note)}</span></span>
          <span class="p">${t.was ? `<s>${money(t.was)}</s>` : ''}<strong>${money(t.price)}</strong><span>${t.id === 'life' ? 'once' : `/ ${esc(t.per)}`}</span></span>
        </label>`; }).join('')}
      </div>
      ${design ? `<div class="unlocks"><img src="${coverUrl(design)}" alt=""><div><strong>${esc(design.name)}</strong><span>Its prompt and code unlock the moment you subscribe.</span></div></div>` : ''}
      <div class="lines">
        <div><span data-line></span><span data-sub></span></div>
        <div><span>Tax</span><span>Calculated with your address</span></div>
        <div class="total"><span>Due today</span><span data-total></span></div>
      </div>
      <p class="renew" data-renew></p>
    </aside>

    <form class="pay" novalidate>
      <section>
        <h2><span class="no">1</span>Account</h2>
        ${s ? `<div class="signed-as"><span class="avatar">${esc(initials(s))}</span><strong>${esc(s.email)}</strong><span>Signed in</span></div>`
          : `<div class="card-fields">
              <div class="field full"><label for="c-email">Email</label><input class="input" id="c-email" name="email" type="email" autocomplete="email" placeholder="you@studio.com"></div>
              <div class="field full"><label for="c-pass">Choose a password</label><input class="input" id="c-pass" name="password" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>
            </div>
            <p class="field-hint">Already have an account? <a href="#" data-signin style="color:var(--text)">Sign in</a></p>`}
      </section>

      <section>
        <h2><span class="no">2</span>Payment</h2>
        <div class="express">
          <button type="button" data-express="apple"><span>${icon.apple}</span><span>Pay</span></button>
          <button type="button" class="gpay" data-express="google"><span>${icon.google}</span><span>Pay</span></button>
        </div>
        <div class="or" style="margin:6px 0">or pay by card</div>
        <div class="card-fields">
          <div class="field full"><label for="c-num">Card number</label>
            <div class="card-num"><input class="input" id="c-num" name="number" inputmode="numeric" autocomplete="cc-number" placeholder="1234 1234 1234 1234" maxlength="23">
            <span class="brands" aria-hidden="true"><i class="visa">VISA</i><i class="mc">MC</i><i class="amex">AMEX</i></span></div></div>
          <div class="field"><label for="c-exp">Expiry</label><input class="input" id="c-exp" name="exp" inputmode="numeric" autocomplete="cc-exp" placeholder="MM / YY" maxlength="7"></div>
          <div class="field"><label for="c-cvc">Security code</label><input class="input" id="c-cvc" name="cvc" inputmode="numeric" autocomplete="cc-csc" placeholder="CVC" maxlength="4"></div>
          <div class="field full"><label for="c-name">Name on card</label><input class="input" id="c-name" name="cardname" autocomplete="cc-name" placeholder="Full name" value="${esc(s?.name ?? '')}"></div>
          <div class="field"><label for="c-country">Country</label><select class="select" id="c-country" name="country" autocomplete="country">
            ${['United States', 'United Kingdom', 'Canada', 'Germany', 'France', 'Netherlands', 'Spain', 'Italy', 'Sweden', 'Australia', 'United Arab Emirates', 'Saudi Arabia', 'Morocco', 'Other'].map((c) => `<option>${c}</option>`).join('')}
          </select></div>
          <div class="field"><label for="c-zip">Postal code</label><input class="input" id="c-zip" name="zip" autocomplete="postal-code" placeholder="Postal code"></div>
        </div>
      </section>

      <div class="submit-row">
        <button class="btn btn-primary btn-lg btn-block" type="submit"><span data-pay></span></button>
        <p class="legal">${icon.lock}<span>Payments are encrypted and handled by our payment provider; we never see your full card number.<span data-legal-cancel> Cancel any time from your account.</span></span></p>
      </div>
    </form>`;
  wire();
  totals();
}

function totals() {
  const t = terms[term];
  const renews = renewsOn(term);
  $('[data-line]', main).textContent = `Premium, ${t.name.toLowerCase()}`;
  $('[data-sub]', main).textContent = money(t.price);
  $('[data-total]', main).textContent = money(t.price);
  $('[data-renew]', main).textContent = renews
    ? `Renews on ${formatDate(renews)} at ${money(t.price)} ${term === 'year' ? 'a year' : 'every 3 months'}. Cancel any time.`
    : `One payment. No renewals: Premium is yours for good${t.was ? `, at ${off(t)}% off while the launch offer lasts` : ''}.`;
  $('[data-pay]', main).textContent = renews ? `Subscribe · ${money(t.price)}` : `Pay once · ${money(t.price)}`;
  ($('[data-legal-cancel]', main) as HTMLElement).hidden = !renews;
  const q = new URLSearchParams({ term });
  if (design) q.set('d', design.slug);
  history.replaceState(null, '', `?${q}`);
}

function brand(num: string) {
  if (/^4/.test(num)) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(num)) return 'mc';
  if (/^3[47]/.test(num)) return 'amex';
  return '';
}

function wire() {
  $('[data-pick]', main).addEventListener('change', (e) => { term = (e.target as HTMLInputElement).value as Term; totals(); });

  const num = $<HTMLInputElement>('#c-num', main);
  num.addEventListener('input', () => {
    const digits = num.value.replace(/\D/g, '').slice(0, 19);
    const b = brand(digits);
    num.value = (b === 'amex' ? digits.replace(/^(\d{0,4})(\d{0,6})(\d{0,5}).*/, '$1 $2 $3') : digits.replace(/(\d{4})(?=\d)/g, '$1 ')).trim();
    const brands = $('.brands', main);
    if (b) brands.dataset.brand = b; else delete brands.dataset.brand;
  });
  const exp = $<HTMLInputElement>('#c-exp', main);
  exp.addEventListener('input', (e) => {
    const deleting = (e as InputEvent).inputType?.startsWith('delete');
    const d = exp.value.replace(/\D/g, '').slice(0, 4);
    exp.value = d.length > 2 || (d.length === 2 && !deleting) ? `${d.slice(0, 2)} / ${d.slice(2)}` : d;
  });
  const cvc = $<HTMLInputElement>('#c-cvc', main);
  cvc.addEventListener('input', () => { cvc.value = cvc.value.replace(/\D/g, '').slice(0, 4); });

  main.querySelector('[data-signin]')?.addEventListener('click', async (e) => {
    e.preventDefault();
    if (await authModal({ mode: 'signin' })) render();
  });

  main.querySelectorAll<HTMLElement>('[data-express]').forEach((b) => b.addEventListener('click', async () => {
    const form = main.querySelector('form') as HTMLFormElement;
    const acct = session() ? {} : validate(form, { email: rules.email, password: rules.password });
    if (!acct) return;
    paying = true;
    await busy(b, api.subscribe(term, { brand: b.dataset.express === 'apple' ? 'Apple Pay' : 'Google Pay', last4: '', exp: '' }, acct.email ? { email: acct.email } : undefined));
    done();
  }));

  main.querySelector('form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const v = validate(form, {
      ...(session() ? {} : { email: rules.email, password: rules.password }),
      number: (x) => (x.replace(/\D/g, '').length >= 15 ? null : 'Enter the full card number.'),
      exp: (x) => {
        const m = x.match(/^(\d{2}) \/ (\d{2})$/);
        if (!m || +m[1] < 1 || +m[1] > 12) return 'Enter the expiry as MM / YY.';
        const end = new Date(2000 + +m[2], +m[1], 1);
        return end > new Date() ? null : 'This card has expired.';
      },
      cvc: (x) => (/^\d{3,4}$/.test(x) ? null : 'Enter the 3 or 4 digit code.'),
      cardname: rules.required('Name on card'),
      zip: rules.required('Postal code'),
    });
    if (!v) return;
    const digits = v.number.replace(/\D/g, '');
    const b = brand(digits);
    paying = true;
    await busy(form.querySelector<HTMLElement>('[type=submit]'), api.subscribe(term,
      { brand: b === 'mc' ? 'Mastercard' : b === 'amex' ? 'Amex' : 'Visa', last4: digits.slice(-4), exp: v.exp.replace(/\s/g, '') },
      v.email ? { email: v.email, name: v.cardname } : undefined));
    done();
  });
}

function done() {
  main.replaceChildren(el(`<div class="success">
    <img class="logo-glass" src="${root}brand/logo-glass.png" alt="">
    <span class="label">Welcome to Premium${term === 'life' ? ', for life' : ''}</span>
    <h1 class="display">Everything is <span class="glow-text">open.</span></h1>
    <p>Every prompt and the full source code of every design are yours${term === 'life' ? ', and every design we add from now on' : ''}. A receipt is on its way to ${esc(session()?.email ?? 'your inbox')}.</p>
    <div class="actions">
      ${design ? `<a class="btn btn-primary btn-lg" href="${root}?d=${design.slug}"><span>Back to ${esc(design.name)}</span></a>` : `<a class="btn btn-primary btn-lg" href="${root}"><span>Explore the library</span></a>`}
      <a class="btn btn-glass btn-lg" href="${root}account/#membership">Your membership</a>
    </div>
  </div>`));
  scrollTo({ top: 0 });
}

render();
addEventListener('pi:session', () => { if (!paying && !main.querySelector('.success')) render(); });
