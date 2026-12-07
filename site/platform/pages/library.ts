// The library: the wall, the finder (search with every filter inside it),
// sort, access, the grid, and the viewer.
import { card } from '../card';
import {
  bySlug, catalog, designs, emptyQuery, everything, isTodo, matches, root, run, TODO, type Design, type Query, type SortKey,
} from '../catalog';
import { initShell } from '../shell';
import { $, $$, esc, icon, reducedMotion, segmented } from '../ui';
import { createViewer } from '../viewer';
import { glow } from '../glow';
import { createWall } from '../wall';
import { createGrass } from '../grass';
import { createPond } from '../pond';
import { createMeadow } from '../meadow';
import pondBand from '../partials/pond.html?raw';
import '../library.css';

initShell();
/* ---------- State, kept in the URL ---------- */

const SORTS: Record<SortKey, string> = { featured: 'Featured', newest: 'Newest', popular: 'Popular' };
let q: Query = fromUrl(new URLSearchParams(location.search));
let results: Design[] = [];

// Only the colours some design is made of.
const palette = catalog.colors.filter((c) => everything.some((d) => d.colors.includes(c.key)));
const swatch = Object.fromEntries(palette.map((c) => [c.key, c]));

function fromUrl(p: URLSearchParams): Query {
  const base = emptyQuery();
  const list = (k: string) => new Set((p.get(k) ?? '').split(',').filter(Boolean));
  const type = p.get('type');
  return {
    type: type && (catalog.types[type] || (type === TODO && catalog.todo.length)) ? type : 'all',
    q: p.get('q') ?? '',
    industries: new Set([...list('industry')].filter((x) => catalog.industries[x])),
    colors: new Set([...list('color')].filter((x) => swatch[x])),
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
  set('color', [...q.colors].join(','));
  set('access', q.access === 'any' ? '' : q.access);
  set('sort', q.sort === 'featured' ? '' : q.sort);
  history.replaceState(history.state, '', url);
}

/* ---------- The wall ---------- */

const top = $('[data-top]');
// The band: the night meadow from above, alive, words centred (meadow.ts).
// ?hero=pond puts the painted pond in instead, as a looping video (pond.ts,
// partials/pond.html); ?hero=grass shows painted grass in a light breeze
// (grass.ts); ?hero=2 shows the wall of covers.
const ranked = [...designs].sort((a, b) => a.rank - b.rank);
const hero = new URLSearchParams(location.search).get('hero');
const leaveMeadow = () => { top.classList.remove('is-meadow'); top.style.backgroundImage = ''; };
if (hero === '2') {
  leaveMeadow();
  top.classList.remove('is-band');
  top.dataset.glow = 'br';
  top.dataset.glowM = 'tr';
  glow(top);
  createWall(top, ranked, (d) => viewer.open(d));
} else if (hero === 'grass') {
  leaveMeadow();
  top.classList.add('is-grass');
  top.style.setProperty('--grass', `url(${root}banners/grass.webp)`);
  createGrass(top);
} else if (hero === 'pond') {
  leaveMeadow();
  top.classList.add('is-pond');
  top.insertAdjacentHTML('afterbegin', pondBand.replaceAll('%root%', root));
  createPond(top);
} else {
  createMeadow(top);
}

/* ---------- The finder: a small search that opens into every filter ---------- */

const finder = $('[data-finder]');
const panel = $('[data-panel]');
const search = $<HTMLInputElement>('[data-search]');
const filterBtn = $('[data-filter-toggle]');
const sorts = $('[data-sort]');
const scrim = $('[data-scrim]');
const grid = $('[data-grid]');
const empty = $('[data-empty]');
const activeRow = $('[data-active]');
const tw = $('.toolbar-wrap');
const header = $('[data-header]');

const cover = (d: Design) => (d.cover ? `${root}covers/${d.slug}-800.webp` : '');
const plural = (n: number) => `${n} ${n === 1 ? 'design' : 'designs'}`;

// Type: one picture card each, with its first covers taking turns on hover.
// Last comes "To work on": the websites still being worked on (designs.mjs todo).
const TODO_LABEL = 'To work on';
const typeName = (k: string) => (k === TODO ? TODO_LABEL : catalog.types[k]);
const TYPES: [string, string][] = [['all', 'All designs'], ...Object.keys(catalog.types)
  .filter((t) => designs.some((d) => d.type === t)).map((t) => [t, catalog.types[t]] as [string, string]),
  ...(everything.some(isTodo) ? [[TODO, TODO_LABEL] as [string, string]] : [])];
const typesEl = $('[data-types]');
// Each type leads with its own first cover; "All" uses ones no type leads with.
const leads = new Set(TYPES.filter(([k]) => k !== 'all' && k !== TODO).map(([k]) => ranked.find((d) => d.type === k)?.slug));
typesEl.innerHTML = TYPES.map(([k, label]) => {
  const list = (k === 'all' ? ranked.filter((d) => !leads.has(d.slug))
    : k === TODO ? catalog.todo.map((s) => bySlug.get(s)).filter((d): d is Design => !!d)
    : ranked.filter((d) => d.type === k)).slice(0, 4);
  return `<button class="tcard" type="button" data-type="${k}" aria-pressed="false">
    <span class="pics" aria-hidden="true">${list.map((d, i) => `<img src="${i ? '' : cover(d)}" data-src="${cover(d)}" alt="" decoding="async"${i ? '' : ' class="on"'}>`).join('')}</span>
    <span class="cap"><span class="tl">${esc(label)}</span><span class="tn"></span></span>
    <span class="tick" aria-hidden="true">${icon.check}</span>
  </button>`;
}).join('');
for (const b of $$<HTMLElement>('.tcard', typesEl)) {
  const imgs = $$<HTMLImageElement>('img', b);
  let i = 0;
  let timer = 0;
  const next = () => {
    const n = imgs[(i + 1) % imgs.length];
    if (!n.getAttribute('src')) n.src = n.dataset.src!;
    imgs[i].classList.remove('on');
    i = (i + 1) % imgs.length;
    n.classList.add('on');
  };
  b.addEventListener('pointerenter', () => {
    if (imgs.length < 2 || reducedMotion()) return;
    imgs.forEach((im) => { if (!im.getAttribute('src')) im.src = im.dataset.src!; });
    timer = window.setTimeout(function step() { next(); timer = window.setTimeout(step, 1100); }, 450);
  });
  b.addEventListener('pointerleave', () => clearTimeout(timer));
}

// Industry as a line of pills, colour as a line of swatches; each line
// scrolls sideways when it outgrows the panel.
const pill = (attr: string, label: string) =>
  `<button class="pill" type="button" ${attr} aria-pressed="false"><span>${esc(label)}</span><span class="n"></span></button>`;
$('[data-industries]').innerHTML = Object.entries(catalog.industries).map(([k, v]) => pill(`data-industry="${k}"`, v)).join('');
$('[data-colors]').innerHTML = palette.map((c) =>
  `<button class="sw" type="button" data-color="${c.key}" aria-pressed="false" style="--c:${c.hex}"><i></i><span>${esc(c.name)}</span></button>`).join('');

for (const rail of $$<HTMLElement>('.rail')) {
  const line = rail.firstElementChild as HTMLElement;
  const edges = () => {
    rail.classList.toggle('l', line.scrollLeft > 2);
    rail.classList.toggle('r', line.scrollLeft + line.clientWidth < line.scrollWidth - 2);
  };
  line.addEventListener('scroll', edges, { passive: true });
  // A mouse wheel moves the line sideways while it has somewhere to go.
  line.addEventListener('wheel', (e) => {
    if (line.scrollWidth <= line.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const max = line.scrollWidth - line.clientWidth;
    if ((e.deltaY < 0 && line.scrollLeft <= 0) || (e.deltaY > 0 && line.scrollLeft >= max)) return;
    e.preventDefault();
    line.scrollLeft += e.deltaY;
  }, { passive: false });
  new ResizeObserver(edges).observe(line);
}

/* Opening and closing */

let isOpen = false;
const place = () => finder.style.setProperty('--panel-h', `${panel.offsetHeight}px`);
const setOpen = (on: boolean) => {
  if (on === isOpen) return;
  isOpen = on;
  if (on) {
    // No scrolling: the panel opens where there's room, below or else above.
    panel.style.maxHeight = '';
    const r = finder.getBoundingClientRect();
    const need = panel.scrollHeight;
    const below = innerHeight - r.bottom - 14;
    const above = r.top - header.offsetHeight - 14;
    const up = need > below && above > below;
    finder.classList.toggle('up', up);
    panel.style.maxHeight = `${Math.max(180, up ? above : below)}px`;
    panel.inert = false;
    place();
  } else {
    panel.inert = true;
    if (panel.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }
  finder.classList.toggle('open', on);
  tw.classList.toggle('finding', on);
  scrim.classList.toggle('open', on);
  search.setAttribute('aria-expanded', String(on));
  filterBtn.setAttribute('aria-expanded', String(on));
};
new ResizeObserver(() => { if (isOpen) place(); }).observe(panel);

search.addEventListener('focus', () => setOpen(true));
search.addEventListener('pointerdown', () => { if (document.activeElement === search) setOpen(true); });
filterBtn.addEventListener('click', () => { const on = !isOpen; setOpen(on); if (on) search.focus({ preventScroll: true }); });
scrim.addEventListener('click', () => setOpen(false));
document.addEventListener('pointerdown', (e) => { if (isOpen && !finder.contains(e.target as Node)) setOpen(false); });
finder.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isOpen) { e.stopPropagation(); setOpen(false); search.blur(); }
  if (e.key === 'Enter' && e.target === search) { setOpen(false); search.blur(); }
});

