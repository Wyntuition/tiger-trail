// High scores: a short list for each board, best first, kept in the browser.
//   const place = scores.add('play', st.score)   // 1 = new best, 0 = not in the list
//   scores.list('play')                          // [{ n, at, who }, ...]: points, time, player (who.js)
import { store } from './core.js';
import { me } from './who.js';

export const KEEP = 5;
export function list(board) {
  const l = store.get('scores.' + board, []);
  return Array.isArray(l) ? l.filter((r) => r && r.n > 0).slice(0, KEEP) : [];
}
export const best = (board) => (list(board)[0] || { n: 0 }).n;
export function add(board, n, at = Date.now()) {
  if (!(n > 0)) return 0;
  const run = { n, at, who: me().id };
  const all = [...list(board), run].sort((a, b) => b.n - a.n).slice(0, KEEP); // an older equal score stays first
  store.set('scores.' + board, all);
  return all.indexOf(run) + 1;
}
