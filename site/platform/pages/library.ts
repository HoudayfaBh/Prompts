// The library: the wall, filters, search, sort, grid, and the viewer.
import { card } from '../card';
import {
  bySlug, catalog, designs, emptyQuery, matches, run, styleLabel, type Design, type Query, type SortKey,
} from '../catalog';
import { isPro, session } from '../session';
import { initShell } from '../shell';
import { $, $$, el, esc, icon, reducedMotion, segmented } from '../ui';
import { createViewer } from '../viewer';
import { glow } from '../glow';
import { createWall } from '../wall';
import '../library.css';

initShell();
/* ---------- State, kept in the URL ---------- */

const SORTS: Record<SortKey, string> = { featured: 'Featured', newest: 'Newest', az: 'A–Z' };
let q: Query = fromUrl(new URLSearchParams(location.search));
let results: Design[] = [];

function fromUrl(p: URLSearchParams): Query {
  const base = emptyQuery();
  const list = (k: string) => new Set((p.get(k) ?? '').split(',').filter(Boolean));
  const type = p.get('type');
  return {
    type: type && catalog.types[type] ? type : 'all',
    q: p.get('q') ?? '',
    industries: new Set([...list('industry')].filter((x) => catalog.industries[x])),
    styles: new Set([...list('style')].filter((x) => catalog.styles[x])),
    access: (['free', 'pro'] as const).find((a) => a === p.get('access')) ?? 'any',
    sort: (Object.keys(SORTS) as SortKey[]).find((s) => s === p.get('sort')) ?? base.sort,
  };
}

function toUrl() {
  const url = new URL(location.href);
  const set = (k: string, v: string) => (v ? url.searchParams.set(k, v) : url.searchParams.delete(k));
  set('type', q.type === 'all' ? '' : q.type);
  set('q', q.q.trim());
  set('industry', [...q.industries].join(','));
  set('style', [...q.styles].join(','));
  set('access', q.access === 'any' ? '' : q.access);
  set('sort', q.sort === 'featured' ? '' : q.sort);
  history.replaceState(history.state, '', url);
}

/* ---------- The wall ---------- */

const top = $('[data-top]');
// Two versions of the band. The main one draws the corner light in the
// library's prompt text (promptfield.ts); ?hero=2 shows the wall of covers.
// Without WebGL the field can't draw, so the wall stands in.
const ranked = [...designs].sort((a, b) => a.rank - b.rank);
top.dataset.glow = 'br';
top.dataset.glowM = 'tr';
const wall = () => {
  top.classList.remove('is-field');
  glow(top);
  createWall(top, ranked, (d) => viewer.open(d));
};
if (new URLSearchParams(location.search).get('hero') === '2') wall();
else {
  top.classList.add('is-field');
  import('../promptfield').then((m) => m.createField(top, ranked)).then((ok) => { if (!ok) wall(); }, wall);
}

/* ---------- Sidebar: type, access, industry, style ---------- */

const side = $('[data-side]');
const sideBody = $('[data-side-body]');
const search = $<HTMLInputElement>('[data-search]');
const filterBtn = $('[data-filters-btn]');
const sorts = $('[data-sort]');
const typesM = $('[data-types-m]');
const grid = $('[data-grid]');
const empty = $('[data-empty]');
const activeRow = $('[data-active]');

const usedTypes = Object.keys(catalog.types).filter((t) => designs.some((d) => d.type === t));
const typeIcon: Record<string, string> = { all: icon.grid, hero: icon.sparkle, landing: icon.monitor, website: icon.code, section: icon.tablet };
const row = (attr: string, label: string, ic = '') => `<button class="row" type="button" ${attr}>
  ${ic ? `<span class="ic">${ic}</span>` : ''}<span class="t">${esc(label)}</span><span class="n"></span><span class="tick">${icon.check}</span></button>`;

sideBody.innerHTML = `
  <section class="group"><h3>Browse</h3><div class="rows types">
    ${[['all', 'All designs'], ...usedTypes.map((t) => [t, catalog.types[t]])].map(([k, v]) => row(`data-type="${k}" role="radio"`, v, typeIcon[k] ?? icon.grid)).join('')}
  </div></section>
  <section class="group"><h3>Access</h3>
    <div class="segmented access" data-f-access role="tablist">
      <button type="button" role="tab" data-access="any">All</button>
      <button type="button" role="tab" data-access="free">Free</button>
      <button type="button" role="tab" data-access="pro">Premium</button>
    </div>
  </section>
  <section class="group"><h3>Industry</h3><div class="rows">
    ${Object.entries(catalog.industries).map(([k, v]) => row(`data-industry="${k}" aria-pressed="false"`, v)).join('')}
  </div></section>
  <section class="group"><h3>Style</h3><div class="rows">
    ${Object.entries(catalog.styles).map(([k, v]) => row(`data-style="${k}" aria-pressed="false"`, v)).join('')}
  </div></section>`;
