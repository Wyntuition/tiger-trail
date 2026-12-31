// Test players: the same skill, played by different kinds of people. A bot that wins proves that a
// scene CAN be won. These show how it is for a person: is it too hard, or is there nothing to do?
//
// The game gives one function, act(g): look at g.state and play, as a good player would: g.press and g.release (keys),
// g.tap(), g.ui(id) (a button), g.drag(dx, dy) (a finger that steers: the whole way it still has to go, see test.js).
// Each kind of player changes what reaches the game:
//   careful    plays at the right time
//   average    plays up to 0.12 s late, misses 1 press in 10 (or takes another button), and does not steer exactly
//   beginner   plays up to 0.3 s late, misses 1 press in 4, steers slowly and often to the wrong place
//   masher     presses random keys, or moves the finger, and does not look
//   holder     holds one key, or presses the same button again and again
//   idle       does nothing
export const KINDS = {
  careful: { late: 0, miss: 0 },
  average: { late: 7, miss: 0.1, aim: 0.035, fast: 0.04 }, // aim, fast: parts of the screen, for a finger that steers
  beginner: { late: 18, miss: 0.25, aim: 0.08, fast: 0.02 },
  masher: { mash: true },
  holder: { hold: true },
  idle: { idle: true },
};

function random(seed) {
  let s = seed * 7919 + 17;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

// One run. opt: { seconds, keys } (keys: what the masher and the holder press)
function ride(game, act, kind, seed, opt) {
  const how = KINDS[kind], r = random(seed), queue = [], held = {};
  for (const k in game.keys) game.release(k);
  game.setLevel((seed - 1) % game.levels); // all levels get the same number of runs
  game.reset(seed);
  let n = 0, calm = 0, quiet = 0, seen = '', plan = [0, 0], look = 0;
  // each press is late by another time, but they stay in order
  let after = 0;
  const send = (f) => { after = Math.max(after, n + Math.round(r() * (how.late || 0))); queue.push([after, f]); };
  const hand = Object.create(game, {
    // a press that is held needs one roll of the dice, not one each step; after a miss the player tries again
    press: { value: (k) => {
      if (held[k] && held[k] > n) return;
      const missed = r() < how.miss;
      held[k] = missed ? n + 30 : Infinity;
      if (!missed) send(() => game.press(k));
    } },
    release: { value: (k) => { if (!held[k]) return; held[k] = 0; send(() => game.release(k)); } },
    tap: { value: () => { if (r() >= how.miss) send(() => game.tap()); } },
    // buttons do not run away: here a person makes the wrong choice
    ui: { value: (id) => {
      const all = opt.keys.filter((k) => k.startsWith('UI:')), wrong = all.length && r() < how.miss ? all[Math.floor(r() * all.length)].slice(3) : id;
      send(() => game.ui(wrong));
    } },
    // A person looks, moves the finger, and looks again: between two looks the finger only does what was planned.
    drag: { value: (dx, dy = 0) => {
      if (!how.late) { game.drag(dx, dy); return; }
      if (n >= look) {
        plan = [dx, dy].map((v) => v + (r() * 2 - 1) * how.aim);
        look = n + Math.round(how.late * (0.7 + 0.6 * r()));
      }
      const k = Math.min(1, how.fast / (Math.hypot(...plan) || 1)), go = plan.map((v) => v * k);
      plan = plan.map((v, i) => v - go[i]);
      game.drag(...go);
    } },
    memory: { value: {} },
  });
  const end = opt.seconds * 60;
  const hurt = [], mine = opt.keys[(seed - 1) % opt.keys.length];
  let down = null, hits = 0;
  for (; n < end && !game.state.over; n++) {
    if (how.mash) {
      if (opt.keys.includes('DRAG')) game.drag(Math.sin(n / 9 + seed) * 0.03, Math.cos(n / 13 + seed) * 0.03);
      const keys = opt.keys.filter((k) => k !== 'DRAG');
      if (n % 22 === 0 && keys.length) { down = keys[Math.floor(r() * keys.length)]; if (down.startsWith('UI:')) game.ui(down.slice(3)); else if (down === 'TAP') game.tap(); else game.press(down); }
      if (n % 22 === 8 && down && !/^(UI:|TAP)/.test(down)) game.release(down);
    } else if (how.hold) {
      if (mine === 'DRAG') game.drag(seed % 2 ? 0.02 : -0.02, 0);
      else if (n % 20 === 0 && mine === 'TAP') game.tap();
      else if (n % 20 === 0 && mine.startsWith('UI:')) game.ui(mine.slice(3));
      else if (!n && !/^(UI:|TAP)/.test(mine)) game.press(mine);
    } else if (!how.idle) act(hand);
    while (queue.length && queue[0][0] <= n) queue.shift()[1]();
    game.step(1);
    // quiet = the longest time in which nothing happened to the player: no points, no hit
    const st = game.state, now = `${st.score} ${st.lives ?? st.hearts}`;
    if (st.hits > hits) { hits = st.hits; hurt.push([where(game, st, n), st.why]); }
    if (now === seen) { calm++; quiet = Math.max(quiet, calm); } else { seen = now; calm = 0; }
  }
  for (const k in game.keys) game.release(k);
  game.lift();
  const st = game.state, stars = (game.current.goals || []).filter((g) => g.is(st)).length;
  return { over: st.over, sec: n / 60, score: st.score || 0, quiet: quiet / 60, stars, hurt, level: (seed - 1) % game.levels };
}
// The place where a player got hurt: the tile in a level made from a map, the part of the way, or the second of the run
function where(game, st, n) {
  const s = game.current, [first] = s.moves ? s.moves(st) : [], o = Array.isArray(first) ? first[0] : first;
  if (s.course && o) { const T = s.course(game.level).map.tile; return `${Math.floor(o.x / T)},${Math.floor(o.y / T)}`; }
  return typeof st.way === 'number' ? `${Math.round(st.way * 20) * 5}%` : `${Math.round(n / 60)} s`;
}
// the places that hurt most, and more than once: ['level 2 at 31,27: Broken glass! x9', ...]
function worst(all, game, most = 3) {
  const n = {};
  for (const o of all) for (const [at, why] of o.hurt) { const k = `${game.levels > 1 ? `level ${o.level + 1} ` : ''}at ${at}${why ? `: ${why}` : ''}`; n[k] = (n[k] || 0) + 1; }
  return Object.entries(n).filter(([, v]) => v > 1).sort((a, b) => b[1] - a[1]).slice(0, most).map(([k, v]) => `${k} x${v}`);
}

const middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
// -> { careful: { wins (0..1), sec, score, quiet, stars, levels: [wins of each level], hurt: [where most of them got hurt] }, ... }
export function playtest(game, act, { runs = 12, seconds = 180, keys = ['TAP'], kinds = Object.keys(KINDS) } = {}) {
  const out = {}, before = game.level, share = (a) => a.filter((x) => x.over === 'won').length / (a.length || 1);
  for (const kind of kinds) {
    const all = Array.from({ length: runs }, (_, i) => ride(game, act, kind, i + 1, { seconds, keys })), mid = (k) => middle(all.map((a) => a[k]));
    out[kind] = {
      wins: share(all), sec: mid('sec'), score: mid('score'), quiet: mid('quiet'), stars: mid('stars'),
      hurt: worst(all, game), levels: Array.from({ length: game.levels }, (_, i) => share(all.filter((a) => a.level === i))),
    };
  }
  game.setLevel(before);
  return out;
}
