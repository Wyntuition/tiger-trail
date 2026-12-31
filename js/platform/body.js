// A body that runs, jumps and falls on a map (map.js). The rules of a platformer that feels fair:
//   - a jump that comes a little late, just after the edge, still counts. A press just before the landing is kept
//   - let go early = a low jump. Hold = a high one, that floats a little at its top
//   - a corner that the head or the feet only touch does not stop you
//
//   st.cat = newBody(x, y);                                                       // in start(). x = its middle, y = its feet
//   const did = move(st.cat, map, feel, { dir: hand.dir, hit: hand.hit, hold: hand.down });      // in rules()
//   if (did & JUMP) run.play('jump');
//
// The body is plain data, so it can be in the state. `feel` says how it moves, in words of a player (FEEL below), so the
// sliders of ?tune=1 work. All lengths are px, all times are steps (60 in a second).
import { AIR, SOLID, THIN, HURT, SPRING, WEAK } from './map.js';

export const FEEL = {
  run: 5, // px in a step
  start: 8, stop: 6, // steps to full speed, and from full speed to a stand
  air: 0.65, // how well it steers in the air, as a part of how well it does on the ground
  high: 150, up: 22, // how high a held jump goes, and how long it takes to the top
  cut: 3, // gravity after you let go, while it still rises. More = a lower smallest jump
  hang: 0.55, // gravity at the top of a held jump. 1 = it does not float
  fall: 1.7, top: 12, // gravity on the way down, and the fastest fall
  throw: 290, // how high a spring throws
  late: 6, early: 7, // steps after the edge, and before the landing, in which a press still counts
  wall: 1, slide: 2.4, lock: 9, // 1 = it jumps away from walls. How fast it slides down a wall; steps without steering after such a jump
  climb: 0.6, // a jump while it holds on to a wall goes up along it, this part of `high`. 0 = every jump from a wall goes away from it
  crawl: 0, // px in a step that it walks up a wall while you push against it: a crab, a spider, a ninja. 0 = it cannot
};

// What happened in this step, as bits: if (did & LAND) ...
export const JUMP = 1, LAND = 2, KICK = 4, THROWN = 8, BUMP = 16, PRICK = 32, FELL = 64;

//   floor  what it stands on (a kind of map.js), 0 = in the air        air   steps since it left the floor
//   side   -1 or 1: it touches a wall there, 0 = no wall               face  -1 or 1: where it looks
export const newBody = (x, y, w = 26, h = 34) => ({ x, y, w, h, vx: 0, vy: 0, face: 1, floor: SOLID, air: 0, want: 0, side: 0, last: 0, near: 99, lock: 0, cut: false, drop: 0 });

const GONE = 99, HELP = 11, GRIP = 0.8; // px of a corner that do not stop it; how fast a fall along a wall becomes a walk up
const gravity = (f) => 2 * f.high / (f.up * (f.up - 1));

// Throws the body up, so that it goes `high` px: a jump, a spring, a foe under its feet.
export function leap(b, f, high = f.high, cut = true) {
  b.vy = -Math.sqrt(2 * gravity(f) * high) - gravity(f) / 2;
  b.floor = AIR; b.air = GONE; b.want = 0; b.cut = cut; b.drop = 0;
}

