// Small UI toolkit shared by every page: icons, escaping, toasts, modals.

const svg = (body: string, extra = '') =>
  `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;

export const icon = {
  search: svg('<circle cx="9" cy="9" r="5.5"/><path d="m13.2 13.2 3.3 3.3"/>'),
  filter: svg('<path d="M3.5 6h8M15.5 6h1M3.5 14h1M8.5 14h8"/><circle cx="13.5" cy="6" r="2"/><circle cx="6.5" cy="14" r="2"/>'),
  chevronDown: svg('<path d="m5.5 8 4.5 4.5L14.5 8"/>'),
  chevronLeft: svg('<path d="M12 4.5 6.5 10l5.5 5.5"/>'),
  chevronRight: svg('<path d="M8 4.5 13.5 10 8 15.5"/>'),
  close: svg('<path d="m5 5 10 10M15 5 5 15"/>'),
  arrowUpRight: svg('<path d="M6.5 13.5 13.5 6.5M7.5 6.5h6v6"/>'),
  arrowRight: svg('<path d="M4 10h12M11.5 5.5 16 10l-4.5 4.5"/>'),
  arrowLeft: svg('<path d="M16 10H4M8.5 5.5 4 10l4.5 4.5"/>'),
  play: svg('<path d="M7 4.8v10.4a.6.6 0 0 0 .9.5l8.2-5.2a.6.6 0 0 0 0-1L7.9 4.3a.6.6 0 0 0-.9.5Z" fill="currentColor" stroke="none"/>'),
  heart: svg('<path d="M10 16.5s-6.5-3.8-6.5-8.6A3.6 3.6 0 0 1 10 5.6a3.6 3.6 0 0 1 6.5 2.3c0 4.8-6.5 8.6-6.5 8.6Z"/>'),
  heartFill: svg('<path d="M10 16.5s-6.5-3.8-6.5-8.6A3.6 3.6 0 0 1 10 5.6a3.6 3.6 0 0 1 6.5 2.3c0 4.8-6.5 8.6-6.5 8.6Z" fill="currentColor"/>'),
  copy: svg('<rect x="7" y="7" width="9.5" height="9.5" rx="2.2"/><path d="M13 7V5.2A1.7 1.7 0 0 0 11.3 3.5H5.2a1.7 1.7 0 0 0-1.7 1.7v6.1A1.7 1.7 0 0 0 5.2 13H7"/>'),
  download: svg('<path d="M10 3.5v9M6 8.8l4 4 4-4M4 16.5h12"/>'),
  check: svg('<path d="m4.5 10.5 3.5 3.5 7.5-8"/>'),
  lock: svg('<rect x="4.5" y="9" width="11" height="8" rx="2"/><path d="M7 9V6.8a3 3 0 0 1 6 0V9"/>'),
  monitor: svg('<rect x="2.5" y="3.5" width="15" height="10" rx="1.8"/><path d="M7 17h6M10 13.5V17"/>'),
  tablet: svg('<rect x="4" y="2.5" width="12" height="15" rx="2"/><path d="M9 15h2"/>'),
  phone: svg('<rect x="6" y="2.5" width="8" height="15" rx="2"/><path d="M9.2 15h1.6"/>'),
  expand: svg('<path d="M12 3.5h4.5V8M8 16.5H3.5V12M16.5 3.5 11.5 8.5M3.5 16.5l5-5"/>'),
  shrink: svg('<path d="M16.5 8H12V3.5M3.5 12H8v4.5M12 8l4.5-4.5M8 12l-4.5 4.5"/>'),
  user: svg('<circle cx="10" cy="7" r="3.2"/><path d="M3.8 16.5c.9-2.9 3.3-4.5 6.2-4.5s5.3 1.6 6.2 4.5"/>'),
  logout: svg('<path d="M8 16.5H5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5h3M13 13.5 16.5 10 13 6.5M16.5 10h-9"/>'),
  card: svg('<rect x="2.5" y="4.5" width="15" height="11" rx="2"/><path d="M2.5 8h15M5.5 12.5h3"/>'),
  grid: svg('<rect x="3.5" y="3.5" width="5.5" height="5.5" rx="1.3"/><rect x="11" y="3.5" width="5.5" height="5.5" rx="1.3"/><rect x="3.5" y="11" width="5.5" height="5.5" rx="1.3"/><rect x="11" y="11" width="5.5" height="5.5" rx="1.3"/>'),
  sparkle: svg('<path d="M10 2.8c.6 3.6 2.2 5.2 5.7 5.7-3.5.6-5.1 2.2-5.7 5.7-.6-3.5-2.2-5.1-5.7-5.7 3.5-.5 5.1-2.1 5.7-5.7Z"/><path d="M15.5 13.5c.3 1.5.9 2.1 2.2 2.3-1.3.3-1.9.9-2.2 2.2-.3-1.3-.9-1.9-2.2-2.2 1.3-.2 1.9-.8 2.2-2.3Z"/>'),
  mail: svg('<rect x="2.5" y="4.5" width="15" height="11" rx="2"/><path d="m3.5 5.5 6.5 5 6.5-5"/>'),
  upload: svg('<path d="M10 13V3.5M6 7.3l4-4 4 4M4 16.5h12"/>'),
  settings: svg('<circle cx="10" cy="10" r="2.6"/><path d="M10 2.5v2M10 15.5v2M17.5 10h-2M4.5 10h-2M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4M15.3 15.3l-1.4-1.4M6.1 6.1 4.7 4.7"/>'),
  eye: svg('<path d="M2.5 10s2.7-5.5 7.5-5.5S17.5 10 17.5 10 14.8 15.5 10 15.5 2.5 10 2.5 10Z"/><circle cx="10" cy="10" r="2.4"/>'),
  eyeOff: svg('<path d="M8.2 4.7A7.4 7.4 0 0 1 10 4.5c4.8 0 7.5 5.5 7.5 5.5a13 13 0 0 1-1.9 2.6M5.4 6A12.6 12.6 0 0 0 2.5 10s2.7 5.5 7.5 5.5c1.3 0 2.5-.4 3.5-1M3.5 3.5l13 13M8.4 8.5a2.4 2.4 0 0 0 3.2 3.3"/>'),
  code: svg('<path d="m7 6-4 4 4 4M13 6l4 4-4 4"/>'),
  google: '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="#4285F4" d="M18.6 10.2c0-.6-.1-1.2-.2-1.8H10v3.4h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5Z"/><path fill="#34A853" d="M10 19c2.4 0 4.5-.8 5.9-2.2L13 14.5c-.8.5-1.8.9-3 .9-2.3 0-4.3-1.6-5-3.7H2v2.3A9 9 0 0 0 10 19Z"/><path fill="#FBBC05" d="M5 11.7a5.4 5.4 0 0 1 0-3.4V6H2a9 9 0 0 0 0 8l3-2.3Z"/><path fill="#EA4335" d="M10 4.6c1.3 0 2.5.5 3.4 1.3L16 3.4A9 9 0 0 0 2 6l3 2.3c.7-2.1 2.7-3.7 5-3.7Z"/></svg>',
  github: '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M10 1.5a8.6 8.6 0 0 0-2.7 16.8c.4.1.6-.2.6-.4v-1.5c-2.4.5-2.9-1.1-2.9-1.1-.4-1-1-1.3-1-1.3-.8-.5 0-.5 0-.5.9.1 1.3.9 1.3.9.8 1.3 2 .9 2.5.7.1-.6.3-.9.5-1.1-1.9-.2-3.9-1-3.9-4.2 0-.9.3-1.7.9-2.3-.1-.2-.4-1.1.1-2.3 0 0 .7-.2 2.4.9a8.2 8.2 0 0 1 4.3 0c1.6-1.1 2.3-.9 2.3-.9.5 1.2.2 2.1.1 2.3.5.6.9 1.4.9 2.3 0 3.3-2 4-3.9 4.2.3.3.6.8.6 1.6v2.4c0 .2.2.5.6.4A8.6 8.6 0 0 0 10 1.5Z"/></svg>',
  apple: '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M13.6 10.6c0-1.8 1.5-2.7 1.6-2.8a3.5 3.5 0 0 0-2.7-1.5c-1.2-.1-2.2.7-2.8.7-.6 0-1.5-.7-2.4-.7a3.6 3.6 0 0 0-3.1 1.9c-1.3 2.3-.3 5.7 1 7.5.6.9 1.3 1.9 2.3 1.9.9 0 1.3-.6 2.4-.6s1.4.6 2.4.6 1.6-.9 2.2-1.8c.7-1 1-2 1-2.1 0 0-1.9-.7-1.9-3.1ZM11.8 5.2c.5-.6.9-1.5.8-2.4-.8 0-1.7.5-2.3 1.2-.5.5-.9 1.4-.8 2.3.9.1 1.8-.5 2.3-1.1Z"/></svg>',
};

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
export const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll(sel)] as T[];

export function el<T extends HTMLElement = HTMLElement>(html: string): T {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as T;
}

export const mark = (cls = 'mark') => `<svg class="${cls}" viewBox="0 0 78 102" aria-hidden="true"><use href="#pi-mark"/></svg>`;

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ---------- Toast ---------- */

let toasts: HTMLElement | null = null;
export function toast(message: string, glyph: string = icon.check) {
  if (!toasts) { toasts = el('<div class="toasts" role="status" aria-live="polite"></div>'); document.body.append(toasts); }
  const t = el(`<div class="toast"><span class="dot">${glyph}</span><span>${esc(message)}</span></div>`);
  toasts.append(t);
  setTimeout(() => { t.classList.add('out'); t.addEventListener('animationend', () => t.remove(), { once: true }); }, 2600);
}

/* ---------- Modal ---------- */

export interface ModalHandle { root: HTMLElement; box: HTMLElement; close: () => void; closed: Promise<void> }

let openModals = 0;
export function modal(inner: string, opts: { wide?: boolean; label?: string } = {}): ModalHandle {
  const root = el(`<div class="modal-root" role="dialog" aria-modal="true" aria-label="${esc(opts.label ?? 'Dialog')}">
    <div class="modal${opts.wide ? ' wide' : ''}">
      <button class="icon-btn close" type="button" data-close aria-label="Close">${icon.close}</button>
      ${inner}
    </div></div>`);
  const box = root.querySelector<HTMLElement>('.modal')!;
  const before = document.activeElement as HTMLElement | null;
  let done!: () => void;
  const closed = new Promise<void>((r) => { done = r; });
  let isClosed = false;
  const close = () => {
    if (isClosed) return;
    isClosed = true;
    root.classList.remove('open');
    document.removeEventListener('keydown', onKey, true);
    setTimeout(() => {
      root.remove();
      if (--openModals === 0 && !document.querySelector('.viewer.open')) document.body.classList.remove('locked');
      before?.focus?.();
      done();
    }, 260);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Tab') {
      const f = $$<HTMLElement>('a[href], button:not([disabled]), input, select, textarea', box).filter((x) => x.offsetParent);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  root.addEventListener('pointerdown', (e) => { if (e.target === root) close(); });
  root.addEventListener('click', (e) => { if ((e.target as Element).closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey, true);
  document.body.append(root);
  openModals++;
  document.body.classList.add('locked');
  requestAnimationFrame(() => {
    root.classList.add('open');
    const first = box.querySelector<HTMLElement>('input, [data-autofocus]') ?? box.querySelector<HTMLElement>('button:not([data-close])');
    first?.focus({ preventScroll: true });
  });
  return { root, box, close, closed };
}

/** Puts a spinner in a button while a promise runs. */
export async function busy<T>(btn: HTMLElement | null, work: Promise<T>): Promise<T> {
  btn?.classList.add('is-busy');
  btn?.setAttribute('aria-busy', 'true');
  try { return await work; } finally { btn?.classList.remove('is-busy'); btn?.removeAttribute('aria-busy'); }
}

/** Places a segmented control's thumb under its selected button. */
export function segmented(root: HTMLElement) {
  let thumb = root.querySelector<HTMLElement>('.thumb');
  if (!thumb) { thumb = el('<span class="thumb" aria-hidden="true"></span>'); root.prepend(thumb); }
  const place = (instant = false) => {
    const on = root.querySelector<HTMLElement>('[aria-pressed="true"], [aria-selected="true"]');
    if (!on) { thumb!.style.width = '0'; return; }
    if (instant) thumb!.style.transition = 'none';
    thumb!.style.width = `${on.offsetWidth}px`;
    thumb!.style.transform = `translateX(${on.offsetLeft}px)`;
    if (instant) { void thumb!.offsetWidth; thumb!.style.transition = ''; }
  };
  place(true);
  new ResizeObserver(() => place(true)).observe(root);
  document.fonts?.ready.then(() => place(true));
  return place;
}

/** Simple form validation: returns the values, or null after marking problems. */
export function validate(form: HTMLFormElement, rules: Record<string, (v: string) => string | null>) {
  const values: Record<string, string> = {};
  let ok = true;
  for (const [name, rule] of Object.entries(rules)) {
    const input = form.elements.namedItem(name) as HTMLInputElement | null;
    const v = (input?.value ?? '').trim();
    values[name] = v;
    const problem = rule(v);
    const field = input?.closest('.field');
    field?.classList.toggle('invalid', !!problem);
    let msg = field?.querySelector('.field-error');
    if (problem && field && !msg) { msg = el('<p class="field-error"></p>'); field.append(msg); }
    if (msg) msg.textContent = problem ?? '';
    if (problem && ok) { input?.focus(); ok = false; }
  }
  return ok ? values : null;
}

export const rules = {
  required: (label: string) => (v: string) => (v ? null : `${label} is required.`),
  email: (v: string) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? null : 'Enter a valid email address.'),
  password: (v: string) => (v.length >= 8 ? null : 'Use at least 8 characters.'),
  url: (v: string) => (/^https?:\/\/[^\s.]+\.[^\s]+/.test(v) ? null : 'Enter a full link, starting with https://'),
};
