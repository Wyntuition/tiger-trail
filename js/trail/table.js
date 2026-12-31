// What lies on top of the picture: the points of the three tigers, the whole board as a strip, the weather, your cards, and words over things in the
// world. Normal page elements. The rules read the presses ('UI:c0', 'UI:track' ...), and nothing is decided here.
import * as core from '../platform/core.js';
import { button, el, set } from '../platform/page.js';
import { hooks } from '../platform/hud.js';
import { FLAT, SPOTS, TOP } from './land.js';
import { ZONES } from './facts.js';
import { COLOURS } from './stones.js';
import { CAST } from './walks.js';
import * as R from './rules.js';

const RULE = { travel: 'Good for walking: cards go 2 spaces more', track: 'Good for signs: a sign gives 2 points' };
// the board in words, for a player who hears the page
const inWords = ({ g }) => {
  const at = g.players.map(({ name, tile }) => `${name}: space ${tile + 1}`).join('. ');
  const cards = g.players[0].hand.map((c) => {
    const to = R.target(g, g.players[0], c), { special } = R.TILES[to];
    return `${COLOURS[c.c].name} card: ${special === 'end' ? 'home' : `space ${to + 1}${special === 'tiger' ? ', a question' : ''}`}`;
  }).join('. ');
  return `The trail, ${R.N} spaces. ${at}. ${cards}.`;
};
const EDGE = 4; // px: free space round a word
const n = {};
let drawn = {};

export function mount(root) {
  n.root = root;
  n.points = CAST.map((c) => { const b = el('b', {}, '0'), d = el('div', { class: 'points' }, c.name, el('span', {}, b, ' points')); d.style.setProperty('--c', c.css); return { b, d }; });
  n.name = el('b'); n.rule = el('span'); n.next = el('small');
  // the board: all spaces in a row, and a pawn for each tiger
  n.cells = R.TILES.map(({ colour, special }) => {
    const cell = el('i', { class: special || '' });
    if (colour >= 0) cell.style.setProperty('--c', COLOURS[colour].css);
    return cell;
  });
  n.pawns = CAST.map((c) => { const b = el('b'); b.style.setProperty('--c', c.css); return b; });
  n.board = el('div', { class: 'board', role: 'img', 'aria-label': 'The trail' }, el('div', {}, ...n.cells, ...n.pawns), el('span', {}, 'Home'));
  n.weather = button('why', [n.name, n.rule, n.next], { class: 'weather' });
  const book = el('button', { type: 'button', class: 'book' }, 'Journal');
  book.addEventListener('click', () => hooks.open('journal'));
  n.cards = ['c0', 'c1', 'track'].map((id, i) => button(id, [], { class: `play ${id}`, 'data-key': i + 1 }));
  // look at a card, and the space that it reaches stands out
  n.cards.slice(0, 2).forEach((c, i) => {
    for (const [on, off] of [['pointerenter', 'pointerleave'], ['focus', 'blur']]) {
      c.addEventListener(on, () => n.marks[i].classList.add('look'));
      c.addEventListener(off, () => n.marks[i].classList.remove('look'));
    }
  });
  n.hand = el('div', { class: 'hand' }, ...n.cards);
  n.bar = el('div', { class: 'walkbar' }, button('auto', 'Follow the scent for me', { 'data-key': 1 }), button('back', 'Back to the trail', { 'data-key': 2 }));
  n.note = el('p', { class: 'toast', role: 'status' });
  n.names = CAST.slice(1).map((c) => el('span', { class: 'word' }, c.name));
  n.marks = [0, 1].map(() => el('span', { class: 'word go' }));
  root.append(el('div', { class: 'words', 'aria-hidden': 'true' }, ...n.names, ...n.marks), el('div', { class: 'scores' }, ...n.points.map((p) => p.d)), n.board, n.weather, book, n.note, n.hand, n.bar);
}

// put a word over a place in the world. clear: it never goes behind this box
function pin(scene, node, at, clear = null) {
  const p = at && core.viewOf(scene).spot(scene, at), x = p && p[0] / core.VW, y = p && p[1] / core.VH, seen = !!p && x > -0.02 && x < 1.02 && y > 0 && y < 1.02;
  set(node, 'hidden', !seen);
  if (!seen) return;
  if (!clear) { node.style.left = `${x * 100}%`; node.style.top = `${y * 100}%`; return; }
  // never cut off at the side, never over the board or over that box: beside it, or below it when there is no room
  const f = n.root.getBoundingClientRect(), b = clear.getBoundingClientRect();
  if (node.fits !== f.width) { // its size as you see it, with the zoom of the page
    const r = node.getBoundingClientRect();
    Object.assign(node, { fits: f.width, half: r.width / 2 + EDGE, tall: r.height + 2 * EDGE });
  }
  const { half, tall } = node;
  const side = b.right - f.left + half, under = b.bottom - f.top + tall, room = side <= f.width - half;
  let left = Math.max(half, Math.min(f.width - half, x * f.width)), top = y * f.height;
  if (left < side && top < under) { if (room) left = side; else top = under; }
  node.roof = left < side ? under : n.board.getBoundingClientRect().bottom - f.top + tall;
  node.style.left = `${(left / f.width) * 100}%`; node.style.top = `${(Math.max(node.roof, top) / f.height) * 100}%`;
}

