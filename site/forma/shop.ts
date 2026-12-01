import { collections, euro, kinds, line, pieces, sizes, type Kind, type Line, type Piece } from './content';
import { $, $$, asset, still } from './util';

type Row = { key: string; name: string; note: string; price: number; img: string; n: number };
const KEY = 'forma-bag', FREE = 150, SHIP = 12;
let rows: Row[] = [];
try { rows = JSON.parse(localStorage.getItem(KEY) ?? '[]'); if (!Array.isArray(rows)) rows = []; } catch { rows = []; }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch { /* the bag still works, it just will not be remembered */ } };
const total = () => rows.reduce((s, r) => s + r.price * r.n, 0);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

let drawer: HTMLDialogElement, sheet: HTMLDialogElement;
let toastTimer = 0;
export const toast = (s: string) => { const t = $('.toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = window.setTimeout(() => t.classList.remove('on'), 2400); };

export function add(r: Omit<Row, 'n'>, from?: DOMRect, n = 1) {
  const old = rows.find((x) => x.key === r.key); if (old) old.n += n; else rows.push({ ...r, n });
  keep(); count();
  const land = () => { const b = $('.bag'); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); };
  if (from && !still && !sheet.open) fly(r.img, from, land); else land();
  toast(`${r.name} is in your bag`);
}
export const rowOf = (p: Piece, size = sizes[1]): Omit<Row, 'n'> => p.plate
  ? { key: `${p.id}-${size.id}`, name: p.name, note: `${size.name}, ${size.cm} cm`, price: size.price, img: asset(p.img) }
  : { key: p.id, name: p.name, note: `${line(p.line).name}, ${p.size}`, price: p.price, img: asset(p.img) };

/** The piece itself goes to the bag, turning as it goes. */
function fly(src: string, a: DOMRect, done: () => void) {
  const b = $('.bag b').getBoundingClientRect(), i = new Image(); i.src = src; i.className = 'fly'; i.alt = ''; i.style.width = `${a.width}px`; i.style.height = `${a.height}px`;
  (document.body).append(i);
  const x0 = a.left, y0 = a.top, x1 = b.left + b.width / 2 - a.width / 2, y1 = b.top + b.height / 2 - a.height / 2, s = 34 / a.width;
  const f = Array.from({ length: 15 }, (_, k) => { const t = k / 14, e = t * t * (3 - 2 * t), lift = Math.sin(Math.PI * t) * -60; return { transform: `translate(${x0 + (x1 - x0) * e}px, ${y0 + (y1 - y0) * e + lift}px) rotate(${e * 300}deg) scale(${1 + (s - 1) * e})`, opacity: t > 0.93 ? 0 : 1 }; });
  i.animate(f, { duration: 950, easing: 'linear', fill: 'forwards' }).finished.then(() => { i.remove(); done(); });
}

function count() { const n = rows.reduce((s, r) => s + r.n, 0); $('[data-count]').textContent = String(n); $('.bag').setAttribute('aria-label', `Bag, ${n} ${n === 1 ? 'piece' : 'pieces'}`); if (drawer?.open) fill(); }

function fill() {
  const t = total(), ship = t >= FREE ? 0 : SHIP;
  drawer.innerHTML = `<header><h2 class="display">Your bag</h2><button class="close" data-x>Close</button></header>` + (rows.length
    ? `<ul>${rows.map((r, i) => `<li><img src="${esc(r.img)}" alt=""><div><h3>${esc(r.name)}</h3><p class="aside">${esc(r.note)}</p><div class="qty"><button data-d="-1" data-i="${i}" aria-label="One fewer ${esc(r.name)}">−</button><span>${r.n}</span><button data-d="1" data-i="${i}" aria-label="One more ${esc(r.name)}">+</button></div></div><b style="font-weight:400">${euro(r.price * r.n)}</b></li>`).join('')}</ul>
      <footer><p class="sum"><span>Total</span><span>${euro(t + ship)}</span></p><p class="ship">${ship ? `Includes ${euro(SHIP)} for packing and post. Free from ${euro(FREE)}.` : 'Packing and post are on us.'}</p><button class="add" data-pay><span>Check out</span><b>→</b></button><p class="told" role="status"></p></footer>`
    : `<div class="empty"><p>Nothing in it yet. An empty bag is like an empty plate, only less nice to look at.</p><button class="text" data-x>Back to the shop</button></div>`);
}
export function openBag() { fill(); drawer.showModal(); }

export function openPiece(p: Piece) {
  const c = line(p.line); let size = sizes[1];
  const others = pieces.filter((x) => x.line === p.line && x !== p).slice(0, 3);
  sheet.className = `piece${p.plate ? ' round' : ''}`; sheet.style.setProperty('--g', c.ground); sheet.setAttribute('aria-label', p.name);
  sheet.innerHTML = `<div class="pic"><img src="${asset(p.plate ? `disc-${p.line}.webp` : p.img)}" alt="${esc(p.name)}, ${c.name}"></div><div class="body"><div class="shut"><p class="aside">${c.name}, ${c.pigment.toLowerCase()}</p><button class="close" data-x>Close</button></div>
    <h2 class="display">${esc(p.name.replace(` plate`, p.plate ? '' : ' plate'))}</h2><p>${esc(p.text)}</p>
    <dl class="facts"><dt>Size</dt><dd data-size>${p.plate ? `${size.cm} cm across` : p.size}</dd><dt>Made of</dt><dd>White stoneware, tin glaze, ${c.pigment.toLowerCase()}</dd><dt>Ready</dt><dd>Leaves Faenza in four days</dd></dl>
    ${p.plate ? `<div class="sizes" role="radiogroup" aria-label="Size">${sizes.map((s) => `<button role="radio" aria-checked="${s === size}" data-s="${s.id}">${s.name}, ${s.cm}</button>`).join('')}</div>` : ''}
    <button class="add" data-buy><span>Add to bag</span><b>${euro(p.plate ? size.price : p.price)}</b></button>
    <div class="goes"><p class="aside">From the same table</p><div>${others.map((o) => `<button data-o="${o.id}" aria-label="${esc(o.name)}"><img src="${asset(o.img)}" alt=""></button>`).join('')}</div></div></div>`;
  sheet.onclick = (e) => {
    const t = e.target as HTMLElement; if (t === sheet || t.closest('[data-x]')) return sheet.close();
    const s = t.closest<HTMLElement>('[data-s]'); if (s) { size = sizes.find((x) => x.id === s.dataset.s)!; $$('[data-s]', sheet).forEach((b) => b.setAttribute('aria-checked', String(b === s))); $('[data-size]', sheet).textContent = `${size.cm} cm across`; $('[data-buy] b', sheet).textContent = euro(size.price); }
    const o = t.closest<HTMLElement>('[data-o]'); if (o) { sheet.scrollTop = 0; openPiece(pieces.find((x) => x.id === o.dataset.o)!); }
    if (t.closest('[data-buy]')) { add(rowOf(p, size)); sheet.close(); setTimeout(openBag, 260); }
  };
  if (!sheet.open) sheet.showModal();
}

export function shop(hooks: { live: () => Line; setLive: (l: Line) => void; lock: (on: boolean) => void }) {
  drawer = $('.drawer'); sheet = $('.piece'); count();
  for (const d of [drawer, sheet]) { d.addEventListener('close', () => { if (!drawer.open && !sheet.open) hooks.lock(false); }); new MutationObserver(() => { if (d.open) hooks.lock(true); }).observe(d, { attributes: true, attributeFilter: ['open'] }); }
  $('.bag').addEventListener('click', openBag);
  drawer.addEventListener('click', (e) => {
    const t = e.target as HTMLElement; if (t === drawer || t.closest('[data-x]')) return drawer.close();
    const q = t.closest<HTMLElement>('[data-d]'); if (q) { const i = Number(q.dataset.i), d = q.dataset.d!; rows[i].n += Number(d); if (rows[i].n < 1) rows.splice(i, 1); keep(); count(); fill(); ($(`[data-i="${i}"][data-d="${d}"]`, drawer) ?? $('[data-x]', drawer))?.focus(); }
    if (t.closest('[data-pay]')) $('.told', drawer).textContent = 'This shop is a concept, so there is nothing to pay. Your bag stays here, in this browser.';
  });

  // The catalogue.
  const grid = $('.grid'); let byLine: Line | null = null, byKind: Kind | null = null;
  const live = document.createElement('li'); live.className = 'cell live';
  const paintLive = () => { const c = line(hooks.live()); live.innerHTML = `<div class="swap" role="group" aria-label="Glaze on the plate">${collections.map((x) => `<button style="--c:${x.color}" data-l="${x.id}" aria-label="${x.name}" aria-pressed="${x === c}"></button>`).join('')}</div><button class="spot" aria-label="Open the ${c.name} plate"></button><div class="meta"><h3>${c.name} plate</h3><p class="price">${euro(64)}</p><p class="of">${c.creature}, 27 cm</p><button class="quick">Add to bag</button></div>`; };
  paintLive();
  live.addEventListener('click', (e) => { const t = e.target as HTMLElement, l = t.closest<HTMLElement>('[data-l]'); const p = pieces.find((x) => x.plate && x.line === hooks.live())!; if (l) { hooks.setLive(l.dataset.l as Line); paintLive(); $(`[data-l="${l.dataset.l}"]`, live).focus(); } else if (t.closest('.quick')) add(rowOf(p), square($('.spot', live).getBoundingClientRect())); else if (t.closest('.spot')) openPiece(p); });
  const square = (r: DOMRect) => { const s = Math.min(r.width, r.height) * 0.7; return new DOMRect(r.left + (r.width - s) / 2, r.top + (r.height - s) / 2, s, s); };
  const cells = pieces.map((p) => {
    const li = document.createElement('li'), c = line(p.line); li.className = `cell${p.plate ? ' plate' : ''}`; li.style.setProperty('--g', c.ground);
    li.innerHTML = `<button class="open" aria-label="Open ${esc(p.name)}, ${c.name}"><img src="${asset(p.img)}" alt="" loading="lazy" width="400" height="400"></button><div class="meta"><h3>${esc(p.name)}</h3><p class="price">${euro(p.price)}</p><p class="of">${p.plate ? `${c.creature}, 27 cm` : `${c.name}, ${p.size}`}</p><button class="quick" aria-label="Add ${esc(p.name)} to bag">Add to bag</button></div>`;
    $('.open', li).addEventListener('click', () => openPiece(p)); $('.quick', li).addEventListener('click', () => add(rowOf(p), $('img', li).getBoundingClientRect()));
    return { p, li };
  });
  const own = document.createElement('li'); own.className = 'cell own'; own.innerHTML = '<a href="#wheel"><span class="display">Or paint <i>your own</i></span><span>At the wheel, €96</span></a>';
  // With the live plate taking four cells, its own collection's plate is left out of the plain list.
  const show = (quick = false) => {
    const go = () => {
      const list = cells.filter(({ p }) => (!byLine || p.line === byLine) && (!byKind || p.kind === byKind)); const lead = !byKind || byKind === 'plates';
      grid.replaceChildren(...(lead ? [live] : []), ...list.filter(({ p }) => !(lead && p.plate && p.line === hooks.live())).map(({ li }) => li), ...(lead ? [own] : []));
      $('[data-status]').textContent = `${list.length} pieces shown`; grid.classList.remove('swap'); dispatchEvent(new Event('forma:layout'));
    };
    if (quick) return go(); grid.classList.add('swap'); setTimeout(go, 240);
  };
  const button = (label: string, color: string | null, on: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `${color ? `<i style="--c:${color}"></i>` : ''}${label}`; b.setAttribute('aria-pressed', 'false'); b.onclick = on; return b; };
  const L = $('[data-lines]'), K = $('[data-kinds]');
  const press = (root: Element, b: Element) => { for (const x of root.children) x.setAttribute('aria-pressed', String(x === b)); };
  L.append(...[null, ...collections].map((c) => { const b: HTMLButtonElement = button(c?.name ?? 'All five', c?.color ?? null, () => { byLine = c?.id ?? null; press(L, b); if (c) { hooks.setLive(c.id); paintLive(); } show(); }); return b; }));
  K.append(...([[null, 'Everything'], ...kinds] as [Kind | null, string][]).map(([k, n]) => { const b: HTMLButtonElement = button(n, null, () => { byKind = k; press(K, b); show(); }); return b; }));
  press(L, L.children[0]); press(K, K.children[0]); show(true);

  // A whole table at once.
  let people = 4; const price = () => Math.round((people * (64 + 48 + 68) + 136) * 0.88);
  const set = () => { $('[data-people]').textContent = String(people); $('[data-people] + span').textContent = people === 1 ? 'person' : 'people'; $('[data-set] b').textContent = euro(price()); };
  $('[data-less]').onclick = () => { people = Math.max(1, people - 1); set(); }; $('[data-more]').onclick = () => { people = Math.min(12, people + 1); set(); };
  $('[data-set]').onclick = () => { const n = people; add({ key: `table-${n}`, name: `A table for ${n}`, note: `${n * 3 + 1} pieces, Saltimbanco and Limonaia`, price: price(), img: asset('disc-limonaia.webp') }); };
  set();

  const form = $<HTMLFormElement>('.letter'); form.addEventListener('submit', (e) => { e.preventDefault(); const i = $<HTMLInputElement>('input', form); $('.reply', form).textContent = i.validity.valid ? 'Thank you. This is a concept shop, so your address goes nowhere.' : 'That address looks unfinished. Check it and try again.'; if (i.validity.valid) i.value = ''; else i.focus(); });
  return { refresh: () => { paintLive(); show(true); }, live };
}
