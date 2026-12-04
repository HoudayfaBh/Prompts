import { root } from '../catalog';
import { money, off, plans, termFeatures, termOrder, terms, type TermInfo } from '../plans';
import { session } from '../session';
import { checkoutUrl, initShell } from '../shell';
import { $, esc, icon, mark } from '../ui';
import '../pages.css';

initShell();

// The launch offer, named from the plan that carries it.
const life = terms.life;
$('[data-offer]').innerHTML = `<span class="pct">−${off(life)}%</span><span>Launch offer: Lifetime for ${money(life.price)}, not ${money(life.was!)}</span>`;

function cta(t: TermInfo) {
  const s = session();
  if (s?.plan === 'pro' && s.term === t.id) return `<a class="btn btn-glass btn-lg btn-block" href="${root}account/#membership">Manage plan</a>`;
  if (s?.term === 'life') return `<a class="btn btn-glass btn-lg btn-block" href="${root}">You have Lifetime</a>`;
  return `<a class="btn ${t.badge ? 'btn-primary' : 'btn-light'} btn-lg btn-block" href="${checkoutUrl(t.id)}"><span>${esc(t.cta)}</span></a>`;
}

function draw() {
  const s = session();
  $('[data-plans]').innerHTML = termOrder.map((id) => {
    const t = terms[id];
    const featured = !!t.badge;
    return `<article class="plan${featured ? ' featured' : ''}">
      ${featured ? mark('mark-bg') : ''}
      ${s?.plan === 'pro' && s.term === id ? '<span class="badge badge-quiet current">Your plan</span>' : ''}
      <div>
        <h2>${esc(t.name)}${t.badge ? ` <span class="ribbon">${esc(t.badge)}</span>` : ''}</h2>
        <p class="blurb">${esc(t.blurb)}</p>
      </div>
      <div class="amount">
        <div class="figs">${t.was ? `<s>${money(t.was)}</s>` : ''}<strong>${money(t.price)}</strong>${off(t) ? `<span class="off">−${off(t)}%</span>` : ''}</div>
        <span class="note">${esc(t.note)}</span>
      </div>
      ${cta(t)}
      <ul class="ticks">${termFeatures(t).map((f) => `<li>${icon.check}<span>${esc(f)}</span></li>`).join('')}</ul>
    </article>`;
  }).join('');

  const f = plans.free;
  $('[data-free]').innerHTML = `
    <div><strong>${esc(f.name)}</strong><span>${esc(f.features.join(' · '))}</span></div>
    ${s ? `<a class="btn btn-glass" href="${root}">Browse the library</a>` : `<a class="btn btn-glass" href="${root}signup/">Create free account</a>`}`;
}

/* Comparison: Free against Premium (every term opens the same library). */
const yes = icon.check, no = '<span class="no" aria-label="Not included"></span>';
const rows: [string, string, string][] = [
  ['Explore and open every design live', yes, yes],
  ['Save designs to a collection', yes, yes],
  ['Prompt and code of free designs', yes, yes],
  ['Prompt of every design', no, yes],
  ['Full source code of every design', no, yes],
  ['New designs as they land', no, yes],
  ['Personal and client work', no, yes],
  ['Priority support', no, 'Yearly and Lifetime'],
];
$('[data-compare]').innerHTML = `
  <thead><tr><th scope="col"><span class="sr-only">Feature</span></th><th scope="col">Free</th><th scope="col" class="hl">Premium</th></tr></thead>
  <tbody>${rows.map(([r, a, b]) => `<tr><th scope="row">${esc(r)}</th><td>${a}</td><td class="hl">${b}</td></tr>`).join('')}</tbody>`;

draw();
addEventListener('pi:session', draw);
