import gsap from 'gsap';
import { CARDS, DETAILS, LAYERS, SIZES, WAYS } from './data';
import type { Stage } from './stage';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const QA: [string, string][] = [
  ['How does it fit?', 'True to your road size, with room ahead of the toes for long descents. Between sizes, go up.'],
  ['How bright are the ribs?', 'They return a headlamp beam to where it came from. A runner behind you sees the shoe from about 180 metres.'],
  ['Can I wash it?', 'Cold water, a soft brush, and the sockliner out. Dry it away from the stove.'],
  ['How long does it last?', 'Most pairs see 700 to 900 km. Send the old ones back and we grind the outsole into the next.'],
  ['What if it is wrong?', 'Run in it for thirty days. If it is not your shoe, we take it back muddy.'],
];

/** Builds everything that comes from data. Returns the windows the rack shoes are drawn through. */
export function build() {
  $('.details').innerHTML = DETAILS.map((d, i) => `<li><button type="button" data-d="${i}" aria-pressed="false"><b data-gait>${d.title}</b><span>${d.text}</span></button></li>`).join('');
  $('.rack').innerHTML = CARDS.map((id) => { const w = WAYS[id]; return `<article class="card" style="--ui:${w.ui}" data-way="${id}"><header><h3 data-gait>${w.name}</h3><p>€${w.price}</p></header><p class="gnd">${w.ground}</p><div class="win" role="img" aria-label="${w.name}, the ${w.ground.toLowerCase()} shoe"></div><div class="low"><ul><li>${w.tags[0]}</li><li>${w.tags[1]}</li></ul><div class="pick"><div class="sizes" role="group" aria-label="Size, EU">${SIZES.map((s) => `<button type="button" data-size="${s}" aria-label="Add ${w.name}, size ${s}">${s}</button>`).join('')}</div></div></div></article>`; }).join('');
  $('.notes').innerHTML = LAYERS.map((l) => `<li><h3>${l.title}<b>${l.grams} g</b></h3><p>${l.text}</p></li>`).join('');
  $('.scale').innerHTML = LAYERS.map((l) => `<i style="flex:${l.grams}"></i>`).join('');
  $('.qa').innerHTML = QA.map(([q, a], i) => `<details name="qa"${i ? '' : ' open'}><summary data-gait>${q}</summary><p>${a}</p></details>`).join('');
  return $$('.card .win');
}

/** A stride through the letters: each one lengthens as the wave reaches it, then gives the width back. */
export function gait(root: ParentNode = document) {
  for (const el of $$('[data-gait]', root)) {
    if (el.dataset.gaitOn !== undefined) continue; el.dataset.gaitOn = '';
    split(el); if (calm) continue;
    const host = el.closest<HTMLElement>('a,button,summary,.card') ?? el; let tw: gsap.core.Tween | null = null;
    const go = () => { if (tw?.isActive()) return; const c = $$('.c', el), st = { t: -2 }; tw = gsap.to(st, { t: c.length + 2, duration: 0.34 + c.length * 0.028, ease: 'sine.inOut', onUpdate: () => c.forEach((x, i) => { const d = (i - st.t) / 1.7, k = Math.exp(-d * d); x.style.fontVariationSettings = `"wdth" ${100 + 46 * k - 12 * Math.exp(-(((i - st.t - 4) / 2.4) ** 2))}`; }), onComplete: () => { c.forEach((x) => { x.style.fontVariationSettings = ''; }); } }); };
    host.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') go(); }); host.addEventListener('focus', go);
  }
}
export function split(el: HTMLElement) { const t = el.textContent ?? ''; el.innerHTML = `<span class="sr">${t}</span><span aria-hidden="true">${t.split(' ').map((w) => `<span class="w">${[...w].map((c) => `<span class="c">${c}</span>`).join('')}</span>`).join(' ')}</span>`; }

/** Headings land letter by letter, wide on contact and narrow on the push. */
export function rise() {
  const set = (h: HTMLElement) => { for (const line of $$(':scope > span', h)) { const t = line.textContent ?? ''; line.innerHTML = `<span class="sr">${t}</span><span class="ln" aria-hidden="true">${t.split(' ').map((w) => `<span class="w">${[...w].map((c) => `<span class="c">${c}</span>`).join('')}</span>`).join(' ')}</span>`; } };
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); play(e.target as HTMLElement); } }, { rootMargin: '0px 0px -18% 0px' });
  const play = (h: HTMLElement) => { if (h.dataset.in !== undefined) { gsap.fromTo(h, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease: 'power3.out', delay: 0.15 }); return; }
    const c = $$('.c', h); h.style.visibility = 'visible'; gsap.fromTo(c, { yPercent: 108 }, { yPercent: 0, duration: 0.85, stagger: 0.018, ease: 'power4.out' }); c.forEach((x, i) => { const o = { w: 60 }; gsap.to(o, { keyframes: [{ w: 148, duration: 0.42, ease: 'power3.out' }, { w: 112, duration: 0.75, ease: 'power3.inOut' }], delay: i * 0.018, onUpdate: () => { x.style.fontVariationSettings = `"wdth" ${o.w}`; } }); }); };
  for (const h of $$('[data-rise]')) { set(h); if (!calm) { h.style.visibility = 'hidden'; io.observe(h); } }
  if (!calm) for (const p of $$('main section:not(.hero) [data-in]')) { p.style.opacity = '0'; io.observe(p); }
}