// two words that would cover each other: the one that is further away goes up
function apart([a, b]) {
  if (a.hidden || b.hidden) return;
  const { width, height } = n.root.getBoundingClientRect(), left = (m) => parseFloat(m.style.left) / 100 * width, top = (m) => parseFloat(m.style.top) / 100 * height;
  const [low, high] = top(a) > top(b) ? [a, b] : [b, a], space = low.tall;
  if (Math.abs(left(a) - left(b)) > a.half + b.half || top(low) - top(high) > space) return;
  const up = Math.max(high.roof, top(low) - space);
  high.style.top = `${(up / height) * 100}%`;
  if (top(low) < up + space) low.style.top = `${((up + space) / height) * 100}%`;
}

// turn: a new round, so some cards can be new. When you only come back from the wild, they are the same
function deal(st, turn) {
  const [p] = st.g.players, kind = R.weather(st.g, R.zoneOf(p));
  for (const c of n.cells) c.classList.remove('to');
  n.board.setAttribute('aria-label', inWords(st));
  p.hand.forEach((c, i) => {
    const to = R.target(st.g, p, c), { special } = R.TILES[to], steps = to - p.tile, { name, css } = COLOURS[c.c], card = n.cards[i];
    const count = kind === 'travel' ? `${steps - R.EXTRA} + ${R.EXTRA} spaces` : `${steps} space${steps > 1 ? 's' : ''}`;
    const far = special === 'end' ? 'Home!' : `${count}${special === 'tiger' ? ', a question' : ''}`;
    n.cells[to].classList.add('to');
    card.style.setProperty('--c', css);
    // the card that you did not play stays where it is. st.fresh says which ones are new
    const isNew = turn && st.fresh[i];
    card.classList.remove('gone', 'new'); if (isNew) { void card.offsetWidth; card.classList.add('new'); }
    card.replaceChildren(el('span', { class: c.dbl ? 'sw two' : 'sw' }, isNew ? el('em', {}, 'New') : ''), el('strong', {}, c.dbl ? `Second ${name.toLowerCase()}` : name), el('small', {}, far));
    card.classList.toggle('good', kind === 'travel');
    n.marks[i].textContent = special === 'end' ? 'Home' : `${name} card${special === 'tiger' ? ': question' : ''}`;
    n.marks[i].style.setProperty('--c', css); n.marks[i].fits = 0;
  });
  const left = R.signsLeft(p), can = R.canTrack(st.g, p), track = n.cards[2], two = kind === 'track';
  track.replaceChildren(
    el('span', { class: 'sw' }, `${left} left here`), el('strong', {}, 'Find a sign'),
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
  if (choose && (!drawn.choose || drawn.dealt !== now.round)) { deal(st, drawn.dealt !== now.round); now.dealt = now.round; }
  Object.assign(drawn, now);
  if (n.root.dataset.phase !== phase) { n.root.dataset.phase = phase; n.hand.inert = !choose; n.bar.inert = phase !== 'track'; if (phase === 'resolve') st.fresh.forEach((gone, i) => n.cards[i].classList.toggle('gone', gone)); }
  n.root.classList.toggle('reads', !!st.card);
  st.tigers.forEach((t, i) => {
    const { b: node, d } = n.points[i], more = t.points > drawn.points[i];
    set(node, 'textContent', String(t.points));
    if (more) { d.classList.remove('up'); void d.offsetWidth; d.classList.add('up'); }
    drawn.points[i] = t.points;
  });
  const { note } = st;
  set(n.note, 'textContent', note && st.t < note.off && !st.over ? note.text : '');
  st.tigers.forEach((t, i) => { const left = `${Math.round((((t.way || 0) * (R.N - 1) + 0.5) / R.N) * 1000) / 10}%`; if (n.pawns[i].style.left !== left) n.pawns[i].style.left = left; });
  [a, b].forEach((t, i) => pin(scene, n.names[i], hidden[i + 1] ? null : [t.x, t.y + 1.75, t.z]));
  st.g.players[0].hand.forEach((c, i) => {
    const s = choose ? SPOTS[R.target(st.g, st.g.players[0], c)] : null;
    pin(scene, n.marks[i], s && [s.x, FLAT + TOP + 1.5, s.z], n.weather);
  });
  apart(n.marks);
}
