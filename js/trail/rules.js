// The rules of Tiger Trail. No drawing here, so that a test can play thousands of games (qa/balance.mjs).
//
// Each round every tiger does ONE thing, all at the same time:
//   - play one of its 2 cards: walk to the next space of that colour, or
//   - track: leave the trail, find one sign of tiger life, and take 2 new cards.
// The weather decides which is better today. Travel weather: a card walks 2 more spaces.
// Tracking weather: a sign is worth 2 points, not 1. Each climate has its own two kinds of weather.
// The trail ends for everyone at the end of the round in which the first tiger gets home.
//
// g is plain data, a part of the state of the scene. r() is a random number, 0..1.
import { N, SPOTS, zoneAt } from './land.js';

export { N };
export const COLOURS = 5;
export const SIGNS = 3; // in each climate, for each tiger
export const HOME = [9, 6, 4]; // points for the 1st, 2nd and 3rd tiger home
export const ANSWER = 2; // points for a right answer on a tiger space
export const RIVAL_RIGHT = 0.4; // how often a rival knows the answer
export const EXTRA = 2; // spaces, in travel weather

export const TILES = SPOTS.map((s, i) => {
  const special = i === 0 ? 'start' : i === N - 1 ? 'end' : i % 6 === 3 ? 'tiger' : null;
  return { special, colour: special ? -1 : i % COLOURS, zone: zoneAt(s.x) };
});

export function newGame(names, r) {
  const g = { round: 0, done: false, shift: Math.floor(r() * 4), players: [] };
  g.players = names.map((name) => ({ name, tile: 0, score: 0, found: [0, 0, 0, 0], right: 0, asked: 0, place: 0, hand: [] }));
  for (const p of g.players) p.hand = newHand(r);
  return g;
}
function card(r, not = -1) {
  let c = Math.floor(r() * COLOURS);
  if (c === not) c = (c + 1) % COLOURS;
  return { c, dbl: r() < 0.22 };
}
export function newHand(r) { const a = card(r); return [a, card(r, a.c)]; }

export const zoneOf = (p) => TILES[p.tile].zone;
// each kind of weather stays for 2 rounds; neighbours are out of step
export function weather(g, zone, round = g.round) {
  return Math.floor((round + g.shift + zone * 2) / 2) % 2 ? 'track' : 'travel';
}
export function target(g, p, c, round = g.round) {
  const next = (from) => {
    for (let k = from + 1; k < N; k++) if (TILES[k].colour === c.c) return k;
    return N - 1;
  };
  let to = next(p.tile);
  if (c.dbl && to < N - 1) to = next(to);
  if (weather(g, zoneOf(p), round) === 'travel') to += EXTRA;
  return Math.min(N - 1, to);
}
export const signsLeft = (p) => SIGNS - p.found[zoneOf(p)];
export const canTrack = (g, p) => !g.done && p.tile < N - 1 && signsLeft(p) > 0;

// these say what happened, so that the scene can show it
export function play(g, p, i, r) {
  const from = p.tile, to = target(g, p, p.hand[i]);
  p.tile = to;
  p.hand[i] = card(r, p.hand[1 - i].c);
  return { from, to, special: TILES[to].special };
}
export function track(g, p, r) {
  const zone = zoneOf(p), points = weather(g, zone) === 'track' ? 2 : 1, sign = p.found[zone]++;
  p.score += points;
  p.hand = newHand(r);
  return { zone, sign, points };
}
export function answer(p, ok) { p.asked++; if (ok) { p.right++; p.score += ANSWER; } }

// call once every tiger has acted
export function endRound(g) {
  if (!g.players.some((p) => p.tile === N - 1)) { g.round++; return; }
  g.done = true;
  // tigers that got home together share the first place; the others are placed by how far they came
  for (const p of g.players) p.place = g.players.filter((q) => q.tile > p.tile).length + 1;
  for (const p of g.players) p.score += HOME[p.place - 1];
}

// how a rival plays: style 0 = runner, 1 = tracker; both look at the weather
export function rivalChoice(g, p, style, r) {
  if (r() < 0.35) return canTrack(g, p) && r() < 0.4 ? { track: true } : { card: r() < 0.5 ? 0 : 1 }; // rivals make mistakes
  const far = p.hand.map((c) => target(g, p, c));
  const best = far[0] >= far[1] ? 0 : 1, steps = far[best] - p.tile;
  const lead = Math.max(...g.players.map((q) => q.tile));
  if (canTrack(g, p)) {
    let want = weather(g, zoneOf(p)) === 'track' ? 0.55 + style * 0.4 : style * 0.25;
    if (steps <= 2) want += 0.2;
    if (lead > 50) want -= 0.25;
    if (r() < want) return { track: true };
  }
  const t = far.findIndex((to) => TILES[to].special === 'tiger');
  return t >= 0 && r() < 0.6 ? { card: t } : { card: best };
}