interface Line { id: string; size: string; n: number }
/** Bag drawer. Nothing leaves the page: connect a shop where `pay` is clicked. */
export class Bag {
  private lines: Line[] = []; private el = $<HTMLDialogElement>('#bag');
  constructor(private changed: (open: boolean) => void) {
    for (const b of $$('[data-bag]')) b.addEventListener('click', () => this.open());
    $('.shut', this.el).addEventListener('click', () => this.close());
    this.el.addEventListener('cancel', (e) => { e.preventDefault(); this.close(); }); this.el.addEventListener('click', (e) => { if (e.target === this.el) this.close(); });
    $('.pay', this.el).addEventListener('click', () => { $('small', this.el).textContent = this.lines.length ? 'This is a concept site, so nothing has been ordered.' : 'Pick a shoe and a size first.'; });
    $('.items', this.el).addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-q]'); if (!b) return; const l = this.lines[Number(b.dataset.i)]; l.n += Number(b.dataset.q); if (l.n < 1) this.lines.splice(Number(b.dataset.i), 1); this.draw(); ($('.items button', this.el) ?? $('.shut', this.el)).focus(); });
    $('.items', this.el).addEventListener('change', (e) => { const s = e.target as HTMLSelectElement; if (s.dataset.i) { this.lines[Number(s.dataset.i)].size = s.value; this.draw(); } });
    this.draw();
  }
  add(id: string, size: string) { const l = this.lines.find((x) => x.id === id && x.size === size); if (l) l.n++; else this.lines.push({ id, size, n: 1 }); this.draw(); if (!calm) gsap.fromTo('.bag b', { scale: 1.7 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1,.5)' }); this.open(); }
  open() { if (this.el.open) return; this.el.showModal(); this.changed(true); if (!calm) gsap.fromTo(this.el, { xPercent: 104 }, { xPercent: 0, duration: 0.6, ease: 'expo.out' }); }
  close() { const end = () => { this.el.close(); this.changed(false); }; if (calm) end(); else gsap.to(this.el, { xPercent: 104, duration: 0.34, ease: 'power3.in', onComplete: end }); }
  private draw() {
    const n = this.lines.reduce((a, l) => a + l.n, 0), sum = this.lines.reduce((a, l) => a + l.n * WAYS[l.id].price, 0); $('.bag b').textContent = String(n); $('.bag').setAttribute('aria-label', `Bag, ${n} ${n === 1 ? 'item' : 'items'}`); $('footer b', this.el).textContent = `€${sum.toLocaleString('en')}`; $('small', this.el).textContent = ''; this.el.classList.toggle('empty', !n);
    $('.items', this.el).innerHTML = this.lines.map((l, i) => { const w = WAYS[l.id]; return `<li style="--a:${w.body};--b:${w.foam};--c:${w.sole}"><i aria-hidden="true"></i><div><h3>${w.name}</h3><label>Size <select data-i="${i}">${SIZES.map((s) => `<option${s === l.size ? ' selected' : ''}>${s}</option>`).join('')}</select></label></div><div class="qty"><button type="button" data-q="-1" data-i="${i}" aria-label="One fewer ${w.name}">−</button><output>${l.n}</output><button type="button" data-q="1" data-i="${i}" aria-label="One more ${w.name}">+</button></div><p>€${w.price * l.n}</p></li>`; }).join('');
  }
}

export function wireUp(stage: Stage, bag: Bag, sound: { tap(): void }) {
  for (const b of $$<HTMLElement>('[data-add]')) b.addEventListener('click', () => bag.add(b.dataset.add!, '42'));
  // rack
  $$('.card').forEach((c, i) => {
    const id = c.dataset.way!, on = () => { if (stage.hotCard !== i) sound.tap(); stage.hotCard = i; stage.tint = WAYS[id].ui; $('.rack').classList.add('busy'); c.classList.add('hot'); }, off = () => { if (stage.hotCard === i) { stage.hotCard = -1; stage.tint = null; $('.rack').classList.remove('busy'); } c.classList.remove('hot'); };
    c.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') on(); }); c.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') off(); });
    c.addEventListener('focusin', on); c.addEventListener('focusout', (e) => { if (!c.contains(e.relatedTarget as Node)) off(); });
    c.addEventListener('click', (e) => { const s = (e.target as Element).closest<HTMLElement>('[data-size]'); if (s) bag.add(id, s.dataset.size!); else { $$('.card').forEach((x) => x !== c && x.classList.remove('hot')); on(); } });
  });
  // details
  const ds = $$<HTMLButtonElement>('.details button'); let pinned = -1;
  const show = (i: number) => { if (i !== stage.focus && i >= 0) sound.tap(); stage.focus = i; ds.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); $('.details').classList.toggle('busy', i >= 0); };
  ds.forEach((b, i) => { b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(i); }); b.addEventListener('focus', () => { if (b.matches(':focus-visible')) show(i); }); b.addEventListener('click', () => { pinned = pinned === i ? -1 : i; show(pinned); }); });
  $('.details').addEventListener('pointerleave', (e) => { if ((e as PointerEvent).pointerType === 'mouse') show(pinned); }); $('.details').addEventListener('focusout', (e) => { if (!$('.details').contains((e as FocusEvent).relatedTarget as Node)) show(pinned); });
  // newsletter
  $<HTMLFormElement>('.mail').addEventListener('submit', (e) => { e.preventDefault(); const f = e.currentTarget as HTMLFormElement, i = $<HTMLInputElement>('input', f), ok = i.value.trim() !== '' && i.checkValidity(); i.setAttribute('aria-invalid', String(!ok)); $('p', f).textContent = ok ? 'Thanks. This is a concept site, so nothing was sent.' : 'That does not look like an email address.'; if (!ok) i.focus(); });
}
