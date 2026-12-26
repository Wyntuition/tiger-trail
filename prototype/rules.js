// The rules of Tiger Trail. No drawing here, so a test can play thousands of games (tests/balance.mjs).
//
// Each round every tiger does ONE thing, all at the same time:
//   - play one of its 2 cards: walk to the next space of that colour, or
//   - track: leave the trail, find one sign of tiger life, and take 2 new cards.
// The weather decides which is better today. Travel weather: a card walks 2 more spaces.
// Tracking weather: a sign is worth 2 points, not 1. Each climate has its own two kinds of weather.
// The trail ends for everyone at the end of the round in which the first tiger gets home.

export const N = 64;
export const COLOURS = 5;
export const SIGNS = 3; // in each climate, for each tiger
export const HOME = [9, 6, 4]; // points for the 1st, 2nd and 3rd tiger home
export const ANSWER = 2; // points for a right answer on a tiger space
export const RIVAL_RIGHT = 0.4; // how often a rival knows the answer
export const EXTRA = 2; // spaces, in travel weather

export function rng(seed) {
  let s = (Math.abs(Math.floor(seed)) % 2147483645) + 1;
  for (let i = 0; i < 5; i++) s = (s * 16807) % 2147483647; // small seeds start too much alike
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

export function makeTiles(zoneOf) {
  return Array.from({ length: N }, (_, i) => {
    const special = i === 0 ? 'start' : i === N - 1 ? 'end' : i % 6 === 3 ? 'tiger' : null;
    return { special, color: special ? -1 : i % COLOURS, zone: zoneOf(i) };
  });
}

export function newGame(tiles, seed, names) {
  const r = rng(seed);
  const G = { tiles, r, round: 0, over: false, homeCount: 0, players: [], shift: Math.floor(r() * 4) };
  G.players = names.map((name) => ({ name, tile: 0, score: 0, found: [0, 0, 0, 0], right: 0, asked: 0, place: 0, hand: [] }));
  for (const p of G.players) p.hand = newHand(G);
  return G;
}

function card(G, not = -1) {
  let c = Math.floor(G.r() * COLOURS);
  if (c === not) c = (c + 1) % COLOURS;
  return { c, dbl: G.r() < 0.22 };
}
export function newHand(G) { const a = card(G); return [a, card(G, a.c)]; }

// each kind of weather stays for 2 rounds; neighbours are out of step
export function weather(G, zone, round = G.round) {
  return Math.floor((round + G.shift + zone * 2) / 2) % 2 ? 'track' : 'travel';
}

export function target(G, p, card_, round = G.round) {
  const next = (from) => {
    for (let k = from + 1; k < N; k++) if (G.tiles[k].color === card_.c) return k;
    return N - 1;
  };
  let to = next(p.tile);
  if (card_.dbl && to < N - 1) to = next(to);
  if (weather(G, G.tiles[p.tile].zone, round) === 'travel') to += EXTRA;
  return Math.min(N - 1, to);
}
export const signsLeft = (G, p) => SIGNS - p.found[G.tiles[p.tile].zone];
export const canTrack = (G, p) => !G.over && p.tile < N - 1 && signsLeft(G, p) > 0;

// returns what happened, so the view can show it
export function play(G, p, i) {
  const c = p.hand[i], from = p.tile, to = target(G, p, c);
  p.tile = to;
  p.hand[i] = card(G, p.hand[1 - i].c);
  return { kind: 'walk', card: c, from, to, special: G.tiles[to].special };
}
export function track(G, p) {
  const zone = G.tiles[p.tile].zone, points = weather(G, zone) === 'track' ? 2 : 1, sign = p.found[zone]++;
  p.score += points;
  p.hand = newHand(G);
  return { kind: 'track', zone, sign, points };
}
export function answer(p, ok) { p.asked++; if (ok) { p.right++; p.score += ANSWER; } }

// call once every tiger has acted
export function endRound(G) {
  const home = G.players.filter((p) => p.tile === N - 1);
  if (home.length) {
    G.over = true;
    // tigers that got home together share the first place; the others are placed by distance
    const order = [...G.players].sort((a, b) => b.tile - a.tile);
    for (const p of order) {
      p.place = G.players.filter((q) => q.tile > p.tile).length + 1;
      p.score += HOME[p.place - 1];
    }
    return;
  }
  G.round++;
}

// how a rival plays: style 0 = runner, 1 = tracker; both look at the weather
export function rivalChoice(G, p, style = 0.5) {
  if (G.r() < 0.35) return canTrack(G, p) && G.r() < 0.4 ? { track: true } : { card: G.r() < 0.5 ? 0 : 1 }; // rivals make mistakes
  const far = p.hand.map((c) => target(G, p, c));
  const best = far[0] >= far[1] ? 0 : 1, steps = far[best] - p.tile;
  const lead = Math.max(...G.players.map((q) => q.tile));
  if (canTrack(G, p)) {
    const good = weather(G, G.tiles[p.tile].zone) === 'track';
    let want = good ? 0.55 + style * 0.4 : style * 0.25;
    if (steps <= 2) want += 0.2;
    if (lead > 50) want -= 0.25;
    if (G.r() < want) return { track: true };
  }
  const t = p.hand.findIndex((c, i) => G.tiles[far[i]].special === 'tiger');
  if (t >= 0 && G.r() < 0.6) return { card: t };
  return { card: best };
}
