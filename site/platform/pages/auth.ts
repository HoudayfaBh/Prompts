// Sign in, sign up and password reset, as full pages.
import * as api from '../api';
import { coverUrl, designs, root } from '../catalog';
import { session } from '../session';
import { initShell } from '../shell';
import { $, busy, el, esc, icon, rules, toast, validate } from '../ui';
import '../pages.css';

type Mode = 'signin' | 'signup' | 'reset';

/** Where to go after signing in: ?next=account | checkout?... | a design. */
function destination() {
  const p = new URLSearchParams(location.search);
  const next = p.get('next');
  if (next && /^(account|pricing|checkout|submit)(\/|$)/.test(next)) return `${root}${next.includes('/') ? next : `${next}/`}${p.get('q') ? `?${p.get('q')}` : ''}`;
  const d = p.get('d');
  if (d && designs.some((x) => x.slug === d)) return `${root}?d=${d}`;
  return root;
}

export function auth(start: Mode) {
  initShell();
  let mode: Mode = start;
  const box = $('[data-box]');

  // The wall of designs on the right.
  const covers = designs.filter((d) => d.cover);
  const cols = [0, 1, 2].map((c) => covers.filter((_, i) => i % 3 === c));
  $('[data-cols]').innerHTML = cols.map((col) => {
    const imgs = col.map((d) => `<img src="${coverUrl(d)}" alt="" loading="lazy" decoding="async">`).join('');
    return `<div class="col">${imgs}${imgs}</div>`;
  }).join('');
  $('[data-caption]').textContent = `${designs.length} designs, free to explore.`;

  const providers = `
    <div class="providers">
      <button class="provider" type="button" data-provider="google"><span>${icon.google}</span><span>Continue with Google</span></button>
      <button class="provider" type="button" data-provider="github"><span>${icon.github}</span><span>Continue with GitHub</span></button>
    </div>
    <div class="or">or with email</div>`;

  const pw = (id: string, auto: string, ph: string) => `<div class="pw">
      <input class="input" id="${id}" name="password" type="password" autocomplete="${auto}" placeholder="${ph}">
      <button class="icon-btn" type="button" data-peek aria-label="Show password">${icon.eye}</button>
    </div>`;

  const draw = () => {
    const swap = (href: string) => history.replaceState(null, '', `${root}${href}/${location.search}`);
    if (mode === 'signup') {
      swap('signup');
      document.title = 'Create your account · Promptinspo';
      box.innerHTML = `
        <h1>Create your account</h1>
        <p class="sub">Free, for good. Save designs, and take the prompt and code of every free design.</p>
        ${providers}
        <form class="form-stack" novalidate>
          <div class="field"><label for="a-name">Name</label><input class="input" id="a-name" name="name" autocomplete="name" placeholder="Your name"></div>
          <div class="field"><label for="a-email">Email</label><input class="input" id="a-email" name="email" type="email" autocomplete="email" placeholder="you@studio.com"></div>
          <div class="field"><label for="a-pass">Password</label>${pw('a-pass', 'new-password', 'At least 8 characters')}
            <div class="strength" data-s="0" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div>
          <button class="btn btn-primary btn-lg btn-block" type="submit"><span>Create account</span></button>
        </form>
        <p class="fine-print">By creating an account you agree to the Terms and the Privacy Policy.</p>
        <p class="switch-line">Already have an account? <button type="button" data-mode="signin">Sign in</button></p>`;
    } else if (mode === 'signin') {
      swap('signin');
      document.title = 'Sign in · Promptinspo';
      box.innerHTML = `
        <h1>Welcome back</h1>
        <p class="sub">Sign in to your library.</p>
        ${providers}
        <form class="form-stack" novalidate>
          <div class="field"><label for="a-email">Email</label><input class="input" id="a-email" name="email" type="email" autocomplete="email" placeholder="you@studio.com"></div>
          <div class="field"><div class="field-label"><label for="a-pass">Password</label><a href="#" data-mode="reset">Forgot password?</a></div>${pw('a-pass', 'current-password', '••••••••')}</div>
          <button class="btn btn-primary btn-lg btn-block" type="submit"><span>Sign in</span></button>
        </form>
        <p class="switch-line">New to Promptinspo? <button type="button" data-mode="signup">Create an account</button></p>`;
    } else {
      box.innerHTML = `
        <h1>Reset your password</h1>
        <p class="sub">Enter the email you signed up with and we'll send you a link to choose a new one.</p>
        <form class="form-stack" novalidate>
          <div class="field"><label for="a-email">Email</label><input class="input" id="a-email" name="email" type="email" autocomplete="email" placeholder="you@studio.com"></div>
          <button class="btn btn-primary btn-lg btn-block" type="submit"><span>Send reset link</span></button>
        </form>
        <p class="switch-line"><button type="button" data-mode="signin">Back to sign in</button></p>`;
    }
    box.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  };

  box.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    const m = t.closest<HTMLElement>('[data-mode]');
    if (m) { e.preventDefault(); mode = m.dataset.mode as Mode; draw(); return; }
    const peek = t.closest<HTMLElement>('[data-peek]');
    if (peek) {
      const input = peek.previousElementSibling as HTMLInputElement;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      peek.innerHTML = show ? icon.eyeOff : icon.eye;
      peek.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      return;
    }
    const p = t.closest<HTMLElement>('[data-provider]');
    if (p) {
      await busy(p, api.signInWith(p.dataset.provider as 'google' | 'github'));
      location.href = destination();
    }
  });

  box.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (mode !== 'signup' || t.name !== 'password') return;
    const v = t.value;
    const score = !v ? 0 : Math.min(4, 1 + (v.length >= 8 ? 1 : 0) + (v.length >= 12 ? 1 : 0) + (/[^a-z]/i.test(v) && /[a-z]/i.test(v) ? 1 : 0));
    box.querySelector<HTMLElement>('.strength')!.dataset.s = String(score);
  });

  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const btn = form.querySelector<HTMLElement>('[type=submit]');
    if (mode === 'reset') {
      const v = validate(form, { email: rules.email });
      if (!v) return;
      await busy(btn, api.requestPasswordReset(v.email));
      box.replaceChildren(el(`<div class="state">
        <span class="orb">${icon.mail}</span>
        <h1>Check your inbox</h1>
        <p class="sub" style="margin:0">If there's an account for <strong style="color:var(--text)">${esc(v.email)}</strong>, a reset link is on its way. It works for an hour.</p>
        <button class="btn btn-glass btn-lg" type="button" data-mode="signin" style="margin-top:12px">Back to sign in</button>
      </div>`));
      return;
    }
    const v = validate(form, mode === 'signup'
      ? { name: () => null, email: rules.email, password: rules.password }
      : { email: rules.email, password: rules.required('Password') });
    if (!v) return;
    try {
      await busy(btn, mode === 'signup' ? api.signUp(v.name, v.email, v.password) : api.signIn(v.email, v.password));
      toast(mode === 'signup' ? 'Welcome to Promptinspo' : 'Signed in');
      setTimeout(() => { location.href = destination(); }, 350);
    } catch (err) {
      const f = form.querySelector('#a-pass')?.closest('.field');
      f?.classList.add('invalid');
      f?.querySelector('.field-error')?.remove();
      f?.append(el(`<p class="field-error">${esc((err as Error).message)}</p>`));
    }
  });

  if (session() && mode !== 'reset') {
    box.innerHTML = `<div class="state">
      <h1>You're signed in</h1>
      <p class="sub" style="margin:0">as ${esc(session()!.email)}</p>
      <div style="display:flex;gap:10px;margin-top:8px"><a class="btn btn-primary btn-lg" href="${destination()}"><span>Continue</span></a>
      <button class="btn btn-glass btn-lg" type="button" data-out>Use another account</button></div></div>`;
    box.querySelector('[data-out]')!.addEventListener('click', async () => { await api.signOut(); draw(); });
  } else draw();
}