// One step. input: dir -1..1, hit = jump was pressed now, hold = it is held, down = fall through a thin floor.
// gone(c, r): true when a weak floor is not there now.
export function move(b, map, f, { dir = 0, hit = false, hold = false, down = false }, gone = null) {
  const T = map.tile, half = b.w / 2;
  const kind = (c, r) => { const k = map.at(c, r); return k === WEAK && gone && gone(c, r) ? AIR : k; };
  const wall = (c, r) => { const k = map.at(c, r); return k === SOLID || (k === WEAK && !(gone && gone(c, r))); };
  const ends = (side) => { const c = Math.floor((b.x + side * (half + 1)) / T), r = Math.floor((b.y - 1) / T); return !wall(c, r) || !wall(c, r - 1) || !wall(c, r - 2); };
  let did = 0;

  // run
  if (b.lock > 0) b.lock--;
  else {
    const aim = dir * f.run, slower = Math.abs(aim) < Math.abs(b.vx) || aim * b.vx < 0;
    const most = f.run / (slower ? f.stop : f.start) * (b.floor ? 1 : f.air);
    b.vx += Math.max(-most, Math.min(most, aim - b.vx));
    if (dir) b.face = dir > 0 ? 1 : -1;
  }

  // jump: from the floor, or from a wall
  if (hit) b.want = f.early + 1; else if (b.want > 0) b.want--;
  if (b.want && down && b.floor === THIN) { b.want = 0; b.drop = 8; b.floor = AIR; b.air = GONE; }
  if (b.want && b.air <= f.late) { leap(b, f); did |= JUMP; }
  else if (b.want && f.climb && b.near <= 5 && dir * b.last > 0) {
    // it still goes up from the last one: the press waits
    if (b.vy > -3) { leap(b, f, f.high * f.climb, false); b.vx = 0; b.near = 5; did |= KICK; }
  } else if (b.want && f.crawl && b.side && dir * b.side > 0 && ends(b.side)) {
    // a wall that ends soon is a thing to jump over, and not one to jump away from
    leap(b, f); b.near = GONE; did |= JUMP;
  } else if (b.want && f.wall && b.near <= 5) {
    leap(b, f, f.high * 0.9);
    b.vx = -b.last * f.run; b.face = -b.last; b.lock = f.lock; b.near = GONE;
    did |= KICK;
  }

  // fall, or hold on to a wall
  if (!b.floor) {
    const g = gravity(f), rises = b.vy < 0, holds = b.side && dir * b.side > 0, was = b.vy;
    let k = rises ? (b.cut && !hold ? f.cut : 1) : f.fall;
    if (hold && Math.abs(b.vy) < g * 3) k *= f.hang;
    b.vy = Math.min(f.top, b.vy + g * k);
    if (f.crawl && holds && b.vy > -f.crawl) { b.vy = Math.max(-f.crawl, Math.min(was, f.slide) - GRIP); if (b.air < GONE) b.air++; }
    else if (f.wall && holds && b.vy > f.slide) b.vy = f.slide;
    if (b.drop > 0) b.drop--;
  }

  // sideways
  const high = Math.floor((b.y - b.h + 1) / T), low = Math.floor((b.y - 1) / T);
  if (b.vx) {
    const s = Math.sign(b.vx), x = b.x + b.vx, c = Math.floor((x + s * half - (s > 0 ? 0.001 : 0)) / T);
    let stop = false;
    for (let r = high; r <= low; r++) stop ||= wall(c, r);
    // feet that touch only the top of a wall go up on it
    if (stop && b.vy >= 0 && !b.floor && b.y - low * T < HELP && !wall(c, low - 1) && !wall(c, high - 1)) { b.y = low * T; stop = false; }
    if (stop) {
      b.x = s > 0 ? c * T - half : (c + 1) * T + half; b.vx = 0;
      if (f.crawl && b.floor && dir * s > 0) { b.floor = AIR; b.air = 1; b.cut = false; b.vy = -f.crawl / 2; } // from the floor up the wall
    } else b.x = x;
  }
  b.side = 0;
  const from = Math.floor((b.y - b.h + 1) / T), to = Math.floor((b.y - 1) / T);
  for (const s of [-1, 1]) {
    const c = Math.floor((b.x + s * (half + 1)) / T);
    for (let r = from; r <= to && !b.floor; r++) if (map.at(c, r) === SOLID && c >= 0 && c < map.wide) b.side = s;
  }
  if (b.side) { b.last = b.side; b.near = 0; } else if (b.near < GONE) b.near++;

  // up and down
  const was = b.y, left = Math.floor((b.x - half + 1) / T), right = Math.floor((b.x + half - 1) / T);
  b.y += b.vy;
  if (b.vy < 0) {
    const r = Math.floor((b.y - b.h) / T);
    let head = false;
    for (let c = left; c <= right; c++) head ||= wall(c, r);
    if (head) {
      const over = b.x + half - right * T, under = (left + 1) * T - (b.x - half); // px of the head under each of the two tiles
      if (left < right && !wall(left, r) && over < HELP) b.x -= over; else if (left < right && !wall(right, r) && under < HELP) b.x += under;
      else { b.y = (r + 1) * T + b.h; b.vy = 0; b.cut = false; did |= BUMP; }
    }
  } else {
    const r = Math.floor(b.y / T), top = r * T;
    let floor = AIR;
    if (was <= top + 0.01) for (let c = left; c <= right; c++) {
      const k = kind(c, r);
      if (k === AIR || k === HURT || (k === THIN && b.drop > 0)) continue;
      if (floor !== SOLID) floor = k; // a hard floor counts more than a spring or a weak one beside it
    }
    if (floor === SPRING) { b.y = top; b.vx *= 0.8; leap(b, f, f.throw, false); did |= THROWN; }
    else if (floor) { if (!b.floor) did |= LAND; b.y = top; b.vy = 0; b.floor = floor; b.air = 0; b.drop = 0; }
    else if (b.floor) { b.floor = AIR; b.air = 1; b.cut = false; }
    else if (b.air < GONE) b.air++;
  }

  // things that hurt, and the end of the map
  const y = Math.floor((b.y - 6) / T);
  if (b.y - y * T > T * 0.4) for (let c = Math.floor((b.x - half + 7) / T); c <= Math.floor((b.x + half - 7) / T); c++) if (map.at(c, y) === HURT) did |= PRICK;
  if (b.y - b.h > map.h) did |= FELL;
  return did;
}
