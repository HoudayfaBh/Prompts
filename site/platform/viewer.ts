// Opening a design: a sheet over the library with the design's preview (its
// scroll-through video, or its picture until it has one), the prompt and the
// code. The URL is ?d=<slug>, so a design can be linked to directly.
//
// A video is picked up from site/public/previews/<slug>.mp4 or .webm (and a
// poster from <slug>.webp); it plays muted and loops, like Motion Sites.
import { card, save } from './card';
import {
  LIVE_LINKS, ambient, ambientNow, coverUrl, designs as all, formatDate, industryLabel, liveUrl, posterUrl, previewSources, related, root,
  colorName, styleLabel, typeLabel, type Design,
} from './catalog';
import { getPrompt } from './api';
import { canUse, isSaved, session } from './session';
import { upgradeModal, useDesign, authModal } from './shell';
import { $, el, esc, icon } from './ui';

/** The current address with ?d= set, keeping any other parameters. */
const withD = (slug: string) => { const u = new URL(location.href); u.searchParams.set('d', slug); return u; };

export interface Viewer {
  open: (d: Design, push?: boolean) => void;
  close: (fromHistory?: boolean) => void;
  isOpen: () => boolean;
  current: () => Design | null;
}

export function createViewer(list: () => Design[]): Viewer {
  const root$ = el(`<div class="viewer" role="dialog" aria-modal="true" aria-label="Design">
    <div class="backdrop"></div>
    <div class="scroller">
      <div class="sheet">
        <div class="v-top"><div class="wrap" style="display:flex;align-items:center;gap:14px;height:100%">
          <button class="icon-btn glass" type="button" data-close aria-label="Back to the library">${icon.close}</button>
          <div class="crumbs label"></div>
          <div class="pager">
            <button class="icon-btn" type="button" data-prev aria-label="Previous design">${icon.chevronLeft}</button>
            <span data-pos></span>
            <button class="icon-btn" type="button" data-next aria-label="Next design">${icon.chevronRight}</button>
          </div>
        </div></div>
        <div class="wrap v-main">
          <div class="stage-col">
            <div class="stage">
              <img class="poster" alt="">
            </div>
          </div>
          <aside class="info" data-info></aside>
        </div>
        <section class="wrap v-more"><h2>More like this</h2><ul class="grid compact" data-more></ul></section>
      </div>
    </div>
    <div class="v-dock">
      <span data-dock-main style="display:contents"></span>
      <button class="icon-btn glass" type="button" data-code aria-label="Download code">${icon.download}</button>
      <button class="icon-btn glass save" type="button" data-save aria-label="Save">${icon.heart}</button>
    </div>
  </div>`);
  document.body.append(root$);

  const scroller = $('.scroller', root$);
  const top = $('.v-top', root$);
  const stage = $('.stage', root$);
  const poster = $<HTMLImageElement>('.poster', stage);
  const info = $('[data-info]', root$);
  const more = $('[data-more]', root$);

  let d: Design | null = null;
  let open = false;
  let pushed = false;
  let video: HTMLVideoElement | null = null;
  const pageTitle = document.title;

  /* ----- Info column ----- */

  const highlight = (text: string) => esc(text).split('\n').map((line) => {
    if (/^#{1,3} /.test(line)) return `<span class="h">${line.replace(/^#{1,3} /, '')}</span>`;
    if (/^- /.test(line)) return `<span class="b">–</span> ${line.slice(2)}`;
    const n = line.match(/^(\d+\.) (.*)$/);
    if (n) return `<span class="b">${n[1]}</span> ${n[2]}`;
    return line;
  }).join('\n');

  const promptCard = (x: Design) => {
    if (!x.prompt) return '';
    const unlocked = canUse(x);
    const lockLine = `<span class="l">${icon.lock}${x.access === 'free' ? 'Free with an account' : 'Included with Premium'}</span>`;
    return `<div class="prompt-card ${unlocked ? 'open' : 'locked'}">
      <div class="ph"><span class="label">Prompt · ${x.prompt.words} words</span>
        ${unlocked ? `<button class="icon-btn" type="button" data-copy aria-label="Copy prompt">${icon.copy}</button>` : ''}</div>
      <pre data-text>${highlight(x.prompt.lead)}</pre>
      ${unlocked ? '' : `<div class="pf">${lockLine}</div>`}
    </div>`;
  };

  const drawInfo = () => {
    if (!d) return;
    const x = d;
    const unlocked = canUse(x);
    const note = unlocked
      ? `${icon.check}<span>${x.access === 'free' ? 'Free design: the prompt and code are yours.' : 'Included in your plan.'}</span>`
      : x.access === 'free' ? `<span>A free design: sign up to copy its prompt and code.</span>` : `<span>Opens the prompt and code of every design.</span>`;
    // The main action says what it takes: copy when it's yours, otherwise
    // what opens it. The tag above the title is gone; the button says it.
    const main = (cls: string) => unlocked
      ? `<button class="btn btn-primary ${cls}" type="button" data-copy><span>${icon.copy}</span><span>Copy prompt</span></button>`
      : x.access === 'free'
        ? `<button class="btn btn-primary ${cls}" type="button" data-unlock><span>Sign up free</span></button>`
        : `<button class="btn btn-primary ${cls}" type="button" data-unlock><span>${icon.sparkle}</span><span>Go Premium</span></button>`;
    info.innerHTML = `
      <h1 class="display">${esc(x.name)}</h1>
      <p class="desc">${esc(x.description)}</p>
      <div class="cta">
        ${main('btn-lg btn-block')}
        <div class="row">
          <button class="btn btn-glass btn-lg" type="button" data-code><span>${icon.download}</span><span>Download code</span></button>
          ${LIVE_LINKS ? `<a class="icon-btn glass live-btn" href="${liveUrl(x)}" target="_blank" rel="noopener" title="Open live" aria-label="Open ${esc(x.name)} live in a new tab">${icon.arrowUpRight}</a>` : ''}
          <button class="icon-btn glass save${isSaved(x.slug) ? ' on' : ''}" type="button" data-save data-slug="${x.slug}" aria-pressed="${isSaved(x.slug)}" aria-label="Save">${isSaved(x.slug) ? icon.heartFill : icon.heart}</button>
        </div>
        <p class="note">${note}</p>
      </div>
      <div class="prompt-slot">${promptCard(x)}</div>
      <dl class="specs" data-specs></dl>`;
    $('[data-dock-main]', root$).outerHTML = `<span data-dock-main style="display:contents">${main('')}</span>`;
    $('[data-specs]', info).innerHTML = `
        <div><dt>Type</dt><dd><a href="${root}?type=${x.type}" data-filter>${esc(typeLabel(x))}</a></dd></div>
        <div><dt>Industry</dt><dd><a href="${root}?industry=${x.industry}" data-filter>${esc(industryLabel(x))}</a></dd></div>
        <div><dt>Style</dt><dd>${esc(x.styles.map(styleLabel).join(', '))}</dd></div>
        ${x.colors.length ? `<div><dt>Colour</dt><dd>${x.colors.map((c) => `<a href="${root}?color=${c}" data-filter>${esc(colorName(c))}</a>`).join(', ')}</dd></div>` : ''}
        <div><dt>Built with</dt><dd>${esc(x.stack.join(' · '))}</dd></div>
        <div><dt>Added</dt><dd>${formatDate(x.added)}</dd></div>`;
    const dockSave = $('.v-dock [data-save]', root$);
    dockSave.dataset.slug = x.slug;
    dockSave.classList.toggle('on', isSaved(x.slug));
    dockSave.innerHTML = isSaved(x.slug) ? icon.heartFill : icon.heart;
    if (unlocked && x.prompt) {
      getPrompt(x.slug).then((text) => {
        if (d !== x) return;
        const pre = info.querySelector('[data-text]');
        if (pre) pre.innerHTML = highlight(text);
      }).catch(() => { /* keep the lead */ });
    }
  };

  /* ----- Content ----- */

  const show = (next: Design) => {
    d = next;
    root$.style.setProperty('--amb', ambientNow(next));
    ambient(next).then((c) => { if (d === next) root$.style.setProperty('--amb', c); });

    poster.src = posterUrl(next) || coverUrl(next);
    video?.remove();
    video = null;
    if (next.preview.length) {
      video = el<HTMLVideoElement>('<video class="pv" muted loop playsinline autoplay preload="auto" aria-hidden="true"></video>');
      video.poster = posterUrl(next);
      for (const s of previewSources(next).reverse()) video.append(el(`<source src="${s.src}" type="${s.type}">`));
      video.addEventListener('playing', () => video?.classList.add('ready'));
      poster.after(video);
    }

    const crumbs = $('.crumbs', root$);
    crumbs.innerHTML = `<a href="${root}" data-close-link>Library</a><span class="sep">/</span><span>${esc(typeLabel(next))}</span>`;
    const l = list().length ? list() : all;
    const i = l.findIndex((x) => x.slug === next.slug);
    $('[data-pos]', root$).textContent = i >= 0 ? `${i + 1} / ${l.length}` : '';
    drawInfo();

    more.replaceChildren(...related(next, 4).map((x) => card(x, {
      sizes: '(min-width: 1100px) 300px, 45vw',
      onOpen: (y) => { show(y); history.replaceState({ d: y.slug }, '', withD(y.slug)); scroller.scrollTo({ top: 0, behavior: 'smooth' }); },
    })));
    document.title = `${next.name} · Promptinspo`;
  };

  const step = (dir: 1 | -1) => {
    if (!d) return;
    const l = list().length ? list() : all;
    const i = l.findIndex((x) => x.slug === d!.slug);
    const next = l[(i + dir + l.length) % l.length];
    show(next);
    history.replaceState({ d: next.slug }, '', withD(next.slug));
    scroller.scrollTo({ top: 0 });
  };

  /* ----- Events ----- */

  root$.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    if (!d) return;
    if (t.closest('[data-close]')) { api.close(); return; }
    if (t.closest('[data-close-link]')) { e.preventDefault(); api.close(); return; }
    if (t.closest('[data-prev]')) { step(-1); return; }
    if (t.closest('[data-next]')) { step(1); return; }
    const copy = t.closest<HTMLElement>('[data-copy]');
    if (copy) { await useDesign(d, 'prompt', copy); return; }
    const code = t.closest<HTMLElement>('[data-code]');
    if (code) { await useDesign(d, 'code', code); return; }
    if (t.closest('[data-save]')) { await save(d); return; }
    if (t.closest('[data-unlock]')) {
      if (d.access === 'free') await authModal({ design: d, title: 'Sign up to copy this prompt', sub: `${d.name} is free. Create an account and its prompt and code are yours.` });
      else upgradeModal(d);
      return;
    }
    const f = t.closest<HTMLAnchorElement>('[data-filter]');
    if (f) { e.preventDefault(); api.close(); dispatchEvent(new CustomEvent('pi:filter', { detail: new URL(f.href).searchParams })); }
  });

  scroller.addEventListener('scroll', () => top.classList.toggle('scrolled', scroller.scrollTop > 8), { passive: true });

  document.addEventListener('keydown', (e) => {
    if (!open || document.querySelector('.modal-root')) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'Escape') api.close();
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });

  addEventListener('pi:session', () => { if (open) drawInfo(); });
  void session;

  const api: Viewer = {
    open(next, push = true) {
      show(next);
      if (!open) {
        open = true;
        root$.classList.add('open');
        document.body.classList.add('locked');
        scroller.scrollTop = 0;
        requestAnimationFrame(() => $<HTMLElement>('[data-close]', root$).focus({ preventScroll: true }));
      }
      if (push) {
        const url = new URL(location.href);
        url.searchParams.set('d', next.slug);
        history.pushState({ d: next.slug }, '', url);
        pushed = true;
      }
    },
    close(fromHistory = false) {
      if (!open) return;
      open = false;
      root$.classList.remove('open');
      document.body.classList.remove('locked');
      video?.pause();
      document.title = pageTitle;
      const slug = d?.slug;
      if (!fromHistory) {
        if (pushed) history.back();
        else {
          const url = new URL(location.href);
          url.searchParams.delete('d');
          history.replaceState(null, '', url);
        }
      }
      pushed = false;
      if (slug) document.querySelector<HTMLElement>(`.grid [data-slug="${slug}"] .name`)?.focus({ preventScroll: true });
    },
    isOpen: () => open,
    current: () => d,
  };
  return api;
}
