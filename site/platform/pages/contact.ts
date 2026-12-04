import { sendContact } from '../api';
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
const topic = new URLSearchParams(location.search).get('topic');
if (topic) {
  const sel = form.elements.namedItem('topic') as HTMLSelectElement;
  const opt = [...sel.options].find((o) => o.text.toLowerCase().includes(topic.toLowerCase()));
  if (opt) sel.value = opt.value;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = validate(form, {
    name: rules.required('Your name'),
    email: rules.email,
    topic: () => null,
    message: (x) => (x.length >= 10 ? null : 'Tell us a little more.'),
  });
  if (!v) return;
  await busy(form.querySelector<HTMLElement>('[type=submit]'), sendContact(v));
  $('[data-card]').replaceChildren(el(`<div class="done-state">
    <span class="orb">${icon.check}</span>
    <h2>Message sent</h2>
    <p>Thanks, ${esc(v.name.split(' ')[0])}. We'll reply to ${esc(v.email)}.</p>
    <a class="btn btn-glass" href="${root}" style="margin-top:8px">Back to the library</a>
  </div>`));
});
