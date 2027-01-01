// The MCP page: the command for each tool in the band, then five requests and
// one picture that changes with them. The same design is found, looked at, read
// and put in a project, so the picture only ever moves on from where it was.
import { initShell } from '../shell';
import '../pages.css';
import '../mcp.css';
import { bySlug, coverSrcset, coverUrl, designUrl, previewSources, type Design } from '../catalog';
import { $, el, esc, icon, segmented, toast } from '../ui';

initShell();

/* ---------- Tabs: arrows move, as in any tab list ---------- */

function tabs(list: HTMLElement, pick: (i: number) => void) {
  const all = [...list.querySelectorAll<HTMLElement>('[role=tab]')];
  const set = (i: number) => {
    all.forEach((t, n) => { t.setAttribute('aria-selected', String(n === i)); t.tabIndex = n === i ? 0 : -1; });
    pick(i);
  };
  list.addEventListener('click', (e) => {
    const i = all.indexOf((e.target as HTMLElement).closest<HTMLElement>('[role=tab]')!);
    if (i >= 0) set(i);
  });
  list.addEventListener('keydown', (e) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const i = (all.indexOf(document.activeElement as HTMLElement) + by + all.length) % all.length;
    set(i);
    all[i].focus();
  });
  return { all, set };
}

/* ---------- Connect ---------- */

const tools = $('[data-tools]');
const place = segmented(tools);
const hows = [...document.querySelectorAll<HTMLElement>('.how')];
tabs(tools, (i) => { hows.forEach((h, n) => h.classList.toggle('on', n === i)); place(); });

document.querySelectorAll<HTMLElement>('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
  const code = b.parentElement!.querySelector('code')!;
  try {
    await navigator.clipboard.writeText(code.textContent!);
    toast('Copied');
  } catch {
    // No clipboard here: select it, so one key press copies it.
    getSelection()?.selectAllChildren(code);
    toast('Selected. Press copy on your keyboard', icon.copy);
  }
}));

/* ---------- Ask ---------- */

const asks = [
  { say: 'Find me something playful for a snack brand.', note: 'Finds designs from a name or a description', tool: 'search_designs' },
  { say: 'Show me the second one.', note: 'Looks at a design and its cover', tool: 'get_design' },
  { say: 'What is the prompt behind it?', note: 'Reads the full prompt behind a design', tool: 'get_prompt' },
  { say: 'Put its code in my project.', note: 'Puts its source code in a new folder', tool: 'get_source' },
  { say: 'Now build from the last design I saved.', note: 'Lists the designs you saved', tool: 'list_saved_designs' },
];
const HOLD = 5200;

const found = ['mochi', 'pop', 'crunch', 'aftertaste'];
const saved = ['cartographia', 'pelagic', 'otto', 'pigment', 'hollis', 'sumi'];
const star = bySlug.get('pop')!;

const shot = (d: Design, cls: string) => `<a class="shot ${cls}" href="${designUrl(d)}" aria-label="${esc(d.name)}, in the library">
  <img src="${coverUrl(d)}" srcset="${coverSrcset(d)}" sizes="(min-width: 900px) 60vw, 94vw" width="1600" height="1000" alt="" decoding="async" loading="lazy">
  ${cls.startsWith('s') ? `<i>${icon.heartFill}</i>` : ''}
</a>`;
const row = (name: string, cls = '') => `<li class="${cls}">${name}</li>`;

/** How a design's prompt begins, in plain words: its title line and Markdown marks left out. */
function opening(d: Design) {
  const text = (d.prompt?.lead ?? d.description).replace(/^#.*?brief\s+/, '').replace(/\*\*|`/g, '');
  return text.replace(/\s+\S*$/, '…');
}

const stage = $('[data-stage]');
stage.innerHTML = `
  <div class="project">
    <ul>
      ${row('your-project/', 'dir old')}
      ${row('src/', 'dir old in')}
      ${row('package.json', 'old in')}
      ${row('pop/', 'dir new in')}
      ${['index.html', 'main.ts', 'data.ts', 'vite.config.mjs', 'README.md'].map((f) => row(f, 'new in2')).join('')}
      ${row('public/', 'dir new in2')}
    </ul>
  </div>
  ${found.map((s, i) => shot(bySlug.get(s)!, `f${i}`)).join('')}
  ${saved.map((s, i) => shot(bySlug.get(s)!, `s${i}`)).join('')}
  <div class="sheet"><p class="sheet-t">${esc(star.name)}, the prompt</p><p>${esc(opening(star))}</p></div>`;
const pop = $('.f1', stage);

const lines = $('[data-lines]');
lines.innerHTML = asks.map((a, i) => `<button type="button" role="tab" aria-selected="${!i}" tabindex="${i ? -1 : 0}"><span>“${esc(a.say)}”</span></button>`).join('');

let film: HTMLVideoElement | null = null;
function play(on: boolean) {
  if (on && !film && star.preview.length && !calm) {
    film = el<HTMLVideoElement>('<video muted loop playsinline preload="auto" aria-hidden="true"></video>');
    film.muted = film.defaultMuted = true;
    for (const s of previewSources(star).reverse()) film.append(el(`<source src="${s.src}" type="${s.type}">`));
    film.addEventListener('playing', () => film!.classList.add('ready'));
    $('img', pop).after(film);
  }
  if (on) film?.play().catch(() => { /* the cover stays */ });
  else film?.pause();
}

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let step = 0, inView = false;
// What each step leaves on the stage: the rest can't be clicked or tabbed to.
const shown = [/^f/, /^f1/, /^f1/, /^f1/, /^s/];
function show(i: number) {
  step = i;
  stage.dataset.step = String(i);
  $('[data-note]').textContent = asks[i].note;
  $('[data-tool]').textContent = asks[i].tool;
  stage.querySelectorAll<HTMLElement>('.shot').forEach((s) => { s.inert = !shown[i].test(s.className.replace('shot ', '')); });
  play(inView && i > 0 && i < 4);
}
const list = tabs(lines, show);

// It moves on by itself until someone chooses; the pointer over it holds it.
const ask = $('[data-ask]');
let auto = !calm;
const stop = () => { auto = false; ask.classList.remove('auto'); };
ask.classList.toggle('auto', auto);
ask.style.setProperty('--hold', `${HOLD}ms`);
// The line under the request is the clock: when it is full, the next one is asked.
lines.addEventListener('animationend', (e) => { if (auto && e.animationName === 'ask-fill') list.set((step + 1) % asks.length); });
lines.addEventListener('pointerdown', stop);
lines.addEventListener('keydown', stop);
lines.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const i = list.all.indexOf((e.target as HTMLElement).closest<HTMLElement>('[role=tab]')!);
  if (i < 0) return;
  stop();
  if (i !== step) list.set(i);
});
new IntersectionObserver(([e]) => {
  inView = e.isIntersecting;
  ask.classList.toggle('seen', inView);
  play(inView && step > 0 && step < 4);
}, { threshold: 0.35 }).observe(stage);
show(0);
