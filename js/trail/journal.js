// The climate journal: what is true about each climate, and the signs that you found. Also the table of the result.
import * as core from '../platform/core.js';
import { el } from '../platform/page.js';
import { hooks } from '../platform/hud.js';
import { SIGNS, SOURCES, ZONES } from './facts.js';
import { HOME } from './rules.js';

const sum = (a) => a.reduce((x, y) => x + y, 0), n = {};
function bar(name, cls, from, wide, text) {
  const i = el('i', { class: cls });
  i.style.left = `${from}%`; i.style.width = `${wide}%`;
  return el('div', { class: 'bar' }, el('span', {}, name), el('div', {}, i), el('span', {}, text));
}
export function build(root) {
  n.count = el('p');
  n.lists = ZONES.map(() => el('ul'));
  const zones = ZONES.map((z, i) => el('section', {}, el('h3', {}, z.name), el('p', {}, `${z.where}. ${z.climate}.`),
    bar('Rain', 'rain', 0, z.rain / 28, `${z.rain.toLocaleString('en')} mm a year`), bar('Heat', 'heat', (z.cold + 30) / 0.75, (z.hot - z.cold) / 0.75, `${z.cold} to ${z.hot} °C`), n.lists[i]));
  const links = Object.values(SOURCES).flatMap((s, i) => [i ? '; ' : 'Sources: ', el('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.name)]);
  root.classList.add('journal');
  root.append(n.count, el('div', { class: 'zones' }, ...zones), el('p', { class: 'src' }, ...links, '.'));
}
export function fill() {
  const { found } = core.current().state.g.players[0];
  n.count.textContent = `${sum(found)} of 12 signs found in this game`;
  n.lists.forEach((list, z) => list.replaceChildren(...SIGNS[z].map((s, i) => el('li', { class: i < found[z] ? '' : 'no' }, i < found[z] ? s.text : 'Not found yet'))));
}

const ORDER = ['', 'st', 'nd', 'rd'];
export function summary(st) {
  const cells = (tag, list) => list.map((v) => el(tag, {}, String(v))), rows = [...st.g.players].sort((a, b) => b.score - a.score).map((p) => el('tr', { class: p === st.g.players[0] ? 'me' : '' },
    ...cells('td', [p.name, `${p.place}${ORDER[p.place]}, +${HOME[p.place - 1]}`, sum(p.found), `${p.right} of ${p.asked}`, p.score])));
  const book = el('button', { type: 'button' }, 'Climate journal');
  book.addEventListener('click', () => hooks.open('journal'));
  return el('div', { class: 'table' }, el('table', {}, el('tr', {}, ...cells('th', ['Tiger', 'Place', 'Signs', 'Answers', 'Points'])), ...rows), book);
}
