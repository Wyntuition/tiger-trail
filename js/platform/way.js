// Finds the way through a level of a platformer, with the same rules as the game (map.js, body.js). It proves that a level
// can be won and that nobody gets stuck. It finds what nobody can reach, and which jump is the hardest. And it plays the
// level for the bots. No page and no pictures in here, so a tool can use it too.
//
//   scene.course = (level) => ({ map, feel, size: [26, 34], start: [x, y], goal: [x, y], things: [{ name, x, y }] });
//   const way = makeWay(scene.course(0));
//   way.report()             { ok, sec, jumps, tight, far, stuck, traps, missed, route }: see below
//   way.play(body, danger)   { dir, jump, down }: what a good player does now. danger(x, y, k) = is it bad there in k steps?
//   way.side(i)              1 or -1: to which side a good player flies on from swing number i
//
// A level with things to swing from (swing.js) also says  swings: [newSwing(...)].
//
// How: it looks at each tile where the hero can stand. From each one it tries many jumps: when, how long, where it steers.
// It sees where they land. Then it counts back from the goal, so it knows the best next jump from everywhere.
import { SOLID, THIN, HURT, SPRING, WEAK } from './map.js';
import { newBody, move, leap, JUMP, KICK, THROWN, PRICK, FELL } from './body.js';
import { reach, launch, SWINGS } from './swing.js';

const LONG = 220, NEVER = 1e9; // steps of the longest jump; the cost of a place with no way to the goal
const REST = 0, RIGHT = 1, LEFT = 2; // how the hero is on a tile: it stands, or it runs over its middle at full speed

// A play is one jump, as a plan for the thumbs:
//   wait  steps that it runs before it jumps. -1 = it does not jump, it runs over the edge
//   dir   where it runs before the jump          hold   steps that it holds the jump
//   a     where it steers in the air, for `turn` steps. After that it steers to z
//   kicks jumps from walls. After the last one it steers away from that wall for `turn` steps, then to z (1 = away, -1 = back)
//   climb jumps up along one wall: it holds on to it
//   down  it falls through a thin floor
//   leave it walks up a wall (feel.crawl) for so many steps, and then it jumps away from it. 0 = it goes over the top
//   again the same at each next wall, up a shaft: it walks so many steps, and jumps to the other wall. 0 = it stays there
//   fling when it comes to a swing, it flies on to this side. 0 = to the side that it came for
const play = (wait, dir, hold, a, turn, z, more) => ({ wait, dir, hold, a, turn, z, kicks: 0, climb: 0, down: false, leave: 0, again: 0, fling: 0, ...more });
const STEER = [[1, LONG, 1], [1, 8, 0], [1, 16, 0], [1, 24, 0], [1, 12, -1], [1, 22, -1]]; // for a jump to the right
const LATER = [[0, 7, 1], [0, 14, 1], [0, 22, 1], [-1, 8, 1]]; // from a stand: up first, for a floor over the head
const FAR = [[1, LONG, 1], [1, 10, 0], [1, 20, 0], [1, 30, 0], [1, 45, 0], [1, 60, 0], [1, 14, -1], [1, 28, -1], [1, 42, -1], [0, 14, 1], [0, 28, 1], [0, 42, 1], [0, 56, 1]]; // after a spring
const HOLD = [2, 8, 99], TIMES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], LEAVE = Array.from({ length: 24 }, (_, i) => 5 + i * 5), AGAIN = [6, 14, 24, 38];

