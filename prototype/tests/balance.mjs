// Plays many games with different plans against the two rivals. Run: node tests/balance.mjs
import * as R from '../rules.js';
const zoneOf = (i) => Math.min(3, Math.floor(((i / 63) * 220 + 10) / 60));
const tiles = R.makeTiles(zoneOf);
const far = (G, p) => { const f = p.hand.map((c) => R.target(G, p, c)); return f[0] >= f[1] ? 0 : 1; };
const plans = {
  'always run': (G, p) => ({ card: far(G, p) }),
  'track all signs': (G, p) => (R.canTrack(G, p) ? { track: true } : { card: far(G, p) }),
  'read the weather': (G, p) => {
    const w = R.weather(G, G.tiles[p.tile].zone);
    if (w === 'track' && R.canTrack(G, p)) return { track: true };
    const t = p.hand.findIndex((c) => G.tiles[R.target(G, p, c)].special === 'tiger');
    return { card: t >= 0 ? t : far(G, p) };
  },
  'weather backwards': (G, p) => (R.weather(G, G.tiles[p.tile].zone) === 'travel' && R.canTrack(G, p) ? { track: true } : { card: far(G, p) }),
  random: (G, p) => (R.canTrack(G, p) && G.r() < 1 / 3 ? { track: true } : { card: G.r() < 0.5 ? 0 : 1 }),
};
const GAMES = 4000, out = {};
for (const [name, plan] of Object.entries(plans)) {
  let win = 0, pts = 0, rounds = 0, max = 0, close = 0;
  for (let s = 1; s <= GAMES; s++) {
    const G = R.newGame(tiles, s * 7919, ['You', 'Asha', 'Kofi']);
    while (!G.over && G.round < 200) {
      G.players.forEach((p, i) => {
        const c = i ? R.rivalChoice(G, p, i === 1 ? 0.75 : 0.25) : plan(G, p);
        if (c.track) R.track(G, p);
        else if (R.play(G, p, c.card).special === 'tiger') R.answer(p, G.r() < (i ? R.RIVAL_RIGHT : 0.75));
      });
      R.endRound(G);
    }
    const [a, b, c] = G.players.map((p) => p.score), top = Math.max(b, c);
    if (a > top) win++;
    if (Math.abs(a - top) <= 3) close++;
    pts += a; rounds += G.round + 1; max = Math.max(max, G.round + 1);
  }
  out[name] = { win: +(win / GAMES).toFixed(2), points: +(pts / GAMES).toFixed(1), rounds: +(rounds / GAMES).toFixed(1), max, close: +(close / GAMES).toFixed(2) };
}
console.table(out);
const w = (k) => out[k].win;
const ok = w('read the weather') > w('always run') + 0.1 && w('read the weather') > w('track all signs') + 0.05
  && w('read the weather') > w('weather backwards') + 0.15 && w('random') > 0.08 && Object.values(out).every((o) => o.max < 45);
console.log(ok ? 'PASS: reading the weather is the best plan, and no plan is hopeless' : 'FAIL');
process.exit(ok ? 0 : 1);