/* Picking */

const toggle = (s: Set<string>, v: string) => (s.has(v) ? s.delete(v) : s.add(v));
panel.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const ty = t.closest<HTMLElement>('[data-type]');
  const ind = t.closest<HTMLElement>('[data-industry]');
  const col = t.closest<HTMLElement>('[data-color]');
  if (ty) q.type = ty.dataset.type!;
  else if (ind) toggle(q.industries, ind.dataset.industry!);
  else if (col) toggle(q.colors, col.dataset.color!);
  else return;
  update();
});

// Clear filters sits in the search row; it keeps the typed words.
$('[data-fp-clear]').addEventListener('click', () => { q.industries.clear(); q.colors.clear(); q.type = 'all'; update(); search.focus({ preventScroll: true }); });

/* Search */

let searchTimer = 0;
search.value = q.q;
const syncClear = () => { $('[data-search-clear]').hidden = !search.value; };
search.addEventListener('input', () => {
  clearTimeout(searchTimer);
  setOpen(true);
  searchTimer = window.setTimeout(() => { q.q = search.value; update(); }, 100);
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
});

/* Sort, on the left */

sorts.innerHTML = (Object.keys(SORTS) as SortKey[]).map((k) => `<button type="button" role="tab" data-sort-key="${k}" aria-selected="false">${SORTS[k]}</button>`).join('');
const placeSort = segmented(sorts);
sorts.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-sort-key]');
  if (!b) return;
  q.sort = b.dataset.sortKey as SortKey;
  update();
});

