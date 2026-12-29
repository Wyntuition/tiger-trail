// Levels: a scene gives  levels: [{ id: 'one', name: 'First hills', seed: 4, ... }, ...]  and reads the row of the
// level that is played in start(). This file keeps what the player won, in the browser.
// A level with a seed is the same course each time, so a player can learn it. Without a seed, each run is new.
// With  skills: true  the player also chooses how hard it is: Easy, Normal or Hard (from the Nightswell boards, stage
// three). Each has its own best score and stars.
import { store } from './core.js';
import * as scores from './scores.js';

export const SKILLS = ['Easy', 'Normal', 'Hard'];
// 0, 1 or 2. A scene without the choice is always 1
export const skillOf = (scene) => (scene.skills ? store.get('skill', 1) : 1);
export const setSkill = (k) => store.set('skill', k);

// the name of the score list of a level (or of a scene without levels)
export const boardOf = (scene, i = scene.level || 0, skill = skillOf(scene)) => scene.id + (scene.levels ? `.${scene.levels[i].id}` : '') + ['.easy', '', '.hard'][skill];
const all = () => store.get('won', {});
// { won, stars: [true, false, ...], best } of one level
export function saved(scene, i = scene.level || 0) {
  const board = boardOf(scene, i), row = all()[board] || {};
  return { won: !!row.won, stars: (scene.goals || []).map((_, k) => !!(row.stars && row.stars[k])), best: scores.best(board) };
}
// Keeps the result of a run. Returns which stars are new.
export function save(scene, i, won, stars) {
  const old = saved(scene, i), rows = all();
  rows[boardOf(scene, i)] = { won: old.won || won, stars: old.stars.map((s, k) => s || !!stars[k]) };
  store.set('won', rows);
  return stars.map((s, k) => !!s && !old.stars[k]);
}
export const count = (scene) => (scene.levels && scene.pick ? scene.levels.length : 1); // an old scene can have a `levels` of its own
// the level to play next: the first one that is not won, or the first one again
export function first(scene) {
  for (let i = 0; i < count(scene); i++) if (!saved(scene, i).won) return i;
  return 0;
}
// how many stars of how many: of one level, or of the whole scene
export function stars(scene, i) {
  const rows = i === undefined ? Array.from({ length: count(scene) }, (_, k) => k) : [i];
  const got = rows.flatMap((k) => saved(scene, k).stars);
  return { got: got.filter(Boolean).length, of: got.length };
}