const placeAccess = segmented($('[data-f-access]', side));

typesM.innerHTML = [['all', 'All'], ...usedTypes.map((t) => [t, catalog.types[t]])]
  .map(([k, label]) => `<button type="button" role="tab" data-type="${k}" aria-selected="${q.type === k}">${esc(label)}</button>`).join('');
const placeTypes = segmented(typesM);

const toggle = (s: Set<string>, v: string) => (s.has(v) ? s.delete(v) : s.add(v));
const pick = (e: Event) => {
  const t = e.target as HTMLElement;
  const ty = t.closest<HTMLElement>('[data-type]');
  const ind = t.closest<HTMLElement>('[data-industry]');
  const sty = t.closest<HTMLElement>('[data-style]');
  const acc = t.closest<HTMLElement>('[data-access]');
  if (ty) { q.type = ty.dataset.type!; ty.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
  else if (ind) toggle(q.industries, ind.dataset.industry!);
  else if (sty) toggle(q.styles, sty.dataset.style!);
  else if (acc) q.access = acc.dataset.access as Query['access'];
  else if (t.closest('[data-f-clear]')) { q.industries.clear(); q.styles.clear(); q.access = 'any'; q.type = 'all'; }
  else if (t.closest('[data-f-done], [data-f-close]')) { openSheet(false); return; }
  else return;
  update();
};
side.addEventListener('click', pick);
typesM.addEventListener('click', pick);

/* On narrow screens the sidebar is a sheet. */
const scrim = el('<div class="filters-scrim"></div>');
document.body.append(scrim);
const openSheet = (on: boolean) => {
  side.classList.toggle('open', on);
  scrim.classList.toggle('open', on);
  filterBtn.setAttribute('aria-expanded', String(on));
  document.body.classList.toggle('locked', on);
  if (on) placeAccess();
};
filterBtn.addEventListener('click', () => openSheet(!side.classList.contains('open')));
scrim.addEventListener('click', () => openSheet(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && side.classList.contains('open')) openSheet(false); });

/* Search */
let searchTimer = 0;
search.value = q.q;
const syncClear = () => { $('[data-search-clear]').hidden = !search.value; $('[data-kbd]').hidden = !!search.value; };
search.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => { q.q = search.value; update(); }, 120);
  syncClear();
});
$('[data-search-clear]').addEventListener('click', () => { search.value = ''; q.q = ''; update(); search.focus(); syncClear(); });
syncClear();
document.addEventListener('keydown', (e) => {
  const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
  if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) {
    if (viewer.isOpen() || document.querySelector('.modal-root')) return;
    e.preventDefault();
    search.focus();
    search.select();
  }
  if (e.key === 'Escape' && document.activeElement === search && search.value) { search.value = ''; q.q = ''; update(); syncClear(); }
});

/* Sort */
sorts.innerHTML = (Object.keys(SORTS) as SortKey[]).map((k) => `<button type="button" role="tab" data-sort-key="${k}" aria-selected="false">${SORTS[k]}</button>`).join('');
const placeSort = segmented(sorts);
sorts.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-sort-key]');
  if (!b) return;
  q.sort = b.dataset.sortKey as SortKey;
  update();
});

/* The toolbar gets a background once it sticks under the header. */
const tw = $('.toolbar-wrap');
const header = $('[data-header]');
const stick = () => tw.classList.toggle('stuck', tw.getBoundingClientRect().top <= header.offsetHeight + 1 && scrollY > 200);
addEventListener('scroll', stick, { passive: true });
addEventListener('resize', stick);
stick();

/* ---------- Grid ---------- */

const cards = new Map<string, HTMLLIElement>();
const getCard = (d: Design, i: number) => {
  let li = cards.get(d.slug);
  if (!li) { li = card(d, { eager: i < 3, onOpen: (x) => viewer.open(x) }); cards.set(d.slug, li); }
  return li;
};

