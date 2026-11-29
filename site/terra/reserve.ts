// The booking panel. Works end to end but sends nothing: the submit handler is where a booking engine goes.
export const rooms = {
  slot: { name: 'Slot Room', rate: 640, note: 'One window, floor to sky. 38\u00a0m²', img: 's1.webp' },
  cistern: { name: 'Cistern Suite', rate: 980, note: 'Private plunge pool under an oculus. 64\u00a0m²', img: 's2.webp' },
  rim: { name: 'Rim House', rate: 1480, note: 'Open courtyard at the edge of the valley. 120\u00a0m²', img: 's3.webp' },
};
type Key = keyof typeof rooms;
const euro = (n: number) => '€' + n.toLocaleString('en-GB');
const day = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const DAYS = 864e5;

export function setupReserve(base: string, onToggle: (open: boolean) => void) {
  const dlg = document.querySelector<HTMLDialogElement>('#reserve')!;
  const $ = <T extends HTMLElement>(s: string) => dlg.querySelector<T>(s)!;
  const now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  let room: Key = 'slot', guests = 2, from: number | null = null, to: number | null = null, hover: number | null = null;
  let view = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
  // Closed June to September.
  const shut = (t: number) => { const m = new Date(t).getUTCMonth(); return t <= today || (m >= 5 && m <= 8); };

  $('.pick').insertAdjacentHTML('beforeend', (Object.keys(rooms) as Key[]).map((k) => `<label><input type="radio" name="room" value="${k}"><img src="${base}${rooms[k].img}" alt="" loading="lazy"><span><b>${rooms[k].name}</b><small>${rooms[k].note}</small></span><em>${euro(rooms[k].rate)}</em></label>`).join(''));
  const radios = [...dlg.querySelectorAll<HTMLInputElement>('input[name=room]')];
  for (const r of radios) r.addEventListener('change', () => { room = r.value as Key; draw(); });

  const grid = $('.grid');
  const blocked = (a: number, b: number) => { for (let t = a; t < b; t += DAYS) if (shut(t)) return true; return false; };
  function calendar() {
    const y = view.getUTCFullYear(), m = view.getUTCMonth(), lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7, n = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    $('.cal-h b').textContent = view.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    $<HTMLButtonElement>('.prev').disabled = view.getTime() <= today;
    const focused = (document.activeElement as HTMLElement)?.dataset?.t;
    grid.innerHTML = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => `<span>${d}</span>`).join('') + '<i></i>'.repeat(lead)
      + Array.from({ length: n }, (_, i) => { const t = Date.UTC(y, m, i + 1); return `<button type="button" data-t="${t}" aria-label="${new Date(t).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' })}"${shut(t) ? ' disabled' : ''}>${i + 1}</button>`; }).join('');
    if (focused) grid.querySelector<HTMLElement>(`[data-t="${focused}"]`)?.focus();
    paint();
  }
  function paint() {
    const end = to ?? (from !== null && hover !== null && hover > from && !blocked(from, hover) ? hover : null);
    for (const b of grid.querySelectorAll<HTMLButtonElement>('button')) {
      const t = +b.dataset.t!;
      b.classList.toggle('edge', t === from || t === to);
      b.classList.toggle('in', from !== null && end !== null && t > from && t < end);
      b.setAttribute('aria-pressed', String(t === from || t === to));
    }
  }
  const hint = (s: string) => { $('.hint').textContent = s; };
  grid.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button'); if (!b) return;
    const t = +b.dataset.t!;
    if (from === null || to !== null || t <= from) { from = t; to = null; } else if (blocked(from, t)) { from = t; to = null; } else to = t;
    hover = null; draw();
  });
  grid.addEventListener('pointerover', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b && from !== null && to === null) { hover = +b.dataset.t!; paint(); } });
  const turn = (d: number) => { view = new Date(Date.UTC(view.getUTCFullYear(), view.getUTCMonth() + d, 1)); calendar(); season(); };
  const season = () => { const m = view.getUTCMonth(); if (m >= 5 && m <= 8) hint('Closed for the summer, June to September.'); else say(); };
  $('.prev').addEventListener('click', () => turn(-1)); $('.next').addEventListener('click', () => turn(1));
  $('.less').addEventListener('click', () => { guests = Math.max(1, guests - 1); draw(); });
  $('.more').addEventListener('click', () => { guests = Math.min(room === 'rim' ? 4 : 2, guests + 1); draw(); });

  const nights = () => (from !== null && to !== null ? Math.round((to - from) / DAYS) : 0);
  const span = () => `${day(new Date(from!))} to ${day(new Date(to!))}`;
  function say() { hint(from === null ? 'Choose the night you arrive.' : to === null ? `Arriving ${day(new Date(from))}. Now choose the day you leave.` : span()); }
  function draw() {
    guests = Math.min(guests, room === 'rim' ? 4 : 2);
    for (const r of radios) r.checked = r.value === room;
    $('output').textContent = String(guests);
    $<HTMLButtonElement>('.less').disabled = guests <= 1; $<HTMLButtonElement>('.more').disabled = guests >= (room === 'rim' ? 4 : 2);
    const n = nights();
    $('.sum').innerHTML = n ? `<b>${euro(n * rooms[room].rate)}</b><span>${rooms[room].name}, ${n} night${n > 1 ? 's' : ''}</span>` : `<b>${euro(rooms[room].rate)}</b><span>${rooms[room].name}, per night</span>`;
    $<HTMLButtonElement>('.send').disabled = !n;
    say(); paint();
  }

  const close = () => { dlg.classList.add('leaving'); setTimeout(() => { dlg.classList.remove('leaving'); dlg.close(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420); };
  const thanks = (on: boolean) => { $('.thanks').hidden = !on; for (const s of ['.body', 'footer']) $(s).toggleAttribute('inert', on); dlg.classList.toggle('done', on); };
  function open(k?: string) {
    if (k && k in rooms) room = k as Key;
    thanks(false);
    while (shut(view.getTime() + 27 * DAYS)) view = new Date(Date.UTC(view.getUTCFullYear(), view.getUTCMonth() + 1, 1));
    calendar(); draw(); dlg.showModal(); onToggle(true);
  }
  for (const b of document.querySelectorAll<HTMLElement>('[data-reserve]')) b.addEventListener('click', () => open(b.dataset.reserve));
  for (const b of dlg.querySelectorAll('.shut')) b.addEventListener('click', close);
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dlg.addEventListener('close', () => onToggle(false));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  $('form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!nights()) return;
    thanks(true);
    $('.thanks p').textContent = `${rooms[room].name}, ${span()}. A good choice of nights.`;
    $<HTMLElement>('.thanks .shut').focus();
  });
}
