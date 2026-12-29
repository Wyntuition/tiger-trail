// Plays thousands of games with different plans against the two rivals, with no walking. Run: node qa/balance.mjs
import * as R from '../js/trail/rules.js';

function random(seed) { let s = (seed % 2147483645) + 1; for (let i = 0; i < 5; i++) s = (s * 16807) % 2147483647; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const far = (g, p) => { const f = p.hand.map((c) => R.target(g, p, c)); return f[0] >= f[1] ? 0 : 1; };
const plans = {
  'always run': (g, p) => ({ card: far(g, p) }),
  'track all signs': (g, p) => (R.canTrack(g, p) ? { track: true } : { card: far(g, p) }),
  'read the weather': (g, p) => {
    if (R.weather(g, R.zoneOf(p)) === 'track' && R.canTrack(g, p)) return { track: true };
    const t = p.hand.findIndex((c) => R.TILES[R.target(g, p, c)].special === 'tiger');
    return { card: t >= 0 ? t : far(g, p) };
  },
  'weather backwards': (g, p) => (R.weather(g, R.zoneOf(p)) === 'travel' && R.canTrack(g, p) ? { track: true } : { card: far(g, p) }),
  random: (g, p, r) => (R.canTrack(g, p) && r() < 1 / 3 ? { track: true } : { card: r() < 0.5 ? 0 : 1 }),
};
const GAMES = 4000, out = {};
for (const [name, plan] of Object.entries(plans)) {
  let win = 0, points = 0, rounds = 0, most = 0, close = 0;
  for (let s = 1; s <= GAMES; s++) {
    const r = random(s * 7919), g = R.newGame(['You', 'Asha', 'Kofi'], r);
    while (!g.done && g.round < 200) {
      g.players.forEach((p, i) => {
        const c = i ? R.rivalChoice(g, p, i === 1 ? 0.75 : 0.25, r) : plan(g, p, r);
        if (c.track) R.track(g, p, r);
        else if (R.play(g, p, c.card, r).special === 'tiger') R.answer(p, r() < (i ? R.RIVAL_RIGHT : 0.75));
      });
      R.endRound(g);
    }
    const [a, b, c] = g.players.map((p) => p.score), top = Math.max(b, c);
    if (a > top) win++;
    if (Math.abs(a - top) <= 3) close++;
    points += a; rounds += g.round + 1; most = Math.max(most, g.round + 1);
  }
  out[name] = { win: +(win / GAMES).toFixed(2), points: +(points / GAMES).toFixed(1), rounds: +(rounds / GAMES).toFixed(1), most, close: +(close / GAMES).toFixed(2) };
}
console.table(out);
const w = (k) => out[k].win, best = w('read the weather');
const ok = best > w('always run') + 0.1 && best > w('track all signs') + 0.05 && best > w('weather backwards') + 0.15 && w('random') > 0.08 && Object.values(out).every((o) => o.most < 45);
console.log(ok ? 'PASS: reading the weather is the best plan, and no plan is hopeless' : 'FAIL');
process.exit(ok ? 0 : 1);