function update(first = false) {
  results = run(q);
  const before = new Set([...grid.children].map((c) => (c as HTMLElement).dataset.slug));
  const items = results.map((d, i) => getCard(d, i));
  items.forEach((li, i) => {
    li.classList.remove('enter');
    if (first || !before.has(li.dataset.slug)) {
      li.style.setProperty('--i', String(Math.min(i, 10)));
      void li.offsetWidth;
      li.classList.add('enter');
    }
  });
  grid.replaceChildren(...items);
  empty.hidden = results.length > 0;
  if (!results.length) {
    $('[data-empty-q]', empty).textContent = q.q.trim() ? `Nothing matches “${q.q.trim()}”` : 'Nothing matches these filters';
  }

  // Rows, tabs and counts
  for (const b of $$<HTMLElement>('[data-type]')) {
    const k = b.dataset.type!;
    b.setAttribute(b.getAttribute('role') === 'radio' ? 'aria-checked' : 'aria-selected', String(q.type === k));
    const n = $('.n', b);
    if (n) n.textContent = String(designs.filter((d) => matches(d, q, 'type') && (k === 'all' || d.type === k)).length);
  }
  placeTypes();
  for (const b of $$<HTMLElement>('[data-industry]', side)) {
    const k = b.dataset.industry!;
    const on = q.industries.has(k);
    b.setAttribute('aria-pressed', String(on));
    const n = designs.filter((d) => matches(d, { ...q, industries: new Set([k]) })).length;
    $('.n', b).textContent = String(n);
    (b as HTMLButtonElement).disabled = !n && !on;
  }
  for (const b of $$<HTMLElement>('[data-style]', side)) {
    const k = b.dataset.style!;
    const on = q.styles.has(k);
    b.setAttribute('aria-pressed', String(on));
    const n = designs.filter((d) => matches(d, { ...q, styles: new Set([...q.styles, k]) })).length;
    $('.n', b).textContent = String(n);
    (b as HTMLButtonElement).disabled = !n && !on;
  }
  for (const b of $$<HTMLElement>('[data-access]', side)) b.setAttribute('aria-selected', String(q.access === b.dataset.access));
  placeAccess();
  const nf = q.industries.size + q.styles.size + (q.access === 'any' ? 0 : 1) + (q.type === 'all' ? 0 : 1);
  $('.n', filterBtn).textContent = nf ? String(nf) : '';
  $('[data-f-done]', side).textContent = results.length === 1 ? 'Show 1 design' : `Show ${results.length} designs`;
  $$<HTMLElement>('[data-sort-key]', sorts).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.sortKey === q.sort)));
  placeSort();

  // Active filters, removable one by one
  const chips: string[] = [];
  q.industries.forEach((k) => chips.push(`<button class="chip" type="button" aria-pressed="true" data-rm="industry:${k}">${esc(catalog.industries[k])}${icon.close}</button>`));
  q.styles.forEach((k) => chips.push(`<button class="chip" type="button" aria-pressed="true" data-rm="style:${k}">${esc(styleLabel(k))}${icon.close}</button>`));
  if (q.access !== 'any') chips.push(`<button class="chip" type="button" aria-pressed="true" data-rm="access:">${q.access === 'free' ? 'Free' : 'Premium'}${icon.close}</button>`);
  activeRow.innerHTML = chips.length || q.q.trim()
    ? `<span class="count">${results.length} ${results.length === 1 ? 'design' : 'designs'}</span>${chips.join('')}${chips.length ? '<button class="clear-all" type="button" data-rm="all">Clear all</button>' : ''}`
    : '';
  toUrl();
}

activeRow.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rm]');
  if (!b) return;
  const [kind, v] = b.dataset.rm!.split(':');
  if (kind === 'industry') q.industries.delete(v);
  if (kind === 'style') q.styles.delete(v);
  if (kind === 'access') q.access = 'any';
  if (kind === 'all') { q.industries.clear(); q.styles.clear(); q.access = 'any'; }
  update();
});

empty.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('[data-reset]')) return;
  q = emptyQuery();
  search.value = '';
  $('[data-search-clear]').hidden = true;
  $('[data-kbd]').hidden = false;
  update();
});

// Links in a design's details (type, industry, style) filter the library.
addEventListener('pi:filter', (e) => {
  const next = fromUrl((e as CustomEvent).detail as URLSearchParams);
  q = { ...emptyQuery(), type: next.type, industries: next.industries, styles: next.styles };
  search.value = '';
  update();
  $('#library').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
});

/* ---------- The top band's call to action ---------- */

const drawBand = () => {
  $('[data-top-cta]').hidden = isPro();
  $('[data-top-cta] span').textContent = session() ? 'Upgrade for unlimited access' : 'Get unlimited access';
};
drawBand();
addEventListener('pi:session', drawBand);

/* ---------- Viewer ---------- */

const viewer = createViewer(() => results);
const sync = () => {
  const slug = new URLSearchParams(location.search).get('d');
  const d = slug ? bySlug.get(slug) : null;
  if (d) viewer.open(d, false);
  else viewer.close(true);
};
addEventListener('popstate', sync);

update(true);
sync();
