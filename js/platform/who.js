// Who plays: names on a phone that people share, and what each one earned. From Nightswell (riders.js, badges.js).
// The five best runs of a board are one list for everyone (scores.js), and each run has the name of its player.
//   who.me()          { id, name, runs, badges: { calm: 3 } }: the one who plays now
//   who.all()         everyone who played here
//   who.play('Ann')   go on as Ann: takes the player with this name, or adds one
//   who.count(ids)    one more run, with these badges. Returns the badges that are new for this player
// A scene gives  badges: [{ id: 'calm', name: 'Not a scratch', how: 'Win with no hit', is: (st) => st.over === 'won' && !st.hits }]
// A badge id is one word for the whole game: two scenes may give the same badge.
import { store } from './core.js';

export const LONGEST = 12; // letters in a name
const clean = (name) => name.replace(/\s+/g, ' ').trim().slice(0, LONGEST);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

export function all() {
  const list = store.get('people', []);
  return Array.isArray(list) && list.length ? list : [{ id: 1, name: '', runs: 0, badges: {} }];
}
const pick = (list) => list.find((p) => p.id === store.get('me', 1)) || list[0];
export const me = () => pick(all());
export const nameOf = (id) => (all().find((p) => p.id === (id || 1)) || { name: '' }).name || 'Player 1';

export function play(text) {
  const name = clean(text), list = all();
  if (!name) return me();
  let p = list.find((o) => same(o.name, name));
  if (!p && !list[0].name) { p = list[0]; p.name = name; } // the first name also gets the runs from before
  if (!p) { p = { id: 1 + Math.max(...list.map((o) => o.id)), name, runs: 0, badges: {} }; list.push(p); }
  store.set('people', list);
  store.set('me', p.id);
  return p;
}
export function count(ids = []) {
  const list = all(), p = pick(list), fresh = ids.filter((id) => !p.badges[id]);
  p.runs++;
  for (const id of ids) p.badges[id] = (p.badges[id] || 0) + 1;
  store.set('people', list);
  return fresh;
}
