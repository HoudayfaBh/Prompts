import { submitDesign } from '../api';
import { root } from '../catalog';
import { session } from '../session';
import { initShell } from '../shell';
import { $, busy, el, esc, icon, rules, validate } from '../ui';
import '../pages.css';

initShell();

const form = $<HTMLFormElement>('[data-form]');
const s = session();
if (s) {
  (form.elements.namedItem('name') as HTMLInputElement).value = s.name;
  (form.elements.namedItem('email') as HTMLInputElement).value = s.email;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = validate(form, {
    name: rules.required('Your name'),
    email: rules.email,
    title: rules.required('A name for the design'),
    type: () => null,
    url: rules.url,
  });
  if (!v) return;
  const own = form.elements.namedItem('own') as HTMLInputElement;
  const check = own.closest('.check')!;
  if (!own.checked) {
    check.querySelector('.field-error')?.remove();
    check.after(el('<p class="field-error" style="margin-top:-8px">Please confirm the design is yours to share.</p>'));
    own.focus();
    return;
  }
  check.nextElementSibling?.classList.contains('field-error') && check.nextElementSibling.remove();
  await busy(form.querySelector<HTMLElement>('[type=submit]'), submitDesign(v));
  $('[data-card]').replaceChildren(el(`<div class="done-state">
    <span class="orb">${icon.check}</span>
    <h2>${esc(v.title)} is with us</h2>
    <p>Thank you, ${esc(v.name.split(' ')[0])}. We'll write to ${esc(v.email)} once we've had a proper look.</p>
    <a class="btn btn-glass" href="${root}" style="margin-top:8px">Back to the library</a>
  </div>`));
});
