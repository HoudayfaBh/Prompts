import { Shop, thumb } from './shop';
import { $, $$, asset } from './util';

/** The page without its sheet of parts: the words, the pictures and the shop. */
const root = document.documentElement; root.classList.add('nogl', 'open');
$$<HTMLImageElement>('img[data-src]').forEach((i) => { i.src = asset(i.dataset.src!); }); $$('[data-view]').forEach((e) => e.classList.add('in'));
const shop = new Shop({ was: 2, model: 2, swap: 1 }), pic = document.createElement('img'); pic.className = 'stand'; pic.alt = ''; $('[data-s=choose]').append(pic);
const draw = () => { pic.src = thumb(shop.m, shop.heat, 900); }; shop.onHeat = draw; shop.warm(304); $('.models').addEventListener('click', () => setTimeout(draw, 0));
const clock = () => { const p = new Date().toTimeString().slice(0, 8).split(':'); $$('.time b').forEach((b, i) => { b.textContent = p[i]; }); }; clock(); setInterval(clock, 1000);
$<HTMLFormElement>('.letter').addEventListener('submit', (e) => { e.preventDefault(); $('.reply').textContent = 'Thank you. This is a concept, so nothing was sent.'; });
