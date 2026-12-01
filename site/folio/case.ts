import Lenis from 'lenis';
import { bySlug, projects } from './content';
import { reveal } from './type';
import { $, calm, lite, clamp, cover, file, site } from './util';

/** One project's page, laid over the home page. */
export class Case {
  el: HTMLElement; lenis: Lenis | null = null; private io: IntersectionObserver; private cover: HTMLElement | null = null;
  constructor(public slug: string, host: HTMLElement) {
    const p = bySlug(slug)!, next = projects[(projects.indexOf(p) + 1) % projects.length];
    const el = (this.el = document.createElement('article')); el.className = 'page'; el.setAttribute('aria-label', p.name);
    p.tint.forEach((c, i) => el.style.setProperty(`--c${i}`, c));
    const shots = Array.from({ length: p.shots }, (_, i) => `<img src="${file(`${slug}-${i + 1}.webp`)}" width="1440" height="900" alt="${p.name}, view ${i + 2}" loading="lazy" data-card>`).join('');
    el.innerHTML = `
      <header class="top"><h1 data-type tabindex="-1">${p.name}</h1><p class="sub" data-rise>${p.line}</p>
        <p class="acts" data-rise><a class="btn light" href="${site(slug)}" target="_blank" rel="noopener">Open the live site</a><a class="btn glass" href="#work" data-home>All work</a></p></header>
      <div class="screen"><img src="${cover(slug)}" width="1600" height="1000" alt="${p.name}, opening view"><button class="btn glass" type="button">Run it here</button></div>
      <section class="tell"><dl><div><dt>Type</dt><dd>${p.kind}</dd></div><div><dt>I did</dt><dd>${p.made.join(', ')}</dd></div><div><dt>Year</dt><dd>2026</dd></div><div><dt>Colours</dt><dd class="swatch">${p.tint.map((c) => `<i style="background:${c}"></i>`).join('')}</dd></div></dl>
        <div class="txt"><div data-rise><h2>The idea</h2><p>${p.idea}</p></div><div data-rise><h2>How it works</h2><p>${p.how}</p></div></div></section>
      <div class="shots${p.shots > 1 ? ' two' : ''}">${shots}</div>
      <a class="next" href="#/work/${next.slug}"><span>Next project</span><b>${next.name}</b></a>`;
    host.append(el);
    this.io = reveal(el, el); this.cover = $<HTMLElement>('.screen img', el);
    $('.screen button', el).addEventListener('click', (e) => {
      const b = e.currentTarget as HTMLElement, f = document.createElement('iframe');
      f.src = site(slug); f.title = `${p.name}, running live`; f.allow = 'autoplay'; b.before(f); b.remove();
    });
    if (!calm && !lite) this.lenis = new Lenis({ wrapper: el, content: el, lerp: .11, smoothWheel: true });
    // `content` is the scroller itself, so tell it when pictures change the height
    new ResizeObserver(() => this.lenis?.resize()).observe($('.tell', el));
  }
  get y() { return this.el.scrollTop; }
  get left() { return this.el.scrollHeight - this.el.clientHeight - this.y; }
  get toneY() { return $('.top', this.el).offsetHeight - 36; }
  frame(now: number) { this.lenis?.raf(now); if (this.cover && !calm && !lite) { const r = this.cover.parentElement!.getBoundingClientRect(); this.cover.style.scale = String(1 + .07 * clamp(r.top / innerHeight)); } }
  remove() { this.io.disconnect(); this.lenis?.destroy(); this.el.remove(); }
}
