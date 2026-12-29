// What lies on top of the picture: the points of the three tigers, the weather, your cards, and words over things in the
// world. Normal page elements. The rules read the presses ('UI:c0', 'UI:track' ...), and nothing is decided here.
import * as core from '../platform/core.js';
import { button, el, set } from '../platform/page.js';
import { hooks } from '../platform/hud.js';
import { FLAT, SPOTS, TOP } from './land.js';
import { ZONES } from './facts.js';
import { COLOURS } from './stones.js';
import { CAST } from './walks.js';
import * as R from './rules.js';

const RULE = { travel: 'Good for walking: cards go 2 spaces more', track: 'Good for tracking: a sign is worth 2 points' };
const n = {};
let drawn = {};

export function mount(root) {
  n.root = root;
  n.points = CAST.map((c) => { const b = el('b', {}, '0'), d = el('div', { class: 'points' }, c.name, b); d.style.setProperty('--c', c.css); return { b, d }; });
  n.name = el('b'); n.rule = el('span'); n.next = el('small');
  n.weather = button('why', [n.name, n.rule, n.next], { class: 'weather' });
  const book = el('button', { type: 'button', class: 'book' }, 'Journal');
  book.addEventListener('click', () => hooks.open('journal'));
  n.cards = ['c0', 'c1', 'track'].map((id, i) => button(id, [], { class: `play ${id}`, 'data-key': i + 1 }));
  n.hand = el('div', { class: 'hand' }, ...n.cards);
  n.bar = el('div', { class: 'walkbar' }, button('auto', 'Follow the scent for me', { 'data-key': 1 }), button('back', 'Back to the trail', { 'data-key': 2 }));
  n.note = el('p', { class: 'toast', role: 'status' });
  n.names = CAST.slice(1).map((c) => el('span', { class: 'word' }, c.name));
  n.marks = [0, 1].map(() => el('span', { class: 'word go' }));
  root.append(el('div', { class: 'words', 'aria-hidden': 'true' }, ...n.names, ...n.marks), el('div', { class: 'scores' }, ...n.points.map((p) => p.d)), n.weather, book, n.note, n.hand, n.bar);
}

// put a word over a place in the world. clear: it never goes behind this box
function pin(scene, node, at, clear = null) {
  const p = at && core.viewOf(scene).spot(scene, at), x = p && p[0] / core.VW, y = p && p[1] / core.VH, seen = !!p && x > -0.02 && x < 1.02 && y > 0 && y < 1.02;
  set(node, 'hidden', !seen);
  if (!seen) return;
  const f = clear && n.root.getBoundingClientRect(), b = clear && clear.getBoundingClientRect(), right = clear ? (b.right - f.left + 60) / f.width : 0;
  const under = clear && y * f.height < b.bottom - f.top + 40 && x < right;
  node.style.left = `${Math.min(97, (under ? right : x) * 100)}%`; node.style.top = `${y * 100}%`;
}

// two words that would cover each other: the one that is further away goes up
function apart([a, b]) {
  if (a.hidden || b.hidden) return;
  n.wide ||= [a, b].map((m) => m.offsetWidth);
  const { width, height } = n.root.getBoundingClientRect(), left = (m) => parseFloat(m.style.left) / 100 * width, top = (m) => parseFloat(m.style.top) / 100 * height;
  const [low, high] = top(a) > top(b) ? [a, b] : [b, a], space = low.offsetHeight + 7;
  if (Math.abs(left(a) - left(b)) > (n.wide[0] + n.wide[1]) / 2 + 6 || top(low) - top(high) > space) return;
  high.style.top = `${((top(low) - space) / height) * 100}%`;
}

function deal(st) {
  const [p] = st.g.players, kind = R.weather(st.g, R.zoneOf(p));
  p.hand.forEach((c, i) => {
    const to = R.target(st.g, p, c), { special } = R.TILES[to], steps = to - p.tile, { name, css } = COLOURS[c.c], card = n.cards[i];
    const far = special === 'end' ? 'Home!' : `${steps} space${steps > 1 ? 's' : ''}${special === 'tiger' ? ', question' : ''}`;
    card.style.setProperty('--c', css);
    card.replaceChildren(el('span', { class: c.dbl ? 'sw two' : 'sw' }), el('strong', {}, c.dbl ? `Double ${name.toLowerCase()}` : name), el('small', {}, far));
    card.classList.toggle('good', kind === 'travel');
    n.marks[i].textContent = special === 'tiger' ? `${steps}, question` : special === 'end' ? 'Home' : steps;
    n.marks[i].style.setProperty('--c', css);
  });
  n.wide = null;
  const left = R.signsLeft(p), can = R.canTrack(st.g, p), track = n.cards[2], two = kind === 'track';
  track.replaceChildren(
    el('span', { class: 'sw' }, ...[0, 1, 2].map((i) => el('i', { class: i < left ? '' : 'no' }))), el('strong', {}, 'Track'),
    el('small', {}, can ? `+${two ? '2 points' : '1 point'}, 2 new cards` : 'All signs found here'));
  track.disabled = !can;
  track.classList.toggle('good', can && two);
}
function weather(st) {
  const { zone, kind } = st.sky, next = R.weather(st.g, zone, st.g.round + 1);
  n.weather.dataset.kind = kind;
  n.name.textContent = ZONES[zone][kind].name; n.rule.textContent = RULE[kind];
  n.next.textContent = next === kind ? 'Next round: the same' : `Next round: ${ZONES[zone][next].name.toLowerCase()}`;
}

// hidden: which tigers are not drawn now
export function show(scene, hidden) {
  const st = scene.state, phase = st.over ? 'over' : st.phase, choose = phase === 'choose', [, a, b] = st.tigers;
  const now = { run: st.g, round: st.g.round, choose };
  if (drawn.run !== now.run) drawn = { points: [0, 0, 0] };
  if (drawn.round !== now.round) weather(st);
  if (choose && (!drawn.choose || drawn.round !== now.round)) deal(st);
  Object.assign(drawn, now);
  if (n.root.dataset.phase !== phase) { n.root.dataset.phase = phase; n.hand.inert = !choose; n.bar.inert = phase !== 'track'; }
  n.root.classList.toggle('reads', !!st.card);
  st.tigers.forEach((t, i) => {
    const { b: node, d } = n.points[i], more = t.points > drawn.points[i];
    set(node, 'textContent', String(t.points));
    if (more) { d.classList.remove('up'); void d.offsetWidth; d.classList.add('up'); }
    drawn.points[i] = t.points;
  });
  const { note } = st;
  set(n.note, 'textContent', note && st.t < note.off && !st.over ? note.text : '');
  [a, b].forEach((t, i) => pin(scene, n.names[i], hidden[i + 1] ? null : [t.x, t.y + 1.75, t.z]));
  st.g.players[0].hand.forEach((c, i) => {
    const s = choose ? SPOTS[R.target(st.g, st.g.players[0], c)] : null;
    pin(scene, n.marks[i], s && [s.x, FLAT + TOP + 1.5, s.z], n.weather);
  });
  apart(n.marks);
}
