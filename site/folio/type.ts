import { $$, calm, lite } from './util';

/** Breaks an element's words into letters, without breaking words or what a screen reader hears. */
export function split(el: Element) {
  if (el.querySelector('.c')) return $$('.c', el);
  const said = document.createElement('span'); said.className = 'vh'; said.textContent = el.textContent!.replace(/\s+/g, ' ').trim();
  const shown = document.createElement('span'); shown.setAttribute('aria-hidden', 'true');
  let i = 0;
  for (const n of [...el.childNodes]) {
    if (n.nodeType !== 3) { if ((n as Element).tagName !== 'BR') { const w = document.createElement('span'); w.className = 'c'; w.append(n); w.style.setProperty('--i', String(i++)); shown.append(w); } else shown.append(n); continue; }
    for (const word of n.textContent!.split(/(\s+)/)) {
      if (!word.trim()) { if (word) shown.append(' '); continue; }
      const w = document.createElement('span'); w.className = 'w';
      for (const ch of word) { const c = document.createElement('span'); c.className = 'c'; c.textContent = ch; c.style.setProperty('--i', String(i++)); w.append(c); }
      shown.append(w);
    }
  }
  el.replaceChildren(said, shown);
  return $$('.c', el);
}

/** Letters, blocks and cards come into focus when they arrive, and go out of it when they leave below. */
export function reveal(root: ParentNode, scroller: Element | null = null) {
  for (const el of $$('[data-type]', root)) split(el);
  const io = new IntersectionObserver((list) => {
    let n = 0;
    for (const e of list) {
      const el = e.target as HTMLElement;
      if (e.isIntersecting) { if (!el.hasAttribute('data-type')) el.style.setProperty('--d', `${n++ * .11}s`); el.classList.add('in'); }
      else if (e.boundingClientRect.top > (e.rootBounds?.height ?? innerHeight) * .5) el.classList.remove('in');
    }
  }, { root: scroller, rootMargin: '0px 0px -9% 0px', threshold: .04 });
  for (const el of $$('[data-type]:not([data-type=now]), [data-rise]:not(.hero [data-rise]), [data-card]', root)) io.observe(el);
  return io;
}

/** A sentence that sharpens as it is scrolled through. */
export function scrub(el: HTMLElement) {
  const cs = split(el), last = new Float32Array(cs.length).fill(-1);
  return () => {
    const r = el.getBoundingClientRect(), vh = innerHeight;
    if (r.bottom < -vh * .2 || r.top > vh * 1.2) return;
    const p = calm ? 1 : Math.min(1, Math.max(0, (vh * .92 - r.top) / (vh * .50 + r.height * .55)));
    cs.forEach((c, i) => {
      const k = Math.min(1, Math.max(0, (p * (cs.length + 16) - i) / 16)), q = Math.round(k * 24) / 24;
      if (q === last[i]) return; last[i] = q;
      c.style.opacity = String((lite ? .16 : .06) + (lite ? .84 : .94) * q); if (lite) return; c.style.filter = q >= 1 ? 'none' : `blur(${((1 - q) * 11).toFixed(1)}px)`; c.style.translate = `${((1 - q) * .1).toFixed(3)}em 0`;
    });
  };
}