export function makeWay({ map, feel, size = [26, 34], start, goal, things = [], near = 34, swings = [] }) {
  const T = map.tile, W = map.wide, H = map.tall, high = Math.ceil(size[1] / T), b = newBody(0, 0, ...size);

  /* ---------- where it can stand ---------- */
  // tiles beside each other are one floor. floor[tile] = its number, or -1
  const floor = new Int32Array(W * H).fill(-1);
  const hard = (c, r) => map.at(c, r) === SOLID || map.at(c, r) === WEAK;
  function stand(c, r) {
    for (let i = 1; i <= high; i++) if (hard(c, r - i)) return false;
    return (hard(c, r) || map.at(c, r) === THIN) && map.at(c, r - 1) !== HURT;
  }
  for (let r = 0, n = 0; r < H; r++) for (let c = 0; c < W; c++) if (stand(c, r)) floor[r * W + c] = c && floor[r * W + c - 1] >= 0 ? floor[r * W + c - 1] : n++;
  const floorAt = (c, r) => (c < 0 || c >= W || r < 0 || r >= H ? -1 : floor[r * W + c]);
  const middle = (c) => (c + 0.5) * T;
  // the tile under a body that stands, or -1
  function under(o) {
    const r = Math.round(o.y / T), half = size[0] / 2 - 1;
    for (const x of [o.x, o.x + half, o.x - half]) { const c = Math.floor(x / T); if (floorAt(c, r) >= 0) return r * W + c; }
    return -1;
  }

  /* ---------- one jump ---------- */
  // The thumbs: what a play does in this step. m = what it remembers: i = steps so far, air = steps in the air, since = steps
  // after a jump from a wall, kicks and climb = how many of them are left, up = the thumb is up, ready for the next one.
  const input = { dir: 0, hit: false, hold: false, down: false };
  // on = the swing that it left last, off = steps since then, to = the side that it flew to
  // wall = the side of the wall that it is at or goes to, walked = steps on it
  const memory = (p) => ({ i: 0, air: 0, since: 0, kicks: p.kicks, climb: p.climb, up: false, on: -1, off: 99, to: 0, wall: p.a, walked: 0 });
  function thumbs(o, p, m) {
    const t = p.wait < 0 ? m.air : m.i - p.wait; // steps since the jump
    if (!o.floor || t > 0) m.air++;
    m.i++;
    input.hit = p.wait >= 0 && t === 0;
    input.hold = t >= 0 && t < p.hold;
    input.down = p.down && t <= 0;
    input.dir = t < 0 || (p.wait < 0 && o.floor) ? p.dir : t < p.turn ? p.a : p.z;
    if (m.climb && t > 0 && o.near === 0 && o.vy > -2) {
      if (m.up) { input.hit = true; m.climb--; }
      input.hold = m.up; m.up = !m.up;
    }
    if (m.to) { input.hold = false; input.dir = m.off < p.turn ? m.to : p.z * (Math.sign(p.a || p.dir) || 1) * m.to; return; }
    if (p.leave) {
      const on = o.side === m.wall; // at the wall the thumb is up, ready for the next jump
      if (m.air >= p.leave) {
        if (on) m.walked++;
        input.hit = m.air === p.leave || (p.again > 0 && m.walked >= p.again);
        if (input.hit) { m.wall = -m.wall; m.walked = 0; }
        input.dir = m.wall;
      }
      input.hold = input.hit || (!on && (input.hold || m.air > p.leave));
    }
    if (!p.kicks || t <= 0) return;
    if (m.since) { input.dir = m.kicks || m.since < p.turn ? o.face : p.z * -o.last; m.since++; }
    if (m.kicks && o.near === 0 && o.vy > -4) {
      if (m.up) { input.hit = true; m.kicks--; m.since = 1; }
      input.hold = m.up; m.up = !m.up;
    }
  }
  // The body o does a play until it lands. False when it gets hurt, falls out of the map, or is too late for the jump.
  // steps = how long it took. sprung = the spring that it landed on, or -1
  let steps = 0, sprung = -1, look = null;
  function fly(o, p, m, danger) {
    let left = !o.floor;
    sprung = -1;
    if (left && m.on < 0) { m.on = reach(swings, o); m.off = 0; } // it just left this one
    for (steps = 1; steps <= LONG; steps++) {
      const jumps = p.wait >= 0 && m.i === p.wait && !p.down;
      thumbs(o, p, m);
      m.off++;
      const did = move(o, map, feel, input);
      if (did & (PRICK | FELL) || (jumps && !(did & (JUMP | KICK)))) return false;
      if (danger && danger(o.x, o.y, steps)) return false;
      if (look) look(o);
      const i = swings.length && !o.floor ? reach(swings, o) : -1;
      if (i >= 0 && (i !== m.on || m.off > 26)) {
        m.to = p.fling || Math.sign(o.vx) || o.face; m.on = i; m.off = 0; steps += SWINGS;
        launch(swings[i], o, feel, m.to);
        if (look) look(o);
      }
      if (did & THROWN) {
        const r = Math.floor((o.y - o.vy + 1) / T), c = Math.floor(o.x / T);
        sprung = [c, c + 1, c - 1].map((x) => r * W + x).find((n) => map.at(n % W, r) === SPRING) ?? -1;
        return sprung >= 0;
      }
      if (!o.floor) left = true; else if (left) return true;
    }
    return false;
  }
  function put(state) {
    const c = Math.floor(state / 3) % W, r = Math.floor(state / 3 / W), how = state % 3, v = [0, feel.run, -feel.run][how];
    Object.assign(b, newBody(middle(c), r * T, ...size), { vx: v, face: v < 0 ? -1 : 1, floor: map.at(c, r) });
    if (map.at(c, r) === SPRING) leap(b, feel, feel.throw, false);
    return b;
  }
  // Where a landing leads: [state, steps]. It runs on over the middle of the next tile, or it stops, or both.
  function landings(o) {
    if (sprung >= 0) return [[sprung * 3, steps]];
    const tile = under(o), out = [], took = steps;
    if (tile < 0) return out;
    if (Math.abs(o.vx) > feel.run / 2) {
      const s = Math.sign(o.vx), c = tile % W + ((o.x - middle(tile % W)) * s > 3 ? s : 0), r = Math.floor(tile / W);
      if (floorAt(c, r) === floor[tile]) out.push([(r * W + c) * 3 + (s > 0 ? RIGHT : LEFT), took + Math.abs(middle(c) - o.x) / feel.run]);
    }
    input.dir = 0; input.hit = input.hold = input.down = false;
    let n = 0;
    while (o.floor && o.vx && n++ < 60) if (move(o, map, feel, input) & PRICK) return out;
    const rest = o.floor ? under(o) : -1;
    if (rest >= 0) out.push([rest * 3, took + n + Math.abs(o.x - middle(rest % W)) / feel.run + 3]);
    return out;
  }

  // is there a wall that a jump to this side comes to?
  function wallNear(c, r, d) {
    for (let i = 1; i < 7; i++) if (map.at(c + d * i, r - 1) === SOLID || map.at(c + d * i, r - 3) === SOLID) return true;
    return false;
  }

  // is there a wall on both sides, not far from each other?
  const inShaft = (c, r) => [1, -1].every((d) => { for (let i = 0; i < 9; i++) if (map.at(c + d * i, r - 5) === SOLID) return true; return false; });

  // or a swing?
  const swingNear = (c, r, d) => swings.some((o) => { const x = (o.x - middle(c)) * d, y = r * T - o.y - o.long; return x > -T && x < T * 7 && y > 0 && y < feel.high + T * 2; });

  /* ---------- all the ways from one place ---------- */
  function waysFrom(state) {
    const tile = Math.floor(state / 3), c = tile % W, r = Math.floor(tile / W), how = state % 3, here = floor[tile], best = new Map();
    const add = (to, cost, p) => { const old = best.get(to); if (!old || cost < old.cost) best.set(to, { from: state, to, cost, play: p }); };
    // plays that differ only in the moment of the jump. A way that works for one moment only is hard: it costs more.
    // more = what such a play costs on top, because it asks more of a player
    function attempt(group, more = 0) {
      const hits = group.map((p) => {
        if (!fly(put(state), p, memory(p))) return null;
        const at = sprung >= 0 ? -2 - sprung : floor[under(b)] ?? -1;
        return at === -1 || (at === here && !p.down) ? null : { at, to: landings(b), p };
      });
      hits.forEach((hit, i) => {
        if (!hit) return;
        let n = 1;
        for (const s of [-1, 1]) for (let j = i + s; hits[j] && hits[j].at === hit.at; j += s) n++;
        const hard = more + (group.length < 2 ? 0 : [40, 15, 5][n - 1] || 0);
        for (const [to, cost] of hit.to) add(to, cost + hard, hit.p);
      });
    }
    if (here < 0) { // a spring
      for (const d of [1, -1]) for (const [a, turn, z] of FAR) attempt([play(-1, 0, 0, a * d, turn, z * d)]);
      return [...best.values()];
    }
    if (how) add(tile * 3, 8, null); // it stops
    for (const d of how === RIGHT ? [1] : how === LEFT ? [-1] : [1, -1]) {
      const ahead = floorAt(c + d, r) === here;
      if (ahead) add((tile + d) * 3 + (d > 0 ? RIGHT : LEFT), T / feel.run + (how ? 0 : feel.start / 2), { walk: d });
      const waits = how ? [0, 2, 4, 6, ...(ahead ? [] : [8, 10, 12, 14])] : [0, 3, 6, 9, ...(ahead ? [] : [12, 15])];
      for (const hold of HOLD) for (const [a, turn, z] of STEER) attempt(waits.map((wait) => play(wait, d, hold, a * d, turn, z * d)));
      if (!ahead) for (const [a, turn, z] of STEER) attempt([play(-1, d, 0, a * d, turn, z * d)]);
      if (swingNear(c, r, d)) for (const [turn, z] of [[LONG, 1], [20, 0]]) attempt(waits.map((wait) => play(wait, d, 99, d, turn, z * d, { fling: -d })));
      // up a wall: from the floor, or with a jump at a wall that begins higher
      const starts = !feel.crawl ? null : !ahead && map.at(c + d, r - 1) === SOLID ? [-1, 0] : !how && wallNear(c, r, d) ? [0, 99] : null;
      if (starts) for (const again of inShaft(c, r) ? [0, ...AGAIN] : [0]) attempt(LEAVE.map((leave) => play(starts[0], d, starts[1], d, LONG, d, { leave, again })), (again && 40) + starts[1] / 5);
      if (how) continue;
      for (const hold of HOLD) for (const [a, turn, z] of LATER) attempt([play(0, d, hold, a * d, turn, z * d)]);
      if (map.at(c, r) === THIN) attempt([play(0, 0, 0, d, 12, 0, { down: true })]);
      if (feel.wall) for (const kicks of TIMES) for (const [turn, z] of [[LONG, 1], [10, -1], [16, 0]]) attempt([play(0, d, 99, d, turn, z, { kicks })]);
      if (feel.climb && wallNear(c, r, d)) for (const climb of TIMES) attempt([play(0, d, 99, d, LONG, d, { climb })]);
    }
    return [...best.values()];
  }

  /* ---------- all the places, and the way from each one to the goal ---------- */
  const ways = new Map(), cost = new Float64Array(W * H * 3).fill(NEVER), next = [];
  function explore(from) {
    const list = from.filter((s) => !ways.has(s));
    for (const s of list) ways.set(s, []);
    for (let i = 0; i < list.length; i++) {
      ways.set(list[i], waysFrom(list[i]));
      for (const e of ways.get(list[i])) if (!ways.has(e.to)) { ways.set(e.to, []); list.push(e.to); }
    }
    return list;
  }
  function below([x, y]) {
    const c = Math.floor(x / T);
    for (let r = Math.max(0, Math.floor((y - 1) / T)); r < H; r++) if (floorAt(c, r) >= 0) return r * W + c;
    throw new Error(`way.js: there is no floor under ${x}, ${y}`);
  }
  // the things that a jump goes through
  const got = new Set(), left = things.map((o, i) => i);
  look = (o) => {
    const y = o.y - size[1] / 2;
    for (let k = 0; k < left.length; k++) { const t = things[left[k]]; if (Math.abs(t.x - o.x) < near && Math.hypot(t.x - o.x, t.y - y) < near) { got.add(left[k]); left.splice(k--, 1); } }
  };
  const first = below(start), last = below(goal), seen = explore([first * 3]);
  // a thing on the floor needs no jump
  for (const s of seen) if (floor[Math.floor(s / 3)] >= 0) look({ x: middle(Math.floor(s / 3) % W), y: Math.floor(s / 3 / W) * T });
  look = null;
  // A player can come to a place in a way that nobody thought of. So look at all the other places too.
  const others = explore([...floor.keys()].filter((n) => floor[n] >= 0).map((n) => n * 3));
  for (const how of [REST, RIGHT, LEFT]) cost[last * 3 + how] = 0;
  const all = [...ways.values()].flat().reverse();
  for (let more = true; more;) {
    more = false;
    for (const e of all) if (cost[e.to] + e.cost < cost[e.from]) { cost[e.from] = cost[e.to] + e.cost; next[e.from] = e; more = true; }
  }

  /* ---------- what we know about the level ---------- */
  // how many steps long the right moment for this jump is
  function moment(e) {
    const p = e.play, where = () => (sprung >= 0 ? -2 - sprung : floor[under(b)]);
    const lands = (wait) => fly(put(e.from), { ...p, wait }, memory(p)) && where();
    if (p.wait < 0 || p.kicks || !p.dir) return 99;
    const at = lands(p.wait);
    let n = 1;
    for (const s of [-1, 1]) for (let w = p.wait + s; w >= 0 && n < 60 && lands(w) === at; w += s) n++;
    return n;
  }
  function report() {
    const route = [], jumps = [], place = (n) => [n % W, Math.floor(n / W)];
    for (let s = first * 3; s !== undefined;) {
      const e = cost[s] > 0 ? next[s] : null, [c, r] = place(Math.floor(s / 3));
      route.push([c, r]);
      if (e && e.play && !e.play.walk && map.at(c, r) !== SPRING) jumps.push({ c, r, ...e.play, steps: moment(e) });
      s = e ? e.to : undefined;
    }
    const away = (n) => Math.hypot(n % W - last % W, Math.floor(n / W) - Math.floor(last / W));
    const far = seen.map((s) => Math.floor(s / 3)).filter((n) => floor[n] >= 0).reduce((a, n) => (away(n) < away(a) ? n : a), first);
    const lost = (list) => [...new Set(list.map((s) => Math.floor(s / 3)))].filter((n) => floor[n] >= 0 && cost[n * 3] >= NEVER).map(place);
    const stuck = lost(seen), missed = left.map((i) => things[i]);
    return {
      ok: cost[first * 3] < NEVER && !stuck.length && !missed.length,
      sec: cost[first * 3] / 60, // the seconds of a fast and safe run
      jumps, // the jumps of this run. steps = how long the right moment for it is
      tight: jumps.reduce((a, j) => (!a || j.steps < a.steps ? j : a), null), // the hardest one
      far: place(far), // where it comes nearest to the goal: when it cannot get there, look here
      stuck, // places with no way to the goal, that the hero can come to: [column, row]
      traps: lost(others), // the same for places that none of our jumps comes to
      missed, // the things that nobody can reach
      route,
    };
  }

  /* ---------- the player for the bots ---------- */
  let plan = null, held = false, was = 0;
  const copy = (o) => Object.assign(b, o);
  const value = (o) => landings(o).reduce((a, [s, c]) => Math.min(a, c + cost[s]), NEVER);
  // the best of these plays from here, if it costs less than `limit`
  function choose(o, plays, limit, danger) {
    let best = null;
    for (const p of plays) if (fly(copy(o), p, memory(p), danger)) { const c = value(b); if (c < limit) { limit = c; best = { p, m: memory(p), cost: c }; } }
    return best;
  }
  const jumpsTo = (d) => HOLD.flatMap((hold) => STEER.map(([a, turn, z]) => play(0, d, hold, a * d, turn, z * d)));
  const AIR = [1, -1].flatMap((d) => [
    ...FAR.flatMap(([a, turn, z]) => [0, 99].map((hold) => play(-1, a * d, hold, a * d, turn, z * d))),
    ...(feel.climb ? TIMES.map((climb) => play(-1, d, 0, d, LONG, d, { climb })) : []),
    ...(feel.crawl ? LEAVE.map((leave) => play(-1, d, 0, d, LONG, d, { leave })) : []),
  ]);
  const FALL = play(-1, 0, 0, 0, LONG, 0); // it knows nothing better: down to a floor, and look again
  const SHAFT = feel.crawl ? AIR.concat([1, -1].flatMap((d) => AGAIN.flatMap((again) => LEAVE.map((leave) => play(-1, d, 0, d, LONG, d, { leave, again }))))) : [];
  const sides = [];
  function side(i) {
    if (sides[i]) return sides[i];
    const costs = [1, -1].map((to) => { launch(swings[i], b, feel, to); const m = { ...memory(AIR[0]), on: i, off: 0 }, o = { ...b };
      return AIR.reduce((a, p) => (fly(copy(o), p, { ...m }, null) ? Math.min(a, value(b)) : a), NEVER); });
    return (sides[i] = costs[0] <= costs[1] ? 1 : -1);
  }
  // is it safe to go on like this for some steps?
  function safe(o, dir, danger) {
    if (!danger) return true;
    copy(o); input.dir = dir; input.hit = input.hold = input.down = false;
    for (let k = 1; k < 26; k++) { move(b, map, feel, input); if (danger(b.x, b.y, k)) return false; }
    return true;
  }
  function onFloor(o, danger) {
    const tile = under(o), how = Math.abs(o.vx) < feel.run * 0.5 ? REST : o.vx > 0 ? RIGHT : LEFT, e = next[tile * 3 + how] || next[tile * 3];
    if (tile < 0 || !e) return { dir: 0, jump: false, down: false };
    const p = e.play, to = p && p.walk, then = to && next[e.to], stay = middle(tile % W) - o.x;
    let dir = !p ? 0 : to || (p.wait > 0 ? p.dir : Math.abs(stay) > 3 ? Math.sign(stay) : 0);
    // a jump is near: is this the moment?
    const d = to || (p && p.dir) || o.face, jump = p && !to ? p : then && then.play && !then.play.walk ? then.play : null;
    if (jump && !held) plan = choose(o, [...(p && !to && how === REST ? [{ ...p, wait: Math.min(p.wait, 0) }] : []), ...jumpsTo(d)], cost[tile * 3 + how] + 14, danger);
    // something bad is on the way: jump over it, or wait
    if (!plan && !safe(o, dir, danger)) {
      plan = held ? null : choose(o, jumpsTo(d), cost[tile * 3 + how] + 240, danger);
      if (!plan) dir = safe(o, 0, danger) ? 0 : safe(o, -d, danger) ? -d : dir;
    }
    if (!plan) return { dir, jump: false, down: false };
    plan.pressed = 1;
    return thumbsNow(o);
  }
  function thumbsNow(o) {
    thumbs(o, plan.p, plan.m);
    return { dir: input.dir, jump: input.hit || input.hold, down: input.down };
  }
  function now(o, danger) {
    const thrown = o.vy < was - 6 && !o.lock && !(plan && plan.pressed); // a spring or a foe, not a jump of its own
    was = o.vy;
    if (o.floor) {
      // the press is on its way: a real thumb is late
      if (plan && plan.pressed && plan.pressed < 24) { plan.pressed++; return { dir: plan.p.dir || plan.p.a, jump: plan.p.wait >= 0, down: plan.p.down }; }
      plan = null;
      return onFloor(o, danger);
    }
    if (plan && plan.pressed) { plan.pressed = 0; plan.look = 0; plan.m = { ...memory(plan.p), i: 1, air: 1 }; }
    if (thrown) plan = null;
    // look from time to time if it still lands well. If not, look for something better
    if (!plan || --plan.look <= 0) {
      const goesOn = plan && fly(copy(o), plan.p, { ...plan.m }, danger) ? value(b) : NEVER;
      if (!plan || goesOn > plan.cost + 12) {
        const plays = feel.crawl && inShaft(Math.floor(o.x / T), Math.floor(o.y / T)) ? SHAFT : AIR;
        plan = choose(o, plays, goesOn, danger) || plan || { p: FALL, m: memory(FALL), cost: NEVER };
      }
      plan.look = 6;
    }
    return thumbsNow(o);
  }
  return { report, play(o, danger = null) { const out = now(o, danger); held = out.jump; return out; }, side, cost, next, floorAt };
}