/* Access, on the right: a small dropdown */

const ACCESS: Record<Query['access'], string> = { any: 'All access', free: 'Free', pro: 'Premium' };
const dd = $('[data-access-dd]');
const ddBtn = $('[data-access-btn]');
const ddMenu = $('[data-access-menu]');
ddMenu.innerHTML = (Object.keys(ACCESS) as Query['access'][]).map((k) =>
  `<button type="button" role="option" data-access="${k}" aria-selected="false"><span class="ck">${icon.check}</span><span class="t">${ACCESS[k]}</span><span class="n"></span></button>`).join('');
const ddOpen = (on: boolean) => { dd.classList.toggle('open', on); ddBtn.setAttribute('aria-expanded', String(on)); };
ddBtn.addEventListener('click', (e) => { e.stopPropagation(); ddOpen(!dd.classList.contains('open')); });
ddMenu.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-access]');
  if (!b) return;
  q.access = b.dataset.access as Query['access'];
  ddOpen(false);
  update();
});
document.addEventListener('click', (e) => { if (!dd.contains(e.target as Node)) ddOpen(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ddOpen(false); });

/* The bar gets a background once it sticks under the header. Scrolling down
   tucks it away under the header; the first move back up brings it back. */
let lastY = scrollY;
let travel = 0;
const stick = () => {
  const y = scrollY;
  const stuck = tw.getBoundingClientRect().top <= header.offsetHeight + 5 && y > 200;
  tw.classList.toggle('stuck', stuck);
  const dy = y - lastY;
  lastY = y;
  // Count travel in one direction; a turn starts the count again.
  travel = Math.sign(dy) === Math.sign(travel) ? travel + dy : dy;
  const busy = finder.classList.contains('open') || dd.classList.contains('open');
  if (!stuck || busy || travel < -6) tw.classList.remove('away');
  else if (travel > 24) tw.classList.add('away');
};
addEventListener('scroll', stick, { passive: true });
addEventListener('resize', stick);
stick();

/* ---------- Grid ---------- */

const cards = new Map<string, HTMLLIElement>();
const getCard = (d: Design, i: number) => {
  let li = cards.get(d.slug);
  if (!li) { li = card(d, { eager: i < 4, onOpen: (x) => viewer.open(x) }); cards.set(d.slug, li); }
  return li;
};

function update(first = false) {
  results = run(q);
  // With the bar stuck, new results start right under it, not halfway up the page.
  if (!first && tw.classList.contains('stuck')) {
    const top = $('#library').getBoundingClientRect().top + scrollY - header.offsetHeight - 4;
    if (scrollY > top) scrollTo({ top, behavior: 'instant' });
  }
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

  // Pills, each with what it would show.
  for (const b of $$<HTMLElement>('.tcard', panel)) {
    const k = b.dataset.type!;
    b.setAttribute('aria-pressed', String(q.type === k));
    $('.tn', b).textContent = String(everything.filter((d) => matches(d, { ...q, type: k })).length);
  }
  for (const b of $$<HTMLButtonElement>('.pill[data-industry]', panel)) {
    const k = b.dataset.industry!;
    const on = q.industries.has(k);
    b.setAttribute('aria-pressed', String(on));
    const n = everything.filter((d) => matches(d, { ...q, industries: new Set([k]) })).length;
    $('.n', b).textContent = String(n);
    b.disabled = !n && !on;
  }
  for (const b of $$<HTMLButtonElement>('.sw', panel)) {
    const k = b.dataset.color!;
    const on = q.colors.has(k);
    b.setAttribute('aria-pressed', String(on));
    const n = everything.filter((d) => matches(d, { ...q, colors: new Set([k]) })).length;
    b.title = `${swatch[k].name} · ${plural(n)}`;
    b.disabled = !n && !on;
  }
  const nf = q.industries.size + q.colors.size + (q.type === 'all' ? 0 : 1);
  $('[data-filter-n]').textContent = nf ? String(nf) : '';
  $('[data-fp-clear]').hidden = !nf;

  $$<HTMLElement>('[data-sort-key]', sorts).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.sortKey === q.sort)));
  placeSort();
  ddBtn.innerHTML = `<span>${ACCESS[q.access]}</span>${icon.chevronDown}`;
  ddBtn.classList.toggle('set', q.access !== 'any');
  for (const b of $$<HTMLElement>('[data-access]', ddMenu)) {
    const k = b.dataset.access as Query['access'];
    b.setAttribute('aria-selected', String(q.access === k));
    $('.n', b).textContent = String(everything.filter((d) => matches(d, { ...q, access: k })).length);
  }

  // Active filters, removable one by one
  const chips: string[] = [];
  if (q.type !== 'all') chips.push(`<button class="chip" type="button" aria-pressed="true" data-rm="type:">${esc(typeName(q.type))}${icon.close}</button>`);
  q.industries.forEach((k) => chips.push(`<button class="chip" type="button" aria-pressed="true" data-rm="industry:${k}">${esc(catalog.industries[k])}${icon.close}</button>`));
  q.colors.forEach((k) => chips.push(`<button class="chip" type="button" aria-pressed="true" data-rm="color:${k}"><i class="dot" style="--c:${swatch[k].hex}"></i>${esc(swatch[k].name)}${icon.close}</button>`));
  if (q.access !== 'any') chips.push(`<button class="chip" type="button" aria-pressed="true" data-rm="access:">${ACCESS[q.access]}${icon.close}</button>`);
  activeRow.innerHTML = chips.length || q.q.trim()
    ? `<span class="count">${plural(results.length)}</span>${chips.join('')}${chips.length > 1 ? '<button class="clear-all" type="button" data-rm="all">Clear all</button>' : ''}`
    : '';
  toUrl();
}

activeRow.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rm]');
  if (!b) return;
  const [kind, v] = b.dataset.rm!.split(':');
  if (kind === 'type') q.type = 'all';
  if (kind === 'industry') q.industries.delete(v);
  if (kind === 'color') q.colors.delete(v);
  if (kind === 'access') q.access = 'any';
  if (kind === 'all') { q.industries.clear(); q.colors.clear(); q.access = 'any'; q.type = 'all'; }
  update();
});

empty.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('[data-reset]')) return;
  q = emptyQuery();
  search.value = '';
  syncClear();
  update();
});

// Links in a design's details (type, industry, colour) filter the library.
addEventListener('pi:filter', (e) => {
  const next = fromUrl((e as CustomEvent).detail as URLSearchParams);
  q = { ...emptyQuery(), type: next.type, industries: next.industries, colors: next.colors };
  search.value = '';
  syncClear();
  update();
  $('#library').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
});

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
